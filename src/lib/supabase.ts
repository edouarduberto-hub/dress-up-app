// Calls to the Supabase functions. Without configuration, the app works without AI.
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const aiEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Like callFunction, but says why it failed: the server's message or a network error. */
export async function callFunctionDetailed<T>(name: string, body: unknown): Promise<{ data: T | null; error: string | null }> {
  if (!aiEnabled) return { data: null, error: 'AI not configured' };
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) return { data: null, error: `${res.status} ${text.slice(0, 200)}` };
    return { data: JSON.parse(text) as T, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function callFunction<T>(name: string, body: unknown): Promise<T | null> {
  if (!aiEnabled) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      // Publishable keys (sb_publishable_…) go in `apikey`; a legacy anon key (a JWT) also works there.
      headers: { apikey: SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
