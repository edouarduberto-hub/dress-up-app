// Virtual try-on: dresses the person's photo in the look, through the Supabase function "try-on".
import { File, Paths } from 'expo-file-system';
import { smallJpegBase64 } from './images';
import { callFunctionDetailed } from './supabase';
import type { Idea, Slot } from './outfits';
import type { Garment } from './wardrobe';

/** A piece to put on: its photo, or the product page the server reads the photo from. */
type TryOnGarment = { slot: Slot; image?: string; url?: string; category: 'tops' | 'bottoms' | 'one-pieces' };

/** Order in which pieces are put on: bottom first, then top or dress, then the jacket over them. */
const ORDER: Slot[] = ['bottom', 'top', 'outerwear'];

async function dataUri(fileName: string, max: number) {
  return `data:image/jpeg;base64,${await smallJpegBase64(new File(Paths.document, fileName).uri, max)}`;
}

export type TryOnResult =
  | { file: string; error: null; missing: Slot[] }
  | { file: null; error: string; details?: string };

/**
 * Dresses the person's photo in the look. Returns the picture's file name, or why it failed.
 * Pieces without a usable photo are left out, and the rest is still shown: `missing` lists them.
 * Shoes and accessories are not supported by the try-on service yet.
 */
export async function tryOn(
  bodyPhoto: string,
  picks: Partial<Record<Slot, Idea>>,
  byId: Map<string, Garment>,
): Promise<TryOnResult> {
  const garments: TryOnGarment[] = [];
  // What happened to each piece, to explain a failure.
  const notes: string[] = [];
  for (const slot of Object.keys(picks) as Slot[]) {
    if (!ORDER.includes(slot)) notes.push(`${slot}: not supported`);
  }
  for (const slot of ORDER) {
    const idea = picks[slot];
    if (!idea) continue;
    const category = idea.kind === 'shop' ? idea.item.category : byId.get(idea.garmentId)?.category;
    const tryOnCategory = category === 'dresses' ? 'one-pieces' : slot === 'bottom' ? 'bottoms' : 'tops';
    if (idea.kind === 'wardrobe') {
      const g = byId.get(idea.garmentId);
      if (g) {
        garments.push({ slot, image: await dataUri(g.photo, 1024), category: tryOnCategory });
        notes.push(`${slot}: wardrobe`);
      } else {
        notes.push(`${slot}: wardrobe piece not found`);
      }
    } else if (idea.item.image) {
      garments.push({ slot, image: idea.item.image, category: tryOnCategory });
      notes.push(`${slot}: shop photo`);
    } else if (idea.item.url) {
      garments.push({ slot, url: idea.item.url, category: tryOnCategory });
      notes.push(`${slot}: shop page`);
    }
  }
  if (!garments.length) {
    return { file: null, error: 'no garment with a photo', details: notes.join(', ') || 'no piece on the look' };
  }

  const { data, error } = await callFunctionDetailed<{ image: string; skipped?: string[] }>('try-on', {
    model: await dataUri(bodyPhoto, 1536),
    garments,
  });
  if (!data?.image?.startsWith('https://')) {
    return { file: null, error: error ?? 'no picture returned', details: notes.join(', ') };
  }

  // The service keeps its pictures for a few days only: keep a copy on the phone.
  const name = `tryon-${Date.now().toString(36)}.jpg`;
  await File.downloadFileAsync(data.image, new File(Paths.document, name));
  // Pieces the picture does not show: those without a photo here, and those the server skipped.
  const sent = new Set(garments.map((g) => g.slot));
  const skipped = new Set(data.skipped ?? []);
  const missing = ORDER.filter((slot) => picks[slot] && (!sent.has(slot) || skipped.has(slot)));
  return { file: name, error: null, missing };
}
