import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MeshProvider, useMesh } from './src/state/MeshContext';
import { StatusScreen } from './src/screens/StatusScreen';
import { ReportScreen } from './src/screens/ReportScreen';
import { AlertsScreen } from './src/screens/AlertsScreen';
import { PrivacyScreen } from './src/screens/PrivacyScreen';
import { colors, space } from './src/theme';

const TABS = [
  { key: 'status', label: 'Ağ' },
  { key: 'report', label: 'Bildir' },
  { key: 'alerts', label: 'Uyarılar' },
  { key: 'privacy', label: 'Ayarlar' },
] as const;
type Tab = (typeof TABS)[number]['key'];

function Shell() {
  const [tab, setTab] = useState<Tab>('status');
  const { alerts } = useMesh();
  const unseen = alerts.filter((a) => Date.now() - a.receivedAt < 60 * 60_000).length;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <View style={styles.body}>
        {tab === 'status' && <StatusScreen onOpenAlerts={() => setTab('alerts')} />}
        {tab === 'report' && <ReportScreen />}
        {tab === 'alerts' && <AlertsScreen />}
        {tab === 'privacy' && <PrivacyScreen />}
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabActive]}>
              {t.label}
              {t.key === 'alerts' && unseen > 0 ? ` · ${unseen}` : ''}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MeshProvider>
        <Shell />
      </MeshProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  tabs: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  tab: { flex: 1, paddingVertical: space(4), alignItems: 'center' },
  tabText: { fontSize: 15, color: colors.muted, fontWeight: '500' },
  tabActive: { color: colors.accent, fontWeight: '700' },
});
