import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { maskToSymptoms } from '../core/protocol';
import type { Assessment } from '../core/risk';
import type { Translate } from '../i18n';
import type { StoredAlert } from '../state/AppContext';
import { colors, fonts, radius, space, tones, type } from '../theme';
import { formatAgo, formatDistance } from './format';

interface Props {
  item: StoredAlert;
  a: Assessment;
  t: Translate;
  now: number;
  compact?: boolean;
}

/** One report: a coloured spine shows the risk at a glance, text carries the detail. */
export function AlertRow({ item, a, t, now, compact }: Props) {
  const clear = item.alert.kind === 'clear';
  const tone = clear ? tones.clear : tones[a.level];
  const symptoms = maskToSymptoms(item.alert.symptoms).map((k) => t(`sym.${k}`));
  const disease = item.alert.disease ? t(`disease.${item.alert.disease}`) : null;
  const meta = [formatDistance(a.distanceKm, t), formatAgo(item.alert.createdAt, now, t)].filter(Boolean).join(', ');

  return (
    <View style={styles.row} accessible accessibilityLabel={`${clear ? t('alerts.recovered') : t(`level.${a.level}`)}. ${disease ? disease + '. ' : ''}${symptoms.join(', ')}. ${meta}`}>
      <View style={[styles.spine, { backgroundColor: tone.fg }]} />
      <View style={styles.body}>
        <View style={styles.head}>
          <Text style={[styles.level, { color: tone.fg }]}>{clear ? t('alerts.recovered') : t(`level.${a.level}`)}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        {!clear && disease && <Text style={styles.disease}>{disease}</Text>}
        {!clear && symptoms.length > 0 && (
          <Text style={disease ? styles.symptomsSub : styles.symptoms}>{symptoms.join(', ')}</Text>
        )}
        {!compact &&
          a.advice.map((key) => (
            <View key={key} style={styles.adviceRow}>
              <View style={[styles.dot, { backgroundColor: tone.fg }]} />
              <Text style={styles.advice}>{t(key)}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.m, overflow: 'hidden' },
  spine: { width: 5 },
  body: { flex: 1, padding: space(4), gap: space(2) },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space(3) },
  level: { fontFamily: fonts.bodyBold, fontSize: 15 },
  meta: { ...type.small, color: colors.inkSoft, flexShrink: 1, textAlign: 'right' },
  disease: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 24, letterSpacing: -0.2, color: colors.ink },
  symptoms: { ...type.bodyStrong, color: colors.ink },
  symptomsSub: { ...type.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  adviceRow: { flexDirection: 'row', gap: space(2.5), alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, opacity: 0.7 },
  advice: { ...type.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft, flex: 1 },
});
