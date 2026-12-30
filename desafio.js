// «Desafío de la semana»: la misma jugada para todos los que tengan la app, de un gol de los partidos anteriores a esta semana.
// Sale de los datos públicos del club y de la fecha, así que no hace falta ningún servidor para que a todos les toque la misma.
"use strict";
const DIA = 86400000;
// el lunes de esta semana a las 0 de Argentina, en milisegundos
function lunes(ahora) { const l = ahora - 3 * 3600000, d = Math.floor(l / DIA); return (d - ((d + 3) % 7)) * DIA + 3 * 3600000; }
const revolver = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
// las jugadas de esta semana en orden: se usa la primera que se pueda armar
function candidatas(resultados, ahora = Date.now()) {
  const desde = lunes(ahora), l = [];
  for (const r of resultados || []) if (r.ts * 1000 < desde && /^recs\/\d{5,25}\.hbr2$/.test(r.rec_pagina || "")) for (const c of r.clips || []) if (!c.contra && c.autor && c.g - c.d >= 240) l.push({ r, i: c.i, k: revolver(`${desde}|${r.id}|${c.i}`) });
  return { semana: new Date(desde - 3 * 3600000).toISOString().slice(0, 10), lista: l.sort((a, b) => a.k - b.k) };
}
module.exports = { candidatas, lunes };
