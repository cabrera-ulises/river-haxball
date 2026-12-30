// Qué puesto le toca a cada uno según dónde estaba parado: la formación que mejor encaja. Lo usan Entrenar y que_pasaba.js.
(function (raiz) {
  "use strict";
  function puestosDe(FORMACIONES, lista, eq, campo) {
    const n = Math.min(7, Math.max(1, lista.length)), lado = eq === 1 ? 1 : -1; let mejor = null;
    for (const form of Object.values(FORMACIONES[n] || {})) {
      const libres = [...lista], van = new Map(); let costo = 0;
      for (const q of form) {
        if (!libres.length) break;
        const d = (x) => Math.hypot(x.p[0] * lado - q[1] * campo.arcoX, (x.p[1] - q[2] * campo.alto) * 0.8);
        libres.sort((a, b) => d(a) - d(b)); const x = libres.shift(); costo += d(x); van.set(x, q);
      }
      for (const x of libres) van.set(x, ["med", 0, 0]);
      if (!mejor || costo < mejor.costo) mejor = { costo, van };
    }
    return mejor.van;
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { puestosDe }; else raiz.PuestosJugada = { puestosDe };
})(typeof self !== "undefined" ? self : this);
