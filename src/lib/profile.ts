import type { SQLiteDatabase } from 'expo-sqlite';

export type Profile = {
  firstName: string;
  silhouette: string; // a SILHOUETTES key
  gender: string; // a GENDERS key, used to make the body from a face photo
  heightCm: string;
  /** Optional measurements, as typed (e.g. 165 lb, 32 in): they make the made-up body more precise. */
  weight: string;
  chest: string;
  /** Women only: bra size, band and cup (e.g. 34B or 85B). */
  braSize: string;
  waist: string;
  hips: string;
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
  gender: '',
  heightCm: '',
  weight: '',
  chest: '',
  braSize: '',
  waist: '',
  hips: '',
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
export const GENDERS = ['woman', 'man'] as const;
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
