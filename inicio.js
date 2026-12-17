// INICIO: el menú principal de River Haxball. Usa lo que ya tiene interfaz.html (river, $, esc, abrir, cerrar,
// abrirVisor, avisar, aj) y se carga después de su script.
"use strict";
(() => {
  const ini = $("inicio");
  const CARTELES = ["¡Ahora con IA!", "Ole, ole, ole", "F9 y queda en la historia", "Rec o no pasó", "Banda roja, corazón blanco",
    "Probá Entrenar", "El más grande", "Desde 1901", "¿Y el gol de la fecha?", "Sin lag no hay excusa", "Vamos River"];
  let elegida = 0, abierto = false, proximo = null, club = null, noticias = null, reloj = null;

  const OPCIONES = [
    { id: "jugar", t: "Jugar", d: "Las salas de Haxball, tus favoritas y las que visitaste.", cta: "Ver las salas",
      ir: () => cerrarInicio(), extra: extraJugar },
    { id: "partido", t: "Partido del club", d: "El próximo oficial o amistoso de River Camp.", cta: "Ir al partido",
      ir: () => abrir("jugar"), extra: extraPartido },
    { id: "entrenar", t: "Entrenar", d: "Un partido contra la IA de River, en tu PC y sin internet. Elegí formato y dificultad.", cta: "Entrar a la cancha",
      ir: () => { cerrarInicio(); river.entrenar(); }, extra: extraEntrenar },
    { id: "sala", t: "Crear sala", d: "Ofis, amis o trains con el script del club: goles anunciados, rec automática y equipos parejos.", cta: "Armar la sala",
      ir: () => abrir("sala") },
    { id: "recs", t: "Repeticiones", d: "Tus recs con posesión, remates, pases, mapa de calor y los lujos marcados en la línea de tiempo. Llega en la próxima versión.",
      pronto: true },
    { id: "clips", t: "Clips", d: "Las jugadas que guardaste con F9, para verlas y compartirlas.", cta: "Ver mis clips", ir: () => abrirVisor() },
    { id: "perfil", t: "Perfil", d: "Tus nicks con avatar, bandera y extrapolación, y tu cuenta de Discord.", cta: "Ver perfiles", ir: () => abrir("perfiles") },
    { id: "ajustes", t: "Ajustes", d: "Vista, sonido, teclas, chat, efectos de River y todo lo de la app.", cta: "Abrir ajustes", ir: () => abrir("ajustes") },
  ];

  // ---------- el menú ----------
  const lista = $("opcionesIni");
  OPCIONES.forEach((o, i) => {
    const li = document.createElement("li");
    li.className = "opcion-ini"; li.setAttribute("role", "option"); li.id = "ini-" + o.id;
    li.style.animationDelay = `${0.12 + i * 0.045}s`;
    li.innerHTML = `<span>${esc(o.t)}</span>${o.pronto ? '<span class="pronto">Pronto</span>' : ""}<kbd>${i + 1}</kbd>`;
    li.addEventListener("mouseenter", () => elegir(i));
    li.addEventListener("click", () => { elegir(i); entrar(); });
    lista.append(li);
  });

  function elegir(i, foco) {
    i = (i + OPCIONES.length) % OPCIONES.length;
    const cambio = i !== elegida || foco;
    elegida = i;
    lista.querySelectorAll(".opcion-ini").forEach((li, k) => { li.classList.toggle("elegida", k === i); li.setAttribute("aria-selected", String(k === i)); });
    ini.setAttribute("aria-activedescendant", "ini-" + OPCIONES[i].id);
    const li = lista.children[i + 1]; // el 0 es la banda
    $("bandaIni").style.transform = `translateY(${li.offsetTop}px) skewX(-24deg)`;
    $("bandaIni").style.height = li.offsetHeight + "px";
    if (cambio) pintarTarjeta();
    try { localStorage.setItem("inicio.elegida", String(i)); } catch { /* sin almacenamiento */ }
  }
  function entrar() {
    const o = OPCIONES[elegida];
    if (o.pronto) return avisar("Las repeticiones con estadísticas llegan en la próxima versión.");
    o.ir();
  }

  // ---------- la tarjeta del centro ----------
  function pintarTarjeta() {
    const o = OPCIONES[elegida], t = $("tarjetaIni");
    $("tituloIni").textContent = o.t;
    $("descIni").textContent = o.d;
    $("ctaIni").hidden = !o.cta;
    if (o.cta) $("ctaTxt").textContent = o.cta;
    $("extraIni").replaceChildren();
    if (o.extra) o.extra($("extraIni"));
    t.classList.remove("cambia"); void t.offsetWidth; t.classList.add("cambia");
  }
  const nodo = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d; };

  function extraJugar(caja) {
    const recientes = (aj?.salasRecientes || []).slice(0, 4);
    if (!recientes.length) { caja.append(nodo('<p class="sec-ini">Cuando entres a salas, las últimas aparecen acá para volver con un clic.</p>')); return; }
    const d = nodo('<p class="sec-ini" style="margin:0 0 8px">Volver a una sala</p><div class="salas-ini"></div>');
    for (const s of recientes) {
      const b = document.createElement("button");
      b.textContent = s.nombre || s.codigo; b.title = "Entrar a " + (s.nombre || s.codigo);
      b.onclick = (e) => { e.stopPropagation(); cerrarInicio(); river.sala(s.codigo); };
      d.querySelector(".salas-ini").append(b);
    }
    caja.append(d);
  }
  function falta(ts) {
    const min = Math.round((ts * 1000 - Date.now()) / 60000);
    if (min <= 0) return "Ya empezó";
    if (min < 60) return `En ${min} min`;
    if (min < 1440) return `En ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
    return `En ${Math.floor(min / 1440)} días`;
  }
  function extraPartido(caja) {
    if (!proximo) { caja.append(nodo('<p class="sec-ini">No hay partido programado. Cuando River Bot publique uno, aparece acá con la cuenta regresiva.</p>')); return; }
    const f = new Date(proximo.ts * 1000);
    const dia = f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "numeric" });
    const hora = f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const tipo = proximo.liga || ({ ofi: "Oficial", amistoso: "Amistoso" }[proximo.tipo] || "Partido");
    caja.append(nodo(`<div class="vs-ini">River <i>vs</i> ${esc(proximo.rival || "rival a confirmar")}</div>
      <div class="cuando-ini"><span>${esc(tipo)}${proximo.modo ? " · " + esc(proximo.modo) : ""} · ${esc(dia)}, ${esc(hora)}</span>
      <span class="cuenta-ini" id="cuentaIni">${esc(falta(proximo.ts))}</span></div>`));
  }
  function extraEntrenar(caja) {
    let nivel = 3, formato = 5;
    try { nivel = JSON.parse(localStorage.getItem("entrenar.nivel")) ?? 3; formato = JSON.parse(localStorage.getItem("entrenar.formato")) ?? 5; } catch { /* lo de siempre */ }
    caja.append(nodo(`<p class="sec-ini">La última vez: ${formato} vs ${formato}, dificultad ${nivel === "max" ? "Máximo" : nivel}. La IA aprendió mirando los partidos del club.</p>`));
  }

  // ---------- la columna del club ----------
  function pintarClub() {
    const r = $("resultadosIni");
    const res = club?.resultados || [];
    $("recordIni").textContent = typeof club?.record === "string" ? club.record : "";
    r.replaceChildren(...(res.length ? res.map((x) => {
      const cual = x.gf > x.gc ? "g" : x.gf < x.gc ? "p" : "e";
      return nodo(`<div class="res-ini"><b class="${cual}">${{ g: "G", e: "E", p: "P" }[cual]}</b><span>${x.gf}-${x.gc}</span><em>vs ${esc(x.rival || "")}</em></div>`).firstElementChild;
    }) : [nodo('<p class="vacio-ini">Todavía no hay resultados.</p>').firstElementChild]));
    const n = $("noticiasIni");
    const items = [...(noticias?.club || []).slice(0, 2).map((x) => ({ texto: x.texto, sub: x.autor ? "Discord · " + x.autor : "Discord del club", link: x.link })),
      ...(noticias?.river || []).slice(0, 3).map((x) => ({ texto: x.titulo, sub: x.medio || "River", link: x.link }))];
    n.replaceChildren(...(items.length ? items.map((x) => {
      const b = document.createElement("button");
      b.innerHTML = `${esc(String(x.texto || "").slice(0, 110))}<small>${esc(x.sub)}</small>`;
      if (x.link) b.onclick = () => river.abrirNoticia(x.link);
      return b;
    }) : [nodo('<p class="vacio-ini">Sin noticias por ahora.</p>').firstElementChild]));
  }
  async function traer() {
    const [p, c, n] = await Promise.all([river.proximoPartido().catch(() => null), river.clubResumen().catch(() => null), river.noticias().catch(() => null)]);
    proximo = p; club = c; noticias = n;
    pintarClub(); pintarTarjeta(); pintarYo();
  }
  function pintarYo() {
    const p = (aj?.perfiles || []).find((x) => x.id === aj.perfilActivo);
    const nombre = p?.nombre || aj?.discordCuenta?.nombre || "Tu perfil";
    $("nickIni").textContent = nombre;
    $("discoIni").textContent = (p?.avatar || nombre.slice(0, 2)).slice(0, 2);
    $("subYoIni").textContent = p ? "Perfil activo · tocá para cambiar" : "Creá tu perfil";
  }

  // ---------- el estadio: la IA jugando en vivo ----------
  const lienzo = $("estadioIni"), ctx = lienzo.getContext("2d");
  let cancha = null, cuadro = null, dibujando = false;
  river.alFondo((c) => { cuadro = c; });
  function dibujarEstadio() {
    if (!abierto) { dibujando = false; return; }
    requestAnimationFrame(dibujarEstadio);
    if (!cancha || !cuadro || !cuadro.p) return;
    const W = lienzo.width = lienzo.clientWidth, H = lienzo.height = lienzo.clientHeight;
    const f = cancha.fondo, esc2 = Math.min(W / (2 * cancha.ancho + 40), H / (2 * cancha.alto + 40));
    ctx.setTransform(esc2, 0, 0, esc2, W / 2, H / 2);
    ctx.fillStyle = "#0c1410"; ctx.fillRect(-cancha.ancho - 40, -cancha.alto - 40, 2 * cancha.ancho + 80, 2 * cancha.alto + 80);
    ctx.fillStyle = f.color || "#5d7a4a"; ctx.fillRect(-f.ancho, -f.alto, 2 * f.ancho, 2 * f.alto);
    const fr = (2 * f.ancho) / 14; ctx.fillStyle = "rgba(0,0,0,.09)";
    for (let i = 0; i < 14; i += 2) ctx.fillRect(-f.ancho + i * fr, -f.alto, fr, 2 * f.alto);
    ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.75)";
    for (const [x0, y0, x1, y1, cx, cy] of cancha.lineas) {
      ctx.beginPath();
      if (cx == null) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      else ctx.arc(cx, cy, Math.hypot(x0 - cx, y0 - cy), Math.atan2(y0 - cy, x0 - cx), Math.atan2(y1 - cy, x1 - cx));
      ctx.stroke();
    }
    for (const [x, y, r, eq] of cuadro.p.map((q) => [q[2], q[3], q[4], q[1]])) {
      ctx.beginPath(); ctx.ellipse(x + 4, y + 6, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill(); // sombra
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      if (eq === 1) { ctx.fillStyle = "#f4f4f5"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.strokeStyle = "#e30613"; ctx.lineWidth = r * 0.55;
        ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.stroke(); }
      else { ctx.fillStyle = "#1d1f26"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
      ctx.restore();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = "#000"; ctx.stroke();
    }
    const [bx, by, br] = cuadro.b;
    ctx.beginPath(); ctx.arc(bx, by, br + 6, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,225,77,.18)"; ctx.fill();
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = "#ffe14d"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#000"; ctx.stroke();
  }

  // ---------- abrir y cerrar ----------
  async function abrirInicio() {
    if (abierto) return;
    abierto = true;
    if (abierta) cerrar();
    ini.hidden = false; ini.classList.remove("entra"); void ini.offsetWidth; ini.classList.add("entra");
    document.querySelector(".escudo")?.classList.add("activo");
    river.panel(true);
    let guardada = 0; try { guardada = Number(localStorage.getItem("inicio.elegida")) || 0; } catch { /* nada */ }
    requestAnimationFrame(() => elegir(guardada, true));
    $("cartelIni").textContent = CARTELES[Math.floor(Math.random() * CARTELES.length)];
    ini.focus();
    traer();
    clearInterval(reloj);
    reloj = setInterval(() => { const c = $("cuentaIni"); if (c && proximo) c.textContent = falta(proximo.ts); }, 30000);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cancha = await river.inicioFondo(true).catch(() => null);
      if (!dibujando && abierto) { dibujando = true; dibujarEstadio(); }
    }
  }
  function cerrarInicio() {
    if (!abierto) return;
    abierto = false; ini.hidden = true; clearInterval(reloj);
    document.querySelector(".escudo")?.classList.remove("activo");
    river.inicioFondo(false).catch(() => {});
    if (!abierta) river.panel(false);
  }
  window.inicioAbierto = () => abierto;
  window.abrirInicio = abrirInicio;
  window.cerrarInicio = cerrarInicio;

  $("ctaIni").onclick = entrar;
  $("yoIni").onclick = () => abrir("perfiles");
  document.querySelector(".escudo").addEventListener("click", () => (abierto ? cerrarInicio() : abrirInicio()));
  // teclado: flechas para elegir, Enter para entrar, 1-8 directo, Esc a Haxball (si no hay un panel abierto encima)
  document.addEventListener("keydown", (e) => {
    if (!abierto || abierta || !$("visor").hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); elegir(elegida + (e.key === "ArrowDown" ? 1 : -1)); }
    else if (e.key === "Enter") { e.preventDefault(); entrar(); }
    else if (/^[1-8]$/.test(e.key)) { elegir(Number(e.key) - 1); entrar(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrarInicio(); }
  }, true);
  addEventListener("resize", () => abierto && elegir(elegida));

  // al arrancar la app, se abre en el Inicio (se puede apagar en Ajustes → General)
  river.ajustes().then((a) => { if (!a || a.abrirEnInicio !== false) abrirInicio(); }).catch(() => abrirInicio());
})();
