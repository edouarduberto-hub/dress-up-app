// Fonction Supabase (Deno) : compose une tenue à partir du profil, de la penderie,
// de l'événement et du budget. Cherche sur le web les pièces à acheter, avec leurs liens.
import Anthropic from 'npm:@anthropic-ai/sdk';

const client = new Anthropic(); // lit ANTHROPIC_API_KEY
const MAX_RESUMES = 4;

const PROPOSE_OUTFIT: Anthropic.Beta.BetaTool = {
  name: 'propose_outfit',
  description: 'Rend la tenue finale. À appeler une seule fois, quand la tenue est complète.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'garmentIds', 'purchases', 'explanation'],
    properties: {
      title: { type: 'string', description: 'Titre court et élégant de la tenue' },
      garmentIds: {
        type: 'array',
        items: { type: 'string' },
        description: 'Identifiants des pièces de la penderie retenues',
      },
      purchases: {
        type: 'array',
        description: 'Pièces à acheter pour compléter la tenue, trouvées via la recherche web',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'category', 'store', 'price', 'url', 'why'],
          properties: {
            name: { type: 'string' },
            category: { type: 'string' },
            store: { type: 'string', description: 'Enseigne, et adresse du magasin si pertinent' },
            price: { type: 'number', description: 'Prix en euros (ou devise locale) vu sur la page' },
            url: { type: 'string', description: 'Lien https exact de la page produit trouvée' },
            why: { type: 'string', description: 'Une phrase : pourquoi cette pièce' },
          },
        },
      },
      explanation: { type: 'string', description: 'Deux ou trois phrases : pourquoi cette tenue convient' },
    },
  },
};

const SYSTEM = `Tu es le styliste personnel de l'app Easy Dress. Tu composes une tenue complète et cohérente.

Règles :
- Pars d'abord de la penderie de la personne : réutilise ses pièces quand elles conviennent.
- Ne propose un achat que pour combler un vrai manque. Le total des achats ne dépasse jamais le budget.
- Pour chaque achat, utilise la recherche web pour trouver une vraie page produit disponible, dans la taille de la personne si possible, chez une enseigne qui livre dans sa ville ou y a un magasin. Ne donne que des liens que tu as vus dans les résultats de recherche ; n'invente jamais une URL ni un prix.
- Tiens compte de la morphologie, des tailles, du style et de l'occasion.
- Quand tu as fini, appelle l'outil propose_outfit. Écris en français.`;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let body: { profile?: unknown; wardrobe?: unknown[]; request?: { budget?: number } };
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  if (!body.request || !Array.isArray(body.wardrobe)) return new Response('Missing fields', { status: 400 });

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: [
        `Mon profil : ${JSON.stringify(body.profile ?? {})}`,
        `Ma penderie : ${JSON.stringify(body.wardrobe)}`,
        `Ma demande : ${JSON.stringify(body.request)}`,
        'Compose ma tenue.',
      ].join('\n\n'),
    },
  ];

  try {
    let containerId: string | undefined;
    for (let i = 0; i <= MAX_RESUMES; i++) {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: SYSTEM,
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6 }, PROPOSE_OUTFIT],
        messages,
        ...(containerId ? { container: containerId } : {}),
      });
      if (response.container?.id) containerId = response.container.id;

      const call = response.content.find((b) => b.type === 'tool_use' && b.name === 'propose_outfit');
      if (call && call.type === 'tool_use') {
        return new Response(JSON.stringify(call.input), { headers: { 'Content-Type': 'application/json' } });
      }
      if (response.stop_reason === 'refusal') return new Response('Refused', { status: 422 });
      if (response.stop_reason !== 'pause_turn') {
        // Le modèle a répondu sans appeler l'outil : on le lui rappelle une fois.
        messages.push({ role: 'assistant', content: response.content });
        messages.push({ role: 'user', content: 'Appelle maintenant propose_outfit avec la tenue.' });
        continue;
      }
      messages.push({ role: 'assistant', content: response.content });
    }
    return new Response('No outfit', { status: 502 });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return new Response('Rate limited', { status: 429 });
    if (error instanceof Anthropic.APIError) return new Response(`Upstream error ${error.status}`, { status: 502 });
    throw error;
  }
});
