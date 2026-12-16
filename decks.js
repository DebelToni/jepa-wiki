import decks from './decks.json';
import { catalogue } from './catalogue.mjs';

// Static assets are served first. Unmatched paths go to the catalogue or slide handler.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const response = await catalogue(request, url, ctx);
    if (response) return response;
    const name = url.pathname.match(/^\/decks\/(lecun-[a-z0-9-]+\.(?:pdf|odp))$/)?.[1];
    if (!name || !decks.files[name]) return new Response('Not found', {status: 404});
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    const [size, hash] = decks.files[name];
    const pdf = name.endsWith('.pdf');
    const etag = `"${hash}"`;
    const headers = new Headers({
      'Content-Type': pdf ? 'application/pdf' : 'application/vnd.oasis.opendocument.presentation',
      'Content-Disposition': `${pdf ? 'inline' : 'attachment'}; filename="${name}"`,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=86400',
      ETag: etag,
    });
    if (request.headers.get('If-None-Match') === etag) return new Response(null, {status: 304, headers});
    const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
    let first = 0, last = size - 1, status = 200;
    if (range && (range[1] || range[2]) && (request.headers.get('If-Range') || etag) === etag) {
      first = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      if (range[1] && range[2]) last = Math.min(last, Number(range[2]));
      if (last < first) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${size}`}});
      headers.set('Content-Range', `bytes ${first}-${last}/${size}`);
      status = 206;
    }
    headers.set('Content-Length', last - first + 1);
    if (request.method === 'HEAD') return new Response(null, {status, headers});
    const stream = new FixedLengthStream(last - first + 1);
    const writer = stream.writable.getWriter();
    async function send() {
      for (let i = Math.floor(first / decks.size); i * decks.size <= last; i++) {
        const offset = i * decks.size;
        const part = await env.ASSETS.fetch(`${url.origin}/deck-parts/${name}.${i}.bin`);
        if (!part.ok) throw Error(`Missing slide segment ${name}:${i}`);
        const bytes = new Uint8Array(await part.arrayBuffer());
        await writer.write(bytes.subarray(Math.max(0, first - offset), last + 1 - offset));
      }
      await writer.close();
    }
    send().catch(error => writer.abort(error));
    return new Response(stream.readable, {status, headers});
  },
};
