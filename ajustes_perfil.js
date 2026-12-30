// Los ajustes de River Haxball por sección: con qué vienen de fábrica, y cuáles se pueden pasar a otra PC en un archivo.
// Es una lista cerrada: lo que no está acá (los perfiles con sus claves de Haxball, la cuenta de Discord, carpetas de la PC,
// salas, silenciados) nunca sale en el archivo ni entra desde uno.
"use strict";
const hax = require("./ajustes_haxball"), cantos = require("./cantos"), camisetas = require("./camisetas"), teclas = require("./teclas"), sonidos = require("./sonidos");

const si = (def) => ({ def, vale: (v) => typeof v === "boolean" });
const uno = (def, ...ops) => ({ def, vale: (v) => ops.includes(v) });
const simple = (v) => typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= 20);
const objeto = (def, claves) => ({ def, limpiar: (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  return Object.fromEntries(Object.entries(v).slice(0, 60).filter(([k, x]) => (claves ? claves.includes(k) && typeof x === "boolean" : /^[a-zA-Z]{2,20}$/.test(k) && simple(x))));
} });
const SECCIONES = {
  general: { app: { tema: uno("noche", "noche", "carbon", "claro", "rojo"), colorTema: { def: "", vale: (v) => v === "" || /^#[0-9a-f]{6}$/i.test(v) }, fuente: uno("condensada", "condensada", "rivercamp", "barlow", "sistema", "propia"),
    fuenteEn: objeto({ menu: true, titulos: true, cancha: true }, ["menu", "titulos", "cancha"]), tamInterfaz: uno(1, 0.9, 1, 1.15, 1.3), sinAnuncios: si(true), avisosPartido: si(true),
    arrancarConWindows: si(false), abrirEnInicio: si(true), parchesJuego: si(true), salirSinConfirmar: si(false) } },
  cancha: { app: { fotosCancha: si(true), fuegosBienvenida: si(true), festejoGol: si(true), pirotecnia: si(true), repeticionGol: si(true), barraSala: si(true),
    capa: objeto({}), limitesSala: uno("clasico", "clasico", "tarjetas") } },
  // al restablecer vuelve lo que se ve, pero el guardarropa queda (unir)
  camisetas: { app: { camisetas: { def: camisetas.limpiar({}), limpiar: (v) => (v && typeof v === "object" ? camisetas.limpiar(v) : undefined) } } },
  rendimiento: { app: { escala: uno(1, 1, 0.75, 0.5), fps: uno(0, 0, 120, 240, 480, 5000), conexion: uno("auto", "auto", "ipv4", "principal"),
    motorPlaca: si(true), entrarYa: si(true), paginaLiviana: si(true), prioridadAlta: si(true), memoriaJuego: si(true),
    grafica: uno("auto", "auto", "d3d11", "gl"), placaPotente: si(false), abrirCompleta: si(false), alEmpezar: uno("no", "no", "parpadea", "frente") } },
  juego: { app: {}, haxball: ["view_mode", "extrapolation", "show_indicators", "team_colors", "show_avatars", "low_latency_canvas"] },
  sonido: { app: { sonidosApp: { def: { menu: true, sala: true, chat: true, vol: 0.5 }, limpiar: (v) => (v && typeof v === "object" ? sonidos.limpiar(v) : undefined) }, cantos: { def: { gol: true, partido: false, volumen: 0.5, segundos: 20 }, limpiar: (v) => {
    if (!v || typeof v !== "object") return undefined;
    const { gol, partido, volumen, segundos } = cantos.limpiar(v); return { gol, partido, volumen, segundos }; } } },
    haxball: ["sound_volume", "sound_main", "sound_chat", "sound_highlight", "sound_crowd"] },
  controles: { app: {}, haxball: ["player_keys"] },
  chat: { app: { marcarVos: si(true), atajosChat: { def: [{ atajo: "/e", texto: "/extrapolation" }, { atajo: ";vr", texto: "VAMOS RIVER" }], limpiar: (v) => (Array.isArray(v)
    ? v.filter((a) => a && typeof a.atajo === "string" && typeof a.texto === "string" && a.texto.trim() && /^\S{1,30}$/.test(a.atajo)).slice(0, 100).map((a) => ({ atajo: a.atajo, texto: a.texto.slice(0, 140) })) : undefined) } },
    haxball: ["chat_height", "chat_focus_height", "chat_opacity", "chat_bg_mode"] },
  teclas: { app: { teclas: { def: teclas.limpiarTeclas({}), limpiar: (v) => (v && typeof v === "object" ? teclas.limpiarTeclas(v) : undefined) },
    macros: { def: [], limpiar: (v) => (Array.isArray(v) ? teclas.limpiarMacros(v) : undefined) } } },
  clips: { app: { recSola: si(true), recCuantas: uno(20, 10, 20, 50, 100), clips: si(true), clipSeg: uno(30, 15, 30, 45, 60), clipCalidad: uno("720", "720", "1080", "1080x60"), clipMarcador: si(true), clipGol: uno("no", "no", "nuestros", "todos") } },
  discord: { app: { discordPresencia: si(true), discordMostrarSala: si(false), discordUnirse: si(false) } },
};
const DE_APP = Object.assign({}, ...Object.values(SECCIONES).map((s) => s.app));
const copia = (x) => JSON.parse(JSON.stringify(x));

// lo que vale de unos ajustes (los que no son de la lista o no tienen sentido, afuera)
function limpiarApp(a) {
  const out = {};
  for (const [k, d] of Object.entries(DE_APP)) {
    if (!a || typeof a !== "object" || !Object.hasOwn(a, k)) continue;
    const v = d.limpiar ? d.limpiar(a[k]) : d.vale(a[k]) ? a[k] : undefined;
    if (v !== undefined) out[k] = copia(v);
  }
  return out;
}
function limpiarHaxball(h) {
  const crudo = hax.serializar(h && typeof h === "object" && !Array.isArray(h) ? h : {}), leido = hax.leer(crudo);
  return Object.fromEntries(Object.keys(crudo).map((k) => [k, leido[k]]));
}
// {general: {app: {...}, haxball: {...}}, ...} con lo de fábrica de cada sección
function fabrica() {
  const h = hax.leer({});
  return Object.fromEntries(Object.entries(SECCIONES).map(([s, x]) => [s, { app: Object.fromEntries(Object.entries(x.app).map(([k, d]) => [k, copia(d.def)])),
    haxball: Object.fromEntries((x.haxball || []).map((k) => [k, h[k]])) }]));
}
// los cantos se guardan con la carpeta y los apagados de esta PC: eso no se toca al restablecer ni al cargar un archivo
const unir = (ajustes, cambios) => (cambios.cantos ? { ...cambios, cantos: { ...(ajustes.cantos || {}), ...cambios.cantos } } : cambios);

const TIPO = "ajustes-river-haxball";
function exportar(ajustes, valoresHaxball, version) {
  const app = limpiarApp(ajustes);
  if (app.fuente === "propia") delete app.fuente; // el archivo de la fuente está en esta PC
  return JSON.stringify({ tipo: TIPO, version: String(version || ""), app, haxball: valoresHaxball ? limpiarHaxball(valoresHaxball) : {} }, null, 2);
}
// texto del archivo → {ok, app, haxball, cuantos} o {ok: false, mensaje}
function importar(texto) {
  let d; try { d = JSON.parse(String(texto).replace(/^\uFEFF/, "")); } catch { d = null; }
  if (!d || typeof d !== "object" || d.tipo !== TIPO) return { ok: false, mensaje: "Ese archivo no es una configuración de River Haxball." };
  const app = limpiarApp(d.app), haxball = limpiarHaxball(d.haxball);
  if (app.fuente === "propia") delete app.fuente;
  const cuantos = Object.keys(app).length + Object.keys(haxball).length;
  return cuantos ? { ok: true, app, haxball, cuantos } : { ok: false, mensaje: "El archivo no trae ningún ajuste que se pueda usar." };
}
module.exports = { SECCIONES, fabrica, exportar, importar, limpiarApp, limpiarHaxball, unir };
