// Supabase function (Deno): receives the photo of one piece and returns its tags.
// The Anthropic key stays on the server: `supabase secrets set ANTHROPIC_API_KEY=...`
import Anthropic from 'npm:@anthropic-ai/sdk';

// Same keys as src/lib/tags.ts in the app.
const CATEGORIES = ['tops', 'bottoms', 'dresses', 'outerwear', 'shoes', 'accessories'];
const COLORS = ['black', 'white', 'cream', 'beige', 'camel', 'brown', 'grey', 'blue', 'navy', 'green', 'red', 'pink', 'yellow', 'print'];
const SEASONS = ['spring', 'summer', 'fall', 'winter'];
const OCCASIONS = ['everyday', 'work', 'evening', 'sport', 'ceremony', 'weekend'];
const LANGUAGE_NAMES: Record<string, string> = { en: 'English', fr: 'French' };

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'category', 'color', 'seasons', 'occasions'],
  properties: {
    name: { type: 'string', description: 'Short name of the piece, e.g. "Silk shirt"' },
    category: { type: 'string', enum: CATEGORIES },
    color: { type: 'string', enum: COLORS },
    seasons: { type: 'array', items: { type: 'string', enum: SEASONS } },
    occasions: { type: 'array', items: { type: 'string', enum: OCCASIONS } },
  },
};

const client = new Anthropic(); // lit ANTHROPIC_API_KEY

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let image: string | undefined;
  let language: string | undefined;
  try {
    ({ image, language } = await req.json());
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  if (!image || image.length > 8_000_000) return new Response('Missing or too large image', { status: 400 });

  const languageName = LANGUAGE_NAMES[language ?? 'en'] ?? 'English';

  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system:
        'You are a stylist. You are shown a photo of a single piece of clothing. Describe it with the allowed tags. ' +
        'Pick the seasons and occasions it is naturally worn in (one to three of each). ' +
        `Write the name in ${languageName}.`,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: 'Tag this piece.' },
          ],
        },
      ],
    });

    if (response.stop_reason === 'refusal') return new Response('Refused', { status: 422 });
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return new Response('No result', { status: 502 });

    return new Response(text.text, { headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return new Response('Rate limited', { status: 429 });
    if (error instanceof Anthropic.APIError) return new Response(`Upstream error ${error.status}`, { status: 502 });
    throw error;
  }
});
