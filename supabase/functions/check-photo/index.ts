// Supabase function (Deno): checks that the person's photo works for the virtual try-on
// (whole body in frame, facing the camera, alone, well lit) and explains what to fix.
import Anthropic from 'npm:@anthropic-ai/sdk';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const LANGUAGE_NAMES: Record<string, string> = { en: 'English', fr: 'French' };

const CHECKS = {
  onePerson: 'Exactly one person is in the photo.',
  fullBody: 'The whole body is in the frame, from the top of the head to the feet, nothing cut off.',
  facingCamera: 'The person stands facing the camera (front view, not from the side or the back).',
  bodyVisible: 'The torso, waist and legs are clearly visible: arms along the body, not crossed or hiding the clothes, nothing in front of the body (bag, furniture, other object).',
  lighting: 'The photo is sharp and well lit, the body is not in shadow or backlit.',
  fittedClothes: 'The clothes worn are fairly close to the body (no big coat, wide dress or loose layers hiding the shape).',
  plainBackground: 'The background is simple and uncluttered.',
};
/** Checks the try-on cannot work without; the others only give advice. */
const REQUIRED = ['onePerson', 'fullBody', 'facingCamera', 'bodyVisible', 'lighting'];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [...Object.keys(CHECKS), 'tips'],
  properties: {
    ...Object.fromEntries(Object.entries(CHECKS).map(([k, d]) => [k, { type: 'boolean', description: d }])),
    tips: {
      type: 'array',
      items: { type: 'string' },
      description: 'One short, friendly instruction per failed check, saying how to retake the photo',
    },
  },
};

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
        'You check photos for a virtual try-on app: clothes will be drawn onto the person in the photo. ' +
        'Answer each check strictly from what you see; when in doubt, answer false. ' +
        `Write the tips in ${languageName}, addressing the person directly.`,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: 'Check this photo.' },
          ],
        },
      ],
    });

    if (response.stop_reason === 'refusal') return new Response('Refused', { status: 422 });
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return new Response('No result', { status: 502 });

    const result = JSON.parse(text.text) as Record<string, unknown>;
    const ok = REQUIRED.every((k) => result[k] === true);
    return new Response(JSON.stringify({ ...result, ok }), { headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return new Response('Rate limited', { status: 429 });
    if (error instanceof Anthropic.APIError) return new Response(`Upstream error ${error.status}`, { status: 502 });
    throw error;
  }
});
