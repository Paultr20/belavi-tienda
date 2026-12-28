/* Belavi — panel. Sin dependencias. Los permisos los decide el servidor en cada llamada; aquí solo se dibuja. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var usd = function (n) { return n == null ? "—" : "$" + Number(n).toFixed(2); };
  var num = function (v) { v = String(v).trim().replace(",", "."); return v === "" ? null : Number(v); };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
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
  function aviso(t, mal) { var a = document.createElement("div"); a.className = "aviso" + (mal ? " mal" : ""); a.textContent = t; $("#avisos").replaceChildren(a); setTimeout(function () { a.remove(); }, mal ? 6500 : 2600); }
  var malo = function (e) { aviso(e.message, true); };
  function ocupado(b, p) { if (!b) return p; var t = b.textContent; b.disabled = true; return p.then(function (x) { b.disabled = false; b.textContent = t; return x; }, function (e) { b.disabled = false; b.textContent = t; throw e; }); }
  /* confirmación en dos toques, sin ventanas del navegador */
  function seguro(b, t) { if (b.dataset.ok) return true; var a = b.textContent; b.dataset.ok = "1"; b.textContent = t || "¿Segura? Toca otra vez"; setTimeout(function () { delete b.dataset.ok; b.textContent = a; }, 4500); return false; }

  /* ---------- armazón ---------- */
  var IC = { pedidos: "M5 8h14l-1.200 11.200a2 2 0 0 1-2 1.800H8.200a2 2 0 0 1-2-1.800L5 8zM9 8V6.500a3 3 0 0 1 6 0V8", productos: "M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z", stock: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10", clientas: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c1-4 4-6 7.500-6s6.500 2 7.500 6", mas: "M5 12h.01M12 12h.01M19 12h.01" };
  var NAV = [["pedidos", "Pedidos"], ["productos", "Productos"], ["stock", "Stock"], ["clientas", "Clientas"], ["mas", "Más"]];
  function armar() {
    app.innerHTML = '<header class="top"><a href="#pedidos" class="marca"><img src="/brand/imagotipo-fuscia.svg" alt="Belavi" height="26"></a><span class="quien">' + esc(YO.nombre || YO.email) + '</span></header><div id="pub"></div><nav class="nav" aria-label="Panel">' +
      NAV.map(function (n) { return '<a href="#' + n[0] + '" data-n="' + n[0] + '"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="' + (n[0] === "mas" ? 4 : 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[n[0]] + '"/></svg><span>' + n[1] + '</span><i class="glob" hidden></i></a>'; }).join("") + '</nav><main id="main" tabindex="-1"></main>';
    main = $("#main");
  }
  function resumen() {
    return api("GET", "resumen").then(function (r) {
      YO = r; if (!main) armar();
      var g = $('[data-n="pedidos"] .glob'); g.hidden = !r.nuevos; g.textContent = r.nuevos;
      $("#pub").innerHTML = r.pendiente ? '<div class="pub"><p><b>Hay cambios sin publicar.</b> Precios, stock y lo que ocultas ya se ven en la tienda. Fotos, textos y productos nuevos salen al publicar.</p><button class="btn" data-a="publicar">Publicar</button></div>' : "";
    });
  }
  function ruta() {
    var h = location.hash.slice(1).split("/"), v = VISTAS[h[0]] ? h[0] : "pedidos";
    if (ED && ED.sucio && h[0] !== "producto") { if (!ED.salir) { aviso("Tienes cambios sin guardar en este producto. Guarda, o toca otra vez para salir sin guardar.", true); ED.salir = 1; history.replaceState(null, "", "#producto/" + (ED.id || "nuevo")); return; } }
    ED = null;
    $$(".nav a").forEach(function (a) { var on = a.dataset.n === v || (v === "producto" && a.dataset.n === "productos") || (["ajustes", "categorias", "equipo", "bitacora"].indexOf(v) >= 0 && a.dataset.n === "mas"); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    main.innerHTML = '<p class="cargando">Cargando…</p>'; window.scrollTo(0, 0);
    Promise.resolve(VISTAS[v](h[1])).catch(function (e) { main.innerHTML = '<div class="caja vacio"><p>' + esc(e.message) + '</p><button class="btn" data-a="recargar">Intentar otra vez</button></div>'; });
  }
  var catalogo = function (f) { return CAT && !f ? Promise.resolve(CAT) : api("GET", "catalogo").then(function (c) { CAT = c; return c; }); };
  var h1 = function (t, extra) { return '<div class="cab"><h1>' + t + "</h1>" + (extra || "") + "</div>"; };
  var volver = function (a, t) { return '<a class="volver" href="#' + a + '">‹ ' + t + "</a>"; };

  /* ---------- pedidos ---------- */
  var FP = "abiertos", QP = "";
  function pedidos() {
    return api("GET", "pedidos?estado=" + FP + "&q=" + encodeURIComponent(QP)).then(function (d) {
      if (!$("#lp")) main.innerHTML = h1("Pedidos") + '<div class="chips">' + [["abiertos", "Abiertos"], ["entregado", "Entregados"], ["cancelado", "Cancelados"], ["todos", "Todos"]].map(function (f) { return '<button class="chip" data-a="fp" data-f="' + f[0] + '">' + f[1] + "</button>"; }).join("") + '</div><input class="in busca" data-i="qp" type="search" placeholder="Busca por código, nombre o teléfono" aria-label="Buscar pedidos" value="' + esc(QP) + '"><div id="lp"></div>';
      $$('[data-a="fp"]').forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.f === FP); });
      $("#lp").innerHTML = d.pedidos.length ? d.pedidos.map(tarjeta).join("") : '<div class="caja vacio"><p>' + (QP ? "No encontramos pedidos con “" + esc(QP) + "”." : FP === "abiertos" ? "No hay pedidos abiertos. Cuando alguien confirme su pedido en la tienda, aparece aquí." : "Todavía no hay pedidos aquí.") + "</p></div>";
    });
  }
  function tarjeta(p) {
    var tot = p.subtotal + (p.delivery || 0), fin = p.estado === "entregado" || p.estado === "cancelado", s = SIG[p.estado];
    var wa = "https://wa.me/" + p.telefono.replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola " + p.nombre.split(" ")[0] + ", te escribimos de Belavi por tu pedido " + p.codigo + ".");
    return '<article class="caja ped" data-id="' + p.id + '"><div class="fila"><div><b class="cod">' + esc(p.codigo) + '</b><p class="sub">' + fecha(p.creado) + '</p></div><span class="est e-' + p.estado + '">' + EST[p.estado] + "</span></div>" +
      '<p class="nom">' + esc(p.nombre) + '</p><p class="sub">' + esc(p.telefono) + (p.correo ? " · " + esc(p.correo) : "") + "</p><ul class=\"its\">" + p.items.map(function (i) { return "<li><span>" + i.q + "× " + esc(i.titulo) + " <em>" + esc(i.tono) + "</em></span><span>" + usd(i.precio * i.q) + "</span></li>"; }).join("") + "</ul>" +
      '<dl><dt>Entrega</dt><dd>' + (p.entrega === "delivery" ? "Delivery, " + esc(p.zona) : "Encomienda a " + esc(p.ciudad) + ", " + esc(p.estado_ve)) + (p.referencia ? "<br>" + esc(p.referencia) : "") + (p.lat != null ? '<br><a href="https://maps.google.com/?q=' + p.lat + "," + p.lng + '" target="_blank" rel="noopener">Ver ubicación</a>' : "") + "</dd><dt>Pago</dt><dd>" + esc(p.pago) + "</dd>" + (p.nota ? "<dt>Nota</dt><dd>" + esc(p.nota) + "</dd>" : "") + "</dl>" +
      '<div class="fila tot"><label>Envío $ <input class="in corto" data-c="delivery" inputmode="decimal" value="' + (p.delivery == null ? "" : p.delivery) + '" placeholder="por chat"' + (fin ? " disabled" : "") + '></label><p>Total <b>' + usd(tot) + "</b></p></div>" +
      '<label class="nota">Nota interna<textarea class="in" rows="2" data-c="nota_interna" maxlength="1000" placeholder="Solo la ve el equipo">' + esc(p.nota_interna) + "</textarea></label>" +
      '<div class="bots"><a class="btn wa" href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>' + (s ? '<button class="btn" data-a="est" data-e="' + s + '">' + ACC[s] + "</button>" : "") + (fin ? "" : '<button class="link peligro" data-a="est" data-e="cancelado">Cancelar pedido</button>') + "</div></article>";
  }

  /* ---------- productos ---------- */
  var QPR = "", VER = "todos";
  function productos() {
    return catalogo(true).then(function () {
      main.innerHTML = h1("Productos", '<a class="btn" href="#producto/nuevo">Nuevo producto</a>') + '<input class="in busca" data-i="qpr" type="search" placeholder="Busca un producto, marca o tono" aria-label="Buscar productos" value="' + esc(QPR) + '"><div class="chips">' + [["todos", "Todos"], ["oculto", "Ocultos"], ["sin", "Sin stock"], ["papelera", "Papelera"]].map(function (f) { return '<button class="chip" data-a="ver" data-f="' + f[0] + '">' + f[1] + "</button>"; }).join("") + '</div><div id="lpr"></div>';
      listaP();
    });
  }
  function listaP() {
    var q = norm(QPR), l = CAT.productos.filter(function (p) {
      var st = p.variantes.reduce(function (a, v) { return a + v.stock - v.apartado; }, 0);
      if (VER === "papelera" ? !p.papelera : p.papelera) return false;
      if (VER === "oculto" && p.activo) return false; if (VER === "sin" && st > 0) return false;
      return !q || norm([p.marca, p.producto, p.subcategoria].concat(p.variantes.map(function (v) { return v.nombre + " " + v.sku; })).join(" ")).indexOf(q) >= 0;
    });
    $$('[data-a="ver"]').forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.f === VER); });
    $("#lpr").innerHTML = l.length ? '<div class="lista">' + l.map(function (p) {
      var st = p.variantes.reduce(function (a, v) { return a + v.stock - v.apartado; }, 0), pr = p.variantes.map(function (v) { return v.precio; }).filter(function (x) { return x != null; }), f = (p.variantes.filter(function (v) { return v.fotos.length; })[0] || {}).fotos;
      var cuerpo = '<span class="mini">' + (f ? '<img src="' + esc(img(f[0], "m")) + '" alt="" loading="lazy">' : "") + '</span><span class="tx"><small>' + esc(p.marca) + "</small><b>" + esc(p.producto) + "</b><small>" + (pr.length ? usd(Math.min.apply(null, pr)) : "Sin precio") + " · " + p.variantes.length + (p.variantes.length === 1 ? " tono" : " tonos") + " · " + (st ? st + " disponibles" : "sin stock") + "</small></span>" + (p.papelera ? "" : p.activo ? "" : '<span class="est e-cancelado">Oculto</span>');
      return p.papelera ? '<div class="item">' + cuerpo + '<button class="btn sec" data-a="restaurar" data-id="' + p.id + '">Restaurar</button></div>' : '<a class="item" href="#producto/' + p.id + '">' + cuerpo + "</a>";
    }).join("") + "</div>" : '<div class="caja vacio"><p>' + (VER === "papelera" ? "La papelera está vacía." : "No hay productos con eso.") + "</p></div>";
  }

  /* ---------- editor de producto ---------- */
  var tonoNuevo = function () { return { id: null, nombre: "", hex: "#d4366c", precio: null, stock: 1, apartado: 0, fotos: [], abierto: true }; };
  function producto(id) {
    return catalogo(true).then(function () {
      var p = id === "nuevo" ? { id: null, marca: "", categoria: CAT.categorias[0] ? CAT.categorias[0].slug : "", subcategoria: "", producto: "", descripcion: "", como_se_usa: "", tip_bela: "", destacado: false, activo: true, variantes: [tonoNuevo()] } : CAT.productos.filter(function (x) { return String(x.id) === id && !x.papelera; })[0];
      if (!p) { main.innerHTML = volver("productos", "Productos") + '<div class="caja vacio"><p>Ese producto ya no existe.</p></div>'; return; }
      ED = JSON.parse(JSON.stringify(p)); ED.variantes.forEach(function (v) { v.stock0 = v.stock; if (ED.variantes.length === 1) v.abierto = true; }); ED.sucio = false; dibujarED();
    });
  }
  function campo(k, l, extra, tag) { var v = esc(ED[k]); return '<label class="cp">' + l + (tag ? '<textarea class="in" rows="' + tag + '" data-p="' + k + '" ' + (extra || "") + ">" + v + "</textarea>" : '<input class="in" data-p="' + k + '" value="' + v + '" ' + (extra || "") + ">") + "</label>"; }
  function dibujarED() {
    var subs = CAT.productos.map(function (p) { return p.subcategoria; }).filter(function (s, i, a) { return s && a.indexOf(s) === i; }).sort();
    main.innerHTML = volver("productos", "Productos") + h1(ED.id ? esc(ED.producto) : "Nuevo producto", ED.id ? '<a class="link" href="/producto/' + esc(ED.slug) + '/" target="_blank" rel="noopener">Ver en la tienda</a>' : "") +
      '<form id="fp" novalidate><section class="caja"><h2>Lo básico</h2>' + campo("producto", "Nombre del producto", 'maxlength="120" placeholder="Ej. Power Grip Primer"') + '<div class="dos">' + campo("marca", "Marca", 'list="dl-m" maxlength="60" placeholder="Ej. e.l.f."') +
      '<label class="cp">Categoría<select class="in" data-p="categoria">' + CAT.categorias.map(function (c) { return '<option value="' + esc(c.slug) + '"' + (c.slug === ED.categoria ? " selected" : "") + ">" + esc(c.name.charAt(0).toUpperCase() + c.name.slice(1)) + "</option>"; }).join("") + "</select></label></div>" +
      campo("subcategoria", "Tipo de producto (sale en los filtros)", 'list="dl-s" maxlength="60" placeholder="Ej. labial líquido"') + '<datalist id="dl-m">' + CAT.marcas.map(function (m) { return '<option value="' + esc(m.name) + '">'; }).join("") + '</datalist><datalist id="dl-s">' + subs.map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + "</datalist>" +
      '<label class="sw"><input type="checkbox" data-p="activo"' + (ED.activo ? " checked" : "") + "><span>Visible en la tienda</span></label><label class=\"sw\"><input type=\"checkbox\" data-p=\"destacado\"" + (ED.destacado ? " checked" : "") + "><span>Sale en “Esta semana nos gusta” (los primeros 4)</span></label></section>" +
      '<section class="caja"><div class="fila"><h2>Tonos, precio y stock</h2></div><div id="tonos"></div><button type="button" class="btn sec ancho" data-a="tono+">Agregar tono</button><p class="sub">Si el producto no tiene tonos, deja uno solo con el tamaño. Ej. “Único” o “200 ml”.</p></section>' +
      '<section class="caja"><h2>Textos</h2>' + campo("descripcion", "Para qué sirve", 'maxlength="1500"', 3) + campo("como_se_usa", "Cómo se usa", 'maxlength="1500"', 3) + campo("tip_bela", "Bela te cuenta (tip corto, opcional)", 'maxlength="400"', 2) + "</section>" +
      (ED.id ? '<button type="button" class="link peligro" data-a="borrarP">Mandar a la papelera</button>' : "") + '<div class="barra"><button class="btn ancho" type="submit">Guardar</button></div></form>';
    dibujarTonos();
  }
  function dibujarTonos() {
    $("#tonos").innerHTML = ED.variantes.map(function (v, i) {
      return '<details class="tono" data-t="' + i + '"' + (v.abierto ? " open" : "") + '><summary><span class="bola" style="background:' + esc(v.hex) + '"></span><span class="tx"><b>' + esc(v.nombre || "Tono nuevo") + "</b><small>" + (v.precio == null ? "Sin precio" : usd(v.precio)) + " · " + v.stock + " en stock" + (v.apartado ? " (" + v.apartado + " apartados)" : "") + " · " + v.fotos.length + (v.fotos.length === 1 ? " foto" : " fotos") + "</small></span></summary>" +
        '<div class="dos"><label class="cp">Nombre del tono<input class="in" data-v="nombre" maxlength="80" value="' + esc(v.nombre) + '"></label><label class="cp">Color del círculo<input class="in color" type="color" data-v="hex" value="' + esc(v.hex.toLowerCase()) + '"></label></div>' +
        '<div class="dos"><label class="cp">Precio en $<input class="in" data-v="precio" inputmode="decimal" placeholder="Vacío = por WhatsApp" value="' + (v.precio == null ? "" : v.precio) + '"></label><label class="cp">Stock<input class="in" data-v="stock" inputmode="numeric" value="' + v.stock + '"></label></div>' +
        '<p class="cp">Fotos (la primera es la principal)</p><div class="fotos">' + v.fotos.map(function (f, k) { return '<figure><img src="' + esc(img(f, k || f[0] === "/" ? "t" : "m")) + '" alt="Foto ' + (k + 1) + '" loading="lazy">' + (k ? '<button type="button" data-a="f1" data-k="' + k + '">Principal</button>' : "<span>Principal</span>") + '<button type="button" class="x" data-a="fx" data-k="' + k + '" aria-label="Quitar foto ' + (k + 1) + '">×</button></figure>'; }).join("") +
        '<label class="mas">' + (v.subiendo ? "Subiendo…" : "Agregar fotos") + '<input type="file" accept="image/*" multiple data-f="1"' + (v.subiendo ? " disabled" : "") + "></label></div>" + (v.video ? '<p class="sub">Este tono tiene video de cómo se aplica. <button type="button" class="link" data-a="vx">Quitar video</button></p>' : "") +
        (ED.variantes.length > 1 ? '<button type="button" class="link peligro" data-a="tono-">Quitar este tono</button>' : "") + "</details>";
    }).join("");
  }
  /* las fotos se achican en el teléfono antes de subirlas: 1400, 600 y 200 px */
  function achicar(im, lado, q) {
    var e = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * e)); c.height = Math.max(1, Math.round(im.height * e));
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height);
    var blob = function (t, k) { return new Promise(function (r) { c.toBlob(r, t, k); }); };
    return blob("image/webp", q).then(function (b) {
      if (b && b.type === "image/webp" && b.size < 1400000) return b;
      x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      return blob("image/jpeg", 0.86).then(function (j) { return j.size < 1400000 ? j : blob("image/jpeg", 0.6); });
    });
  }
  function abrirFoto(f) {
    return (window.createImageBitmap ? createImageBitmap(f, { imageOrientation: "from-image" }) : Promise.reject()).catch(function () {
      return new Promise(function (ok, no) { var i = new Image(), u = URL.createObjectURL(f); i.onload = function () { ok(i); }; i.onerror = function () { URL.revokeObjectURL(u); no(new Error("No pudimos abrir “" + f.name + "”. Prueba con una foto JPG o PNG.")); }; i.src = u; });
    });
  }
  function subir(v, files) {
    v.subiendo = true; v.abierto = true; dibujarTonos();
    var ed = ED;
    files.reduce(function (p, f) {
      return p.then(function () { return abrirFoto(f); }).then(function (im) { return Promise.all([achicar(im, 1400, 0.86), achicar(im, 600, 0.84), achicar(im, 200, 0.8)]); }).then(function (b) {
        var d = new FormData(); d.append("l", b[0], "l"); d.append("m", b[1], "m"); d.append("t", b[2], "t"); return api("POST", "foto", d);
      }).then(function (r) { v.fotos.push(r.url); ed.sucio = true; });
    }, Promise.resolve()).catch(malo).then(function () { v.subiendo = false; if (ED === ed) dibujarTonos(); });
  }
  function guardar(b) {
    if (ED.variantes.some(function (v) { return v.subiendo; })) { aviso("Espera a que terminen de subir las fotos.", true); return; }
    var d = { version: ED.version, variantes: [] }, mal = null;
    ["producto", "marca", "categoria", "subcategoria", "descripcion", "como_se_usa", "tip_bela", "destacado", "activo"].forEach(function (k) { d[k] = ED[k]; });
    ED.variantes.forEach(function (v) {
      var n = v.nombre || "el tono nuevo"; if (v.precio != null && !(v.precio > 0)) mal = mal || "Revisa el precio de " + n + "."; if (!(Number.isInteger(v.stock) && v.stock >= 0)) mal = mal || "Revisa el stock de " + n + ".";
      d.variantes.push({ id: v.id, nombre: v.nombre, hex: v.hex, precio: v.precio, stock: v.stock, stock0: v.id ? v.stock0 : null, fotos: v.fotos, quitar_video: !!v.quitar_video });
    });
    if (mal) { aviso(mal, true); return; }
    ocupado(b, api(ED.id ? "PUT" : "POST", "producto" + (ED.id ? "/" + ED.id : ""), d)).then(function (r) {
      ED.sucio = false; aviso("Guardado"); resumen(); var a = "#producto/" + r.id; if (location.hash === a) return producto(String(r.id)); location.hash = a;
    }).catch(malo);
  }

  /* ---------- stock rápido ---------- */
  var QS = "";
  function stock() { return catalogo(true).then(function () { main.innerHTML = h1("Stock") + '<p class="ayuda">Suma cuando llega mercancía y resta cuando vendes por fuera de la web. Lo apartado es lo que está en pedidos abiertos.</p><input class="in busca" data-i="qs" type="search" placeholder="Busca un producto o tono" aria-label="Buscar en stock" value="' + esc(QS) + '"><div id="ls"></div>'; listaS(); }); }
  function listaS() {
    var q = norm(QS), h = CAT.productos.filter(function (p) { return !p.papelera; }).map(function (p) {
      var vs = p.variantes.filter(function (v) { return !q || norm(p.marca + " " + p.producto + " " + v.nombre + " " + v.sku).indexOf(q) >= 0; });
      return vs.length ? '<section class="caja stk"><p class="sub">' + esc(p.marca) + "</p><h2>" + esc(p.producto) + "</h2>" + vs.map(function (v) { return '<div class="sr" data-vid="' + v.id + '"><span class="bola" style="background:' + esc(v.hex) + '"></span><span class="tx"><b>' + esc(v.nombre) + "</b>" + (v.apartado ? "<small>" + v.apartado + " apartados</small>" : "") + '</span><button class="mm" data-a="st" data-d="-1" aria-label="Restar uno a ' + esc(v.nombre) + '">−</button><output class="' + (v.stock - v.apartado <= 1 ? "bajo" : "") + '">' + v.stock + '</output><button class="mm" data-a="st" data-d="1" aria-label="Sumar uno a ' + esc(v.nombre) + '">+</button></div>'; }).join("") + "</section>" : "";
    }).join("");
    $("#ls").innerHTML = h || '<div class="caja vacio"><p>No hay productos con eso.</p></div>';
  }
  function moverStock(b) {
    var r = b.closest(".sr"), id = +r.dataset.vid, o = $("output", r);
    ocupado(b, api("POST", "stock", { id: id, cambio: +b.dataset.d })).then(function (d) { o.textContent = d.stock; o.className = d.stock - d.apartado <= 1 ? "bajo" : ""; CAT.productos.forEach(function (p) { p.variantes.forEach(function (v) { if (v.id === id) v.stock = d.stock; }); }); }).catch(malo);
  }

  /* ---------- clientas ---------- */
  var QC = "", CLI = [];
  function clientas() {
    return api("GET", "clientas?q=" + encodeURIComponent(QC)).then(function (d) {
      CLI = d.clientas;
      if (!$("#lc")) main.innerHTML = h1("Clientas", '<button class="btn sec" data-a="csv">Descargar lista</button>') + '<input class="in busca" data-i="qc" type="search" placeholder="Busca por nombre, correo o teléfono" aria-label="Buscar clientas" value="' + esc(QC) + '"><div id="lc"></div>';
      $("#lc").innerHTML = CLI.length ? CLI.map(function (c) {
        return '<article class="caja"><p class="nom">' + esc(c.nombre || "Sin nombre") + '</p><p class="sub">' + esc(c.correo) + (c.telefono ? " · " + esc(c.telefono) : "") + '</p><p class="sub">' + [c.zona, c.genero === "prefiero_no_decir" ? "" : c.genero, c.cumple ? "cumple " + c.cumple.split("-").reverse().join("/") : "", c.promos ? "acepta promos" : ""].filter(Boolean).map(esc).join(" · ") + "</p><p>" + c.compras + (c.compras === 1 ? " compra" : " compras") + " · " + usd(c.total) + "</p>" + (c.telefono ? '<a class="link" target="_blank" rel="noopener" href="https://wa.me/' + c.telefono.replace(/\D/g, "") + '">Escribir por WhatsApp</a>' : "") + "</article>";
      }).join("") : '<div class="caja vacio"><p>' + (QC ? "Nadie con “" + esc(QC) + "”." : "Todavía no hay clientas registradas.") + "</p></div>";
    });
  }
  function csv() {
    /* el ' evita que Excel ejecute como fórmula algo que escribió una clienta */
    var s = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var l = [["Nombre", "Correo", "Teléfono", "Género", "Cumpleaños", "Zona", "Acepta promos", "Compras", "Total USD"]].concat(CLI.map(function (c) { return [c.nombre, c.correo, c.telefono, c.genero, c.cumple, c.zona, c.promos ? "sí" : "no", c.compras, c.total]; }));
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + l.map(function (r) { return r.map(s).join(";"); }).join("\r\n")], { type: "text/csv" })); a.download = "clientas-belavi.csv"; a.click();
  }

  /* ---------- más ---------- */
  function mas() {
    var l = [["ajustes", "Delivery, WhatsApp y tasa", "Zonas, tarifas y cálculo por distancia"], ["categorias", "Categorías y marcas", "Crear, renombrar y borrar"]];
    if (YO.rol === "owner") l.push(["equipo", "Quién administra", "Dar y quitar acceso por correo"], ["bitacora", "Historial", "Quién cambió qué y cuándo"]);
    main.innerHTML = h1("Más") + '<div class="lista">' + l.map(function (x) { return '<a class="item" href="#' + x[0] + '"><span class="tx"><b>' + x[1] + "</b><small>" + x[2] + "</small></span></a>"; }).join("") + '<a class="item" href="/" target="_blank" rel="noopener"><span class="tx"><b>Ver la tienda</b></span></a></div><p class="ayuda">Entraste como ' + esc(YO.email) + '.</p><button class="btn sec" data-a="salir">Cerrar sesión</button>';
  }
  var AJ = null;
  function ajustes() {
    return api("GET", "ajustes").then(function (a) {
      AJ = a; var d = a.delivery, v = function (x) { return x == null ? "" : x; };
      main.innerHTML = volver("mas", "Más") + h1("Delivery, WhatsApp y tasa") +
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
      var cf = function (c) { return '<details class="tono"' + (c.slug ? "" : " data-nueva") + '><summary><span class="tx"><b>' + (c.slug ? esc(c.name.charAt(0).toUpperCase() + c.name.slice(1)) : "Agregar categoría") + "</b>" + (c.slug ? "<small>" + c.n + (c.n === 1 ? " producto" : " productos") + "</small>" : "") + '</span></summary><form data-s="cat" data-id="' + esc(c.slug || "") + '"><label class="cp">Nombre<input class="in" name="nombre" maxlength="40" value="' + esc(c.name || "") + '"></label><label class="cp">Título para Google<input class="in" name="titulo" maxlength="90" value="' + esc(c.title || "") + '"></label><label class="cp">Descripción corta<textarea class="in" name="intro" rows="2" maxlength="250">' + esc(c.intro || "") + '</textarea></label><label class="cp">Palabras con las que la buscan<input class="in" name="kw" maxlength="200" value="' + esc(c.keywords || "") + '"></label><button class="btn" type="submit">Guardar</button> ' + (c.slug && !c.n ? '<button type="button" class="link peligro" data-a="cx">Borrar</button>' : "") + "</form></details>"; };
      main.innerHTML = volver("mas", "Más") + h1("Categorías y marcas") + '<section class="caja"><h2>Categorías</h2>' + CAT.categorias.map(cf).join("") + cf({}) + '</section><section class="caja"><h2>Marcas</h2><p class="sub">Las marcas nuevas se crean solas al escribirlas en un producto.</p>' + CAT.marcas.map(function (m) { return '<form class="zf" data-s="marca" data-id="' + m.id + '"><input class="in" name="nombre" aria-label="Marca" maxlength="60" value="' + esc(m.name) + '"><button class="btn sec" type="submit">Guardar</button>' + (m.n ? '<span class="sub">' + m.n + " prod.</span>" : '<button type="button" class="link peligro" data-a="mx">Borrar</button>') + "</form>"; }).join("") + "</section>";
    });
  }
  function equipo() {
    return api("GET", "equipo").then(function (d) {
      main.innerHTML = volver("mas", "Más") + h1("Quién administra") + '<p class="ayuda">Agrega un correo de Google. Cuando esa persona entre en la tienda con ese correo, ya tiene el panel. Pídele que active la verificación en 2 pasos de Google.</p><section class="caja">' +
        d.equipo.map(function (s) { return '<div class="fila per" data-id="' + esc(s.email) + '"><div class="tx"><b>' + esc(s.email) + "</b><small>" + (s.role === "owner" ? "Dueño: todo, incluido dar accesos" : "Equipo: productos, stock, pedidos y clientas") + " · " + (s.ultimo ? "entró " + fecha(s.ultimo) : "no ha entrado") + "</small></div>" + (s.email === d.yo ? '<span class="sub">Tú</span>' : '<button class="link peligro" data-a="ex">Quitar</button>') + "</div>"; }).join("") +
        '</section><form class="caja" data-s="equipo"><h2>Dar acceso</h2><label class="cp">Correo<input class="in" name="correo" type="email" autocomplete="off" placeholder="nombre@gmail.com"></label><label class="cp">Qué puede hacer<select class="in" name="rol"><option value="staff">Equipo: productos, stock, pedidos y clientas</option><option value="owner">Dueño: todo, incluido dar accesos</option></select></label><button class="btn" type="submit">Dar acceso</button></form>';
    });
  }
  function bitacora() { return api("GET", "bitacora").then(function (d) { main.innerHTML = volver("mas", "Más") + h1("Historial") + '<section class="caja">' + (d.bitacora.map(function (b) { return '<div class="bit"><p><b>' + esc(b.action) + "</b> " + esc(b.entity) + '</p><p class="sub">' + fecha(b.at) + " · " + esc(b.email) + (b.detail ? "<br>" + esc(b.detail) : "") + "</p></div>"; }).join("") || "<p>Todavía no hay movimientos.</p>") + "</section>"; }); }
  var VISTAS = { pedidos: pedidos, productos: productos, producto: producto, stock: stock, clientas: clientas, mas: mas, ajustes: ajustes, categorias: categorias, equipo: equipo, bitacora: bitacora };

  /* ---------- eventos ---------- */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-a]"); if (!b) return;
    var a = b.dataset.a, t = b.closest("[data-t]"), v = t && ED ? ED.variantes[+t.dataset.t] : null, k = +b.dataset.k, ped = b.closest(".ped");
    if (a === "recargar") ruta();
    else if (a === "publicar") ocupado(b, api("POST", "publicar")).then(function () { aviso("Publicando. En 1 o 2 minutos se ve en la tienda."); resumen(); }).catch(malo);
    else if (a === "fp") { FP = b.dataset.f; pedidos().catch(malo); }
    else if (a === "est") { if (b.dataset.e === "cancelado" && !seguro(b, "Toca otra vez para cancelarlo")) return; ocupado(b, api("PATCH", "pedido/" + ped.dataset.id, { estado: b.dataset.e })).then(function () { aviso("Pedido " + EST[b.dataset.e].toLowerCase()); resumen(); return pedidos(); }).catch(malo); }
    else if (a === "ver") { VER = b.dataset.f; listaP(); }
    else if (a === "restaurar") ocupado(b, api("POST", "producto/" + b.dataset.id + "/restaurar")).then(function () { aviso("Restaurado"); resumen(); return productos(); }).catch(malo);
    else if (a === "tono+") { ED.variantes.forEach(function (x) { x.abierto = false; }); var n = tonoNuevo(), u = ED.variantes[ED.variantes.length - 1]; if (u) n.precio = u.precio; ED.variantes.push(n); ED.sucio = true; dibujarTonos(); var e = $$('[data-v="nombre"]').pop(); if (e) e.focus(); }
    else if (a === "tono-") { if (!seguro(b)) return; ED.variantes.splice(+t.dataset.t, 1); ED.sucio = true; dibujarTonos(); }
    else if (a === "f1") { v.fotos.unshift(v.fotos.splice(k, 1)[0]); v.abierto = true; ED.sucio = true; dibujarTonos(); }
    else if (a === "fx") { v.fotos.splice(k, 1); v.abierto = true; ED.sucio = true; dibujarTonos(); }
    else if (a === "vx") { v.video = false; v.quitar_video = true; v.abierto = true; ED.sucio = true; dibujarTonos(); }
    else if (a === "borrarP") { if (!seguro(b, "Toca otra vez para mandarlo a la papelera")) return; ocupado(b, api("DELETE", "producto/" + ED.id)).then(function () { ED.sucio = false; aviso("Está en la papelera"); resumen(); location.hash = "#productos"; }).catch(malo); }
    else if (a === "st") moverStock(b);
    else if (a === "csv") csv();
    else if (a === "salir") fetch("/api/auth/salir", { method: "POST" }).then(function () { location.href = "/"; });
    else if (a === "aqui") navigator.geolocation.getCurrentPosition(function (p) { $('[name="origen"]').value = p.coords.latitude.toFixed(5) + ", " + p.coords.longitude.toFixed(5); }, function () { aviso("No pudimos leer tu ubicación.", true); }, { enableHighAccuracy: true });
    else if (a === "zx" || a === "mx" || a === "cx" || a === "ex") { if (!seguro(b)) return; var id = b.closest("[data-id]").dataset.id, w = { zx: ["zona/", ajustes], mx: ["marca/", categorias], cx: ["categoria/", categorias], ex: ["equipo/", equipo] }[a]; ocupado(b, api("DELETE", w[0] + encodeURIComponent(id))).then(function () { aviso("Listo"); resumen(); return w[1](); }).catch(malo); }
  });
  var tm;
  document.addEventListener("input", function (ev) {
    var x = ev.target, i = x.dataset.i;
    if (i) { clearTimeout(tm); var q = x.value; tm = setTimeout(function () { if (i === "qp") { QP = q; pedidos().catch(malo); } if (i === "qc") { QC = q; clientas().catch(malo); } if (i === "qpr") { QPR = q; listaP(); } if (i === "qs") { QS = q; listaS(); } }, i === "qp" || i === "qc" ? 350 : 120); return; }
    if (!ED) return;
    if (x.dataset.p) { ED[x.dataset.p] = x.type === "checkbox" ? x.checked : x.value; ED.sucio = true; ED.salir = 0; }
    if (x.dataset.v) {
      var d = x.closest("[data-t]"), v = ED.variantes[+d.dataset.t], c = x.dataset.v; v[c] = c === "precio" ? num(x.value) : c === "stock" ? (x.value.trim() === "" ? NaN : Number(x.value)) : x.value; ED.sucio = true; ED.salir = 0;
      if (c === "nombre") $("summary b", d).textContent = x.value || "Tono nuevo"; if (c === "hex") $(".bola", d).style.background = x.value;
    }
  });
  document.addEventListener("toggle", function (ev) { var d = ev.target.closest && ev.target.closest("[data-t]"); if (d && ED && ED.variantes[+d.dataset.t]) ED.variantes[+d.dataset.t].abierto = d.open; }, true);
  document.addEventListener("change", function (ev) {
    var x = ev.target;
    if (x.dataset.f && x.files && x.files.length) { subir(ED.variantes[+x.closest("[data-t]").dataset.t], Array.prototype.slice.call(x.files)); return; }
    if (x.dataset.c) { var p = {}, val = x.dataset.c === "delivery" ? num(x.value) : x.value; if (typeof val === "number" && isNaN(val)) { aviso("Ese monto no es válido.", true); return; } p[x.dataset.c] = val; api("PATCH", "pedido/" + x.closest(".ped").dataset.id, p).then(function () { aviso("Guardado"); if (x.dataset.c === "delivery") return pedidos(); }).catch(malo); }
  });
  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, b = $('button[type="submit"]', f), s = f.dataset.s, id = f.dataset.id;
    if (f.id === "fp") { guardar(b); return; }
    var go = function (m, u, d, v) { ocupado(b, api(m, u, d)).then(function () { aviso("Guardado"); resumen(); return v(); }).catch(malo); };
    if (s === "gen") go("PUT", "ajustes", { whatsapp: f.whatsapp.value, tasa_bcv: num(f.tasa.value) }, ajustes);
    if (s === "del") { var o = f.origen.value.split(",").map(function (x) { return parseFloat(x); }); go("PUT", "ajustes", { delivery: { modo: f.modo.value, base: num(f.base.value), por_km: num(f.por_km.value), minimo: num(f.minimo.value), max_km: num(f.max_km.value), gratis_desde: num(f.gratis.value), origen: o.length === 2 && !isNaN(o[0]) && !isNaN(o[1]) ? { lat: o[0], lng: o[1] } : null } }, ajustes); }
    if (s === "zona") go(id ? "PUT" : "POST", "zona" + (id ? "/" + id : ""), { nombre: f.nombre.value, tarifa: num(f.tarifa.value) }, ajustes);
    if (s === "marca") go("PUT", "marca/" + id, { nombre: f.nombre.value }, categorias);
    if (s === "cat") go(id ? "PUT" : "POST", "categoria" + (id ? "/" + id : ""), { nombre: f.nombre.value, titulo: f.titulo.value, intro: f.intro.value, kw: f.kw.value }, categorias);
    if (s === "equipo") go("POST", "equipo", { correo: f.correo.value, rol: f.rol.value }, equipo);
  });
  window.addEventListener("beforeunload", function (ev) { if (ED && ED.sucio) { ev.preventDefault(); ev.returnValue = ""; } });
  window.addEventListener("hashchange", ruta);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && main) { resumen().catch(function () {}); if (location.hash === "#pedidos" && !$("#lp :focus")) pedidos().catch(function () {}); } });
  resumen().then(ruta).catch(function (e) { app.innerHTML = '<p class="cargando">' + esc(e.message) + ' <a href="/admin/">Recargar</a></p>'; });
})();
