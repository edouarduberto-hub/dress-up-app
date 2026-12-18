// Analyse d'une photo de vêtement par l'IA, via la fonction Supabase « analyze-garment ».
import { callFunction } from './supabase';

export { aiEnabled } from './supabase';

export type GarmentSuggestion = {
  name: string;
  category: string;
  color: string;
  seasons: string[];
  occasions: string[];
};

export function analyzeGarment(base64Jpeg: string) {
  return callFunction<GarmentSuggestion>('analyze-garment', { image: base64Jpeg });
}
