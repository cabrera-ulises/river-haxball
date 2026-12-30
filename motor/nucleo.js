// Lo que corre adentro de la página de Haxball: elige con qué dibujar, lleva el ritmo de los cuadros y toma las medidas.
// Se mete como texto antes del juego, así que no puede usar nada de afuera (lienzoGL viene pegado al lado).
function nucleoCero(lienzoGL, op) {
  "use strict";
  if (window.__cero) return;
  // Haxball vuelve a pintar una camiseta o un nombre en el mismo lienzo: acá se anota para saber cuándo volver a subirlo a la placa
  const cambios = new WeakMap(), patrones = new WeakMap(), P = CanvasRenderingContext2D.prototype, hacerPatron = P.createPattern, escribir = P.fillText;
  const toco = (c) => { const v = cambios.get(c); if (v) v.n++; };
  P.createPattern = function (img, rep) { const p = hacerPatron.call(this, img, rep); if (p) { patrones.set(p, { img, repite: rep !== "no-repeat" }); toco(img); } return p; };
  P.fillText = function (...a) { toco(this.canvas); return escribir.apply(this, a); };
  let sirve = null;
  const opGL = (directo) => ({ directo, cambios, patrones, forzar: op.forzarGL, cambiar: (p) => (window.__rvFoto ? window.__rvFoto(p) : null) });
  function ctx(lienzo, directo) {
    if (window.__cero.aparte) return lienzo.getContext("2d", { alpha: false }); // el que arma clips y repeticiones se lee a cada rato: va con el común
    cancha = lienzo; setTimeout(latir, 100);
    if (op.gl !== false) {
      if (sirve === null) { const c = document.createElement("canvas"); c.width = c.height = 8; const x = lienzoGL(c, opGL(false)); sirve = !!x; x?.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
      if (sirve) { const x = lienzoGL(lienzo, opGL(directo && op.directo !== false)); if (x) { M.dibujo = "WebGL"; dibujo = x; return x; } }
    }
    M.dibujo = "Canvas 2D"; dibujo = null;
    return lienzo.getContext("2d", { alpha: false, desynchronized: directo });
  }
  let dibujo = null, cancha = null;
  const textos = new Map();
  const col = (n) => { let s = textos.get(n); if (!s) { s = "rgba(" + ((n >>> 16) & 255) + "," + ((n >>> 8) & 255) + "," + (n & 255) + ",255)"; if (textos.size > 4000) textos.clear(); textos.set(n, s); } return s; };

  // ---------- el ritmo ----------
  // Sin tope, cada cuadro sale apenas termina el anterior (Chromium arranca sin esperar al monitor: main.js). Con tope, se
  // saltean los que sobran. El juego nunca espera al dibujo: las teclas se mandan en el momento en que las apretás.
  // "monitor": un cuadro por refresco, como siempre. "justo": también uno por refresco, pero se espera hasta el último momento
  // para calcularlo, así lo que ves es más nuevo (sólo sirve si el lienzo va directo a la pantalla). "libre": sin esperar al
  // monitor (main.js arranca Chromium sin ese límite). Antes se esperaba a que la placa
  // terminara el cuadro anterior (op.freno), para no juntar cola, pero su aviso llega tarde: en una Arc B580 daba 356 FPS contra
  // 2844 sin esperar, y la cola era la misma (0,7 y 0,8 ms). Ahora sólo se mide la demora: si es larga, se vuelve a «monitor».
  const rafDeVerdad = window.requestAnimationFrame.bind(window); let ritmo = op.ritmo || "monitor", tope = Number(op.tope) || 0, ultimo = 0, apurar = false;
  for (const que of ["keydown", "keyup"]) addEventListener(que, (e) => { if (!e.repeat) apurar = true; }, true);
  let intervalo = 1000 / (op.hz || 60), tAntes = 0, margen = 2.5, sobra = 0; const deltas = [];
  function medirMonitor(t) {
    const d = t - tAntes; tAntes = t; if (d < 2 || d > 60) return;
    deltas.push(d); if (deltas.length > 90) deltas.shift(); if (deltas.length % 15 === 0) { const m = [...deltas].sort((a, b) => a - b)[deltas.length >> 1]; if (!op.hz || Math.abs(m - 1000 / op.hz) < 1) intervalo = m; } // si se saltea cuadros mide el doble: ahí valen los Hz que dice Windows
  }
  const directo = () => !!dibujo && dibujo.gl.getContextAttributes()?.desynchronized === true;
  window.requestAnimationFrame = (fn) => rafDeVerdad(function turno(t) {
    if (ritmo === "monitor") return fn(t);
    if (ritmo === "libre") {
      M.vueltas++; const d = dibujo?.demora?.(); if (d) { M.placa.push(d); if (M.placa.length > 60) M.placa.shift(); }
      if (op.freno && dibujo && dibujo.ocupada()) { M.esperas++; if (++sobra < 60) return void rafDeVerdad(turno); } sobra = 0;
      // con tope, una tecla no espera su turno: ese cuadro sale ya (la idea es de NHCmod, otro cliente)
      const k = !dibujo && op.sinPlaca ? Math.min(op.hz || 60, tope || 1e4) : tope; // op.sinPlaca: con el Canvas 2D no se va más rápido que el monitor
      if (k && !apurar && t - ultimo < 1000 / k - 0.3) return void rafDeVerdad(turno);
      ultimo = t; apurar = false; return fn(t);
    }
    medirMonitor(t);
    const espera = directo() ? intervalo - margen - trabajo - (performance.now() - t) : 0;
    if (espera < 1) return turnoEntero(fn, t);
    setTimeout(() => { while (performance.now() - t < intervalo - margen - trabajo) { /* el último pedacito */ } turnoEntero(fn, performance.now()); }, Math.max(0, espera - 1.2));
  });
  // lo que lleva el turno completo, con la física y todo: si se contara sólo el dibujo, algunos cuadros llegarían tarde
  let trabajo = 1;
  const turnoEntero = (fn, t) => { const a = performance.now(); fn(t); queueMicrotask(() => { trabajo = Math.max(performance.now() - a, trabajo * 0.999); }); };

  // Chromium a veces se queda en 60 aunque se le saque el límite, por el lienzo que va directo a la pantalla. Con algo invisible
  // que se mueve siempre, sigue pidiendo cuadros (lo encontró basro, el que hizo Haxball: haxball-issues #1895)
  let latido = null; // sólo con la cancha a la vista: en los menús no hace falta
  function latir() {
    const va = ritmo === "libre" && op.latido !== false && !!cancha && cancha.isConnected; if (va === !!latido) return;
    if (!va) { latido.remove(); latido = null; return; }
    try { const x = document.createElement("i"); x.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;will-change:transform"; (document.body || document.documentElement).append(x);
      x.animate([{ transform: "none" }, { transform: "translateX(2px)" }], { duration: 1000, iterations: Infinity, direction: "alternate" }); latido = x; } catch { latido = null; }
  }
  latir(); setInterval(latir, 1000);

  // ---------- las medidas: lo que tarda cada cuadro y cuánto pasa entre que apretás y se dibuja ----------
  const LARGO = 4096, M = { dibujo: "", cuadros: new Float32Array(LARGO), gasto: new Float32Array(LARGO), n: 0, tecla: [], pred: 0, predRe: 0, esperas: 0, vueltas: 0, placa: [] };
  let antes = 0, tTecla = 0, tUltimoCuadro = 0;
  function empieza() {
    if (window.__cero.aparte) return; const t = performance.now(); if (antes) { M.cuadros[M.n % LARGO] = t - antes; M.n++; } antes = t;
    // cuando terminan de correr el dibujo y la placa recibió la orden
    queueMicrotask(() => { const f = performance.now(); if (ritmo === "justo" && t - tUltimoCuadro > intervalo * 1.6) margen = Math.min(6, margen + 0.6); else margen = Math.max(1.8, margen - 0.0001); tUltimoCuadro = t; M.gasto[(M.n - 1 + LARGO) % LARGO] = f - t; if (tTecla) { M.tecla.push(f - tTecla); if (M.tecla.length > 400) M.tecla.shift(); tTecla = 0; } });
  }
  addEventListener("keydown", (e) => { if (!e.repeat && !tTecla) tTecla = e.timeStamp; }, true);
  function resumen(ms = 5000) {
    const c = [], g = []; let suma = 0;
    for (let i = M.n - 1; i >= Math.max(0, M.n - LARGO + 1) && suma < ms; i--) { const x = M.cuadros[i % LARGO]; if (x > 1000) break; c.push(x); g.push(M.gasto[i % LARGO]); suma += x; }
    if (!c.length) return null;
    const orden = [...c].sort((a, b) => a - b), pct = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))], tc = [...M.tecla].sort((a, b) => a - b);
    const fps = 1000 * c.length / suma, bajo1 = 1000 / pct(orden, 0.99), tarda = tc.length ? pct(tc, 0.5) : 0;
    // este modo anda peor que ir a la par del monitor: las teclas se amontonan, no llega a los Hz o se saltea cuadros
    const placa = M.placa.length ? pct([...M.placa].sort((a, b) => a - b), 0.5) : null;
    const peorQueMonitor = ritmo === "libre" ? tarda > 60 || placa > 40 || fps < 0.9 * Math.min(op.hz || 0, tope || Infinity) : ritmo === "justo" && bajo1 < 0.7 * fps;
    return { fps, bajo1, peorQueMonitor, peor: orden[orden.length - 1], gasto: g.reduce((a, b) => a + b, 0) / g.length, tirones: c.filter((x) => x > 2.5 * pct(orden, 0.5) && x > 12).length,
      tecla: tc.length ? pct(tc, 0.5) : null, esperas: M.esperas, vueltas: M.vueltas, placa, ritmo, directo: directo(), hz: 1000 / intervalo, dibujo: M.dibujo, ordenes: dibujo ? dibujo.ultimos : null };
  }
  window.__cero = { ctx, col, empieza, M, resumen, aparte: false, soloMide: !!op.soloMide, hz: () => op.hz || 60, zoom: (n) => (op.zooms && op.zooms[n - 1] > 0 ? op.zooms[n - 1] : 1 + 0.25 * (n - 1)),
    ajustar(n) { Object.assign(op, n); tope = Number(op.tope) || 0; ritmo = op.ritmo || "monitor"; latir(); }, olvidar() { M.n = 0; M.esperas = M.vueltas = 0; M.placa = []; antes = 0; M.tecla = []; } };
}
if (typeof module !== "undefined") module.exports = { nucleoCero };
