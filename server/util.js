export class Err extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra || {}; } }
export const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
export const now = () => Date.now();
export const text = (v, max, name, min = 0) => {
  if (v == null) v = "";
  if (typeof v !== "string") throw new Err(400, `${name}: dato inválido.`);
  v = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  if (v.length < min) throw new Err(400, min > 1 ? `${name}: escribe al menos ${min} caracteres.` : `${name}: falta llenarlo.`);
  if (v.length > max) throw new Err(400, `${name}: máximo ${max} caracteres.`);
  return v;
};
export const int = (v, min, max, name) => { if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new Err(400, `${name}: número inválido.`); return v; };
/* precio en dólares (número o null) → centavos */
export const cents = (v, name, max = 5000) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "number" || !isFinite(v) || v < 0 || v > max) throw new Err(400, `${name}: monto inválido.`);
  return Math.round(v * 100);
};
export const usd = (c) => (c == null ? null : c / 100);
export function phone(v) {
  const s = String(v || ""), d = s.replace(/\D/g, "");
  if (/^0?4\d{9}$/.test(d)) return "+58" + d.replace(/^0/, "");
  if (/^58(0?)4\d{9}$/.test(d)) return "+58" + d.slice(2).replace(/^0/, "");
  if (s.trim().startsWith("+") && d.length >= 8 && d.length <= 15 && !d.startsWith("58")) return "+" + d;
  throw new Err(400, "Escribe un teléfono válido, ej. 0414 123 4567.");
}
export const slugify = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const random = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export const sha = async (s) => b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
export function cookies(req) {
  const o = {};
  for (const p of (req.headers.get("cookie") || "").split(";")) { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }
  return o;
}
export async function body(req, max = 200000) {
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) throw new Err(415, "Formato no válido.");
  const t = await req.text();
  if (t.length > max) throw new Err(413, "Es demasiada información.");
  let d; try { d = JSON.parse(t); } catch { throw new Err(400, "Formato no válido."); }
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new Err(400, "Formato no válido.");
  return d;
}
/* límite por ventana de tiempo; la IP y el teléfono se guardan con hash, nunca en claro */
export async function limit(env, kind, value, max, windowMs) {
  const k = kind + ":" + (await sha((env.SALT || "local") + value)), b = Math.floor(now() / windowMs);
  const r = await env.DB.prepare("INSERT INTO rate(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1 RETURNING n").bind(k, b).first();
  if (r.n === 1) await env.DB.prepare("DELETE FROM rate WHERE k=? AND bucket<?").bind(k, b).run();
  if (r.n > max) throw new Err(429, "Hiciste muchos intentos seguidos. Espera un rato o escríbenos por WhatsApp.");
}
export async function settings(env) {
  const { results } = await env.DB.prepare("SELECT key,value FROM settings").all(), o = {};
  for (const r of results) { try { o[r.key] = JSON.parse(r.value); } catch { /* valor dañado: se ignora */ } }
  return o;
}
export const setSetting = (env, k, v) => env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, JSON.stringify(v));
export const audit = (env, ses, action, entity = "", detail = "") => env.DB.prepare("INSERT INTO audit(at,email,action,entity,detail) VALUES(?,?,?,?,?)").bind(now(), ses.user.email, action, String(entity).slice(0, 120), (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1500));
/* alguien con sesión pero fuera de la lista abrió el panel: se anota (una vez por hora) para que el dueño lo vea */
export async function intento(env, email) {
  try { await limit(env, "intento", email, 1, 36e5); await env.DB.prepare("INSERT INTO audit(at,email,action,entity,detail) VALUES(?,?,'quiso entrar al panel sin permiso','','')").bind(now(), email).run(); } catch { /* ya anotado */ }
}
