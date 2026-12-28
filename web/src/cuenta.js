/* Belavi — página "Tu cuenta": entrar con Google, datos y pedidos. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); }, box = $(".js-cuenta"); if (!box) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var usd = function (n) { return "$" + Number(n).toFixed(2); };
  var EST = { nuevo: "Recibido", confirmado: "Confirmado", pagado: "Pagado", en_camino: "En camino", entregado: "Entregado", cancelado: "Cancelado" };
  var ERR = { cancelado: "No terminaste de entrar. Cuando quieras, intenta otra vez.", sesion: "Se venció el intento de entrar. Prueba otra vez.", google: "Google no nos confirmó tu cuenta. Intenta de nuevo en un momento.", no_admin: "Esta cuenta no tiene acceso al panel de Belavi. Si formas parte del equipo, pide que agreguen tu correo." };
  var qs = new URLSearchParams(location.search), er = $(".js-c-error"), f = $(".js-c-form");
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
      $(".js-c-pedidos").innerHTML = d.pedidos.length ? d.pedidos.map(function (p) {
        return '<div class="card summary"><div class="r"><b>' + esc(p.codigo) + '</b><span class="tag">' + esc(EST[p.estado]) + '</span></div><p class="small">' + new Date(p.creado).toLocaleDateString("es-VE", { day: "numeric", month: "long", year: "numeric" }) + "</p>" +
          p.items.map(function (i) { return '<div class="r"><span>' + i.q + "× " + esc(i.titulo) + " (" + esc(i.tono) + ")</span><span>" + usd(i.precio * i.q) + "</span></div>"; }).join("") +
          '<div class="r" style="border-top:1px solid var(--bl-border);margin-top:8px;padding-top:10px"><span>Total' + (p.delivery == null ? " sin envío" : "") + '</span><b>' + usd(p.subtotal + (p.delivery || 0)) + "</b></div></div>";
      }).join("") : '<p class="serif">Todavía no tienes pedidos con esta cuenta. <a href="../tienda/">Ver catálogo</a></p>';
    }).catch(function () { $(".js-c-pedidos").innerHTML = '<p class="serif">No pudimos cargar tus pedidos. Recarga la página.</p>'; });
  }
  api("GET", "cuenta").then(function (u) {
    $(".js-c-load").hidden = true; $(".js-c-in").hidden = false; $(".js-c-out").hidden = true;
    $(".js-c-mail").textContent = u.correo; $(".js-c-admin").hidden = !u.admin; $(".js-c-nuevo").hidden = u.completo;
    ["nombre", "apellido", "genero", "cumple", "zona", "referencia"].forEach(function (k) { f[k].value = u[k]; });
    f.telefono.value = u.telefono.replace(/^\+58/, "0"); f.promos.checked = u.promos; f.cumple.max = new Date().toISOString().slice(0, 10);
    pedidos();
  }).catch(function (e) { fuera(); if (e.status !== 401) { er.textContent = e.message; er.hidden = false; } });
  f.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var b = f.querySelector('button[type="submit"]'), m = $(".js-c-ferr"), d = { promos: f.promos.checked };
    ["nombre", "apellido", "telefono", "genero", "cumple", "zona", "referencia"].forEach(function (k) { d[k] = f[k].value.trim(); });
    b.disabled = true; m.hidden = true;
    api("PUT", "cuenta", d).then(function () { b.textContent = "Guardado"; $(".js-c-nuevo").hidden = true; setTimeout(function () { b.textContent = "Guardar mis datos"; }, 2200); }).catch(function (e) { m.textContent = e.message; m.hidden = false; }).then(function () { b.disabled = false; });
  });
  $(".js-c-salir").addEventListener("click", function () { api("POST", "auth/salir").then(function () { location.href = "/cuenta/"; }); });
  var bo = $(".js-c-borrar"), seguro = false;
  bo.addEventListener("click", function () {
    if (!seguro) { seguro = true; bo.textContent = "¿Segura? Toca otra vez para borrar tu cuenta y tus datos"; setTimeout(function () { seguro = false; bo.textContent = "Borrar mi cuenta"; }, 6000); return; }
    api("DELETE", "cuenta").then(function () { location.href = "/"; }).catch(function (e) { var m = $(".js-c-ferr"); m.textContent = e.message; m.hidden = false; });
  });
})();
