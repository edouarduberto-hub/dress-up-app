import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { aiEnabled, analyzeGarment } from '@/lib/analyze';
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

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function AddGarment() {
  const db = useSQLiteContext();
  const [uri, setUri] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string | null>(null);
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
    const s = await analyzeGarment(asset.base64);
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
      Alert.alert('Appareil photo', "Autorise l'accès à l'appareil photo dans les réglages pour photographier tes vêtements.");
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
      Alert.alert('Oups', "Le vêtement n'a pas pu être enregistré. Réessaie.");
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {uri ? (
        <Image source={{ uri }} style={styles.photo} contentFit="cover" />
      ) : (
        <View style={[styles.photo, styles.placeholder]}>
          <Text style={styles.placeholderText}>Photographie ton vêtement à plat ou sur un cintre, sur un fond uni.</Text>
        </View>
      )}

      <View style={styles.row}>
        <View style={{ flex: 1 }}><Button label="Prendre une photo" onPress={takePhoto} /></View>
        <View style={{ flex: 1 }}><Button label="Galerie" variant="outline" onPress={pickPhoto} /></View>
      </View>

      {analyzing && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.mocha} />
          <Text style={styles.hint}>J’analyse ton vêtement…</Text>
        </View>
      )}
      {uri && !aiEnabled && <Text style={styles.hint}>Classe ton vêtement ci-dessous.</Text>}

      <View style={styles.section}>
        <Text style={type.eyebrow}>Nom</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ex. Chemise en soie"
          placeholderTextColor={colors.muted}
          style={styles.input}
          accessibilityLabel="Nom du vêtement"
        />
      </View>

      <TagGroup title="Type" options={CATEGORIES} isSelected={(v) => v === category} onPress={setCategory} />
      <TagGroup title="Couleur" options={COLORS} isSelected={(v) => v === color} onPress={setColor} />
      <TagGroup title="Saisons" options={SEASONS} isSelected={(v) => seasons.includes(v)} onPress={(v) => setSeasons((s) => toggle(s, v))} />
      <TagGroup title="Occasions" options={OCCASIONS} isSelected={(v) => occasions.includes(v)} onPress={(v) => setOccasions((s) => toggle(s, v))} />

      <Button label={saving ? 'Enregistrement…' : 'Ajouter à ma penderie'} onPress={save} disabled={!canSave} />
    </ScrollView>
  );
}

function TagGroup(props: {
  title: string;
  options: readonly string[];
  isSelected: (v: string) => boolean;
  onPress: (v: string) => void;
}) {
  return (
    <View style={styles.section}>
      <Text style={type.eyebrow}>{props.title}</Text>
      <View style={styles.wrap}>
        {props.options.map((o) => (
          <Chip key={o} label={o} selected={props.isSelected(o)} onPress={() => props.onPress(o)} />
        ))}
      </View>
    </View>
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: {
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 16,
    minHeight: 48,
    fontSize: 15,
    color: colors.ink,
  },
});
