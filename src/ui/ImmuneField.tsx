import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { distanceKm } from '../core/geo';
import type { LatLng, Member } from '../core/protocol';
import { colors, severityColor, type Tone } from '../theme';

interface Props {
  size: number;
  tone: Tone;
  me: LatLng | null;
  members: Member[];
  radiusKm: number;
  /** Changes whenever a fresh alert arrives; triggers one ripple. */
  pulseKey: number;
}

/** A closed, slightly irregular loop: reads as a cell membrane rather than a perfect circle. */
function membrane(cx: number, r: number, wobble: number, seed: number): string {
  const pts = 64;
  let d = '';
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const k = r + wobble * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 5 + seed * 2) * 0.4);
    const x = cx + Math.cos(a) * k;
    const y = cx + Math.sin(a) * k;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d + 'Z';
}

export function ImmuneField({ size, tone, me, members, radiusKm, pulseKey }: Props) {
  const reduced = useReducedMotion();
  const c = size / 2;
  const outer = c - 6;

  const breath = useSharedValue(0);
  const ripple = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    breath.value = withRepeat(withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduced, breath]);

  useEffect(() => {
    if (!pulseKey || reduced) return;
    ripple.value = 0;
    ripple.value = withSequence(withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }));
  }, [pulseKey, reduced, ripple]);

  const outerStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.97 + breath.value * 0.03 }, { rotate: `${breath.value * 6}deg` }] }));
  const innerStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - breath.value * 0.04 }, { rotate: `${-breath.value * 10}deg` }] }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: ripple.value >= 1 ? 0 : 0.55 * (1 - ripple.value),
    transform: [{ scale: 0.25 + ripple.value * 0.85 }],
  }));

  const rings = useMemo(
    () => ({
      outer: membrane(c, outer - 4, 4, 1.3),
      mid: membrane(c, outer * 0.68, 3, 2.1),
      inner: membrane(c, outer * 0.36, 2.5, 0.4),
    }),
    [c, outer],
  );

  // Project members onto the field: angle and distance from you, scaled to the radius.
  const dots = useMemo(() => {
    if (!me) return [];
    return members.slice(0, 160).map((m) => {
      const km = distanceKm(me, m);
      const f = Math.min(1, km / radiusKm) * (outer - 14);
      const dx = (m.lng - me.lng) * Math.cos((me.lat * Math.PI) / 180);
      const dy = m.lat - me.lat;
      const len = Math.hypot(dx, dy) || 1;
      return { id: m.id, x: c + (dx / len) * f, y: c - (dy / len) * f, severity: m.severity };
    });
  }, [me, members, radiusKm, c, outer]);

  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, rippleStyle]}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={outer} stroke={tone.fg} strokeWidth={3} fill="none" />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, outerStyle]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="cyto" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={tone.soft} stopOpacity={1} />
              <Stop offset="0.75" stopColor={tone.soft} stopOpacity={0.55} />
              <Stop offset="1" stopColor={tone.soft} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Path d={rings.outer} fill="url(#cyto)" stroke={tone.fg} strokeOpacity={0.35} strokeWidth={1.5} />
          <Path d={rings.mid} fill="none" stroke={tone.fg} strokeOpacity={0.22} strokeWidth={1} strokeDasharray="2 6" />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, innerStyle]}>
        <Svg width={size} height={size}>
          <Path d={rings.inner} fill={tone.fg} fillOpacity={0.1} stroke={tone.fg} strokeOpacity={0.4} strokeWidth={1.25} />
        </Svg>
      </Animated.View>

      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {dots.map((d) =>
          d.severity ? (
            <React.Fragment key={d.id}>
              <Circle cx={d.x} cy={d.y} r={9} fill={severityColor[d.severity]} fillOpacity={0.18} />
              <Circle cx={d.x} cy={d.y} r={4.5} fill={severityColor[d.severity]} />
            </React.Fragment>
          ) : (
            <Circle key={d.id} cx={d.x} cy={d.y} r={2.6} fill={colors.ink} fillOpacity={0.45} />
          ),
        )}
        <Circle cx={c} cy={c} r={13} fill={colors.surface} />
        <Circle cx={c} cy={c} r={7} fill={tone.fg} />
      </Svg>
    </View>
  );
}
