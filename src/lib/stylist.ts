// Composition d'une tenue par l'IA, via la fonction Supabase « suggest-outfit ».
import { callFunction } from './supabase';
import { wardrobeSummary, type OutfitRequest, type PurchaseSuggestion } from './outfits';
import type { Profile } from './profile';
import type { Garment } from './wardrobe';

export type StylistAnswer = {
  title: string;
  garmentIds: string[];
  purchases: PurchaseSuggestion[];
  explanation: string;
};

export async function suggestOutfit(profile: Profile, garments: Garment[], request: OutfitRequest) {
  const answer = await callFunction<StylistAnswer>('suggest-outfit', {
    profile,
    wardrobe: wardrobeSummary(garments),
    request,
  });
  if (!answer) return null;
  const known = new Set(garments.map((g) => g.id));
  return {
    ...answer,
    garmentIds: answer.garmentIds.filter((id) => known.has(id)),
    purchases: answer.purchases.filter((p) => /^https:\/\//.test(p.url)),
  };
}
