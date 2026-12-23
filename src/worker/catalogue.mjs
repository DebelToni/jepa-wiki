// Only published catalogue routes pass through. Never send visitor credentials to the origin.
import { renderPaper } from './paper.mjs';

const origin = 'https://jepa.toni.foo';
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const paperRoute = new RegExp(`^/papers/(${uuid})/?$`);
const download = new RegExp(`^/data/(?:papers/${uuid}\\.(?:json|md)|(?:catalog|dictionary|edges|finding-review-schema|manifest|schema|taxonomy)\\.json|(?:papers|paper-categories|finding-reviews|findings|results)\\.jsonl)$`);
const api = /^\/api(?:\/[a-zA-Z0-9_-]+)*\/?$/;
const info = new Set(['/llms.txt', '/openapi.json', '/catalog-index.json']);
const common = {
  'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff',
  'Link': '</llms.txt>; rel="describedby", </openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
};

function error(status, code, message, headers = {}) {
  return Response.json({error: {code, message}}, {status, headers: {...common, ...headers}});
}

function upstream(path, init = {}) {
  return fetch(origin + path, {redirect: 'manual', signal: AbortSignal.timeout(20000), ...init});
}

async function proxy(request, url, ctx) {
  const headers = new Headers();
  for (const name of ['Accept-Encoding', 'If-None-Match']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  const pinned = download.test(url.pathname) && /^\?snapshot=[0-9a-f]{64}$/.test(url.search);
  // Cross-zone fetches are not reliably cached. Use the wiki's own edge cache,
  // keyed by the exact pin. Mutable aliases and snapshot errors never enter it.
  const key = pinned && request.method === 'GET' ? new Request(url, {headers}) : null;
  if (key) {
    const cached = await caches.default.match(key);
    if (cached) {
      const hit = new Response(cached.body, cached);
      hit.headers.set('X-JEPA-Cache', 'HIT');
      return hit;
    }
  }
  const res = await upstream(url.pathname + url.search, {headers, method: request.method, cache: 'no-store'});
  if ((res.status >= 300 && res.status < 400 && res.status !== 304) || res.headers.get('content-type')?.includes('text/html')) {
    return error(res.status === 404 ? 404 : 502, 'upstream_error', 'The requested catalogue resource is unavailable.');
  }
  const out = new Response(res.body, res);
  out.headers.delete('Set-Cookie');
  out.headers.delete('Server-Timing');
  if (url.pathname.endsWith('.jsonl')) out.headers.set('Content-Type', 'application/x-ndjson; charset=utf-8');
  if (url.pathname.endsWith('.md')) out.headers.set('Content-Type', 'text/markdown; charset=utf-8');
  if (key && res.status === 200 && res.headers.get('X-JEPA-Snapshot') === url.searchParams.get('snapshot')) {
    out.headers.delete('CF-Cache-Status');
    out.headers.set('X-JEPA-Cache', 'MISS');
    ctx.waitUntil(caches.default.put(key, out.clone()));
  }
  return out;
}

async function paperPage(id, head) {
  const result = await upstream(`/api/papers/${id}`);
  if (!result.ok) {
    const missing = result.status === 404;
    return new Response(head ? null : `<!doctype html><meta charset="utf-8"><title>JEPA.wiki</title><link rel="stylesheet" href="/wiki.css"><h2>${missing ? 'Paper not found' : 'Catalogue temporarily unavailable'}</h2><a href="/papers/">Back to papers</a>`,
      {status: missing ? 404 : 503, headers: {...common, 'Content-Type': 'text/html; charset=utf-8'}});
  }
  const detail = await result.json();
  const snapshot = detail.snapshot.id;
  const headers = {...common, 'Cache-Control': 'no-cache', 'Content-Type': 'text/html; charset=utf-8',
    'X-JEPA-Snapshot': snapshot, 'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
  if (head) return new Response(null, {headers});
  const citations = await citationPage(id, snapshot, 0);
  if (citations?.next && citations.total <= 200) {
    const rest = await citationPage(id, snapshot, 100);
    if (rest && !rest.next) {
      citations.results.push(...rest.results);
      citations.next = null;
    }
  }
  return new Response(renderPaper(detail, citations), {headers});
}

// A stale citation page must not invalidate an otherwise complete paper.
async function citationPage(id, snapshot, offset) {
  try {
    const res = await upstream(`/api/papers/${id}/citations?limit=100&offset=${offset}&snapshot=${encodeURIComponent(snapshot)}`);
    if (!res.ok) return null;
    const page = await res.json();
    return page.snapshot?.id === snapshot ? page : null;
  } catch {
    return null;
  }
}

async function sitemap(head) {
  const headers = {'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache'};
  const source = await upstream('/sitemap.xml', {method: head ? 'HEAD' : 'GET'});
  if (!source.ok) throw Error('Sitemap unavailable');
  if (head) return new Response(null, {headers});
  const xml = await source.text();
  const papers = [...xml.matchAll(new RegExp(`<loc>https://jepa\\.toni\\.foo(/papers/${uuid}/)</loc>`, 'g'))];
  if (!papers.length) throw Error('Empty catalogue sitemap');
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    papers.map(m => `<url><loc>https://jepa.wiki${m[1]}</loc></url>`).join('\n') + '\n</urlset>', {headers});
}

export async function catalogue(request, url, ctx) {
  const path = url.pathname;
  const paper = paperRoute.exec(path);
  if (!paper && path !== '/papers.xml' && !api.test(path) && !info.has(path) && !download.test(path)) return null;
  const allow = 'GET, HEAD, OPTIONS';
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: {...common,
    'Access-Control-Allow-Methods': allow, 'Access-Control-Allow-Headers': 'Accept, Content-Type, If-None-Match'}});
  if (!['GET', 'HEAD'].includes(request.method)) return error(405, 'method_not_allowed', 'Read-only catalogue.', {Allow: allow});
  if (path.length + url.search.length > 8192) return error(414, 'uri_too_long', 'Request target exceeds 8192 characters.');
  const head = request.method === 'HEAD';
  try {
    if (path === '/papers.xml') return await sitemap(head);
    if (paper) {
      if (!path.endsWith('/')) return Response.redirect('https://jepa.wiki' + path + '/' + url.search, 308);
      return await paperPage(paper[1], head);
    }
    return await proxy(request, url, ctx);
  } catch {
    return error(503, 'catalogue_unavailable', 'Catalogue temporarily unavailable.', {'Retry-After': '5'});
  }
}
