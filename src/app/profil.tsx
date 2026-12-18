import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { TagGroup, toggle } from '@/components/TagGroup';
import { EMPTY_PROFILE, getProfile, MORPHOLOGIES, saveProfile, SILHOUETTES, STYLES, type Profile } from '@/lib/profile';
import { useSettings } from '@/lib/settings';
import { photoUri, saveBodyPhoto } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

export default function ProfileScreen() {
  const db = useSQLiteContext();
  const { t, label } = useSettings();
  const [p, setP] = useState<Profile>(EMPTY_PROFILE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getProfile(db).then(setP);
  }, [db]);

  const set = <K extends keyof Profile>(key: K) => (value: Profile[K]) => setP((prev) => ({ ...prev, [key]: value }));

  async function choosePhoto(camera: boolean) {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t.add.cameraTitle, t.add.cameraText);
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const name = await saveBodyPhoto(result.assets[0].uri, p.bodyPhoto);
    const next = { ...p, bodyPhoto: name };
    setP(next);
    await saveProfile(db, next);
  }

  async function save() {
    setSaving(true);
    await saveProfile(db, p);
    router.back();
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>{t.profile.intro}</Text>

      <Field label={t.profile.firstName} value={p.firstName} onChangeText={set('firstName')} placeholder={t.profile.firstNamePlaceholder} />
      <TagGroup title={t.profile.silhouette} labelOf={(v) => label('silhouette', v)} options={SILHOUETTES} isSelected={(v) => v === p.silhouette} onPress={set('silhouette')} />

      <View style={styles.row}>
        <Field label={t.profile.height} value={p.heightCm} onChangeText={set('heightCm')} placeholder={t.profile.heightPlaceholder} />
        <Field label={t.profile.shoe} value={p.shoeSize} onChangeText={set('shoeSize')} placeholder={t.profile.shoePlaceholder} />
      </View>
      <View style={styles.row}>
        <Field label={t.profile.top} value={p.topSize} onChangeText={set('topSize')} placeholder={t.profile.topPlaceholder} autoCapitalize="characters" />
        <Field label={t.profile.bottom} value={p.bottomSize} onChangeText={set('bottomSize')} placeholder={t.profile.bottomPlaceholder} autoCapitalize="characters" />
      </View>

      <View style={styles.section}>
        <Text style={type.eyebrow}>{t.profile.bodyPhoto}</Text>
        <View style={styles.photoRow}>
          {p.bodyPhoto ? (
            <Image source={{ uri: photoUri(p.bodyPhoto) }} style={styles.body} contentFit="cover" />
          ) : (
            <View style={[styles.body, styles.bodyEmpty]}>
              <View style={styles.head} />
            </View>
          )}
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={styles.intro}>{t.profile.bodyPhotoHint}</Text>
            <Button label={t.profile.takePhoto} onPress={() => choosePhoto(true)} />
            <Button label={t.profile.gallery} variant="outline" onPress={() => choosePhoto(false)} />
          </View>
        </View>
      </View>

      <TagGroup title={t.profile.morphology} labelOf={(v) => label('morphology', v)} options={MORPHOLOGIES} isSelected={(v) => v === p.morphology} onPress={set('morphology')} />
      <TagGroup title={t.profile.styles} labelOf={(v) => label('style', v)} options={STYLES} isSelected={(v) => p.styles.includes(v)} onPress={(v) => set('styles')(toggle(p.styles, v))} />

      <Field
        label={t.profile.notes}
        value={p.notes}
        onChangeText={set('notes')}
        placeholder={t.profile.notesPlaceholder}
        multiline
        style={{ minHeight: 88, paddingTop: 14, textAlignVertical: 'top' }}
      />

      <Button label={saving ? t.profile.saving : t.profile.save} onPress={save} disabled={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', gap: spacing.sm },
  section: { gap: spacing.sm },
  photoRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  body: { width: 120, aspectRatio: 3 / 4, borderRadius: radius.card, backgroundColor: colors.linen },
  bodyEmpty: { alignItems: 'center', paddingTop: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.gold },
  head: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.gold },
});
