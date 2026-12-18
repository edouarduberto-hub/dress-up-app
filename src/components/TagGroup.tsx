import { StyleSheet, Text, View } from 'react-native';
import { Chip } from './Chip';
import { spacing, type } from '@/theme';

type Props = {
  title: string;
  options: readonly string[];
  isSelected: (v: string) => boolean;
  onPress: (v: string) => void;
};

export function TagGroup({ title, options, isSelected, onPress }: Props) {
  return (
    <View style={styles.section}>
      <Text style={type.eyebrow}>{title}</Text>
      <View style={styles.wrap}>
        {options.map((o) => (
          <Chip key={o} label={o} selected={isSelected(o)} onPress={() => onPress(o)} />
        ))}
      </View>
    </View>
  );
}

export function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
