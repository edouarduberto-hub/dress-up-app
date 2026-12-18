// Fonction Supabase (Deno) : reçoit la photo d'un vêtement et renvoie ses tags.
// La clé Anthropic reste côté serveur : `supabase secrets set ANTHROPIC_API_KEY=...`
import Anthropic from 'npm:@anthropic-ai/sdk';

const CATEGORIES = ['Hauts', 'Bas', 'Robes', 'Vestes', 'Chaussures', 'Accessoires'];
const COLORS = ['Noir', 'Blanc', 'Crème', 'Beige', 'Camel', 'Marron', 'Gris', 'Bleu', 'Marine', 'Vert', 'Rouge', 'Rose', 'Jaune', 'Imprimé'];
const SEASONS = ['Printemps', 'Été', 'Automne', 'Hiver'];
const OCCASIONS = ['Quotidien', 'Bureau', 'Soirée', 'Sport', 'Cérémonie', 'Week-end'];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'category', 'color', 'seasons', 'occasions'],
  properties: {
    name: { type: 'string', description: 'Nom court du vêtement en français, ex. « Chemise en soie »' },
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
  try {
    ({ image } = await req.json());
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  if (!image || image.length > 8_000_000) return new Response('Missing or too large image', { status: 400 });

  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system:
        "Tu es styliste. On te montre la photo d'un seul vêtement. Décris-le avec les tags autorisés. " +
        "Choisis les saisons et occasions où il se porte naturellement (une à trois de chaque).",
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: 'Classe ce vêtement.' },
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
