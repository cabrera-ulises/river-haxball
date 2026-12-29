// Guardar los ajustes sin perderlos nunca: se escriben aparte y recién enteros pasan a ser los de verdad, y queda una
// copia de los anteriores. Si se corta la luz justo ahí, o el archivo se rompe, se usa la copia. tests/test_guardado.js
"use strict";
const fs = require("fs");
const abrir = (ruta) => { try { const v = JSON.parse(fs.readFileSync(ruta, "utf8")); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };
function leer(ruta) {
  const v = abrir(ruta); if (v) return v;
  return abrir(ruta + ".copia") || abrir(ruta + ".nuevo") || {};
}
function guardar(ruta, datos) {
  try {
    const nuevo = ruta + ".nuevo", f = fs.openSync(nuevo, "w");
    try { fs.writeSync(f, JSON.stringify(datos, null, 2)); fs.fsyncSync(f); } finally { fs.closeSync(f); }
    if (abrir(ruta)) fs.copyFileSync(ruta, ruta + ".copia");  // sólo si la de ahora está sana
    fs.renameSync(nuevo, ruta);
    return true;
  } catch { return false; }  // disco lleno o sin permiso: quedan los anteriores
}
module.exports = { leer, guardar };
