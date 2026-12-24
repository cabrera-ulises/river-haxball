// Las camisetas que ves vos: cambian el dibujo de los jugadores en tu pantalla, no en la sala.
// Una camiseta = {n: nombre, a: ángulo de las franjas (0-359), t: color de la letra, c: de 1 a 3 colores}, igual que el /colors de Haxball.
(function (raiz) {
  "use strict";
  const PRESETS = [
    { n: "Banda roja", a: 45, t: "#111111", c: ["#ffffff", "#e30613", "#ffffff"] },
    { n: "Banda negra", a: 45, t: "#ffffff", c: ["#111111", "#e30613", "#111111"] },
    { n: "Rojo", a: 0, t: "#ffffff", c: ["#e56e56"] },
    { n: "Azul", a: 0, t: "#ffffff", c: ["#5689e5"] },
    { n: "Celeste y blanca", a: 0, t: "#111111", c: ["#74bdf0", "#ffffff", "#74bdf0"] },
    { n: "Azul y amarilla", a: 90, t: "#ffffff", c: ["#103f8f", "#f5c400", "#103f8f"] },
    { n: "Roja y blanca", a: 0, t: "#111111", c: ["#d8101f", "#ffffff", "#d8101f"] },
    { n: "Verde y blanca", a: 90, t: "#111111", c: ["#138a4b", "#ffffff", "#138a4b"] },
    { n: "Negra", a: 0, t: "#ffffff", c: ["#18181b"] },
    { n: "Blanca", a: 0, t: "#111111", c: ["#f4f4f5"] },
    { n: "Naranja", a: 0, t: "#111111", c: ["#ff8a1f"] },
    { n: "Violeta", a: 0, t: "#ffffff", c: ["#6d3bd1"] },
    { n: "Naranja fuerte", a: 0, t: "#111111", c: ["#f5a800"] },  // con la de abajo: las dos que mejor se distinguen con daltonismo
    { n: "Azul fuerte", a: 0, t: "#ffffff", c: ["#0b4fa8"] },
  ];
  const BASE = { para: "no", rojo: PRESETS[0], azul: PRESETS[3], mias: [] };
  const HEX = /^#[0-9a-f]{6}$/i, copia = (x) => JSON.parse(JSON.stringify(x));
  function camiseta(x) {
    if (!x || typeof x !== "object" || !Array.isArray(x.c)) return null;
    const c = x.c.filter((k) => HEX.test(k)).slice(0, 3).map((k) => k.toLowerCase());
    if (!c.length) return null;
    const a = Math.round(Number(x.a)) || 0;
    return { n: String(x.n ?? "").replace(/\s+/g, " ").trim().slice(0, 24) || "Sin nombre", a: ((a % 360) + 360) % 360, t: HEX.test(x.t) ? x.t.toLowerCase() : "#ffffff", c };
  }
  function limpiar(v) {
    v = v && typeof v === "object" ? v : {};
    return { para: ["no", "lados", "mio"].includes(v.para) ? v.para : "no", rojo: camiseta(v.rojo) || copia(BASE.rojo), azul: camiseta(v.azul) || copia(BASE.azul),
             mias: (Array.isArray(v.mias) ? v.mias : []).map(camiseta).filter(Boolean).slice(0, 60) };
  }
  const igual = (a, b) => a.a === b.a && a.t === b.t && a.c.join() === b.c.join();
  // «/colors red 60 FFFFFF E30613 FFFFFF E30613»: equipo, ángulo, letra y de 1 a 3 colores (el equipo puede faltar)
  function dePegado(texto) {
    const m = String(texto || "").trim().match(/^(?:\/colors\s+)?(?:(red|blue)\s+)?(-?\d{1,3})\s+((?:#?[0-9a-f]{6}(?:\s+|$)){2,4})$/i);
    if (!m) return null;
    const [t, ...c] = m[3].trim().split(/\s+/).map((k) => "#" + k.replace("#", ""));
    return { ...camiseta({ n: "Pegada", a: Number(m[2]), t, c }), equipo: m[1] ? (m[1].toLowerCase() === "red" ? "rojo" : "azul") : null };
  }
  const aComando = (k, equipo) => `/colors ${equipo === "azul" ? "blue" : "red"} ${k.a} ${[k.t, ...k.c].map((x) => x.slice(1).toUpperCase()).join(" ")}`;
  // lo que necesita la capa de la cancha: números como los de Haxball (el ángulo va de 0 a 255)
  function paraCapa(v) {
    const l = limpiar(v), num = (k) => ({ a: Math.round((k.a * 256) / 360) & 255, t: parseInt(k.t.slice(1), 16), c: k.c.map((x) => parseInt(x.slice(1), 16)) });
    return l.para === "no" ? null : { para: l.para, rojo: num(l.rojo), azul: num(l.azul) };
  }
  // el mismo dibujo que hace Haxball en cada jugador
  function dibujar(g, k, tam, letra) {
    g.save(); g.clearRect(0, 0, tam, tam); g.scale(tam / 64, tam / 64);
    g.beginPath(); g.arc(32, 32, 29, 0, 7); g.closePath(); g.save(); g.clip(); g.translate(32, 32); g.rotate((k.a * Math.PI) / 180);
    const d = 64 / k.c.length; k.c.forEach((x, i) => { g.fillStyle = x; g.fillRect(-32 + i * d, -32, d + 4, 64); });
    g.restore(); g.lineWidth = 4; g.strokeStyle = "#000"; g.stroke();
    g.fillStyle = k.t; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = "900 28px 'Arial Black','Arial Bold',Gadget,sans-serif"; g.fillText(letra, 32, 42);
    g.restore();
  }
  const degrade = (k) => (k.c.length === 1 ? k.c[0] : `linear-gradient(${k.a + 90}deg,${k.c.map((x, i) => `${x} ${(i * 100) / k.c.length}% ${((i + 1) * 100) / k.c.length}%`).join(",")})`);
  const todo = { PRESETS, BASE, camiseta, limpiar, igual, dePegado, aComando, paraCapa, dibujar, degrade };
  if (typeof module !== "undefined" && module.exports) module.exports = todo; else raiz.Camisetas = todo;
})(typeof self !== "undefined" ? self : this);
