// Supabase Edge Function: POST { url } -> 200 { image: string | null }
// Fetches a public page and returns its og:image-like URL. Guarded by x-app-key and SSRF checks.

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    if (!(await authorized(req.headers.get('x-app-key') ?? ''))) {
      return json({ error: 'unauthorized' }, 401);
    }
    const body = await req.json().catch(() => null);
    const raw = typeof body?.url === 'string' ? body.url : '';
    return json({ image: await findOgImage(raw) });
  } catch {
    return json({ image: null });
  }
});

async function authorized(key: string): Promise<boolean> {
  if (!key) return false;
  try {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/check_key`, {
      method: 'POST',
      headers: {
        apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        'x-app-key': key,
        'content-type': 'application/json',
      },
      body: '{}',
    });
    if (!r.ok) return false;
    return (await r.json()) === true;
  } catch {
    return false;
  }
}

// ---------- SSRF protection ----------

async function allowedTarget(u: URL): Promise<boolean> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== '80' && u.port !== '443') return false;
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' || host.endsWith('.localhost') ||
    host.endsWith('.local') || host.endsWith('.internal')
  ) return false;
  // IP literal (URL parser has already canonicalised IPv4 forms)
  if (host.includes(':') || v4Octets(host)) return !blockedIp(host);
  const results = await Promise.allSettled([
    Deno.resolveDns(host, 'A'),
    Deno.resolveDns(host, 'AAAA'),
  ]);
  const ips = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  return ips.length > 0 && !ips.some(blockedIp);
}

function v4Octets(s: string): number[] | null {
  const parts = s.split('.');
  if (parts.length !== 4) return null;
  const o: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    o.push(n);
  }
  return o;
}

function blockedV4(o: number[]): boolean {
  const [a, b, c] = o;
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 || // this-net, private, loopback, multicast, reserved
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) // benchmarking
  );
}

// Parses an IPv6 literal (optionally with zone id or dotted IPv4 tail) into 8 hextets.
function v6Words(ip: string): number[] | null {
  let s = ip.toLowerCase().split('%')[0];
  if (s.includes('.')) {
    const i = s.lastIndexOf(':');
    const v4 = v4Octets(s.slice(i + 1));
    if (!v4) return null;
    s = `${s.slice(0, i + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  let words: string[];
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    words = [...head, ...(Array(fill).fill('0') as string[]), ...tail];
  } else {
    words = head;
  }
  if (words.length !== 8) return null;
  const nums = words.map((w) => parseInt(w, 16));
  return nums.some((n) => Number.isNaN(n) || n < 0 || n > 0xffff) ? null : nums;
}

function blockedV6(w: number[]): boolean {
  const zeroHead = w.slice(0, 5).every((x) => x === 0);
  return (
    (zeroHead && (w[5] === 0 || w[5] === 0xffff)) || // :: and ::1, IPv4-compatible, IPv4-mapped
    (w[0] === 0x64 && w[1] === 0xff9b) || // NAT64 64:ff9b::/96
    (w[0] & 0xfe00) === 0xfc00 || // fc00::/7 unique local
    (w[0] & 0xffc0) === 0xfe80 || // fe80::/10 link-local
    (w[0] & 0xff00) === 0xff00 // ff00::/8 multicast
  );
}

// Unparsable input counts as blocked.
function blockedIp(ip: string): boolean {
  if (ip.includes(':')) {
    const w = v6Words(ip);
    return !w || blockedV6(w);
  }
  const o = v4Octets(ip);
  return !o || blockedV4(o);
}

async function fetchPage(start: URL): Promise<{ html: string; url: URL } | null> {
  let current = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await allowedTarget(current))) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!loc) return null;
        current = new URL(loc, current);
        continue;
      }
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !/text\/html|application\/xhtml\+xml/i.test(type)) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      return { html: await readCapped(res), url: current };
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const out = new Uint8Array(MAX_BYTES);
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const take = Math.min(value.byteLength, MAX_BYTES - total);
    out.set(value.subarray(0, take), total);
    total += take;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(out.subarray(0, total));
}

// ---------- Extraction ----------

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (m, e: string) => {
    const l = e.toLowerCase();
    if (l[0] === '#') {
      const cp = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    const named: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
    return named[l] ?? m;
  });
}

function attrs(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const k = m[1].toLowerCase();
    if (!out.has(k)) out.set(k, m[2] ?? m[3] ?? '');
  }
  return out;
}

// Resolves a candidate against the final page URL; returns http(s) URLs only.
function resolve(raw: string | null | undefined, base: URL): string | null {
  if (!raw) return null;
  try {
    const u = new URL(decodeEntities(raw.trim()), base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

function ldUrl(v: unknown, base: URL): string | null {
  if (typeof v === 'string') return resolve(v, base);
  if (Array.isArray(v)) {
    for (const x of v) {
      const r = ldUrl(x, base);
      if (r) return r;
    }
    return null;
  }
  if (v && typeof v === 'object' && typeof (v as { url?: unknown }).url === 'string') {
    return resolve((v as { url: string }).url, base);
  }
  return null;
}

function ldImage(node: unknown, base: URL, depth: number): string | null {
  if (depth > 6 || node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const v = ldImage(n, base, depth + 1);
      if (v) return v;
    }
    return null;
  }
  const o = node as Record<string, unknown>;
  if ('image' in o) {
    const v = ldUrl(o.image, base);
    if (v) return v;
  }
  for (const child of Object.values(o)) {
    const v = ldImage(child, base, depth + 1);
    if (v) return v;
  }
  return null;
}

function extractImage(html: string, base: URL): string | null {
  // <meta property|name=... content=...>, first occurrence per key wins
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
  for (const k of ['og:image:secure_url', 'og:image', 'twitter:image']) {
    const v = resolve(metas.get(k), base);
    if (v) return v;
  }

  // <link rel="image_src" href="...">
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const a = attrs(tag);
    if ((a.get('rel') ?? '').toLowerCase().split(/\s+/).includes('image_src')) {
      const v = resolve(a.get('href'), base);
      if (v) return v;
    }
  }

  // JSON-LD "image"
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
  )) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const v = ldImage(data, base, 0);
    if (v) return v;
  }
  return null;
}

async function findOgImage(raw: string): Promise<string | null> {
  const page = await fetchPage(new URL(raw));
  return page ? extractImage(page.html, page.url) : null;
}
