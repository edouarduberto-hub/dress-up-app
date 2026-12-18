import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from './src/theme';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.brand}>Dress Up</Text>
      <Text style={styles.title}>On s'habille pour quoi ?</Text>
      <Pressable style={styles.button} accessibilityRole="button">
        <Text style={styles.buttonText}>Créer ma tenue</Text>
      </Pressable>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ivory,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  brand: { fontSize: 14, letterSpacing: 3, textTransform: 'uppercase', color: colors.muted },
  title: { fontSize: 36, color: colors.ink },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: colors.ink,
    borderRadius: radius.chip,
    paddingVertical: 16,
    paddingHorizontal: 28,
  },
  buttonText: { color: colors.ivory, fontSize: 15, fontWeight: '500' },
});
