import type { SQLiteDatabase } from 'expo-sqlite';
import type { Garment } from './wardrobe';
import type { Profile } from './profile';

export type OutfitRequest = {
  event: string;
  details: string;
  when: string;
  budget: number;
};

export type PurchaseSuggestion = {
  name: string;
  category: string;
  store: string;
  price: number;
  url: string;
  why: string;
};

export type Outfit = {
  id: string;
  title: string;
  request: OutfitRequest;
  garmentIds: string[];
  purchases: PurchaseSuggestion[];
  explanation: string;
  createdAt: number;
};

/** Ce qu'on envoie à l'IA : les tags, jamais les photos. */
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

export async function listOutfits(db: SQLiteDatabase): Promise<Outfit[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM outfits ORDER BY createdAt DESC');
  return rows.map((r) => JSON.parse(r.data));
}

export async function saveOutfit(db: SQLiteDatabase, outfit: Outfit) {
  await db.runAsync('INSERT OR REPLACE INTO outfits (id, data, createdAt) VALUES (?, ?, ?)', [
    outfit.id,
    JSON.stringify(outfit),
    outfit.createdAt,
  ]);
}

export async function deleteOutfit(db: SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM outfits WHERE id = ?', [id]);
}

const EVENT_TO_OCCASION: Record<string, string> = {
  Soirée: 'Soirée',
  Bureau: 'Bureau',
  'Entretien': 'Bureau',
  Mariage: 'Cérémonie',
  'Rendez-vous': 'Soirée',
  'Week-end': 'Week-end',
  Sport: 'Sport',
};

function currentSeason(date = new Date()): string {
  const m = date.getMonth();
  if (m <= 1 || m === 11) return 'Hiver';
  if (m <= 4) return 'Printemps';
  if (m <= 7) return 'Été';
  return 'Automne';
}

/**
 * Tenue composée sans IA : une pièce par catégorie, en privilégiant l'occasion
 * et la saison. Sert quand l'IA n'est pas configurée ou ne répond pas.
 */
export function composeLocally(garments: Garment[], request: OutfitRequest): Omit<Outfit, 'id' | 'createdAt'> {
  const occasion = EVENT_TO_OCCASION[request.event] ?? 'Quotidien';
  const season = currentSeason();
  const score = (g: Garment) =>
    (g.occasions.includes(occasion) ? 2 : 0) + (g.seasons.includes(season) || g.seasons.length === 0 ? 1 : 0) + Math.random() * 0.5;
  const best = (cats: string[]) =>
    garments.filter((g) => cats.includes(g.category)).sort((a, b) => score(b) - score(a))[0];

  const dress = best(['Robes']);
  const picks = dress && score(dress) >= 2
    ? [dress, best(['Vestes']), best(['Chaussures']), best(['Accessoires'])]
    : [best(['Hauts']), best(['Bas']), best(['Vestes']), best(['Chaussures']), best(['Accessoires'])];
  const chosen = picks.filter((g): g is Garment => Boolean(g));

  return {
    title: `${request.event}${request.details ? ` · ${request.details}` : ''}`,
    request,
    garmentIds: chosen.map((g) => g.id),
    purchases: [],
    explanation: chosen.length
      ? `Composée depuis ta penderie pour l’occasion « ${occasion} », en saison ${season.toLowerCase()}.`
      : 'Ta penderie est encore vide : ajoute quelques vêtements pour que je compose une tenue.',
  };
}

export type { Profile };
