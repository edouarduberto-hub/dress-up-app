// Supabase function (Deno): makes a full-length photo of the person from a photo of their face
// and their measurements, with FASHN "face to model". The app then uses it for the try-on, so
// people don't have to take a full-length photo at the right distance.
// The key stays on the server: `supabase secrets set FASHN_API_KEY=...`
const API = 'https://api.fashn.ai/v1';
const KEY = Deno.env.get('FASHN_API_KEY');
const TIMEOUT_MS = 100_000;

const SHAPES: Record<string, string> = {
  pear: 'pear-shaped (hips wider than shoulders)',
  invertedTriangle: 'inverted triangle (shoulders wider than hips)',
  rectangle: 'rectangle (shoulders, waist and hips about the same width)',
  hourglass: 'hourglass (defined waist, balanced shoulders and hips)',
  oval: 'round (fuller midsection)',
};

type Body = {
  face?: unknown;
  gender?: unknown;
  height?: unknown;
  weight?: unknown;
  chest?: unknown;
  bra?: unknown;
  waist?: unknown;
  hips?: unknown;
  shape?: unknown;
};

/** A measurement as typed by the person (e.g. 5′10″, 178 cm, 32 in), kept short and plain. */
function measure(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[^0-9a-zA-Z .,'′″"/-]/g, '').trim().slice(0, 20);
}

function prompt(b: Body): string {
  const person = b.gender === 'man' ? 'man' : 'woman';
  const details = [
    ['height', measure(b.height)],
    ['weight', measure(b.weight)],
    [person === 'man' ? 'chest' : 'bust', measure(b.chest)],
    ['bra size (band and cup)', person === 'woman' ? measure(b.bra) : ''],
    ['waist', measure(b.waist)],
    ['hips', measure(b.hips)],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  const shape = typeof b.shape === 'string' ? SHAPES[b.shape] : undefined;
  return [
    `Full-length photo of this adult ${person}, standing straight and facing the camera, the whole body visible from the top of the head to the feet.`,
    'Realistic adult proportions: the head is about one eighth of the total height, long legs (the legs make up about half of the height), natural neck and torso length. Not short, not stocky, not childlike.',
    details && `Body matching these measurements: ${details}.`,
    shape && `Body shape: ${shape}.`,
    'Arms relaxed along the body, slightly away from the torso.',
    'Wearing a plain fitted white t-shirt, fitted dark trousers and plain white sneakers.',
    'Plain light grey studio background, soft even lighting, sharp photo.',
  ]
    .filter(Boolean)
    .join(' ');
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

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!KEY) return new Response('Body generation not configured', { status: 503 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const face = body.face;
  if (typeof face !== 'string' || !face.startsWith('data:image/') || face.length > 10_000_000) {
    return new Response('Missing photo of the face', { status: 400 });
  }
  if (body.gender !== 'man' && body.gender !== 'woman') return new Response('Missing gender', { status: 400 });

  try {
    const run = await fashn('/run', {
      method: 'POST',
      body: JSON.stringify({
        model_name: 'face-to-model',
        inputs: {
          face_image: face,
          prompt: prompt(body),
          // A tall frame leaves room for the whole body with its real proportions.
          aspect_ratio: '9:16',
          resolution: '1k',
          generation_mode: 'balanced',
          output_format: 'jpeg',
        },
      }),
    });
    if (!run?.id) throw new Error(`FASHN run refused: ${JSON.stringify(run?.error ?? run).slice(0, 200)}`);
    const deadline = Date.now() + TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2500));
      const status = await fashn(`/status/${run.id}`);
      if (status.status === 'completed' && Array.isArray(status.output) && status.output[0]) {
        return new Response(JSON.stringify({ image: status.output[0] }), { headers: { 'Content-Type': 'application/json' } });
      }
      if (['failed', 'canceled', 'time_out'].includes(status.status)) {
        throw new Error(`Generation ${status.status}: ${status.error?.name ?? ''} ${status.error?.message ?? ''}`.trim());
      }
    }
    throw new Error('Generation timed out');
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : String(error);
    return new Response(`Body generation failed: ${message}`, { status: 502 });
  }
});
