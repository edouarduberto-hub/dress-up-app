import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { TagGroup } from '@/components/TagGroup';
import { composeLocally, deleteOutfit, listOutfits, saveOutfit, type Outfit, type OutfitRequest } from '@/lib/outfits';
import { getProfile, isProfileComplete, type Profile } from '@/lib/profile';
import { suggestOutfit } from '@/lib/stylist';
import { aiEnabled } from '@/lib/supabase';
import { listGarments, newId, photoUri, type Garment } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

const EVENTS = ['Soirée', 'Bureau', 'Entretien', 'Mariage', 'Rendez-vous', 'Week-end', 'Sport'] as const;

export default function Outfits() {
  const db = useSQLiteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [saved, setSaved] = useState<Outfit[]>([]);

  const [event, setEvent] = useState<string>('Soirée');
  const [details, setDetails] = useState('');
  const [when, setWhen] = useState('');
  const [budget, setBudget] = useState('');

  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const reload = useCallback(() => {
    getProfile(db).then(setProfile);
    listGarments(db).then(setGarments);
    listOutfits(db).then(setSaved);
  }, [db]);

  useFocusEffect(reload);

  async function compose() {
    if (!profile) return;
    const request: OutfitRequest = { event, details: details.trim(), when: when.trim(), budget: Number(budget.replace(',', '.')) || 0 };
    setLoading(true);
    setNote(null);
    const ai = await suggestOutfit(profile, garments, request);
    const result = ai ? { ...ai, request } : composeLocally(garments, request);
    if (!ai) {
      setNote(aiEnabled
        ? 'Le styliste IA n’a pas répondu : voici une tenue composée depuis ta penderie.'
        : 'Tenue composée depuis ta penderie. Les suggestions d’achat arrivent quand l’IA sera branchée.');
    }
    setOutfit({ ...result, id: newId(), createdAt: Date.now() });
    setLoading(false);
  }

  async function keep() {
    if (!outfit) return;
    await saveOutfit(db, outfit);
    setOutfit(null);
    reload();
  }

  const confirmDelete = (o: Outfit) =>
    Alert.alert('Supprimer cette tenue ?', o.title, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => deleteOutfit(db, o.id).then(reload) },
    ]);

  const byId = new Map(garments.map((g) => [g.id, g]));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={type.title}>Tes tenues</Text>

        {profile && !isProfileComplete(profile) && (
          <Pressable style={styles.notice} onPress={() => router.push('/profil')} accessibilityRole="button">
            <Text style={styles.noticeTitle}>Complète ton profil</Text>
            <Text style={styles.noticeText}>Tes tailles et ta morphologie m’aident à choisir des pièces qui te vont.</Text>
          </Pressable>
        )}

        {!outfit && (
          <View style={styles.form}>
            <TagGroup title="L’occasion" options={EVENTS} isSelected={(v) => v === event} onPress={setEvent} />
            <Field label="Précisions" value={details} onChangeText={setDetails} placeholder="Ex. dîner d’affaires dans un restaurant chic" />
            <View style={styles.row}>
              <Field label="Quand" value={when} onChangeText={setWhen} placeholder="Samedi 20 h" />
              <Field label="Budget (€)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="0 = rien à acheter" />
            </View>
            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.goldText} />
                <Text style={styles.muted}>Je compose ta tenue{aiEnabled ? ' et je cherche les pièces en boutique, cela peut prendre une minute' : ''}…</Text>
              </View>
            ) : (
              <Button label="Composer ma tenue" onPress={compose} />
            )}
          </View>
        )}

        {outfit && (
          <OutfitCard
            outfit={outfit}
            byId={byId}
            note={note}
            onAgain={compose}
            onKeep={keep}
            onClose={() => setOutfit(null)}
            loading={loading}
          />
        )}

        {saved.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text style={type.eyebrow}>Tenues gardées</Text>
            {saved.map((o) => (
              <Pressable
                key={o.id}
                style={styles.savedRow}
                onPress={() => setOutfit(o)}
                onLongPress={() => confirmDelete(o)}
                accessibilityRole="button"
                accessibilityHint="Appui long pour supprimer"
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.savedTitle} numberOfLines={1}>{o.title}</Text>
                  <Text style={styles.muted}>
                    {o.request.when || new Date(o.createdAt).toLocaleDateString('fr-FR')} · {o.garmentIds.length + o.purchases.length} pièces
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function OutfitCard(props: {
  outfit: Outfit;
  byId: Map<string, Garment>;
  note: string | null;
  loading: boolean;
  onAgain: () => void;
  onKeep: () => void;
  onClose: () => void;
}) {
  const { outfit, byId } = props;
  const pieces = outfit.garmentIds.map((id) => byId.get(id)).filter((g): g is Garment => Boolean(g));
  const spent = outfit.purchases.reduce((sum, p) => sum + (p.price || 0), 0);
  const budget = outfit.request.budget;

  return (
    <View style={styles.result}>
      <View style={{ gap: 6 }}>
        <Text style={type.eyebrow}>{[outfit.request.event, outfit.request.when].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.resultTitle}>{outfit.title}</Text>
      </View>

      {budget > 0 && (
        <View style={{ gap: 6 }}>
          <View style={styles.between}>
            <Text style={styles.muted}>Budget utilisé</Text>
            <Text style={styles.strong}>{spent.toFixed(0)} / {budget.toFixed(0)} €</Text>
          </View>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.min(100, (spent / budget) * 100)}%` }]} />
          </View>
        </View>
      )}

      {pieces.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Text style={type.eyebrow}>Dans ta penderie</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {pieces.map((g) => (
              <View key={g.id} style={styles.piece}>
                <Image source={{ uri: photoUri(g.photo) }} style={styles.piecePhoto} contentFit="cover" />
                <Text style={styles.pieceName} numberOfLines={2}>{g.name}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {outfit.purchases.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Text style={type.eyebrow}>À compléter</Text>
          {outfit.purchases.map((p) => (
            <View key={p.url} style={styles.buy}>
              <View style={styles.between}>
                <Text style={[styles.strong, { flex: 1 }]}>{p.name}</Text>
                <Text style={styles.strong}>{p.price ? `${p.price.toFixed(0)} €` : ''}</Text>
              </View>
              <Text style={styles.muted}>{p.store}</Text>
              <Text style={styles.why}>{p.why}</Text>
              <View style={styles.row}>
                <View style={{ flex: 1 }}><Button label="Voir" onPress={() => Linking.openURL(p.url)} /></View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Je l’ai acheté"
                    variant="outline"
                    onPress={() => router.push({ pathname: '/ajouter', params: { name: p.name, category: p.category } })}
                  />
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.why_box}>
        <Text style={type.eyebrow}>Pourquoi cette tenue</Text>
        <Text style={styles.whyText}>{outfit.explanation}</Text>
        {props.note && <Text style={styles.muted}>{props.note}</Text>}
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}><Button label={props.loading ? '…' : 'Autre idée'} variant="outline" onPress={props.onAgain} disabled={props.loading} /></View>
        <View style={{ flex: 1 }}><Button label="Je la garde" onPress={props.onKeep} disabled={props.loading} /></View>
      </View>
      <Pressable onPress={props.onClose} accessibilityRole="button" style={styles.close}>
        <Text style={styles.muted}>Fermer</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  form: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  loading: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', minHeight: 52 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 18, flexShrink: 1 },
  strong: { fontSize: 14, fontWeight: '600', color: colors.ink },
  notice: { backgroundColor: colors.linen, borderRadius: 18, padding: spacing.md, gap: 4 },
  noticeTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  noticeText: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  result: { gap: spacing.lg },
  resultTitle: { fontSize: 28, color: colors.ink, lineHeight: 32 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.linen },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
  piece: { width: 110, backgroundColor: colors.white, borderRadius: 16, padding: 8, gap: 6 },
  piecePhoto: { width: '100%', aspectRatio: 1, borderRadius: 10, backgroundColor: colors.linen },
  pieceName: { fontSize: 12, fontWeight: '600', color: colors.ink },
  buy: { backgroundColor: colors.white, borderRadius: radius.card, padding: spacing.md, gap: 6 },
  why: { fontSize: 13, color: colors.ink, lineHeight: 18, marginBottom: 6 },
  why_box: { backgroundColor: colors.linen, borderRadius: 18, padding: spacing.md, gap: 6 },
  whyText: { fontSize: 14, color: '#3A4150', lineHeight: 20 },
  close: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  savedRow: { backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  savedTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  chevron: { fontSize: 24, color: colors.ink },
});
