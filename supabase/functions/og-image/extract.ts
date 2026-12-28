// Pure HTML extraction of a product's title and price. No Deno APIs, so vitest can run it.

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (m, e: string) => {
    const l = e.toLowerCase();
    if (l[0] === '#') {
      const cp = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    const named: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
    return named[l] ?? m;
  });
}

export function attrs(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const k = m[1].toLowerCase();
    if (!out.has(k)) out.set(k, m[2] ?? m[3] ?? '');
  }
  return out;
}

/** <meta property|name=... content=...>, first occurrence per key wins. */
export function metaTags(html: string): Map<string, string> {
  const metas = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const a = attrs(tag);
    const content = a.get('content');
    if (!content) continue;
    for (const k of [a.get('property'), a.get('name')]) {
      const key = k?.trim().toLowerCase();
      if (key && !metas.has(key)) metas.set(key, content);
    }
  }
  return metas;
}

/** Parsed contents of every JSON-LD script; broken ones are skipped. */
export function jsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
  )) {
    try {
      out.push(JSON.parse(m[1]));
    } catch {
      continue;
    }
  }
  return out;
}

type Node = Record<string, unknown>;

function products(node: unknown, depth = 0, found: Node[] = []): Node[] {
  if (depth > 6 || node === null || typeof node !== 'object') return found;
  if (!Array.isArray(node)) {
    const type = (node as Node)['@type'];
    if ([type].flat().some((t) => t === 'Product' || t === 'ProductGroup')) found.push(node as Node);
  }
  for (const child of Object.values(node)) products(child, depth + 1, found);
  return found;
}

const clean = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const s = decodeEntities(v).replace(/\s+/g, ' ').trim().slice(0, 200);
  return s || null;
};

export function extractTitle(html: string): string | null {
  for (const p of products(jsonLd(html))) {
    const name = clean(p.name);
    if (name) return name;
  }
  const metas = metaTags(html);
  return clean(metas.get('og:title')) ?? clean(metas.get('twitter:title'));
}

/** "1 299,99", "1,299.99" or a number. Anything else, or not above zero, is null. */
export function parsePrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  // With both separators present, the last one is the decimal mark.
  const decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
  s = s.split(decimal === ',' ? '.' : ',').join('').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const isPln = (currency: unknown) => typeof currency !== 'string' || currency.trim().toUpperCase() === 'PLN';

function offerPrice(offer: unknown, depth = 0): number | null {
  if (depth > 3 || offer === null || typeof offer !== 'object') return null;
  if (Array.isArray(offer)) {
    for (const o of offer) {
      const price = offerPrice(o, depth + 1);
      if (price !== null) return price;
    }
    return null;
  }
  const o = offer as Node;
  if (!isPln(o.priceCurrency)) return null;
  return (
    parsePrice(o.price) ?? parsePrice(o.lowPrice) ??
    offerPrice(o.priceSpecification, depth + 1) ?? offerPrice(o.offers, depth + 1)
  );
}

export function extractPrice(html: string): number | null {
  for (const p of products(jsonLd(html))) {
    const price = offerPrice(p.offers);
    if (price !== null) return price;
  }
  const metas = metaTags(html);
  for (const prefix of ['product:price', 'og:price']) {
    if (!isPln(metas.get(`${prefix}:currency`))) continue;
    const price = parsePrice(metas.get(`${prefix}:amount`));
    if (price !== null) return price;
  }
  return null;
}
