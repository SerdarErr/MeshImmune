import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, ScanMode } from 'react-native-ble-plx';
import BLEAdvertiser from 'react-native-ble-advertiser';
import { COMPANY_ID, fromBase64, SERVICE_UUID } from '../core/protocol';
import type { Transport } from '../core/mesh';

/**
 * Bluetooth Low Energy transport.
 *
 * - Receiving: continuous scan, frames are read from manufacturer data.
 * - Sending:   non-connectable advertisements carrying the 18-byte frame.
 *
 * No pairing and no connections: phones only shout and listen, which keeps it
 * private, works without internet and scales to crowded places.
 *
 * Note: iOS does not allow apps to advertise manufacturer data, so on iOS the
 * phone can receive and show alerts but cannot relay them. Android does both.
 */
export class BleTransport implements Transport {
  private manager = new BleManager();
  private queue: { bytes: Uint8Array; until: number }[] = [];
  private rotateTimer: ReturnType<typeof setInterval> | null = null;
  private current = -1;

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    const perms =
      Platform.Version >= 31
        ? [
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          ]
        : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
    const result = await PermissionsAndroid.requestMultiple(perms);
    return Object.values(result).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
  }

  async start(onFrame: (bytes: Uint8Array, rssi: number | null) => void): Promise<void> {
    if (!(await this.requestPermissions())) throw new Error('Bluetooth izni verilmedi');
    if (Platform.OS === 'android') BLEAdvertiser.setCompanyId(COMPANY_ID);

    this.manager.startDeviceScan(
      null,
      { allowDuplicates: true, scanMode: ScanMode.LowLatency },
      (error, device) => {
        if (error || !device?.manufacturerData) return;
        const raw = fromBase64(device.manufacturerData);
        // First two bytes are the company id (little endian).
        if (raw.length < 3 || (raw[0] | (raw[1] << 8)) !== COMPANY_ID) return;
        onFrame(raw.subarray(2), device.rssi ?? null);
      },
    );

    // Only one advertisement can run at a time on most phones, so we rotate
    // through queued frames every 2 seconds.
    this.rotateTimer = setInterval(() => void this.rotate(), 2000);
  }

  async broadcast(bytes: Uint8Array, durationMs: number): Promise<void> {
    if (Platform.OS !== 'android') return;
    this.queue.push({ bytes, until: Date.now() + durationMs });
    if (this.queue.length === 1) await this.rotate();
  }

  private async rotate(): Promise<void> {
    const now = Date.now();
    this.queue = this.queue.filter((q) => q.until > now);
    if (this.queue.length === 0) {
      if (this.current !== -1) await BLEAdvertiser.stopBroadcast().catch(() => undefined);
      this.current = -1;
      return;
    }
    this.current = (this.current + 1) % this.queue.length;
    const frame = this.queue[this.current].bytes;
    await BLEAdvertiser.stopBroadcast().catch(() => undefined);
    await BLEAdvertiser.broadcast(SERVICE_UUID, Array.from(frame), {
      advertiseMode: BLEAdvertiser.ADVERTISE_MODE_LOW_LATENCY,
      txPowerLevel: BLEAdvertiser.ADVERTISE_TX_POWER_MEDIUM,
      connectable: false,
      includeDeviceName: false,
      includeTxPowerLevel: false,
    }).catch(() => undefined);
  }

  async stop(): Promise<void> {
    this.manager.stopDeviceScan();
    if (this.rotateTimer) clearInterval(this.rotateTimer);
    this.rotateTimer = null;
    this.queue = [];
    if (Platform.OS === 'android') await BLEAdvertiser.stopBroadcast().catch(() => undefined);
  }
}
