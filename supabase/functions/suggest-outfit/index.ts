// Supabase function (Deno): completes a look. The person has placed some pieces on the
// mannequin; for every empty spot it returns up to three ideas from their wardrobe and/or
// up to three pieces to buy, with a direct link to each product, found in stores of their
// shopping city first (Manhattan by default), and always within the budget.
//
// To stay well under Supabase's 150-second limit, it works in two steps:
// 1. a quick plan (no web): title, explanation, wardrobe ideas, and for each spot to buy
//    a short brief with its share of the budget;
// 2. one product search per spot, all at the same time, each with its own deadline.
import Anthropic from 'npm:@anthropic-ai/sdk';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const MODEL = 'claude-opus-5-5';
const SLOTS = ['outerwear', 'top', 'bottom', 'shoes', 'accessory'];
const CATEGORIES = ['tops', 'bottoms', 'dresses', 'outerwear', 'shoes', 'accessories'];
const LANGUAGE_NAMES: Record<string, string> = { en: 'English', fr: 'French' };
const DEFAULT_CITY = 'Manhattan, New York';
/** Total time we allow ourselves, leaving room under the 150-second limit. */
const TOTAL_BUDGET_MS = 130_000;
const MAX_RESUMES = 3;

const PLAN_LOOK: Anthropic.Beta.BetaTool = {
  name: 'plan_look',
  description: 'Returns the plan for the look. Call it once.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'explanation', 'slots'],
    properties: {
      title: { type: 'string', description: 'Short, elegant title for the look' },
      explanation: { type: 'string', description: 'Two or three sentences: why this look works with the chosen pieces' },
      slots: {
        type: 'array',
        description: 'One entry per empty spot',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['slot', 'wardrobeIds', 'shoppingBrief', 'maxPrice'],
          properties: {
            slot: { type: 'string', enum: SLOTS },
            wardrobeIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 3 ids of wardrobe pieces that fit this spot, best first. Empty when the source is "shop".',
            },
            shoppingBrief: {
              type: 'string',
              description:
                'What to buy for this spot, precise enough to search stores (type, color, material, cut, gender). Empty when the source is "wardrobe".',
            },
            maxPrice: {
              type: 'number',
              description: 'Most this one piece may cost. The maxPrice of all spots added up never exceeds the budget. 0 when nothing to buy.',
            },
          },
        },
      },
    },
  },
};

const PROPOSE_PRODUCTS: Anthropic.Beta.BetaTool = {
  name: 'propose_products',
  description: 'Returns the products found. Call it once, when you have checked them.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['products'],
    properties: {
      products: {
        type: 'array',
        description: 'Up to 3 different products, closest to the maximum price first',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'category', 'store', 'address', 'price', 'url', 'why'],
          properties: {
            name: { type: 'string' },
            category: { type: 'string', enum: CATEGORIES },
            store: { type: 'string', description: 'Store or brand name' },
            address: { type: 'string', description: 'Street address of a store in the shopping city, or "" if online only' },
            price: { type: 'number', description: 'Price seen on the product page, in the requested currency' },
            url: {
              type: 'string',
              description:
                'Exact https link of the page of this one product (product detail page). Never a search, category or listing page.',
            },
            why: { type: 'string', description: 'One sentence: why this piece goes with the look' },
          },
        },
      },
    },
  },
};

const PLAN_SYSTEM = `You are the personal stylist of the Easy Dress app. The person builds a look on a mannequin:
they place the pieces they want to wear, and you plan what goes in the empty spots.
Spots: outerwear, top (a top or a dress), bottom, shoes, accessory. A dress in the top spot covers the bottom spot.
- Every idea must go with the pieces already placed, the occasion, the season, the body shape, sizes and style.
- Source "wardrobe": only wardrobe ideas. Source "shop": only pieces to buy. Source "mix": both.
- Split the budget between the spots to buy and use most of it: the maxPrice of all spots added up should be
  close to the whole budget (90 to 100%), never above it. A bigger budget means better quality pieces:
  with 350 dollars for a date, aim for a look around 300 to 350 dollars, not 90.
- Tags in the wardrobe and the event are keys in English (e.g. "outerwear", "evening").
- Call plan_look once.`;

const SHOP_SYSTEM = `You find clothes to buy for the Easy Dress app.
- Find up to 3 different products matching the brief. Each costs at most the given maximum price, and should be
  close to it (between 60% and 100% of it): the person wants to use their budget. Most expensive first.
- Favour stores that have a shop in the person's shopping city, and give that shop's street address;
  otherwise pick stores that deliver there.
- Every link must open the page of that exact product, where the person can pick a size and add it to the cart.
  Never give a search results page, a category, a collection or a list of products. When search only gives you
  a list, open it with web_fetch and take the link of one product from it. Open each product page with web_fetch
  to check its name, price and availability before giving it.
- When a store shows prices in another currency than the requested one, convert them (approximate rate) and keep
  the converted price under the maximum.
- Only give links and prices you saw; never invent them. Be quick: a few searches and fetches are enough.
- Call propose_products once.`;

type ShopIdea = {
  name: string;
  category: string;
  store: string;
  address: string;
  price: number;
  url: string;
  why: string;
  image?: string;
};
type PlannedSlot = { slot: string; wardrobeIds: string[]; shoppingBrief: string; maxPrice: number };
type Plan = { title: string; explanation: string; slots: PlannedSlot[] };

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
  // The stylist opened the page with web_fetch already: only clear listings are rejected here.
  // When the store blocks robots, a link that does not look like a search or listing is kept.
  const guess = !LISTING_PATH.test(pathOf(url)) || PRODUCT_PATH.test(pathOf(url));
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
    const product = productSignals ? !(listingPath && listingSignals) : !listingSignals && !listingPath;
    return { image, product };
  } catch {
    return { image: '', product: guess };
  }
}

/** Keeps only links to a single product, and adds each product's photo. Pages are read in parallel. */
async function checkLinks(products: ShopIdea[]): Promise<ShopIdea[]> {
  const infos = await Promise.all(products.map((p) => readProductPage(p.url)));
  return products.map((p, i) => ({ ...p, image: infos[i].image })).filter((_, i) => infos[i].product);
}

/** Runs a conversation until the model calls `toolName`; follows pause_turn. Returns the tool input. */
async function runUntilTool<T>(
  params: { system: string; tools: Anthropic.Beta.BetaToolUnion[]; content: string; effort: 'low' | 'medium' },
  toolName: string,
  deadline: number,
): Promise<T | null> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: params.content }];
  let containerId: string | undefined;
  for (let i = 0; i <= MAX_RESUMES; i++) {
    const remaining = deadline - Date.now();
    if (remaining < 5_000) return null;
    const response = await client.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: params.effort },
        system: params.system,
        tools: params.tools,
        messages,
        ...(containerId ? { container: containerId } : {}),
      },
      { timeout: remaining, maxRetries: 0 },
    );
    if (response.container?.id) containerId = response.container.id;
    const call = response.content.find((b) => b.type === 'tool_use' && b.name === toolName);
    if (call && call.type === 'tool_use') return call.input as T;
    if (response.stop_reason === 'refusal') return null;
    messages.push({ role: 'assistant', content: response.content });
    if (response.stop_reason !== 'pause_turn') {
      messages.push({ role: 'user', content: `Now call ${toolName}.` });
    }
  }
  return null;
}

type Body = {
  profile?: unknown;
  wardrobe?: unknown[];
  pinned?: Record<string, unknown>;
  emptySlots?: string[];
  request?: { budget?: number; source?: string; pieceNote?: string };
  language?: string;
  city?: string;
  currency?: string;
  /** Where the phone is (city level), when the person allows it. */
  location?: { city?: string; region?: string; country?: string; timezone?: string };
};

/** Search location for the web search tool: the phone's city when known, Manhattan by default. */
function searchLocation(body: Body, city: string) {
  const loc = body.location;
  const country = typeof loc?.country === 'string' && /^[A-Z]{2}$/.test(loc.country) ? loc.country : '';
  if (loc?.city && country) {
    const timezone = typeof loc.timezone === 'string' && /^[A-Za-z_]+\/[A-Za-z_\/-]+$/.test(loc.timezone) ? loc.timezone : undefined;
    return {
      type: 'approximate' as const,
      city: String(loc.city).slice(0, 80),
      ...(loc.region ? { region: String(loc.region).slice(0, 80) } : {}),
      country,
      ...(timezone ? { timezone } : {}),
    };
  }
  if (city === DEFAULT_CITY) {
    return { type: 'approximate' as const, city: 'New York', region: 'New York', country: 'US', timezone: 'America/New_York' };
  }
  return undefined;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const deadline = Date.now() + TOTAL_BUDGET_MS;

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
  const source = ['wardrobe', 'shop', 'mix'].includes(body.request.source ?? '') ? body.request.source! : 'mix';
  const budget = Math.max(0, Number(body.request.budget) || 0);

  try {
    // Step 1: the plan.
    const plan = await runUntilTool<Plan>(
      {
        system: PLAN_SYSTEM,
        tools: [PLAN_LOOK],
        effort: 'low',
        content: [
          `Source: ${source}. Budget for everything I buy: ${budget} ${currency}.`,
          `Where I am now: ${city}. Adapt the look to this place and its weather this time of year.`,
          `My profile: ${JSON.stringify(body.profile ?? {})}`,
          `Pieces already on the mannequin: ${JSON.stringify(body.pinned ?? {})}`,
          `Empty spots to complete: ${emptySlots.join(', ')}`,
          `My wardrobe: ${JSON.stringify(body.wardrobe)}`,
          `My request: ${JSON.stringify(body.request)}`,
          ...(body.request.pieceNote
            ? [`For the piece to find, I want: ${String(body.request.pieceNote).slice(0, 300)}. Follow this closely.`]
            : []),
          `Plan my look. Write the title and the explanation in ${languageName}.`,
        ].join('\n\n'),
      },
      'plan_look',
      deadline - 60_000,
    );
    if (!plan) return new Response('No plan', { status: 502 });

    // Every empty spot gets an entry, even if the plan forgot one.
    const planned: PlannedSlot[] = emptySlots.map(
      (slot) => plan.slots.find((p) => p.slot === slot) ?? { slot, wardrobeIds: [], shoppingBrief: '', maxPrice: 0 },
    );
    for (const p of planned) {
      if (!p.shoppingBrief.trim()) p.shoppingBrief = `${p.slot} that goes with the look "${plan.title}"`;
    }

    // Share of the budget for each spot to buy. The plan's split is kept when it uses 85 to 100% of the
    // budget; otherwise it is scaled up (or replaced by a usual split), so the budget is really used.
    const WEIGHTS: Record<string, number> = { outerwear: 0.35, top: 0.25, bottom: 0.25, shoes: 0.3, accessory: 0.12 };
    const planSum = planned.reduce((sum, p) => sum + Math.max(0, p.maxPrice || 0), 0);
    const allPriced = planned.every((p) => p.maxPrice > 0);
    const maxPrices = new Map<string, number>();
    if (allPriced && planSum >= budget * 0.85 && planSum <= budget) {
      planned.forEach((p) => maxPrices.set(p.slot, p.maxPrice));
    } else if (allPriced && planSum > 0) {
      planned.forEach((p) => maxPrices.set(p.slot, Math.floor((p.maxPrice / planSum) * budget)));
    } else {
      const weightSum = planned.reduce((sum, p) => sum + (WEIGHTS[p.slot] ?? 0.2), 0);
      planned.forEach((p) => maxPrices.set(p.slot, Math.floor(((WEIGHTS[p.slot] ?? 0.2) / weightSum) * budget)));
    }

    // Step 2: one product search per spot to buy, at the same time.
    const searchTools: Anthropic.Beta.BetaToolUnion[] = [
      {
        type: 'web_search_20260318',
        name: 'web_search',
        max_uses: 5,
        ...(searchLocation(body, city) ? { user_location: searchLocation(body, city) } : {}),
      },
      { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 6 },
      PROPOSE_PRODUCTS,
    ];
    const shopBySlot = new Map<string, ShopIdea[]>();
    const debug: Record<string, unknown> = { budget, maxPrices: Object.fromEntries(maxPrices) };

    const search = async (s: PlannedSlot, maxPrice: number, retry: boolean) => {
      const found = await runUntilTool<{ products: ShopIdea[] }>(
        {
          system: SHOP_SYSTEM,
          tools: searchTools,
          effort: 'low',
          content: [
            `Brief: ${s.shoppingBrief}`,
            `Spot on the look: ${s.slot}. Maximum price: ${maxPrice} ${currency}. ` +
              `Aim for about ${Math.round(maxPrice * 0.8)} ${currency}, never below ${Math.round(maxPrice * 0.5)}.`,
            `Where I am now (look for stores around here first): ${city}. My profile (gender, sizes, style): ${JSON.stringify(body.profile ?? {})}`,
            `Look: ${plan.title}. Pieces already chosen: ${JSON.stringify(body.pinned ?? {})}`,
            ...(retry
              ? ['A first search found nothing usable. Widen it: other stores, other close styles. Return at least one product.']
              : []),
            `Write the names and every "why" in ${languageName}.`,
          ].join('\n\n'),
        },
        'propose_products',
        deadline - 8_000,
      ).catch((error) => {
        console.error(`search ${s.slot}`, error);
        return null;
      });
      const affordable = (found?.products ?? []).filter((p) => p.price > 0 && p.price <= maxPrice);
      // Prefer pieces that use the budget: drop the cheap ones when better-priced ones exist.
      const wellPriced = affordable.filter((p) => p.price >= maxPrice * 0.5);
      const chosen = (wellPriced.length ? wellPriced : affordable).sort((a, b) => b.price - a.price);
      const checked = await checkLinks(chosen);
      debug[`${s.slot}${retry ? ' (retry)' : ''}`] = { found: found?.products?.length ?? 'none', affordable: affordable.length, kept: checked.length };
      return checked;
    };

    if (source !== 'wardrobe' && budget > 0) {
      await Promise.all(
        planned.map(async (s) => {
          const maxPrice = maxPrices.get(s.slot) ?? 0;
          if (maxPrice <= 0) return;
          let products = await search(s, maxPrice, false);
          // One more try for an empty spot, if there is time left.
          if (!products.length && deadline - Date.now() > 40_000) products = await search(s, maxPrice, true);
          shopBySlot.set(s.slot, products);
        }),
      );
    }

    const answer = {
      title: plan.title,
      explanation: plan.explanation,
      slots: planned.map((s) => ({
        slot: s.slot,
        wardrobeIds: source === 'shop' ? [] : s.wardrobeIds,
        shop: shopBySlot.get(s.slot) ?? [],
      })),
      debug,
    };
    return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return new Response('Rate limited', { status: 429 });
    if (error instanceof Anthropic.APIError) return new Response(`Upstream error ${error.status}`, { status: 502 });
    throw error;
  }
});
