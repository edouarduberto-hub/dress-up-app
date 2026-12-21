import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Mannequin, type SlotView } from '@/components/Mannequin';
import { PiecePicker } from '@/components/PiecePicker';
import { TagGroup } from '@/components/TagGroup';
import {
  deleteLook,
  isBottomCovered,
  listLooks,
  proposeLocally,
  saveLook,
  stampLook,
  shopTotal,
  SLOT_CATEGORIES,
  SLOTS,
  SOURCES,
  withLegacyPieces,
  type Idea,
  type Look,
  type LookRequest,
  type Proposal,
  type ShopIdea,
  type Slot,
  type Source,
} from '@/lib/outfits';
import { getProfile, isProfileComplete, type Profile } from '@/lib/profile';
import { useSettings } from '@/lib/settings';
import { changeBodyPhoto, type PhotoBusy } from '@/lib/bodyPhoto';
import { completeLook } from '@/lib/stylist';
import { tryOn } from '@/lib/tryon';
import { aiEnabled } from '@/lib/supabase';
import { EVENTS } from '@/lib/tags';
import { listGarments, photoUri, type Garment } from '@/lib/wardrobe';
import { colors, radius, spacing, type } from '@/theme';

type Picks = Partial<Record<Slot, Idea>>;

export default function Looks() {
  const db = useSQLiteContext();
  const { t, label, settings, currencySymbol, money } = useSettings();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [saved, setSaved] = useState<Look[]>([]);

  const [event, setEvent] = useState<string>('evening');
  const [details, setDetails] = useState('');
  const [when, setWhen] = useState('');
  const [budget, setBudget] = useState('');
  const [source, setSource] = useState<Source>('mix');

  const [pinned, setPinned] = useState<Partial<Record<Slot, string>>>({});
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [choice, setChoice] = useState<Partial<Record<Slot, number>>>({});
  const [pickerSlot, setPickerSlot] = useState<Slot | null>(null);
  const [viewing, setViewing] = useState<Look | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [render, setRender] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderMissing, setRenderMissing] = useState<Slot[]>([]);
  const [checkingPhoto, setCheckingPhoto] = useState<PhotoBusy>(null);
  const [searchingSlot, setSearchingSlot] = useState<Slot | null>(null);

  const reload = useCallback(() => {
    getProfile(db).then(setProfile);
    listGarments(db).then(setGarments);
    listLooks(db).then(setSaved);
  }, [db]);

  useFocusEffect(reload);

  const byId = useMemo(() => new Map(garments.map((g) => [g.id, g])), [garments]);
  const budgetValue = Number(budget.replace(',', '.')) || 0;
  const needsBudget = source !== 'wardrobe' && budgetValue <= 0;

  // The look as it stands: pieces placed by hand, then the ideas chosen for the other spots.
  const picks: Picks = {};
  for (const slot of SLOTS) {
    const id = pinned[slot];
    const idea = proposal?.ideas[slot]?.[choice[slot] ?? -1];
    if (id) picks[slot] = { kind: 'wardrobe', garmentId: id };
    else if (idea) picks[slot] = idea;
  }
  if (isBottomCovered(picks.top, byId)) delete picks.bottom;
  const spent = shopTotal(picks);

  const pinnedDress = Boolean(pinned.top && byId.get(pinned.top)?.category === 'dresses');
  const emptySlots = SLOTS.filter((s) => !pinned[s] && !(s === 'bottom' && pinnedDress));

  function slotViews(look: Picks, editable: boolean): Record<Slot, SlotView> {
    const views = {} as Record<Slot, SlotView>;
    for (const slot of SLOTS) {
      const slotLabel = t.look.slots[slot];
      const idea = look[slot];
      if (slot === 'bottom' && isBottomCovered(look.top, byId)) {
        views[slot] = { label: slotLabel, caption: t.look.coveredByDress, state: 'covered' };
      } else if (idea?.kind === 'wardrobe') {
        const g = byId.get(idea.garmentId);
        views[slot] = {
          label: slotLabel,
          photo: g && photoUri(g.photo),
          caption: g?.name ?? '',
          state: pinned[slot] && editable ? 'pinned' : 'suggested',
        };
      } else if (idea?.kind === 'shop') {
        views[slot] = {
          label: slotLabel,
          photo: idea.item.image || undefined,
          badge: money(idea.item.price),
          caption: idea.item.name,
          state: 'suggested',
        };
      } else if (editable && searchingSlot === slot) {
        views[slot] = { label: slotLabel, caption: t.look.searching, state: 'empty' };
      } else {
        const noIdea = editable && proposal && !proposal.ideas[slot]?.length;
        views[slot] = { label: slotLabel, caption: noIdea ? t.look.noIdeas : editable ? t.look.tapToAdd : '—', state: 'empty' };
      }
    }
    return views;
  }

  /**
   * One idea per spot, using the budget well: for each spot, the most expensive piece to buy that
   * still leaves enough for the cheapest piece of the spots after it; a wardrobe piece otherwise.
   */
  function firstChoices(p: Proposal, max: number) {
    const next: Partial<Record<Slot, number>> = {};
    const cheapest = (slot: Slot) => {
      const ideas = p.ideas[slot] ?? [];
      if (!ideas.length || ideas.some((i) => i.kind === 'wardrobe')) return 0;
      return Math.min(...ideas.map((i) => (i.kind === 'shop' ? i.item.price : 0)));
    };
    let total = 0;
    SLOTS.forEach((slot, n) => {
      const ideas = p.ideas[slot] ?? [];
      const reserve = SLOTS.slice(n + 1).reduce((sum, s) => sum + cheapest(s), 0);
      let best = -1;
      ideas.forEach((idea, index) => {
        if (idea.kind !== 'shop' || total + idea.item.price + reserve > max) return;
        const current = ideas[best];
        if (best < 0 || (current.kind === 'shop' && idea.item.price > current.item.price)) best = index;
      });
      if (best < 0) best = ideas.findIndex((i) => i.kind === 'wardrobe');
      if (best < 0) return;
      next[slot] = best;
      const idea = ideas[best];
      if (idea.kind === 'shop') total += idea.item.price;
    });
    return next;
  }

  /** New ideas for one piece only, keeping the rest of the look. */
  async function searchSlot(slot: Slot, note = '') {
    if (!profile) return;
    setPickerSlot(null);
    const others: Picks = { ...picks };
    delete others[slot];
    const spentOnOthers = shopTotal(others);
    if (source !== 'wardrobe' && budgetValue - spentOnOthers <= 0) {
      Alert.alert(t.look.searchThis, t.look.budgetRequired);
      return;
    }
    const request: LookRequest = {
      event,
      details: details.trim(),
      when: when.trim(),
      budget: Math.max(0, budgetValue - spentOnOthers),
      source,
      ...(note ? { pieceNote: note } : {}),
    };
    const otherPinned: Partial<Record<Slot, string>> = {};
    const otherToBuy: Partial<Record<Slot, ShopIdea>> = {};
    for (const s of SLOTS) {
      const idea = others[s];
      if (idea?.kind === 'wardrobe') otherPinned[s] = idea.garmentId;
      else if (idea?.kind === 'shop') otherToBuy[s] = idea.item;
    }
    setSearchingSlot(slot);
    const ai = await completeLook(profile, garments, request, otherPinned, [slot], settings, otherToBuy);
    const found = ai ?? proposeLocally(garments, request, otherPinned, [slot], t);
    const slotIdeas = found.ideas[slot] ?? [];
    setSearchingSlot(null);
    setPinned((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setProposal((prev) => ({
      title: prev?.title ?? found.title,
      explanation: prev?.explanation ?? found.explanation,
      ideas: { ...(prev?.ideas ?? {}), [slot]: slotIdeas },
    }));
    const best = firstChoices({ title: '', explanation: '', ideas: { [slot]: slotIdeas } }, request.budget)[slot];
    setChoice((c) => {
      const next = { ...c };
      if (best === undefined) delete next[slot];
      else next[slot] = best;
      return next;
    });
    setRender(null);
  }

  async function complete() {
    if (!profile || emptySlots.length === 0 || needsBudget) return;
    const request: LookRequest = { event, details: details.trim(), when: when.trim(), budget: budgetValue, source };
    setLoading(true);
    setNote(null);
    const ai = await completeLook(profile, garments, request, pinned, emptySlots, settings);
    const result = ai ?? proposeLocally(garments, request, pinned, emptySlots, t);
    if (!ai && source !== 'wardrobe') setNote(aiEnabled ? t.look.aiFailed : t.look.noAiShop);
    setProposal(result);
    setChoice(firstChoices(result, source === 'wardrobe' ? 0 : budgetValue));
    setRender(null);
    setLoading(false);
  }

  function pick(garment: Garment | null) {
    if (!pickerSlot) return;
    setPinned((prev) => {
      const next = { ...prev };
      if (garment) next[pickerSlot] = garment.id;
      else delete next[pickerSlot];
      if (garment?.category === 'dresses') delete next.bottom;
      return next;
    });
    setRender(null);
    setPickerSlot(null);
  }

  function choose(slot: Slot, index: number) {
    setChoice((c) => ({ ...c, [slot]: index }));
    setRender(null);
  }

  /** Dresses the person's photo in the look; returns the picture's file name and the pieces it lacks. */
  async function runTryOn(look: Picks): Promise<{ file: string; missing: Slot[] } | null> {
    if (!aiEnabled) {
      Alert.alert(t.look.tryOn, t.look.tryOnNotAvailable);
      return null;
    }
    if (!profile?.bodyPhoto) {
      Alert.alert(t.look.tryOnNeedsPhotoTitle, t.look.tryOnNeedsPhotoText, [
        { text: t.outfits.cancel, style: 'cancel' },
        { text: t.look.addPhoto, onPress: () => router.push('/profil') },
      ]);
      return null;
    }
    if (profile.bodyPhotoOk === false) {
      const goOn = await new Promise<boolean>((resolve) =>
        Alert.alert(t.look.tryOn, t.look.tryOnUncheckedText, [
          { text: t.look.changePhoto, onPress: () => resolve(false) },
          { text: t.look.tryAnyway, onPress: () => resolve(true) },
        ]),
      );
      if (!goOn) {
        changePhoto();
        return null;
      }
    }
    setRendering(true);
    const result = await tryOn(profile.bodyPhoto, look, byId).catch((e: unknown) => ({
      file: null,
      error: e instanceof Error ? e.message : String(e),
    }));
    setRendering(false);
    if (!result.file) {
      Alert.alert(
        t.look.tryOn,
        result.error === 'no garment with a photo'
          ? `${t.look.tryOnNoPhotos}\n\n(${'details' in result ? result.details : ''})`
          : `${t.look.tryOnFailed}\n\n(${result.error})`,
      );
      return null;
    }
    return { file: result.file, missing: result.missing };
  }

  /** Tapping the person offers to change their photo; a new photo clears the try-on. */
  async function changePhoto() {
    const result = await changeBodyPhoto(db, t, settings.language, setCheckingPhoto);
    if (!result) return;
    setProfile((p) => (p ? { ...p, bodyPhoto: result.name, bodyPhotoOk: result.ok } : p));
    setRender(null);
  }

  async function tryOnViewing() {
    if (!viewing) return;
    const result = await runTryOn(viewing.picks);
    if (!result) return;
    const updated = { ...viewing, render: result.file, renderMissing: result.missing };
    await saveLook(db, updated);
    setViewing(updated);
    reload();
  }

  function reset() {
    setRender(null);
    setPinned({});
    setProposal(null);
    setChoice({});
    setNote(null);
  }

  async function keep() {
    if (!proposal) return;
    const look = stampLook({
      title: proposal.title,
      request: { event, details: details.trim(), when: when.trim(), budget: budgetValue, source },
      picks,
      explanation: proposal.explanation,
      ...(render ? { render, renderMissing } : {}),
    });
    await saveLook(db, look);
    reset();
    reload();
  }

  const confirmDelete = (l: Look) =>
    Alert.alert(t.outfits.deleteTitle, l.title, [
      { text: t.outfits.cancel, style: 'cancel' },
      {
        text: t.outfits.delete,
        style: 'destructive',
        onPress: () =>
          deleteLook(db, l).then(() => {
            if (viewing?.id === l.id) setViewing(null);
            reload();
          }),
      },
    ]);

  const bodyUri = profile?.bodyPhoto ? photoUri(profile.bodyPhoto) : undefined;
  /** Names of the pieces the try-on picture does not show: shoes, accessories, and pieces without a photo. */
  const notShown = (look: Picks, missing: Slot[] = []) =>
    SLOTS.filter((slot) => look[slot] && (slot === 'shoes' || slot === 'accessory' || missing.includes(slot)))
      .map((slot) => t.look.slots[slot].toLowerCase())
      .join(', ');

  const pickerPieces = pickerSlot
    ? garments.filter(
        (g) =>
          SLOT_CATEGORIES[pickerSlot].includes(g.category) &&
          !Object.entries(pinned).some(([s, id]) => s !== pickerSlot && id === g.id),
      )
    : [];

  if (viewing) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.between}>
            <View style={{ gap: 6, flex: 1 }}>
              <Text style={type.eyebrow}>{[label('event', viewing.request.event), viewing.request.when].filter(Boolean).join(' · ')}</Text>
              <Text style={styles.resultTitle}>{viewing.title}</Text>
            </View>
            <Pressable
              onPress={() => confirmDelete(viewing)}
              hitSlop={10}
              style={styles.trash}
              accessibilityRole="button"
              accessibilityLabel={t.outfits.delete}
            >
              <Ionicons name="trash-outline" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <Mannequin
            slots={slotViews(viewing.picks, false)}
            render={viewing.render ? photoUri(viewing.render) : undefined}
            bodyPhoto={bodyUri}
            overlay={tryOnOverlay(Boolean(viewing.render), tryOnViewing)}
          />
          {viewing.render && notShown(viewing.picks, viewing.renderMissing) !== '' && (
            <Text style={styles.muted}>{t.look.tryOnLimits(notShown(viewing.picks, viewing.renderMissing))}</Text>
          )}
          {renderShoppingList(viewing.picks)}
          <View style={styles.whyBox}>
            <Text style={type.eyebrow}>{t.outfits.why}</Text>
            <Text style={styles.whyText}>{viewing.explanation}</Text>
          </View>
          <Button label={t.outfits.close} variant="outline" onPress={() => setViewing(null)} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={type.title}>{t.look.title}</Text>

        {profile && !isProfileComplete(profile) && (
          <Pressable style={styles.notice} onPress={() => router.push('/profil')} accessibilityRole="button">
            <Text style={styles.noticeTitle}>{t.outfits.completeTitle}</Text>
            <Text style={styles.noticeText}>{t.outfits.completeText}</Text>
          </Pressable>
        )}

        <TagGroup title={t.outfits.occasion} labelOf={(v) => label('event', v)} options={EVENTS} isSelected={(v) => v === event} onPress={setEvent} />
        <Field label={t.outfits.details} value={details} onChangeText={setDetails} placeholder={t.outfits.detailsPlaceholder} />
        <TagGroup
          title={t.look.source}
          options={SOURCES}
          labelOf={(v) => t.look.sources[v as Source]}
          isSelected={(v) => v === source}
          onPress={(v) => setSource(v as Source)}
        />
        <View style={styles.row}>
          <Field label={t.outfits.when} value={when} onChangeText={setWhen} placeholder={t.outfits.whenPlaceholder} />
          {source !== 'wardrobe' && (
            <Field label={t.outfits.budget(currencySymbol)} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="200" />
          )}
        </View>

        <Text style={styles.muted}>{t.look.hint}</Text>
        <Mannequin
          slots={slotViews(picks, true)}
          onPress={setPickerSlot}
          onFigurePress={changePhoto}
          render={render ? photoUri(render) : undefined}
          bodyPhoto={bodyUri}
          overlay={
            Object.keys(picks).length > 0
              ? tryOnOverlay(Boolean(render), async () => {
                  const result = await runTryOn(picks);
                  setRender(result?.file ?? null);
                  setRenderMissing(result?.missing ?? []);
                })
              : undefined
          }
        />
        {render && notShown(picks, renderMissing) !== '' && (
          <Text style={styles.muted}>{t.look.tryOnLimits(notShown(picks, renderMissing))}</Text>
        )}

        {source !== 'wardrobe' && budgetValue > 0 && proposal && (
          <View style={{ gap: 6 }}>
            <View style={styles.between}>
              <Text style={styles.muted}>{t.look.totalToBuy}</Text>
              <Text style={styles.strong}>{money(spent)} / {money(budgetValue)}</Text>
            </View>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.min(100, (spent / budgetValue) * 100)}%` }]} />
            </View>
          </View>
        )}

        {proposal &&
          emptySlots
            .filter((s) => !(s === 'bottom' && isBottomCovered(picks.top, byId)) && proposal.ideas[s]?.length)
            .map((slot) => {
              const others = spent - (picks[slot]?.kind === 'shop' ? (picks[slot] as { item: ShopIdea }).item.price : 0);
              return (
                <View key={slot} style={{ gap: spacing.sm }}>
                  <Text style={type.eyebrow}>{t.look.ideas} · {t.look.slots[slot]}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {proposal.ideas[slot]!.map((idea, index) => (
                      <View key={index}>
                        {renderIdea(
                          idea,
                          choice[slot] === index,
                          idea.kind === 'shop' && others + idea.item.price > budgetValue,
                          () => choose(slot, index),
                        )}
                      </View>
                    ))}
                  </ScrollView>
                </View>
              );
            })}

        {proposal && (
          <View style={styles.whyBox}>
            <Text style={type.eyebrow}>{t.outfits.why}</Text>
            <Text style={styles.whyText}>{proposal.explanation}</Text>
            {note && <Text style={styles.muted}>{note}</Text>}
          </View>
        )}

        {needsBudget && <Text style={styles.muted}>{t.look.budgetRequired}</Text>}
        {emptySlots.length === 0 && <Text style={styles.muted}>{t.look.nothingToComplete}</Text>}

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.goldText} />
            <Text style={styles.muted}>{t.look.completing}{aiEnabled && source !== 'wardrobe' ? t.look.completingAi : ''}…</Text>
          </View>
        ) : proposal ? (
          <View style={{ gap: spacing.sm }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button label={t.look.again} variant="outline" onPress={complete} /></View>
              <View style={{ flex: 1 }}><Button label={t.look.keep} onPress={keep} /></View>
            </View>
            <Pressable onPress={reset} accessibilityRole="button" style={styles.link}>
              <Text style={styles.muted}>{t.look.reset}</Text>
            </Pressable>
          </View>
        ) : (
          <Button label={t.look.complete} onPress={complete} disabled={needsBudget || emptySlots.length === 0} />
        )}

        {saved.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text style={type.eyebrow}>{t.look.saved}</Text>
            {saved.map((l) => (
              <Pressable
                key={l.id}
                style={styles.savedRow}
                onPress={() => setViewing(withLegacyPieces(l, byId))}
                onLongPress={() => confirmDelete(l)}
                accessibilityRole="button"
                accessibilityHint={t.outfits.deleteHint}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.savedTitle} numberOfLines={1}>{l.title}</Text>
                  <Text style={styles.muted}>
                    {l.request.when || new Date(l.createdAt).toLocaleDateString(t.locale)} · {label('event', l.request.event)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => confirmDelete(l)}
                  hitSlop={10}
                  style={styles.trash}
                  accessibilityRole="button"
                  accessibilityLabel={t.outfits.delete}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.muted} />
                </Pressable>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <PiecePicker
        title={pickerSlot && t.look.pickTitle(t.look.slots[pickerSlot])}
        pieces={pickerPieces}
        selectedId={pickerSlot ? pinned[pickerSlot] : undefined}
        emptyText={t.look.pickEmpty}
        noneLabel={t.look.pickNone}
        closeLabel={t.outfits.close}
        onPick={pick}
        onClose={() => setPickerSlot(null)}
        onSearch={pickerSlot && !loading && !searchingSlot ? (note) => searchSlot(pickerSlot, note) : undefined}
        searchLabel={t.look.searchThis}
        noteLabel={t.look.searchNote}
        notePlaceholder={t.look.searchNotePlaceholder}
      />
    </SafeAreaView>
  );

  // Render helpers (plain functions, not components, so cards keep their images between renders).
  function tryOnOverlay(hasRender: boolean, onPress: () => void) {
    if (rendering || checkingPhoto) {
      return (
        <View style={styles.pill}>
          <ActivityIndicator color={colors.ivory} />
          <Text style={styles.pillText}>{checkingPhoto === 'generating' ? t.profile.generating : checkingPhoto ? t.profile.checking : t.look.tryOnLoading}</Text>
        </View>
      );
    }
    return (
      <Pressable style={styles.pill} onPress={onPress} accessibilityRole="button">
        <Text style={styles.pillText}>{hasRender ? t.look.tryOnAgain : t.look.tryOn}</Text>
      </Pressable>
    );
  }


  function renderIdea(idea: Idea, selected: boolean, overBudget: boolean, onPress: () => void) {
    if (idea.kind === 'wardrobe') {
      const g = byId.get(idea.garmentId);
      return (
        <Pressable style={[styles.idea, { width: 130 }, selected && styles.ideaSelected]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}>
          {g && <Image source={{ uri: photoUri(g.photo) }} style={styles.ideaPhoto} contentFit="cover" />}
          <Text style={styles.ideaName} numberOfLines={2}>{g?.name}</Text>
          <Text style={styles.ideaMeta}>{t.look.fromWardrobe}</Text>
        </Pressable>
      );
    }
    const { item } = idea;
    return (
      <Pressable
        style={[styles.idea, { width: 230 }, selected && styles.ideaSelected, overBudget && { opacity: 0.5 }]}
        onPress={onPress}
        disabled={overBudget}
        accessibilityRole="button"
        accessibilityState={{ selected, disabled: overBudget }}
      >
        {item.image ? <Image source={{ uri: item.image }} style={styles.shopPhoto} contentFit="contain" /> : null}
        <View style={styles.between}>
          <Text style={[styles.ideaName, { flex: 1 }]} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.strong}>{money(item.price)}</Text>
        </View>
        <Text style={styles.ideaMeta} numberOfLines={2}>{[item.store, item.address].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.ideaWhy} numberOfLines={3}>{item.why}</Text>
        {overBudget && <Text style={styles.ideaMeta}>{t.look.overBudget}</Text>}
        <View style={styles.row}>
          <View style={{ flex: 1 }}><SmallButton label={t.outfits.view} onPress={() => Linking.openURL(item.url)} /></View>
          <View style={{ flex: 1 }}><SmallButton label={t.outfits.bought} outline onPress={() => bought(item)} /></View>
        </View>
      </Pressable>
    );
  }

  function renderShoppingList(look: Picks) {
    const items = SLOTS.map((s) => look[s]).filter((i): i is Extract<Idea, { kind: 'shop' }> => i?.kind === 'shop');
    if (!items.length) return null;
    return (
      <View style={{ gap: spacing.sm }}>
        <Text style={type.eyebrow}>{t.look.shopping} · {money(shopTotal(look))}</Text>
        {items.map(({ item }) => (
          <View key={item.url} style={styles.buy}>
            <View style={styles.between}>
              <Text style={[styles.strong, { flex: 1 }]}>{item.name}</Text>
              <Text style={styles.strong}>{money(item.price)}</Text>
            </View>
            <Text style={styles.muted}>{[item.store, item.address].filter(Boolean).join(' · ')}</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}><SmallButton label={t.outfits.view} onPress={() => Linking.openURL(item.url)} /></View>
              <View style={{ flex: 1 }}><SmallButton label={t.outfits.bought} outline onPress={() => bought(item)} /></View>
            </View>
          </View>
        ))}
      </View>
    );
  }
}

function bought(item: ShopIdea) {
  router.push({ pathname: '/ajouter', params: { name: item.name, category: item.category } });
}

function SmallButton({ label, onPress, outline = false }: { label: string; onPress: () => void; outline?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.small, outline ? styles.smallOutline : styles.smallFill, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.smallText, { color: outline ? colors.ink : colors.ivory }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  row: { flexDirection: 'row', gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  loading: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', minHeight: 52 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 18, flexShrink: 1 },
  strong: { fontSize: 14, fontWeight: '600', color: colors.ink },
  notice: { backgroundColor: colors.linen, borderRadius: 18, padding: spacing.md, gap: 4 },
  noticeTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  noticeText: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  resultTitle: { fontSize: 28, color: colors.ink, lineHeight: 32 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.linen },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
  idea: { backgroundColor: colors.white, borderRadius: 16, padding: 10, gap: 6, borderWidth: 1.5, borderColor: 'transparent' },
  ideaSelected: { borderColor: colors.ink },
  ideaPhoto: { width: '100%', aspectRatio: 1, borderRadius: 10, backgroundColor: colors.linen },
  shopPhoto: { width: '100%', height: 150, borderRadius: 10, backgroundColor: colors.white },
  ideaName: { fontSize: 13, fontWeight: '600', color: colors.ink },
  ideaMeta: { fontSize: 12, color: colors.goldText },
  ideaWhy: { fontSize: 12, color: colors.muted, lineHeight: 16 },
  buy: { backgroundColor: colors.white, borderRadius: radius.card, padding: spacing.md, gap: 6 },
  whyBox: { backgroundColor: colors.linen, borderRadius: 18, padding: spacing.md, gap: 6 },
  whyText: { fontSize: 14, color: '#3A4150', lineHeight: 20 },
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  savedRow: { backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  savedTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  chevron: { fontSize: 24, color: colors.ink },
  trash: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: colors.ink,
    borderRadius: radius.chip,
    paddingHorizontal: 16,
    minHeight: 44,
  },
  pillText: { color: colors.ivory, fontSize: 13, fontWeight: '500', flexShrink: 1 },
  small: { minHeight: 40, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  smallFill: { backgroundColor: colors.ink },
  smallOutline: { borderWidth: 1, borderColor: colors.ink },
  smallText: { fontSize: 13, fontWeight: '500' },
});
