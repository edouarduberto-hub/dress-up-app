// Looks: pieces placed on the mannequin, ideas to complete the empty spots, saved looks.
import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import type { Garment } from './wardrobe';
import type { Profile } from './profile';
import { tagLabel, type Strings } from './i18n';
import { fromLegacy } from './tags';

export const SLOTS = ['outerwear', 'top', 'bottom', 'shoes', 'accessory'] as const;
export type Slot = (typeof SLOTS)[number];

/** Wardrobe categories that fit each spot. A dress goes in the top spot and covers the bottom. */
export const SLOT_CATEGORIES: Record<Slot, string[]> = {
  outerwear: ['outerwear'],
  top: ['tops', 'dresses'],
  bottom: ['bottoms'],
  shoes: ['shoes'],
  accessory: ['accessories'],
};

export const SOURCES = ['wardrobe', 'shop', 'mix'] as const;
export type Source = (typeof SOURCES)[number];

export type LookRequest = {
  /** An EVENTS key. */
  event: string;
  details: string;
  when: string;
  budget: number;
  source: Source;
  /** What the person wants for the piece being searched again, e.g. "darker, in leather". */
  pieceNote?: string;
};

export type ShopIdea = {
  name: string;
  /** A CATEGORIES key. */
  category: string;
  store: string;
  /** Street address of a store in the shopping city, empty when online only. */
  address: string;
  price: number;
  url: string;
  why: string;
  /** Product photo read from the product page, when there is one. */
  image?: string;
};

export type Idea = { kind: 'wardrobe'; garmentId: string } | { kind: 'shop'; item: ShopIdea };

export type Proposal = {
  title: string;
  explanation: string;
  ideas: Partial<Record<Slot, Idea[]>>;
};

export type Look = {
  id: string;
  title: string;
  request: LookRequest;
  picks: Partial<Record<Slot, Idea>>;
  explanation: string;
  /** File name of the try-on picture, in the app's documents folder. */
  render?: string;
  /** Pieces of the look that the try-on picture could not show (no photo, or failed). */
  renderMissing?: Slot[];
  createdAt: number;
};

/** What is sent to the AI: tags only, never the photos. */
export function wardrobeSummary(garments: Garment[]) {
  return garments.map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    color: g.color,
    seasons: g.seasons,
    occasions: g.occasions,
  }));
}

export function slotForCategory(category: string): Slot | null {
  const key = fromLegacy(category);
  return SLOTS.find((s) => SLOT_CATEGORIES[s].includes(key)) ?? null;
}

export function ideaCategory(idea: Idea, byId: Map<string, Garment>): string | undefined {
  return idea.kind === 'shop' ? idea.item.category : byId.get(idea.garmentId)?.category;
}

/** The bottom spot is not needed when the top spot holds a dress. */
export function isBottomCovered(top: Idea | undefined, byId: Map<string, Garment>) {
  return Boolean(top && ideaCategory(top, byId) === 'dresses');
}

export function shopTotal(picks: Partial<Record<Slot, Idea>>) {
  return Object.values(picks).reduce((sum, i) => sum + (i?.kind === 'shop' ? i.item.price || 0 : 0), 0);
}

export async function listLooks(db: SQLiteDatabase): Promise<Look[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM outfits ORDER BY createdAt DESC');
  return rows.map((r) => fromStored(JSON.parse(r.data)));
}

export async function saveLook(db: SQLiteDatabase, look: Look) {
  await db.runAsync('INSERT OR REPLACE INTO outfits (id, data, createdAt) VALUES (?, ?, ?)', [
    look.id,
    JSON.stringify(look),
    look.createdAt,
  ]);
}

/** Gives a new look its id and date. */
export function stampLook(look: Omit<Look, 'id' | 'createdAt'>): Look {
  return { ...look, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() };
}

export async function deleteLook(db: SQLiteDatabase, look: Look) {
  await db.runAsync('DELETE FROM outfits WHERE id = ?', [look.id]);
  if (look.render) {
    const file = new File(Paths.document, look.render);
    if (file.exists) file.delete();
  }
}

type LegacyOutfit = {
  id: string;
  title: string;
  request: { event: string; details: string; when: string; budget: number };
  garmentIds: string[];
  purchases: { name: string; category: string; store: string; price: number; url: string; why: string }[];
  explanation: string;
  createdAt: number;
};

/** Outfits saved before the look builder had a list of pieces instead of spots. */
function fromStored(data: Look | LegacyOutfit): Look {
  if ('picks' in data) return data;
  const picks: Partial<Record<Slot, Idea>> = {};
  for (const p of data.purchases ?? []) {
    const slot = slotForCategory(p.category) ?? 'accessory';
    picks[slot] ??= { kind: 'shop', item: { ...p, category: fromLegacy(p.category), address: '' } };
  }
  return {
    id: data.id,
    title: data.title,
    request: { ...data.request, source: data.purchases?.length ? 'mix' : 'wardrobe' },
    picks,
    explanation: data.explanation,
    createdAt: data.createdAt,
    // Wardrobe pieces are placed by the screen, which knows their categories.
    ...({ legacyGarmentIds: data.garmentIds } as object),
  };
}

/** Places the wardrobe pieces of an old outfit once their categories are known. */
export function withLegacyPieces(look: Look, byId: Map<string, Garment>): Look {
  const ids = (look as Look & { legacyGarmentIds?: string[] }).legacyGarmentIds;
  if (!ids) return look;
  const picks = { ...look.picks };
  for (const id of ids) {
    const g = byId.get(id);
    const slot = g && slotForCategory(g.category);
    if (slot) picks[slot] ??= { kind: 'wardrobe', garmentId: id };
  }
  return { ...look, picks };
}

const EVENT_TO_OCCASION: Record<string, string> = {
  evening: 'evening',
  work: 'work',
  interview: 'work',
  wedding: 'ceremony',
  date: 'evening',
  weekend: 'weekend',
  sport: 'sport',
};

function currentSeason(date = new Date()): string {
  const m = date.getMonth();
  if (m <= 1 || m === 11) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'fall';
}

/**
 * Ideas from the wardrobe only, without AI: up to three pieces per empty spot,
 * favouring the occasion and the season.
 */
export function proposeLocally(
  garments: Garment[],
  request: LookRequest,
  pinned: Partial<Record<Slot, string>>,
  emptySlots: Slot[],
  t: Strings,
): Proposal {
  const occasion = EVENT_TO_OCCASION[request.event] ?? 'everyday';
  const season = currentSeason();
  const used = new Set(Object.values(pinned));
  const score = (g: Garment) =>
    (g.occasions.includes(occasion) ? 2 : 0) + (g.seasons.includes(season) || g.seasons.length === 0 ? 1 : 0) + Math.random() * 0.5;

  const ideas: Partial<Record<Slot, Idea[]>> = {};
  for (const slot of emptySlots) {
    // With a bottom already chosen, a dress no longer fits the top spot.
    const cats = slot === 'top' && pinned.bottom ? ['tops'] : SLOT_CATEGORIES[slot];
    ideas[slot] = garments
      .filter((g) => cats.includes(g.category) && !used.has(g.id))
      .sort((a, b) => score(b) - score(a))
      .slice(0, 3)
      .map((g) => ({ kind: 'wardrobe', garmentId: g.id }));
  }
  const eventLabel = tagLabel(t, 'event', request.event);
  return {
    title: `${eventLabel}${request.details ? ` · ${request.details}` : ''}`,
    explanation: t.look.localWhy(tagLabel(t, 'occasion', occasion), tagLabel(t, 'season', season).toLowerCase()),
    ideas,
  };
}

export type { Profile };
