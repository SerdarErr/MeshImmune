import { distanceKm } from './geo.ts';
import { diseaseInfo, maskToSymptoms, type Alert, type LatLng } from './protocol.ts';

export type RiskLevel = 'low' | 'medium' | 'high';

/** Advice is returned as i18n keys so the UI can show it in any language. */
export type AdviceKey =
  | 'advice.mask'
  | 'advice.watch'
  | 'advice.hygiene'
  | 'advice.general'
  | 'advice.breath'
  | 'advice.gut'
  | 'advice.verified'
  | 'advice.recovered'
  | 'advice.air'
  | 'advice.droplet'
  | 'advice.contact'
  | 'advice.water'
  | 'advice.vaccine';

export interface Assessment {
  level: RiskLevel;
  distanceKm: number;
  ageMin: number;
  advice: AdviceKey[];
}

export function assess(alert: Alert, me: LatLng | null, now: number): Assessment {
  const km = me ? distanceKm(me, alert) : Infinity;
  const ageMin = Math.max(0, Math.round((now - alert.createdAt) / 60_000));

  if (alert.kind === 'clear') return { level: 'low', distanceKm: km, ageMin, advice: ['advice.recovered'] };

  // Severity counts most, then proximity, then freshness.
  let score = alert.severity * 2;
  if (km <= 0.3) score += 3;
  else if (km <= 1) score += 2;
  else if (km <= 5) score += 1;
  else score -= 1;
  if (ageMin > 6 * 60) score -= 1;

  const level: RiskLevel = score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low';
  const symptoms = maskToSymptoms(alert.symptoms);
  const advice: AdviceKey[] =
    level === 'high' ? ['advice.mask', 'advice.watch'] : level === 'medium' ? ['advice.hygiene'] : ['advice.general'];
  const disease = diseaseInfo(alert.disease);
  if (disease?.route) advice.push(`advice.${disease.route}`);
  if (symptoms.includes('breath')) advice.push('advice.breath');
  if ((symptoms.includes('diarrhea') || symptoms.includes('vomiting')) && disease?.route !== 'water') advice.push('advice.gut');
  if (disease?.vaccine) advice.push('advice.vaccine');
  if (symptoms.includes('diagnosed')) advice.push('advice.verified');

  return { level, distanceKm: km, ageMin, advice };
}

/** Worst level among a set of assessments, or null when there are none. */
export function worstLevel(levels: RiskLevel[]): RiskLevel | null {
  if (levels.includes('high')) return 'high';
  if (levels.includes('medium')) return 'medium';
  return levels.length ? 'low' : null;
}
