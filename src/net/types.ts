import type { Alert, AlertKind, DiseaseKey, LatLng, Member } from '../core/protocol';

export type NetStatus = 'connecting' | 'online' | 'offline';

export interface NetHandlers {
  onStatus(status: NetStatus): void;
  onNearby(members: Member[]): void;
  onAlert(alert: Alert): void;
  onRateLimited(): void;
}

/** What the app needs from "the network": a live relay or a local simulation. */
export interface Network {
  start(handlers: NetHandlers, id: string, pos: LatLng, radiusKm: number): void;
  update(pos: LatLng, radiusKm: number): void;
  /** Returns false when the report could not be sent (offline). */
  report(kind: AlertKind, symptoms: number, disease?: DiseaseKey): boolean;
  /** Ask the relay to push alerts to this phone while the app is closed (null stops it). */
  setPush(token: string | null, lang: string): void;
  stop(): void;
}
