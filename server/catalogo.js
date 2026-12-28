import { usd, settings } from "./util.js";
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
export const mid = (f) => (f && f.endsWith(".webp") ? f.slice(0, -5) + "-m.webp" : f || "");

/* Solo lo público: nada de reservas, notas ni datos internos. "stock" ya descuenta lo apartado en pedidos. */
export async function publico(env) {
  const [p, v, c, z] = await env.DB.batch([
    env.DB.prepare("SELECT p.*, b.name brand FROM products p JOIN brands b ON b.id=p.brand_id WHERE p.active=1 AND p.deleted_at IS NULL ORDER BY p.sort,p.id"),
    env.DB.prepare("SELECT v.* FROM variants v JOIN products p ON p.id=v.product_id WHERE p.active=1 AND p.deleted_at IS NULL ORDER BY v.product_id,v.sort,v.id"),
    env.DB.prepare("SELECT * FROM categories ORDER BY sort,name"),
    env.DB.prepare("SELECT name,fee_cents FROM zones WHERE active=1 ORDER BY sort,id"),
  ]);
  const by = {}, s = await settings(env);
  for (const x of v.results) (by[x.product_id] ||= []).push({ nombre: x.name, sku: x.sku, precio: usd(x.price_cents), stock: x.stock - x.reserved, hex: x.hex, fotos: parse(x.photos, []), video: parse(x.video, null) });
  const d = s.delivery || {};
  return {
    cfg: { whatsapp: s.whatsapp || "", tasa_bcv: s.tasa_bcv || null, tasa_fecha: s.tasa_fecha || "", zonas_delivery: z.results.map((x) => ({ nombre: x.name, tarifa_usd: usd(x.fee_cents) })), delivery_modo: d.modo || "zona", gratis_desde: d.gratis_desde || null },
    categorias: c.results.map((x) => ({ slug: x.slug, nombre: x.name, titulo: x.title, intro: x.intro, kw: x.keywords })),
    productos: p.results.filter((x) => by[x.id]).map((x) => ({ slug: x.slug, marca: x.brand, categoria: x.category, subcategoria: x.subcategory, producto: x.name, descripcion: x.description, como_se_usa: x.how_to, tip_bela: x.tip, destacado: !!x.featured, variantes: by[x.id] })),
  };
}
/* versión liviana para el navegador: buscador, carrito, precios y stock en vivo */
export function vivo(d) {
  const kw = Object.fromEntries(d.categorias.map((c) => [c.slug, c.kw]));
  return { wa: d.cfg.whatsapp, tasa: d.cfg.tasa_bcv, zonas: d.cfg.zonas_delivery, modo: d.cfg.delivery_modo, gratis: d.cfg.gratis_desde,
    p: d.productos.map((p) => ({ slug: p.slug, marca: p.marca, producto: p.producto, cat: p.categoria, sub: p.subcategoria, kw: kw[p.categoria] || "", v: p.variantes.map((v) => ({ n: v.nombre, p: v.precio, s: v.stock, h: v.hex, sku: v.sku, i: mid(v.fotos[0]) })) })) };
}
