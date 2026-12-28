import { Err, json, text, int, cents, usd, now, slugify, settings, setSetting, audit, body, limit } from "./util.js";
import { ESTADOS, estado, vencer, itemsDe } from "./pedidos.js";
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const FOTO = /^(\/img\/[a-f0-9]{24}\.webp|productos\/[a-z0-9-]+\.webp)$/, MAX_FOTO = 1500000, MAX_CRUDA = 12000000;
const id = (s) => { const n = Number(s); if (!Number.isInteger(n) || n < 1) throw new Err(404, "No existe."); return n; };
const bool = (v) => (v ? 1 : 0);
const sucio = (env) => setSetting(env, "cambio_at", now());
const dup = (e, msg) => { if (/UNIQUE/i.test(e.message)) throw new Err(409, msg); if (/FOREIGN KEY/i.test(e.message)) throw new Err(409, "Todavía hay productos usando esto. Cámbialos primero."); throw e; };

function foto(f) { if (typeof f !== "string" || !FOTO.test(f)) throw new Err(400, "Foto inválida."); return f; }
function variante(v, i) {
  if (!v || typeof v !== "object") throw new Err(400, "Tono inválido.");
  const name = text(v.nombre, 80, "Nombre del tono", 1), hex = text(v.hex, 7, "Color");
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Err(400, `Color inválido en ${name}.`);
  if (!Array.isArray(v.fotos) || v.fotos.length > 15) throw new Err(400, `${name}: máximo 15 fotos.`);
  const price = cents(v.precio, `Precio de ${name}`);
  if (price === 0) throw new Err(400, `${name}: el precio no puede ser 0. Déjalo vacío para "precio por WhatsApp".`);
  return { id: v.id == null ? null : id(v.id), name, hex, price, stock: int(v.stock, 0, 100000, `Stock de ${name}`), stock0: v.stock0 == null ? null : int(v.stock0, 0, 100000, "Stock"), photos: JSON.stringify(v.fotos.map(foto)), sort: i, sinVideo: !!v.quitar_video };
}
async function producto(env, b) {
  const p = { name: text(b.producto, 120, "Nombre", 2), brand: text(b.marca, 60, "Marca", 1), category: text(b.categoria, 40, "Categoría", 1), sub: text(b.subcategoria, 60, "Tipo de producto").toLowerCase(), desc: text(b.descripcion, 1500, "Para qué sirve"), how: text(b.como_se_usa, 1500, "Cómo se usa"), tip: text(b.tip_bela, 400, "Tip de Bela"), featured: bool(b.destacado), active: bool(b.activo) };
  if (!Array.isArray(b.variantes) || !b.variantes.length || b.variantes.length > 60) throw new Err(400, "El producto necesita al menos un tono o presentación.");
  p.vs = b.variantes.map(variante);
  const names = p.vs.map((v) => v.name.toLowerCase());
  if (new Set(names).size !== names.length) throw new Err(400, "Hay dos tonos con el mismo nombre.");
  if (!(await env.DB.prepare("SELECT 1 FROM categories WHERE slug=?").bind(p.category).first())) throw new Err(400, "Esa categoría no existe.");
  p.brandId = (await env.DB.prepare("INSERT INTO brands(name) VALUES(?) ON CONFLICT(name) DO UPDATE SET name=name RETURNING id").bind(p.brand).first()).id;
  return p;
}
async function skus(env, n) {
  const { m } = await env.DB.prepare("SELECT COALESCE(MAX(CAST(substr(sku,5) AS INTEGER)),0) m FROM variants WHERE sku GLOB 'BLV-[0-9]*'").first();
  const { u } = await env.DB.prepare("SELECT COALESCE(MAX(CAST(substr(sku,5) AS INTEGER)),0) u FROM order_items WHERE sku GLOB 'BLV-[0-9]*'").first();
  return Array.from({ length: n }, (_, i) => "BLV-" + String(Math.max(m, u) + 1 + i).padStart(4, "0"));
}
const insV = (env, pid, v, sku, bySlug) => env.DB.prepare(`INSERT INTO variants(product_id,sku,name,hex,price_cents,stock,photos,sort) VALUES(${bySlug ? "(SELECT id FROM products WHERE slug=?)" : "?"},?,?,?,?,?,?,?)`).bind(pid, sku, v.name, v.hex, v.price, v.stock, v.photos, v.sort);

async function crear(env, ses, b) {
  const p = await producto(env, b), base = slugify(p.brand + " " + p.name) || "producto", t = now();
  let slug = base;
  for (let i = 2; await env.DB.prepare("SELECT 1 FROM products WHERE slug=?").bind(slug).first(); i++) slug = base + "-" + i;
  const sk = await skus(env, p.vs.length);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO products(slug,brand_id,category,subcategory,name,description,how_to,tip,featured,active,sort,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM products),?,?)").bind(slug, p.brandId, p.category, p.sub, p.name, p.desc, p.how, p.tip, p.featured, p.active, t, t),
    ...p.vs.map((v, i) => insV(env, slug, v, sk[i], true)),
    audit(env, ses, "creó producto", p.brand + " " + p.name), sucio(env),
  ]);
  return { id: (await env.DB.prepare("SELECT id FROM products WHERE slug=?").bind(slug).first()).id, slug };
}
async function editar(env, ses, pid, b) {
  const old = await env.DB.prepare("SELECT * FROM products WHERE id=? AND deleted_at IS NULL").bind(pid).first();
  if (!old) throw new Err(404, "Ese producto no existe.");
  if (b.version != null && b.version !== old.updated_at) throw new Err(409, "Otra persona cambió este producto mientras lo editabas. Ciérralo y ábrelo otra vez.");
  const p = await producto(env, b), cur = new Map((await env.DB.prepare("SELECT * FROM variants WHERE product_id=?").bind(pid).all()).results.map((v) => [v.id, v]));
  const keep = new Set(), st = [], log = [], nuevos = p.vs.filter((v) => !v.id), sk = await skus(env, nuevos.length);
  for (const v of p.vs) {
    if (!v.id) { st.push(insV(env, pid, v, sk[nuevos.indexOf(v)])); log.push("+" + v.name); continue; }
    const c = cur.get(v.id);
    if (!c || keep.has(v.id)) throw new Err(400, "Tono inválido.");
    keep.add(v.id);
    const cambia = v.stock0 != null && v.stock !== v.stock0;
    if (cambia && c.stock !== v.stock0) throw new Err(409, `El stock de ${v.name} cambió a ${c.stock} mientras editabas. Ábrelo otra vez.`);
    if (cambia && v.stock < c.reserved) throw new Err(409, `${v.name} tiene ${c.reserved} apartados en pedidos: el stock no puede ser menor.`);
    st.push(env.DB.prepare("UPDATE variants SET name=?,hex=?,price_cents=?,photos=?,sort=?,stock=?,video=CASE WHEN ? THEN NULL ELSE video END WHERE id=? AND product_id=?").bind(v.name, v.hex, v.price, v.photos, v.sort, cambia ? v.stock : c.stock, bool(v.sinVideo), v.id, pid));
    if (cambia) log.push(`${v.name}: stock ${c.stock}→${v.stock}`);
    if (v.price !== c.price_cents) log.push(`${v.name}: precio ${usd(c.price_cents)}→${usd(v.price)}`);
  }
  for (const c of cur.values()) if (!keep.has(c.id)) {
    if (c.reserved > 0) throw new Err(409, `${c.name} está apartado en un pedido. Entrega o cancela ese pedido antes de quitarlo.`);
    st.push(env.DB.prepare("DELETE FROM variants WHERE id=?").bind(c.id)); log.push("−" + c.name);
  }
  if (!!old.active !== !!p.active) log.push(p.active ? "visible" : "oculto");
  await env.DB.batch([
    env.DB.prepare("UPDATE products SET brand_id=?,category=?,subcategory=?,name=?,description=?,how_to=?,tip=?,featured=?,active=?,updated_at=? WHERE id=?").bind(p.brandId, p.category, p.sub, p.name, p.desc, p.how, p.tip, p.featured, p.active, Math.max(now(), old.updated_at + 1), pid),
    ...st, audit(env, ses, "editó producto", p.brand + " " + p.name, log.join(", ")), sucio(env),
  ]);
  return { id: pid, slug: old.slug };
}

/* se mira el contenido, no el nombre: solo webp, jpg o png de verdad */
const tipo = (u) => (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff ? "image/jpeg" : u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47 ? "image/png" : u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50 ? "image/webp" : null);
/* servicio interno belavi-fotos (Cloudflare Images). En las pruebas locales es una dirección de mentira. */
async function fotos(env, q, cuerpo) {
  const r = env.FOTOS ? await env.FOTOS.fetch("https://fotos/?" + q, { method: "POST", body: cuerpo }) : env.FOTOS_URL ? await fetch(env.FOTOS_URL + "?" + q, { method: "POST", body: cuerpo }) : null;
  if (!r) throw new Err(503, "El servicio de fotos no está conectado.");
  if (r.ok) return r;
  const e = await r.json().catch(() => ({}));
  throw e.code === 9422 ? new Err(429, "Este mes ya se usaron los recortes gratis. Puedes subir la foto completa.") : new Err(502, "No pudimos preparar esa foto. Prueba con otra o súbela completa.");
}
async function preparar(req, env, ses, fondo) {
  const n = Number(req.headers.get("content-length") || 0);
  if (!n || n > MAX_CRUDA) throw new Err(413, "La foto pesa demasiado. El máximo es 12 MB.");
  await limit(env, "foto", ses.user.email, 150, 864e5);
  const r = await fotos(env, "lado=2000&q=92&fondo=" + (fondo ? 1 : 0), await req.arrayBuffer());
  return new Response(r.body, { headers: { "content-type": "image/webp", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
async function subir(req, env, ses) {
  if (Number(req.headers.get("content-length") || 0) > MAX_CRUDA) throw new Err(413, "La foto pesa demasiado.");
  let f; try { f = await req.formData(); } catch { throw new Err(400, "Foto inválida."); }
  const iid = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join(""), st = [], t = now();
  for (const s of ["l", "m", "t"]) {
    const x = f.get(s);
    if (!x || typeof x === "string") throw new Err(400, "Falta la foto.");
    let a = await x.arrayBuffer(), mime = tipo(new Uint8Array(a, 0, Math.min(16, a.byteLength)));
    if (!mime) throw new Err(400, "Solo se aceptan fotos JPG, PNG o WebP.");
    /* Safari no sabe crear webp: manda PNG para no perder la transparencia y aquí se convierte */
    if (mime === "image/png" && (env.FOTOS || env.FOTOS_URL)) { a = await (await fotos(env, "q=88&lado=1400", a)).arrayBuffer(); mime = "image/webp"; }
    if (a.byteLength > MAX_FOTO) throw new Err(413, "La foto pesa demasiado.");
    st.push(env.DB.prepare("INSERT INTO images(id,size,mime,data,created_by,created_at) VALUES(?,?,?,?,?,?)").bind(iid, s, mime, a, ses.user.email, t));
  }
  await env.DB.batch(st);
  return { url: `/img/${iid}.webp` };
}
/* cambio rápido desde el inventario: precio y stock de un tono */
async function rapido(env, ses, vid, d) {
  const v = await env.DB.prepare("SELECT v.*,p.id pid FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND p.deleted_at IS NULL").bind(vid).first();
  if (!v) throw new Err(404, "Ese tono ya no existe.");
  const st = [], log = []; let toca = false;
  if ("stock" in d) {
    const n = int(d.stock, 0, 100000, "Stock"), antes = int(d.stock0, 0, 100000, "Stock");
    if (v.stock !== antes) throw new Err(409, `El stock de ${v.name} cambió a ${v.stock} mientras lo editabas. Revisa y vuelve a escribirlo.`, { stock: v.stock, apartado: v.reserved });
    if (n < v.reserved) throw new Err(409, `${v.name} tiene ${v.reserved} apartados en pedidos: el stock no puede ser menor.`, { stock: v.stock, apartado: v.reserved });
    if (n !== v.stock) { st.push(env.DB.prepare("UPDATE variants SET stock=? WHERE id=? AND stock=?").bind(n, vid, v.stock)); log.push(`stock ${v.stock}→${n}`); }
  }
  if ("precio" in d) {
    const c = cents(d.precio, "Precio"); if (c === 0) throw new Err(400, 'El precio no puede ser 0. Déjalo vacío para "precio por WhatsApp".');
    if (c !== v.price_cents) { st.push(env.DB.prepare("UPDATE variants SET price_cents=? WHERE id=?").bind(c, vid), env.DB.prepare("UPDATE products SET updated_at=MAX(?,updated_at+1) WHERE id=?").bind(now(), v.pid)); log.push(`precio ${usd(v.price_cents)}→${usd(c)}`); toca = true; }
  }
  if (st.length) await env.DB.batch([...st, audit(env, ses, "cambió inventario", v.sku + " " + v.name, log.join(", ")), ...(toca ? [sucio(env)] : [])]);
  const x = await env.DB.prepare("SELECT stock,reserved,price_cents FROM variants WHERE id=?").bind(vid).first();
  return { stock: x.stock, apartado: x.reserved, precio: usd(x.price_cents) };
}

const TXT = (v, m, n) => text(v, m, n);
async function guardarAjustes(env, ses, b) {
  const st = [], num = (v, max, n) => { if (v === null || v === "" || v === undefined) return null; if (typeof v !== "number" || !isFinite(v) || v < 0 || v > max) throw new Err(400, `${n}: número inválido.`); return v; };
  if ("whatsapp" in b) { const w = TXT(b.whatsapp, 20, "WhatsApp").replace(/\D/g, ""); if (w && !/^\d{10,15}$/.test(w)) throw new Err(400, "WhatsApp: escríbelo con código de país, ej. 58 414 000 0000."); st.push(setSetting(env, "whatsapp", w)); }
  if ("tasa_bcv" in b) { st.push(setSetting(env, "tasa_bcv", num(b.tasa_bcv, 1e7, "Tasa BCV") || null), setSetting(env, "tasa_fecha", b.tasa_bcv ? new Date(now() - 4 * 36e5).toISOString().slice(0, 10).split("-").reverse().join("/") : "")); }
  if ("delivery" in b) {
    const d = b.delivery || {}, o = { modo: d.modo === "distancia" ? "distancia" : "zona", base: num(d.base, 500, "Tarifa base"), por_km: num(d.por_km, 100, "Precio por km"), minimo: num(d.minimo, 500, "Mínimo"), max_km: num(d.max_km, 1000, "Distancia máxima"), gratis_desde: num(d.gratis_desde, 10000, "Gratis desde") || null, origen: null };
    if (d.origen && typeof d.origen.lat === "number" && typeof d.origen.lng === "number" && Math.abs(d.origen.lat) <= 90 && Math.abs(d.origen.lng) <= 180) o.origen = { lat: d.origen.lat, lng: d.origen.lng };
    if (o.modo === "distancia" && (!o.origen || o.por_km == null)) throw new Err(400, "Para calcular por distancia faltan el punto de salida y el precio por km.");
    st.push(setSetting(env, "delivery", o));
  }
  if (!st.length) throw new Err(400, "Nada que guardar.");
  await env.DB.batch([...st, audit(env, ses, "cambió ajustes", "", Object.keys(b).join(", ")), sucio(env)]);
}

export async function admin(req, env, ses, path) {
  if (ses && ses.caduco) throw new Err(401, "Por seguridad, entra otra vez con Google.");
  if (!ses || !ses.role) throw new Err(ses ? 403 : 401, "No tienes acceso al panel.");
  const m = req.method, [a, b, c] = path, url = new URL(req.url), r = m + " " + a + (b ? "/:" : "") + (c ? "/" + c : "");
  const owner = () => { if (ses.role !== "owner") throw new Err(403, "Solo los dueños pueden hacer esto."); };
  const q = (url.searchParams.get("q") || "").slice(0, 60).trim(), like = "%" + q.replace(/[%_\\]/g, "\\$&") + "%";
  const ok = (d) => json({ ok: true, ...d });
  switch (r) {
    case "GET resumen": {
      await vencer(env);
      const s = await settings(env), x = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM orders WHERE status='nuevo') nuevos,(SELECT COUNT(*) FROM orders WHERE status IN ('confirmado','pagado','en_camino')) curso,(SELECT COUNT(*) FROM users) clientas,(SELECT COUNT(*) FROM orders WHERE status='entregado' AND updated_at>?1) ventas,(SELECT COALESCE(SUM(subtotal_cents),0) FROM orders WHERE status='entregado' AND updated_at>?1) vendido`).bind(now() - 30 * 864e5).first();
      return json({ ...x, vendido: usd(x.vendido), email: ses.user.email, nombre: ses.user.first_name, rol: ses.role, whatsapp: !!s.whatsapp, delivery: !!(s.delivery && s.delivery.modo === "distancia") || !!(await env.DB.prepare("SELECT 1 FROM zones WHERE active=1 AND fee_cents IS NOT NULL").first()), pendiente: (s.cambio_at || 0) > (s.publicado_at || 0), publicado_at: s.publicado_at || null });
    }
    case "GET catalogo": {
      const [p, v, br, ca] = await env.DB.batch([env.DB.prepare("SELECT p.*,b.name brand FROM products p JOIN brands b ON b.id=p.brand_id ORDER BY p.sort,p.id"), env.DB.prepare("SELECT v.*,(SELECT COALESCE(SUM(i.qty),0) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.sku=v.sku AND o.status='entregado') vendidos FROM variants v ORDER BY v.product_id,v.sort,v.id"), env.DB.prepare("SELECT b.*,(SELECT COUNT(*) FROM products WHERE brand_id=b.id) n FROM brands b ORDER BY name COLLATE NOCASE"), env.DB.prepare("SELECT c.*,(SELECT COUNT(*) FROM products WHERE category=c.slug) n FROM categories c ORDER BY sort,name")]);
      const by = {};
      for (const x of v.results) (by[x.product_id] ||= []).push({ id: x.id, sku: x.sku, nombre: x.name, hex: x.hex, precio: usd(x.price_cents), stock: x.stock, apartado: x.reserved, vendidos: x.vendidos, fotos: parse(x.photos, []), video: !!x.video });
      return json({ productos: p.results.map((x) => ({ id: x.id, slug: x.slug, marca: x.brand, categoria: x.category, subcategoria: x.subcategory, producto: x.name, descripcion: x.description, como_se_usa: x.how_to, tip_bela: x.tip, destacado: !!x.featured, activo: !!x.active, papelera: !!x.deleted_at, version: x.updated_at, variantes: by[x.id] || [] })), marcas: br.results, categorias: ca.results });
    }
    case "POST producto": return ok(await crear(env, ses, await body(req)));
    case "PUT producto/:": return ok(await editar(env, ses, id(b), await body(req)));
    case "PATCH producto/:": {
      const d = await body(req), p = await env.DB.prepare("SELECT name,active,featured FROM products WHERE id=? AND deleted_at IS NULL").bind(id(b)).first();
      if (!p) throw new Err(404, "Ese producto no existe.");
      const ac = "activo" in d ? bool(d.activo) : p.active, de = "destacado" in d ? bool(d.destacado) : p.featured;
      await env.DB.batch([env.DB.prepare("UPDATE products SET active=?,featured=?,updated_at=MAX(?,updated_at+1) WHERE id=?").bind(ac, de, now(), id(b)), audit(env, ses, "editó producto", p.name, [ac !== p.active ? (ac ? "visible" : "oculto") : "", de !== p.featured ? (de ? "destacado" : "sin destacar") : ""].filter(Boolean).join(", ")), sucio(env)]);
      return ok({ version: (await env.DB.prepare("SELECT updated_at FROM products WHERE id=?").bind(id(b)).first()).updated_at });
    }
    case "PATCH variante/:": return ok(await rapido(env, ses, id(b), await body(req)));
    case "DELETE producto/:": case "POST producto/:/restaurar": {
      const p = await env.DB.prepare("SELECT name,(SELECT COALESCE(SUM(reserved),0) FROM variants WHERE product_id=products.id) r FROM products WHERE id=?").bind(id(b)).first();
      if (!p) throw new Err(404, "Ese producto no existe.");
      if (m === "DELETE" && p.r > 0) throw new Err(409, "Está apartado en un pedido. Entrega o cancela ese pedido primero.");
      await env.DB.batch([env.DB.prepare("UPDATE products SET deleted_at=?,updated_at=updated_at+1 WHERE id=?").bind(m === "DELETE" ? now() : null, id(b)), audit(env, ses, m === "DELETE" ? "mandó a la papelera" : "restauró producto", p.name), sucio(env)]);
      return ok();
    }
    case "POST stock": {
      const d = await body(req), v = id(d.id), n = int(d.cambio, -1000, 1000, "Cambio");
      let x; try { x = await env.DB.prepare("UPDATE variants SET stock=stock+? WHERE id=? RETURNING name,sku,stock,reserved").bind(n, v).first(); } catch (e) { if (/CHECK/i.test(e.message)) throw new Err(409, "No puede bajar más: lo que queda está apartado en pedidos."); throw e; }
      if (!x) throw new Err(404, "Ese tono no existe.");
      await env.DB.batch([audit(env, ses, "cambió stock", x.sku + " " + x.name, `${x.stock - n}→${x.stock}`)]);
      return ok({ stock: x.stock, apartado: x.reserved });
    }
    case "POST foto": return ok(await subir(req, env, ses));
    case "POST foto/:": if (b !== "recortar" && b !== "abrir") break; return await preparar(req, env, ses, b === "recortar");
    case "POST marca": { const n = text((await body(req)).nombre, 60, "Marca", 1); try { await env.DB.batch([env.DB.prepare("INSERT INTO brands(name) VALUES(?)").bind(n), audit(env, ses, "creó marca", n)]); } catch (e) { dup(e, "Esa marca ya existe."); } return ok(); }
    case "POST categoria/:/productos": {
      const d = await body(req), k = await env.DB.prepare("SELECT name FROM categories WHERE slug=?").bind(b).first();
      if (!k) throw new Err(404, "Esa categoría no existe.");
      if (!Array.isArray(d.ids) || !d.ids.length || d.ids.length > 90) throw new Err(400, "Elige al menos un producto.");
      const ids = d.ids.map(id), m2 = ids.map(() => "?").join(",");
      await env.DB.batch([env.DB.prepare(`UPDATE products SET category=?,updated_at=MAX(?,updated_at+1) WHERE id IN (${m2}) AND deleted_at IS NULL`).bind(b, now(), ...ids), audit(env, ses, "movió productos a " + k.name, "", ids.length + (ids.length === 1 ? " producto" : " productos")), sucio(env)]);
      return ok();
    }
    case "PUT marca/:": { const n = text((await body(req)).nombre, 60, "Marca", 1); try { await env.DB.batch([env.DB.prepare("UPDATE brands SET name=? WHERE id=?").bind(n, id(b)), audit(env, ses, "editó marca", n), sucio(env)]); } catch (e) { dup(e, "Ya existe una marca con ese nombre."); } return ok(); }
    case "DELETE marca/:": try { await env.DB.batch([env.DB.prepare("DELETE FROM brands WHERE id=?").bind(id(b)), audit(env, ses, "borró marca", b)]); } catch (e) { dup(e); } return ok();
    case "POST categoria": case "PUT categoria/:": {
      const d = await body(req), n = text(d.nombre, 40, "Nombre", 2), s = m === "POST" ? slugify(n) : b;
      if (!s) throw new Err(400, "Nombre inválido.");
      const f = [n, text(d.titulo, 90, "Título") || n, text(d.intro, 250, "Descripción"), text(d.kw, 200, "Palabras de búsqueda")];
      try { await env.DB.batch([m === "POST" ? env.DB.prepare("INSERT INTO categories(name,title,intro,keywords,slug,sort) VALUES(?,?,?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories))").bind(...f, s) : env.DB.prepare("UPDATE categories SET name=?,title=?,intro=?,keywords=? WHERE slug=?").bind(...f, s), audit(env, ses, m === "POST" ? "creó categoría" : "editó categoría", n), sucio(env)]); } catch (e) { dup(e, "Ya existe esa categoría."); }
      return ok({ slug: s });
    }
    case "DELETE categoria/:": try { await env.DB.batch([env.DB.prepare("DELETE FROM categories WHERE slug=?").bind(b), audit(env, ses, "borró categoría", b), sucio(env)]); } catch (e) { dup(e); } return ok();
    case "GET pedidos": {
      await vencer(env);
      const e = url.searchParams.get("estado"), w = [], args = [];
      if (e === "abiertos") w.push("o.status IN ('nuevo','confirmado','pagado','en_camino')"); else if (ESTADOS.includes(e)) { w.push("o.status=?"); args.push(e); }
      if (q) { w.push("(o.code LIKE ? ESCAPE '\\' OR o.name LIKE ? ESCAPE '\\' OR o.phone LIKE ? ESCAPE '\\')"); args.push(like, like, like); }
      const { results } = await env.DB.prepare(`SELECT o.*,u.email FROM orders o LEFT JOIN users u ON u.id=o.user_id ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY o.created_at DESC LIMIT 80`).bind(...args).all(), it = await itemsDe(env, results.map((x) => x.id));
      return json({ pedidos: results.map((o) => ({ id: o.id, codigo: o.code, nombre: o.name, telefono: o.phone, correo: o.email || "", entrega: o.delivery, zona: o.zone, ciudad: o.city, estado_ve: o.state, lat: o.lat, lng: o.lng, referencia: o.address_ref, pago: o.payment, subtotal: usd(o.subtotal_cents), delivery: usd(o.fee_cents), estado: o.status, nota: o.note, nota_interna: o.internal_note, creado: o.created_at, items: it[o.id] || [] })) });
    }
    case "PATCH pedido/:": {
      const d = await body(req), pid = id(b);
      if ("estado" in d) await estado(env, ses, pid, d.estado);
      if ("delivery" in d || "nota_interna" in d) {
        const o = await env.DB.prepare("SELECT code,fee_cents,internal_note FROM orders WHERE id=?").bind(pid).first();
        if (!o) throw new Err(404, "Ese pedido no existe.");
        await env.DB.batch([env.DB.prepare("UPDATE orders SET fee_cents=?,internal_note=?,updated_at=? WHERE id=?").bind("delivery" in d ? cents(d.delivery, "Delivery") : o.fee_cents, "nota_interna" in d ? text(d.nota_interna, 1000, "Nota") : o.internal_note, now(), pid), audit(env, ses, "editó pedido", o.code)]);
      }
      return ok();
    }
    case "GET clientas": {
      const { results } = await env.DB.prepare(`SELECT u.*,z.name zone,(SELECT COUNT(*) FROM orders WHERE user_id=u.id AND status='entregado') compras,(SELECT COALESCE(SUM(subtotal_cents),0) FROM orders WHERE user_id=u.id AND status='entregado') total FROM users u LEFT JOIN zones z ON z.id=u.zone_id ${q ? "WHERE u.email LIKE ?1 ESCAPE '\\' OR u.first_name||' '||u.last_name LIKE ?1 ESCAPE '\\' OR u.phone LIKE ?1 ESCAPE '\\'" : ""} ORDER BY u.created_at DESC LIMIT 200`).bind(...(q ? [like] : [])).all();
      return json({ clientas: results.map((u) => ({ id: u.id, nombre: (u.first_name + " " + u.last_name).trim(), correo: u.email, telefono: u.phone, genero: u.gender, cumple: u.birthdate, zona: u.zone || "", referencia: u.address_ref, promos: !!u.marketing, compras: u.compras, total: usd(u.total), creada: u.created_at })) });
    }
    case "GET ajustes": { const s = await settings(env), z = await env.DB.prepare("SELECT * FROM zones ORDER BY sort,id").all(); return json({ whatsapp: s.whatsapp || "", tasa_bcv: s.tasa_bcv || null, tasa_fecha: s.tasa_fecha || "", delivery: s.delivery || { modo: "zona" }, zonas: z.results.map((x) => ({ id: x.id, nombre: x.name, tarifa: usd(x.fee_cents), activa: !!x.active })) }); }
    case "PUT ajustes": await guardarAjustes(env, ses, await body(req)); return ok();
    case "POST zona": case "PUT zona/:": {
      const d = await body(req), f = [text(d.nombre, 60, "Zona", 2), cents(d.tarifa, "Tarifa", 500), bool(d.activa !== false)];
      try { await env.DB.batch([m === "POST" ? env.DB.prepare("INSERT INTO zones(name,fee_cents,active,sort) VALUES(?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM zones))").bind(...f) : env.DB.prepare("UPDATE zones SET name=?,fee_cents=?,active=? WHERE id=?").bind(...f, id(b)), audit(env, ses, m === "POST" ? "creó zona" : "editó zona", f[0]), sucio(env)]); } catch (e) { dup(e, "Ya existe esa zona."); }
      return ok();
    }
    case "DELETE zona/:": await env.DB.batch([env.DB.prepare("DELETE FROM zones WHERE id=?").bind(id(b)), audit(env, ses, "borró zona", b), sucio(env)]); return ok();
    case "GET equipo": { owner(); const { results } = await env.DB.prepare("SELECT s.email,s.role,s.created_at,(SELECT MAX(last_login) FROM users WHERE email=s.email) ultimo FROM staff s ORDER BY s.created_at").all(); const i = await env.DB.prepare("SELECT email,COUNT(*) n,MAX(at) ultimo FROM audit WHERE action='quiso entrar al panel sin permiso' GROUP BY email ORDER BY ultimo DESC LIMIT 20").all(); return json({ equipo: results, yo: ses.user.email, intentos: i.results }); }
    case "POST equipo": {
      owner(); const d = await body(req), e = text(d.correo, 120, "Correo", 5).toLowerCase();
      if (!/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/.test(e)) throw new Err(400, "Ese correo no es válido.");
      if (d.rol !== "owner" && d.rol !== "staff") throw new Err(400, "Elige un rol.");
      if (e === ses.user.email) throw new Err(409, "No puedes cambiar tu propio acceso.");
      await env.DB.batch([env.DB.prepare("INSERT INTO staff(email,role,added_by,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role").bind(e, d.rol, ses.user.email, now()), audit(env, ses, "dio acceso: " + d.rol, e)]);
      return ok();
    }
    case "DELETE equipo/:": {
      owner(); const e = decodeURIComponent(b).toLowerCase();
      if (e === ses.user.email) throw new Err(409, "No puedes quitarte tu propio acceso.");
      await env.DB.batch([env.DB.prepare("DELETE FROM staff WHERE email=?").bind(e), env.DB.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email=?)").bind(e), audit(env, ses, "quitó acceso", e)]);
      return ok();
    }
    case "GET bitacora": { owner(); const { results } = await env.DB.prepare("SELECT at,email,action,entity,detail FROM audit ORDER BY id DESC LIMIT 200").all(); return json({ bitacora: results }); }
    case "POST publicar": {
      if (!env.DEPLOY_HOOK) throw new Err(503, "Todavía no está conectada la publicación.");
      const s = await settings(env);
      if (now() - (s.publicado_at || 0) < 60000) throw new Err(429, "Acabas de publicar. Espera un minuto.");
      const t = now(), h = await fetch(env.DEPLOY_HOOK, { method: "POST" });
      if (!h.ok) throw new Err(502, "Cloudflare no aceptó la publicación. Intenta en un momento.");
      await env.DB.batch([setSetting(env, "publicado_at", t), audit(env, ses, "publicó la tienda")]);
      return ok();
    }
  }
  throw new Err(404, "No existe.");
}
