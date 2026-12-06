import { offset, snapToGrid } from '../core/geo';
import { DISEASES, severityOf, symptomsToMask, SYMPTOMS, type AlertKind, type DiseaseKey, type LatLng, type Member } from '../core/protocol';
import type { NetHandlers, Network } from './types';

/**
 * Local simulation of a busy neighbourhood: people move around, some of them
 * report symptoms. Lets anyone try the app without a relay server.
 * Nothing is sent anywhere.
 */
export class DemoNetwork implements Network {
  private h: NetHandlers | null = null;
  private center: LatLng = { lat: 0, lng: 0 };
  private radiusKm = 3;
  private people: (Member & { bearing: number })[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];

  start(handlers: NetHandlers, _id: string, pos: LatLng, radiusKm: number): void {
    this.h = handlers;
    this.center = pos;
    this.radiusKm = radiusKm;
    this.populate();
    handlers.onStatus('online');
    this.emitNearby();
    // A couple of earlier reports so the app is not empty on first look.
    this.fakeAlert(90);
    this.fakeAlert(25);
    this.timers.push(setInterval(() => this.wander(), 4000));
    this.timers.push(setInterval(() => Math.random() < 0.45 && this.fakeAlert(0), 18_000));
  }

  private populate(): void {
    const count = Math.round(14 + this.radiusKm * 6);
    this.people = Array.from({ length: count }, (_, i) => {
      // Denser near the centre, like a real neighbourhood.
      const km = this.radiusKm * Math.sqrt(Math.random()) * 0.95;
      const p = offset(this.center, km, Math.random() * 360);
      return { id: `demo${i}`, lat: p.lat, lng: p.lng, bearing: Math.random() * 360 };
    });
  }

  private wander(): void {
    for (const p of this.people) {
      if (Math.random() < 0.3) continue;
      p.bearing += Math.random() * 40 - 20;
      const next = offset(p, 0.03, p.bearing);
      p.lat = next.lat;
      p.lng = next.lng;
    }
    this.emitNearby();
  }

  private emitNearby(): void {
    this.h?.onNearby(this.people.map(({ id, lat, lng, severity }) => ({ id, ...snapToGrid({ lat, lng }), severity })));
  }

  private fakeAlert(minutesAgo: number): void {
    if (!this.h || this.people.length === 0) return;
    const who = this.people[Math.floor(Math.random() * this.people.length)];
    // Half of the simulated reports name a disease (from the common ones), half only list symptoms.
    let disease: DiseaseKey | undefined;
    let mask = 0;
    if (Math.random() < 0.5) {
      const d = DISEASES[Math.floor(Math.random() * 8)];
      disease = d.key;
      mask = symptomsToMask(d.symptoms);
    } else {
      for (let i = 0; i < SYMPTOMS.length; i++) if (SYMPTOMS[i].key !== 'diagnosed' && Math.random() < 0.22) mask |= 1 << i;
      if (!mask) mask = 1 << Math.floor(Math.random() * 4);
    }
    const severity = severityOf(mask, disease);
    who.severity = severity;
    this.h.onAlert({
      id: Math.random().toString(16).slice(2, 18),
      kind: 'alert',
      symptoms: mask,
      ...(disease ? { disease } : {}),
      severity,
      ...snapToGrid(who),
      createdAt: Date.now() - minutesAgo * 60_000,
    });
    this.emitNearby();
  }

  update(pos: LatLng, radiusKm: number): void {
    const radiusChanged = radiusKm !== this.radiusKm;
    this.center = pos;
    this.radiusKm = radiusKm;
    if (radiusChanged) this.populate();
    this.emitNearby();
  }

  report(_kind: AlertKind, _symptoms: number, _disease?: DiseaseKey): boolean {
    return true;
  }

  /** The simulation runs on the phone, so there is nothing to wake up. */
  setPush(): void {}

  stop(): void {
    this.timers.forEach(clearInterval);
    this.timers = [];
    this.h = null;
  }
}
