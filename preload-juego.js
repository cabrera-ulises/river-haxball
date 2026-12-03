// Corre adentro de Haxball (también en su iframe). No cambia cómo se juega ni cómo se ve la sala:
// solo suma el "VOS" al lado de tu nick (sin tapar el clic de la SS) y avisa cuando hay gol.
const { ipcRenderer } = require("electron");

let ajustes = { marcarVos: true, nickManual: "" };
ipcRenderer.invoke("ajustes").then((a) => { ajustes = a; revisar(); }).catch(() => {});
ipcRenderer.on("ajustes", (e, a) => { ajustes = a; limpiarVos(); revisar(); });

const avisar = (evento) => ipcRenderer.send("juego", evento);

// ---------- quién soy ----------
function miNick() {
  if (ajustes.nickManual && ajustes.nickManual.trim()) return ajustes.nickManual.trim();
  try {
    const crudo = localStorage.getItem("player_name");  // donde Haxball guarda tu nick
    if (!crudo) return null;
    try { const v = JSON.parse(crudo); if (typeof v === "string") return v.trim(); } catch { /* no era JSON */ }
    return crudo.trim();
  } catch { return null; }
}

// ---------- estilos del VOS ----------
function ponerEstilos() {
  if (document.getElementById("river-hax-estilos") || !document.head) return;
  const s = document.createElement("style");
  s.id = "river-hax-estilos";
  s.textContent = `
    .river-vos{display:inline-block;margin-left:6px;padding:0 5px;border-radius:3px;background:#e30613;color:#fff;
      font:700 10px/15px Arial,sans-serif;letter-spacing:.4px;vertical-align:1px;pointer-events:none;user-select:none}
    .river-yo{box-shadow:inset 3px 0 0 #e30613}`;
  document.head.appendChild(s);
}

// ---------- las listas de la sala (Rojo / Espectadores / Azul) ----------
function listasDeLaSala() {
  const listas = [...document.querySelectorAll('[class*="player-list-view"], [data-hook="t-red"], [data-hook="t-blue"], [data-hook="t-spec"]')];
  if (listas.length) return listas;
  // Si un día Haxball cambia los nombres: buscar en la pantalla de la sala (sin saber el equipo)
  const sala = document.querySelector('[class*="room-view"]');
  return sala ? [sala] : [];
}

const NO_TOCAR = '[class*="dialog"], [class*="popup"], [class*="chat"], h1, input, textarea, button';

function textoPropio(el) {
  // el texto del elemento sin contar nuestro VOS
  let t = "";
  for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue;
  return t.trim();
}

function celdasDeNombre(lista) {
  // celdas con texto y sin otros elementos adentro (salvo nuestro VOS): ahí está el nick
  // (nunca adentro del cartel de tu nick, del chat ni de botones: el cartel de la SS queda como siempre)
  return [...lista.querySelectorAll("*")].filter((el) =>
    [...el.children].every((h) => h.classList.contains("river-vos")) && textoPropio(el) && !el.closest(NO_TOCAR));
}

function limpiarVos() {
  document.querySelectorAll(".river-vos").forEach((b) => b.remove());
  document.querySelectorAll(".river-yo").forEach((f) => f.classList.remove("river-yo"));
}

function equipoDeLista(lista, todas) {
  const clase = `${lista.className} ${lista.getAttribute("data-hook") || ""}`.toLowerCase();
  if (/red|rojo/.test(clase)) return "rojo";
  if (/blue|azul/.test(clase)) return "azul";
  if (/spec/.test(clase)) return "espectador";
  const i = todas.indexOf(lista);  // Haxball las muestra en orden: Rojo, Espectadores, Azul
  return todas.length === 3 ? ["rojo", "espectador", "azul"][i] : null;
}

let miEquipo = null;

function marcarYo() {
  const nick = miNick();
  if (!nick) return;
  const listas = listasDeLaSala();
  if (!listas.length) return;
  let equipo = null;
  for (const lista of listas) {
    for (const celda of celdasDeNombre(lista)) {
      if (textoPropio(celda) !== nick) {
        celda.querySelector(":scope > .river-vos")?.remove();
        continue;
      }
      equipo = equipoDeLista(lista, listas) || equipo;
      if (ajustes.marcarVos && !celda.querySelector(":scope > .river-vos")) {
        const vos = document.createElement("span");
        vos.className = "river-vos";
        vos.textContent = "VOS";
        celda.appendChild(vos);
        const fila = celda.closest('[class*="player-list-item"]') || celda.parentElement;
        fila?.classList.add("river-yo");
      }
    }
  }
  if (equipo && equipo !== miEquipo) {
    miEquipo = equipo;
    avisar({ tipo: "equipo", equipo });
  }
}

// ---------- el marcador (para la canción de gol) ----------
let marcador = null;

function leerMarcador() {
  const porHook = [document.querySelector('[data-hook="red-score"]'), document.querySelector('[data-hook="blue-score"]')];
  let celdas = porHook.every(Boolean) ? porHook : null;
  if (!celdas) {
    const tablero = document.querySelector('[class*="scoreboard" i]');
    const nums = tablero ? [...tablero.querySelectorAll('[class*="score" i]')].filter((el) => /^\d+$/.test(el.textContent.trim())) : [];
    if (nums.length >= 2) celdas = [nums[0], nums[nums.length - 1]];
  }
  if (!celdas) return null;
  const visible = celdas[0].getClientRects().length > 0;
  return { rojo: parseInt(celdas[0].textContent, 10), azul: parseInt(celdas[1].textContent, 10), visible };
}

function revisarGoles() {
  const m = leerMarcador();
  if (!m || Number.isNaN(m.rojo) || Number.isNaN(m.azul)) return;
  if (marcador && m.rojo + m.azul === 0) { marcador = m; return; }  // partido nuevo
  if (marcador && m.visible) {
    if (m.rojo === marcador.rojo + 1 && m.azul === marcador.azul) avisar({ tipo: "gol", equipo: "rojo", nuestro: miEquipo === "rojo" });
    if (m.azul === marcador.azul + 1 && m.rojo === marcador.rojo) avisar({ tipo: "gol", equipo: "azul", nuestro: miEquipo === "azul" });
  }
  marcador = m;
}

// ---------- vigilar la pantalla (Haxball la cambia todo el tiempo) ----------
let pendiente = false;
function revisar() {
  pendiente = false;
  try { ponerEstilos(); marcarYo(); revisarGoles(); } catch { /* que nunca rompa el juego */ }
}
function programar() {
  if (pendiente) return;
  pendiente = true;
  setTimeout(revisar, 200);
}

function arrancar() {
  if (!document.body) return setTimeout(arrancar, 300);
  new MutationObserver(programar).observe(document.body, { childList: true, subtree: true, characterData: true });
  setInterval(programar, 2000);  // por las dudas: también cada 2 segundos
  revisar();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancar);
else arrancar();
