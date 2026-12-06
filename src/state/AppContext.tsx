import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { getLocales } from 'expo-localization';
import { snapToGrid } from '../core/geo';
import { maskToSymptoms, REPORT_COOLDOWN_MS, ALERT_TTL_MS, type Alert, type AlertKind, type DiseaseKey, type LatLng, type Member } from '../core/protocol';
import { assess } from '../core/risk';
import { isLang, translator, type Lang, type Translate } from '../i18n';
import { DemoNetwork } from '../net/DemoNetwork';
import { RelayClient } from '../net/RelayClient';
import type { Network, NetStatus } from '../net/types';
import { formatDistance } from '../ui/format';

/** Used when location is off and in the demo, so the map has somewhere to look. */
const FALLBACK_POSITION: LatLng = { lat: 41.0369, lng: 28.985 };
const DEFAULT_RELAY = process.env.EXPO_PUBLIC_RELAY_URL ?? '';
/** Needed for Expo push tokens, see README "Background alerts". */
const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? '';
const KEYS = { settings: 'mi.settings.v2', alerts: 'mi.alerts.v2', lastReport: 'mi.lastReport.v2' };

export interface StoredAlert {
  alert: Alert;
  receivedAt: number;
}

interface Settings {
  lang: Lang | null;
  onboarded: boolean;
  radiusKm: number;
  serverUrl: string;
  demo: boolean;
  backgroundAlerts: boolean;
}

/** on: the relay can wake this phone. denied: notifications are off. unavailable: demo or no push setup. */
export type PushState = 'on' | 'off' | 'denied' | 'unavailable';

export type ReportResult = 'ok' | 'limited' | 'offline';

interface AppState extends Settings {
  ready: boolean;
  t: Translate;
  setLang(lang: Lang): void;
  finishOnboarding(withLocation: boolean): Promise<void>;
  setRadius(km: number): void;
  setServerUrl(url: string): void;
  setDemo(on: boolean): void;
  setBackgroundAlerts(on: boolean): void;
  pushState: PushState;
  position: LatLng | null;
  locationOn: boolean;
  status: NetStatus;
  members: Member[];
  alerts: StoredAlert[];
  report(kind: AlertKind, symptoms: number, disease?: DiseaseKey): Promise<ReportResult>;
  cooldownMin: number;
  clearHistory(): void;
  lastAlertAt: number;
  /** True when the simulation runs: demo is on, or no relay server is set. */
  demoActive: boolean;
}

const Ctx = createContext<AppState | null>(null);

if (Platform.OS === 'android') {
  // Background alerts are sent on this channel, so they can make a sound on a locked phone.
  Notifications.setNotificationChannelAsync('alerts', {
    name: 'Alerts',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 350, 150, 350],
  }).catch(() => undefined);
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const randomId = () => Array.from(Crypto.getRandomBytes(8), (b) => b.toString(16).padStart(2, '0')).join('');

function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return isLang(code) ? code : 'en';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>({
    lang: null,
    onboarded: false,
    radiusKm: 3,
    serverUrl: DEFAULT_RELAY,
    demo: !DEFAULT_RELAY,
    backgroundAlerts: true,
  });
  const [pushState, setPushState] = useState<PushState>('unavailable');
  const [position, setPosition] = useState<LatLng | null>(null);
  const [locationOn, setLocationOn] = useState(false);
  const [status, setStatus] = useState<NetStatus>('connecting');
  const [members, setMembers] = useState<Member[]>([]);
  const [alerts, setAlerts] = useState<StoredAlert[]>([]);
  const [lastReport, setLastReport] = useState(0);
  const [lastAlertAt, setLastAlertAt] = useState(0);
  const [now, setNow] = useState(Date.now());

  const id = useRef(randomId()).current; // new on every start, see privacy note
  const net = useRef<Network | null>(null);
  const positionRef = useRef<LatLng | null>(null);
  const t = useMemo(() => translator(settings.lang ?? deviceLang()), [settings.lang]);
  const tRef = useRef(t);
  tRef.current = t;

  // Load persisted state once.
  useEffect(() => {
    (async () => {
      const [s, a, r] = await Promise.all([
        AsyncStorage.getItem(KEYS.settings),
        AsyncStorage.getItem(KEYS.alerts),
        AsyncStorage.getItem(KEYS.lastReport),
      ]);
      if (s) setSettings((prev) => ({ ...prev, ...JSON.parse(s) }));
      if (a) setAlerts((JSON.parse(a) as StoredAlert[]).filter((x) => Date.now() - x.alert.createdAt < ALERT_TTL_MS));
      if (r) setLastReport(Number(r));
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEYS.settings, JSON.stringify(settings)).catch(() => undefined);
  }, [settings, ready]);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEYS.alerts, JSON.stringify(alerts.slice(0, 300))).catch(() => undefined);
  }, [alerts, ready]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Location: only once onboarding is done; balanced accuracy is plenty for 200 m cells.
  useEffect(() => {
    if (!ready || !settings.onboarded) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocationOn(false);
        setPosition((p) => p ?? FALLBACK_POSITION);
        return;
      }
      setLocationOn(true);
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 100, timeInterval: 60_000 },
        (loc) => !cancelled && setPosition({ lat: loc.coords.latitude, lng: loc.coords.longitude }),
      );
    })().catch(() => setPosition((p) => p ?? FALLBACK_POSITION));
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [ready, settings.onboarded]);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  const onAlert = useCallback((alert: Alert) => {
    const receivedAt = Date.now();
    setAlerts((prev) => (prev.some((x) => x.alert.id === alert.id) ? prev : [{ alert, receivedAt }, ...prev]));
    if (alert.kind !== 'alert' || receivedAt - alert.createdAt > 5 * 60_000) return;
    setLastAlertAt(receivedAt);
    const a = assess(alert, positionRef.current, receivedAt);
    if (a.level === 'low') return;
    Vibration.vibrate(a.level === 'high' ? [0, 350, 150, 350] : 250);
    const tr = tRef.current;
    Notifications.scheduleNotificationAsync({
      content: {
        title: tr('notif.title', { level: tr(`level.${a.level}`) }),
        body: tr('notif.body', {
          symptoms: [
            ...(alert.disease ? [tr(`disease.${alert.disease}`)] : []),
            ...maskToSymptoms(alert.symptoms).map((k) => tr(`sym.${k}`)),
          ].join(', '),
          distance: formatDistance(a.distanceKm, tr),
        }),
      },
      trigger: null,
    }).catch(() => undefined);
  }, []);

  // (Re)start the network whenever the mode or server changes.
  const started = !!position && settings.onboarded;
  useEffect(() => {
    if (!started) return;
    const n: Network = settings.demo || !settings.serverUrl ? new DemoNetwork() : new RelayClient(settings.serverUrl);
    net.current = n;
    setMembers([]);
    n.start(
      {
        onStatus: setStatus,
        onNearby: setMembers,
        onAlert,
        onRateLimited: () => setLastReport(Date.now()),
      },
      id,
      snapToGrid(positionRef.current!),
      settings.radiusKm,
    );
    return () => n.stop();
    // Position and radius changes are sent with update() below, not by reconnecting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, settings.demo, settings.serverUrl, id, onAlert]);

  useEffect(() => {
    if (position) net.current?.update(snapToGrid(position), settings.radiusKm);
  }, [position, settings.radiusKm]);

  // Background alerts: hand the relay a push token, or take it back.
  const pushLang = settings.lang ?? deviceLang();
  useEffect(() => {
    if (!started) return;
    if (settings.demo || !settings.serverUrl) return setPushState('unavailable');
    if (!settings.backgroundAlerts) {
      net.current?.setPush(null, pushLang);
      return setPushState('off');
    }
    let cancelled = false;
    (async () => {
      const perm = await Notifications.getPermissionsAsync();
      if (!perm.granted) return 'denied' as const;
      if (!EAS_PROJECT_ID) return 'unavailable' as const;
      const { data } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
      if (!cancelled) net.current?.setPush(data, pushLang);
      return 'on' as const;
    })()
      .then((state) => !cancelled && setPushState(state))
      .catch(() => !cancelled && setPushState('unavailable'));
    return () => {
      cancelled = true;
    };
  }, [started, settings.demo, settings.serverUrl, settings.backgroundAlerts, pushLang]);

  const report = useCallback(
    async (kind: AlertKind, symptoms: number, disease?: DiseaseKey): Promise<ReportResult> => {
      if (Date.now() - lastReport < REPORT_COOLDOWN_MS) return 'limited';
      if (!net.current?.report(kind, symptoms, disease)) return 'offline';
      const at = Date.now();
      setLastReport(at);
      AsyncStorage.setItem(KEYS.lastReport, String(at)).catch(() => undefined);
      return 'ok';
    },
    [lastReport],
  );

  const finishOnboarding = useCallback(async (withLocation: boolean) => {
    if (withLocation) await Location.requestForegroundPermissionsAsync().catch(() => undefined);
    await Notifications.requestPermissionsAsync().catch(() => undefined);
    setSettings((s) => ({ ...s, onboarded: true, lang: s.lang ?? deviceLang() }));
  }, []);

  const value: AppState = {
    ...settings,
    ready,
    t,
    setLang: (lang) => setSettings((s) => ({ ...s, lang })),
    finishOnboarding,
    setRadius: (radiusKm) => setSettings((s) => ({ ...s, radiusKm })),
    setServerUrl: (serverUrl) => setSettings((s) => ({ ...s, serverUrl: serverUrl.trim() })),
    setDemo: (demo) => setSettings((s) => ({ ...s, demo })),
    setBackgroundAlerts: (backgroundAlerts) => setSettings((s) => ({ ...s, backgroundAlerts })),
    pushState,
    position,
    locationOn,
    status,
    members,
    alerts: alerts.filter((x) => now - x.alert.createdAt < ALERT_TTL_MS),
    report,
    cooldownMin: Math.max(0, Math.ceil((REPORT_COOLDOWN_MS - (Date.now() - lastReport)) / 60_000)),
    clearHistory: () => setAlerts([]),
    lastAlertAt,
    demoActive: settings.demo || !settings.serverUrl,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
