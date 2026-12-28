export async function onRequestGet({ request, env, params, waitUntil }) {
  const m = /^([a-f0-9]{24})(-[mt])?\.webp$/.exec(params.file || "");
  if (!m) return new Response("No existe", { status: 404 });
  const cache = caches.default, hit = await cache.match(request.url);
  if (hit) return hit;
  const r = await env.DB.prepare("SELECT mime,data FROM images WHERE id=? AND size=?").bind(m[1], m[2] ? m[2][1] : "l").first();
  if (!r) return new Response("No existe", { status: 404 });
  const res = new Response(new Uint8Array(r.data), { headers: { "content-type": r.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
  waitUntil(cache.put(request.url, res.clone()));
  return res;
}
