import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { TagGroup, toggle } from '@/components/TagGroup';
import { EMPTY_PROFILE, getProfile, MORPHOLOGIES, saveProfile, SILHOUETTES, STYLES, type Profile } from '@/lib/profile';
import { colors, spacing } from '@/theme';

export default function ProfileScreen() {
  const db = useSQLiteContext();
  const [p, setP] = useState<Profile>(EMPTY_PROFILE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getProfile(db).then(setP);
  }, [db]);

  const set = <K extends keyof Profile>(key: K) => (value: Profile[K]) => setP((prev) => ({ ...prev, [key]: value }));

  async function save() {
    setSaving(true);
    await saveProfile(db, p);
    router.back();
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>Ces informations restent sur ton téléphone. Elles m’aident à choisir des coupes et des tailles qui te vont.</Text>

      <Field label="Prénom" value={p.firstName} onChangeText={set('firstName')} placeholder="Ex. Edouard" />
      <TagGroup title="Je m’habille au rayon" options={SILHOUETTES} isSelected={(v) => v === p.silhouette} onPress={set('silhouette')} />

      <View style={styles.row}>
        <Field label="Taille (cm)" value={p.heightCm} onChangeText={set('heightCm')} keyboardType="number-pad" placeholder="178" />
        <Field label="Pointure" value={p.shoeSize} onChangeText={set('shoeSize')} placeholder="42" />
      </View>
      <View style={styles.row}>
        <Field label="Taille haut" value={p.topSize} onChangeText={set('topSize')} placeholder="M" autoCapitalize="characters" />
        <Field label="Taille bas" value={p.bottomSize} onChangeText={set('bottomSize')} placeholder="40 ou W32" autoCapitalize="characters" />
      </View>

      <TagGroup title="Morphologie" options={MORPHOLOGIES} isSelected={(v) => v === p.morphology} onPress={set('morphology')} />
      <TagGroup title="Mes styles" options={STYLES} isSelected={(v) => p.styles.includes(v)} onPress={(v) => set('styles')(toggle(p.styles, v))} />

      <Field label="Ville" value={p.city} onChangeText={set('city')} placeholder="Pour trouver des magasins près de toi" />
      <Field
        label="À savoir"
        value={p.notes}
        onChangeText={set('notes')}
        placeholder="Ex. je n’aime pas le jaune, je porte des talons plats"
        multiline
        style={{ minHeight: 88, paddingTop: 14, textAlignVertical: 'top' }}
      />

      <Button label={saving ? 'Enregistrement…' : 'Enregistrer mon profil'} onPress={save} disabled={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', gap: spacing.sm },
});
