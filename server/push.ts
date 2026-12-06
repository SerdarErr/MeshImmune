import { de } from '../src/i18n/de.ts';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import { fr } from '../src/i18n/fr.ts';
import { pt } from '../src/i18n/pt.ts';
import { tr } from '../src/i18n/tr.ts';
import { assess } from '../src/core/risk.ts';
import type { Translate } from '../src/i18n/index.ts';
import { maskToSymptoms, type Alert, type LatLng } from '../src/core/protocol.ts';
import { formatDistance } from '../src/ui/format.ts';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: { alertId: string };
}

export interface PushResult {
  to: string;
  /** The phone uninstalled the app or turned notifications off: forget the token. */
  gone: boolean;
}

/** Delivers notifications to phones. The relay only depends on this interface. */
export interface Pusher {
  send(messages: PushMessage[]): Promise<PushResult[]>;
}

const DICTS: Record<string, Record<string, string>> = { en, tr, es, de, fr, pt };

function translator(lang: string) {
  const dict = DICTS[lang] ?? en;
  return (key: string, params?: Record<string, string | number>) => {
    let s = dict[key] ?? (en as Record<string, string>)[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

/**
 * The same text the app shows for an alert while it is open, in the phone's language.
 * Returns null when the alert is not worth waking the phone for (low risk).
 */
export function notificationFor(alert: Alert, me: LatLng, lang: string, now: number): Omit<PushMessage, 'to'> | null {
  const a = assess(alert, me, now);
  if (alert.kind !== 'alert' || a.level === 'low') return null;
  const t = translator(lang);
  const what = [
    ...(alert.disease ? [t(`disease.${alert.disease}`)] : []),
    ...maskToSymptoms(alert.symptoms).map((k) => t(`sym.${k}`)),
  ].join(', ');
  return {
    title: t('notif.title', { level: t(`level.${a.level}`) }),
    body: t('notif.body', { symptoms: what, distance: formatDistance(a.distanceKm, t as Translate) }),
    data: { alertId: alert.id },
  };
}

/**
 * Sends through Expo's push service, which forwards to Firebase (Android) and APNs (iOS).
 * https://docs.expo.dev/push-notifications/sending-notifications/
 */
export class ExpoPusher implements Pusher {
  private readonly accessToken?: string;
  private readonly endpoint: string;

  constructor(accessToken?: string, endpoint = 'https://exp.host/--/api/v2/push/send') {
    this.accessToken = accessToken;
    this.endpoint = endpoint;
  }

  async send(messages: PushMessage[]): Promise<PushResult[]> {
    const results: PushResult[] = [];
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      try {
        const res = await fetch(this.endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
            ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
          },
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify(
            chunk.map((m) => ({ ...m, sound: 'default', priority: 'high', channelId: 'alerts' })),
          ),
        });
        const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
        chunk.forEach((m, j) => {
          const ticket = json.data?.[j];
          results.push({ to: m.to, gone: ticket?.details?.error === 'DeviceNotRegistered' });
        });
      } catch {
        // Network trouble: try again with the next alert, keep the tokens.
        for (const m of chunk) results.push({ to: m.to, gone: false });
      }
    }
    return results;
  }
}
