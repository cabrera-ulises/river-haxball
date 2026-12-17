// La IA que juega: decide las teclas de un jugador con la red de modelos/jugador_vN.json.
// Sirve en Node (partidos sin pantalla, salas) y en la app (modo Entrenar): no usa nada de Node.
//
//   const ia = crearJugadorIA(modelo, { nivel: 3 });   // nivel 1..5, o "max"
//   teclas = ia.decidir(cuadro, idJugador);            // cuadro = { b:[x,y,vx,vy], p:[[id,equipo,x,y,vx,vy], ...] }
//
// Lo que ve es exactamente lo mismo que fila_de() en dataset_juego.py (está probado en tests/paridad_ia).
(function (raiz) {
  const ARRIBA = 1, ABAJO = 2, IZQ = 4, DER = 8, PATEA = 16;

  // Qué cambia con la dificultad: cuánto tarda en reaccionar (cuadros), cuánto "duda" al elegir (temperatura),
  // cada cuánto se equivoca a propósito y cuánto le cuesta decidirse a patear.
  const NIVELES = {
    1: { demora: 24, temp: 2.2, error: 0.25, umbral: 0.75, cambia: 8 },
    2: { demora: 16, temp: 1.6, error: 0.15, umbral: 0.6, cambia: 6 },
    3: { demora: 10, temp: 1.2, error: 0.08, umbral: 0.5, cambia: 4 },
    4: { demora: 5, temp: 0.8, error: 0.03, umbral: 0.42, cambia: 3 },
    5: { demora: 2, temp: 0.5, error: 0.01, umbral: 0.38, cambia: 2 },
    max: { demora: 0, temp: 0, error: 0, umbral: 0.35, cambia: 1 }, // usa todo lo que aprendió, sin ayudas
  };

  // Lo que ve el jugador pid (mismo orden de columnas que COLUMNAS en dataset_juego.py)
  function fila(c, pid) {
    const yo = c.p.find((q) => q[0] === pid);
    if (!yo) return null;
    const [, eq, x, y, vx, vy] = yo;
    const [bx, by, bvx, bvy] = c.b;
    const s = eq === 2 ? -1 : 1;
    const X0 = x * s, VX0 = vx * s, BX = bx * s, BVX = bvx * s;
    const otros = c.p.filter((q) => q[0] !== pid).map((q) => [q[1] === eq, q[2] * s - X0, q[3] - y, q[4] * s, q[5]]);
    const d2 = (o) => o[1] * o[1] + o[2] * o[2];
    const porDist = (a, b) => d2(a) - d2(b);
    const riv = otros.filter((o) => !o[0]).sort(porDist).slice(0, 2);
    const com = otros.filter((o) => o[0]).sort(porDist).slice(0, 1);
    while (riv.length < 2) riv.push([false, 0, 0, 0, 0]);
    const f = [X0, y, VX0, vy, BX, by, BVX, bvy, BX - X0, by - y, Math.hypot(BX - X0, by - y), Math.hypot(bvx, bvy)];
    for (const r of riv) f.push(r[1], r[2], r[3], r[4]);
    f.push(com.length ? com[0][1] : 0, com.length ? com[0][2] : 0);
    f.push(c.p.length);
    return { f, espejo: s < 0 };
  }

  // Red de sklearn (MLPClassifier): capas ocultas con relu; la última, softmax (varias clases) o logística (sí/no)
  function red(capas, x) {
    let a = x;
    capas.forEach((c, i) => {
      const n = c.b.length, z = c.b.slice();
      for (let j = 0; j < a.length; j++) {
        const aj = a[j], Wj = c.W[j];
        if (aj !== 0) for (let k = 0; k < n; k++) z[k] += aj * Wj[k];
      }
      a = i < capas.length - 1 ? z.map((v) => (v > 0 ? v : 0)) : z;
    });
    if (a.length === 1) return [1 / (1 + Math.exp(-a[0]))];
    const m = Math.max(...a), e = a.map((v) => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0);
    return e.map((v) => v / s);
  }

  function probabilidades(modelo, f) {
    const x = f.map((v, i) => (v - modelo.media[i]) / modelo.desvio[i]);
    return { dir: red(modelo.direccion, x), patea: red(modelo.patea, x)[0] };
  }

  // dirección 0..8 (fila = vertical, columna = horizontal) → teclas de Haxball
  function teclasDe(dir, patea, espejo) {
    const dy = Math.floor(dir / 3) - 1;
    let dx = (dir % 3) - 1;
    if (espejo) dx = -dx;
    return (dy < 0 ? ARRIBA : 0) | (dy > 0 ? ABAJO : 0) | (dx < 0 ? IZQ : 0) | (dx > 0 ? DER : 0) | (patea ? PATEA : 0);
  }

  function crearJugadorIA(modelo, opciones = {}) {
    const cfg = { ...(NIVELES[opciones.nivel] || NIVELES[3]), ...(opciones.umbral ? { umbral: opciones.umbral } : {}), ...(opciones.cambia ? { cambia: opciones.cambia } : {}) };
    const azar = opciones.azar || Math.random;
    const memoria = []; // los últimos cuadros, para reaccionar con demora
    let ultima = 0, quedan = 0;

    function elegir(p, temp) {
      if (!temp) return p.indexOf(Math.max(...p));
      const w = p.map((v) => Math.pow(v, 1 / temp)), s = w.reduce((a, b) => a + b, 0);
      let r = azar() * s;
      for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return i;
      return w.length - 1;
    }

    return {
      nivel: opciones.nivel || 3,
      decidir(cuadro, pid) {
        memoria.push(cuadro);
        if (memoria.length > cfg.demora + 1) memoria.shift();
        if (quedan-- > 0) return ultima; // sostiene la tecla unos cuadros (los niveles bajos cambian menos seguido)
        quedan = cfg.cambia - 1;
        const visto = fila(memoria[0], pid) || fila(cuadro, pid);
        if (!visto) return (ultima = 0);
        const pr = probabilidades(modelo, visto.f);
        let dir = azar() < cfg.error ? Math.floor(azar() * 9) : elegir(pr.dir, cfg.temp);
        let patea = pr.patea >= cfg.umbral;
        // Saque: en las recs la gente espera quieta en el saque, así que la red aprendió a quedarse quieta (o irse) con la
        // pelota parada en el medio y nadie sacaba nunca. Si la pelota está quieta y soy el más cerca de mi equipo,
        // voy a buscarla (el que no saca no puede entrar al círculo, así que no molesta).
        const c = cuadro, yo = c.p.find((q) => q[0] === pid);
        if (yo && Math.hypot(c.b[2], c.b[3]) < 0.05) {
          const d = (q) => Math.hypot(c.b[0] - q[2], c.b[1] - q[3]);
          if (!c.p.some((q) => q[1] === yo[1] && q[0] !== pid && d(q) < d(yo))) {
            const s = yo[1] === 2 ? -1 : 1, dx = (c.b[0] - yo[2]) * s, dy = c.b[1] - yo[3];
            dir = (dy < -4 ? 0 : dy > 4 ? 2 : 1) * 3 + (dx < -4 ? 0 : dx > 4 ? 2 : 1);
            patea = d(yo) < 30;
            return (ultima = teclasDe(dir, patea, s < 0));
          }
        }
        return (ultima = teclasDe(dir, patea, visto.espejo));
      },
    };
  }

  // El cuadro que necesita decidir() armado desde el estado de node-haxball (sala, sandbox o rec)
  function cuadroDe(sala) {
    const g = sala.gameState;
    if (!g) return null;
    const b = g.physicsState.discs[0];
    const p = [];
    for (const q of sala.state.players) {
      if (!q.disc || !q.team || !q.team.id) continue;
      p.push([q.id, q.team.id, q.disc.pos.x, q.disc.pos.y, q.disc.speed.x, q.disc.speed.y]);
    }
    return { b: [b.pos.x, b.pos.y, b.speed.x, b.speed.y], p };
  }

  const exportar = { crearJugadorIA, cuadroDe, fila, probabilidades, teclasDe, NIVELES };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.JugadorIA = exportar;
})(typeof self !== "undefined" ? self : this);
