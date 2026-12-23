import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue} from '../src/worker/catalogue.mjs';
import {first, firstId, snapshot} from './fixtures/finding-reviews.mjs';

const run = (path, init) => {
  const url = new URL(path, 'https://jepa.wiki');
  return catalogue(new Request(url, init), url, {waitUntil(promise) { return promise; }});
};

test('only the public browser index is proxied for the timeline', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://jepa.toni.foo/catalog-index.json');
    assert.equal(init.headers.has('cookie'), false);
    assert.equal(init.cache, 'no-store');
    return Response.json({view:'browser-index'});
  });
  assert.equal(await run('/private/catalog-index.json'), null);
  assert.equal((await run('/catalog-index.json', {method:'POST'})).status, 405);
  const res = await run('/catalog-index.json', {headers:{cookie:'private'}});
  assert.deepEqual(await res.json(), {view:'browser-index'});
});

test('no forwarding of unrelated routes, credentials, or non-read methods', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://jepa.toni.foo/api/search?q=test');
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers.has('cookie'), false);
    assert.equal(init.headers.has('authorization'), false);
    assert.equal(init.headers.get('if-none-match'), '"xyz"');
    return new Response(null, {status:304, headers:{'set-cookie':'unwanted'}});
  });
  for (const path of ['/runtime/catalog.sqlite3','/data/.http/x','/data/secret','/decks/a.pdf','/api/../private','/papers/']) {
    assert.equal(await run(path), null);
  }
  assert.equal((await run('/api', {method:'POST'})).status, 405);
  assert.equal((await run('/api', {method:'OPTIONS'})).status, 204);
  const res = await run('/api/search?q=test', {headers:{cookie:'private', authorization:'private', 'if-none-match':'"xyz"'}});
  assert.equal(res.status, 304);
  assert.equal(res.headers.has('set-cookie'), false);
  assert.equal(fetch.mock.callCount(), 1);
});

test('snapshot conflicts, throttling and upstream failures are not successful HTML', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({error:{code:'snapshot_changed'}}, {status:409}));
  assert.equal((await run('/api/search?snapshot=old')).status, 409);
  fetch.mock.mockImplementation(async () => Response.json({}, {status:429, headers:{'Retry-After':'4'}}));
  assert.equal((await run('/api')).headers.get('Retry-After'), '4');
  fetch.mock.mockImplementation(async () => new Response('broken', {headers:{'content-type':'text/html'}}));
  assert.equal((await run('/api')).status, 502);
  fetch.mock.mockImplementation(async () => { throw Error('private upstream details'); });
  const res = await run('/api');
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /private upstream details/);
});

test('finding review routes pass through the bridge; downloads use the exact allowlist', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({snapshot}));
  for (const path of ['/api/finding-reviews?significance=fundamental', '/data/finding-reviews.jsonl', '/data/finding-review-schema.json']) {
    const response = await run(path);
    assert.equal(response.status, 200);
    assert.equal(fetch.mock.calls.at(-1).arguments[0], 'https://jepa.toni.foo' + path);
    assert.equal(fetch.mock.calls.at(-1).arguments[1].cache, 'no-store');
    if (path.endsWith('.jsonl')) assert.match(response.headers.get('Content-Type'), /ndjson/);
  }
  assert.equal(await run('/data/finding-review-private.jsonl'), null);
  assert.equal(await run('/data/finding-reviews.json'), null);
  assert.equal(await run('/findings/'), null, 'findings are a static UI route');
});

test('paper routes render review-first HTML from a pinned response and support HEAD', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith(`/api/papers/${firstId}`)) return Response.json({paper: first, snapshot});
    assert.ok(url.endsWith(`/citations?limit=100&offset=0&snapshot=${snapshot.id}`));
    return Response.json({results: [], total: 0, snapshot});
  });
  const response = await run(`/papers/${firstId}/`);
  assert.equal(response.headers.get('X-JEPA-Snapshot'), snapshot.id);
  assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.match(await response.text(), /<section id="finding-review".*<p class="review-note">AI assessment/);
  const head = await run(`/papers/${firstId}/`, {method: 'HEAD'});
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  assert.equal(fetch.mock.callCount(), 3);
});

test('only snapshot-specific data uses long-lived edge caching', async (t) => {
  const hash = 'a'.repeat(64);
  const pin = '?snapshot=' + hash;
  const saved = new Map();
  globalThis.caches = {default: {
    match: async req => saved.get(req.url),
    put: async (req, res) => saved.set(req.url, res),
  }};
  t.after(() => { delete globalThis.caches; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('line', {headers: {'X-JEPA-Snapshot': hash}}));
  const download = await run('/data/papers.jsonl'+pin);
  assert.match(download.headers.get('Content-Type'), /ndjson/);
  assert.equal(download.headers.get('X-JEPA-Cache'), 'MISS');
  const cached = await run('/data/papers.jsonl'+pin);
  assert.equal(cached.headers.get('X-JEPA-Cache'), 'HIT');
  assert.equal(await cached.text(), 'line');
  assert.equal(fetch.mock.callCount(), 1);
  for (const path of ['/data/catalog.json', '/api/search'+pin, '/data/catalog.json'+pin+'&extra=1']) {
    await run(path);
    assert.equal(fetch.mock.calls.at(-1).arguments[1].cache, 'no-store');
    assert.equal(saved.size, 1);
  }
  fetch.mock.mockImplementation(async () => Response.json({}, {status: 409}));
  assert.equal((await run('/data/catalog.json'+pin)).status, 409);
  assert.equal(saved.size, 1);
});
