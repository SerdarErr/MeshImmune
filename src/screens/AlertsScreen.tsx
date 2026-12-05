import React from 'react';
import { FlatList, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assess } from '../core/risk';
import { useApp } from '../state/AppContext';
import { AlertRow } from '../ui/AlertRow';
import { colors, space, type } from '../theme';

export function AlertsScreen() {
  const { t, alerts, position } = useApp();
  const insets = useSafeAreaInsets();
  const now = Date.now();

  return (
    <FlatList
      style={styles.root}
      contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space(6) }]}
      data={alerts}
      keyExtractor={(x) => x.alert.id}
      ListHeaderComponent={<Text style={styles.title} accessibilityRole="header">{t('alerts.title')}</Text>}
      ListEmptyComponent={<Text style={styles.empty}>{t('alerts.empty')}</Text>}
      renderItem={({ item }) => <AlertRow item={item} a={assess(item.alert, position, now)} t={t} now={now} />}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
  wrap: { paddingHorizontal: space(6), paddingBottom: 140, gap: space(3) },
  title: { ...type.h1, color: colors.ink, marginBottom: space(2) },
  empty: { ...type.body, color: colors.inkSoft },
});
