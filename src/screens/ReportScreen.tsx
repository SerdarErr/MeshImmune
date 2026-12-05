import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMesh } from '../state/MeshContext';
import { severityFromMask, SYMPTOMS, symptomsToMask } from '../core/protocol';
import { colors, space } from '../theme';

const SEVERITY = ['Belirti seçilmedi', 'Hafif', 'Orta', 'Ciddi'];

export function ReportScreen() {
  const { report, allClear, cooldownMin } = useMesh();
  const [picked, setPicked] = useState<string[]>([]);
  const mask = symptomsToMask(picked);
  const severity = severityFromMask(mask);

  const toggle = (key: string) =>
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const send = () => {
    Alert.alert(
      'Belirtileri paylaş',
      'Kimliğin, konumun veya telefon bilgin paylaşılmaz. Yalnızca seçtiğin belirtiler anonim olarak yakındaki telefonlara gönderilir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Paylaş',
          onPress: async () => {
            const ok = await report(mask);
            if (ok) {
              setPicked([]);
              Alert.alert('Gönderildi', 'Çevrendekiler uyarıldı. Lütfen kendini izole et ve bir sağlık kuruluşuna danış.');
            } else {
              Alert.alert('Biraz bekle', 'Kötüye kullanımı önlemek için 30 dakikada bir bildirim yapılabilir.');
            }
          },
        },
      ],
    );
  };

  const recovered = async () => {
    const ok = await allClear();
    Alert.alert(ok ? 'Teşekkürler' : 'Biraz bekle', ok ? 'İyileştiğin çevrene bildirildi.' : `${cooldownMin} dakika sonra tekrar dene.`);
  };

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Belirti bildir</Text>
      <Text style={styles.lead}>
        Kendini hasta hissediyorsan belirtilerini seç. Uyarı, yakındaki telefonlara internet olmadan ulaşır.
      </Text>

      <View style={styles.grid}>
        {SYMPTOMS.map((s) => {
          const on = picked.includes(s.key);
          return (
            <Pressable
              key={s.key}
              onPress={() => toggle(s.key)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.severity}>Tahmini şiddet: {SEVERITY[severity]}</Text>

      <Pressable
        onPress={send}
        disabled={mask === 0 || cooldownMin > 0}
        style={[styles.primary, (mask === 0 || cooldownMin > 0) && styles.disabled]}
      >
        <Text style={styles.primaryText}>
          {cooldownMin > 0 ? `${cooldownMin} dk sonra tekrar bildirebilirsin` : 'Anonim olarak paylaş'}
        </Text>
      </Pressable>

      <Pressable onPress={recovered} style={styles.secondary}>
        <Text style={styles.secondaryText}>İyileştim, çevreme bildir</Text>
      </Pressable>

      <Text style={styles.note}>
        MeshImmune tıbbi tanı koymaz. Acil bir durumda 112’yi ara.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space(5), gap: space(4) },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  lead: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 15, color: colors.ink },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  severity: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  primary: { backgroundColor: colors.high, borderRadius: 14, padding: space(4), alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  secondary: { borderRadius: 14, padding: space(4), alignItems: 'center', borderWidth: 1, borderColor: colors.accent },
  secondaryText: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  note: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
