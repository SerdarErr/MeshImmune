import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assess, worstLevel } from '../core/risk';
import { useApp } from '../state/AppContext';
import { AlertRow } from '../ui/AlertRow';
import { Button } from '../ui/Button';
import { ImmuneField } from '../ui/ImmuneField';
import { colors, fonts, radius, space, tones, type } from '../theme';

export function HomeScreen({ onOpenMap }: { onOpenMap: () => void }) {
  const { t, position, members, alerts, radiusKm, status, demoActive: demo, locationOn, lastAlertAt } = useApp();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const now = Date.now();

  const scored = useMemo(
    () => alerts.map((item) => ({ item, a: assess(item.alert, position, now) })).filter((x) => x.a.distanceKm <= radiusKm),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alerts, position, radiusKm],
  );
  const active = scored.filter((x) => x.item.alert.kind === 'alert');
  const worst = worstLevel(active.map((x) => x.a.level));
  const tone = worst ? tones[worst] : tones.clear;
  const headline = t(worst ? `home.status.${worst}` : 'home.status.clear');

  const conn = demo
    ? t('home.conn.demo')
    : status === 'online'
      ? t('home.conn.online')
      : t('home.conn.offline');
  const connColor = demo ? colors.hema : status === 'online' ? colors.cell : colors.amber;

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingTop: insets.top + space(4), paddingBottom: 140 }}>
      <View style={styles.top}>
        <Text style={styles.brand}>MeshImmune</Text>
        <View style={styles.conn} accessibilityLabel={conn}>
          <View style={[styles.connDot, { backgroundColor: connColor }]} />
          <Text style={styles.connText}>{locationOn || demo ? conn : t('home.conn.nolocation')}</Text>
        </View>
      </View>

      <View style={styles.field}>
        <ImmuneField
          size={Math.min(width - space(10), 360)}
          tone={tone}
          me={position}
          members={members}
          radiusKm={radiusKm}
          pulseKey={lastAlertAt}
        />
      </View>

      <View style={styles.pad}>
        <Text style={[styles.headline, { color: worst ? tone.fg : colors.ink }]} accessibilityRole="header">
          {headline}
        </Text>
        <Text style={styles.summary}>{t('home.summary', { count: active.length, radius: radiusKm })}</Text>

        <View style={styles.stats}>
          <Stat value={members.length} label={t('home.stat.people')} />
          <View style={styles.rule} />
          <Stat value={active.length} label={t('home.stat.reports')} />
          <View style={styles.rule} />
          <Stat value={`${radiusKm} km`} label={t('home.stat.radius')} />
        </View>

        <Text style={styles.section} accessibilityRole="header">{t('home.latest')}</Text>
        {scored.length === 0 ? (
          <Text style={styles.empty}>{t('home.empty')}</Text>
        ) : (
          <View style={styles.list}>
            {scored.slice(0, 3).map(({ item, a }) => (
              <AlertRow key={item.alert.id} item={item} a={a} t={t} now={now} compact />
            ))}
          </View>
        )}
        <Button label={t('home.openMap')} variant="quiet" onPress={onOpenMap} style={styles.mapBtn} />
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space(6) },
  brand: { fontFamily: fonts.displayBold, fontSize: 20, color: colors.hema, letterSpacing: -0.3 },
  conn: { flexDirection: 'row', alignItems: 'center', gap: space(2), backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space(3), paddingVertical: space(1.5) },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  connText: { ...type.small, color: colors.ink },
  field: { alignItems: 'center', marginVertical: space(4) },
  pad: { paddingHorizontal: space(6), gap: space(3) },
  headline: { ...type.h1 },
  summary: { ...type.body, color: colors.inkSoft },
  stats: { flexDirection: 'row', alignItems: 'stretch', marginVertical: space(3) },
  stat: { flex: 1, gap: space(1) },
  statValue: { ...type.number, color: colors.ink },
  statLabel: { ...type.small, color: colors.inkSoft },
  rule: { width: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginHorizontal: space(3) },
  section: { ...type.h3, color: colors.ink, marginTop: space(2) },
  empty: { ...type.body, color: colors.inkSoft },
  list: { gap: space(2) },
  mapBtn: { marginTop: space(3) },
});
