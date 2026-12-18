import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field } from '@/components/Field';
import { TagGroup } from '@/components/TagGroup';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { CURRENCIES, DEFAULT_SETTINGS, useSettings, type Currency } from '@/lib/settings';
import { colors, spacing, type } from '@/theme';

export default function SettingsScreen() {
  const { t, settings, update } = useSettings();
  // Text being typed; null when the field shows the saved city.
  const [draft, setDraft] = useState<string | null>(null);
  const city = draft ?? settings.city;

  const saveCity = () => {
    const value = city.trim() || DEFAULT_SETTINGS.city;
    setDraft(null);
    if (value !== settings.city) update({ city: value });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={type.title}>{t.settings.title}</Text>

        <TagGroup
          title={t.settings.language}
          options={LANGUAGES.map((l) => l.key)}
          labelOf={(v) => LANGUAGES.find((l) => l.key === v)?.label ?? v}
          isSelected={(v) => v === settings.language}
          onPress={(v) => update({ language: v as Lang })}
        />

        <View style={{ gap: spacing.xs }}>
          <Field
            label={t.settings.city}
            value={city}
            onChangeText={setDraft}
            onEndEditing={saveCity}
            onSubmitEditing={saveCity}
            returnKeyType="done"
            placeholder={t.settings.cityPlaceholder}
          />
          <Text style={styles.hint}>{t.settings.cityHint}</Text>
        </View>

        <TagGroup
          title={t.settings.currency}
          options={CURRENCIES.map((c) => c.key)}
          labelOf={(v) => `${v} (${CURRENCIES.find((c) => c.key === v)?.symbol})`}
          isSelected={(v) => v === settings.currency}
          onPress={(v) => update({ currency: v as Currency })}
        />

        <Text style={styles.hint}>{t.settings.privacy}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
});
