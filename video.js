// Opciones de video que Chromium toma al arrancar (Ajustes → Rendimiento → Video), con red de seguridad: mientras se prueba una
// queda una marca; si la app se cerró sola antes de los 20 segundos, la próxima vez arranca en Automática.
"use strict";
const fs = require("fs");
const GRAFICAS = ["auto", "d3d11", "gl"];
const vive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
// devuelve {interruptores, volvio}: qué pasarle a Chromium, y si hubo que volver a Automática
function alArrancar(ajustes, marca, sigueVivo = vive) {
  let fallo = false;
  try { const pid = Number(fs.readFileSync(marca, "utf8")); fallo = !(pid > 0 && pid !== process.pid && sigueVivo(pid)); } catch { /* terminó bien */ }
  const libre = ajustes.fps > 0 && ajustes.motorPlaca !== false && ajustes.parchesJuego !== false;
  if (fallo) { try { fs.unlinkSync(marca); } catch { /* ya */ } return { interruptores: [], libre: false, volvio: ajustes.grafica !== "auto" || !!ajustes.placaPotente || libre }; }
  const i = [];
  if (ajustes.grafica !== "auto" && GRAFICAS.includes(ajustes.grafica)) i.push(["use-angle", ajustes.grafica]);
  if (ajustes.placaPotente === true) i.push(["force_high_performance_gpu"]);
  // más cuadros que el monitor: Chromium arranca sin su límite y el tope lo pone el motor de la cancha (motor/nucleo.js)
  if (libre) i.push(["disable-frame-rate-limit"], ["disable-gpu-vsync"]);
  return { interruptores: i, libre, volvio: false };
}
const probar = (marca) => { try { fs.writeFileSync(marca, String(process.pid)); } catch { /* sin marca */ } };
const anduvo = (marca) => { try { fs.unlinkSync(marca); } catch { /* no había */ } };
// dónde estaba la ventana la última vez, si todavía entra en alguna pantalla
function dondeEstaba(g, pantallas) {
  if (!g || ![g.x, g.y, g.width, g.height].every(Number.isFinite) || g.width < 1000 || g.height < 620) return null;
  const entra = pantallas.some((p) => { const a = p.workArea, w = Math.min(g.x + g.width, a.x + a.width) - Math.max(g.x, a.x), arriba = g.y >= a.y - 10 && g.y < a.y + a.height - 80; return w > 200 && arriba; });
  return entra ? { x: Math.round(g.x), y: Math.round(g.y), width: Math.round(g.width), height: Math.round(g.height) } : null;
}
module.exports = { GRAFICAS, alArrancar, probar, anduvo, dondeEstaba };
