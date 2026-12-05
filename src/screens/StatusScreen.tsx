import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMesh } from '../state/MeshContext';
import { MsgType } from '../core/protocol';
import { colors, levelColor, space } from '../theme';

export function StatusScreen({ onOpenAlerts }: { onOpenAlerts: () => void }) {
  const { running, error, alerts, relayed, peers, mode } = useMesh();
  const lastDay = alerts.filter(
    (a) => a.message.type === MsgType.Alert && Date.now() - a.receivedAt < 24 * 60 * 60_000,
  );
  const worst = lastDay.some((a) => a.exposure.level === 'high')
    ? 'high'
    : lastDay.some((a) => a.exposure.level === 'medium')
      ? 'medium'
      : lastDay.length > 0
        ? 'low'
        : null;

  const headline =
    worst === 'high'
      ? 'Yakın çevrende yüksek riskli bildirim var'
      : worst === 'medium'
        ? 'Çevrende belirti bildirildi'
        : worst === 'low'
          ? 'Uzak bir bildirim alındı'
          : 'Çevrende bildirim yok';

  const tone = worst ? levelColor[worst] : { fg: colors.accent, bg: colors.accentSoft };

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.brand}>MeshImmune</Text>
      <Text style={styles.sub}>Telefonlardan oluşan yerel bağışıklık ağı</Text>

      <View style={[styles.hero, { backgroundColor: tone.bg }]}>
        <Text style={[styles.heroTitle, { color: tone.fg }]}>{headline}</Text>
        <Text style={styles.heroBody}>
          Son 24 saatte {lastDay.length} bildirim alındı.
          {worst ? ' Ayrıntılar ve öneriler için uyarılara bak.' : ' İnternet gerekmeden çalışmaya devam ediyor.'}
        </Text>
        {worst && (
          <Pressable onPress={onOpenAlerts} style={[styles.button, { backgroundColor: tone.fg }]}>
            <Text style={styles.buttonText}>Uyarıları gör</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.row}>
        <Stat label="Ağ" value={error ? 'Hata' : running ? 'Açık' : 'Başlıyor'} />
        <Stat label="Yakındaki cihaz" value={peers === null ? '—' : String(peers)} />
        <Stat label="Aktarılan uyarı" value={String(relayed)} />
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Nasıl çalışır</Text>
        <Step n={1} text="Telefonun Bluetooth ile çevredeki MeshImmune telefonlarını dinler." />
        <Step n={2} text="Biri belirti bildirirse, anonim bir uyarı yakındaki telefonlara yayılır." />
        <Step n={3} text="Her telefon uyarıyı bir sonrakine aktarır; uyarı 4 adımda söner." />
        <Step n={4} text="Sen de risk seviyene göre önlem önerileri alırsın." />
      </View>

      <Text style={styles.mode}>
        {mode === 'demo' ? 'Demo modu: bildirimler simüle ediliyor. Gerçek ağ için Ayarlar’dan Bluetooth’u seç.' : 'Bluetooth ağı etkin.'}
      </Text>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={styles.step}>
      <Text style={styles.stepN}>{n}</Text>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space(5), gap: space(4) },
  brand: { fontSize: 30, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  sub: { fontSize: 15, color: colors.muted, marginTop: -space(3) },
  hero: { borderRadius: 20, padding: space(5), gap: space(2) },
  heroTitle: { fontSize: 22, fontWeight: '800', lineHeight: 28 },
  heroBody: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  button: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: space(4), paddingVertical: space(3), marginTop: space(2) },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  row: { flexDirection: 'row', gap: space(3) },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: space(4) },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.ink },
  statLabel: { fontSize: 13, color: colors.muted, marginTop: space(1) },
  error: { color: colors.high, fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: space(5), gap: space(3) },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  step: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  stepN: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, color: colors.accent, textAlign: 'center', lineHeight: 24, fontWeight: '700', overflow: 'hidden' },
  stepText: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 21 },
  mode: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
