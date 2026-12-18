import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSettings } from '@/lib/settings';
import { countGarments } from '@/lib/wardrobe';
import { colors, radius, serif, spacing, type } from '@/theme';

export default function Home() {
  const db = useSQLiteContext();
  const { t } = useSettings();
  const [count, setCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      countGarments(db).then(setCount);
    }, [db]),
  );

  const today = new Date().toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Text style={styles.brand}>
            <Text style={{ fontStyle: 'italic', color: colors.goldText }}>Easy</Text> Dress
          </Text>
          <Pressable style={styles.avatar} onPress={() => router.push('/profil')} accessibilityRole="button" accessibilityLabel={t.profile.screenTitle}>
            <Text style={styles.avatarText}>{t.home.profile}</Text>
          </Pressable>
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text style={type.eyebrow}>{today}</Text>
          <Text style={type.title}>{t.home.title}</Text>
        </View>

        <Pressable style={styles.hero} onPress={() => router.navigate('/tenues')} accessibilityRole="button">
          <Text style={[type.eyebrow, { color: colors.gold }]}>{t.home.newOutfit}</Text>
          <Text style={styles.heroTitle}>{t.home.heroTitle}</Text>
          <View style={styles.heroButton}>
            <Text style={styles.heroButtonText}>{t.home.heroButton}</Text>
          </View>
        </Pressable>

        <Pressable style={styles.card} onPress={() => router.navigate('/penderie')} accessibilityRole="button">
          <View style={{ gap: 4 }}>
            <Text style={styles.cardTitle}>{t.home.wardrobe}</Text>
            <Text style={styles.cardSub}>
              {count === 0 ? t.home.wardrobeEmpty : t.home.pieces(count)}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Pressable style={styles.card} onPress={() => router.push('/ajouter')} accessibilityRole="button">
          <Text style={styles.cardTitle}>{t.home.add}</Text>
          <Text style={styles.chevron}>+</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 24, color: colors.ink, fontFamily: serif },
  avatar: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.chip, backgroundColor: colors.linen, justifyContent: 'center' },
  avatarText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  hero: { backgroundColor: colors.ink, borderRadius: 24, padding: spacing.lg, gap: 14 },
  heroTitle: { fontSize: 26, color: colors.ivory, lineHeight: 30, fontFamily: serif },
  heroButton: { alignSelf: 'flex-start', backgroundColor: colors.ivory, borderRadius: radius.chip, paddingHorizontal: 22, paddingVertical: 12 },
  heroButtonText: { color: colors.ink, fontSize: 14, fontWeight: '500' },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.card,
    paddingVertical: 18,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  cardSub: { fontSize: 13, color: colors.muted },
  chevron: { fontSize: 24, color: colors.ink },
});
