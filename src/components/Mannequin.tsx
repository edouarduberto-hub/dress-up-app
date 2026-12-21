// The character: the person (or the try-on picture of them in the look) in the middle,
// with one box per piece of the look around them.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { Slot } from '@/lib/outfits';
import { colors, radius, serif } from '@/theme';

export type SlotView = {
  label: string;
  /** Photo of the piece placed in this spot. */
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
  /** Try-on picture of the person wearing the look. */
  render?: string;
  /** Photo of the person, shown faded until the look is tried on. */
  bodyPhoto?: string;
  /** Shown over the figure: a hint, a loader, a button. */
  overlay?: ReactNode;
  /** Tapping the person, e.g. to change their photo. */
  onFigurePress?: () => void;
};

const LEFT: Slot[] = ['outerwear', 'top', 'accessory'];
const RIGHT: Slot[] = ['bottom', 'shoes'];

export function Mannequin({ slots, onPress, render, bodyPhoto, overlay, onFigurePress }: Props) {
  const column = (list: Slot[]) => (
    <View style={styles.column}>
      {list.map((slot) => (
        <SlotCard key={slot} view={slots[slot]} onPress={onPress && (() => onPress(slot))} />
      ))}
    </View>
  );
  return (
    <View style={styles.wrap}>
      {column(LEFT)}
      <Pressable style={styles.figure} onPress={onFigurePress} disabled={!onFigurePress} accessibilityRole="button">
        {render ? (
          <Image source={{ uri: render }} style={StyleSheet.absoluteFill} contentFit="contain" transition={300} />
        ) : bodyPhoto ? (
          <Image source={{ uri: bodyPhoto }} style={[StyleSheet.absoluteFill, { opacity: 0.35 }]} contentFit="contain" />
        ) : (
          <Silhouette />
        )}
        {overlay && <View style={styles.overlay}>{overlay}</View>}
      </Pressable>
      {column(RIGHT)}
    </View>
  );
}

/** A simple figure drawn with boxes, shown when there is no photo of the person yet. */
function Silhouette() {
  return (
    <View style={styles.silhouette}>
      <View style={styles.head} />
      <View style={styles.torso} />
      <View style={styles.legs}>
        <View style={styles.leg} />
        <View style={styles.leg} />
      </View>
    </View>
  );
}

function SlotCard({ view, onPress }: { view: SlotView; onPress?: () => void }) {
  const filled = view.state === 'pinned' || view.state === 'suggested';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || view.state === 'covered'}
      accessibilityRole="button"
      accessibilityLabel={`${view.label}: ${view.caption}`}
      style={[
        styles.card,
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
      <Text style={styles.label} numberOfLines={1}>{view.label}</Text>
      <Text style={styles.caption} numberOfLines={2}>{view.caption}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8, backgroundColor: colors.white, borderRadius: 24, padding: 10 },
  column: { width: 76, gap: 8 },
  figure: {
    flex: 1,
    minHeight: 420,
    borderRadius: 18,
    backgroundColor: colors.ivory,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: { position: 'absolute', left: 10, right: 10, bottom: 12, gap: 8, alignItems: 'center' },
  silhouette: { alignItems: 'center', marginTop: -60 },
  head: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.gold },
  torso: { width: 64, height: 104, marginTop: 6, borderRadius: 18, borderWidth: 1.5, borderColor: colors.gold },
  legs: { flexDirection: 'row', gap: 6, marginTop: 4 },
  leg: { width: 26, height: 110, borderRadius: 12, borderWidth: 1.5, borderColor: colors.gold },
  card: { backgroundColor: colors.ivory, borderRadius: 14, padding: 6, gap: 3 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.gold },
  suggested: { borderWidth: 1.5, borderColor: colors.gold },
  thumb: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.image - 2,
    backgroundColor: colors.linen,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: { fontSize: 14, color: colors.ink, fontFamily: serif },
  plus: { fontSize: 24, color: colors.goldText },
  label: { fontSize: 9, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  caption: { fontSize: 11, color: colors.ink, fontWeight: '500' },
});
