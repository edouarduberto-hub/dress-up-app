import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { TagGroup, toggle } from '@/components/TagGroup';
import { aiEnabled, analyzeGarment } from '@/lib/analyze';
import { useSettings } from '@/lib/settings';
import { CATEGORIES, COLORS, OCCASIONS, SEASONS } from '@/lib/tags';
import { addGarment, newId, savePhoto } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.7,
  base64: true,
};

export default function AddGarment() {
  const db = useSQLiteContext();
  const { t, label, settings } = useSettings();
  // Prefilled when adding a piece bought from an outfit.
  const params = useLocalSearchParams<{ name?: string; category?: string }>();
  const [uri, setUri] = useState<string | null>(null);
  const [name, setName] = useState(params.name ?? '');
  const [category, setCategory] = useState<string | null>(
    params.category && (CATEGORIES as readonly string[]).includes(params.category) ? params.category : null,
  );
  const [color, setColor] = useState<string | null>(null);
  const [seasons, setSeasons] = useState<string[]>([]);
  const [occasions, setOccasions] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleResult(result: ImagePicker.ImagePickerResult) {
    if (result.canceled) return;
    const asset = result.assets[0];
    setUri(asset.uri);
    if (!asset.base64) return;
    setAnalyzing(true);
    const s = await analyzeGarment(asset.base64, settings.language);
    setAnalyzing(false);
    if (!s) return;
    if (s.name) setName(s.name);
    if ((CATEGORIES as readonly string[]).includes(s.category)) setCategory(s.category);
    if ((COLORS as readonly string[]).includes(s.color)) setColor(s.color);
    setSeasons(s.seasons.filter((x) => (SEASONS as readonly string[]).includes(x)));
    setOccasions(s.occasions.filter((x) => (OCCASIONS as readonly string[]).includes(x)));
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t.add.cameraTitle, t.add.cameraText);
      return;
    }
    handleResult(await ImagePicker.launchCameraAsync(PICKER_OPTIONS));
  }

  async function pickPhoto() {
    handleResult(await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS));
  }

  const canSave = Boolean(uri && name.trim() && category && color) && !saving;

  async function save() {
    if (!uri || !category || !color) return;
    setSaving(true);
    try {
      const id = newId();
      const photo = await savePhoto(uri, id);
      await addGarment(db, { id, name: name.trim(), category, color, seasons, occasions, photo, createdAt: Date.now() });
      router.back();
    } catch {
      setSaving(false);
      Alert.alert(t.add.errorTitle, t.add.errorText);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {uri ? (
        <Image source={{ uri }} style={styles.photo} contentFit="cover" />
      ) : (
        <View style={[styles.photo, styles.placeholder]}>
          <Text style={styles.placeholderText}>{t.add.placeholder}</Text>
        </View>
      )}

      <View style={styles.row}>
        <View style={{ flex: 1 }}><Button label={t.add.takePhoto} onPress={takePhoto} /></View>
        <View style={{ flex: 1 }}><Button label={t.add.gallery} variant="outline" onPress={pickPhoto} /></View>
      </View>

      {analyzing && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.goldText} />
          <Text style={styles.hint}>{t.add.analyzing}</Text>
        </View>
      )}
      {uri && !aiEnabled && <Text style={styles.hint}>{t.add.classify}</Text>}

      <View style={styles.section}>
        <Text style={type.eyebrow}>{t.add.name}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t.add.namePlaceholder}
          placeholderTextColor={colors.muted}
          style={styles.input}
          accessibilityLabel={t.add.nameLabel}
        />
      </View>

      <TagGroup title={t.add.type} labelOf={(v) => label('category', v)} options={CATEGORIES} isSelected={(v) => v === category} onPress={setCategory} />
      <TagGroup title={t.add.color} labelOf={(v) => label('color', v)} options={COLORS} isSelected={(v) => v === color} onPress={setColor} />
      <TagGroup title={t.add.seasons} labelOf={(v) => label('season', v)} options={SEASONS} isSelected={(v) => seasons.includes(v)} onPress={(v) => setSeasons((s) => toggle(s, v))} />
      <TagGroup title={t.add.occasions} labelOf={(v) => label('occasion', v)} options={OCCASIONS} isSelected={(v) => occasions.includes(v)} onPress={(v) => setOccasions((s) => toggle(s, v))} />

      <Button label={saving ? t.add.saving : t.add.save} onPress={save} disabled={!canSave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.card, backgroundColor: colors.linen },
  placeholder: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  placeholderText: { fontSize: 15, color: colors.muted, textAlign: 'center', lineHeight: 22 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  hint: { fontSize: 13, color: colors.muted },
  section: { gap: spacing.sm },
  input: {
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 16,
    minHeight: 48,
    fontSize: 15,
    color: colors.ink,
  },
});
