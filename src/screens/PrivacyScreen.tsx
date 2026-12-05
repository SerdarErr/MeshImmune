import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMesh, type Mode } from '../state/MeshContext';
import { colors, space } from '../theme';

const MODES: { key: Mode; title: string; body: string }[] = [
  { key: 'ble', title: 'Bluetooth ağı', body: 'Gerçek cihazlar arasında çalışır. Android’de uyarı alır ve aktarır; iOS’ta yalnızca alır.' },
  { key: 'demo', title: 'Demo', body: 'Yakındaki telefonları ve bildirimleri simüle eder. Uygulamayı denemek için.' },
];

export function PrivacyScreen() {
  const { mode, setMode, clearHistory } = useMesh();

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Ayarlar</Text>

      <Text style={styles.section}>Bağlantı</Text>
      {MODES.map((m) => (
        <Pressable
          key={m.key}
          onPress={() => setMode(m.key)}
          style={[styles.option, mode === m.key && styles.optionOn]}
          accessibilityRole="radio"
          accessibilityState={{ checked: mode === m.key }}
        >
          <Text style={styles.optionTitle}>{m.title}</Text>
          <Text style={styles.optionBody}>{m.body}</Text>
        </Pressable>
      ))}

      <Text style={styles.section}>Gizlilik</Text>
      <View style={styles.card}>
        {[
          'Hesap, telefon numarası veya konum yok.',
          'Her 15 dakikada değişen rastgele bir kimlik kullanılır; seni takip etmek mümkün değil.',
          'Uyarılar sunucuya gitmez, yalnızca Bluetooth ile telefondan telefona geçer.',
          'Uyarılar 24 saat sonra geçersiz olur ve en fazla 4 telefon öteye ulaşır.',
          'Geçmiş yalnızca bu telefonda saklanır.',
        ].map((t) => (
          <Text key={t} style={styles.point}>
            • {t}
          </Text>
        ))}
      </View>

      <Pressable
        style={styles.danger}
        onPress={() =>
          Alert.alert('Geçmişi sil', 'Bu telefondaki tüm uyarılar silinsin mi?', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Sil', style: 'destructive', onPress: clearHistory },
          ])
        }
      >
        <Text style={styles.dangerText}>Uyarı geçmişini sil</Text>
      </Pressable>

      <Text style={styles.foot}>MeshImmune · açık kaynak · MIT lisansı</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space(5), gap: space(3) },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', marginTop: space(3) },
  option: { backgroundColor: colors.surface, borderRadius: 16, padding: space(4), borderWidth: 2, borderColor: 'transparent', gap: space(1) },
  optionOn: { borderColor: colors.accent },
  optionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  optionBody: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: space(4), gap: space(2) },
  point: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  danger: { padding: space(4), alignItems: 'center', marginTop: space(2) },
  dangerText: { color: colors.high, fontSize: 15, fontWeight: '700' },
  foot: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
