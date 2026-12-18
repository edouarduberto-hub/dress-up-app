import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { migrate } from '@/lib/wardrobe';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="dressup.db" onInit={migrate}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.ivory } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="ajouter"
          options={{
            presentation: 'modal',
            title: 'Ajouter un vêtement',
            headerStyle: { backgroundColor: colors.ivory },
            headerTintColor: colors.ink,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="profil"
          options={{
            presentation: 'modal',
            title: 'Mon profil',
            headerStyle: { backgroundColor: colors.ivory },
            headerTintColor: colors.ink,
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </SQLiteProvider>
  );
}
