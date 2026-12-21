// Sheet to choose a piece of the wardrobe for one spot of the mannequin.
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { photoUri, type Garment } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';
import { Button } from './Button';
import { Field } from './Field';

type Props = {
  title: string | null;
  pieces: Garment[];
  selectedId?: string;
  emptyText: string;
  noneLabel: string;
  closeLabel: string;
  onPick: (garment: Garment | null) => void;
  onClose: () => void;
  /** Search new ideas (wardrobe and stores) for this one piece. */
  onSearch?: (note: string) => void;
  searchLabel?: string;
  noteLabel?: string;
  notePlaceholder?: string;
};

export function PiecePicker({
  title,
  pieces,
  selectedId,
  emptyText,
  noneLabel,
  closeLabel,
  onPick,
  onClose,
  onSearch,
  searchLabel,
  noteLabel,
  notePlaceholder,
}: Props) {
  const [note, setNote] = useState('');
  return (
    <Modal visible={title !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={type.title}>{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.close}>
            <Text style={styles.closeText}>{closeLabel}</Text>
          </Pressable>
        </View>
        {onSearch && searchLabel ? (
          <View style={styles.search}>
            <Field label={noteLabel ?? ''} value={note} onChangeText={setNote} placeholder={notePlaceholder} />
            <Button
              label={searchLabel}
              onPress={() => {
                onSearch(note.trim());
                setNote('');
              }}
            />
          </View>
        ) : null}
        <FlatList
          data={pieces}
          keyExtractor={(g) => g.id}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.sm }}
          contentContainerStyle={styles.grid}
          ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, item.id === selectedId && styles.selected]}
              onPress={() => onPick(item)}
              accessibilityRole="button"
              accessibilityState={{ selected: item.id === selectedId }}
            >
              <Image source={{ uri: photoUri(item.photo) }} style={styles.photo} contentFit="cover" />
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            </Pressable>
          )}
          ListFooterComponent={
            selectedId ? (
              <View style={{ marginTop: spacing.md }}>
                <Button label={noneLabel} variant="outline" onPress={() => onPick(null)} />
              </View>
            ) : undefined
          }
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.lg },
  search: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  close: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  closeText: { fontSize: 15, color: colors.ink, fontWeight: '500' },
  grid: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  card: { flex: 1, maxWidth: '50%', backgroundColor: colors.white, borderRadius: 18, padding: 10, gap: 6, borderWidth: 1.5, borderColor: 'transparent' },
  selected: { borderColor: colors.ink },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.image, backgroundColor: colors.linen },
  name: { fontSize: 13, fontWeight: '600', color: colors.ink, paddingHorizontal: 4 },
  empty: { fontSize: 14, color: colors.muted, textAlign: 'center', paddingTop: 60 },
});
