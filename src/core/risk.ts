import { maskToSymptoms, type MeshMessage, MsgType } from './protocol.ts';

export type RiskLevel = 'low' | 'medium' | 'high';

export interface Exposure {
  level: RiskLevel;
  /** Hops between the reporter and us; 0 means we heard the reporter directly. */
  hops: number;
  /** Rough distance estimate in metres, only meaningful when hops === 0. */
  distanceM: number | null;
  ageMin: number;
  advice: string[];
}

/**
 * Log-distance path loss model. txPower is the expected RSSI at 1 m;
 * n ~2 in open air, ~3 indoors. Phones vary a lot, so this is only a hint.
 */
export function estimateDistance(rssi: number, txPower = -59, n = 2.5): number {
  const d = Math.pow(10, (txPower - rssi) / (10 * n));
  return Math.round(d * 10) / 10;
}

export function assessExposure(
  msg: MeshMessage,
  rssi: number | null,
  maxTtl: number,
  nowMin: number,
): Exposure {
  const hops = Math.max(0, maxTtl - msg.ttl);
  const distanceM = hops === 0 && rssi !== null ? estimateDistance(rssi) : null;
  const ageMin = Math.max(0, nowMin - msg.createdMin);

  if (msg.type === MsgType.AllClear) {
    return { level: 'low', hops, distanceM, ageMin, advice: ['Bu kişi iyileştiğini bildirdi.'] };
  }

  // Score: severity (0..3) + proximity bonus - hop penalty.
  let score = msg.severity * 2;
  if (hops === 0) score += distanceM !== null && distanceM <= 2 ? 3 : 2;
  else score -= hops - 1;
  if (ageMin > 6 * 60) score -= 1;

  const level: RiskLevel = score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low';
  const symptoms = maskToSymptoms(msg.symptoms).map((s) => s.key);
  const advice: string[] = [];

  if (level === 'high') {
    advice.push('Maske tak ve kalabalık ortamlardan uzaklaş.');
    advice.push('Önümüzdeki günlerde belirtilerini takip et.');
  } else if (level === 'medium') {
    advice.push('Ellerini yıka, kapalı alanları havalandır.');
  } else {
    advice.push('Bölgede belirti bildirildi; genel hijyen önlemlerine dikkat et.');
  }
  if (symptoms.includes('breath')) advice.push('Nefes darlığı bildirildi: yaşlı ve kronik hastalardan uzak dur.');
  if (symptoms.includes('diarrhea') || symptoms.includes('vomiting')) {
    advice.push('Mide-bağırsak belirtileri: ortak yüzeyleri dezenfekte et.');
  }
  if (symptoms.includes('diagnosed')) advice.push('Bildirim bir testle doğrulanmış.');

  return { level, hops, distanceM, ageMin, advice };
}
