import { Err, b64u, unb64u, random, sha, cookies, now, intento } from "./util.js";
/* Entrar con Google (OpenID Connect, id_token por form_post). No usa secreto: la firma del token se verifica con las llaves públicas de Google. */
const S = "__Host-bl_s", ST = "__Host-bl_st", DAY = 864e5;
const DUR = { cliente: 30 * DAY, staff: 7 * DAY };
const NEXT = { cuenta: "/cuenta/", admin: "/admin/", carrito: "/carrito/" };
const set = (n, v, age, extra) => `${n}=${v}; Path=/; Max-Age=${age}; Secure; HttpOnly; ${extra}`;

export async function start(req, env) {
  const url = new URL(req.url), next = NEXT[url.searchParams.get("next")] ? url.searchParams.get("next") : "cuenta";
  const state = random(24), nonce = random(24);
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + "/api/auth/google", response_type: "id_token", response_mode: "form_post", scope: "openid email profile", state, nonce, prompt: "select_account" });
  return new Response(null, { status: 302, headers: { location: "https://accounts.google.com/o/oauth2/v2/auth?" + q, "cache-control": "no-store", "set-cookie": set(ST, `${state}.${nonce}.${next}`, 600, "SameSite=None") } });
}

let JWKS = null;
async function key(env, kid) {
  if (!JWKS || JWKS.until < now() || !JWKS.keys.some((k) => k.kid === kid)) {
    const r = await fetch(env.GOOGLE_JWKS_URL || "https://www.googleapis.com/oauth2/v3/certs");
    if (!r.ok) throw new Err(503, "Google no respondió. Intenta de nuevo.");
    JWKS = { keys: (await r.json()).keys, until: now() + 36e5 };
  }
  const k = JWKS.keys.find((x) => x.kid === kid && x.kty === "RSA");
  if (!k) throw new Err(401, "Token no reconocido.");
  return crypto.subtle.importKey("jwk", { kty: "RSA", n: k.n, e: k.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
}
export async function verify(env, token, nonce) {
  const p = String(token || "").split(".");
  if (p.length !== 3) throw new Err(401, "Token inválido.");
  let h, c;
  try { h = JSON.parse(new TextDecoder().decode(unb64u(p[0]))); c = JSON.parse(new TextDecoder().decode(unb64u(p[1]))); } catch { throw new Err(401, "Token inválido."); }
  if (h.alg !== "RS256" || !h.kid) throw new Err(401, "Token inválido.");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", await key(env, h.kid), unb64u(p[2]), new TextEncoder().encode(p[0] + "." + p[1]));
  const t = now() / 1000;
  if (!ok) throw new Err(401, "Firma inválida.");
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new Err(401, "Emisor inválido.");
  if (c.aud !== env.GOOGLE_CLIENT_ID) throw new Err(401, "Token de otro sitio.");
  if (!(c.exp > t - 30) || !(c.iat < t + 120)) throw new Err(401, "Token vencido.");
  if (!nonce || c.nonce !== nonce) throw new Err(401, "Token repetido.");
  if (c.email_verified !== true || !c.email || !c.sub) throw new Err(401, "Correo sin verificar.");
  return c;
}

export async function callback(req, env) {
  const back = (loc, ck = []) => { const h = new Headers({ location: loc, "cache-control": "no-store" }); for (const c of [set(ST, "", 0, "SameSite=None"), ...ck]) h.append("set-cookie", c); return new Response(null, { status: 303, headers: h }); };
  try {
    const f = await req.formData(), [state, nonce, next] = (cookies(req)[ST] || "").split(".");
    if (!state || f.get("state") !== state) return back("/cuenta/?error=sesion");
    if (f.get("error")) return back("/cuenta/?error=cancelado");
    const c = await verify(env, f.get("id_token"), nonce), email = c.email.toLowerCase(), t = now();
    const cut = (s) => String(s || "").slice(0, 60);
    const u = await env.DB.prepare("INSERT INTO users(google_sub,email,first_name,last_name,created_at,last_login) VALUES(?1,?2,?3,?4,?5,?5) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email, last_login=excluded.last_login RETURNING id").bind(c.sub, email, cut(c.given_name || c.name), cut(c.family_name), t).first();
    const staff = await env.DB.prepare("SELECT role FROM staff WHERE email=?").bind(email).first();
    const tok = random(32), dur = staff ? DUR.staff : DUR.cliente;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE expires_at<?").bind(t),
      env.DB.prepare("INSERT INTO sessions(hash,user_id,created_at,expires_at) VALUES(?,?,?,?)").bind(await sha(tok), u.id, t, t + dur),
      ...(staff ? [env.DB.prepare("INSERT INTO audit(at,email,action) VALUES(?,?,'entró al panel')").bind(t, email)] : []),
    ]);
    if (next === "admin" && !staff) await intento(env, email);
    const dest = next === "admin" && !staff ? "/cuenta/?error=no_admin" : NEXT[next] || "/cuenta/";
    return back(dest, [set(S, tok, dur / 1000, "SameSite=Lax"), `bl_in=1; Path=/; Max-Age=${dur / 1000}; Secure; SameSite=Lax`, `bl_ad=${staff ? 1 : ""}; Path=/; Max-Age=${staff ? dur / 1000 : 0}; Secure; SameSite=Lax`]);
  } catch (e) {
    if (!(e instanceof Err)) console.error("auth", e.message);
    return back("/cuenta/?error=google");
  }
}

export async function session(req, env) {
  const tok = cookies(req)[S];
  if (!tok || tok.length > 100) return null;
  const hash = await sha(tok);
  const r = await env.DB.prepare("SELECT s.created_at sc, u.*, t.role FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN staff t ON t.email=u.email WHERE s.hash=? AND s.expires_at>?").bind(hash, now()).first();
  if (!r) return null;
  /* a quien se le dio acceso después de entrar también se le aplica el límite de 7 días */
  const role = r.role && now() - r.sc < DUR.staff ? r.role : null;
  return { hash, user: r, role, caduco: !!r.role && !role };
}
export async function logout(req, env, ses, todas) {
  if (ses) await (todas ? env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(ses.user.id) : env.DB.prepare("DELETE FROM sessions WHERE hash=?").bind(ses.hash)).run();
  const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
  h.append("set-cookie", set(S, "", 0, "SameSite=Lax")); h.append("set-cookie", "bl_in=; Path=/; Max-Age=0; Secure; SameSite=Lax"); h.append("set-cookie", "bl_ad=; Path=/; Max-Age=0; Secure; SameSite=Lax");
  return new Response('{"ok":true}', { headers: h });
}
