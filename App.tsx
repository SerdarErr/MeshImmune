import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import { AppProvider, useApp } from './src/state/AppContext';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MapScreen } from './src/screens/MapScreen';
import { ReportScreen } from './src/screens/ReportScreen';
import { AlertsScreen } from './src/screens/AlertsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TabBar } from './src/ui/TabBar';
import { colors } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

type Tab = 'home' | 'map' | 'report' | 'alerts' | 'settings';

function Root() {
  const { ready, onboarded, t, alerts } = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [seenAlerts, setSeenAlerts] = useState(0);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  useEffect(() => {
    if (tab === 'alerts') setSeenAlerts(alerts.length);
  }, [tab, alerts.length]);

  // Opening the app from an alert notification goes straight to the alert list.
  const opened = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (opened) setTab('alerts');
  }, [opened]);

  if (!ready) return null;
  if (!onboarded) return <OnboardingScreen />;

  return (
    <View style={styles.root}>
      {tab === 'home' && <HomeScreen onOpenMap={() => setTab('map')} />}
      {tab === 'map' && <MapScreen />}
      {tab === 'report' && <ReportScreen />}
      {tab === 'alerts' && <AlertsScreen />}
      {tab === 'settings' && <SettingsScreen />}
      <TabBar<Tab>
        active={tab}
        onChange={setTab}
        items={[
          { key: 'home', label: t('tab.home'), icon: 'home' },
          { key: 'map', label: t('tab.map'), icon: 'map' },
          { key: 'report', label: t('tab.report'), icon: 'report' },
          { key: 'alerts', label: t('tab.alerts'), icon: 'alerts', badge: Math.max(0, alerts.length - seenAlerts) },
          { key: 'settings', label: t('tab.settings'), icon: 'settings' },
        ]}
      />
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_500Medium,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
  });
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.glass },
});
