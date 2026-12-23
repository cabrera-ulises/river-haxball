// Los cantos de la hinchada: los pone cada uno desde una carpeta de su PC (la app no trae ninguno).
// Acá, qué archivos hay y qué suena en cada momento. Lo que suena sale por la interfaz (interfaz.html).
"use strict";
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const ES_AUDIO = /\.(mp3|ogg|opus|wav|m4a|aac|flac|webm)$/i;
const BASE = { carpeta: "", gol: true, partido: false, volumen: 0.5, segundos: 20, apagados: [] };

function limpiar(c) {
  const v = { ...BASE, ...(c && typeof c === "object" ? c : {}) };
  const num = (x, min, max, def) => (Number.isFinite(Number(x)) ? Math.min(max, Math.max(min, Number(x))) : def);
  return { carpeta: typeof v.carpeta === "string" ? v.carpeta : "", gol: v.gol !== false, partido: v.partido === true,
           volumen: num(v.volumen, 0, 1, 0.5), segundos: num(v.segundos, 5, 60, 20),
           apagados: Array.isArray(v.apagados) ? v.apagados.filter((x) => typeof x === "string").slice(0, 500) : [] };
}

// los audios de la carpeta y de las que tenga adentro (hasta 2 niveles y 500 archivos)
function listar(carpeta, nivel = 0) {
  if (!carpeta) return [];
  let entradas = [];
  try { entradas = fs.readdirSync(carpeta, { withFileTypes: true }); } catch { return []; }
  const salida = [];
  for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }))) {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory() && nivel < 2) salida.push(...listar(ruta, nivel + 1));
    else if (e.isFile() && ES_AUDIO.test(e.name)) salida.push({ nombre: e.name.replace(ES_AUDIO, ""), archivo: e.name, url: pathToFileURL(ruta).href });
    if (salida.length >= 500) break;
  }
  return salida.slice(0, 500);
}

// uno al azar de los prendidos, sin repetir el anterior si hay más de uno
function elegir(lista, apagados, anterior, azar = Math.random) {
  const hay = lista.filter((x) => !apagados.includes(x.archivo));
  const otros = hay.length > 1 ? hay.filter((x) => x.archivo !== anterior) : hay;
  return otros.length ? otros[Math.floor(azar() * otros.length)] : null;
}

module.exports = { limpiar, listar, elegir, BASE };
