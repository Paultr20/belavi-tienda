import { Err, text, int, phone, usd, now, limit, settings, audit } from "./util.js";
export const PAGOS = ["Pago Móvil", "Zelle", "USDT"], VENCE = 48 * 36e5;
export const ESTADOS = ["nuevo", "confirmado", "pagado", "en_camino", "entregado", "cancelado"];

/* línea recta × 1,3 ≈ distancia por calle */
export const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)) * 1.3; };
export function punto(b) {
  if (b.lat == null || b.lng == null) return null;
  const { lat, lng } = b;
  if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Err(400, "Ubicación inválida.");
  return { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
}
/* costo del delivery en centavos; null = se acuerda por chat */
export function tarifa(cfg, zona, pt, subtotal) {
  const d = cfg.delivery || {};
  if (d.gratis_desde && subtotal >= d.gratis_desde * 100) return { fee: 0 };
  if (d.modo === "distancia" && pt && d.origen && d.por_km != null) {
    const k = km(d.origen, pt);
    if (d.max_km && k > d.max_km) return { fee: null, km: +k.toFixed(1), lejos: true };
    return { fee: Math.round(Math.max(d.minimo || 0, (d.base || 0) + d.por_km * k) * 2) * 50, km: +k.toFixed(1) };
  }
  return { fee: zona && zona.fee_cents != null ? zona.fee_cents : null };
}
/* libera lo apartado por pedidos que nadie confirmó en 48 horas */
export async function vencer(env) {
  const c = now() - VENCE, w = "o.status='nuevo' AND o.created_at<?1";
  await env.DB.batch([
    env.DB.prepare(`UPDATE variants SET reserved=reserved-(SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.variant_id=variants.id AND ${w}) WHERE id IN (SELECT i.variant_id FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.variant_id IS NOT NULL AND ${w})`).bind(c),
    env.DB.prepare("UPDATE orders SET status='cancelado', internal_note=trim(internal_note||' (vencido a las 48 h)'), updated_at=?2 WHERE status='nuevo' AND created_at<?1").bind(c, now()),
  ]);
}
const zonaPor = (env, n) => env.DB.prepare("SELECT * FROM zones WHERE name=? AND active=1").bind(n).first();

export async function cotizar(env, b) {
  const cfg = await settings(env), z = await zonaPor(env, text(b.zona, 80, "Zona")), sub = typeof b.subtotal === "number" && b.subtotal > 0 ? Math.round(b.subtotal * 100) : 0;
  const r = tarifa(cfg, z, punto(b), sub);
  return { delivery: usd(r.fee), km: r.km ?? null, lejos: !!r.lejos };
}

export async function crear(env, ses, b, ip) {
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 40) throw new Err(400, "Tu pedido está vacío.");
  const want = new Map();
  for (const i of b.items) { const sku = text(i && i.sku, 40, "Producto", 1); want.set(sku, (want.get(sku) || 0) + int(i.q, 1, 50, "Cantidad")); }
  const name = text(b.nombre, 80, "Nombre", 2), tel = phone(b.telefono), pago = PAGOS.includes(b.pago) ? b.pago : null;
  if (!pago) throw new Err(400, "Elige cómo pagas.");
  if (b.entrega !== "delivery" && b.entrega !== "envio") throw new Err(400, "Elige cómo lo recibes.");
  const del = b.entrega === "delivery", z = del ? await zonaPor(env, text(b.zona, 80, "Zona", 1)) : null;
  if (del && !z) throw new Err(400, "Elige una zona de entrega.");
  const city = del ? "" : text(b.ciudad, 60, "Ciudad", 2), state = del ? "" : text(b.estado, 40, "Estado", 2);
  const ref = text(b.referencia, 200, "Punto de referencia"), note = text(b.nota, 400, "Nota"), pt = del ? punto(b) : null;
  await limit(env, "ip", ip, 10, 36e5); await limit(env, "tel", tel, 4, 36e5);
  await vencer(env);
  const skus = [...want.keys()];
  const { results } = await env.DB.prepare(`SELECT v.id,v.sku,v.name,v.price_cents,v.stock-v.reserved disp,p.name pname,b.name brand FROM variants v JOIN products p ON p.id=v.product_id JOIN brands b ON b.id=p.brand_id WHERE p.active=1 AND p.deleted_at IS NULL AND v.sku IN (${skus.map(() => "?").join(",")})`).bind(...skus).all();
  const by = new Map(results.map((r) => [r.sku, r]));
  const faltan = skus.filter((s) => !by.has(s) || by.get(s).price_cents == null || by.get(s).disp < want.get(s)).map((s) => ({ sku: s, disp: by.has(s) && by.get(s).price_cents != null ? Math.max(0, by.get(s).disp) : 0 }));
  const agotado = () => new Err(409, "Se nos acabó algo de tu pedido mientras comprabas. Lo ajustamos para que lo revises.", { faltan });
  if (faltan.length) throw agotado();
  const lines = skus.map((s) => ({ ...by.get(s), qty: want.get(s) })), subtotal = lines.reduce((a, l) => a + l.price_cents * l.qty, 0);
  const cfg = await settings(env), { fee } = del ? tarifa(cfg, z, pt, subtotal) : { fee: null }, t = now();
  const d = new Date(t - 4 * 36e5).toISOString().slice(2, 10).replace(/-/g, "");
  for (let n = 0; n < 6; n++) {
    const code = `BLV-${d}-${1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)}`;
    try {
      /* todo o nada: si a una línea no le alcanza el stock, el CHECK de la tabla tumba el lote completo */
      await env.DB.batch([
        ...lines.map((l) => env.DB.prepare("UPDATE variants SET reserved=reserved+? WHERE id=?").bind(l.qty, l.id)),
        env.DB.prepare("INSERT INTO orders(code,user_id,name,phone,delivery,zone,city,state,lat,lng,address_ref,payment,subtotal_cents,fee_cents,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(code, ses ? ses.user.id : null, name, tel, b.entrega, z ? z.name : "", city, state, pt ? pt.lat : null, pt ? pt.lng : null, ref, pago, subtotal, fee, note, t, t),
        ...lines.map((l) => env.DB.prepare("INSERT INTO order_items(order_id,variant_id,sku,title,variant,price_cents,qty) VALUES((SELECT id FROM orders WHERE code=?),?,?,?,?,?,?)").bind(code, l.id, l.sku, l.brand + " " + l.pname, l.name, l.price_cents, l.qty)),
      ]);
      return { codigo: code, subtotal: usd(subtotal), delivery: usd(fee), total: usd(subtotal + (fee || 0)), items: lines.map((l) => ({ sku: l.sku, titulo: l.brand + " " + l.pname, tono: l.name, precio: usd(l.price_cents), q: l.qty })) };
    } catch (e) {
      if (/UNIQUE/i.test(e.message)) continue;
      if (/CHECK/i.test(e.message)) throw agotado();
      throw e;
    }
  }
  throw new Err(503, "No pudimos guardar tu pedido. Intenta de nuevo.");
}

export async function estado(env, ses, id, nuevo) {
  if (!ESTADOS.includes(nuevo)) throw new Err(400, "Estado inválido.");
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first();
  if (!o) throw new Err(404, "Ese pedido no existe.");
  if (o.status === nuevo) return;
  if (o.status === "entregado" || o.status === "cancelado") throw new Err(409, "Un pedido entregado o cancelado ya no se cambia.");
  const same = "EXISTS(SELECT 1 FROM orders WHERE id=?1 AND status=?2)", q = "(SELECT SUM(qty) FROM order_items WHERE order_id=?1 AND variant_id=variants.id)", inn = "id IN (SELECT variant_id FROM order_items WHERE order_id=?1 AND variant_id IS NOT NULL)";
  const st = [];
  if (nuevo === "entregado") st.push(env.DB.prepare(`UPDATE variants SET stock=stock-${q}, reserved=reserved-${q} WHERE ${inn} AND ${same}`).bind(id, o.status));
  if (nuevo === "cancelado") st.push(env.DB.prepare(`UPDATE variants SET reserved=reserved-${q} WHERE ${inn} AND ${same}`).bind(id, o.status));
  st.push(env.DB.prepare("UPDATE orders SET status=?3, updated_at=?4 WHERE id=?1 AND status=?2").bind(id, o.status, nuevo, now()), audit(env, ses, "pedido: " + o.status + " → " + nuevo, o.code));
  await env.DB.batch(st);
}
export const itemsDe = async (env, ids) => {
  if (!ids.length) return {};
  const { results } = await env.DB.prepare(`SELECT * FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`).bind(...ids).all(), o = {};
  for (const r of results) (o[r.order_id] ||= []).push({ sku: r.sku, titulo: r.title, tono: r.variant, precio: usd(r.price_cents), q: r.qty });
  return o;
};
