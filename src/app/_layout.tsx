import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { SettingsProvider, useSettings } from '@/lib/settings';
import { migrate } from '@/lib/wardrobe';
import { colors } from '@/theme';

const modal = {
  presentation: 'modal',
  headerStyle: { backgroundColor: colors.ivory },
  headerTintColor: colors.ink,
  headerShadowVisible: false,
} as const;

function Screens() {
  const { t } = useSettings();
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: colors.ivory } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="ajouter" options={{ ...modal, title: t.add.screenTitle }} />
      <Stack.Screen name="profil" options={{ ...modal, title: t.profile.screenTitle }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="dressup.db" onInit={migrate}>
      <SettingsProvider>
        <StatusBar style="dark" />
        <Screens />
      </SettingsProvider>
    </SQLiteProvider>
  );
}
