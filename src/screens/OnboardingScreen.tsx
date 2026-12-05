import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES } from '../i18n';
import { useApp } from '../state/AppContext';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { ImmuneField } from '../ui/ImmuneField';
import { colors, fonts, radius, space, tones, type } from '../theme';

/** First launch: pick a language, then a short promise and the location request. */
export function OnboardingScreen() {
  const { t, lang, setLang, finishOnboarding } = useApp();
  const [step, setStep] = useState<'lang' | 'intro'>('lang');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  if (step === 'lang') {
    return (
      <ScrollView style={styles.root} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space(10), paddingBottom: insets.bottom + space(6) }]}>
        <Text style={styles.brand}>MeshImmune</Text>
        <Text style={styles.title}>{t('lang.title')}</Text>
        <View style={styles.langs}>
          {LANGUAGES.map((l) => {
            const on = (lang ?? 'en') === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => setLang(l.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.lang, on && styles.langOn]}
              >
                <Text style={[styles.langName, on && styles.langNameOn]}>{l.name}</Text>
                {on && <Icon name="check" color={colors.white} />}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint}>{t('lang.hint')}</Text>
        <Button label={t('common.continue')} onPress={() => { if (!lang) setLang('en'); setStep('intro'); }} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space(6), paddingBottom: insets.bottom + space(6) }]}>
      <View style={styles.fieldWrap}>
        <ImmuneField size={Math.min(width - space(20), 280)} tone={tones.low} me={null} members={[]} radiusKm={1} pulseKey={0} />
      </View>
      <Text style={styles.hero}>{t('intro.title')}</Text>
      <Text style={styles.lead}>{t('intro.body')}</Text>
      <View style={styles.points}>
        {(['intro.point1', 'intro.point2', 'intro.point3'] as const).map((k) => (
          <View key={k} style={styles.point}>
            <View style={styles.pointDot} />
            <Text style={styles.pointText}>{t(k)}</Text>
          </View>
        ))}
      </View>
      <Button label={t('intro.allow')} onPress={() => finishOnboarding(true)} />
      <Button label={t('intro.demo')} variant="quiet" onPress={() => finishOnboarding(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
  wrap: { paddingHorizontal: space(6), gap: space(5) },
  brand: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.hema },
  title: { ...type.h1, color: colors.ink },
  langs: { gap: space(2) },
  lang: {
    minHeight: 60,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    paddingHorizontal: space(5),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langOn: { backgroundColor: colors.hema },
  langName: { fontFamily: fonts.displayMedium, fontSize: 22, color: colors.ink, letterSpacing: -0.3 },
  langNameOn: { fontFamily: fonts.displayBold, color: colors.white },
  hint: { ...type.small, color: colors.inkSoft },
  fieldWrap: { alignItems: 'center', marginBottom: space(2) },
  hero: { ...type.hero, color: colors.ink },
  lead: { ...type.body, fontSize: 18, lineHeight: 26, color: colors.inkSoft },
  points: { gap: space(3), marginBottom: space(2) },
  point: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  pointDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.hema, marginTop: 8 },
  pointText: { ...type.body, color: colors.ink, flex: 1 },
});
