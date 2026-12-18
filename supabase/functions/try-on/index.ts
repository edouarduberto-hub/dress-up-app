// Supabase function (Deno): virtual try-on with FASHN. Puts the pieces of a look, one after
// the other, on the person's photo, and returns the link of the final picture.
// The key stays on the server: `supabase secrets set FASHN_API_KEY=...`
const API = 'https://api.fashn.ai/v1';
const KEY = Deno.env.get('FASHN_API_KEY');
const CATEGORIES = ['tops', 'bottoms', 'one-pieces'];
const MAX_GARMENTS = 3;
const STEP_TIMEOUT_MS = 45_000;

type Garment = { image: string; category: string };

const isImage = (v: unknown): v is string =>
  typeof v === 'string' && (v.startsWith('https://') || v.startsWith('data:image/')) && v.length < 10_000_000;

async function fashn(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`FASHN ${res.status}`);
  return res.json();
}

/** Puts one piece on the person and returns the link of the result. */
async function putOn(model: string, garment: Garment): Promise<string> {
  const { id } = await fashn('/run', {
    method: 'POST',
    body: JSON.stringify({
      model_name: 'tryon-v1.6',
      inputs: { model_image: model, garment_image: garment.image, category: garment.category, mode: 'balanced', output_format: 'jpeg' },
    }),
  });
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2500));
    const status = await fashn(`/status/${id}`);
    if (status.status === 'completed' && Array.isArray(status.output) && status.output[0]) return status.output[0];
    if (['failed', 'canceled', 'time_out'].includes(status.status)) {
      throw new Error(`Try-on ${status.status}: ${status.error?.name ?? ''}`);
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
  const garments = (Array.isArray(body.garments) ? body.garments : [])
    .filter((g) => isImage(g?.image) && CATEGORIES.includes(g?.category))
    .slice(0, MAX_GARMENTS);
  if (!isImage(body.model) || garments.length === 0) return new Response('Missing images', { status: 400 });

  try {
    let current = body.model;
    for (const garment of garments) current = await putOn(current, garment);
    return new Response(JSON.stringify({ image: current }), { headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    console.error(error);
    return new Response('Try-on failed', { status: 502 });
  }
});
