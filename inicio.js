// INICIO: el menú principal de River Haxball. Usa lo que ya tiene interfaz.html (river, $, esc, abrir, cerrar,
// abrirVisor, avisar, aj) y se carga después de su script.
"use strict";
(() => {
  const ini = $("inicio");
  let elegida = 0, abierto = false, proximo = null, club = null, noticias = null, reloj = null;

  const OPCIONES = [
    { id: "jugar", t: "Jugar", d: "Las salas de Haxball, tus favoritas y las que visitaste.", cta: "Ver las salas",
      ir: () => cerrarInicio(), extra: extraJugar },
    { id: "partido", t: "Partido del club", d: "El próximo oficial o amistoso de River Camp.", cta: "Ir al partido",
      ir: () => abrir("jugar"), extra: extraPartido },
    { id: "entrenar", t: "Entrenar", d: "Un partido contra la IA de River, en tu PC y sin internet. Elegí mapa, cuántos juegan, formación y dificultad.", cta: "Entrar a la cancha",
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
    const sonar = i !== elegida && !foco;
    elegida = i;
    if (sonar) sonidoMover();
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
    sonidoEntrar();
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
    LED = ["RIVER CAMP #5", "VAMOS RIVER", ...(p ? [`PRÓXIMO: RIVER VS ${String(p.rival || "RIVAL").toUpperCase()}`] : []), "EL MÁS GRANDE", "RIVER HAXBALL"];
    pintarClub(); pintarTarjeta(); pintarYo();
  }
  function pintarYo() {
    const p = (aj?.perfiles || []).find((x) => x.id === aj.perfilActivo);
    const nombre = p?.nombre || aj?.discordCuenta?.nombre || "Tu perfil";
    $("nickIni").textContent = nombre;
    $("discoIni").textContent = (p?.avatar || nombre.slice(0, 2)).slice(0, 2);
    $("subYoIni").textContent = p ? "Perfil activo · tocá para cambiar" : "Creá tu perfil";
    const h = new Date().getHours(), momento = h < 6 ? "¿Uno más antes de dormir?" : h < 13 ? "¿Arrancamos con un partidito?" : h < 20 ? "¿Qué jugamos hoy?" : "¿Sale uno a la noche?";
    $("saludoIni").innerHTML = p || aj?.discordCuenta?.nombre ? `¡Hola, <b>${esc(nombre)}</b>! ${momento}` : momento;
  }

  // ---------- sonidos del menú: propios, hechos en el momento ----------
  // Notas de marimba suaves (seno + un parcial de madera que se apaga rápido), con un eco cortito. Cada opción del menú
  // es una nota de una escala pentatónica: subir y bajar suena a melodía y nunca desafina.
  let sonido = true, audio = null, eco = null;
  try { sonido = localStorage.getItem("inicio.sonido") !== "0"; } catch { /* prendido */ }
  const ESCALA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  function preparar() {
    if (audio) return;
    audio = new AudioContext();
    eco = audio.createDelay(); eco.delayTime.value = 0.13;
    const vuelta = audio.createGain(); vuelta.gain.value = 0.28;
    const filtro = audio.createBiquadFilter(); filtro.type = "lowpass"; filtro.frequency.value = 1800;
    eco.connect(filtro).connect(vuelta).connect(eco); vuelta.connect(audio.destination);
  }
  function nota(f, vol = 0.05, dur = 0.45, cuando = 0) {
    if (!sonido) return;
    try {
      preparar();
      const t = audio.currentTime + cuando, salida = audio.createGain(), filtro = audio.createBiquadFilter();
      filtro.type = "lowpass"; filtro.frequency.value = 2600;
      salida.gain.setValueAtTime(0, t); salida.gain.linearRampToValueAtTime(vol, t + 0.006); salida.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for (const [mult, g] of [[1, 1], [3.9, 0.22], [2, 0.08]]) {
        const o = audio.createOscillator(), og = audio.createGain();
        o.type = "sine"; o.frequency.value = f * mult;
        og.gain.setValueAtTime(g, t); og.gain.exponentialRampToValueAtTime(0.0001, t + (mult > 1 ? dur * 0.25 : dur));
        o.connect(og).connect(filtro); o.start(t); o.stop(t + dur + 0.05);
      }
      filtro.connect(salida); salida.connect(audio.destination); salida.connect(eco);
    } catch { /* sin audio */ }
  }
  const sonidoMover = () => nota(ESCALA[elegida % ESCALA.length], 0.045, 0.35);
  const sonidoEntrar = () => { nota(523.25, 0.05, 0.6); nota(783.99, 0.04, 0.7, 0.06); nota(1046.5, 0.03, 0.8, 0.12); };
  const sonidoAbrir = () => { nota(392, 0.03, 0.6); nota(587.33, 0.028, 0.6, 0.09); nota(783.99, 0.026, 0.8, 0.18); };
  function pintarSonido() { $("sonidoIni").setAttribute("aria-pressed", String(sonido)); }
  $("sonidoIni").onclick = () => { sonido = !sonido; try { localStorage.setItem("inicio.sonido", sonido ? "1" : "0"); } catch {} pintarSonido(); sonidoMover(); };
  pintarSonido();

  // ---------- la tribuna: hinchas rojos y blancos, banderas y la ola ----------
  const trib = $("tribunaIni"), tctx = trib.getContext("2d");
  const pap = $("papelitosIni"), pctx = pap.getContext("2d");
  let LED = ["RIVER CAMP #5", "VAMOS RIVER", "EL MÁS GRANDE", "RIVER HAXBALL"];
  let hinchas = [], banderas = [], papelitos = [], tamTrib = "";
  const azar = (a, b) => a + Math.random() * (b - a);
  let tiras = [], humos = [];
  function armarTribuna(W, H) {
    hinchas = []; banderas = []; tiras = []; humos = [];
    const alto = H * 0.47, gradas = 3;
    for (let g = 0; g < gradas; g++) {
      const y0 = alto * (0.15 + g * 0.27), filas = 6 + g * 2, paso = 5.5 + g * 1.6;
      for (let f = 0; f < filas; f++) {
        const y = y0 + f * paso * 0.9;
        for (let x = -10 + (f % 2) * paso / 2; x < W + 10; x += paso * azar(0.85, 1.1)) {
          const r = Math.random();
          hinchas.push({ x, y, r: paso * 0.46, c: r < 0.5 ? "#e30613" : r < 0.84 ? "#ffffff" : r < 0.93 ? "#f2c9a0" : "#2a2b30", fase: Math.random() * 6.3 });
        }
      }
      for (let k = 0; k < 2 + g; k++) banderas.push({ x: azar(0.3, 1) * W, y: y0 + azar(0, filas * paso * 0.5), w: azar(46, 80) + g * 14, h: azar(24, 36) + g * 6, fase: Math.random() * 6.3, raya: Math.random() < 0.5 });
    }
    // las tiras: cuelgan de la bandeja de arriba y caen en diagonal sobre la gente, rojas y blancas
    // en tandas, como los telones de tiras del Monumental (no una lluvia pareja)
    for (let tanda = W * 0.34; tanda < W; tanda += azar(150, 260)) {
      const n = Math.floor(azar(7, 13)), c = Math.random() < 0.6 ? "#e30613" : "#ffffff";
      for (let k = 0; k < n; k++) tiras.push({ x: tanda + k * azar(5, 8), largo: alto * azar(0.35, 0.6), c, fase: tanda / 50 + k * 0.3, ancho: azar(2, 3.5) });
    }
    // humo de bengalas rojas
    for (let k = 0; k < 4; k++) humos.push({ x: azar(0.4, 0.95) * W, y: alto * azar(0.2, 0.7), r: azar(60, 120), fase: Math.random() * 6.3 });
  }
  function dibujarTribuna(t) {
    const W = trib.clientWidth, H = trib.clientHeight;
    if (tamTrib !== W + "x" + H) { trib.width = W; trib.height = H; pap.width = W; pap.height = H; tamTrib = W + "x" + H; armarTribuna(W, H); }
    const alto = H * 0.47;
    tctx.clearRect(0, 0, W, H);
    // techo y gradas de cemento
    const dia = document.body.dataset.tema === "claro";
    tctx.fillStyle = dia ? "#3b3f48" : "#0b0d12"; tctx.fillRect(0, 0, W, alto * 0.1);
    for (let i = 0; i < W; i += 120) { tctx.fillStyle = dia ? "rgba(255,250,220,.9)" : "#fffbe8"; tctx.fillRect(i + 40, alto * 0.07, 34, 6);
      if (!dia) { tctx.fillStyle = "rgba(255,250,220,.08)"; tctx.beginPath(); tctx.moveTo(i + 40, alto * 0.08); tctx.lineTo(i - 40, alto); tctx.lineTo(i + 160, alto); tctx.lineTo(i + 74, alto * 0.08); tctx.fill(); } }
    tctx.fillStyle = dia ? "#c9c4ba" : "#2a2d35"; tctx.fillRect(0, alto * 0.1, W, alto * 0.9);
    for (let g = 0; g < 3; g++) { tctx.fillStyle = dia ? (g % 2 ? "#bdb7ac" : "#d4cfc6") : (g % 2 ? "#23262d" : "#30333c"); tctx.fillRect(0, alto * (0.13 + g * 0.27), W, alto * 0.27); }

    // la ola: cruza la cancha cada 9 segundos
    const ola = ((t / 9000) % 1.4 - 0.2) * W;
    for (const h of hinchas) {
      const d = h.x - ola, salto = 9 * Math.exp(-(d * d) / (2 * 70 * 70)) + Math.max(0, Math.sin(t / 260 + h.fase)) * 1.2;
      tctx.fillStyle = h.c; tctx.beginPath(); tctx.arc(h.x, h.y - salto, h.r, 0, 6.283); tctx.fill();
      if (salto > 5) { tctx.fillRect(h.x - h.r * 1.2, h.y - salto - h.r * 2.4, h.r * 0.5, h.r * 1.6); tctx.fillRect(h.x + h.r * 0.7, h.y - salto - h.r * 2.4, h.r * 0.5, h.r * 1.6); } // brazos arriba
    }
    // tiras
    tctx.lineCap = "round";
    for (const ti of tiras) {
      const vaiven = Math.sin(t / 1100 + ti.fase) * 7;
      tctx.strokeStyle = ti.c; tctx.globalAlpha = 0.6; tctx.lineWidth = ti.ancho;
      tctx.beginPath(); tctx.moveTo(ti.x, alto * 0.11);
      tctx.bezierCurveTo(ti.x + 6 + vaiven, alto * 0.11 + ti.largo * 0.35, ti.x - 18 + vaiven, alto * 0.11 + ti.largo * 0.7, ti.x - 10 + vaiven * 1.5, alto * 0.11 + ti.largo);
      tctx.stroke();
    }
    tctx.globalAlpha = 1;
    for (const b of banderas) {
      const flame = Math.sin(t / 380 + b.fase) * 0.12;
      tctx.save(); tctx.translate(b.x, b.y); tctx.transform(1, flame, 0, 1, 0, 0);
      tctx.fillStyle = "#fff"; tctx.fillRect(0, 0, b.w, b.h);
      tctx.fillStyle = "#e30613";
      if (b.raya) { tctx.beginPath(); tctx.moveTo(0, b.h * 0.2); tctx.lineTo(b.w * 0.8, b.h); tctx.lineTo(b.w * 0.45, b.h); tctx.lineTo(0, b.h * 0.6); tctx.fill(); }
      else { tctx.fillRect(0, b.h / 3, b.w, b.h / 3); }
      tctx.restore();
    }
    // humo rojo de las bengalas, que sube y se mueve despacio
    for (const h of humos) {
      const x = h.x + Math.sin(t / 3000 + h.fase) * 30, y = h.y - ((t / 60 + h.fase * 40) % 80), r = h.r * (1 + 0.15 * Math.sin(t / 1400 + h.fase));
      const g = tctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,70,60,.55)"); g.addColorStop(0.5, "rgba(230,40,40,.26)"); g.addColorStop(1, "rgba(200,20,20,0)");
      tctx.fillStyle = g; tctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      tctx.fillStyle = "rgba(255,220,180,.9)"; tctx.beginPath(); tctx.arc(h.x, h.y + 20, 3 + Math.random() * 1.5, 0, 6.283); tctx.fill(); // la bengala
    }
    // la pantalla LED abajo de la tribuna, con texto que corre
    const ledY = alto * 0.885, ledH = alto * 0.105;
    tctx.fillStyle = "#08090c"; tctx.fillRect(0, ledY, W, ledH);
    tctx.save(); tctx.beginPath(); tctx.rect(0, ledY, W, ledH); tctx.clip();
    tctx.font = `600 ${Math.round(ledH * 0.62)}px "Oswald River","Barlow Condensed",sans-serif`; tctx.textBaseline = "middle";
    const frase = LED.join("   ·   ") + "   ·   ", ancho = tctx.measureText(frase).width || 1;
    let x0 = -((t / 18) % ancho);
    for (let x = x0; x < W; x += ancho) {
      tctx.shadowColor = "#ff2a35"; tctx.shadowBlur = 8; tctx.fillStyle = "#ff3b45"; tctx.fillText(frase, x, ledY + ledH / 2);
    }
    tctx.restore();
  }
  function dibujarPapelitos(t) {
    const W = pap.width, H = pap.height;
    pctx.clearRect(0, 0, W, H);
    while (papelitos.length < 90) papelitos.push({ x: azar(0, W), y: azar(-H, 0), v: azar(0.4, 1.1), a: azar(0, 6.3), g: azar(0.02, 0.06), s: azar(4, 8), rojo: Math.random() < 0.4 });
    for (const p of papelitos) {
      p.y += p.v; p.x += Math.sin(t / 700 + p.a) * 0.5; p.a += p.g;
      if (p.y > H + 10) { p.y = -10; p.x = azar(0, W); }
      pctx.save(); pctx.translate(p.x, p.y); pctx.rotate(p.a); pctx.scale(1, Math.cos(p.a * 2));
      pctx.fillStyle = p.rojo ? "#e30613" : "#ffffff"; pctx.globalAlpha = 0.9; pctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
      pctx.restore();
    }
  }

  // ---------- la cancha: la IA jugando en vivo, de día ----------
  const lienzo = $("estadioIni"), ctx = lienzo.getContext("2d");
  let cancha = null, cuadro = null, dibujando = false;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  river.alFondo((c) => { cuadro = c; });
  function dibujarCancha() {
    if (!cancha || !cuadro || !cuadro.p) return;
    const W = lienzo.width = lienzo.clientWidth, H = lienzo.height = lienzo.clientHeight;
    const f = cancha.fondo, k = Math.min(W / (2 * cancha.ancho + 40), H / (2 * cancha.alto + 40));
    ctx.setTransform(k, 0, 0, k, W / 2, H / 2);
    const dia = document.body.dataset.tema === "claro";
    ctx.fillStyle = dia ? "#2f8a33" : "#1f6326"; ctx.fillRect(-cancha.ancho - 60, -cancha.alto - 60, 2 * cancha.ancho + 120, 2 * cancha.alto + 120);
    ctx.fillStyle = dia ? "#3fa743" : "#2b8a31"; ctx.fillRect(-f.ancho, -f.alto, 2 * f.ancho, 2 * f.alto);
    const fr = (2 * f.ancho) / 14; ctx.fillStyle = dia ? "#4bb64f" : "#33963a";
    for (let i = 0; i < 14; i += 2) ctx.fillRect(-f.ancho + i * fr, -f.alto, fr, 2 * f.alto);
    ctx.lineWidth = 4; ctx.strokeStyle = "#ffffff";
    for (const [x0, y0, x1, y1, cx, cy] of cancha.lineas) {
      ctx.beginPath();
      if (cx == null) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      else ctx.arc(cx, cy, Math.hypot(x0 - cx, y0 - cy), Math.atan2(y0 - cy, x0 - cx), Math.atan2(y1 - cy, x1 - cx));
      ctx.stroke();
    }
    for (const q of cuadro.p) {
      const [, eq, x, y, r] = q;
      ctx.beginPath(); ctx.ellipse(x + 5, y + 7, r, r * 0.75, 0, 0, 6.283); ctx.fillStyle = "rgba(0,40,0,.35)"; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.clip();
      if (eq === 1) { ctx.fillStyle = "#fff"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.strokeStyle = "#e30613"; ctx.lineWidth = r * 0.6;
        ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.stroke(); }
      else { ctx.fillStyle = "#2f6fe0"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
      ctx.restore();
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.lineWidth = 2.5; ctx.strokeStyle = "#141416"; ctx.stroke();
    }
    const [bx, by, br] = cuadro.b;
    ctx.beginPath(); ctx.ellipse(bx + 4, by + 5, br, br * 0.75, 0, 0, 6.283); ctx.fillStyle = "rgba(0,40,0,.35)"; ctx.fill();
    ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.283); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = "#141416"; ctx.stroke();
  }
  function dibujarTodo(t) {
    if (!abierto) { dibujando = false; return; }
    requestAnimationFrame(dibujarTodo);
    dibujarTribuna(quieto ? 0 : t);
    if (!quieto) dibujarPapelitos(t);
    dibujarCancha();
  }
  function arrancarDibujo() { if (!dibujando && abierto) { dibujando = true; requestAnimationFrame(dibujarTodo); } }

  // ---------- abrir y cerrar ----------
  async function abrirInicio() {
    if (abierto) return;
    abierto = true;
    if (abierta) cerrar();
    if (!$("visor").hidden && window.cerrarVisor) cerrarVisor(); // si no, el Inicio se abría debajo del visor de clips
    ini.hidden = false; ini.classList.remove("entra"); void ini.offsetWidth; ini.classList.add("entra");
    document.querySelector(".escudo")?.classList.add("activo");
    river.panel(true);
    let guardada = 0; try { guardada = Number(localStorage.getItem("inicio.elegida")) || 0; } catch { /* nada */ }
    requestAnimationFrame(() => elegir(guardada, true));
    sonidoAbrir();
    ini.focus();
    traer();
    clearInterval(reloj);
    reloj = setInterval(() => { const c = $("cuentaIni"); if (c && proximo) c.textContent = falta(proximo.ts); }, 30000);
    arrancarDibujo();
    cancha = await river.inicioFondo(true).catch(() => null);
  }
  function cerrarInicio() {
    if (!abierto) return;
    abierto = false; ini.hidden = true; clearInterval(reloj);
    document.querySelector(".escudo")?.classList.remove("activo");
    river.inicioFondo(false).catch(() => {});
    if (!abierta) river.panel(false);
  }
  river.alCerrarInicio?.(() => cerrarInicio());  // entraste a una sala: el Inicio no la tiene que tapar
  window.inicioAbierto = () => abierto;
  window.abrirInicio = abrirInicio;
  window.cerrarInicio = cerrarInicio;

  $("ctaIni").onclick = entrar;
  $("yoIni").onclick = () => abrir("perfiles");
  document.querySelector(".escudo").addEventListener("click", () => (abierto ? cerrarInicio() : abrirInicio()));
  // teclado: flechas para elegir, Enter para entrar, 1-8 directo, Esc a Haxball (si no hay un panel abierto encima)
  document.addEventListener("keydown", (e) => {
    const foco = document.activeElement; // escribir en un cuadro visible no mueve el menú (uno escondido de un panel cerrado, sí)
    if (!abierto || abierta || !$("visor").hidden || (/^(INPUT|TEXTAREA|SELECT)$/.test(foco?.tagName) && foco.offsetParent !== null)) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); elegir(elegida + (e.key === "ArrowDown" ? 1 : -1)); }
    else if (e.key === "Enter") { e.preventDefault(); entrar(); }
    else if (/^[1-8]$/.test(e.key)) { elegir(Number(e.key) - 1); entrar(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrarInicio(); }
  }, true);
  addEventListener("resize", () => abierto && elegir(elegida));

  // al arrancar la app, se abre en el Inicio (se puede apagar en Ajustes → General)
  river.ajustes().then((a) => { if (!a || a.abrirEnInicio !== false) abrirInicio(); }).catch(() => abrirInicio());
})();
