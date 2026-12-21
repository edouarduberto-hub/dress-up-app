// Virtual try-on: dresses the person's photo in the look, through the Supabase function "try-on".
import { File, Paths } from 'expo-file-system';
import { smallJpegBase64 } from './images';
import { callFunctionDetailed } from './supabase';
import type { Idea, Slot } from './outfits';
import type { Garment } from './wardrobe';

type TryOnGarment = { image: string; category: 'tops' | 'bottoms' | 'one-pieces' };

/** Order in which pieces are put on: bottom first, then top or dress, then the jacket over them. */
const ORDER: Slot[] = ['bottom', 'top', 'outerwear'];

async function dataUri(fileName: string, max: number) {
  return `data:image/jpeg;base64,${await smallJpegBase64(new File(Paths.document, fileName).uri, max)}`;
}

export type TryOnResult = { file: string; error: null } | { file: null; error: string };

/**
 * Dresses the person's photo in the look. Returns the picture's file name, or why it failed.
 * Shoes and accessories are not supported by the try-on service yet.
 */
export async function tryOn(
  bodyPhoto: string,
  picks: Partial<Record<Slot, Idea>>,
  byId: Map<string, Garment>,
): Promise<TryOnResult> {
  const garments: TryOnGarment[] = [];
  for (const slot of ORDER) {
    const idea = picks[slot];
    if (!idea) continue;
    const category = idea.kind === 'shop' ? idea.item.category : byId.get(idea.garmentId)?.category;
    const tryOnCategory = category === 'dresses' ? 'one-pieces' : slot === 'bottom' ? 'bottoms' : 'tops';
    if (idea.kind === 'wardrobe') {
      const g = byId.get(idea.garmentId);
      if (g) garments.push({ image: await dataUri(g.photo, 1024), category: tryOnCategory });
    } else if (idea.item.image) {
      garments.push({ image: idea.item.image, category: tryOnCategory });
    }
  }
  if (!garments.length) return { file: null, error: 'no garment with a photo' };

  const { data, error } = await callFunctionDetailed<{ image: string }>('try-on', {
    model: await dataUri(bodyPhoto, 1536),
    garments,
  });
  if (!data?.image?.startsWith('https://')) return { file: null, error: error ?? 'no picture returned' };

  // The service keeps its pictures for a few days only: keep a copy on the phone.
  const name = `tryon-${Date.now().toString(36)}.jpg`;
  await File.downloadFileAsync(data.image, new File(Paths.document, name));
  return { file: name, error: null };
}
