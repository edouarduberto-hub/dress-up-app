import type { SQLiteDatabase } from 'expo-sqlite';

export type Profile = {
  firstName: string;
  silhouette: string; // Femme, Homme, Neutre
  heightCm: string;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
  morphology: string;
  styles: string[];
  city: string;
  notes: string;
};

export const EMPTY_PROFILE: Profile = {
  firstName: '',
  silhouette: '',
  heightCm: '',
  topSize: '',
  bottomSize: '',
  shoeSize: '',
  morphology: '',
  styles: [],
  city: '',
  notes: '',
};

export const SILHOUETTES = ['Femme', 'Homme', 'Neutre'] as const;
export const MORPHOLOGIES = ['Triangle', 'Triangle inversé', 'Rectangle', 'Sablier', 'Ovale', 'Je ne sais pas'] as const;
export const STYLES = ['Classique', 'Minimaliste', 'Chic', 'Casual', 'Bohème', 'Streetwear', 'Rock', 'Sportswear'] as const;

export async function getProfile(db: SQLiteDatabase): Promise<Profile> {
  const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM profile WHERE id = 1');
  return row ? { ...EMPTY_PROFILE, ...JSON.parse(row.data) } : EMPTY_PROFILE;
}

export async function saveProfile(db: SQLiteDatabase, profile: Profile) {
  await db.runAsync('INSERT OR REPLACE INTO profile (id, data) VALUES (1, ?)', [JSON.stringify(profile)]);
}

export function isProfileComplete(p: Profile) {
  return Boolean(p.silhouette && p.topSize && p.bottomSize);
}
