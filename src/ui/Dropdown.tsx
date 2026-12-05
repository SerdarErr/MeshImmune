import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { colors, fonts, radius, space, type } from '../theme';
import { Icon } from './Icon';

export interface DropdownOption<V> {
  value: V;
  label: string;
}

interface Props<V> {
  label: string;
  options: DropdownOption<V>[];
  value: V;
  onChange: (v: V) => void;
  searchPlaceholder: string;
}

/**
 * A select field that opens a list right under itself.
 * Long lists get a search box; the list scrolls inside the page.
 */
export function Dropdown<V extends string | null>({ label, options, value, onChange, searchPlaceholder }: Props<V>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value) ?? options[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? options.filter((o) => o.label.toLocaleLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggle = () => {
    Haptics.selectionAsync().catch(() => undefined);
    setOpen((o) => !o);
    setQuery('');
  };

  const choose = (v: V) => {
    Haptics.selectionAsync().catch(() => undefined);
    onChange(v);
    setOpen(false);
    setQuery('');
  };

  return (
    <View>
      <Pressable
        onPress={toggle}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected.label }}
        accessibilityState={{ expanded: open }}
        style={[styles.field, open && styles.fieldOpen]}
      >
        <Text style={[styles.value, selected.value === null && styles.placeholder]} numberOfLines={1}>
          {selected.label}
        </Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="chevron" size={20} color={colors.inkSoft} />
        </View>
      </Pressable>

      {open && (
        <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={styles.panel}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.inkSoft}
            style={styles.search}
            autoCorrect={false}
            accessibilityLabel={searchPlaceholder}
          />
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {filtered.map((o) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={String(o.value)}
                  onPress={() => choose(o.value)}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.option, pressed && styles.optionPressed, on && styles.optionOn]}
                >
                  <View style={styles.optionLabel}>
                    {on && <View style={styles.dot} />}
                    <Text style={[styles.optionText, on && styles.optionTextOn]}>{o.label}</Text>
                  </View>
                  {on && <Icon name="check" size={20} color={colors.hema} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 56,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingHorizontal: space(4),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
  },
  fieldOpen: { borderColor: colors.hema },
  value: { fontFamily: fonts.bodySemi, fontSize: 17, color: colors.ink, flex: 1 },
  placeholder: { fontFamily: fonts.bodyMedium, color: colors.inkSoft },
  panel: {
    marginTop: space(2),
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    padding: space(2),
    shadowColor: colors.ink,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  search: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.glass,
    borderRadius: radius.s,
    paddingHorizontal: space(3),
    minHeight: 44,
    marginBottom: space(1),
  },
  list: { maxHeight: 320 },
  option: {
    minHeight: 48,
    borderRadius: radius.s,
    paddingHorizontal: space(3),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionPressed: { backgroundColor: colors.glass },
  optionOn: { backgroundColor: colors.picked },
  optionLabel: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.hema, marginRight: space(2) },
  optionText: { ...type.body, color: colors.ink, flex: 1 },
  optionTextOn: { fontFamily: fonts.bodySemi },
});
