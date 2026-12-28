/* Belavi — panel. Sin dependencias. Los permisos los decide el servidor en cada llamada; aquí solo se dibuja. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var usd = function (n) { return n == null ? "—" : "$" + Number(n).toFixed(2); };
  var num = function (v) { v = String(v).trim().replace(",", "."); return v === "" ? null : Number(v); };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
  var dia = function (c) { var p = c.split("-").slice(-2); return +p[1] + " de " + ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][p[0] - 1]; };
  var fecha = function (t) { return new Date(t).toLocaleString("es-VE", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };
  var img = function (f, s) { return !f ? "" : (f[0] === "/" ? f : "/" + f).replace(/\.webp$/, s ? "-" + s + ".webp" : ".webp"); };
  var app = $("#app"), YO = {}, CAT = null, ED = null, main;
  var EST = { nuevo: "Nuevo", confirmado: "Confirmado", pagado: "Pagado", en_camino: "En camino", entregado: "Entregado", cancelado: "Cancelado" };
  var SIG = { nuevo: "confirmado", confirmado: "pagado", pagado: "en_camino", en_camino: "entregado" };
  var ACC = { confirmado: "Confirmar", pagado: "Marcar pagado", en_camino: "Marcar en camino", entregado: "Marcar entregado" };

  function api(m, u, d) {
    var o = { method: m, headers: {} };
    if (d instanceof FormData) o.body = d; else if (d) { o.headers["content-type"] = "application/json"; o.body = JSON.stringify(d); }
    return fetch("/api/admin/" + u, o).then(function (r) {
      if (r.status === 401) { location.href = "/admin/"; throw new Error("Tu sesión se venció."); }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "No pudimos conectarnos. Intenta de nuevo."); return j; });
    }, function () { throw new Error("Sin conexión. Revisa tu internet."); });
  }
  function aviso(t, mal, deshacer) {
    var a = document.createElement("div"); a.className = "aviso" + (mal ? " mal" : ""); a.textContent = t;
    if (deshacer) { var b = document.createElement("button"); b.type = "button"; b.textContent = "Deshacer"; b.onclick = function () { a.remove(); deshacer(); }; a.appendChild(b); }
    $("#avisos").replaceChildren(a); setTimeout(function () { a.remove(); }, mal || deshacer ? 6500 : 2600);
  }
  var malo = function (e) { aviso(e.message, true); };
  function ocupado(b, p) { if (!b) return p; var t = b.innerHTML, v = function () { b.disabled = false; b.innerHTML = t; }; b.disabled = true; return p.then(function (x) { v(); return x; }, function (e) { v(); throw e; }); }
  /* confirmación en dos toques, sin ventanas del navegador */
  function seguro(b, t) { if (b.dataset.ok) return true; var a = b.textContent; b.dataset.ok = "1"; b.textContent = t || "Toca otra vez para confirmar"; setTimeout(function () { delete b.dataset.ok; b.textContent = a; }, 4500); return false; }

  /* ---------- armazón ---------- */
  var IC = {
    inicio: "M4 11l8-7 8 7v9h-5.500v-5.500h-5V20H4z", pedidos: "M5 8h14l-1.200 11.200a2 2 0 0 1-2 1.800H8.200a2 2 0 0 1-2-1.800L5 8zM9 8V6.500a3 3 0 0 1 6 0V8", productos: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", inventario: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10",
    clientas: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c1-4 4-6 7.500-6s6.500 2 7.500 6", equipo: "M12 3l7.500 3v5.500c0 4.500-3.200 7.800-7.500 9.500-4.300-1.700-7.500-5-7.500-9.500V6zM9 12l2.200 2.200L15.200 10", ajustes: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.500 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", categorias: "M4 4h7.500L20 12.500 12.500 20 4 11.500zM8 8h.01", bitacora: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2", mas: "M5 12h.01M12 12h.01M19 12h.01",
    tienda: "M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0A2.700 2.700 0 0 0 20 9M9.500 20v-5.500h5V20"
  };
  var ico = function (n, t) { return '<svg viewBox="0 0 24 24" width="' + (t || 22) + '" height="' + (t || 22) + '" fill="none" stroke="currentColor" stroke-width="' + (n === "mas" ? 4 : 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[n] + '"/></svg>'; };
  /* [vista, nombre, sale en la barra del teléfono, solo dueño] */
  var NAV = [["inicio", "Inicio", 1], ["pedidos", "Pedidos", 1], ["productos", "Productos", 1], ["inventario", "Inventario", 1], ["clientas", "Clientas"], ["ajustes", "Delivery y WhatsApp"], ["categorias", "Categorías y marcas"], ["equipo", "Administradores", 0, 1], ["bitacora", "Historial", 0, 1]];
  var veo = function (n) { return !n[3] || YO.rol === "owner"; };
  function armar() {
    app.innerHTML = '<header class="top"><a href="#inicio" class="marca" aria-label="Inicio del panel"><img src="/brand/imagotipo-fuscia.svg" alt="Belavi" width="101" height="30"><span>Panel</span></a><div class="acc"><span id="pub"></span><a class="btn blanco" href="/">' + ico("tienda", 20) + '<span>Ver<i> la</i> tienda</span></a></div></header>' +
      '<nav class="nav" aria-label="Panel">' + NAV.filter(veo).map(function (n) { return '<a href="#' + n[0] + '" data-n="' + n[0] + '"' + (n[2] ? "" : ' class="esc"') + ">" + ico(n[0]) + "<span>" + n[1] + '</span><i class="glob" hidden></i></a>'; }).join("") + '<a href="#mas" data-n="mas" class="mov">' + ico("mas") + '<span>Más</span></a><p class="quien esc">' + esc(YO.email) + '<button class="link" data-a="salir">Cerrar sesión</button></p></nav><main id="main" tabindex="-1"></main>';
    main = $("#main");
  }
  function resumen() {
    return api("GET", "resumen").then(function (r) {
      YO = r; if (!main) armar();
      var g = $('[data-n="pedidos"] .glob'); g.hidden = !r.nuevos; g.textContent = r.nuevos;
      $("#pub").innerHTML = r.pendiente ? '<button class="btn" data-a="publicar" title="Fotos, textos y productos nuevos salen en la tienda al publicar. El stock y los precios se ven al momento.">Publicar<i>cambios</i></button>' : "";
    });
  }
  function ruta() {
    var h = location.hash.slice(1).split("/"), v = VISTAS[h[0]] ? h[0] : "inicio";
    if (h[0] === "stock") v = "inventario";
    if (ED && ED.sucio && v !== "producto") { if (!ED.salir) { aviso("Tienes cambios sin guardar en este producto. Guarda, o toca otra vez para salir sin guardar.", true); ED.salir = 1; history.replaceState(null, "", "#producto/" + (ED.id || "nuevo")); return; } }
    ED = null;
    var en = v === "producto" || v === "editar" ? "productos" : v === "categoria" ? "categorias" : v;
    $$(".nav a").forEach(function (a) { var on = a.dataset.n === en || (a.dataset.n === "mas" && $('.nav [data-n="' + en + '"].esc')); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    main.innerHTML = '<p class="cargando">Cargando…</p>'; main.className = "v-" + v; window.scrollTo(0, 0);
    Promise.resolve(VISTAS[v](h[1], h[2], h[3])).catch(function (e) { main.innerHTML = '<div class="caja vacio"><p>' + esc(e.message) + '</p><button class="btn" data-a="recargar">Intentar otra vez</button></div>'; });
  }
  var catalogo = function (f) { return CAT && !f ? Promise.resolve(CAT) : api("GET", "catalogo").then(function (c) { CAT = c; return c; }); };
  var h1 = function (t, extra) { return '<div class="cab"><h1>' + t + "</h1>" + (extra || "") + "</div>"; };
  var volver = function (a, t) { return '<a class="volver" href="#' + a + '">‹ ' + t + "</a>"; };
  var disp = function (v) { return v.stock - v.apartado; };
  var suma = function (p) { return p.variantes.reduce(function (a, v) { return a + disp(v); }, 0); };
  var fotoDe = function (p, v) { return v && v.fotos[0] || (p.variantes.filter(function (x) { return x.fotos.length; })[0] || { fotos: [] }).fotos[0] || ""; };
  var lam = function (f, s, alt) { return f ? '<img src="' + esc(img(f, s || "m")) + '" alt="' + esc(alt || "") + '" loading="lazy">' : "<em>Sin foto</em>"; };
  var vivos = function () { return CAT.productos.filter(function (p) { return !p.papelera; }); };
  var tonos = function () { var l = []; vivos().forEach(function (p) { p.variantes.forEach(function (v) { l.push({ p: p, v: v }); }); }); return l; };
  var nivel = function (v) { var d = disp(v); return d <= 0 ? ["agotado", "Agotado"] : d === 1 ? ["uno", "Queda 1"] : ["bien", d + " disponibles"]; };
  var precioP = function (p) { var x = p.variantes.map(function (v) { return v.precio; }).filter(function (n) { return n != null; }); if (!x.length) return "Sin precio"; var a = Math.min.apply(null, x), b = Math.max.apply(null, x); return a === b ? usd(a) : usd(a) + " a " + usd(b); };
  var plu = function (n, u, v) { return n + " " + (n === 1 ? u : v); };

  /* ---------- inicio ---------- */
  function inicio() {
    return Promise.all([catalogo(true), resumen()]).then(function () {
      var t = tonos(), ag = t.filter(function (x) { return disp(x.v) <= 0; }), uno = t.filter(function (x) { return disp(x.v) === 1; }), falta = [];
      if (!YO.whatsapp) falta.push(["ajustes", "Pon el WhatsApp de Belavi", "Sin él, la clienta tiene que buscar el contacto a mano para mandar su pedido."]);
      if (!YO.delivery) falta.push(["ajustes", "Pon cuánto cobras de delivery", "Mientras tanto, la tienda dice que el envío se acuerda por chat."]);
      var tile = function (h, n, x, c) { return '<a class="dato ' + (c || "") + '" href="#' + h + '"><b>' + n + "</b><span>" + x + "</span></a>"; };
      main.innerHTML = '<div class="cab"><h1>Hola' + (YO.nombre ? ", <span class=\"pill\">" + esc(YO.nombre) + "</span>" : "") + '</h1></div><div class="datos">' + tile("pedidos", YO.nuevos, YO.nuevos === 1 ? "pedido nuevo" : "pedidos nuevos", YO.nuevos ? "ya" : "") + tile("pedidos", YO.curso, "en curso") + tile("pedidos", usd(YO.vendido), "vendido en 30 días") + tile("inventario/agotado", ag.length, ag.length === 1 ? "tono agotado" : "tonos agotados", ag.length ? "ojo" : "") + "</div>" +
        (falta.length ? '<section class="caja"><h2>Para dejar la tienda lista</h2>' + falta.map(function (f) { return '<a class="paso" href="#' + f[0] + '"><span class="tx"><b>' + f[1] + "</b><small>" + f[2] + '</small></span><i aria-hidden="true">›</i></a>'; }).join("") + "</section>" : "") +
        '<section><div class="cab"><h2>Por reponer</h2><a class="link" href="#inventario">Ver todo el inventario</a></div>' + (ag.concat(uno).length ? '<div class="tira">' + ag.concat(uno).slice(0, 12).map(function (x) { var n = nivel(x.v); return '<a class="mc" href="#inventario/' + n[0] + '"><span class="pf">' + lam(fotoDe(x.p, x.v), "m") + '</span><b>' + esc(x.p.producto) + "</b><small>" + esc(x.v.nombre) + '</small><span class="est n-' + n[0] + '">' + n[1] + "</span></a>"; }).join("") + "</div>" : '<p class="ayuda">Todos los tonos tienen 2 unidades o más.</p>') + "</section>";
    });
  }

  /* ---------- pedidos ---------- */
  var FP = "abiertos", QP = "", FSKU = {};
  function pedidos() {
    return Promise.all([api("GET", "pedidos?estado=" + FP + "&q=" + encodeURIComponent(QP)), catalogo()]).then(function (z) {
      var d = z[0]; FSKU = {}; CAT.productos.forEach(function (p) { p.variantes.forEach(function (v) { FSKU[v.sku] = fotoDe(p, v); }); });
      if (!$("#lp")) main.innerHTML = h1("Pedidos") + '<div class="chips">' + [["abiertos", "Abiertos"], ["entregado", "Entregados"], ["cancelado", "Cancelados"], ["todos", "Todos"]].map(function (f) { return '<button class="chip" data-a="fp" data-f="' + f[0] + '">' + f[1] + "</button>"; }).join("") + '</div><input class="in busca" data-i="qp" type="search" placeholder="Busca por código, nombre o teléfono" aria-label="Buscar pedidos" value="' + esc(QP) + '"><div id="lp"></div>';
      $$('[data-a="fp"]').forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.f === FP); });
      $("#lp").innerHTML = d.pedidos.length ? d.pedidos.map(tarjeta).join("") : '<div class="caja vacio"><p>' + (QP ? "No encontramos pedidos con “" + esc(QP) + "”." : FP === "abiertos" ? "No hay pedidos abiertos. Cuando alguien confirme su pedido en la tienda, aparece aquí." : "Todavía no hay pedidos aquí.") + "</p></div>";
    });
  }
  function tarjeta(p) {
    var tot = p.subtotal + (p.delivery || 0), fin = p.estado === "entregado" || p.estado === "cancelado", s = SIG[p.estado];
    var wa = "https://wa.me/" + p.telefono.replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola " + p.nombre.split(" ")[0] + ", te escribimos de Belavi por tu pedido " + p.codigo + ".");
    return '<article class="caja ped" data-id="' + p.id + '"><div class="fila"><div><b class="cod">' + esc(p.codigo) + '</b><p class="sub">' + fecha(p.creado) + '</p></div><span class="est e-' + p.estado + '">' + EST[p.estado] + "</span></div>" +
      '<p class="nom">' + esc(p.nombre) + '</p><p class="sub">' + esc(p.telefono) + (p.correo ? " · " + esc(p.correo) : "") + "</p><ul class=\"its\">" + p.items.map(function (i) { return '<li><span class="pf">' + lam(FSKU[i.sku], "m") + "</span><span>" + i.q + "× " + esc(i.titulo) + " <em>" + esc(i.tono) + "</em></span><span>" + usd(i.precio * i.q) + "</span></li>"; }).join("") + "</ul>" +
      '<dl><dt>Entrega</dt><dd>' + (p.entrega === "delivery" ? "Delivery, " + esc(p.zona) : "Encomienda a " + esc(p.ciudad) + ", " + esc(p.estado_ve)) + (p.referencia ? "<br>" + esc(p.referencia) : "") + (p.lat != null ? '<br><a href="https://maps.google.com/?q=' + p.lat + "," + p.lng + '" target="_blank" rel="noopener">Ver ubicación</a>' : "") + "</dd><dt>Pago</dt><dd>" + esc(p.pago) + "</dd>" + (p.nota ? "<dt>Nota</dt><dd>" + esc(p.nota) + "</dd>" : "") + "</dl>" +
      '<div class="fila tot"><label>Envío $ <input class="in corto" data-c="delivery" inputmode="decimal" value="' + (p.delivery == null ? "" : p.delivery) + '" placeholder="por chat"' + (fin ? " disabled" : "") + '></label><p>Total <b>' + usd(tot) + "</b></p></div>" +
      '<label class="nota">Nota interna<textarea class="in" rows="2" data-c="nota_interna" maxlength="1000" placeholder="Solo la ve el equipo">' + esc(p.nota_interna) + "</textarea></label>" +
      '<div class="bots"><a class="btn wa" href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>' + (s ? '<button class="btn" data-a="est" data-e="' + s + '">' + ACC[s] + "</button>" : "") + (fin ? "" : '<button class="link peligro" data-a="est" data-e="cancelado">Cancelar pedido</button>') + "</div></article>";
  }

  /* ---------- productos ---------- */
  var QPR = "", VER = "todos", CP = "";
  var catNom = function (c) { return esc(c.name.charAt(0).toUpperCase() + c.name.slice(1)); };
  var selCat = function (val, i) { return '<select class="in" data-i="' + i + '" aria-label="Categoría"><option value="">Categorías</option>' + CAT.categorias.map(function (c) { return '<option value="' + esc(c.slug) + '"' + (c.slug === val ? " selected" : "") + ">" + catNom(c) + "</option>"; }).join("") + "</select>"; };
  function productos() {
    return catalogo(true).then(function () {
      main.innerHTML = h1("Productos", '<a class="btn" href="#producto/nuevo">Nuevo producto</a>') + '<div class="filt"><input class="in busca" data-i="qpr" type="search" placeholder="Busca un producto, marca o tono" aria-label="Buscar productos" value="' + esc(QPR) + '">' + selCat(CP, "cp") + '</div><div class="chips">' + [["todos", "Todos"], ["visible", "Visibles"], ["oculto", "Ocultos"], ["sin", "Agotados"], ["papelera", "Papelera"]].map(function (f) { return '<button class="chip" data-a="ver" data-f="' + f[0] + '">' + f[1] + "</button>"; }).join("") + '</div><div id="lpr"></div>';
      listaP();
    });
  }
  function listaP() {
    var q = norm(QPR), l = CAT.productos.filter(function (p) {
      if (VER === "papelera" ? !p.papelera : p.papelera) return false;
      if (CP && p.categoria !== CP) return false;
      if (VER === "oculto" && p.activo) return false; if (VER === "visible" && !p.activo) return false; if (VER === "sin" && suma(p) > 0) return false;
      return !q || norm([p.marca, p.producto, p.subcategoria].concat(p.variantes.map(function (v) { return v.nombre + " " + v.sku; })).join(" ")).indexOf(q) >= 0;
    });
    $$('[data-a="ver"]').forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.f === VER); });
    $("#lpr").innerHTML = l.length ? '<p class="cuenta">' + plu(l.length, "producto", "productos") + '</p><div class="grid">' + l.map(tarjetaP).join("") + "</div>" : '<div class="caja vacio"><p>' + (VER === "papelera" ? "La papelera está vacía." : "No hay productos con eso.") + "</p></div>";
  }
  function tarjetaP(p) {
    var st = suma(p), foto = '<span class="pf">' + lam(fotoDe(p), "m", p.producto) + (p.papelera || p.activo ? "" : '<span class="est oculto">Oculto</span>') + "</span>", inf = "<small>" + esc(p.marca) + "</small><b>" + esc(p.producto) + '</b><span class="precio">' + precioP(p) + '</span><span class="ton">' + p.variantes.slice(0, 7).map(function (v) { return '<i style="background:' + esc(v.hex) + '" title="' + esc(v.nombre) + '"></i>'; }).join("") + (p.variantes.length > 7 ? "<small>+" + (p.variantes.length - 7) + "</small>" : "") + '</span><span class="est n-' + (st <= 0 ? "agotado" : st === 1 ? "uno" : "bien") + '">' + (st <= 0 ? "Agotado" : plu(st, "unidad", "unidades")) + "</span>";
    return p.papelera ? '<article class="pc">' + foto + '<div class="pi">' + inf + '</div><footer><button class="btn sec" data-a="restaurar" data-id="' + p.id + '">Restaurar</button></footer></article>' :
      '<article class="pc' + (p.activo ? "" : " off") + '"><a class="pl" href="#producto/' + p.id + '">' + foto + '<div class="pi">' + inf + '</div></a><footer><label class="tog"><input type="checkbox" data-act="' + p.id + '"' + (p.activo ? " checked" : "") + "><span>Visible</span></label>" + '<a class="link" href="/producto/' + esc(p.slug) + '/">Ver</a></footer></article>';
  }

  /* ---------- inventario ---------- */
  var QS = "", FI = "todos", CI = "", OI = "tienda";
  function inventario(f) {
    if (["agotado", "uno"].indexOf(f) >= 0) FI = f;
    return catalogo(true).then(function () {
      main.innerHTML = h1("Inventario", '<a class="btn" href="#producto/nuevo">Nuevo producto</a>') + '<div class="datos" id="di"></div><div class="filt"><input class="in busca" data-i="qs" type="search" placeholder="Busca un producto, marca, tono o código" aria-label="Buscar en el inventario" value="' + esc(QS) + '">' + selCat(CI, "ci") + '<select class="in" data-i="oi" aria-label="Ordenar">' + [["tienda", "Ordenar"], ["menos", "Menos stock primero"], ["nombre", "Nombre, A a Z"], ["caro", "Precio, mayor a menor"], ["vendido", "Más vendidos"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === OI ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></div><p class="ayuda">Cambia el precio o el stock aquí mismo: se guarda solo y la tienda lo muestra en segundos.</p><div id="ls"></div>';
      listaS();
    });
  }
  function datosI() {
    var t = tonos(), u = 0, val = 0, ag = 0, uno = 0, sp = 0;
    t.forEach(function (x) { var d = disp(x.v); u += x.v.stock; val += x.v.stock * (x.v.precio || 0); if (d <= 0) ag++; if (d === 1) uno++; if (x.v.precio == null) sp++; });
    var tile = function (f, n, x, c) { return '<button class="dato ' + (n && c || "") + '" data-a="fi" data-f="' + f + '" aria-pressed="' + (FI === f) + '"><b>' + n + "</b><span>" + x + "</span></button>"; };
    $("#di").innerHTML = tile("todos", u, "unidades en " + plu(t.length, "tono", "tonos")) + tile("agotado", ag, ag === 1 ? "agotado" : "agotados", "ojo") + tile("uno", uno, uno === 1 ? "tono con 1 sola" : "tonos con 1 sola", "medio") + (sp ? tile("sinprecio", sp, "sin precio", "ojo") : "") + '<div class="dato quieto"><b>$' + Math.round(val).toLocaleString("en-US") + "</b><span>si vendes todo</span></div>";
  }
  function listaS() {
    datosI();
    var q = norm(QS), l = tonos().filter(function (x) {
      if (CI && x.p.categoria !== CI) return false;
      if (FI === "agotado" && disp(x.v) > 0) return false; if (FI === "uno" && disp(x.v) !== 1) return false; if (FI === "sinprecio" && x.v.precio != null) return false;
      return !q || norm(x.p.marca + " " + x.p.producto + " " + x.v.nombre + " " + x.v.sku).indexOf(q) >= 0;
    });
    var cmp = { menos: function (a, b) { return disp(a.v) - disp(b.v); }, nombre: function (a, b) { return (a.p.producto + a.v.nombre).localeCompare(b.p.producto + b.v.nombre, "es"); }, caro: function (a, b) { return (b.v.precio || 0) - (a.v.precio || 0); }, vendido: function (a, b) { return b.v.vendidos - a.v.vendidos; } }[OI];
    if (cmp) l.sort(cmp);
    $("#ls").innerHTML = l.length ? '<div class="inv"><div class="ih" aria-hidden="true"><span>Producto</span><span>Precio</span><span>Stock</span><span>Apartado</span><span>Vendido</span><span>Estado</span></div>' + l.map(fila).join("") + "</div>" : '<div class="caja vacio"><p>' + (FI === "agotado" ? "No hay nada agotado." : "No hay tonos con eso.") + '</p><button class="btn sec" data-a="limpiar">Ver todo</button></div>';
  }
  function fila(x) {
    var v = x.v, n = nivel(v), nom = esc(x.p.producto + ", " + v.nombre);
    return '<article class="ir" data-vid="' + v.id + '"><button class="pf" data-a="zoom" aria-label="Ver grande ' + nom + '">' + lam(fotoDe(x.p, v), "m") + '</button><div class="tx"><small>' + esc(x.p.marca) + (x.p.activo ? "" : " · Oculto") + '</small><a href="#producto/' + x.p.id + '">' + esc(x.p.producto) + '</a><span class="tn"><i style="background:' + esc(v.hex) + '"></i>' + esc(v.nombre) + "</span><small>" + esc(v.sku) + "</small></div>" +
      '<label class="pre"><span>Precio</span><span class="dol"><input class="in" data-inv="precio" inputmode="decimal" autocomplete="off" placeholder="Por chat" aria-label="Precio de ' + nom + '" value="' + (v.precio == null ? "" : v.precio.toFixed(2)) + '"></span></label>' +
      '<div class="stp"><span>Stock</span><div><button class="mm" data-a="st" data-d="-1" aria-label="Restar uno a ' + nom + '">−</button><input class="in" data-inv="stock" inputmode="numeric" autocomplete="off" aria-label="Stock de ' + nom + '" value="' + v.stock + '"><button class="mm" data-a="st" data-d="1" aria-label="Sumar uno a ' + nom + '">+</button></div></div>' +
      '<p class="nu"><span>Apartado</span>' + (v.apartado || "0") + '</p><p class="nu"><span>Vendido</span>' + (v.vendidos || "0") + '</p><p class="ie"><span class="est n-' + n[0] + '">' + n[1] + "</span></p></article>";
  }
  var hallar = function (id) { return tonos().filter(function (x) { return x.v.id === id; })[0]; };
  function refila(id) { var x = hallar(id), r = $('.ir[data-vid="' + id + '"]'); if (!x || !r) return; var n = nivel(x.v), e = $(".ie .est", r); e.className = "est n-" + n[0]; e.textContent = n[1]; var s = $('[data-inv="stock"]', r), p = $('[data-inv="precio"]', r); if (document.activeElement !== s) s.value = x.v.stock; if (document.activeElement !== p) p.value = x.v.precio == null ? "" : x.v.precio.toFixed(2); r.classList.add("ok"); setTimeout(function () { r.classList.remove("ok"); }, 900); datosI(); }
  function cambiarInv(id, campo, val, sinDeshacer) {
    var x = hallar(id), v = x.v, antes = v[campo], d = {}; if (antes === val) { refila(id); return Promise.resolve(); }
    d[campo] = val; if (campo === "stock") d.stock0 = antes;
    return api("PATCH", "variante/" + id, d).then(function (r) {
      v.stock = r.stock; v.apartado = r.apartado; v.precio = r.precio; refila(id); if (campo === "precio") resumen();
      var t = function (n) { return campo === "precio" ? (n == null ? "por chat" : usd(n)) : n; };
      aviso(v.nombre + ": " + campo + " de " + t(antes) + " a " + t(val), false, sinDeshacer ? null : function () { cambiarInv(id, campo, antes, true); });
    }).catch(function (e) { malo(e); return catalogo(true).then(function () { listaS(); }); });
  }
  /* los toques de + y − se suman y se mandan juntos: se puede tocar rápido */
  var PEND = {}, nPend = 0;
  function moverStock(b) {
    var r = b.closest(".ir"), id = +r.dataset.vid, x = hallar(id), d = +b.dataset.d, i = $('[data-inv="stock"]', r);
    if (x.v.stock + d < x.v.apartado || x.v.stock + d < 0) { aviso(x.v.apartado ? "No puede bajar más: " + plu(x.v.apartado, "unidad está apartada", "unidades están apartadas") + " en pedidos." : "Ya está en cero.", true); return; }
    x.v.stock += d; i.value = x.v.stock; refila(id);
    var p = PEND[id] || (PEND[id] = { d: 0 }); if (!p.t) nPend++; p.d += d; clearTimeout(p.t);
    p.t = setTimeout(function () { delete PEND[id]; nPend--; if (!p.d) return; api("POST", "stock", { id: id, cambio: p.d }).then(function (z) { var y = hallar(id); if (y && !PEND[id]) { y.v.stock = z.stock; y.v.apartado = z.apartado; refila(id); } }).catch(function (e) { malo(e); catalogo(true).then(function () { if ($("#ls")) listaS(); }); }); }, 600);
  }
  function guardarCelda(i) {
    var id = +i.closest(".ir").dataset.vid, c = i.dataset.inv, n = num(i.value), x = hallar(id);
    if (PEND[id]) return; /* hay toques de + o − por mandar: ese envío ya lleva el número */
    if (c === "stock" && !(Number.isInteger(n) && n >= 0)) { i.value = x.v.stock; aviso("El stock tiene que ser un número entero.", true); return; }
    if (c === "precio" && n !== null && !(n > 0)) { i.value = x.v.precio == null ? "" : x.v.precio.toFixed(2); aviso("Ese precio no es válido. Déjalo vacío si se da por chat.", true); return; }
    cambiarInv(id, c, n === null ? null : c === "precio" ? Math.round(n * 100) / 100 : n);
  }
  /* ---------- ventana ---------- */
  function ventana(html, cls) { var d = document.createElement("dialog"); d.className = "ven " + (cls || ""); d.innerHTML = html; document.body.appendChild(d); d.addEventListener("close", function () { d.remove(); }); d.addEventListener("click", function (e) { if (e.target === d && cls === "lupa") d.close(); }); d.showModal(); return d; }
  function lupa(id) {
    var x = hallar(id), f = x.v.fotos.length ? x.v.fotos : [fotoDe(x.p, x.v)].filter(Boolean), k = 0;
    if (!f.length) { location.hash = "#producto/" + x.p.id; return; }
    var d = ventana('<div class="cab"><div><small>' + esc(x.p.marca) + "</small><h2>" + esc(x.p.producto) + '</h2><p class="sub">' + esc(x.v.nombre) + '</p></div><button class="x" data-c aria-label="Cerrar">×</button></div><div class="pf"></div><div class="minis">' + f.map(function (y, i) { return '<button data-i2="' + i + '"><img src="' + esc(img(y, y[0] === "/" ? "t" : i ? "t" : "m")) + '" alt="Foto ' + (i + 1) + '"></button>'; }).join("") + '</div><a class="btn" href="#producto/' + x.p.id + '" data-c>Editar producto y fotos</a>', "lupa");
    var ver = function () { $(".pf", d).innerHTML = '<img src="' + esc(img(f[k])) + '" alt="">'; $$(".minis button", d).forEach(function (b, i) { b.setAttribute("aria-pressed", i === k); }); }; ver();
    d.addEventListener("click", function (e) { var b = e.target.closest("[data-i2]"); if (b) { k = +b.dataset.i2; ver(); } if (e.target.closest("[data-c]")) d.close(); });
  }

  /* ---------- editor de producto ---------- */
  var tonoNuevo = function () { return { id: null, nombre: "", hex: "#d4366c", precio: null, stock: 1, apartado: 0, fotos: [] }; };
  function producto(id, cat, marca) {
    return catalogo(true).then(function () {
      var p = id === "nuevo" ? { id: null, marca: (CAT.marcas.filter(function (m) { return String(m.id) === marca; })[0] || { name: "" }).name, categoria: CAT.categorias.some(function (c) { return c.slug === cat; }) ? cat : CAT.categorias[0] ? CAT.categorias[0].slug : "", subcategoria: "", producto: "", descripcion: "", como_se_usa: "", tip_bela: "", destacado: false, activo: true, variantes: [tonoNuevo()] } : CAT.productos.filter(function (x) { return String(x.id) === id && !x.papelera; })[0];
      if (!p) { main.innerHTML = volver("productos", "Productos") + '<div class="caja vacio"><p>Ese producto ya no existe.</p></div>'; return; }
      ED = JSON.parse(JSON.stringify(p)); ED.t = 0; ED.variantes.forEach(function (v) { v.stock0 = v.stock; }); ED.sucio = false; dibujarED();
    });
  }
  function editar(slug) { return catalogo(true).then(function () { var p = vivos().filter(function (x) { return x.slug === slug; })[0]; location.replace("#" + (p ? "producto/" + p.id : "productos")); }); }
  function campo(k, l, extra, tag) { var v = esc(ED[k]); return '<label class="cp">' + l + (tag ? '<textarea class="in" rows="' + tag + '" data-p="' + k + '" ' + (extra || "") + ">" + v + "</textarea>" : '<input class="in" data-p="' + k + '" value="' + v + '" ' + (extra || "") + ">") + "</label>"; }
  function dibujarED() {
    var subs = CAT.productos.map(function (p) { return p.subcategoria; }).filter(function (s, i, a) { return s && a.indexOf(s) === i; }).sort();
    main.innerHTML = volver("productos", "Productos") + h1(ED.id ? esc(ED.producto) : "Nuevo producto", ED.id ? '<a class="btn sec" href="/producto/' + esc(ED.slug) + '/">Ver en la tienda</a>' : "") +
      '<form id="fp" novalidate><div class="ec"><section class="caja"><h2>Fotos, tonos, precio y stock</h2><div class="tabs" id="tabs"></div><div id="tono"></div></section>' +
      '<section class="caja"><h2>Datos del producto</h2>' + campo("producto", "Nombre del producto", 'maxlength="120" placeholder="Ej. Power Grip Primer"') + '<div class="dos">' + campo("marca", "Marca", 'list="dl-m" maxlength="60" placeholder="Ej. e.l.f."') +
      '<label class="cp">Categoría<select class="in" data-p="categoria">' + CAT.categorias.map(function (c) { return '<option value="' + esc(c.slug) + '"' + (c.slug === ED.categoria ? " selected" : "") + ">" + catNom(c) + "</option>"; }).join("") + "</select></label></div>" +
      campo("subcategoria", "Tipo de producto (sale en los filtros)", 'list="dl-s" maxlength="60" placeholder="Ej. labial líquido"') + '<datalist id="dl-m">' + CAT.marcas.map(function (m) { return '<option value="' + esc(m.name) + '">'; }).join("") + '</datalist><datalist id="dl-s">' + subs.map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + "</datalist></section>" +
      '<section class="caja"><h2>Textos</h2>' + campo("descripcion", "Para qué sirve", 'maxlength="1500"', 4) + campo("como_se_usa", "Cómo se usa", 'maxlength="1500"', 4) + campo("tip_bela", "Bela te cuenta (tip corto, opcional)", 'maxlength="400"', 2) + "</section>" +
      (ED.id ? '<button type="button" class="link peligro" data-a="borrarP">Mandar a la papelera</button>' : "") + "</div>" +
      '<aside class="lado"><div class="caja"><h2>Así se ve en la tienda</h2><div id="vista"></div><label class="tog"><input type="checkbox" data-p="activo"' + (ED.activo ? " checked" : "") + '><span>Visible en la tienda</span></label><label class="tog"><input type="checkbox" data-p="destacado"' + (ED.destacado ? " checked" : "") + '><span>Sale en “Esta semana nos gusta”</span></label></div><div class="barra"><button class="btn ancho" type="submit">Guardar</button></div></aside></form>';
    dibujarTonos();
  }
  function tarjetaTienda(foto, v) { return '<div class="tc"><span class="pf">' + foto + "</span><small>" + esc(ED.marca || "Marca") + "</small><b>" + esc(ED.producto || "Nombre del producto") + '</b><span class="ton">' + (ED.variantes.length > 1 ? ED.variantes.slice(0, 5).map(function (x) { return '<i style="background:' + esc(x.hex) + '"></i>'; }).join("") : "") + '</span><span class="ln"><strong>' + (v && v.precio != null && !isNaN(v.precio) ? usd(v.precio) : "Por chat") + '</strong><em aria-hidden="true">+</em></span></div>'; }
  function vista() { var v = ED.variantes[ED.t]; $("#vista").innerHTML = tarjetaTienda(lam(v.fotos[0], "m"), v); }
  function dibujarTonos() {
    var v = ED.variantes[ED.t] || ED.variantes[ED.t = 0];
    $("#tabs").innerHTML = ED.variantes.map(function (x, i) { return '<button type="button" class="tab" data-a="tab" data-k="' + i + '" aria-pressed="' + (i === ED.t) + '"><span class="pf">' + lam(x.fotos[0], "m") + '</span><span class="nm"><i style="background:' + esc(x.hex) + '"></i><span>' + esc(x.nombre || "Tono nuevo") + "</span></span></button>"; }).join("") + '<button type="button" class="tab nuevo" data-a="tono+"><span class="pf">+</span><span class="nm">Agregar tono</span></button>';
    $("#tono").innerHTML = '<div class="fotos" id="fotos">' + v.fotos.map(function (f, k) { return '<figure' + (k ? "" : ' class="ppal"') + '><span class="pf"><img src="' + esc(img(f, k && f[0] !== "/" ? "" : "m")) + '" alt="Foto ' + (k + 1) + '" loading="lazy"></span><figcaption>' + (k ? '<button type="button" data-a="f1" data-k="' + k + '">Hacer principal</button>' : "<b>Principal</b>") + '<button type="button" data-a="fe" data-k="' + k + '">Ajustar</button></figcaption><button type="button" class="x" data-a="fx" data-k="' + k + '" aria-label="Quitar foto ' + (k + 1) + '">×</button></figure>'; }).join("") +
      '<label class="mas"><b>' + (v.fotos.length ? "Agregar fotos" : "Agregar la foto principal") + "</b><small>Tócalo o arrastra las fotos aquí</small><input type=\"file\" accept=\"image/*\" multiple data-f=\"1\"></label></div>" + (v.video ? '<p class="sub">Este tono tiene video de cómo se aplica. <button type="button" class="link" data-a="vx">Quitar video</button></p>' : "") +
      '<div class="cuatro"><label class="cp">Nombre del tono<input class="in" data-v="nombre" maxlength="80" placeholder="Ej. Jam. Si no tiene tonos: Único" value="' + esc(v.nombre) + '"></label><label class="cp">Color<input class="in color" type="color" data-v="hex" value="' + esc(v.hex.toLowerCase()) + '"></label><label class="cp">Precio en $<input class="in" data-v="precio" inputmode="decimal" placeholder="Por chat" value="' + (v.precio == null || isNaN(v.precio) ? "" : v.precio) + '"></label><label class="cp">Stock<input class="in" data-v="stock" inputmode="numeric" value="' + (isNaN(v.stock) ? "" : v.stock) + '"></label></div>' + (v.apartado ? '<p class="sub">' + plu(v.apartado, "unidad apartada", "unidades apartadas") + " en pedidos abiertos.</p>" : "") +
      (ED.variantes.length > 1 ? '<button type="button" class="link peligro" data-a="tono-">Quitar este tono</button>' : "");
    vista();
  }

  /* ---------- editor de fotos ----------
     Todas las fotos salen en un lienzo cuadrado de 1400 px. "Producto sin fondo" deja el producto centrado ocupando el 76 % del cuadro, la misma medida de las fotos que ya tiene la tienda. */
  var LADO = 1400, OCUPA = 0.76;
  function lienzo(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function aLienzo(im, max) { var e = Math.min(1, max / Math.max(im.width, im.height)), c = lienzo(im.width * e, im.height * e), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); return c; }
  function decodificar(b) {
    return (window.createImageBitmap ? createImageBitmap(b, { imageOrientation: "from-image" }) : Promise.reject()).catch(function () {
      return new Promise(function (ok, no) { var i = new Image(), u = URL.createObjectURL(b); i.onload = function () { ok(i); }; i.onerror = function () { URL.revokeObjectURL(u); no(new Error("formato")); }; i.src = u; });
    });
  }
  function preparar(que, blob) { return fetch("/api/admin/foto/" + que, { method: "POST", headers: { "content-type": blob.type || "application/octet-stream" }, body: blob }).then(function (r) { if (r.ok) return r.blob(); return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || "No pudimos preparar la foto."); }); }, function () { throw new Error("Sin conexión. Revisa tu internet."); }); }
  /* los HEIC de iPhone que el navegador no abre los convierte el servidor */
  function abrirFoto(f) { return decodificar(f).catch(function () { return preparar("abrir", f).then(decodificar); }).catch(function () { throw new Error("No pudimos abrir “" + (f.name || "la foto") + "”. Prueba con una JPG o PNG."); }); }
  var blobDe = function (c, t, q) { return new Promise(function (r) { c.toBlob(r, t, q); }); };
  /* marco del contenido visible: ignora manchitas sueltas */
  function marco(c) {
    var e = Math.min(1, 240 / Math.max(c.width, c.height)), m = lienzo(c.width * e, c.height * e), x = m.getContext("2d"); x.drawImage(c, 0, 0, m.width, m.height);
    var d = x.getImageData(0, 0, m.width, m.height).data, f = new Uint16Array(m.width), g = new Uint16Array(m.height), n = 0;
    for (var j = 0; j < m.height; j++) for (var i = 0; i < m.width; i++) if (d[(j * m.width + i) * 4 + 3] > 40) { f[i]++; g[j]++; n++; }
    var lim = function (a) { var p = 0, q = a.length - 1; while (p < q && a[p] < 2) p++; while (q > p && a[q] < 2) q--; return [p, q + 1]; }, X = lim(f), Y = lim(g);
    return { x: X[0] / e, y: Y[0] / e, w: (X[1] - X[0]) / e, h: (Y[1] - Y[0]) / e, lleno: n / (m.width * m.height) };
  }
  function girar(c) { var r = lienzo(c.height, c.width), x = r.getContext("2d"); x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0); return r; }

  function editorFoto(im, principal, titulo) {
    return new Promise(function (listo) {
      var orig = aLienzo(im, 2400), corte = null, caja = null, modo, zoom = 1, dx = 0, dy = 0, cargando = false, res = null, m0 = marco(orig);
      if (m0.lleno < 0.93 && m0.lleno > 0) { corte = orig; caja = m0; }
      var vec = vivos().filter(function (p) { return p.id !== ED.id && p.activo && fotoDe(p); }).slice(0, 2);
      var d = ventana('<div class="cab"><h2>' + esc(titulo) + '</h2><button class="x" data-z="no" aria-label="Cerrar sin usar la foto">×</button></div><div class="ef"><div class="ei"><div class="pf marco"><canvas width="900" height="900" aria-label="Foto: arrástrala para moverla"></canvas><p class="esp" hidden><b>Quitando el fondo…</b><small>Tarda unos segundos</small></p></div><label class="zo"><span>Tamaño</span><input type="range" min="0" max="100" value="50" data-z="zoom"></label><div class="bots"><button type="button" class="btn sec chico" data-z="centrar">Centrar</button><button type="button" class="btn sec chico" data-z="girar">Girar</button></div></div>' +
        '<div class="ed"><fieldset><legend>Cómo va la foto</legend><button type="button" class="op" data-z="sin"><b>Producto sin fondo</b><small>Le quitamos el fondo y queda centrado, igual que los demás. Úsalo para la foto principal.</small></button><button type="button" class="op" data-z="full"><b>Foto completa</b><small>Para modelos, texturas, tonos en la piel o antes y después.</small></button></fieldset><p class="alerta" hidden></p><h3>Así queda al lado de los demás</h3><div class="repisa">' + (vec[0] ? '<div class="tc"><span class="pf">' + lam(fotoDe(vec[0]), "m") + "</span><b>" + esc(vec[0].producto) + "</b></div>" : "") + '<div class="tc yo"><span class="pf"><canvas width="360" height="360"></canvas></span><b>' + esc(ED.producto || "Tu producto") + "</b></div>" + (vec[1] ? '<div class="tc"><span class="pf">' + lam(fotoDe(vec[1]), "m") + "</span><b>" + esc(vec[1].producto) + "</b></div>" : "") + '</div><div class="fin"><button type="button" class="btn" data-z="ok">Usar esta foto</button><button type="button" class="link" data-z="no">Cancelar</button></div></div></div>', "foto");
      var cs = $$("canvas", d), alerta = $(".alerta", d), rango = $('[data-z="zoom"]', d);
      var fuente = function () { return modo === "sin" && corte ? corte : orig; };
      var base = function (L) { return modo === "sin" && corte ? OCUPA * L / Math.max(caja.w, caja.h) : L / Math.min(orig.width, orig.height); };
      var minimo = function () { return modo === "sin" ? 0.4 : Math.min(orig.width, orig.height) / Math.max(orig.width, orig.height); };
      var maximo = function () { return modo === "sin" ? 2.5 : 4; };
      function pintar(c) {
        var L = c.width, x = c.getContext("2d"), s = base(L) * zoom, f = fuente(), cx = f.width / 2, cy = f.height / 2; if (modo === "sin" && corte) { cx = caja.x + caja.w / 2; cy = caja.y + caja.h / 2; }
        x.clearRect(0, 0, L, L); if (modo === "full") { x.fillStyle = "#fff"; x.fillRect(0, 0, L, L); }
        x.imageSmoothingQuality = "high"; x.drawImage(f, L / 2 - cx * s + dx * L, L / 2 - cy * s + dy * L, f.width * s, f.height * s);
      }
      function topes() { if (modo !== "full") { dx = Math.max(-0.7, Math.min(0.7, dx)); dy = Math.max(-0.7, Math.min(0.7, dy)); return; } var s = base(1) * zoom, mx = Math.max(0, (orig.width * s - 1) / 2), my = Math.max(0, (orig.height * s - 1) / 2); dx = Math.max(-mx, Math.min(mx, dx)); dy = Math.max(-my, Math.min(my, dy)); }
      function ver() {
        topes(); cs.forEach(pintar); $$(".op", d).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.z === modo); });
        rango.value = 100 * Math.log(zoom / minimo()) / Math.log(maximo() / minimo());
        var px = modo === "sin" && corte ? Math.max(caja.w, caja.h) : Math.min(orig.width, orig.height) / Math.max(1, zoom), t = "";
        if (px < (modo === "sin" ? 520 : 600)) t = "Esta foto es pequeña y se puede ver borrosa. Si puedes, usa una más grande o acércate más al tomarla.";
        else if (principal && modo === "full" && !cargando) t = "Las fotos principales de la tienda van sin fondo. Esta se va a ver como un cuadro.";
        if (res) t = res; alerta.textContent = t; alerta.hidden = !t;
      }
      function poner(n) { modo = n; zoom = 1; dx = dy = 0; ver(); }
      function sinFondo() {
        if (corte || cargando) { poner("sin"); return; }
        cargando = true; res = null; $(".esp", d).hidden = false; $('[data-z="ok"]', d).disabled = true; poner("full");
        blobDe(aLienzo(orig, 2000), "image/jpeg", 0.93).then(function (b) { return preparar("recortar", b); }).then(decodificar).then(function (r) {
          var c = aLienzo(r, 2400), q = marco(c); if (q.lleno < 0.004) throw new Error("No encontramos el producto en la foto. Prueba con un fondo más liso o usa la foto completa.");
          corte = c; caja = q; cargando = false; poner("sin");
        }).catch(function (e) { cargando = false; res = e.message; poner("full"); }).then(function () { $(".esp", d).hidden = true; $('[data-z="ok"]', d).disabled = false; });
      }
      /* mover con el dedo o el mouse, pellizcar y rueda */
      var P = {}, c0 = cs[0], dist = 0;
      c0.addEventListener("pointerdown", function (e) { c0.setPointerCapture(e.pointerId); P[e.pointerId] = [e.clientX, e.clientY]; dist = 0; });
      c0.addEventListener("pointermove", function (e) {
        var a = P[e.pointerId]; if (!a) return; var k = Object.keys(P), w = c0.getBoundingClientRect().width;
        if (k.length === 1) { dx += (e.clientX - a[0]) / w; dy += (e.clientY - a[1]) / w; }
        P[e.pointerId] = [e.clientX, e.clientY];
        if (k.length === 2) { var u = P[k[0]], v = P[k[1]], n = Math.hypot(u[0] - v[0], u[1] - v[1]); if (dist) zoom = Math.max(minimo(), Math.min(maximo(), zoom * n / dist)); dist = n; }
        ver();
      });
      ["pointerup", "pointercancel"].forEach(function (t) { c0.addEventListener(t, function (e) { delete P[e.pointerId]; dist = 0; }); });
      c0.addEventListener("wheel", function (e) { e.preventDefault(); zoom = Math.max(minimo(), Math.min(maximo(), zoom * Math.exp(-e.deltaY / 500))); ver(); }, { passive: false });
      rango.addEventListener("input", function () { zoom = minimo() * Math.pow(maximo() / minimo(), rango.value / 100); ver(); });
      d.addEventListener("click", function (e) {
        var b = e.target.closest("[data-z]"), z = b && b.dataset.z; if (!z) return;
        if (z === "sin") sinFondo(); if (z === "full" && !cargando) { res = null; poner("full"); } if (z === "centrar") { dx = dy = 0; zoom = 1; ver(); }
        if (z === "girar" && !cargando) { orig = girar(orig); if (corte) { corte = girar(corte); caja = marco(corte); } dx = dy = 0; ver(); }
        if (z === "no") d.close();
        if (z === "ok") {
          var g = lienzo(LADO, LADO); pintar(g); var claro = modo === "sin";
          var sacar = function (L, q) { var c = L === LADO ? g : aLienzo(g, L); return blobDe(c, "image/webp", q).then(function (w) { return w && w.type === "image/webp" ? w : claro ? blobDe(c, "image/png") : blobDe(c, "image/jpeg", 0.88); }); };
          ocupado(b, Promise.all([sacar(1400, 0.88), sacar(600, 0.86), sacar(200, 0.84)]).then(function (x) { var f = new FormData(); f.append("l", x[0], "l"); f.append("m", x[1], "m"); f.append("t", x[2], "t"); return api("POST", "foto", f); }).then(function (r) { d.dataset.url = r.url; d.close(); })).catch(malo);
          b.textContent = "Subiendo…";
        }
      });
      d.addEventListener("close", function () { listo(d.dataset.url || null); });
      if (corte) poner("sin"); else if (principal) sinFondo(); else poner("full");
    });
  }
  function agregarFotos(files) {
    var ed = ED, v = ED.variantes[ED.t]; files = files.filter(function (f) { return /^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name); });
    if (!files.length) { aviso("Eso no es una foto.", true); return; }
    if (v.fotos.length + files.length > 15) { aviso("Cada tono lleva máximo 15 fotos.", true); return; }
    files.reduce(function (p, f, i) {
      return p.then(function () { return abrirFoto(f); }).then(function (im) { return ED === ed ? editorFoto(im, !v.fotos.length, files.length > 1 ? "Foto " + (i + 1) + " de " + files.length : "Ajusta la foto") : null; }).then(function (u) { if (!u || ED !== ed) return; v.fotos.push(u); ed.sucio = true; dibujarTonos(); });
    }, Promise.resolve()).catch(malo);
  }
  function reajustar(k) {
    var ed = ED, v = ED.variantes[ED.t];
    fetch(img(v.fotos[k])).then(function (r) { return r.blob(); }).then(decodificar).then(function (im) { return editorFoto(im, k === 0, "Ajusta la foto"); }).then(function (u) { if (!u || ED !== ed) return; v.fotos[k] = u; ed.sucio = true; dibujarTonos(); }).catch(malo);
  }
  function guardar(b) {
    var d = { version: ED.version, variantes: [] }, mal = null, donde = 0;
    ["producto", "marca", "categoria", "subcategoria", "descripcion", "como_se_usa", "tip_bela", "destacado", "activo"].forEach(function (k) { d[k] = ED[k]; });
    ED.variantes.forEach(function (v, i) {
      var n = v.nombre || "el tono nuevo", y = mal; if (!v.nombre) mal = mal || "Ponle nombre al tono. Si no tiene tonos, escribe “Único”."; if (v.precio != null && !(v.precio > 0)) mal = mal || "Revisa el precio de " + n + "."; if (!(Number.isInteger(v.stock) && v.stock >= 0)) mal = mal || "Revisa el stock de " + n + "."; if (mal && !y) donde = i;
      d.variantes.push({ id: v.id, nombre: v.nombre, hex: v.hex, precio: v.precio, stock: v.stock, stock0: v.id ? v.stock0 : null, fotos: v.fotos, quitar_video: !!v.quitar_video });
    });
    if (mal) { ED.t = donde; dibujarTonos(); aviso(mal, true); return; }
    ocupado(b, api(ED.id ? "PUT" : "POST", "producto" + (ED.id ? "/" + ED.id : ""), d)).then(function (r) {
      ED.sucio = false; aviso("Guardado"); resumen(); var a = "#producto/" + r.id; if (location.hash === a) return producto(String(r.id)); location.hash = a;
    }).catch(malo);
  }

  /* ---------- clientas ---------- */
  var QC = "", CLI = [];
  function clientas() {
    return api("GET", "clientas?q=" + encodeURIComponent(QC)).then(function (d) {
      CLI = d.clientas;
      if (!$("#lc")) main.innerHTML = h1("Clientas", '<button class="btn sec" data-a="csv">Descargar lista</button>') + '<input class="in busca" data-i="qc" type="search" placeholder="Busca por nombre, correo o teléfono" aria-label="Buscar clientas" value="' + esc(QC) + '"><div id="lc"></div>';
      $("#lc").innerHTML = CLI.length ? CLI.map(function (c) {
        return '<article class="caja"><p class="nom">' + esc(c.nombre || "Sin nombre") + '</p><p class="sub">' + esc(c.correo) + (c.telefono ? " · " + esc(c.telefono) : "") + '</p><p class="sub">' + [c.zona, c.genero === "prefiero_no_decir" ? "" : c.genero, c.cumple ? "cumple el " + dia(c.cumple) : "", c.promos ? "acepta promos" : ""].filter(Boolean).map(esc).join(" · ") + "</p><p>" + c.compras + (c.compras === 1 ? " compra" : " compras") + " · " + usd(c.total) + "</p>" + (c.telefono ? '<a class="link" target="_blank" rel="noopener" href="https://wa.me/' + c.telefono.replace(/\D/g, "") + '">Escribir por WhatsApp</a>' : "") + "</article>";
      }).join("") : '<div class="caja vacio"><p>' + (QC ? "Nadie con “" + esc(QC) + "”." : "Todavía no hay clientas registradas.") + "</p></div>";
    });
  }
  function csv() {
    /* el ' evita que Excel ejecute como fórmula algo que escribió una clienta */
    var s = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var l = [["Nombre", "Correo", "Teléfono", "Género", "Cumpleaños", "Zona", "Acepta promos", "Compras", "Total USD"]].concat(CLI.map(function (c) { return [c.nombre, c.correo, c.telefono, c.genero, c.cumple ? dia(c.cumple) : "", c.zona, c.promos ? "sí" : "no", c.compras, c.total]; }));
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + l.map(function (r) { return r.map(s).join(";"); }).join("\r\n")], { type: "text/csv" })); a.download = "clientas-belavi.csv"; a.click();
  }

  /* ---------- más (solo teléfono) ---------- */
  function mas() {
    main.innerHTML = h1("Más") + '<div class="lista">' + NAV.filter(function (n) { return !n[2] && veo(n); }).map(function (n) { return '<a class="item" href="#' + n[0] + '">' + ico(n[0]) + '<span class="tx"><b>' + n[1] + "</b></span></a>"; }).join("") + '<a class="item" href="/">' + ico("tienda") + '<span class="tx"><b>Ver la tienda</b></span></a></div><p class="ayuda">Entraste como ' + esc(YO.email) + '.</p><button class="btn sec" data-a="salir">Cerrar sesión</button>';
  }
  var AJ = null;
  function ajustes() {
    return api("GET", "ajustes").then(function (a) {
      AJ = a; var d = a.delivery, v = function (x) { return x == null ? "" : x; };
      main.innerHTML = h1("Delivery, WhatsApp y tasa") +
        '<form class="caja" data-s="gen"><h2>WhatsApp y tasa BCV</h2><label class="cp">WhatsApp de la tienda, con código de país<input class="in" name="whatsapp" inputmode="tel" placeholder="58 414 000 0000" value="' + esc(a.whatsapp) + '"></label><label class="cp">Tasa BCV: bolívares por $1<input class="in" name="tasa" inputmode="decimal" placeholder="Vacío = no mostrar bolívares" value="' + v(a.tasa_bcv) + '"></label>' + (a.tasa_fecha ? '<p class="sub">Actualizada el ' + esc(a.tasa_fecha) + "</p>" : "") + '<button class="btn" type="submit">Guardar</button></form>' +
        '<form class="caja" data-s="del"><h2>Cómo se cobra el delivery</h2><label class="sw"><input type="radio" name="modo" value="zona"' + (d.modo !== "distancia" ? " checked" : "") + '><span>Una tarifa fija por zona</span></label><label class="sw"><input type="radio" name="modo" value="distancia"' + (d.modo === "distancia" ? " checked" : "") + '><span>Por distancia, estilo Yummy: tarifa base más un monto por kilómetro</span></label><p class="sub">Por distancia solo se calcula cuando la clienta comparte su ubicación. Si no, usa la tarifa de su zona.</p>' +
        '<div class="dist"><div class="dos"><label class="cp">Tarifa base $<input class="in" name="base" inputmode="decimal" value="' + v(d.base) + '"></label><label class="cp">Por km $<input class="in" name="por_km" inputmode="decimal" value="' + v(d.por_km) + '"></label></div><div class="dos"><label class="cp">Mínimo $<input class="in" name="minimo" inputmode="decimal" value="' + v(d.minimo) + '"></label><label class="cp">Hasta cuántos km<input class="in" name="max_km" inputmode="decimal" value="' + v(d.max_km) + '"></label></div><label class="cp">Punto de salida (latitud, longitud)<input class="in" name="origen" placeholder="10.65430, -71.62010" value="' + (d.origen ? d.origen.lat + ", " + d.origen.lng : "") + '"></label><button type="button" class="link" data-a="aqui">Usar donde estoy ahora</button></div>' +
        '<label class="cp">Delivery gratis desde $ (opcional)<input class="in" name="gratis" inputmode="decimal" value="' + v(d.gratis_desde) + '"></label><button class="btn" type="submit">Guardar</button></form>' +
        '<section class="caja"><h2>Zonas</h2><p class="sub">Tarifa vacía = se acuerda por chat.</p>' + a.zonas.map(function (z) { return zona(z); }).join("") + zona({ id: "", nombre: "", tarifa: null, activa: true }) + "</section>";
    });
  }
  function zona(z) { return '<form class="zf" data-s="zona" data-id="' + z.id + '"><input class="in" name="nombre" aria-label="Zona" maxlength="60" placeholder="Zona nueva" value="' + esc(z.nombre) + '"><input class="in corto" name="tarifa" aria-label="Tarifa en dólares" inputmode="decimal" placeholder="por chat" value="' + (z.tarifa == null ? "" : z.tarifa) + '"><button class="btn sec" type="submit">' + (z.id ? "Guardar" : "Agregar") + "</button>" + (z.id ? '<button type="button" class="link peligro" data-a="zx">Borrar</button>' : "") + "</form>"; }
  function categorias() {
    return catalogo(true).then(function () {
      var de = function (s) { return vivos().filter(function (p) { return p.categoria === s; }); };
      main.innerHTML = h1("Categorías y marcas") + '<section><div class="cab"><h2>Categorías</h2></div><div class="grid">' + CAT.categorias.map(function (c) {
        var l = de(c.slug), f = l.map(function (p) { return fotoDe(p); }).filter(Boolean).slice(0, 4);
        return '<a class="cc" href="#categoria/' + esc(c.slug) + '"><span class="col n' + f.length + '">' + (f.length ? f.map(function (x) { return '<span class="pf">' + lam(x, "m") + "</span>"; }).join("") : '<span class="pf"><em>Vacía</em></span>') + "</span><b>" + catNom(c) + "</b><small>" + (l.length ? plu(l.length, "producto", "productos") : "Toca para agregarle productos") + "</small></a>";
      }).join("") + '<button class="cc nueva" data-a="cat+"><span class="mas2">+</span><b>Nueva categoría</b></button></div></section>' +
        '<section class="caja"><div class="cab"><h2>Marcas</h2><button class="btn" data-a="mar+">Nueva marca</button></div>' + CAT.marcas.map(function (m) { var l = vivos().filter(function (p) { return p.marca === m.name; }), f = l.map(function (p) { return fotoDe(p); }).filter(Boolean)[0]; return '<div class="per" data-id="' + m.id + '" data-nom="' + esc(m.name) + '"><span class="pf mp">' + (f ? lam(f, "m") : '<b>' + esc(m.name.charAt(0)) + "</b>") + '</span><div class="tx"><b>' + esc(m.name) + "</b><small>" + (l.length ? plu(l.length, "producto", "productos") : "Sin productos") + '</small></div><div class="ac">' + (l.length ? '<button class="link" data-a="mver">Ver</button>' : "") + '<a class="link" href="#producto/nuevo//' + m.id + '">Agregar producto</a><button class="link" data-a="mnom">Cambiar nombre</button>' + (m.n ? "" : '<button class="link peligro" data-a="mx">Borrar</button>') + "</div></div>"; }).join("") + "</section>";
    });
  }
  function categoria(slug) {
    return catalogo(true).then(function () {
      var c = CAT.categorias.filter(function (x) { return x.slug === slug; })[0]; if (!c) { location.replace("#categorias"); return; }
      var l = vivos().filter(function (p) { return p.categoria === slug; }), bot = '<div class="bots"><button class="btn sec" data-a="traer" data-s="' + esc(slug) + '">Traer productos</button><a class="btn" href="#producto/nuevo/' + esc(slug) + '">Nuevo producto</a></div>';
      main.innerHTML = volver("categorias", "Categorías y marcas") + h1(catNom(c), l.length ? bot : "") +
        (l.length ? '<div><p class="cuenta">' + plu(l.length, "producto", "productos") + '</p><div class="grid">' + l.map(tarjetaP).join("") + "</div></div>" : '<div class="caja vacia"><h2>Todavía no hay nada en ' + catNom(c) + "</h2><p>Crea un producto nuevo aquí, o trae uno que ya tengas en otra categoría.</p>" + bot + "</div>") +
        '<details class="tono"><summary><span class="tx"><b>Nombre y textos de la categoría</b><small>Lo que se lee en la tienda y en Google</small></span></summary><form data-s="cat" data-id="' + esc(slug) + '"><label class="cp">Nombre<input class="in" name="nombre" maxlength="40" value="' + esc(c.name) + '"></label><label class="cp">Título para Google<input class="in" name="titulo" maxlength="90" value="' + esc(c.title) + '"></label><label class="cp">Descripción corta<textarea class="in" name="intro" rows="2" maxlength="250">' + esc(c.intro) + '</textarea></label><label class="cp">Palabras con las que la buscan<input class="in" name="kw" maxlength="200" value="' + esc(c.keywords) + '"></label><button class="btn" type="submit">Guardar</button> ' + (c.n ? "" : '<button type="button" class="link peligro" data-a="cx">Borrar categoría</button>') + "</form></details>";
    });
  }
  /* elegir productos de otras categorías y pasarlos a esta */
  function traer(slug) {
    var c = CAT.categorias.filter(function (x) { return x.slug === slug; })[0], nom = {}, sel = {}; CAT.categorias.forEach(function (x) { nom[x.slug] = catNom(x); });
    var todos = vivos().filter(function (p) { return p.categoria !== slug; });
    var d = ventana('<div class="cab"><h2>Traer productos a ' + catNom(c) + '</h2><button class="x" data-c aria-label="Cerrar">×</button></div><p class="sub">Cada producto va en una sola categoría: al traerlo, sale de la que tiene ahora.</p><input class="in" type="search" placeholder="Busca un producto o marca" aria-label="Buscar productos"><div class="eleg"></div><div class="fin"><button class="btn" data-ok disabled>Elige productos</button><button class="link" data-c>Cancelar</button></div>', "trae");
    var pinta = function () { var q = norm($("input[type=search]", d).value); $(".eleg", d).innerHTML = todos.filter(function (p) { return !q || norm(p.marca + " " + p.producto + " " + p.subcategoria).indexOf(q) >= 0; }).map(function (p) { return '<label class="el"><input type="checkbox" value="' + p.id + '"' + (sel[p.id] ? " checked" : "") + '><span class="pf">' + lam(fotoDe(p), "m") + "</span><span class=\"tx\"><small>" + esc(p.marca) + "</small><b>" + esc(p.producto) + "</b><small>Está en " + nom[p.categoria] + "</small></span></label>"; }).join("") || "<p>No hay productos con eso.</p>"; };
    pinta(); $("input[type=search]", d).addEventListener("input", pinta);
    d.addEventListener("change", function (e) { if (e.target.type !== "checkbox") return; if (e.target.checked) sel[e.target.value] = 1; else delete sel[e.target.value]; var n = Object.keys(sel).length, b = $("[data-ok]", d); b.disabled = !n; b.textContent = n ? "Traer " + plu(n, "producto", "productos") : "Elige productos"; });
    d.addEventListener("click", function (e) { if (e.target.closest("[data-c]")) d.close(); var b = e.target.closest("[data-ok]"); if (b) ocupado(b, api("POST", "categoria/" + slug + "/productos", { ids: Object.keys(sel).map(Number) })).then(function () { d.close(); aviso("Listo. Publica para que se vea en la tienda."); resumen(); return categoria(slug); }).catch(malo); });
  }
  /* ventanita de un solo nombre: categoría nueva, marca nueva o cambiar nombre */
  function pideNombre(tit, val, boton, hacer) {
    var d = ventana('<form method="dialog"><div class="cab"><h2>' + tit + '</h2><button type="button" class="x" data-c aria-label="Cerrar">×</button></div><label class="cp">Nombre<input class="in" name="n" maxlength="60" autocomplete="off" value="' + esc(val) + '"></label><button class="btn" type="submit">' + boton + "</button></form>", "chica"), f = $("form", d);
    f.addEventListener("submit", function (e) { e.preventDefault(); e.stopPropagation(); var n = f.n.value.trim(); if (!n) { f.n.focus(); return; } ocupado($("button[type=submit]", f), hacer(n)).then(function (x) { d.close(); return x; }).catch(malo); });
    d.addEventListener("click", function (e) { if (e.target.closest("[data-c]")) d.close(); }); f.n.select();
  }
  function equipo() {
    return api("GET", "equipo").then(function (d) {
      main.innerHTML = h1("Administradores") + '<div class="col2"><section class="caja"><h2>Quién puede entrar</h2>' +
        d.equipo.map(function (s) { return '<div class="per" data-id="' + esc(s.email) + '"><span class="ava">' + esc(s.email.charAt(0).toUpperCase()) + '</span><div class="tx"><b>' + esc(s.email) + "</b><small>" + (s.role === "owner" ? "Dueño: todo, incluido dar accesos" : "Equipo: productos, inventario, pedidos y clientas") + "</small><small>" + (s.ultimo ? "Entró el " + fecha(s.ultimo) : "Todavía no ha entrado") + "</small></div>" + (s.email === d.yo ? '<span class="est">Tú</span>' : '<button class="link peligro" data-a="ex">Quitar</button>') + "</div>"; }).join("") +
        '</section><form class="caja" data-s="equipo"><h2>Agregar administrador</h2><label class="cp">Correo de Google<input class="in" name="correo" type="email" autocomplete="off" placeholder="nombre@gmail.com"></label><label class="cp">Qué puede hacer<select class="in" name="rol"><option value="staff">Equipo: productos, inventario, pedidos y clientas</option><option value="owner">Dueño: todo, incluido dar accesos</option></select></label><button class="btn" type="submit">Dar acceso</button><p class="sub">No le llega ningún correo: avísale que entre en belavi.pages.dev/admin con ese Gmail. Pídele que tenga la verificación en 2 pasos.</p></form></div>' +
        '<section class="caja"><h2>Si entra alguien que no está en la lista</h2><p>Sin cuenta, la página le pide entrar con Google. Si entra con un correo que no está aquí, ve “Esta cuenta no tiene acceso” y nada más: el panel no se le envía a su teléfono. Si quitas a alguien, su sesión se cierra en ese momento.</p>' + (d.intentos.length ? "<h3>Intentos sin permiso</h3>" + d.intentos.map(function (i) { return '<div class="bit"><p><b>' + esc(i.email) + '</b></p><p class="sub">' + plu(i.n, "vez", "veces") + ", la última el " + fecha(i.ultimo) + "</p></div>"; }).join("") : '<p class="sub">Nadie lo ha intentado todavía.</p>') + "</section>";
    });
  }
  function bitacora() { return api("GET", "bitacora").then(function (d) { main.innerHTML = h1("Historial") + '<section class="caja">' + (d.bitacora.map(function (b) { return '<div class="bit"><p><b>' + esc(b.action) + "</b> " + esc(b.entity) + '</p><p class="sub">' + fecha(b.at) + " · " + esc(b.email) + (b.detail ? "<br>" + esc(b.detail) : "") + "</p></div>"; }).join("") || "<p>Todavía no hay movimientos.</p>") + "</section>"; }); }
  var VISTAS = { inicio: inicio, pedidos: pedidos, productos: productos, producto: producto, editar: editar, inventario: inventario, clientas: clientas, mas: mas, ajustes: ajustes, categorias: categorias, categoria: categoria, equipo: equipo, bitacora: bitacora, stock: inventario };

  /* ---------- eventos ---------- */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-a]"); if (!b) return;
    var a = b.dataset.a, v = ED ? ED.variantes[ED.t] : null, k = +b.dataset.k, ped = b.closest(".ped");
    if (a === "recargar") ruta();
    else if (a === "publicar") ocupado(b, api("POST", "publicar")).then(function () { aviso("Publicando. En 1 o 2 minutos se ve en la tienda."); resumen(); }).catch(malo);
    else if (a === "fp") { FP = b.dataset.f; pedidos().catch(malo); }
    else if (a === "est") { if (b.dataset.e === "cancelado" && !seguro(b, "Toca otra vez para cancelarlo")) return; ocupado(b, api("PATCH", "pedido/" + ped.dataset.id, { estado: b.dataset.e })).then(function () { aviso("Pedido " + EST[b.dataset.e].toLowerCase()); resumen(); return pedidos(); }).catch(malo); }
    else if (a === "ver") { VER = b.dataset.f; listaP(); }
    else if (a === "restaurar") ocupado(b, api("POST", "producto/" + b.dataset.id + "/restaurar")).then(function () { aviso("Restaurado"); resumen(); return productos(); }).catch(malo);
    else if (a === "tab") { ED.t = k; dibujarTonos(); }
    else if (a === "tono+") { var n = tonoNuevo(), u = ED.variantes[ED.variantes.length - 1]; if (u) n.precio = u.precio; ED.variantes.push(n); ED.t = ED.variantes.length - 1; ED.sucio = true; dibujarTonos(); $('[data-v="nombre"]').focus(); }
    else if (a === "tono-") { if (!seguro(b)) return; ED.variantes.splice(ED.t, 1); ED.t = Math.max(0, ED.t - 1); ED.sucio = true; dibujarTonos(); }
    else if (a === "f1") { v.fotos.unshift(v.fotos.splice(k, 1)[0]); ED.sucio = true; dibujarTonos(); }
    else if (a === "fx") { v.fotos.splice(k, 1); ED.sucio = true; dibujarTonos(); }
    else if (a === "fe") ocupado(b, Promise.resolve(reajustar(k)));
    else if (a === "vx") { v.video = false; v.quitar_video = true; ED.sucio = true; dibujarTonos(); }
    else if (a === "borrarP") { if (!seguro(b, "Toca otra vez para mandarlo a la papelera")) return; ocupado(b, api("DELETE", "producto/" + ED.id)).then(function () { ED.sucio = false; aviso("Está en la papelera"); resumen(); location.hash = "#productos"; }).catch(malo); }
    else if (a === "st") moverStock(b);
    else if (a === "zoom") lupa(+b.closest(".ir").dataset.vid);
    else if (a === "fi") { FI = FI === b.dataset.f ? "todos" : b.dataset.f; listaS(); }
    else if (a === "traer") traer(b.dataset.s);
    else if (a === "cat+") pideNombre("Nueva categoría", "", "Crear", function (n) { return api("POST", "categoria", { nombre: n }).then(function (x) { resumen(); location.hash = "#categoria/" + x.slug; }); });
    else if (a === "mar+") pideNombre("Nueva marca", "", "Crear", function (n) { return api("POST", "marca", { nombre: n }).then(function () { aviso("Marca creada"); return categorias(); }); });
    else if (a === "mnom") { var mr = b.closest("[data-nom]"); pideNombre("Cambiar nombre", mr.dataset.nom, "Guardar", function (n) { return api("PUT", "marca/" + mr.dataset.id, { nombre: n }).then(function () { aviso("Guardado"); resumen(); return categorias(); }); }); }
    else if (a === "mver") { QPR = b.closest("[data-nom]").dataset.nom; VER = "todos"; CP = ""; location.hash = "#productos"; }
    else if (a === "limpiar") { QS = CI = ""; FI = "todos"; inventario().catch(malo); }
    else if (a === "csv") csv();
    else if (a === "salir") fetch("/api/auth/salir", { method: "POST" }).then(function () { location.href = "/"; });
    else if (a === "aqui") navigator.geolocation.getCurrentPosition(function (p) { $('[name="origen"]').value = p.coords.latitude.toFixed(5) + ", " + p.coords.longitude.toFixed(5); }, function () { aviso("No pudimos leer tu ubicación.", true); }, { enableHighAccuracy: true });
    else if (a === "zx" || a === "mx" || a === "cx" || a === "ex") { if (!seguro(b)) return; var id = b.closest("[data-id]").dataset.id, w = { zx: ["zona/", ajustes], mx: ["marca/", categorias], cx: ["categoria/", function () { location.hash = "#categorias"; }], ex: ["equipo/", equipo] }[a]; ocupado(b, api("DELETE", w[0] + encodeURIComponent(id))).then(function () { aviso("Listo"); resumen(); return w[1](); }).catch(malo); }
  });
  var tm;
  document.addEventListener("input", function (ev) {
    var x = ev.target, i = x.dataset.i;
    if (i) { clearTimeout(tm); var q = x.value; tm = setTimeout(function () { if (i === "qp") { QP = q; pedidos().catch(malo); } if (i === "qc") { QC = q; clientas().catch(malo); } if (i === "qpr") { QPR = q; listaP(); } if (i === "cp") { CP = q; listaP(); } if (i === "qs") { QS = q; listaS(); } if (i === "ci") { CI = q; listaS(); } if (i === "oi") { OI = q; listaS(); } }, i === "qp" || i === "qc" ? 350 : 120); return; }
    if (!ED) return;
    if (x.dataset.p) { ED[x.dataset.p] = x.type === "checkbox" ? x.checked : x.value; ED.sucio = true; ED.salir = 0; vista(); }
    if (x.dataset.v) {
      var v = ED.variantes[ED.t], c = x.dataset.v; v[c] = c === "precio" ? num(x.value) : c === "stock" ? (x.value.trim() === "" ? NaN : Number(x.value)) : x.value; ED.sucio = true; ED.salir = 0;
      var tb = $$(".tab")[ED.t]; if (c === "nombre") $(".nm span", tb).textContent = x.value || "Tono nuevo"; if (c === "hex") $(".nm i", tb).style.background = x.value; vista();
    }
  });
  document.addEventListener("change", function (ev) {
    var x = ev.target;
    if (x.dataset.f && x.files && x.files.length) { var fs = Array.prototype.slice.call(x.files); x.value = ""; agregarFotos(fs); return; }
    if (x.dataset.inv) { guardarCelda(x); return; }
    if (x.dataset.act) { var on = x.checked, id = +x.dataset.act; api("PATCH", "producto/" + id, { activo: on }).then(function () { CAT.productos.forEach(function (p) { if (p.id === id) p.activo = on; }); aviso(on ? "Ya se ve en la tienda" : "Oculto en la tienda"); if ($("#lpr")) listaP(); else ruta(); resumen(); }).catch(function (e) { x.checked = !on; malo(e); }); return; }
    if (x.dataset.c) { var p = {}, val = x.dataset.c === "delivery" ? num(x.value) : x.value; if (typeof val === "number" && isNaN(val)) { aviso("Ese monto no es válido.", true); return; } p[x.dataset.c] = val; api("PATCH", "pedido/" + x.closest(".ped").dataset.id, p).then(function () { aviso("Guardado"); if (x.dataset.c === "delivery") return pedidos(); }).catch(malo); }
  });
  document.addEventListener("keydown", function (ev) {
    var x = ev.target; if (!x.dataset || !x.dataset.inv) return;
    if (ev.key === "Enter") { ev.preventDefault(); var l = $$('[data-inv="' + x.dataset.inv + '"]'), n = l[l.indexOf(x) + 1]; if (n) { n.focus(); n.select(); } else x.blur(); }
    if (ev.key === "Escape") { var y = hallar(+x.closest(".ir").dataset.vid).v; x.value = x.dataset.inv === "stock" ? y.stock : y.precio == null ? "" : y.precio.toFixed(2); x.blur(); }
  });
  document.addEventListener("focusin", function (ev) { if (ev.target.dataset && ev.target.dataset.inv) ev.target.select(); });
  /* arrastrar fotos desde la computadora */
  ["dragover", "drop", "dragleave"].forEach(function (t) { document.addEventListener(t, function (ev) { var z = $("#fotos"); if (!z) return; var dentro = ev.target.closest && ev.target.closest("#fp"); if (t !== "dragleave") ev.preventDefault(); z.classList.toggle("suelta", t === "dragover" && !!dentro); if (t === "drop" && dentro && ev.dataTransfer.files.length) agregarFotos(Array.prototype.slice.call(ev.dataTransfer.files)); }); });
  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, b = $('button[type="submit"]', f), s = f.dataset.s, id = f.dataset.id;
    if (f.id === "fp") { guardar(b); return; }
    var go = function (m, u, d, v) { ocupado(b, api(m, u, d)).then(function () { aviso("Guardado"); resumen(); return v(); }).catch(malo); };
    if (s === "gen") go("PUT", "ajustes", { whatsapp: f.whatsapp.value, tasa_bcv: num(f.tasa.value) }, ajustes);
    if (s === "del") { var o = f.origen.value.split(",").map(function (x) { return parseFloat(x); }); go("PUT", "ajustes", { delivery: { modo: f.modo.value, base: num(f.base.value), por_km: num(f.por_km.value), minimo: num(f.minimo.value), max_km: num(f.max_km.value), gratis_desde: num(f.gratis.value), origen: o.length === 2 && !isNaN(o[0]) && !isNaN(o[1]) ? { lat: o[0], lng: o[1] } : null } }, ajustes); }
    if (s === "zona") go(id ? "PUT" : "POST", "zona" + (id ? "/" + id : ""), { nombre: f.nombre.value, tarifa: num(f.tarifa.value) }, ajustes);
    if (s === "cat") go("PUT", "categoria/" + id, { nombre: f.nombre.value, titulo: f.titulo.value, intro: f.intro.value, kw: f.kw.value }, function () { return categoria(id); });
    if (s === "equipo") go("POST", "equipo", { correo: f.correo.value, rol: f.rol.value }, equipo);
  });
  window.addEventListener("beforeunload", function (ev) { if ((ED && ED.sucio) || nPend) { ev.preventDefault(); ev.returnValue = ""; } });
  window.addEventListener("hashchange", ruta);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && main) { resumen().catch(function () {}); if (location.hash === "#pedidos" && !$("#lp :focus")) pedidos().catch(function () {}); } });
  resumen().then(ruta).catch(function (e) { app.innerHTML = '<p class="cargando">' + esc(e.message) + ' <a href="/admin/">Recargar</a></p>'; });
})();
