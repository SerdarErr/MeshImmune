import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISEASES, severityOf, SYMPTOMS, symptomsToMask, type DiseaseKey } from '../core/protocol';
import { useApp, type ReportResult } from '../state/AppContext';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { colors, fonts, radius, severityColor, space, type } from '../theme';

/** Diseases shown before "show more": the most common ones. */
const COMMON_COUNT = 8;

export function ReportScreen() {
  const { t, report, cooldownMin } = useApp();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string[]>([]);
  const [disease, setDisease] = useState<DiseaseKey | null>(null);
  /** Symptoms filled in by the chosen disease, so switching disease can take them back out. */
  const [autoPicked, setAutoPicked] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const mask = symptomsToMask(picked);
  const severity = severityOf(mask, disease ?? undefined);
  const meterColor = severityColor[severity];
  const canSend = mask !== 0 || disease !== null;

  const visibleDiseases = showAll ? DISEASES : DISEASES.slice(0, COMMON_COUNT);
  const hiddenCount = DISEASES.length - COMMON_COUNT;

  const pickDisease = (key: DiseaseKey | null) => {
    Haptics.selectionAsync().catch(() => undefined);
    const manual = picked.filter((k) => !autoPicked.includes(k));
    const typical: string[] = key ? [...(DISEASES.find((d) => d.key === key)?.symptoms ?? [])] : [];
    const added = typical.filter((k) => !manual.includes(k));
    setDisease(key);
    setPicked([...manual, ...added]);
    setAutoPicked(added);
  };

  const reset = () => {
    setPicked([]);
    setAutoPicked([]);
    setDisease(null);
  };

  const toggle = (key: string) => {
    Haptics.selectionAsync().catch(() => undefined);
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  };

  const explain = (r: ReportResult) => {
    if (r === 'limited') Alert.alert(t('report.limited', { min: cooldownMin || 30 }));
    if (r === 'offline') Alert.alert(t('report.offline'));
  };

  const send = () =>
    Alert.alert(t('report.confirm.title'), t('report.confirm.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.share'),
        onPress: async () => {
          const r = await report('alert', mask, disease ?? undefined);
          if (r !== 'ok') return explain(r);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          reset();
          Alert.alert(t('report.sent.title'), t('report.sent.body'));
        },
      },
    ]);

  const recovered = async () => {
    const r = await report('clear', 0);
    if (r !== 'ok') return explain(r);
    Alert.alert(t('report.clear.sent'));
  };

  const locked = cooldownMin > 0;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space(6) }]}>
      <Text style={styles.title} accessibilityRole="header">{t('report.title')}</Text>
      <Text style={styles.lead}>{t('report.lead')}</Text>

      <View style={styles.block}>
        <Text style={styles.section} accessibilityRole="header">{t('report.disease')}</Text>
        <Text style={styles.hint}>{t('report.diseaseHint')}</Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('report.disease')}>
          {[null, ...visibleDiseases.map((d) => d.key)].map((key) => {
            const on = disease === key;
            return (
              <Pressable
                key={key ?? 'unknown'}
                onPress={() => pickDisease(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.chip, on && styles.chipOn, key === null && !on && styles.chipQuiet]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{t(key ? `disease.${key}` : 'disease.unknown')}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setShowAll((v) => !v)}
            accessibilityRole="button"
            style={styles.more}
            hitSlop={8}
          >
            <Text style={styles.moreText}>{showAll ? t('report.showLess') : t('report.showMore', { n: hiddenCount })}</Text>
          </Pressable>
        </View>
      </View>

      <Text style={[styles.section, styles.sectionGap]} accessibilityRole="header">{t('report.symptoms')}</Text>
      <View style={styles.grid}>
        {SYMPTOMS.map((s) => {
          const on = picked.includes(s.key);
          return (
            <Pressable
              key={s.key}
              onPress={() => toggle(s.key)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={[styles.tile, on && styles.tileOn]}
            >
              <View style={[styles.box, on && styles.boxOn]}>{on && <Icon name="check" size={16} color={colors.white} />}</View>
              <Text style={[styles.tileText, on && styles.tileTextOn]}>{t(`sym.${s.key}`)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.meterWrap} accessible accessibilityLabel={`${t('report.severity')}: ${t(`severity.${severity}` as 'severity.0')}`}>
        <View style={styles.meterHead}>
          <Text style={styles.meterLabel}>{t('report.severity')}</Text>
          <Text style={[styles.meterValue, { color: severity ? meterColor : colors.inkSoft }]}>
            {t(`severity.${severity}` as 'severity.0')}
          </Text>
        </View>
        <View style={styles.meter}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.seg, { backgroundColor: severity >= n ? meterColor : colors.sunken }]} />
          ))}
        </View>
      </View>

      <Button
        label={locked ? t('report.cooldown', { min: cooldownMin }) : t('report.send')}
        variant="danger"
        disabled={!canSend || locked}
        onPress={send}
      />
      <Button label={t('report.recovered')} variant="quiet" disabled={locked} onPress={recovered} />
      <Text style={styles.note}>{t('report.disclaimer')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
  wrap: { paddingHorizontal: space(6), paddingBottom: 140, gap: space(4) },
  title: { ...type.h1, color: colors.ink },
  lead: { ...type.body, color: colors.inkSoft },
  block: { gap: space(2), marginTop: space(2) },
  section: { ...type.h3, color: colors.ink },
  sectionGap: { marginTop: space(3), marginBottom: -space(1) },
  hint: { ...type.small, color: colors.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(1) },
  chip: { minHeight: 40, borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: space(4), justifyContent: 'center' },
  chipOn: { backgroundColor: colors.ink },
  chipQuiet: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.line },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  chipTextOn: { fontFamily: fonts.bodySemi, color: colors.white },
  more: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space(2) },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.hema },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(1) },
  tile: {
    width: '48.8%',
    minHeight: 64,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    padding: space(3.5),
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  tileOn: { backgroundColor: colors.hema },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: 'rgba(255,255,255,0.6)', backgroundColor: 'rgba(255,255,255,0.16)' },
  tileText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 19, color: colors.ink, flex: 1 },
  tileTextOn: { fontFamily: fonts.bodySemi, color: colors.white },
  meterWrap: { gap: space(2.5), marginVertical: space(2) },
  meterHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  meterLabel: { ...type.bodyStrong, color: colors.ink },
  meterValue: { fontFamily: fonts.displayBold, fontSize: 20 },
  meter: { flexDirection: 'row', gap: space(1.5) },
  seg: { flex: 1, height: 8, borderRadius: 4 },
  note: { ...type.small, color: colors.inkSoft, textAlign: 'center', marginTop: space(1) },
});
