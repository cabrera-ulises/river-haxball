// Cómo se llaman las salas que creás y qué partido de la agenda les toca. Lo usan Crear sala (interfaz.html) y main.js.
const CERCA_DEL_PARTIDO = 15 * 60;  // un partido cuenta como «el de ahora» desde 15 minutos antes hasta 15 después
const sinPuntos = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 40);
const rivalDe = (p) => (p && p.rival && !/^\?+$/.test(p.rival) ? sinPuntos(p.rival) : "???");

function nombreDeSala({ modo, partido = null, porEquipo = 3, ban = false, nick = "" }) {
  if (modo === "ofis") return `River Plate vs ${rivalDe(partido)} ofi`;
  if (modo === "amis") return `River Plate vs ${rivalDe(partido)} ${/^x\d$/.test(partido?.modo || "") ? partido.modo : "x5"}`;
  if (modo === "trains") return "Train River interno";
  if (modo === "gana") return `x${porEquipo} gana sigue${ban ? " (pts ban)" : ""}`;
  return nick ? `Sala de ${sinPuntos(nick)}` : "Sala de Haxball";
}
// los partidos que se pueden elegir para ese modo, y cuál va solo (el que se está por jugar, o ninguno)
const TIPO_DE_SALA = { ofis: "ofi", amis: "amistoso" };
function partidosDeSala(proximos, modo, ahora) {
  const lista = (proximos || []).filter((p) => p.tipo === TIPO_DE_SALA[modo] && p.ts > ahora - 3 * 3600 && p.ts < ahora + 14 * 86400).sort((a, b) => a.ts - b.ts);
  const cerca = lista.filter((p) => Math.abs(p.ts - ahora) <= CERCA_DEL_PARTIDO).sort((a, b) => Math.abs(a.ts - ahora) - Math.abs(b.ts - ahora))[0] || null;
  return { lista, solo: cerca };
}
if (typeof module !== "undefined") module.exports = { nombreDeSala, partidosDeSala, CERCA_DEL_PARTIDO };
