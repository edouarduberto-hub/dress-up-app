// Appel des fonctions Supabase. Sans configuration, l'app marche hors IA.
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const aiEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export async function callFunction<T>(name: string, body: unknown): Promise<T | null> {
  if (!aiEnabled) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
