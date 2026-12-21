import type { SQLiteDatabase } from 'expo-sqlite';

export type Profile = {
  firstName: string;
  silhouette: string; // a SILHOUETTES key
  heightCm: string;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
  morphology: string;
  styles: string[];
  notes: string;
  /** File name of the full-length photo used for the try-on, in the app's documents folder. */
  bodyPhoto: string;
  /** Result of the photo check: true passed, false failed, null not checked. */
  bodyPhotoOk: boolean | null;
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
  notes: '',
  bodyPhoto: '',
  bodyPhotoOk: null,
};

export const SILHOUETTES = ['women', 'men', 'neutral'] as const;
export const MORPHOLOGIES = ['pear', 'invertedTriangle', 'rectangle', 'hourglass', 'oval', 'unsure'] as const;
export const STYLES = ['classic', 'minimalist', 'chic', 'casual', 'boho', 'streetwear', 'rock', 'sportswear'] as const;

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
