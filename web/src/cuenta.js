/* Belavi — página "Tu cuenta": entrar con Google, datos y pedidos. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); }, box = $(".js-cuenta"); if (!box) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var usd = function (n) { return "$" + Number(n).toFixed(2); };
  var EST = { nuevo: "Recibido", confirmado: "Confirmado", pagado: "Pagado", en_camino: "En camino", entregado: "Entregado", cancelado: "Cancelado" };
  var ERR = { cancelado: "No terminaste de entrar. Cuando quieras, intenta otra vez.", sesion: "Se venció el intento de entrar. Prueba otra vez.", google: "Google no nos confirmó tu cuenta. Intenta de nuevo en un momento.", no_admin: "El panel es solo para el equipo de Belavi y este correo no está en la lista. Tu cuenta funciona normal: puedes ver la tienda, comprar y seguir tus pedidos." };
  var qs = new URLSearchParams(location.search), er = $(".js-c-error");
  if (ERR[qs.get("error")]) { er.textContent = ERR[qs.get("error")]; er.hidden = false; }
  if (qs.get("panel")) { $(".js-google").href = "/api/auth/entrar?next=admin"; $(".js-c-tit").textContent = "Entrada del equipo de Belavi"; $(".js-c-sub").textContent = "El panel es solo para los correos autorizados. Si eres clienta, no lo necesitas: puedes ver la tienda y comprar sin entrar."; $(".js-c-tienda").hidden = false; }
  if (qs.has("error")) history.replaceState(null, "", location.pathname);
  if (/Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|; wv\)/i.test(navigator.userAgent)) { $(".js-inapp").hidden = false; $(".js-google").hidden = true; }
  $(".js-copy").addEventListener("click", function () { var b = this; navigator.clipboard.writeText(location.origin + "/cuenta/").then(function () { b.textContent = "Copiado"; }, function () { b.textContent = location.host + "/cuenta"; }); });
  function api(m, u, d) {
    return fetch("/api/" + u, { method: m, headers: d ? { "content-type": "application/json" } : {}, body: d ? JSON.stringify(d) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "No pudimos conectarnos. Intenta de nuevo."); e.status = r.status; throw e; } return j; });
    });
  }
  function fuera() { $(".js-c-load").hidden = true; $(".js-c-out").hidden = false; $(".js-c-in").hidden = true; }
  function pedidos() {
    api("GET", "cuenta/pedidos").then(function (d) {
      $(".cta-grid").classList.toggle("con", !!d.pedidos.length); /* con pedidos, en el teléfono salen primero */
      $(".js-c-pedidos").innerHTML = d.pedidos.length ? d.pedidos.map(function (p) {
        return '<div class="card summary"><div class="r"><b>' + esc(p.codigo) + '</b><span class="tag">' + esc(EST[p.estado]) + '</span></div><p class="small">' + new Date(p.creado).toLocaleDateString("es-VE", { day: "numeric", month: "long", year: "numeric" }) + "</p>" +
          p.items.map(function (i) { return '<div class="r"><span>' + i.q + "× " + esc(i.titulo) + " (" + esc(i.tono) + ")</span><span>" + usd(i.precio * i.q) + "</span></div>"; }).join("") +
          '<div class="r" style="border-top:1px solid var(--bl-border);margin-top:8px;padding-top:10px"><span>Total' + (p.delivery == null ? " sin envío" : "") + '</span><b>' + usd(p.subtotal + (p.delivery || 0)) + "</b></div></div>";
      }).join("") : '<div class="cta-card cta-vacio"><p class="serif">Aquí vas a ver tus pedidos y en qué van.</p><a class="btn btn-secondary btn-sm" href="../tienda/">Ver catálogo</a></div>';
    }).catch(function () { $(".js-c-pedidos").innerHTML = '<p class="serif">No pudimos cargar tus pedidos. Recarga la página.</p>'; });
  }
  /* ---------- tus datos: una pregunta a la vez, todo opcional ---------- */
  var U = null, caja = $(".js-c-datos"), MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var tel = function (t) { return t.replace(/^\+58(\d{3})(\d{3})(\d{4})$/, "0$1 $2 $3"); };
  var fcum = function (c) { var p = c.split("-").slice(-2); return +p[1] + " de " + MES[p[0] - 1]; };
  var ops = function (n, l, v) { return '<div class="cta-ops">' + l.map(function (o) { return '<label><input type="radio" name="' + n + '" value="' + esc(o[0]) + '"' + (o[0] === v ? " checked" : "") + "><span>" + esc(o[1]) + "</span></label>"; }).join("") + "</div>"; };
  var GEN = [["mujer", "Mujer"], ["hombre", "Hombre"], ["prefiero_no_decir", "Prefiero no decirlo"]];
  var P = [
    { k: "nombre", t: "¿Cómo te llamamos?", p: "Para saludarte bien y ponerle tu nombre al paquete.", l: "Tu nombre", bela: 3,
      html: function () { return '<div class="cta-dos"><label>Nombre<input class="input" name="nombre" autocomplete="given-name" maxlength="60" value="' + esc(U.nombre) + '"></label><label>Apellido<input class="input" name="apellido" autocomplete="family-name" maxlength="60" value="' + esc(U.apellido) + '"></label></div>'; },
      lee: function (f) { return { nombre: f.nombre.value.trim(), apellido: f.apellido.value.trim() }; }, ve: function () { return (U.nombre + " " + U.apellido).trim(); }, nada: { nombre: "", apellido: "" } },
    { k: "telefono", t: "¿A qué WhatsApp te escribimos?", p: "Solo para confirmar tu pedido y avisarte cuándo sale. No lo usamos para promos si tú no quieres.", l: "Tu WhatsApp", bela: 2,
      html: function () { return '<label>WhatsApp<input class="input" name="telefono" type="tel" inputmode="tel" autocomplete="tel" placeholder="0414 000 0000" value="' + esc(tel(U.telefono)) + '"></label>'; },
      lee: function (f) { return { telefono: f.telefono.value.trim() }; }, ve: function () { return tel(U.telefono); }, nada: { telefono: "" } },
    { k: "zona", t: "¿A dónde te lo llevamos?", p: "Lo dejamos listo para que no lo escribas en cada pedido.", l: "Tu entrega", bela: 4,
      html: function () { return ops("zona", U.zonas.map(function (z) { return [z, z]; }), U.zona) + '<label>Una pista para llegar<input class="input" name="referencia" maxlength="200" placeholder="Ej. frente a la panadería, portón blanco" value="' + esc(U.referencia) + '"></label>'; },
      lee: function (f) { var z = f.querySelector('[name="zona"]:checked'); return { zona: z ? z.value : "", referencia: f.referencia.value.trim() }; }, ve: function () { return [U.zona, U.referencia].filter(Boolean).join(", "); }, nada: { zona: "", referencia: "" } },
    { k: "cumple", t: "¿Cuándo cumples años?", p: "Para tenerte presente ese día. El año te lo guardas tú.", l: "Tu cumpleaños", bela: 5,
      html: function () { var c = (U.cumple || "").split("-").slice(-2), o = '<option value="">Día</option>'; for (var i = 1; i < 32; i++) o += "<option" + (+c[1] === i ? " selected" : "") + ">" + i + "</option>"; return '<div class="cta-dos"><label>Día<select class="input" name="dia">' + o + '</select></label><label>Mes<select class="input" name="mes"><option value="">Mes</option>' + MES.map(function (m, j) { return '<option value="' + (j + 1) + '"' + (+c[0] === j + 1 ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select></label></div>"; },
      lee: function (f) { var d = f.dia.value, m = f.mes.value; if (!d && !m) return { cumple: "" }; if (!d || !m) throw new Error("Falta " + (d ? "el mes." : "el día.")); return { cumple: "--" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2) }; }, ve: function () { return U.cumple ? fcum(U.cumple) : ""; }, nada: { cumple: "" } },
    { k: "genero", t: "¿Cómo te identificas?", p: "Nos ayuda a saber quién nos visita y qué traer.", l: "Cómo te identificas", bela: 2,
      html: function () { return ops("genero", GEN, U.genero); }, lee: function (f) { var g = f.querySelector('[name="genero"]:checked'); return { genero: g ? g.value : "" }; }, ve: function () { return (GEN.filter(function (g) { return g[0] === U.genero; })[0] || [])[1] || ""; }, nada: { genero: "" } },
    { k: "promos", t: "¿Te avisamos cuando llegue algo nuevo?", p: "Lanzamientos y promos por WhatsApp o correo. Lo apagas aquí cuando quieras.", l: "Novedades y promos", bela: 3,
      html: function () { return ops("promos", [["si", "Sí, avísenme"], ["no", "No, gracias"]], U.promos ? "si" : U.listo ? "no" : ""); }, lee: function (f) { var g = f.querySelector('[name="promos"]:checked'); return { promos: !!g && g.value === "si" }; }, ve: function () { return U.promos ? "Sí, avísenme" : "No, por ahora"; }, nada: { promos: false } }
  ];
  var CAND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/></svg>';
  var calma = '<p class="cta-calma">' + CAND + '<span>Todo es opcional y solo lo ve el equipo de Belavi. No vendemos tus datos. Los cambias o los borras cuando quieras. <a href="../privacidad/">Cómo los cuidamos</a></span></p>';
  function hola() { $(".js-c-hola").innerHTML = "Hola" + (U.nombre ? ', <span class="pill pill-fuscia">' + esc(U.nombre.split(" ")[0]) + "</span>" : ""); }
  function pregunta(i, suelta) {
    var q = P[i], ult = i === P.length - 1, lleno = !!q.ve() && q.k !== "promos";
    caja.innerHTML = '<form class="cta-card" novalidate>' + (suelta ? "" : '<div class="cta-paso" role="img" aria-label="Pregunta ' + (i + 1) + " de " + P.length + '">' + P.map(function (_, j) { return "<i" + (j <= i ? ' class="on"' : "") + "></i>"; }).join("") + "</div>") +
      '<div class="cta-q"><img src="../brand/mascota-pose-' + q.bela + '.svg" alt="" width="120" height="150"><div><h2 tabindex="-1">' + q.t + '</h2><p class="serif">' + q.p + "</p></div></div>" + '<div class="cta-campos">' + q.html() + '</div><p class="err" role="alert" hidden></p><div class="cta-bots"><button class="btn btn-primary" type="submit">' + (suelta ? "Guardar" : ult ? "Terminar" : "Guardar y seguir") + "</button>" + (suelta ? '<button class="link-btn" type="button" data-x="volver">Volver sin cambiar</button>' + (lleno ? '<button class="link-btn" type="button" data-x="quitar">Quitar este dato</button>' : "") : '<button class="link-btn" type="button" data-x="saltar">' + (ult ? "Ahora no" : "Saltar esta") + "</button>") + "</div>" + (i && !suelta ? '<button class="link-btn cta-atras" type="button" data-x="atras">Volver a la anterior</button>' : "") + "</form>" + calma;
    var f = caja.querySelector("form"), er2 = f.querySelector(".err"), b = f.querySelector('[type="submit"]');
    var sigue = function () { if (suelta) return resumen("Guardado"); if (!ult) { pregunta(i + 1); caja.querySelector("h2").focus({ preventScroll: true }); return; } return fin(); };
    var fin = function () { return api("PUT", "cuenta", { promos: U.promos, listo: true }).then(function () { U.listo = true; resumen(); }); };
    var manda = function (d) { b.disabled = true; er2.hidden = true; return api("PUT", "cuenta", d).then(function () { return api("GET", "cuenta"); }).then(function (n) { U = n; hola(); return sigue(); }).catch(function (e) { er2.textContent = e.message; er2.hidden = false; b.disabled = false; }); };
    f.addEventListener("submit", function (ev) { ev.preventDefault(); try { manda(q.lee(f)); } catch (e) { er2.textContent = e.message; er2.hidden = false; } });
    f.addEventListener("input", function () { er2.hidden = true; });
    f.addEventListener("click", function (ev) {
      var x = ev.target.closest("[data-x]"); x = x && x.dataset.x; if (!x) return;
      if (x === "saltar") { if (ult) fin().catch(function (e) { er2.textContent = e.message; er2.hidden = false; }); else sigue(); }
      if (x === "atras") pregunta(i - 1); if (x === "volver") resumen(); if (x === "quitar") manda(q.nada);
    });
  }
  function resumen(msg) {
    var faltan = P.filter(function (q) { return !q.ve(); }).length;
    caja.innerHTML = '<div class="cta-card"><div class="cta-q"><img src="../brand/mascota-pose-' + (faltan ? 2 : 5) + '.svg" alt="" width="120" height="150"><div><h2>' + (msg ? esc(msg) : "Tus datos") + '</h2><p class="serif">' + (faltan ? "Lo que dejaste en blanco se queda así, sin problema. Si un día quieres, lo agregas aquí." : "Con esto tu próximo pedido ya sale casi lleno.") + '</p></div></div><ul class="cta-lista">' + P.map(function (q, i) { var v = q.ve(); return '<li><button type="button" data-q="' + i + '"><span><small>' + q.l + "</small><b" + (v ? "" : ' class="no"') + ">" + (v ? esc(v) : "Sin llenar") + "</b></span><em>" + (v ? "Cambiar" : "Agregar") + "</em></button></li>"; }).join("") + "</ul></div>" + calma;
    if (msg) setTimeout(function () { var h = caja.querySelector(".cta-q h2"); if (h && h.textContent === msg) h.textContent = "Tus datos"; }, 2200);
  }
  caja.addEventListener("click", function (ev) { var b = ev.target.closest("[data-q]"); if (b) pregunta(+b.dataset.q, true); });
  api("GET", "cuenta").then(function (u) {
    U = u; $(".js-c-load").hidden = true; $(".js-c-in").hidden = false; $(".js-c-out").hidden = true; $(".js-c-h1").hidden = true;
    $(".js-c-mail").textContent = u.correo; $(".js-c-admin").hidden = !u.admin; hola();
    if (u.listo) resumen(); else { var i = 0; if (u.telefono || u.zona || u.cumple || u.genero) for (i = 0; i < P.length - 1 && P[i].ve();) i++; pregunta(i); }
    pedidos();
  }).catch(function (e) { fuera(); if (e.status !== 401) { er.textContent = e.message; er.hidden = false; } });
  $(".js-c-salir").addEventListener("click", function () { api("POST", "auth/salir").then(function () { location.href = "/cuenta/"; }); });
  var bo = $(".js-c-borrar"), seguro = false;
  bo.addEventListener("click", function () {
    if (!seguro) { seguro = true; bo.textContent = "Toca otra vez para borrar tu cuenta y tus datos"; setTimeout(function () { seguro = false; bo.textContent = "Borrar mi cuenta"; }, 6000); return; }
    api("DELETE", "cuenta").then(function () { location.href = "/"; }).catch(function (e) { var m = $(".js-c-ferr"); m.textContent = e.message; m.hidden = false; });
  });
})();
