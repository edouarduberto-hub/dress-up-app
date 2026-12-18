import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Chip } from '@/components/Chip';
import { useSettings } from '@/lib/settings';
import { CATEGORIES } from '@/lib/tags';
import { deleteGarment, listGarments, photoUri, type Garment } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

const ALL = 'all';

export default function Wardrobe() {
  const db = useSQLiteContext();
  const { t, label } = useSettings();
  const [filter, setFilter] = useState<string>(ALL);
  const [items, setItems] = useState<Garment[]>([]);

  const load = useCallback(() => {
    listGarments(db, filter === ALL ? undefined : filter).then(setItems);
  }, [db, filter]);

  useFocusEffect(load);

  const confirmDelete = (g: Garment) =>
    Alert.alert(t.wardrobe.removeTitle, g.name, [
      { text: t.outfits.cancel, style: 'cancel' },
      { text: t.wardrobe.remove, style: 'destructive', onPress: () => deleteGarment(db, g).then(load) },
    ]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={type.title}>{t.wardrobe.title}</Text>
        <Pressable
          style={styles.add}
          onPress={() => router.push('/ajouter')}
          accessibilityRole="button"
          accessibilityLabel={t.wardrobe.addLabel}
        >
          <Text style={styles.addText}>+</Text>
        </Pressable>
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {[ALL, ...CATEGORIES].map((c) => (
            <Chip key={c} label={c === ALL ? t.wardrobe.all : label('category', c)} selected={filter === c} onPress={() => setFilter(c)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={items}
        keyExtractor={(g) => g.id}
        numColumns={2}
        columnWrapperStyle={{ gap: spacing.sm }}
        contentContainerStyle={styles.grid}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{filter === ALL ? t.wardrobe.empty : t.wardrobe.emptyIn(label('category', filter))}</Text>
            <Text style={styles.emptyText}>{t.wardrobe.emptyText}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onLongPress={() => confirmDelete(item)} accessibilityHint={t.wardrobe.removeHint}>
            <Image source={{ uri: photoUri(item.photo) }} style={styles.photo} contentFit="cover" />
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.tags} numberOfLines={2}>
              {[label('category', item.category), label('color', item.color), ...item.occasions.slice(0, 1).map((o) => label('occasion', o))].join(' · ')}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  add: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  addText: { color: colors.ivory, fontSize: 26, lineHeight: 28 },
  filters: { gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  grid: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  card: { flex: 1, maxWidth: '50%', backgroundColor: colors.white, borderRadius: 18, padding: 10, gap: 6 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.image, backgroundColor: colors.linen },
  name: { fontSize: 13, fontWeight: '600', color: colors.ink, paddingHorizontal: 4 },
  tags: { fontSize: 12, color: colors.muted, paddingHorizontal: 4, paddingBottom: 4 },
  empty: { paddingTop: 80, alignItems: 'center', gap: 8, paddingHorizontal: spacing.lg },
  emptyTitle: { fontSize: 18, color: colors.ink },
  emptyText: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
