import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { TagGroup, toggle } from '@/components/TagGroup';
import { EMPTY_PROFILE, GENDERS, getProfile, MORPHOLOGIES, saveProfile, SILHOUETTES, STYLES, type Profile } from '@/lib/profile';
import { useSettings } from '@/lib/settings';
import { changeBodyPhoto, type PhotoBusy } from '@/lib/bodyPhoto';
import { photoUri } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

export default function ProfileScreen() {
  const db = useSQLiteContext();
  const { t, label, settings } = useSettings();
  const [checking, setChecking] = useState<PhotoBusy>(null);
  const [p, setP] = useState<Profile>(EMPTY_PROFILE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getProfile(db).then(setP);
  }, [db]);

  const set = <K extends keyof Profile>(key: K) => (value: Profile[K]) => setP((prev) => ({ ...prev, [key]: value }));

  async function changePhoto() {
    // The profile on screen goes along: the body can be made from its measurements.
    const result = await changeBodyPhoto(db, t, settings.language, setChecking, p);
    if (result) setP((prev) => ({ ...prev, bodyPhoto: result.name, bodyPhotoOk: result.ok }));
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
      <TagGroup title={t.profile.gender} labelOf={(v) => label('gender', v)} options={GENDERS} isSelected={(v) => v === p.gender} onPress={set('gender')} />
      <TagGroup title={t.profile.silhouette} labelOf={(v) => label('silhouette', v)} options={SILHOUETTES} isSelected={(v) => v === p.silhouette} onPress={set('silhouette')} />

      <View style={styles.row}>
        <Field label={t.profile.height} value={p.heightCm} onChangeText={set('heightCm')} placeholder={t.profile.heightPlaceholder} />
        <Field label={t.profile.shoe} value={p.shoeSize} onChangeText={set('shoeSize')} placeholder={t.profile.shoePlaceholder} />
      </View>
      <Text style={type.eyebrow}>{t.profile.measurements}</Text>
      <View style={styles.row}>
        <Field label={t.profile.weight} value={p.weight} onChangeText={set('weight')} placeholder={t.profile.weightPlaceholder} />
        <Field
          label={p.gender === 'woman' ? t.profile.bust : t.profile.chest}
          value={p.chest}
          onChangeText={set('chest')}
          placeholder={p.gender === 'woman' ? t.profile.bustPlaceholder : t.profile.chestPlaceholder}
        />
      </View>
      {p.gender === 'woman' && (
        <Field label={t.profile.braSize} value={p.braSize} onChangeText={set('braSize')} placeholder={t.profile.braSizePlaceholder} autoCapitalize="characters" />
      )}
      <View style={styles.row}>
        <Field label={t.profile.waist} value={p.waist} onChangeText={set('waist')} placeholder={t.profile.waistPlaceholder} />
        <Field label={t.profile.hips} value={p.hips} onChangeText={set('hips')} placeholder={t.profile.hipsPlaceholder} />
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
            disabled={checking !== null}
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
            {checking && (
              <View style={styles.checking}>
                <ActivityIndicator color={colors.ivory} />
              </View>
            )}
            <View style={styles.changeChip}>
              <Text style={styles.changeText}>{p.bodyPhoto ? t.profile.changePhoto : t.profile.addPhoto}</Text>
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={styles.intro}>{t.profile.photoKindText}</Text>
            {checking ? (
              <Text style={styles.status}>{checking === 'generating' ? t.profile.generating : t.profile.checking}</Text>
            ) : p.bodyPhoto ? (
              <Text style={[styles.status, p.bodyPhotoOk === false && { color: colors.goldText }]}>
                {p.bodyPhotoOk === true ? `✓ ${t.profile.photoOk}` : p.bodyPhotoOk === false ? t.profile.photoNotOk : t.profile.photoUnchecked}
              </Text>
            ) : null}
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
  checking: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.card,
    backgroundColor: 'rgba(11,19,31,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { fontSize: 13, fontWeight: '600', color: colors.ink, lineHeight: 18 },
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
