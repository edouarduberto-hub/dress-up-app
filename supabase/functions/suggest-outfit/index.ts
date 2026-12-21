// Supabase function (Deno): completes a look. The person has placed some pieces on the
// mannequin; for every empty spot it returns up to three ideas from their wardrobe and/or
// up to three pieces to buy, found with web search in stores of their shopping city first
// (Manhattan by default), with links, and always within the budget.
import Anthropic from 'npm:@anthropic-ai/sdk';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const MAX_RESUMES = 4;
const SLOTS = ['outerwear', 'top', 'bottom', 'shoes', 'accessory'];
const CATEGORIES = ['tops', 'bottoms', 'dresses', 'outerwear', 'shoes', 'accessories'];
const LANGUAGE_NAMES: Record<string, string> = { en: 'English', fr: 'French' };
const DEFAULT_CITY = 'Manhattan, New York';

const PROPOSE_LOOK: Anthropic.Beta.BetaTool = {
  name: 'propose_look',
  description: 'Returns the ideas for the look. Call it once, when every empty spot has its ideas.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'explanation', 'slots'],
    properties: {
      title: { type: 'string', description: 'Short, elegant title for the look' },
      explanation: { type: 'string', description: 'Two or three sentences: why these ideas work with the chosen pieces' },
      slots: {
        type: 'array',
        description: 'One entry per empty spot',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['slot', 'wardrobeIds', 'shop'],
          properties: {
            slot: { type: 'string', enum: SLOTS },
            wardrobeIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 3 ids of wardrobe pieces that fit this spot, best first. Empty when the source is "shop".',
            },
            shop: {
              type: 'array',
              description: 'Up to 3 different pieces to buy for this spot, cheapest first. Empty when the source is "wardrobe".',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['name', 'category', 'store', 'address', 'price', 'url', 'why'],
                properties: {
                  name: { type: 'string' },
                  category: { type: 'string', enum: CATEGORIES },
                  store: { type: 'string', description: 'Store or brand name' },
                  address: { type: 'string', description: 'Street address of a store in the shopping city, or "" if online only' },
                  price: { type: 'number', description: 'Price seen on the page, in the requested currency' },
                  url: {
                    type: 'string',
                    description:
                      'Exact https link of the page of this one product (product detail page), as seen in search or fetch results. Never a search, category or listing page.',
                  },
                  why: { type: 'string', description: 'One sentence: why this piece goes with the look' },
                },
              },
            },
          },
        },
      },
    },
  },
};

const SYSTEM = `You are the personal stylist of the Easy Dress app. The person builds a look on a mannequin:
they place the pieces they want to wear, and you suggest what goes in the empty spots.

Spots: outerwear, top (a top or a dress), bottom, shoes, accessory. A dress in the top spot covers the bottom spot.

Rules:
- Every idea must go with the pieces already placed, the occasion, the season, the body shape, sizes and style.
- Source "wardrobe": only ideas from the person's wardrobe (wardrobeIds), no shopping.
  Source "shop": only pieces to buy. Source "mix": both, wardrobe ideas when they fit, and pieces to buy.
- Give several real options per empty spot (up to 3 of each kind), different from each other.
- Budget: the person will pick one idea per spot. Even if they pick the most expensive idea of every spot,
  the total must stay within the budget. Split the budget between the spots accordingly.
- For each piece to buy, use web search to find a real product page that is available, in the person's size if possible.
  Favour stores that have a shop in the person's shopping city, and give that shop's street address; otherwise pick
  stores that deliver there. Only give links you saw in the search or fetch results; never invent a URL or a price.
- Every link must open the page of that exact product, where the person can pick a size and add it to the cart.
  Never give a search results page, a category, a collection or a list of products. When search only gives you
  a list, open it with web_fetch and take the link of the chosen product from it; open the product page with
  web_fetch to check its name, price and availability before giving it.
- Tags in the wardrobe and the event are keys in English (e.g. "outerwear", "evening"); the person may use another language.
- When you are done, call the propose_look tool.`;

type ShopIdea = { url: string; image?: string };
type LookAnswer = { slots?: { shop?: ShopIdea[] }[] };

/** Path shapes retailers use for a single product page (product ids, /dp/, /products/…). */
const PRODUCT_PATH = /\/(p|dp|pd|prd|product|products|item|items|sku)\/|[-_/]p?\d{5,}|\/buy\//i;
/** Search pages and listings, which must never be given as a product link. */
const LISTING_PATH = /\/(search|browse)(\/|$)|[?&](q|query|search|keyword|searchTerm)=/i;

type PageInfo = { image: string; product: boolean };

function pathOf(url: string) {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return '';
  }
}

/**
 * Reads the product page: its photo (og:image) and whether it is the page of one product
 * (schema.org Product, og:type product, a product price) rather than a list of products.
 * When the store blocks robots, the shape of the link decides.
 */
async function readProductPage(url: string): Promise<PageInfo> {
  const guess = PRODUCT_PATH.test(pathOf(url)) && !LISTING_PATH.test(pathOf(url));
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EasyDressBot/1.0)', Accept: 'text/html' },
      signal: AbortSignal.timeout(6000),
      redirect: 'follow',
    });
    if (!res.ok) return { image: '', product: guess };
    const html = (await res.text()).slice(0, 600_000);
    const match =
      html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i) ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    let image = '';
    if (match) {
      const abs = new URL(match[1].replace(/&amp;/g, '&'), res.url || url).toString();
      if (abs.startsWith('https://')) image = abs;
    }
    const productSignals =
      /"@type"\s*:\s*(\[[^\]]*)?"Product"/.test(html) ||
      /property=["']og:type["'][^>]+content=["'](og:)?product/i.test(html) ||
      /(product|og):price:amount/i.test(html) ||
      /itemtype=["']https?:\/\/schema\.org\/Product["']/i.test(html);
    const listingSignals = /"@type"\s*:\s*"(ItemList|CollectionPage|SearchResultsPage)"/.test(html);
    const listingPath = LISTING_PATH.test(pathOf(res.url || url));
    const product = productSignals ? !(listingPath && listingSignals) : guess && !listingSignals;
    return { image, product };
  } catch {
    return { image: '', product: guess };
  }
}

/** Keeps only links to a single product, and adds each product's photo. Pages are read in parallel. */
async function checkLinks(answer: LookAnswer) {
  await Promise.all(
    (answer.slots ?? []).map(async (slot) => {
      const shop = slot.shop ?? [];
      const infos = await Promise.all(shop.map((idea) => readProductPage(idea.url)));
      slot.shop = shop.map((idea, i) => ({ ...idea, image: infos[i].image })).filter((_, i) => infos[i].product);
    }),
  );
  return answer;
}

type Body = {
  profile?: unknown;
  wardrobe?: unknown[];
  pinned?: Record<string, unknown>;
  emptySlots?: string[];
  request?: { budget?: number; source?: string };
  language?: string;
  city?: string;
  currency?: string;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const emptySlots = (body.emptySlots ?? []).filter((s) => SLOTS.includes(s));
  if (!body.request || !Array.isArray(body.wardrobe) || emptySlots.length === 0) {
    return new Response('Missing fields', { status: 400 });
  }

  const languageName = LANGUAGE_NAMES[body.language ?? 'en'] ?? 'English';
  const city = (body.city ?? '').trim().slice(0, 120) || DEFAULT_CITY;
  const currency = body.currency === 'EUR' ? 'EUR' : 'USD';
  const source = ['wardrobe', 'shop', 'mix'].includes(body.request.source ?? '') ? body.request.source : 'mix';

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: [
        `Source: ${source}. Budget for everything I buy: ${body.request.budget ?? 0} ${currency}.`,
        `My shopping city: ${city}. Look for stores there first.`,
        `My profile: ${JSON.stringify(body.profile ?? {})}`,
        `Pieces already on the mannequin: ${JSON.stringify(body.pinned ?? {})}`,
        `Empty spots to complete: ${emptySlots.join(', ')}`,
        `My wardrobe: ${JSON.stringify(body.wardrobe)}`,
        `My request: ${JSON.stringify(body.request)}`,
        `Complete my look. Write the title, the explanation, the names and every "why" in ${languageName}.`,
      ].join('\n\n'),
    },
  ];

  const tools: Anthropic.Beta.BetaToolUnion[] = [PROPOSE_LOOK];
  if (source !== 'wardrobe') {
    tools.unshift({ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 12 });
    tools.unshift({
      type: 'web_search_20260318',
      name: 'web_search',
      max_uses: 10,
      ...(city === DEFAULT_CITY
        ? { user_location: { type: 'approximate' as const, city: 'New York', region: 'New York', country: 'US', timezone: 'America/New_York' } }
        : {}),
    });
  }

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
        tools,
        messages,
        ...(containerId ? { container: containerId } : {}),
      });
      if (response.container?.id) containerId = response.container.id;

      const call = response.content.find((b) => b.type === 'tool_use' && b.name === 'propose_look');
      if (call && call.type === 'tool_use') {
        const answer = await checkLinks(call.input as LookAnswer);
        return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
      }
      if (response.stop_reason === 'refusal') return new Response('Refused', { status: 422 });
      messages.push({ role: 'assistant', content: response.content });
      if (response.stop_reason !== 'pause_turn') {
        // The model answered without calling the tool: remind it.
        messages.push({ role: 'user', content: 'Now call propose_look with the ideas.' });
      }
    }
    return new Response('No look', { status: 502 });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return new Response('Rate limited', { status: 429 });
    if (error instanceof Anthropic.APIError) return new Response(`Upstream error ${error.status}`, { status: 502 });
    throw error;
  }
});
