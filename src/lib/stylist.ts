// Ideas to complete a look, from the AI, through the Supabase function "suggest-outfit".
import { callFunction } from './supabase';
import {
  SLOT_CATEGORIES,
  SLOTS,
  wardrobeSummary,
  type Idea,
  type LookRequest,
  type Proposal,
  type ShopIdea,
  type Slot,
} from './outfits';
import type { Profile } from './profile';
import type { Settings } from './settings';
import { currentPlace } from './location';
import type { Garment } from './wardrobe';

type StylistAnswer = {
  title: string;
  explanation: string;
  slots: { slot: Slot; wardrobeIds: string[]; shop: ShopIdea[] }[];
};

export async function completeLook(
  profile: Profile,
  garments: Garment[],
  request: LookRequest,
  pinned: Partial<Record<Slot, string>>,
  emptySlots: Slot[],
  settings: Settings,
  /** Pieces to buy already chosen on the look, so new ideas go with them. */
  chosenToBuy: Partial<Record<Slot, ShopIdea>> = {},
): Promise<Proposal | null> {
  // Older profiles may still hold a city: the shopping city now comes from the settings.
  const { city: _oldCity, ...cleanProfile } = profile as Profile & { city?: string };
  const byId = new Map(garments.map((g) => [g.id, g]));
  // Where the person is now (when allowed): stores around them, look adapted to the place.
  const place = settings.useLocation ? await currentPlace() : null;
  const answer = await callFunction<StylistAnswer>('suggest-outfit', {
    profile: cleanProfile,
    language: settings.language,
    city: place?.label ?? settings.city,
    ...(place ? { location: { city: place.city, region: place.region, country: place.country, timezone: place.timezone } } : {}),
    currency: settings.currency,
    request,
    wardrobe: wardrobeSummary(garments),
    pinned: {
      ...Object.fromEntries(
        Object.entries(chosenToBuy).map(([slot, p]) => [slot, { name: p.name, category: p.category, price: p.price, store: p.store }]),
      ),
      ...Object.fromEntries(
        Object.entries(pinned)
          .filter(([, id]) => byId.has(id))
          .map(([slot, id]) => [slot, wardrobeSummary([byId.get(id)!])[0]]),
      ),
    },
    emptySlots,
  });
  if (!answer || !Array.isArray(answer.slots)) return null;

  // Keep only what the request allows: known wardrobe pieces of the right type,
  // https links, and prices within the budget.
  const used = new Set(Object.values(pinned));
  const ideas: Partial<Record<Slot, Idea[]>> = {};
  for (const s of answer.slots) {
    if (!SLOTS.includes(s.slot) || !emptySlots.includes(s.slot)) continue;
    const fromWardrobe: Idea[] = request.source === 'shop' ? [] : (s.wardrobeIds ?? [])
      .filter((id) => !used.has(id) && SLOT_CATEGORIES[s.slot].includes(byId.get(id)?.category ?? ''))
      .slice(0, 3)
      .map((id) => ({ kind: 'wardrobe', garmentId: id }));
    const fromShop: Idea[] = request.source === 'wardrobe' ? [] : (s.shop ?? [])
      .filter((i) => /^https:\/\//.test(i.url) && i.price > 0 && i.price <= request.budget)
      .slice(0, 3)
      .map((item) => ({ kind: 'shop', item }));
    ideas[s.slot] = [...(ideas[s.slot] ?? []), ...fromWardrobe, ...fromShop];
  }
  return { title: answer.title, explanation: answer.explanation, ideas };
}
