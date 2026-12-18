import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius } from '@/theme';

type Props = { label: string; onPress?: () => void; variant?: 'primary' | 'outline'; disabled?: boolean };

export function Button({ label, onPress, variant = 'primary', disabled = false }: Props) {
  const outline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.base,
        outline ? styles.outline : styles.primary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.label, { color: outline ? colors.ink : colors.ivory }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 52, paddingHorizontal: 24, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.ink },
  outline: { borderWidth: 1, borderColor: colors.ink },
  label: { fontSize: 15, fontWeight: '500' },
});
