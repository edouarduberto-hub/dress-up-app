import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, type } from '@/theme';

// Étape 3 du plan : la proposition de tenue selon l'événement et le budget.
export default function Outfits() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.content}>
        <Text style={type.eyebrow}>Bientôt</Text>
        <Text style={type.title}>Tes tenues sur mesure</Text>
        <Text style={styles.text}>
          Décris ton événement et ton budget : je composerai une tenue avec ta penderie et des pièces à acheter.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.sm },
  text: { fontSize: 15, lineHeight: 22, color: colors.muted },
});
