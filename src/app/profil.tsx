import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { TagGroup, toggle } from '@/components/TagGroup';
import { EMPTY_PROFILE, getProfile, MORPHOLOGIES, saveProfile, SILHOUETTES, STYLES, type Profile } from '@/lib/profile';
import { useSettings } from '@/lib/settings';
import { changeBodyPhoto } from '@/lib/bodyPhoto';
import { photoUri } from '@/lib/wardrobe';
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

  async function changePhoto() {
    const name = await changeBodyPhoto(db, t);
    if (name) setP((prev) => ({ ...prev, bodyPhoto: name }));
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
          <Pressable
            onPress={changePhoto}
            accessibilityRole="button"
            accessibilityLabel={p.bodyPhoto ? t.profile.changePhoto : t.profile.addPhoto}
          >
            {p.bodyPhoto ? (
              <Image source={{ uri: photoUri(p.bodyPhoto) }} style={styles.body} contentFit="cover" />
            ) : (
              <View style={[styles.body, styles.bodyEmpty]}>
                <View style={styles.head} />
              </View>
            )}
            <View style={styles.changeChip}>
              <Text style={styles.changeText}>{p.bodyPhoto ? t.profile.changePhoto : t.profile.addPhoto}</Text>
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={styles.intro}>{t.profile.bodyPhotoHint}</Text>
            <Text style={styles.intro}>{t.profile.tapToChange}</Text>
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
  changeChip: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: colors.ink,
    borderRadius: radius.chip,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  changeText: { color: colors.ivory, fontSize: 12, fontWeight: '500' },
  head: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.gold },
});
