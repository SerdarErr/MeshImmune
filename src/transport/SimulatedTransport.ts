import { encode, MsgType, PROTOCOL_VERSION, severityFromMask, SYMPTOMS } from '../core/protocol';
import type { Transport } from '../core/mesh';

/**
 * Demo transport: pretends there are phones around us and that some of them
 * report symptoms now and then. Lets the app be tried in Expo Go, an emulator
 * or a single phone, where real Bluetooth meshing is not possible.
 */
export class SimulatedTransport implements Transport {
  private timer: ReturnType<typeof setInterval> | null = null;
  peers = 0;

  constructor(private readonly intervalMs = 20_000) {}

  async start(onFrame: (bytes: Uint8Array, rssi: number | null) => void): Promise<void> {
    this.peers = 3 + Math.floor(Math.random() * 10);
    this.timer = setInterval(() => {
      this.peers = Math.max(1, this.peers + Math.round(Math.random() * 4 - 2));
      if (Math.random() > 0.5) return;
      let mask = 0;
      for (let i = 0; i < SYMPTOMS.length - 1; i++) if (Math.random() < 0.25) mask |= 1 << i;
      if (mask === 0) mask = 1;
      const frame = encode({
        version: PROTOCOL_VERSION,
        type: MsgType.Alert,
        ttl: 1 + Math.floor(Math.random() * 4),
        id: (Math.random() * 2 ** 32) >>> 0,
        origin: (Math.random() * 2 ** 32) >>> 0,
        severity: severityFromMask(mask),
        symptoms: mask,
        createdMin: Math.floor(Date.now() / 60_000) - Math.floor(Math.random() * 120),
      });
      onFrame(frame, -45 - Math.floor(Math.random() * 45));
    }, this.intervalMs);
  }

  async broadcast(): Promise<void> {
    // Nothing to send to in a simulation.
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
