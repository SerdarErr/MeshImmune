import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { MeshNode, type AlertEvent, type Transport } from '../core/mesh';
import { maskToSymptoms, MsgType } from '../core/protocol';
import { BleTransport } from '../transport/BleTransport';
import { SimulatedTransport } from '../transport/SimulatedTransport';

export type Mode = 'ble' | 'demo';

interface MeshState {
  mode: Mode;
  setMode: (m: Mode) => void;
  running: boolean;
  error: string | null;
  alerts: AlertEvent[];
  relayed: number;
  peers: number | null;
  report: (mask: number) => Promise<boolean>;
  allClear: () => Promise<boolean>;
  cooldownMin: number;
  clearHistory: () => void;
}

const Ctx = createContext<MeshState | null>(null);
const STORAGE_KEY = 'meshimmune.alerts.v1';
const MAX_HISTORY = 200;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const random = () => {
  const b = Crypto.getRandomBytes(4);
  return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
};

const LEVEL_TEXT = { high: 'Yüksek risk', medium: 'Orta risk', low: 'Düşük risk' } as const;

export function MeshProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>('demo');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [relayed, setRelayed] = useState(0);
  const [peers, setPeers] = useState<number | null>(null);
  const [cooldownMin, setCooldownMin] = useState(0);
  const node = useRef<MeshNode | null>(null);
  const transport = useRef<Transport | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => raw && setAlerts(JSON.parse(raw)));
    Notifications.requestPermissionsAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(alerts.slice(0, MAX_HISTORY))).catch(() => undefined);
  }, [alerts]);

  const onAlert = useCallback((event: AlertEvent) => {
    setAlerts((prev) => [event, ...prev].slice(0, MAX_HISTORY));
    const { exposure, message } = event;
    if (message.type !== MsgType.Alert) return;
    if (exposure.level !== 'low') Vibration.vibrate(exposure.level === 'high' ? [0, 400, 200, 400] : 300);
    const symptoms = maskToSymptoms(message.symptoms).map((s) => s.label).join(', ');
    const where = exposure.hops === 0 ? 'Yakınında' : `${exposure.hops} adım ötede`;
    Notifications.scheduleNotificationAsync({
      content: {
        title: `${LEVEL_TEXT[exposure.level]}: ${where} belirti bildirildi`,
        body: `${symptoms}. ${exposure.advice[0]}`,
      },
      trigger: null,
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t: Transport = mode === 'ble' ? new BleTransport() : new SimulatedTransport();
    const n = new MeshNode({ transport: t, random, onAlert });
    transport.current = t;
    node.current = n;
    setError(null);
    n.start()
      .then(() => !cancelled && setRunning(true))
      .catch((e: Error) => !cancelled && setError(e.message));

    const tick = setInterval(() => {
      setRelayed(n.relayed);
      setCooldownMin(n.minutesUntilReport());
      setPeers(t instanceof SimulatedTransport ? t.peers : null);
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(tick);
      setRunning(false);
      void n.stop();
    };
  }, [mode, onAlert]);

  const report = useCallback(async (mask: number) => {
    const msg = await node.current?.report(mask, MsgType.Alert);
    return !!msg;
  }, []);

  const allClear = useCallback(async () => {
    const msg = await node.current?.report(0, MsgType.AllClear);
    return !!msg;
  }, []);

  const clearHistory = useCallback(() => setAlerts([]), []);

  return (
    <Ctx.Provider
      value={{ mode, setMode, running, error, alerts, relayed, peers, report, allClear, cooldownMin, clearHistory }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useMesh(): MeshState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMesh must be used inside MeshProvider');
  return v;
}
