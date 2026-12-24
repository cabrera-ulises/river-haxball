// El color propio de la app: de un color elegido salen el oscuro, el que va arriba (letras) y el de los fondos suaves.
// Si no se distingue del fondo del tema, se aclara u oscurece lo justo. Lo usan la interfaz y el juego.
(function (raiz) {
  "use strict";
  const ES = /^#[0-9a-f]{6}$/i;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
  const mezclar = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const luz = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  // null = el rojo de River, tal cual
  function acento(color, claro) {
    if (!ES.test(color || "")) return null;
    const fondo = rgb(claro ? "#f4f5f7" : "#202126"), hacia = claro ? [0, 0, 0] : [255, 255, 255];
    let c = rgb(color);
    for (let k = 0; k < 40 && contraste(c, fondo) < 3; k++) c = mezclar(c, hacia, 0.06);
    return { rojo: hex(c), rojo2: hex(mezclar(c, [0, 0, 0], 0.2)), rgb: c.map(Math.round).join(","), sobre: contraste(c, [255, 255, 255]) >= 3 ? "#ffffff" : "#111113" };
  }
  // para una barra entera con letras blancas: el mismo color, más oscuro
  function oscurecer(h) { let c = rgb(h); for (let k = 0; k < 40 && contraste(c, [255, 255, 255]) < 4; k++) c = mezclar(c, [0, 0, 0], 0.06); return hex(c); }
  const todo = { acento, oscurecer, contraste: (a, b) => contraste(rgb(a), rgb(b)) };
  if (typeof module !== "undefined" && module.exports) module.exports = todo; else raiz.ColorTema = todo;
})(typeof self !== "undefined" ? self : this);
