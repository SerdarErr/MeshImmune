import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useMesh } from '../state/MeshContext';
import { maskToSymptoms, MsgType } from '../core/protocol';
import { colors, levelColor, space } from '../theme';

const LEVEL = { high: 'Yüksek risk', medium: 'Orta risk', low: 'Düşük risk' } as const;

function ago(ms: number): string {
  const min = Math.floor((Date.now() - ms) / 60_000);
  if (min < 1) return 'az önce';
  if (min < 60) return `${min} dk önce`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} sa önce` : `${Math.floor(h / 24)} gün önce`;
}

export function AlertsScreen() {
  const { alerts } = useMesh();

  return (
    <FlatList
      contentContainerStyle={styles.wrap}
      data={alerts}
      keyExtractor={(a) => `${a.message.id}-${a.receivedAt}`}
      ListHeaderComponent={<Text style={styles.title}>Uyarılar</Text>}
      ListEmptyComponent={
        <Text style={styles.empty}>Henüz uyarı yok. Yakınında biri belirti bildirirse burada görünür.</Text>
      }
      renderItem={({ item }) => {
        const { exposure, message } = item;
        const clear = message.type === MsgType.AllClear;
        const tone = clear ? { fg: colors.accent, bg: colors.accentSoft } : levelColor[exposure.level];
        const where =
          exposure.hops === 0
            ? `Doğrudan temas${exposure.distanceM !== null ? ` · ~${exposure.distanceM} m` : ''}`
            : `${exposure.hops} telefon üzerinden ulaştı`;
        return (
          <View style={styles.card}>
            <View style={styles.head}>
              <Text style={[styles.badge, { color: tone.fg, backgroundColor: tone.bg }]}>
                {clear ? 'İyileşti' : LEVEL[exposure.level]}
              </Text>
              <Text style={styles.time}>{ago(item.receivedAt)}</Text>
            </View>
            <Text style={styles.where}>{where}</Text>
            {!clear && (
              <Text style={styles.symptoms}>
                {maskToSymptoms(message.symptoms).map((s) => s.label).join(' · ')}
              </Text>
            )}
            {exposure.advice.map((a) => (
              <Text key={a} style={styles.advice}>
                • {a}
              </Text>
            ))}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space(5), gap: space(3) },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: space(1) },
  empty: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: space(4), gap: space(2) },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { fontSize: 13, fontWeight: '700', paddingHorizontal: space(3), paddingVertical: space(1), borderRadius: 999, overflow: 'hidden' },
  time: { fontSize: 13, color: colors.muted },
  where: { fontSize: 15, fontWeight: '600', color: colors.ink },
  symptoms: { fontSize: 15, color: colors.ink },
  advice: { fontSize: 14, color: colors.muted, lineHeight: 20 },
});
