import { session } from "../../server/auth.js";
import { intento } from "../../server/util.js";
/* El panel ni siquiera se entrega a quien no está en la lista. Los datos se vuelven a proteger en /api/admin. */
export async function onRequestGet({ request, env, next }) {
  const s = await session(request, env);
  if (!s) return new Response(null, { status: 302, headers: { location: "/cuenta/?panel=1", "cache-control": "no-store" } });
  if (s.caduco) return new Response(null, { status: 302, headers: { location: "/api/auth/entrar?next=admin", "cache-control": "no-store" } });
  if (!s.role) await intento(env, s.user.email);
  if (!s.role) return new Response(null, { status: 302, headers: { location: "/cuenta/?error=no_admin", "cache-control": "no-store" } });
  const r = await next(), h = new Headers(r.headers);
  h.set("cache-control", "no-store"); h.set("x-robots-tag", "noindex");
  /* solo sirve para que la tienda le muestre al equipo la barra "Ir al panel"; no da ningún permiso */
  h.append("set-cookie", "bl_ad=1; Path=/; Max-Age=604800; Secure; SameSite=Lax");
  h.set("content-security-policy", "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  return new Response(r.body, { status: r.status, headers: h });
}
