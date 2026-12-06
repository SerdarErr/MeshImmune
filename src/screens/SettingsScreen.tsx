import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSafeRelayUrl, RADIUS_CHOICES_KM } from '../core/protocol';
import { LANGUAGES } from '../i18n';
import { useApp } from '../state/AppContext';
import { Button } from '../ui/Button';
import { Segmented } from '../ui/Segmented';
import { colors, fonts, radius, space, type } from '../theme';

export function SettingsScreen() {
  const app = useApp();
  const { t } = app;
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState(app.serverUrl);
  const urlValid = isSafeRelayUrl(url.trim());

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space(6) }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.title} accessibilityRole="header">{t('settings.title')}</Text>

      <Section title={t('settings.language')}>
        <View style={styles.langs}>
          {LANGUAGES.map((l) => {
            const on = (app.lang ?? 'en') === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => app.setLang(l.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.lang, on && styles.langOn]}
              >
                <Text style={[styles.langText, on && styles.langTextOn]}>{l.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title={t('settings.radius')} hint={t('settings.radiusHint')}>
        <Segmented
          accessibilityLabel={t('settings.radius')}
          options={RADIUS_CHOICES_KM.map((km) => ({ value: km, label: `${km} km` }))}
          value={app.radiusKm}
          onChange={app.setRadius}
        />
      </Section>

      <Section title={t('settings.connection')}>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{t('settings.demo')}</Text>
            <Text style={styles.hint}>{t('settings.demoHint')}</Text>
          </View>
          <Switch
            value={app.demo}
            onValueChange={app.setDemo}
            trackColor={{ true: colors.hema, false: colors.line }}
            thumbColor={colors.white}
            accessibilityLabel={t('settings.demo')}
          />
        </View>
        {!app.demo && (
          <View style={styles.server}>
            <Text style={styles.rowTitle}>{t('settings.server')}</Text>
            <TextInput
              value={url}
              onChangeText={setUrl}
              placeholder="wss://relay.example.org/ws"
              placeholderTextColor={colors.inkSoft}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.input}
              accessibilityLabel={t('settings.server')}
            />
            <Text style={styles.hint}>{t('settings.serverHint')}</Text>
            <Button label={t('common.save')} disabled={!urlValid || url.trim() === app.serverUrl} onPress={() => app.setServerUrl(url)} />
          </View>
        )}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{t('settings.background')}</Text>
            <Text style={styles.hint}>
              {app.pushState === 'denied'
                ? t('settings.backgroundDenied')
                : app.pushState === 'unavailable'
                  ? t('settings.backgroundUnavailable')
                  : t('settings.backgroundHint')}
            </Text>
          </View>
          <Switch
            value={app.backgroundAlerts && app.pushState !== 'unavailable'}
            disabled={app.pushState === 'unavailable'}
            onValueChange={app.setBackgroundAlerts}
            trackColor={{ true: colors.hema, false: colors.line }}
            thumbColor={colors.white}
            accessibilityLabel={t('settings.background')}
          />
        </View>
      </Section>

      <Section title={t('settings.privacy')}>
        {(['privacy.1', 'privacy.2', 'privacy.3', 'privacy.4'] as const).map((k) => (
          <View key={k} style={styles.point}>
            <View style={styles.pointDot} />
            <Text style={styles.pointText}>{t(k)}</Text>
          </View>
        ))}
      </Section>

      <Pressable
        accessibilityRole="button"
        style={styles.danger}
        onPress={() =>
          Alert.alert(t('settings.clear'), t('settings.clearConfirm'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.delete'), style: 'destructive', onPress: app.clearHistory },
          ])
        }
      >
        <Text style={styles.dangerText}>{t('settings.clear')}</Text>
      </Pressable>
      <Text style={styles.about}>MeshImmune. {t('settings.about')}</Text>
    </ScrollView>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      {hint && <Text style={styles.hint}>{hint}</Text>}
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
  wrap: { paddingHorizontal: space(6), paddingBottom: 140, gap: space(7) },
  title: { ...type.h1, color: colors.ink },
  section: { gap: space(2) },
  sectionTitle: { ...type.h3, color: colors.ink },
  sectionBody: { gap: space(3), marginTop: space(1) },
  hint: { ...type.small, color: colors.inkSoft },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  lang: { borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: space(4), minHeight: 44, justifyContent: 'center' },
  langOn: { backgroundColor: colors.hema },
  langText: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.ink },
  langTextOn: { fontFamily: fonts.bodyBold, color: colors.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(4), backgroundColor: colors.surface, borderRadius: radius.m, padding: space(4) },
  rowText: { flex: 1, gap: space(1) },
  rowTitle: { ...type.bodyStrong, color: colors.ink },
  server: { gap: space(2), backgroundColor: colors.surface, borderRadius: radius.m, padding: space(4) },
  input: {
    ...type.body,
    color: colors.ink,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.s,
    paddingHorizontal: space(3),
    minHeight: 48,
  },
  point: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  pointDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.cell, marginTop: 8 },
  pointText: { ...type.body, color: colors.ink, flex: 1 },
  danger: { alignItems: 'center', paddingVertical: space(3) },
  dangerText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.eosin },
  about: { ...type.small, color: colors.inkSoft, textAlign: 'center' },
});
