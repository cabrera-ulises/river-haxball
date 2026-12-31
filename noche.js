// INICIO, estilo Noche: el estadio de fondo con el último gol del club, los escudos, la cuenta para el partido y lo que
// hace falta para el ofi. Va después de inicio.js (el Inicio de antes), y al final decide cuál de los dos se abre.
"use strict";
// ---------- el escudo de un club: la imagen si está, o uno provisorio con sus iniciales ----------
const COLORES_CLUB = [["#1f9d5b", "#07452a"], ["#3b74d6", "#142f66"], ["#e09a1d", "#7c4a05"], ["#7b52c9", "#35205f"], ["#1c9aa6", "#0b4a50"], ["#c2506a", "#5f1e2e"], ["#5d6880", "#262c38"]];
let numEscudo = 0;
function colorDeClub(nombre) { let h = 7; for (const c of String(nombre || "").toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES_CLUB[h % COLORES_CLUB.length]; }
function escudoDe(x) {  // {nombre, url, iniciales}
  if (x?.url) { const i = new Image(); i.src = x.url; i.alt = `Escudo de ${x.nombre}`; i.className = "escudo-n"; return i; }
  const [a, b] = !x?.iniciales || x.iniciales === "?" ? ["#5d6880", "#262c38"] : colorDeClub(x.nombre), id = "esc" + ++numEscudo, ini = x?.iniciales || "?";
  const d = document.createElement("div");
  d.innerHTML = `<svg class="escudo-n" viewBox="0 0 400 400" role="img" style="stroke:none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <linearGradient id="${id}g" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="M200 28 350 66v136c0 86-62 140-150 172C112 342 50 288 50 202V66z" fill="url(#${id})" stroke="#fff" stroke-width="12" stroke-linejoin="round"/><path d="M200 40 340 75v90c-90-30-190-30-280 0V75z" fill="url(#${id}g)"/>
    <text x="200" y="238" text-anchor="middle" style="font:800 ${ini.length > 3 ? 84 : ini.length > 2 ? 100 : 122}px var(--f-titulos)" fill="#fff">${esc(ini)}</text></svg>`;
  const s = d.firstElementChild; s.setAttribute("aria-label", `Escudo de ${x?.nombre || "rival"}`);
  return s;
}
// el color que más se ve en un escudo (sin blancos, negros ni grises), para pintar su hinchada
async function colorDeEscudo(x) {
  if (!x?.url) return colorDeClub(x?.nombre)[0];
  try {
    const i = new Image(); i.src = x.url; await i.decode();
    const c = document.createElement("canvas"); c.width = c.height = 40; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0, 40, 40);
    const d = g.getImageData(0, 0, 40, 40).data, cajas = new Map();
    for (let k = 0; k < d.length; k += 4) {
      const [r, v, a, op] = [d[k], d[k + 1], d[k + 2], d[k + 3]], M = Math.max(r, v, a), m = Math.min(r, v, a);
      if (op < 200 || M < 60 || (M - m) / M < 0.35) continue;
      const q = (r >> 5) * 64 + (v >> 5) * 8 + (a >> 5), y = cajas.get(q) || [0, 0, 0, 0]; y[0]++; y[1] += r; y[2] += v; y[3] += a; cajas.set(q, y);
    }
    const y = [...cajas.values()].sort((p, q) => q[0] - p[0])[0];
    return y && y[0] > 30 ? "#" + y.slice(1).map((n) => Math.round(n / y[0]).toString(16).padStart(2, "0")).join("") : "#d9d9de";
  } catch { return colorDeClub(x.nombre)[0]; }
}

(() => {
  const N = $("noche"), clasico = window.INICIO_CLASICO;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let abierto = false, datos = null, club = new Map(), gol = null, relojes = [], entrando = false;
  const escudoClub = () => ({ nombre: datos?.club?.corto || "River", url: "recursos/escudo.png" });
  const deRival = (n) => club.get(n) || { nombre: n || "Rival", url: null, iniciales: "?" };
  const nodo = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; };
  const boton = (txt, fn, clase = "") => { const b = document.createElement("button"); b.className = "n-btn " + clase; b.textContent = txt; b.onclick = () => { sonar("tocar"); fn(); }; b.onmouseenter = () => sonar("pasar"); return b; };

  // ---------- sonidos: hechos en el momento, con el mismo botón de silencio que el Inicio de antes ----------
  let audio = null;
  const conSonido = () => { try { return localStorage.getItem("inicio.sonido") !== "0"; } catch { return true; } };
  function sonar(q) {
    if (!conSonido()) return;
    if (q !== "entrar") return Sonidos.sonar(q);
    try {
      audio ||= new AudioContext();
      const t = audio.currentTime, sale = audio.createGain(); sale.gain.value = 0.45; sale.connect(audio.destination);
      const golpe = (f, d, v) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(sale); o.start(t); o.stop(t + d); };
      const ruido = (d) => { const b = audio.createBuffer(1, audio.sampleRate * d, audio.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; const s = audio.createBufferSource(); s.buffer = b; return s; };
      if (q === "entrar") {
        golpe(120, 0.35, 0.75);
        const s = ruido(2), f = audio.createBiquadFilter(), g = audio.createGain(); f.type = "bandpass"; f.Q.value = 0.7; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(1100, t + 0.8);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); s.connect(f).connect(g).connect(sale); s.start(t);
      }
    } catch { /* sin audio */ }
  }
  const pintarSonido = () => { const si = conSonido(); $("nSonido").setAttribute("aria-pressed", String(si)); };
  $("nSonido").onclick = () => { try { localStorage.setItem("inicio.sonido", conSonido() ? "0" : "1"); } catch { /* no se guarda */ } pintarSonido(); sonar("tocar"); };

  // ---------- el estadio ----------
  // Todo se piensa en un cuadro de 1400×660 y se estira hasta tapar el lugar, pegado abajo: si falta alto, se corta la tribuna.
  const fijo = $("nFijo"), vivo = $("nVivo"), A = 0.44, SA = Math.sin(A), CA = Math.cos(A);
  let colorRival = "#1f9d5b", esc3d = 370 / 951;
  const pr = (x, y, z = 0) => { const k = 1040 / (640 - y * CA - z * SA); return [700 + x * k, 478 + (y * SA - z * CA) * k, k]; };
  function medir(c) {
    const r = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(c.clientWidth * r), H = Math.round(c.clientHeight * r);
    const cambio = c.width !== W || c.height !== H; if (cambio) { c.width = W; c.height = H; }
    const g = c.getContext("2d"), k = Math.max(W / 1400, H / 660);
    g.setTransform(k, 0, 0, k, (W - 1400 * k) / 2, H - 660 * k);
    return [g, cambio];
  }
  const camino = (g, ps) => { g.beginPath(); ps.forEach((p, i) => { const q = pr(...p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); };
  function dibujarFijo() {
    if (!fijo.clientWidth) return;
    const [g] = medir(fijo), rojo = getComputedStyle(document.body).getPropertyValue("--rojo").trim() || "#e30613";
    let s = 7; const az = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const cielo = g.createLinearGradient(0, 0, 0, 380); cielo.addColorStop(0, "#2a0710"); cielo.addColorStop(1, "#6d1222"); g.fillStyle = cielo; g.fillRect(-400, -400, 2200, 1100);
    for (let f = 0; f < 23; f++) for (let i = 0; i < 230; i++) {
      const x = -700 + i * 6.1 + (f % 2) * 3 + az() * 2, q = pr(x, -232 - f * 10, 8 + f * 11), r = az(), mio = x < -18 + az() * 36;
      g.globalAlpha = Math.max(0.2, 0.6 + 0.4 * az() - f * 0.014);
      g.fillStyle = mio ? (r < 0.5 ? rojo : r < 0.8 ? "#f1ece8" : "#2a2024") : (r < 0.55 ? colorRival : r < 0.8 ? "#f1ece8" : "#20262a");
      g.beginPath(); g.arc(q[0], q[1], 2.6 * q[2], 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    camino(g, [[-900, -222], [900, -222], [900, -222, 13], [-900, -222, 13]]); g.fillStyle = "#17131a"; g.fill();
    // la cancha: la del gol (pasto, cemento o color liso, con sus líneas) o una común
    const c = gol?.cancha, tipo = c ? c.bg.tipo : 1, e = esc3d, an = c ? (c.bg.ancho || c.ancho) * e : 370, al = c ? (c.bg.alto || c.alto) * e : 170;
    const [afuera, dentro, raya] = ["#3a6634", "#4c8a42", "#589a4d"];  // siempre verde: el cemento, tan grande y de fondo, apagaba toda la pantalla
    camino(g, [[-900, -222], [900, -222], [900, 300], [-900, 300]]); g.fillStyle = afuera; g.fill();
    for (let i = 0; i < 10; i++) { const p = (2 * an) / 10; camino(g, [[-an + i * p, -al], [-an + (i + 1) * p + 0.4, -al], [-an + (i + 1) * p + 0.4, al], [-an + i * p, al]]); g.fillStyle = i % 2 ? dentro : raya; g.fill(); }
    g.strokeStyle = tipo === 1 ? "#c7e6bd" : "#f0f0ee"; g.lineWidth = 2.6; g.lineJoin = "round";
    camino(g, [[-an, -al], [an, -al], [an, al], [-an, al]]); g.closePath(); g.stroke(); camino(g, [[0, -al], [0, al]]); g.stroke();
    const aro = (R) => { const p = []; for (let i = 0; i <= 60; i++) p.push([R * Math.cos(i * Math.PI / 30), R * Math.sin(i * Math.PI / 30)]); camino(g, p); g.stroke(); };
    if (!c || c.bg.saque > 12) aro(c ? c.bg.saque * e : 66);
    for (const l of c?.lineas || []) { const p = []; for (let i = 1; i < l.length; i += 2) p.push([l[i] * e, l[i + 1] * e]); if (Math.max(...p.map((q) => Math.abs(q[0]))) > 440) continue; g.strokeStyle = "#" + l[0].toString(16).padStart(6, "0"); camino(g, p); g.stroke(); }
    // los arcos, con red
    const m = c?.arcos?.length ? Math.max(30, Math.abs(c.arcos[0][1] - c.arcos[0][3]) / 2 * e) : 50;
    for (const l of [-1, 1]) {
      g.strokeStyle = "rgba(255,255,255,.33)"; g.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { const y = -m + (2 * m * i) / 8; camino(g, [[l * an, y, 28], [l * (an + 26), y, 0]]); g.stroke(); camino(g, [[l * (an + i * 3.2), -m, 28 - i * 3.5], [l * (an + i * 3.2), m, 28 - i * 3.5]]); g.stroke(); }
      g.strokeStyle = "#fff"; g.lineWidth = 4.5; camino(g, [[l * an, -m], [l * an, -m, 28], [l * an, m, 28], [l * an, m]]); g.stroke();
    }
    g.globalCompositeOperation = "screen";
    for (const [x, y] of [[150, 92], [470, 74], [930, 74], [1250, 92]]) { const l = g.createRadialGradient(x, y, 0, x, y, 330); l.addColorStop(0, "rgba(255,248,232,.95)"); l.addColorStop(0.06, "rgba(255,240,214,.5)"); l.addColorStop(0.3, "rgba(255,225,190,.13)"); l.addColorStop(1, "rgba(255,220,180,0)"); g.fillStyle = l; g.fillRect(-400, -400, 2200, 1100); }
    const l = g.createRadialGradient(700, 500, 40, 700, 500, 640); l.addColorStop(0, "rgba(255,250,230,.2)"); l.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = l; g.fillRect(-400, -400, 2200, 1100);
    g.globalCompositeOperation = "source-over";
  }
  // el fondo se dibuja una vez; si la ventana cambió de tamaño mientras no se veía (al volver de Entrenar), se estiraba el de antes
  function revisarFijo() { const r = Math.min(devicePixelRatio || 1, 1.5); if (fijo.clientWidth && (fijo.width !== Math.round(fijo.clientWidth * r) || fijo.height !== Math.round(fijo.clientHeight * r))) dibujarFijo(); }
  function dibujarVivo(t) {
    if (!vivo.clientWidth) return; revisarFijo();
    const [g] = medir(vivo); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vivo.width, vivo.height); g.restore();
    if (!gol) return;
    // el gol, a 30 cuadros por segundo con lo del medio completado; al terminar espera un toque y vuelve a empezar
    const total = gol.cuadros.length, pausa = 45, f = quieto ? Math.max(0, gol.gol - 12) : (t * 0.03) % (total + pausa), i = Math.min(total - 1, Math.floor(f)), j = Math.min(total - 1, i + 1), u = i === j ? 0 : f - i;
    const de = gol.nuestro === 2 ? -1 : 1, c0 = gol.cuadros[i], c1 = gol.cuadros[j];  // los nuestros atacan siempre para la derecha
    g.globalAlpha = quieto ? 1 : Math.min(1, f / 12, Math.max(0, (total + pausa - f) / 12));
    if (!quieto && f > gol.gol && f < gol.gol + 75) for (let n = 0; n < 30; n++) if (Math.sin(n * 91.7 + Math.floor(t / 90) * 13.1) > 0.72) {  // flashes en la tribuna
      const q = pr(-640 + n * 44, -240 - (n * 37 % 200), 20 + (n * 41 % 200)), r = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], 16);
      r.addColorStop(0, "rgba(255,255,255,.95)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(q[0] - 16, q[1] - 16, 32, 32);
    }
    const mezcla = (a, b) => (Math.abs(a - b) > 90 ? b : a + (b - a) * u), e = esc3d * de, ye = esc3d, sig = new Map(c1.p.map((p) => [p[0], p]));
    const cosas = c0.p.map((p) => { const s = sig.get(p[0]) || p, q = gol.jugadores[p[0]]; return { x: mezcla(p[1], s[1]) * e, y: mezcla(p[2], s[2]) * ye, R: 12, q }; });
    cosas.push({ x: mezcla(c0.b[0], c1.b[0]) * e, y: mezcla(c0.b[1], c1.b[1]) * ye, R: 6.5, b: true });
    cosas.sort((a, b) => a.y - b.y);
    let cartel = null; const tapas = [];
    for (const o of cosas) {
      const [x, y, k] = pr(o.x, o.y), R = o.R * k, alto = (o.b ? 5 : 8) * k, mio = o.q && o.q.eq === gol.nuestro;
      g.fillStyle = "rgba(0,0,0,.38)"; g.beginPath(); g.ellipse(x + 4 * k, y + 3 * k, R * 1.12, R * SA * 1.12, 0, 0, 7); g.fill();
      g.fillStyle = "#000"; g.beginPath(); g.ellipse(x, y, R + 1.5, R * SA + 1.5, 0, 0, Math.PI); g.lineTo(x - R - 1.5, y - alto); g.ellipse(x, y - alto, R + 1.5, R * SA + 1.5, 0, Math.PI, 2 * Math.PI); g.closePath(); g.fill();
      g.save(); g.translate(x, y - alto); g.scale(1, SA); g.beginPath(); g.arc(0, 0, R - 1, 0, 7); g.clip();
      g.fillStyle = o.b || mio ? "#fff" : "#5689e5"; g.fillRect(-R, -R, 2 * R, 2 * R);
      if (mio) { g.save(); g.rotate(0.6); g.fillStyle = "#e30613"; g.fillRect(-R * 0.34, -R * 1.2, R * 0.68, R * 2.4); g.restore(); }
      if (o.q?.av) { g.font = `700 ${R * 0.95}px Arial,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; if (mio) { g.lineWidth = 3; g.strokeStyle = "#fff"; g.strokeText(o.q.av, 0, 1); } g.fillStyle = mio ? "#111" : "#fff"; g.fillText(o.q.av, 0, 1); }
      g.restore();
      if (o.q && o.q.nick === gol.autor) cartel = { x, y: y - alto - R * SA };
      tapas.push([x, y - alto - R * SA - 3, R + 3]);
    }
    if (cartel) {  // el nombre del goleador va arriba de todos; si hay otro jugador atrás, sube hasta que no lo pise
      g.font = '700 16px "Segoe UI",sans-serif'; const m = g.measureText(gol.autor).width / 2 + 9; let y = cartel.y - 9;
      for (let n = 0; n < 4; n++) { const pisa = tapas.filter(([tx, ty, tr]) => Math.abs(tx - cartel.x) < m + tr && ty < y + 4 && ty + tr * 1.4 > y - 20 && ty < cartel.y - 6); if (!pisa.length) break; y = Math.min(...pisa.map((q) => q[1])) - 7; }
      g.fillStyle = "rgba(22,7,12,.82)"; g.beginPath(); g.roundRect(cartel.x - m, y - 17, 2 * m, 23, 6); g.fill(); if (y < cartel.y - 12) { g.strokeStyle = "rgba(22,7,12,.82)"; g.lineWidth = 2; g.beginPath(); g.moveTo(cartel.x, y + 6); g.lineTo(cartel.x, cartel.y); g.stroke(); }
      g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff"; g.fillText(gol.autor, cartel.x, y);
    }
    g.globalAlpha = 1;
  }
  let dibujando = false, ultimo = 0;
  function cuadro(t) {
    if (!abierto) { dibujando = false; return; }
    if (!quieto) requestAnimationFrame(cuadro); else dibujando = false;
    if (t - ultimo < 15 || document.hidden) return;  // como mucho 60 por segundo, aunque el monitor sea de 240
    ultimo = t; dibujarVivo(t);
  }
  const arrancar = () => { if (!dibujando && abierto) { dibujando = true; requestAnimationFrame(cuadro); } };
  // el estadio llega hasta el borde de abajo del cartel de «Listo para el ofi»
  function acomodarCancha() { if (!abierto) return; $("nCancha").style.height = $("nHeroe").offsetHeight + "px"; dibujarFijo(); arrancar(); }
  const mirar = new ResizeObserver(acomodarCancha); mirar.observe($("nHeroe")); mirar.observe(fijo);
  N.addEventListener("mousemove", (e) => { if (quieto) return; const r = N.getBoundingClientRect(); N.style.setProperty("--mx", ((e.clientX / r.width) * 2 - 1).toFixed(3)); N.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3)); });

  // ---------- el partido ----------
  const dos = (n) => String(n).padStart(2, "0");
  function cuenta(ts) {
    const s = Math.round(ts - Date.now() / 1000);
    if (s <= 0) return { t: "Ya empezó", texto: true };
    if (s >= 36 * 3600) return { t: `${Math.round(s / 86400)} días`, texto: false };
    return { t: `${Math.floor(s / 3600)}:${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`, texto: false };
  }
  const TIPO = { ofi: "Ofi", amistoso: "Amistoso", train: "Entrenamiento" };
  function pintarCuenta() {
    const p = datos?.proximo; if (!p) return;
    const c = cuenta(p.ts), g = $("nGrande"); if (g.textContent !== c.t) g.textContent = c.t; g.classList.toggle("texto", c.texto);
  }
  function pintarPartido() {
    const p = datos?.proximo, f = p && new Date(p.ts * 1000);
    $("nMio").replaceChildren(escudoDe(escudoClub()), nodo(`<b>${esc(datos?.club?.corto || "River")}</b>`));
    $("nRival").hidden = !p;
    if (p) {
      const hoy = new Date().toDateString() === f.toDateString(), man = new Date(Date.now() + 864e5).toDateString() === f.toDateString();
      const dia = hoy ? "hoy" : man ? "mañana" : f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "numeric" });
      $("nArriba").textContent = `${TIPO[p.tipo] || "Partido"}${p.liga && p.tipo === "ofi" ? " de la " + p.liga : ""}${p.modo ? ", " + p.modo : ""}, ${dia} a las ${f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
      const h = p.historial, r = p.rival || "Rival a confirmar";
      $("nAbajo").textContent = h ? `Ya se cruzaron ${h.pj === 1 ? "una vez" : h.pj + " veces"}: la última, ${h.ultimo}` : p.rival ? "Es la primera vez que se cruzan" : "";
      $("nRival").replaceChildren(escudoDe(deRival(r)), nodo(`<b>${esc(r)}</b>`));
      pintarCuenta();
    } else {
      $("nArriba").textContent = "No hay partido en la agenda";
      $("nGrande").textContent = "¿Jugamos?"; $("nGrande").classList.add("texto");
      $("nAbajo").textContent = gol ? `De fondo, el gol de ${gol.autor}${gol.rival ? " contra " + gol.rival : ""}` : "";
    }
    const cerca = p && Math.abs(p.ts * 1000 - Date.now()) < 2 * 3600 * 1000;
    $("nBotones").replaceChildren(
      datos?.enSala ? boton("Volver a la sala", () => cerrarNoche(), "alto ir")
        : p && datos.sala ? boton("Entrar a la sala", () => entrarA(datos.sala), "alto ir")
        : cerca ? boton("Entrar con el link", () => abrir("jugar"), "alto ir")
        : boton("Ver las salas", () => abrir("jugar"), "alto ir"),
      boton("Entrenar", () => window.irAEntrenar(), "alto"));
  }
  const tilde = '<svg class="n-si" viewBox="0 0 18 18" role="img" aria-label="Listo"><path d="M3 9.5 7.2 14 15 4.5"/></svg>', falta = '<svg class="n-no" viewBox="0 0 18 18" role="img" aria-label="Falta"><path d="M9 3v7M9 14.5v.1"/></svg>';
  function pintarListo() {
    const p = datos?.proximo, va = datos?.enSala || (p?.tipo === "ofi" && p.ts * 1000 - Date.now() < 24 * 3600 * 1000);
    $("nListo").hidden = !va; if (!va) return;
    const yo = (aj?.perfiles || []).find((x) => x.id === aj.perfilActivo);
    $("nListoItems").innerHTML = [[yo, yo ? `Jugás como <b>${esc(yo.nombre)}</b>` : "Elegí tu perfil"], [aj?.discordCuenta, aj?.discordCuenta ? "Discord vinculado" : "Vinculá tu Discord en Perfiles"], [aj?.recSola !== false, aj?.recSola !== false ? "La rec se guarda sola" : "Prendé las recs solas en Ajustes"], [datos.enSala, datos.enSala ? "Estás en la sala" : "Entrá a la sala para la SS"]]
      .map(([si, t]) => `<li>${si ? tilde : falta}<span>${t}</span></li>`).join("");
  }

  // ---------- las tarjetas ----------
  function pintarUltimo() {
    const u = datos?.ultimo, c = $("nUltimo");
    if (!u) return c.replaceChildren(nodo('<p class="n-nota">Cuando el bot cargue un resultado, aparece acá.</p>'));
    const rival = u.rival && u.rival !== "???" ? u.rival : "Rival", m = nodo('<div class="n-marcador"></div>');
    m.append(escudoDe(escudoClub()), nodo(`<b>${u.gf} - ${u.gc}</b>`), escudoDe(deRival(rival)));
    const hoja = [m, nodo(`<p class="n-sub">${esc(u.gf > u.gc ? "Ganamos" : u.gf < u.gc ? "Perdimos" : "Empatamos")} contra ${esc(rival)}${u.df ? ", por DF" : u.figura ? ". Figura: " + esc(u.figura.replace(/\s*\(.*\)$/, "")) : ""}</p>`)];
    const goles = u.goles.filter((g) => Number.isFinite(g.t));
    if (goles.length) {
      const fin = Math.max(840, ...goles.map((g) => g.t + 30)), l = nodo('<div class="n-linea" role="img"></div>');
      l.setAttribute("aria-label", "Los goles en orden: " + goles.map((g) => `${g.nuestro ? "nuestro" : "de ellos"} al ${Math.floor(g.t / 60)}:${dos(Math.floor(g.t % 60))}`).join(", "));
      for (const g of goles) { const i = document.createElement("i"); i.className = g.nuestro ? "n" : "r"; i.style.left = `${(g.t / fin) * 100}%`; i.title = `${Math.floor(g.t / 60)}:${dos(Math.floor(g.t % 60))} ${g.autor}${g.contra ? " (en contra)" : ""}`; l.append(i); }
      hoja.push(l);
    }
    if (datos.racha?.length > 1) { const r = nodo('<div class="n-racha"><small>Los últimos</small></div>'); r.append(...datos.racha.map((x) => nodo(`<i class="${x}" title="${{ g: "Ganado", e: "Empatado", p: "Perdido" }[x]}">${{ g: "G", e: "E", p: "P" }[x]}</i>`))); hoja.push(r); }
    if (!u.rec) hoja.push(boton("Ver los partidos", () => abrir("partidos")));
    if (u.rec) hoja.push(boton("Ver la rec y los números", () => river.verPartido(u.id)));
    c.replaceChildren(...hoja);
  }
  function pintarSalas() {
    const l = (aj?.salasRecientes || []).filter((s) => s.nombre || s.codigo).slice(0, 6), c = $("nSalas");
    if (!l.length) return c.replaceChildren(nodo('<p class="n-nota">Las últimas salas en las que entres quedan acá, para volver con un clic.</p>'), boton("Ver las salas", () => abrir("jugar")));
    const u = nodo('<ul class="n-lista"></ul>');
    for (const s of l) { const li = nodo(`<li><span><b>${esc(s.nombre || "Sala " + s.codigo)}</b><small>${esc(typeof hace === "function" ? hace(s.cuando) : "")}</small></span></li>`), b = boton("Ir", () => entrarA(s.codigo)); b.setAttribute("aria-label", "Entrar a " + (s.nombre || s.codigo)); li.append(b); u.append(li); }
    c.replaceChildren(u);
  }
  async function pintarClub() {
    const e = await river.amigos("estado").catch(() => null), c = $("nClub");
    if (!e?.conectado) return c.replaceChildren(nodo('<p class="n-nota">Mirá quién del club está jugando y entrá a su sala.</p>'), boton("Conectar con Discord", () => abrir("jugar")));
    const r = await river.amigos("lista").catch(() => null), l = r?.ok ? r.amigos : [];
    if (!l.length) return c.replaceChildren(nodo('<p class="n-nota">Ahora no hay nadie. Aparecen los que tienen la app abierta y eligieron mostrarse.</p>'));
    const orden = { sala: 0, entrenar: 1, menu: 2 }, u = nodo('<ul class="n-lista"></ul>');
    for (const a of [...l].sort((x, y) => (y.codigo ? 1 : 0) - (x.codigo ? 1 : 0) || orden[x.estado] - orden[y.estado])) {
      const li = nodo(`<li><span><b>${esc(a.nombre)}</b><small>${a.estado === "sala" ? esc(a.sala || "En una sala") : a.estado === "entrenar" ? "Entrenando" : "Con la app abierta"}</small></span></li>`);
      if (a.codigo) { const b = boton("Ir", () => entrarA(a.codigo)); b.setAttribute("aria-label", "Ir a la sala de " + a.nombre); li.append(b); } u.append(li);
    }
    c.replaceChildren(u);
  }
  // el texto de Discord sin sus marcas (# títulos, **negritas**, menciones, links)
  const sinMarcas = (t) => { const l = String(t || "").replace(/<a?:\w+:\d+>|<[@#&!]+\d+>|<t:\d+(:\w)?>/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/(^|\s)(#{1,3}|-#|>)(?=\s)/g, "$1").replace(/[*_~`|]{2,}|`/g, "").replace(/\s+/g, " ").trim(); return l.length > 90 ? l.slice(0, 88).replace(/\s+\S*$/, "") + "…" : l; };
  window.sinMarcas = sinMarcas;
  async function pintarNoticias() {
    const n = await river.noticias().catch(() => null), c = $("nNoticias");
    const l = [...(n?.club || []).slice(0, 2).map((x) => ({ t: x.texto, s: x.autor ? "Discord, " + x.autor : "Discord del club", l: x.link })), ...(n?.river || []).slice(0, 4).map((x) => ({ t: x.titulo, s: x.medio || "River", l: x.link }))];
    if (!l.length) return c.replaceChildren(nodo('<p class="n-nota">Sin noticias por ahora.</p>'));
    const u = nodo('<div class="n-lista"></div>');
    for (const x of l) { const b = document.createElement("button"); b.className = "n-noticia"; b.innerHTML = `${esc(sinMarcas(x.t))}<small>${esc(x.s)}</small>`; if (x.l) b.onclick = () => river.abrirNoticia(x.l); u.append(b); }
    c.replaceChildren(u);
  }

  async function traerEscudos() {
    const extra = [datos?.proximo?.rival, datos?.ultimo?.rival].filter((x) => x && x !== "???");
    club = new Map(((await river.escudos("lista", extra).catch(() => null)) || []).map((x) => [x.nombre, x]));
    const r = datos?.proximo?.rival || (datos?.ultimo?.rival !== "???" && datos?.ultimo?.rival);
    const c = r ? await colorDeEscudo(deRival(r)) : "#d9d9de";
    if (c !== colorRival) { colorRival = c; const n = parseInt(c.slice(1), 16); N.style.setProperty("--n-rival", `${n >> 16},${(n >> 8) & 255},${n & 255}`); dibujarFijo(); }
  }
  async function traer() {
    datos = await river.inicioDatos().catch(() => null) || datos || { club: { corto: "River" } };
    await traerEscudos();
    if (!abierto) return;
    pintarPartido(); pintarListo(); pintarUltimo(); pintarSalas();
    river.inicioGol().then((g) => {
      if (!g?.cuadros?.length || g.id === gol?.id) return;
      gol = g; esc3d = 370 / (g.cancha.bg.ancho || g.cancha.ancho || 951);
      if (abierto) { dibujarFijo(); if (!datos?.proximo) pintarPartido(); arrancar(); }
    }).catch(() => {});
  }

  // ---------- entrar a una sala: la banda tapa todo, atrás se carga Haxball y recién ahí se corre el Inicio ----------
  function entrarA(codigo) {
    if (entrando) return;
    entrando = true; sonar("entrar");
    const t = $("nTelon"); t.querySelector("div").replaceChildren(escudoDe(escudoClub()), nodo("<b>Entrando a la sala</b>")); t.hidden = false;
    setTimeout(() => river.sala(codigo), quieto ? 0 : 520);
    setTimeout(() => { entrando = false; t.hidden = true; cerrarNoche(); }, quieto ? 200 : 1350);
  }

  // ---------- abrir y cerrar ----------
  function abrirNoche() {
    if (abierto) return;
    abierto = true;
    if (abierta) cerrar();
    if (!$("visor").hidden && window.cerrarVisor) cerrarVisor();
    N.hidden = false; N.classList.remove("entra"); void N.offsetWidth; N.classList.add("entra");
    document.querySelector(".escudo")?.classList.add("activo");
    river.panel(true); pintarSonido(); N.focus();
    if (datos) { pintarPartido(); pintarListo(); pintarUltimo(); pintarSalas(); }
    acomodarCancha(); traer(); pintarClub(); pintarNoticias();
    relojes = [setInterval(pintarCuenta, 1000), setInterval(() => { traer(); pintarClub(); }, 60000)];
  }
  function cerrarNoche() {
    if (!abierto || entrando) return;
    abierto = false; N.hidden = true; relojes.forEach(clearInterval);
    document.querySelector(".escudo")?.classList.remove("activo");
    if (!abierta) river.panel(false);
  }
  $("nSS").onclick = async () => { sonar("tocar"); const r = await river.ss(); if (r?.ok) cerrarNoche(); else if (r?.mensaje) avisar(r.mensaje); };
  river.alEscudos(async () => { if (abierto) { await traerEscudos(); pintarPartido(); pintarUltimo(); } if (abierta === "ajustes") pintarEscudos(); });
  river.alAjustes(() => { if (abierto) setTimeout(() => { pintarListo(); pintarSalas(); }, 0); });

  // ---------- cuál Inicio se usa ----------
  const noche = { abrir: abrirNoche, cerrar: cerrarNoche, abierto: () => abierto };
  const elegido = () => (aj?.inicioEstilo === "clasico" ? clasico : noche);
  window.inicioAbierto = () => noche.abierto() || clasico.abierto();
  window.abrirInicio = () => { if (!window.inicioAbierto()) elegido().abrir(); };
  window.cerrarInicio = () => { noche.cerrar(); clasico.cerrar(); };
  river.alCerrarInicio?.(() => window.cerrarInicio());  // entraste a una sala: el Inicio no la tiene que tapar
  river.alCerrarTodo?.(() => { if (abierta) cerrar(); if (!$("visor").hidden && window.cerrarVisor) cerrarVisor(); window.cerrarInicio(); });
  document.querySelector(".escudo").addEventListener("click", () => { if (abierta) return cerrar(); if (!window.inicioAbierto()) window.abrirInicio(); else if (window.enSalaAhora()) window.cerrarInicio(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && abierto && !abierta && $("visor").hidden && window.enSalaAhora()) { e.preventDefault(); e.stopPropagation(); cerrarNoche(); } }, true);

  // ---------- los escudos, en Ajustes → General ----------
  async function pintarEscudos() {
    const l = (await river.escudos("lista").catch(() => null)) || [], u = $("escudosLista");
    u.replaceChildren(...l.sort((a, b) => !!a.url - !!b.url || a.nombre.localeCompare(b.nombre, "es")).map((x) => {
      const li = nodo(`<li><span><b>${esc(x.nombre)}</b><small>${x.mio ? "Lo cargaste vos" : x.url ? "De la página del club" : "Falta el escudo"}</small></span></li>`), b = document.createElement("button");
      li.prepend(escudoDe(x)); b.className = "btn chico"; b.textContent = x.mio ? "Quitar" : x.url ? "Cambiar" : "Cargar";
      b.setAttribute("aria-label", `${b.textContent} el escudo de ${x.nombre}`);
      b.onclick = async () => { avisoEscudos(await river.escudos(x.mio ? "borrar" : "elegir", x.nombre)); }; li.append(b); return li;
    }));
    if (!l.length) u.replaceChildren(nodo('<li><span><small>Los rivales aparecen acá cuando el bot carga un partido.</small></span></li>'));
  }
  function avisoEscudos(r) {
    if (!r) return;
    if (r.si) avisar([r.si.length && `Listo: ${r.si.length === 1 ? "1 escudo" : r.si.length + " escudos"}.`, r.no.length && `No pude con ${r.no.map((x) => `${x.nombre} (${x.motivo})`).slice(0, 3).join(", ")}${r.no.length > 3 ? "…" : ""}.`].filter(Boolean).join(" "));
    pintarEscudos();
  }
  const zona = $("escudosZona");
  $("escudosElegir").onclick = async () => avisoEscudos(await river.escudos("elegir"));
  zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.classList.add("encima"); });
  zona.addEventListener("dragleave", () => zona.classList.remove("encima"));
  zona.addEventListener("drop", async (e) => {
    e.preventDefault(); zona.classList.remove("encima");
    const l = await Promise.all([...e.dataTransfer.files].slice(0, 200).filter((f) => f.size < 4e6).map(async (f) => ({ nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    if (l.length) avisoEscudos(await river.escudos("soltar", l));
  });
  $("escudosCaja").addEventListener("toggle", () => { if ($("escudosCaja").open) pintarEscudos(); });
  $("optInicioAntes").onchange = async (e) => { await guardar({ inicioEstilo: e.target.checked ? "clasico" : "noche" }); };

  // al arrancar la app, se abre en el Inicio (se puede apagar en Ajustes → General)
  river.ajustes().then((a) => { if (a) aj = a; if (!a || a.abrirEnInicio !== false) window.abrirInicio(); }).catch(() => window.abrirInicio());
})();
