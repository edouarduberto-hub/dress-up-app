import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, spacing, type } from '@/theme';

type Props = TextInputProps & { label: string };

export function Field({ label, style, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={type.eyebrow}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        style={[styles.input, style]}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, flex: 1 },
  input: { backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 16, minHeight: 48, fontSize: 15, color: colors.ink },
});
