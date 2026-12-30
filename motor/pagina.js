// La página de Haxball trae menú, avisos y estadísticas alrededor del juego. Acá se queda sólo el marco donde corre el juego.
// Si no lo encuentra devuelve null y se usa la página entera.
"use strict";
function soloElMarco(html) {
  const m = html.match(/<iframe\b[^>]*\bsrc=["'][^"']*game\.html[^"']*["'][^>]*>(\s*<\/iframe>)?/i); if (!m) return null;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Haxball</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#1b2430}iframe{position:fixed;inset:0;width:100%!important;height:100%!important;border:0;display:block}</style></head><body>${m[0].replace(/<\/iframe>|$/, "</iframe>")}</body></html>`;
}
module.exports = { soloElMarco };
