import type { Translate } from '../i18n';

export function formatDistance(km: number, t: Translate): string {
  if (!Number.isFinite(km)) return '';
  if (km < 1) return t('dist.m', { n: Math.max(50, Math.round((km * 1000) / 50) * 50) });
  return t('dist.km', { n: km < 10 ? km.toFixed(1) : Math.round(km) });
}

export function formatAgo(ms: number, now: number, t: Translate): string {
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return t('time.now');
  if (min < 60) return t('time.min', { n: min });
  return t('time.hour', { n: Math.floor(min / 60) });
}
