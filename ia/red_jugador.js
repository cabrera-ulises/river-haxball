// La red entrenada jugando en el motor real: ve lo mismo que ver() de haxred.c y decide cada `salto` cuadros (4 si no dice).
(function (raiz) {
  "use strict";
  const lim = (x, a, b) => (x < a ? a : x > b ? b : x), cerca = (d) => lim(d / 60, -1.5, 1.5), DX = [0, 0, 0, -1, 1, -1, 1, -1, 1], DY = [0, -1, 1, 0, 0, -1, -1, 1, 1];
  // lo que ve el jugador `yo` ([id, equipo, x, y, vx, vy]) mirando siempre para el arco rival; c: { xl, H, arco }. NMAX: a cuántos por equipo ve
  function ver(o, q, yo, c, armado, NMAX = 4) {
    const [bx, by, bvx, bvy] = q.b, [pid, eq, x, y, vx, vy] = yo, s = eq === 2 ? -1 : 1, dx = (bx - x) * s, dy = by - y, d = Math.hypot(dx, dy);
    const mios = q.p.filter((z) => z[1] === eq && z[0] !== pid), suyos = q.p.filter((z) => z[1] !== eq), saque = q.s === 0, saco = q.saca === eq;
    let k = 0; const p = (v) => { o[k++] = v; };
    p((x * s) / c.xl); p(y / c.H); p((vx * s) / 2.5); p(vy / 2.5); p(dx / 500); p(dy / 500); p(cerca(dx)); p(cerca(dy)); p(lim(d / 60, 0, 2)); p((bvx * s) / 6); p(bvy / 6); p((bx * s) / c.xl); p(by / c.H); p(((bvx - vx) * s) / 4);
    p(armado); p(saque && saco ? 1 : 0); p(saque && !saco ? 1 : 0); p(c.xl / 1000); p(c.H / 500); p(c.arco / 100); p(Math.min(NMAX, mios.length + 1) / 4); p((c.xl - bx * s) / 500); p((c.xl + bx * s) / 500); p(cerca(c.H - Math.abs(by))); p((bvy - vy) / 4);
    for (const [l, M] of [[mios, NMAX - 1], [suyos, NMAX]]) { const r = l.map((z) => [Math.hypot(z[2] - x, z[3] - y), z]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < M; i++) if (r[i]) { const z = r[i][1]; p(((z[2] - x) * s) / 400); p((z[3] - y) / 400); p((z[4] * s) / 2.5); p(z[5] / 2.5); p(1); } else for (let j = 0; j < 5; j++) p(0); }
    return o;
  }
  // temp: cuánto azar al elegir; firme: cuánto mejor tiene que ser otra tecla para soltar la que tiene apretada (sin esto tiembla)
  function crear(modelo, campo, { azar = Math.random, temp = 0, firme = 0 } = {}) {
    const w = modelo.w, [H1, H2] = modelo.capas, NO = modelo.obs, NA = modelo.acciones, SALTO = modelo.salto || 4, c = { xl: campo.arcoX - 6, H: campo.alto, arco: campo.arcoY }; // las de verdad (xl: línea de los palos)
    let armado = 1, kAnt = 0, cuenta = 0, ult = 0, aAnt = 0; const o = new Float64Array(NO), h1 = new Float64Array(H1), h2 = new Float64Array(H2);
    const B1 = NO * H1, A2 = B1 + H1, B2 = A2 + H1 * H2, A3 = B2 + H2, B3 = A3 + H2 * (NA + 1);
    return { vio: o, decidir(q, pid) {
      const yo = q.p.find((z) => z[0] === pid); if (!yo) return 0;
      const [bx, by, bvx, bvy] = q.b, s = yo[1] === 2 ? -1 : 1, [, eq, x, y, vx, vy] = yo, dx = (bx - x) * s, dy = by - y, d = Math.hypot(dx, dy);
      if (!kAnt) armado = 1; else if (armado && d < 26) armado = 0; // lo mismo que lleva la cuenta el juego
      if (cuenta++ % SALTO) return ult;
      ver(o, q, yo, c, armado, NO === 90 ? 7 : 4);
      for (let i = 0; i < H1; i++) h1[i] = w[B1 + i]; for (let a = 0; a < NO; a++) if (o[a]) for (let i = 0; i < H1; i++) h1[i] += w[a * H1 + i] * o[a]; for (let i = 0; i < H1; i++) if (h1[i] < 0) h1[i] *= 0.01;
      for (let i = 0; i < H2; i++) h2[i] = w[B2 + i]; for (let a = 0; a < H1; a++) for (let i = 0; i < H2; i++) h2[i] += w[A2 + a * H2 + i] * h1[a]; for (let i = 0; i < H2; i++) if (h2[i] < 0) h2[i] *= 0.01;
      let m = -Infinity, a = 0; for (let j = 0; j < NA; j++) { let v = w[B3 + j]; for (let i = 0; i < H2; i++) v += w[A3 + j * H2 + i] * h2[i]; if (j === aAnt) v += firme; if (temp > 0) v -= temp * Math.log(-Math.log(azar() + 1e-12) + 1e-12); if (v > m) { m = v; a = j; } }
      const dir = a % 9, X = DX[dir] * s, Y = DY[dir]; kAnt = a >= 9 ? 1 : 0; aAnt = a;
      return (ult = (Y < 0 ? 1 : 0) | (Y > 0 ? 2 : 0) | (X < 0 ? 4 : 0) | (X > 0 ? 8 : 0) | (kAnt ? 16 : 0));
    } };
  }
  // lo que elegiría con esta vista: la probabilidad de cada una de las 18 teclas
  function probs(m, o) {
    const w = m.w, [H1, H2] = m.capas, NO = m.obs, NA = m.acciones, B1 = NO * H1, A2 = B1 + H1, B2 = A2 + H1 * H2, A3 = B2 + H2, B3 = A3 + H2 * (NA + 1), h1 = new Float64Array(H1), h2 = new Float64Array(H2), l = [];
    for (let i = 0; i < H1; i++) { let v = w[B1 + i]; for (let a = 0; a < NO; a++) v += w[a * H1 + i] * o[a]; h1[i] = v < 0 ? v * 0.01 : v; }
    for (let i = 0; i < H2; i++) { let v = w[B2 + i]; for (let a = 0; a < H1; a++) v += w[A2 + a * H2 + i] * h1[a]; h2[i] = v < 0 ? v * 0.01 : v; }
    for (let j = 0; j < NA; j++) { let v = w[B3 + j]; for (let i = 0; i < H2; i++) v += w[A3 + j * H2 + i] * h2[i]; l.push(v); }
    const x = Math.max(...l), e = l.map((v) => Math.exp(v - x)), s = e.reduce((a, v) => a + v, 0); return e.map((v) => v / s);
  }
  // Los niveles de Entrenar. La red es la misma: en los fáciles reacciona más tarde (cuadros de 1/60) y se equivoca más seguido
  const NIVELES = { 1: { temp: 1.5, retraso: 24 }, 2: { temp: 1.1, retraso: 18 }, 3: { temp: 0.8, retraso: 12 }, 4: { temp: 0.5, retraso: 7 }, 5: { temp: 0.3, retraso: 3 }, max: { temp: 0.15, retraso: 0 } };
  function crearNivel(modelo, campo, nivel = "max", azar = Math.random, porEquipo = 1) {
    // de a tres, los errores de todos se suman: con la demora del 1 contra 1 los niveles bajos no oponían resistencia
    const v = NIVELES[nivel] || NIVELES.max, f = porEquipo > 2, temp = f ? Math.max(0.15, v.temp * 0.45) : v.temp, retraso = f ? Math.round(v.retraso / 4) : v.retraso, j = crear(modelo, campo, { temp, azar, firme: 0.5 }), cola = [];
    return { decidir(q, pid) { if (!retraso) return j.decidir(q, pid); if (q.s === 0 && cola.length && cola[cola.length - 1].s !== 0) cola.length = 0; cola.push(q); if (cola.length > retraso + 1) cola.shift(); return j.decidir(cola[0], pid); } };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { crear, probs, ver, crearNivel, NIVELES }; else raiz.JugadorRed = { crear, probs, ver, crearNivel, NIVELES };
})(typeof self !== "undefined" ? self : this);
