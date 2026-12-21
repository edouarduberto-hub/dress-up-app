import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field } from '@/components/Field';
import { TagGroup } from '@/components/TagGroup';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { currentPlace } from '@/lib/location';
import { CURRENCIES, DEFAULT_SETTINGS, useSettings, type Currency } from '@/lib/settings';
import { colors, spacing, type } from '@/theme';

export default function SettingsScreen() {
  const { t, settings, update } = useSettings();
  // Where the phone is, once located; null while unknown, '' when unavailable.
  const [place, setPlace] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const locate = async () => {
    setLocating(true);
    const found = await currentPlace();
    setPlace(found?.label ?? '');
    setLocating(false);
  };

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
          <TagGroup
            title={t.settings.useLocation}
            options={['on', 'off']}
            labelOf={(v) => (v === 'on' ? t.settings.locationOn : t.settings.locationOff)}
            isSelected={(v) => (v === 'on') === settings.useLocation}
            onPress={(v) => {
              update({ useLocation: v === 'on' });
              if (v === 'on') locate();
            }}
          />
          <Text style={styles.hint}>{t.settings.useLocationHint}</Text>
          {settings.useLocation && (
            <View style={styles.placeRow}>
              <Text style={[styles.hint, { flex: 1, color: colors.ink }]}>
                {locating ? '…' : place === null ? '' : place ? t.settings.here(place) : t.settings.locationUnavailable}
              </Text>
              <Pressable onPress={locate} accessibilityRole="button" style={styles.detect} disabled={locating}>
                <Text style={styles.detectText}>{t.settings.detect}</Text>
              </Pressable>
            </View>
          )}
        </View>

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
          <Text style={styles.hint}>{settings.useLocation ? t.settings.cityFallback : t.settings.cityHint}</Text>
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
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detect: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.ink, justifyContent: 'center' },
  detectText: { fontSize: 13, color: colors.ink, fontWeight: '500' },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
});
