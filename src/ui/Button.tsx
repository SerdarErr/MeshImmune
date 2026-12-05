import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { colors, fonts, radius, space } from '../theme';

type Variant = 'primary' | 'danger' | 'quiet';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const BG: Record<Variant, string> = { primary: colors.hema, danger: colors.eosin, quiet: 'transparent' };
const FG: Record<Variant, string> = { primary: colors.white, danger: colors.white, quiet: colors.hema };

/** Press answers with a small squash and a light haptic, so every tap feels received. */
export function Button({ label, onPress, variant = 'primary', disabled, style }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPressIn={() => (scale.value = withSpring(0.97, { damping: 20, stiffness: 400 }))}
        onPressOut={() => (scale.value = withSpring(1, { damping: 14, stiffness: 300 }))}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          onPress();
        }}
        style={[
          styles.base,
          { backgroundColor: BG[variant] },
          variant === 'quiet' && styles.quiet,
          disabled && styles.disabled,
        ]}
      >
        <Text style={[styles.label, { color: FG[variant] }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.m,
    paddingHorizontal: space(5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  quiet: { borderWidth: 1.5, borderColor: colors.hema },
  disabled: { opacity: 0.38 },
  label: { fontFamily: fonts.bodyBold, fontSize: 17, letterSpacing: 0.1 },
});
