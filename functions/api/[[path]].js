import { Err, json, text, phone, now, body, limit } from "../../server/util.js";
import { start, callback, session, logout } from "../../server/auth.js";
import { publico, vivo } from "../../server/catalogo.js";
import { crear, cotizar, itemsDe } from "../../server/pedidos.js";
import { admin } from "../../server/admin.js";
import semilla from "../../server/semilla.js";

const perfil = (u, role) => ({ correo: u.email, nombre: u.first_name, apellido: u.last_name, telefono: u.phone || "", genero: u.gender || "", cumple: u.birthdate || "", zona: u.zone || "", referencia: u.address_ref, promos: !!u.marketing, completo: !!u.profile_at, admin: !!role });

async function cuenta(req, env, ses, sub) {
  if (!ses) throw new Err(401, "Entra con tu cuenta.");
  const u = ses.user;
  if (req.method === "GET" && sub === "pedidos") {
    const { results } = await env.DB.prepare("SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 30").bind(u.id).all(), it = await itemsDe(env, results.map((o) => o.id));
    return json({ pedidos: results.map((o) => ({ codigo: o.code, estado: o.status, creado: o.created_at, subtotal: o.subtotal_cents / 100, delivery: o.fee_cents == null ? null : o.fee_cents / 100, entrega: o.delivery, zona: o.zone, ciudad: o.city, items: it[o.id] || [] })) });
  }
  if (sub) throw new Err(404, "No existe.");
  if (req.method === "GET") {
    const z = u.zone_id ? await env.DB.prepare("SELECT name FROM zones WHERE id=?").bind(u.zone_id).first() : null;
    return json(perfil({ ...u, zone: z && z.name }, ses.role));
  }
  if (req.method === "PUT") {
    const b = await body(req), g = b.genero || null, c = b.cumple || null;
    if (g && !["mujer", "hombre", "prefiero_no_decir"].includes(g)) throw new Err(400, "Género inválido.");
    if (c) { const d = new Date(c + "T00:00:00Z"); if (!/^\d{4}-\d\d-\d\d$/.test(c) || isNaN(d) || d.toISOString().slice(0, 10) !== c || d.getUTCFullYear() < 1910 || d.getTime() > now()) throw new Err(400, "Revisa tu fecha de cumpleaños."); }
    const z = b.zona ? await env.DB.prepare("SELECT id FROM zones WHERE name=? AND active=1").bind(text(b.zona, 80, "Zona")).first() : null;
    await env.DB.prepare("UPDATE users SET first_name=?,last_name=?,phone=?,gender=?,birthdate=?,zone_id=?,address_ref=?,marketing=?,profile_at=COALESCE(profile_at,?) WHERE id=?")
      .bind(text(b.nombre, 60, "Nombre", 2), text(b.apellido, 60, "Apellido", 2), phone(b.telefono), g, c, z ? z.id : null, text(b.referencia, 200, "Punto de referencia"), b.promos === true ? 1 : 0, now(), u.id).run();
    return json({ ok: true });
  }
  if (req.method === "DELETE") {
    await env.DB.prepare("DELETE FROM users WHERE id=?").bind(u.id).run(); // las sesiones se van en cascada; los pedidos quedan sin vínculo
    return logout(req, env, null);
  }
  throw new Err(405, "No permitido.");
}

export async function onRequest({ request: req, env, waitUntil }) {
  try {
    const url = new URL(req.url), p = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "").split("/"), m = req.method, r = m + " " + p.join("/");
    if (r === "POST auth/google") return await callback(req, env);
    /* todo lo que cambia datos tiene que venir de nuestra propia página */
    if (m !== "GET" && m !== "HEAD" && req.headers.get("origin") !== url.origin) throw new Err(403, "Origen no permitido.");
    const ip = req.headers.get("cf-connecting-ip") || "local";
    if (r === "GET auth/entrar") { await limit(env, "login", ip, 40, 36e5); return await start(req, env); }
    if (r === "GET catalogo") {
      const cache = typeof caches !== "undefined" ? caches.default : null, k = new Request(url.origin + "/api/catalogo");
      let h = cache && (await cache.match(k));
      if (!h) { h = json(vivo(await publico(env)), 200, { "cache-control": "public, max-age=20" }); if (cache) waitUntil(cache.put(k, h.clone())); }
      return h;
    }
    if (r === "GET export") return json(await publico(env));
    if (r === "POST delivery") { await limit(env, "del", ip, 120, 36e5); return json(await cotizar(env, await body(req))); }
    if (r === "POST semilla" && env.SEMILLA === "1") { // carga inicial: solo con la base vacía
      if ((await env.DB.prepare("SELECT COUNT(*) n FROM products").first()).n) throw new Err(409, "La base ya tiene productos.");
      await env.DB.batch(semilla.map((x) => env.DB.prepare(x))); return json({ ok: true, n: semilla.length });
    }
    const ses = await session(req, env);
    if (r === "POST pedido") return json(await crear(env, ses, await body(req), ip));
    if (r === "POST auth/salir") return await logout(req, env, ses, url.searchParams.get("todas") === "1");
    if (p[0] === "cuenta") return await cuenta(req, env, ses, p.slice(1).join("/"));
    if (p[0] === "admin") return await admin(req, env, ses, p.slice(1));
    throw new Err(404, "No existe.");
  } catch (e) {
    if (e instanceof Err) return json({ error: e.message, ...e.extra }, e.status);
    console.error(req.method, new URL(req.url).pathname, e && e.stack);
    return json({ error: "Algo falló de nuestro lado. Intenta de nuevo en un momento." }, 500);
  }
}
