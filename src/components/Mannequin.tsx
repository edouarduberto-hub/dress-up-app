// The mannequin: one spot per piece of the look, laid out like a body.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { Slot } from '@/lib/outfits';
import { colors, radius, serif } from '@/theme';

export type SlotView = {
  label: string;
  /** Wardrobe photo of the piece placed in this spot. */
  photo?: string;
  /** Short text shown when there is no photo, e.g. a price for a piece to buy. */
  badge?: string;
  /** Name of the piece, or a hint when the spot is empty. */
  caption: string;
  state: 'empty' | 'pinned' | 'suggested' | 'covered';
};

type Props = {
  slots: Record<Slot, SlotView>;
  onPress?: (slot: Slot) => void;
};

export function Mannequin({ slots, onPress }: Props) {
  const spot = (slot: Slot, width: number) => (
    <SlotCard key={slot} view={slots[slot]} width={width} onPress={onPress && (() => onPress(slot))} />
  );
  return (
    <View style={styles.body}>
      <View style={styles.head} />
      <View style={styles.row}>
        {spot('outerwear', 104)}
        {spot('top', 150)}
      </View>
      <View style={styles.row}>{spot('bottom', 136)}</View>
      <View style={[styles.row, { justifyContent: 'space-between', alignSelf: 'stretch' }]}>
        {spot('shoes', 112)}
        {spot('accessory', 112)}
      </View>
    </View>
  );
}

function SlotCard({ view, width, onPress }: { view: SlotView; width: number; onPress?: () => void }) {
  const filled = view.state === 'pinned' || view.state === 'suggested';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || view.state === 'covered'}
      accessibilityRole="button"
      accessibilityLabel={`${view.label}: ${view.caption}`}
      style={[
        styles.card,
        { width },
        view.state === 'empty' && styles.empty,
        view.state === 'suggested' && styles.suggested,
        view.state === 'covered' && { opacity: 0.45 },
      ]}
    >
      <View style={styles.thumb}>
        {view.photo ? (
          <Image source={{ uri: view.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Text style={[styles.badge, !filled && styles.plus]}>{view.badge ?? (filled ? '' : '+')}</Text>
        )}
      </View>
      <Text style={styles.label}>{view.label}</Text>
      <Text style={styles.caption} numberOfLines={2}>{view.caption}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 24, padding: 16 },
  head: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.gold },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  card: { backgroundColor: colors.ivory, borderRadius: 16, padding: 8, gap: 4 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.gold },
  suggested: { borderWidth: 1.5, borderColor: colors.gold },
  thumb: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.image,
    backgroundColor: colors.linen,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: { fontSize: 18, color: colors.ink, fontFamily: serif },
  plus: { fontSize: 28, color: colors.goldText },
  label: { fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  caption: { fontSize: 12, color: colors.ink, fontWeight: '500' },
});
