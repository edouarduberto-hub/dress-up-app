// Analyse d'une photo de vêtement par l'IA, via la fonction Supabase « analyze-garment ».
// Sans configuration Supabase, l'app fonctionne quand même : on classe à la main.

export type GarmentSuggestion = {
  name: string;
  category: string;
  color: string;
  seasons: string[];
  occasions: string[];
};

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const aiEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export async function analyzeGarment(base64Jpeg: string): Promise<GarmentSuggestion | null> {
  if (!aiEnabled) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/analyze-garment`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ image: base64Jpeg }),
    });
    if (!res.ok) return null;
    return (await res.json()) as GarmentSuggestion;
  } catch {
    return null;
  }
}
