// Safari only plays a video it can ask for in parts, and Cloudflare's file hosting always sends the whole file.
interface Env { ASSETS: Fetcher }
declare const VIDEO_SIZES: Record<string, number>; // from the build, since the live file host doesn't say how long a file is

export default {
  async fetch(request, env) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
    const headers = new Headers(request.headers);
    headers.delete('range');
    if (range) for (const name of ['if-none-match', 'if-modified-since']) headers.delete(name);
    const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
    const pathname = new URL(request.url).pathname;
    let decoded = pathname;
    try { decoded = decodeURIComponent(pathname); } catch {}
    const sizes = VIDEO_SIZES;
    const size = sizes[pathname] ?? sizes[decoded] ?? 0, out = new Headers(file.headers);
    if (file.status === 200) out.set('accept-ranges', 'bytes');
    if (file.status !== 200 || !size) return new Response(file.body, { status: file.status, headers: out });
    const wanted = request.headers.get('if-range');
    if (!range || (!range[1] && !range[2]) || (wanted && wanted !== file.headers.get('etag'))) {
      out.set('content-length', String(size));
      return new Response(file.body && part(file.body, 0, size - 1), { headers: out });
    }

    // "a-b", "a-" to the end, or "-n" for the last n bytes
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (from > to) {
      await file.body?.cancel();
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    }
    out.set('content-range', `bytes ${from}-${to}/${size}`);
    out.set('content-length', String(to - from + 1));
    if (!file.body) return new Response(null, { status: 206, headers: out });
    return new Response(part(file.body, from, to), { status: 206, headers: out });
  },
} satisfies ExportedHandler<Env>;

function part(body: ReadableStream<Uint8Array>, from: number, to: number) {
  const reader = body.getReader(), { readable, writable } = new FixedLengthStream(to - from + 1), writer = writable.getWriter();
  (async () => {
    for (let at = 0; at <= to; ) {
      const { done, value } = await reader.read();
      if (done) break;
      const start = Math.max(0, from - at), end = Math.min(value.length, to + 1 - at);
      if (start < end) await writer.write(value.subarray(start, end));
      at += value.length;
    }
    await writer.close();
    await reader.cancel();
  })().catch((error) => { reader.cancel().catch(() => {}); writer.abort(error).catch(() => {}); }); // the viewer left, or moved to another part
  return readable;
}
