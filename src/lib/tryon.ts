// Virtual try-on: dresses the person's photo in the look, through the Supabase function "try-on".
import { File, Paths } from 'expo-file-system';
import { callFunction } from './supabase';
import type { Idea, Slot } from './outfits';
import type { Garment } from './wardrobe';

type TryOnGarment = { image: string; category: 'tops' | 'bottoms' | 'one-pieces' };

/** Order in which pieces are put on: bottom first, then top or dress, then the jacket over them. */
const ORDER: Slot[] = ['bottom', 'top', 'outerwear'];

async function dataUri(fileName: string) {
  return `data:image/jpeg;base64,${await new File(Paths.document, fileName).base64()}`;
}

/**
 * Returns the file name of the picture of the person wearing the look, or null if it failed.
 * Shoes and accessories are not supported by the try-on service yet.
 */
export async function tryOn(
  bodyPhoto: string,
  picks: Partial<Record<Slot, Idea>>,
  byId: Map<string, Garment>,
): Promise<string | null> {
  const garments: TryOnGarment[] = [];
  for (const slot of ORDER) {
    const idea = picks[slot];
    if (!idea) continue;
    const category = ideaCategoryFor(idea, byId);
    const tryOnCategory = category === 'dresses' ? 'one-pieces' : slot === 'bottom' ? 'bottoms' : 'tops';
    if (idea.kind === 'wardrobe') {
      const g = byId.get(idea.garmentId);
      if (g) garments.push({ image: await dataUri(g.photo), category: tryOnCategory });
    } else if (idea.item.image) {
      garments.push({ image: idea.item.image, category: tryOnCategory });
    }
  }
  if (!garments.length) return null;

  const answer = await callFunction<{ image: string }>('try-on', { model: await dataUri(bodyPhoto), garments });
  if (!answer?.image?.startsWith('https://')) return null;

  // The service keeps its pictures for a few days only: keep a copy on the phone.
  const name = `tryon-${Date.now().toString(36)}.jpg`;
  const destination = new File(Paths.document, name);
  await File.downloadFileAsync(answer.image, destination);
  return name;
}

function ideaCategoryFor(idea: Idea, byId: Map<string, Garment>) {
  return idea.kind === 'shop' ? idea.item.category : byId.get(idea.garmentId)?.category;
}
