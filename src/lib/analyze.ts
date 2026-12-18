// Photo of a piece tagged by the AI, through the Supabase function "analyze-garment".
import { callFunction } from './supabase';

export { aiEnabled } from './supabase';

export type GarmentSuggestion = {
  name: string;
  category: string;
  color: string;
  seasons: string[];
  occasions: string[];
};

export function analyzeGarment(base64Jpeg: string, language: string) {
  return callFunction<GarmentSuggestion>('analyze-garment', { image: base64Jpeg, language });
}
