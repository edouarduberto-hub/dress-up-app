import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius } from '@/theme';

type Props = { label: string; selected?: boolean; onPress?: () => void };

export function Chip({ label, selected = false, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.chip,
    backgroundColor: colors.linen,
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.ink },
  label: { fontSize: 13, color: colors.ink },
  selectedLabel: { color: colors.ivory },
});
