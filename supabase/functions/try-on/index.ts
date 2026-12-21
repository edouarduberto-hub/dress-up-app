// Supabase function (Deno): virtual try-on with FASHN. Puts the pieces of a look, one after
// the other, on the person's photo, and returns the link of the final picture.
// The key stays on the server: `supabase secrets set FASHN_API_KEY=...`
const API = 'https://api.fashn.ai/v1';
const KEY = Deno.env.get('FASHN_API_KEY');
const CATEGORIES = ['tops', 'bottoms', 'one-pieces'];
const MAX_GARMENTS = 3;
const STEP_TIMEOUT_MS = 60_000;

type Garment = { slot?: string; image?: string; url?: string; category: string };

const isImage = (v: unknown): v is string =>
  typeof v === 'string' && (v.startsWith('https://') || v.startsWith('data:image/')) && v.length < 10_000_000;

/** Photo of a product, read from its page (og:image), for pieces to buy that came without one. */
async function productPhoto(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const html = (await res.text()).slice(0, 800_000);
    const match =
      html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i) ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ??
      html.match(/"image"\s*:\s*\[?\s*"(https:[^"]+)"/);
    if (!match) return '';
    const image = new URL(match[1].replace(/&amp;/g, '&').replace(/\\\//g, '/'), res.url || url).toString();
    return image.startsWith('https://') ? image : '';
  } catch {
    return '';
  }
}

async function fashn(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`FASHN ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

/** Puts one piece on the person and returns the link of the result. */
async function putOn(model: string, garment: Garment & { image: string }): Promise<string> {
  const run = await fashn('/run', {
    method: 'POST',
    body: JSON.stringify({
      model_name: 'tryon-v1.6',
      inputs: { model_image: model, garment_image: garment.image, category: garment.category, mode: 'balanced', output_format: 'jpeg' },
    }),
  });
  if (!run?.id) throw new Error(`FASHN run refused: ${JSON.stringify(run?.error ?? run).slice(0, 200)}`);
  const id = run.id;
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2500));
    const status = await fashn(`/status/${id}`);
    if (status.status === 'completed' && Array.isArray(status.output) && status.output[0]) return status.output[0];
    if (['failed', 'canceled', 'time_out'].includes(status.status)) {
      throw new Error(`Try-on ${status.status}: ${status.error?.name ?? ''} ${status.error?.message ?? ''}`.trim());
    }
  }
  throw new Error('Try-on timed out');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!KEY) return new Response('Try-on not configured', { status: 503 });

  let body: { model?: unknown; garments?: Garment[] };
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const requested = (Array.isArray(body.garments) ? body.garments : [])
    .filter((g) => CATEGORIES.includes(g?.category))
    .slice(0, MAX_GARMENTS);
  // Pieces to buy may come with only their product page: read their photo from it.
  // A piece with no photo is left out: the look is still shown with the others.
  const skipped: string[] = [];
  const garments = (
    await Promise.all(
      requested.map(async (g) => {
        if (isImage(g.image)) return g;
        if (typeof g.url === 'string' && g.url.startsWith('https://')) {
          const image = await productPhoto(g.url);
          if (image) return { ...g, image };
        }
        if (typeof g.slot === 'string') skipped.push(g.slot);
        return null;
      }),
    )
  ).filter((g): g is Garment & { image: string } => g !== null);
  if (!isImage(body.model)) return new Response('Missing photo of the person', { status: 400 });
  if (garments.length === 0) return new Response('No photo found for these pieces', { status: 422 });

  // Each piece is put on in turn. If one fails, it is skipped and the others are still put on.
  let current = body.model;
  const errors: string[] = [];
  for (const garment of garments) {
    try {
      current = await putOn(current, garment);
    } catch (error) {
      console.error(error);
      errors.push(error instanceof Error ? error.message : String(error));
      if (typeof garment.slot === 'string') skipped.push(garment.slot);
    }
  }
  if (errors.length === garments.length) {
    // The message names the step that failed (no secret in it), so the app can show it.
    return new Response(`Try-on failed: ${errors.join(' | ')}`, { status: 502 });
  }
  return new Response(JSON.stringify({ image: current, skipped }), { headers: { 'Content-Type': 'application/json' } });
});
