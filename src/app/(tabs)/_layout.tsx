import { Tabs } from 'expo-router/tabs';
import { useSettings } from '@/lib/settings';
import { colors } from '@/theme';

export default function TabsLayout() {
  const { t } = useSettings();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.ivory },
        tabBarStyle: { backgroundColor: colors.ivory, borderTopColor: colors.line },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '500' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.home }} />
      <Tabs.Screen name="penderie" options={{ title: t.tabs.wardrobe }} />
      <Tabs.Screen name="tenues" options={{ title: t.tabs.outfits }} />
      <Tabs.Screen name="reglages" options={{ title: t.tabs.settings }} />
    </Tabs>
  );
}
