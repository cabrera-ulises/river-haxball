// Los ajustes propios de Haxball (los de su engranaje), para manejarlos desde el panel de River.
// Haxball los guarda en el localStorage de haxball.com y los lee al cargar. Formatos sacados de su código (game-min.js):
//   sí/no → "1" / "0"   ·   números → el número como texto   ·   teclas → JSON {"ArrowUp":"Up", "KeyX":"Kick", ...}
// view_mode: -1 Dinámico, 0 Restringido 840x410, 1..9 Completo con zoom 1x, 1.25x ... 3x (8 y 9 con las mejoras de parches_juego.js)
"use strict";

const AJUSTES = {
  view_mode: { tipo: "entero", def: -1, min: -1, max: 9 },
  extrapolation: { tipo: "entero", def: 0, min: -200, max: 1000 },
  show_indicators: { tipo: "si", def: true },
  team_colors: { tipo: "si", def: true },
  show_avatars: { tipo: "si", def: true },
  low_latency_canvas: { tipo: "si", def: true },
  sound_volume: { tipo: "num", def: 1, min: 0, max: 1 },
  sound_main: { tipo: "si", def: true },
  sound_chat: { tipo: "si", def: true },
  sound_highlight: { tipo: "si", def: true },
  sound_crowd: { tipo: "si", def: true },
  chat_height: { tipo: "entero", def: 160, min: 0, max: 600 },
  chat_focus_height: { tipo: "entero", def: 140, min: 0, max: 600 },
  chat_opacity: { tipo: "num", def: 0.8, min: 0, max: 1 },
  chat_bg_mode: { tipo: "opcion", def: "compact", opciones: ["compact", "full"] },
  player_keys: { tipo: "teclas" },
};
const ACCIONES = ["Up", "Down", "Left", "Right", "Kick", "ToggleChat"];  // ToggleChat: mostrar u ocultar el chat
const TECLAS_HAXBALL = { ArrowUp: "Up", KeyW: "Up", ArrowDown: "Down", KeyS: "Down", ArrowLeft: "Left", KeyA: "Left",
  ArrowRight: "Right", KeyD: "Right", KeyX: "Kick", Space: "Kick", ControlLeft: "Kick", ControlRight: "Kick",
  ShiftLeft: "Kick", ShiftRight: "Kick", Numpad0: "Kick" };
const CLAVES = Object.keys(AJUSTES);

function limpiarTeclas(t) {
  if (!t || typeof t !== "object") return null;
  const out = {};
  for (const [codigo, accion] of Object.entries(t).slice(0, 60)) {
    if (/^[A-Za-z0-9]{1,24}$/.test(codigo) && ACCIONES.includes(accion)) out[codigo] = accion;
  }
  return Object.keys(out).length ? out : null;
}

// lo que Haxball tiene guardado (textos crudos o null) → valores para el panel (con el default de Haxball si falta)
function leer(crudos) {
  const v = {};
  for (const k of CLAVES) {
    const d = AJUSTES[k], c = crudos ? crudos[k] : null;
    if (d.tipo === "si") v[k] = c == null ? d.def : c !== "0";
    else if (d.tipo === "entero" || d.tipo === "num") {
      const n = d.tipo === "entero" ? parseInt(c, 10) : parseFloat(c);
      v[k] = c == null || !Number.isFinite(n) ? d.def : n;
    } else if (d.tipo === "opcion") v[k] = d.opciones.includes(c) ? c : d.def;
    else if (d.tipo === "teclas") { let t = null; try { t = limpiarTeclas(JSON.parse(c)); } catch { /* roto o vacío */ } v[k] = t || { ...TECLAS_HAXBALL }; }
  }
  return v;
}

// cambios del panel → textos exactos para el localStorage de Haxball (lo que no es válido se ignora)
function serializar(cambios) {
  const out = {};
  for (const [k, val] of Object.entries(cambios || {})) {
    const d = AJUSTES[k];
    if (!d) continue;
    if (d.tipo === "si" && typeof val === "boolean") out[k] = val ? "1" : "0";
    else if ((d.tipo === "entero" || d.tipo === "num") && Number.isFinite(Number(val))) {
      let n = Math.min(d.max, Math.max(d.min, Number(val)));
      if (d.tipo === "entero") n = Math.round(n);
      out[k] = "" + n;
    } else if (d.tipo === "opcion" && d.opciones.includes(val)) out[k] = val;
    else if (d.tipo === "teclas") { const t = limpiarTeclas(val); if (t) out[k] = JSON.stringify(t); }
  }
  return out;
}

module.exports = { AJUSTES, CLAVES, ACCIONES, TECLAS_HAXBALL, leer, serializar, limpiarTeclas };
