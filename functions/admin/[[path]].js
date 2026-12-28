import { session } from "../../server/auth.js";
/* El panel ni siquiera se entrega a quien no está en la lista. Los datos se vuelven a proteger en /api/admin. */
export async function onRequestGet({ request, env, next }) {
  const s = await session(request, env);
  if (!s) return new Response(null, { status: 302, headers: { location: "/cuenta/?panel=1", "cache-control": "no-store" } });
  if (s.caduco) return new Response(null, { status: 302, headers: { location: "/api/auth/entrar?next=admin", "cache-control": "no-store" } });
  if (!s.role) return new Response(null, { status: 302, headers: { location: "/cuenta/?error=no_admin", "cache-control": "no-store" } });
  const r = await next(), h = new Headers(r.headers);
  h.set("cache-control", "no-store"); h.set("x-robots-tag", "noindex");
  h.set("content-security-policy", "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  return new Response(r.body, { status: r.status, headers: h });
}
