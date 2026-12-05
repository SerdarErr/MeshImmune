import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, radius, space } from '../theme';
import { Icon, type IconName } from './Icon';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  icon: IconName;
  badge?: number;
}

/** Floating frosted bar; the active tab gets a filled violet pill. */
export function TabBar<K extends string>({ items, active, onChange }: { items: TabItem<K>[]; active: K; onChange: (k: K) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space(3)) }]}>
      <BlurView intensity={60} tint="light" style={styles.bar} accessibilityRole="tablist">
        {items.map((item) => {
          const on = item.key === active;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
              onPress={() => {
                if (!on) Haptics.selectionAsync().catch(() => undefined);
                onChange(item.key);
              }}
              style={[styles.tab, on && styles.tabOn]}
            >
              <View>
                <Icon name={item.icon} size={22} color={on ? colors.white : colors.inkSoft} />
                {!!item.badge && <View style={styles.badge} />}
              </View>
              {on && <Text style={styles.label} numberOfLines={1}>{item.label}</Text>}
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    gap: space(1),
    padding: space(1.5),
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  tab: {
    height: 48,
    minWidth: 48,
    borderRadius: radius.pill,
    paddingHorizontal: space(3),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
  },
  tabOn: { backgroundColor: colors.hema, paddingHorizontal: space(4) },
  label: { color: colors.white, fontFamily: fonts.bodySemi, fontSize: 15 },
  badge: {
    position: 'absolute',
    top: -1,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.eosin,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
});
