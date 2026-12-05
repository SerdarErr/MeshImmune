declare module 'react-native-ble-advertiser' {
  interface BroadcastOptions {
    advertiseMode?: number;
    txPowerLevel?: number;
    connectable?: boolean;
    includeDeviceName?: boolean;
    includeTxPowerLevel?: boolean;
  }
  const BLEAdvertiser: {
    ADVERTISE_MODE_LOW_POWER: number;
    ADVERTISE_MODE_BALANCED: number;
    ADVERTISE_MODE_LOW_LATENCY: number;
    ADVERTISE_TX_POWER_LOW: number;
    ADVERTISE_TX_POWER_MEDIUM: number;
    ADVERTISE_TX_POWER_HIGH: number;
    setCompanyId(id: number): void;
    broadcast(uuid: string, payload: number[], options: BroadcastOptions): Promise<string>;
    stopBroadcast(): Promise<string>;
  };
  export default BLEAdvertiser;
}
