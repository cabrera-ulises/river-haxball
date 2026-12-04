// Corre adentro de Haxball (también en su iframe). No cambia cómo se juega ni cómo se ve la sala:
// solo suma el "VOS" al lado de tu nick (sin tapar el clic de la SS), avisa cuando hay gol,
// agranda tus atajos del chat y esconde los mensajes de quien silenciaste (sólo para vos).
const { ipcRenderer } = require("electron");

let ajustes = { marcarVos: true, nickManual: "", festejoGol: true, fuegosBienvenida: true, pirotecnia: true, sinAnuncios: true,
                silenciados: [], atajosChat: [], clips: true, escala: 1 };
try { ajustes = ipcRenderer.sendSync("ajustes-ya") || ajustes; } catch { /* se piden de nuevo abajo */ }
ipcRenderer.invoke("ajustes").then((a) => { ajustes = a; revisar(); }).catch(() => {});
ipcRenderer.on("ajustes", (e, a) => { ajustes = a; ponerEscala(); ponerTema(); limpiarVos(); mostrarSilenciados(); revisar(); });

// ---------- gráficos: escala de resolución ----------
// Es la misma opción «Resolution Scaling» de Haxball (localStorage resolution_scale): se deja antes de que
// Haxball arranque, así que vale desde que se abre.
function ponerEscala() {
  try { localStorage.setItem("resolution_scale", String(Number(ajustes.escala) || 1)); } catch { /* sin almacenamiento */ }
}
ponerEscala();
ipcRenderer.on("festejo", (e, { tipo }) => { if (document.querySelector("canvas") || listasDeLaSala().length) festejar(tipo, true); });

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
// la columna de publicidad de Haxball (.rightbar, a la derecha de la página) y los anuncios de Google
const SIN_ANUNCIOS = `
  .rightbar, ins.adsbygoogle, [id^="google_ads"], [id^="div-gpt-ad"], .adsbygoogle,
  iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], iframe[src*="amazon-adsystem.com"]{display:none!important}`;

function ponerSinAnuncios() {
  if (!document.head) return;
  let s = document.getElementById("river-hax-sin-anuncios");
  const quiero = ajustes.sinAnuncios !== false;
  if (quiero && !s) {
    s = document.createElement("style");
    s.id = "river-hax-sin-anuncios";
    s.textContent = SIN_ANUNCIOS;
    document.head.appendChild(s);
  } else if (!quiero && s) s.remove();
}

// ---------- tema River: toda la interfaz de Haxball con los colores y letras de River Haxball ----------
// Sólo CSS (colores, bordes, letras): no se mueve ni se tapa nada, así que todo se clickea igual que siempre.
// También saca la barra de arriba de la página (HaxBall / News / Play / About / Community).
const TEMA_RIVER = `:root{--rv-negro:#0b0b0b;--rv-fondo:#121214;--rv-tarjeta:#19191c;--rv-tarjeta2:#222226;--rv-hover:#2c2c31;--rv-linea:#2a2a2f;
  --rv-rojo:#e30613;--rv-rojo2:#b8050f;--rv-blanco:#f4f4f5;--rv-gris:#9b9ea6;--rv-gris2:#6b6e76;--rv-verde:#23a559;--rv-ambar:#f0b232;
  --rv-letra:"Segoe UI",system-ui,-apple-system,sans-serif;--rv-titulo:"River Barlow","Segoe UI",sans-serif}
html[data-river-tema=carbon]{--rv-negro:#1a1b1f;--rv-fondo:#202126;--rv-tarjeta:#2a2b31;--rv-tarjeta2:#34353c;--rv-hover:#3d3e46;--rv-linea:#3b3c44}

/* la página de afuera: sin la barra HaxBall / News / Play / About / Community, la cancha ocupa todo */
.header{display:none!important}
body{color:var(--rv-blanco)!important;font-family:var(--rv-letra)!important}
/* el fondo de los menús: negro, con una cancha de Haxball apenas marcada y la banda roja cruzando por el medio
   (las dos se corren con los menús para quedar en el medio de la ventana; en el partido las tapa la cancha) */
html{--rv-riel:0px}
body{background:
  url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' fill='none' stroke='%23fff' stroke-opacity='.05' stroke-width='3'%3E%3Crect x='20' y='20' width='1160' height='660' rx='8'/%3E%3Cline x1='600' y1='20' x2='600' y2='680'/%3E%3Ccircle cx='600' cy='350' r='100'/%3E%3Ccircle cx='600' cy='350' r='5' fill='%23fff' fill-opacity='.08'/%3E%3Crect x='20' y='180' width='180' height='340'/%3E%3Crect x='1000' y='180' width='180' height='340'/%3E%3Crect x='20' y='275' width='64' height='150'/%3E%3Crect x='1116' y='275' width='64' height='150'/%3E%3Cpath d='M200 290a75 75 0 0 1 0 120M1000 290a75 75 0 0 0 0 120'/%3E%3C/svg%3E") calc(50% - var(--rv-riel) / 2) 50% / min(88vw,150vh) auto no-repeat fixed,
  linear-gradient(118deg,transparent 0 44%,rgba(227,6,19,.12) 44% 56%,transparent 56%)
    calc(var(--rv-riel) / -2) 0 / calc(100% + var(--rv-riel)) 100% no-repeat fixed,
  radial-gradient(ellipse at calc(50% - var(--rv-riel) / 2) 42%,#1b1b1f 0,var(--rv-negro) 72%) fixed!important}
body>div>[class$="-view"]:not(.game-view){padding-right:var(--rv-riel)!important;box-sizing:border-box!important}
/* el logo de HaxBall de la pantalla del nick viene corrido 20px a la derecha: al medio */
.choose-nickname-view>img{left:0!important}
::selection{background:var(--rv-rojo);color:#fff}

/* ---------- cuadros (lista de salas, sala, crear sala, ajustes, elegir cancha, etc.) ---------- */
.dialog,.room-view>.container{background:var(--rv-fondo)!important;border-radius:14px!important;border:1px solid #000!important;
  box-shadow:0 18px 50px rgba(0,0,0,.55)!important;color:var(--rv-blanco)}
.dialog>h1,.room-view>.container>h1{font-family:var(--rv-titulo)!important;font-weight:800!important;font-size:26px!important;
  line-height:1.1!important;letter-spacing:.2px;border-bottom:1px solid var(--rv-linea)!important;padding-bottom:8px!important}
.dialog>h1::before,.room-view>.container>h1::before{content:"";display:inline-block;width:7px;height:.8em;margin:0 12px 0 3px;
  background:var(--rv-rojo);transform:skewX(-20deg);vertical-align:-.04em;pointer-events:none}
.dialog p,.dialog .lbl,.room-view .lbl{color:var(--rv-gris)}
html[data-river-tema=rojo] .dialog,html[data-river-tema=rojo] .room-view>.container{border-top:3px solid var(--rv-rojo)!important}

/* botones */
.dialog button,.room-view button,.room-view>.container button,.game-view>.buttons button,.chatbox-view-contents>.input button,
.replay-controls-view button,.disconnected-view button,.dialog .file-btn label,.room-view>.container .file-btn label,
.dialog .label-input,.room-view>.container .label-input{background:var(--rv-tarjeta2)!important;color:var(--rv-blanco)!important;
  border-radius:9px!important;transition:background .12s}
.dialog button:hover,.room-view button:hover,.game-view>.buttons button:hover,.chatbox-view-contents>.input button:hover,
.replay-controls-view button:hover,.disconnected-view button:hover,.dialog .file-btn label:hover,.room-view>.container .file-btn label:hover
{background:var(--rv-hover)!important}
.dialog button:active,.room-view button:active,.game-view>.buttons button:active,.chatbox-view-contents>.input button:active,
.replay-controls-view button:active,.disconnected-view button:active{background:var(--rv-tarjeta)!important}
.dialog button:disabled,.room-view button:disabled,.game-view>.buttons button:disabled,.chatbox-view-contents>.input button:disabled,
.replay-controls-view button:disabled,.disconnected-view button:disabled,.connecting-view button:disabled
{background:var(--rv-tarjeta2)!important;opacity:.4}
/* lo principal, en rojo: entrar, crear, OK, empezar el partido */
.dialog button[data-hook=join],.dialog button[data-hook=ok],.dialog button[data-hook=play],.create-room-view button[data-hook=create],
.pick-stadium-view button[data-hook=pick],.kick-player-view button[data-hook=kick],
.connecting-view button,.disconnected-view button[data-hook=ok]{background:var(--rv-rojo)!important;font-weight:600}
.dialog button[data-hook=join]:hover,.dialog button[data-hook=ok]:hover,.create-room-view button[data-hook=create]:hover,
.pick-stadium-view button[data-hook=pick]:hover,.kick-player-view button[data-hook=kick]:hover,
.dialog button[data-hook=play]:hover,.connecting-view button:hover{background:var(--rv-rojo2)!important}
.dialog button[data-hook=join]:disabled{background:var(--rv-tarjeta2)!important}
.room-view button[data-hook=start-btn]{background:var(--rv-verde)!important;font-weight:600}
.room-view button[data-hook=start-btn]:hover{background:#2bbf68!important}
.room-view button[data-hook=stop-btn]{background:var(--rv-rojo)!important;font-weight:600}
.room-view button[data-hook=stop-btn]:hover{background:var(--rv-rojo2)!important}
.room-view button[data-hook=start-btn]:disabled,.room-view button[data-hook=stop-btn]:disabled{background:var(--rv-tarjeta2)!important}
.room-view>.container>.header-btns [data-hook=rec-btn] i{color:var(--rv-gris2)!important}
.room-view>.container>.header-btns [data-hook=rec-btn].active i{color:var(--rv-rojo)!important}

/* campos */
.dialog input:not([type=range]),.room-view>.container input:not([type=range]),.dialog select,.room-view>.container select,
.chatbox-view-contents>.input input[type=text]{background:var(--rv-negro)!important;color:var(--rv-blanco)!important;
  border:1px solid var(--rv-linea)!important;border-radius:9px!important}
.dialog input:focus:not([type=range]),.room-view>.container input:focus:not([type=range]),.chatbox-view-contents>.input input[type=text]:focus,
.dialog select:hover:not(:disabled),.room-view>.container select:hover:not(:disabled){border-color:var(--rv-rojo)!important;outline:none}
.dialog .label-input input{border-color:transparent!important}
option{background:var(--rv-fondo)!important;color:var(--rv-blanco)}

/* ---------- lista de salas ---------- */
.roomlist-view>.notice{background:var(--rv-fondo)!important;border:1px solid var(--rv-linea);border-radius:12px!important}
.roomlist-view .list table.header{background:var(--rv-fondo)!important;color:var(--rv-gris)}
.roomlist-view .list .separator{background:var(--rv-linea)!important}
.roomlist-view .list tbody tr:hover{background:var(--rv-tarjeta2)!important}
.roomlist-view .list tbody tr.selected{background:rgba(227,6,19,.2)!important}
.roomlist-view .list tbody tr.selected td:first-child{box-shadow:inset 3px 0 0 var(--rv-rojo)}
.roomlist-view .list tbody tr.old{color:var(--rv-gris2)!important}
.roomlist-view .list tbody .flashtag{background:var(--rv-rojo2)!important}
.roomlist-view .list .simplebar-scrollbar,.roomlist-view .list .simplebar-scrollbar::before{background:var(--rv-hover)!important}
.roomlist-view .filters .bool{background:var(--rv-tarjeta2)!important;border-radius:8px!important}
.roomlist-view .filters .bool:hover{background:var(--rv-hover)!important}
.roomlist-view>.dialog>p[data-hook=count],.roomlist-view [data-hook=count]{color:var(--rv-gris)}

/* ---------- la sala ---------- */
.room-view>.container>.teams .player-list-view .list{background:var(--rv-negro)!important;border-radius:10px;border:1px solid var(--rv-linea)}
.room-view .player-list-item:hover{background:var(--rv-tarjeta)!important}
.room-view .player-list-item.admin [data-hook=name],.room-view>.container>.settings [data-hook=stadium-name].custom
{color:var(--rv-ambar)!important}
.room-view>.container>.teams .player-list-view.t-red button[data-hook=join-btn]{color:#ff7b7b!important}
.room-view>.container>.teams .player-list-view.t-blue button[data-hook=join-btn]{color:#a9b4ff!important}

/* ---------- elegir cancha, ubicación, ajustes ---------- */
.pick-stadium-view .list>.elem:hover,.change-location-view .list>.elem:hover{background:var(--rv-tarjeta2)!important}
.pick-stadium-view .list>.elem.selected,.change-location-view .list>.elem.selected{background:rgba(227,6,19,.2)!important}
.pick-stadium-view .list>.elem.custom{color:var(--rv-ambar)!important}
.pick-stadium-view .list,.change-location-view .list{background:var(--rv-negro);border-radius:10px}
.settings-view .tabs button{background:var(--rv-tarjeta2)!important}
.settings-view .tabs .selected{background:var(--rv-rojo)!important}
.settings-view .section .inputrow:nth-child(odd){background:var(--rv-tarjeta)!important}
.settings-view .section .inputrow>:not(:first-child),.settings-view .section select{background:var(--rv-tarjeta2)!important;border-radius:8px!important;border:0!important}
.settings-view .section .inputrow>:not(:first-child):hover,.settings-view .section select:hover{background:var(--rv-hover)!important}
.settings-view .section .toggle:hover{background:var(--rv-tarjeta2)!important}
.settings-view [data-hook=presskey]{background:rgba(0,0,0,.8)!important}

/* ---------- chat ---------- */
.chatbox-view-contents{background:rgba(18,18,20,var(--chat-opacity,1))!important;border-top-left-radius:12px!important;
  border-top-right-radius:12px!important;font-family:var(--rv-letra)}
.game-view.chat-bg-full .bottom-section{background:rgba(18,18,20,var(--chat-opacity,1))!important}
.game-view.chat-bg-full .bottom-section .chatbox-view-contents{background:none!important}
.chatbox-view-contents>.log .log-contents p.notice{color:#7fd6a3!important}
.chatbox-view-contents>.log .log-contents p.announcement{border-left-color:var(--rv-rojo)!important}
.chatbox-view-contents>.autocompletebox{background:var(--rv-tarjeta2)!important;color:var(--rv-blanco)!important;
  border:1px solid var(--rv-linea)!important;border-radius:8px;overflow:hidden}
.chatbox-view-contents>.autocompletebox>div:hover{background:var(--rv-hover)!important}
.chatbox-view-contents>.autocompletebox>div.selected{background:rgba(227,6,19,.35)!important}

/* ---------- en el partido ---------- */
.game-view>.buttons{background:var(--rv-fondo)!important;border-bottom-left-radius:12px!important}
.game-view>[data-hook=popups]{background:rgba(0,0,0,.55)!important}
.game-state-view .bar{background:var(--rv-negro)!important;border-radius:0 0 12px 12px!important;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.game-state-view .bar>.scoreboard .teamicon{border-radius:4px!important}
.game-state-view.restricted{background:var(--rv-fondo)!important}
.game-state-view.restricted .bar{background:none!important;box-shadow:none}
.stats-view{background:rgba(11,11,11,.55)!important;border-radius:8px;font-family:var(--rv-letra)}
.sound-button-container .sound-slider{background:var(--rv-fondo)!important;border-radius:10px!important}
.sound-button-container .sound-slider-bar-bg{background:var(--rv-hover)!important}
.sound-button-container .sound-slider-bar{background:var(--rv-rojo)!important}
.sound-button-container .sound-slider:hover .sound-slider-bar{background:#ff2a36!important}

/* ---------- repeticiones ---------- */
.replay-controls-view{background:var(--rv-negro)!important}
.replay-controls-view .timebar .barbg{background:var(--rv-tarjeta2)!important}
.replay-controls-view .timebar .bar{background:var(--rv-rojo)!important}

/* ---------- barras y deslizadores ---------- */
.slider::-webkit-slider-thumb{background:var(--rv-rojo)!important}
.slider::-webkit-slider-runnable-track{background:var(--rv-linea)!important}
.ps__thumb-x,.ps__thumb-y{background-color:var(--rv-hover)!important}
.thin-scrollbar::-webkit-scrollbar-thumb,.subtle-thin-scrollbar:hover::-webkit-scrollbar-thumb{background:var(--rv-hover)!important}
.thin-scrollbar::-webkit-scrollbar,.subtle-thin-scrollbar:hover::-webkit-scrollbar{background:transparent!important}
.dialog ::-webkit-scrollbar{width:8px;background:transparent}
.dialog ::-webkit-scrollbar-thumb{background:var(--rv-hover);border-radius:4px}
`;
let fuentesRiver = null;
function cssFuentes() {
  if (fuentesRiver === null) {
    try { fuentesRiver = ipcRenderer.sendSync("fuentes-river") || {}; } catch { fuentesRiver = {}; }
  }
  return Object.entries(fuentesRiver).map(([peso, b64]) =>
    `@font-face{font-family:"River Barlow";font-weight:${peso};src:url(data:font/ttf;base64,${b64}) format("truetype")}`).join("\n");
}
// Haxball se dibuja a la derecha de la barra de River: los menús (no la cancha del partido) se corren la mitad
// de esa barra para quedar en el medio de la ventana. En pantalla completa no hay barra y no se corren.
let riel = null;
function ponerRiel() {
  if (riel === null) { try { riel = ipcRenderer.sendSync("riel-ya"); } catch { riel = 0; } }
  document.documentElement.style.setProperty("--rv-riel", `${Number(riel) || 0}px`);
}
ipcRenderer.on("riel", (e, px) => { riel = px; ponerRiel(); });
function ponerTema() {
  if (!document.head) return;
  document.documentElement.dataset.riverTema = ajustes.tema || "noche";
  ponerRiel();
  if (document.getElementById("river-hax-tema")) return;
  const s = document.createElement("style");
  s.id = "river-hax-tema";
  s.textContent = cssFuentes() + "\n" + TEMA_RIVER;
  document.head.appendChild(s);
}

function ponerEstilos() {
  ponerSinAnuncios();
  ponerTema();
  if (document.getElementById("river-hax-estilos") || !document.head) return;
  const s = document.createElement("style");
  s.id = "river-hax-estilos";
  s.textContent = `
    .river-vos{display:inline-block;margin-left:6px;padding:0 5px;border-radius:3px;background:#e30613;color:#fff;
      font:700 10px/15px Arial,sans-serif;letter-spacing:.4px;vertical-align:1px;pointer-events:none;user-select:none}
    .river-yo{box-shadow:inset 3px 0 0 #e30613}
    .river-silenciado{display:none!important}
    .river-nota{color:#9b9ea6!important;font-style:italic}`;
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

let miEquipo = null, enSala = false;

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

function nombreSala() {
  const h = document.querySelector('[data-hook="room-name"]') || document.querySelector('[class*="room-view"] h1');
  return h ? h.textContent.trim().slice(0, 100) : "";
}

// Estás en una sala si se ve la cancha, el marcador, el chat o la lista de jugadores.
// Ojo: cuando cerrás el menú (Esc) Haxball saca las listas pero seguís adentro, así que no alcanza con mirar las listas.
const PARTES_DE_SALA = '[class*="game-view"], [class*="game-state-view"], [class*="chatbox-view"], [class*="room-view"]';
let sinSalaDesde = 0, festejoHecho = false, nombreAvisado = "";

function revisarSala() {
  const hay = !!document.querySelector(PARTES_DE_SALA) || listasDeLaSala().length > 0;
  if (hay) {
    sinSalaDesde = 0;
    const nombre = nombreSala();
    if (!enSala) {  // recién entraste a una sala
      enSala = true;
      nombreAvisado = nombre;
      avisar({ tipo: "sala", nombre });
    } else if (nombre && nombre !== nombreAvisado) {  // el nombre aparece recién cuando se ve el menú
      nombreAvisado = nombre;
      avisar({ tipo: "nombre", nombre });
    }
    // los fuegos: una sola vez por sala (al entrar), nunca al abrir o cerrar el menú
    if (!festejoHecho) {
      festejoHecho = true;
      festejar("bienvenida");
    }
    return;
  }
  if (!enSala) return;
  // sólo cuenta como que saliste si no queda nada de la sala por 3 segundos seguidos
  if (!sinSalaDesde) { sinSalaDesde = Date.now(); setTimeout(programar, 3100); return; }
  if (Date.now() - sinSalaDesde < 3000) return;
  enSala = false;
  festejoHecho = false;
  sinSalaDesde = 0;
  nombreAvisado = "";
  avisar({ tipo: "salir" });
  miEquipo = null;
  marcador = null;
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
  const cambio = !marcador || m.rojo !== marcador.rojo || m.azul !== marcador.azul;
  if (cambio) avisar({ tipo: "marcador", rojo: m.rojo, azul: m.azul, equipo: miEquipo });  // para Discord
  if (marcador && m.rojo + m.azul === 0) { marcador = m; return; }  // partido nuevo
  if (marcador && m.visible) {
    if (m.rojo === marcador.rojo + 1 && m.azul === marcador.azul) avisar({ tipo: "gol", equipo: "rojo", nuestro: miEquipo === "rojo" });
    if (m.azul === marcador.azul + 1 && m.rojo === marcador.rojo) avisar({ tipo: "gol", equipo: "azul", nuestro: miEquipo === "azul" });
    const deQuien = m.rojo > marcador.rojo ? "rojo" : m.azul > marcador.azul ? "azul" : null;
    if (deQuien && deQuien === miEquipo) festejar("gol");
  }
  marcador = m;
}

// ---------- vigilar la pantalla (Haxball la cambia todo el tiempo) ----------
let pendiente = false;
function revisar() {
  pendiente = false;
  try { ponerEstilos(); revisarSala(); marcarYo(); revisarGoles(); esconderSilenciados(); } catch { /* que nunca rompa el juego */ }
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


// ---------- festejos: fuegos artificiales y la banda de River (capa transparente: no tapa ni un clic) ----------
let capa = null, particulas = [], cohetes = [], cartel = null, animando = false, finFestejo = 0;
const COLORES = ["#e30613", "#ffffff", "#ff3b47", "#ffd166", "#ffffff"];

function festejar(tipo, prueba = false) {
  if (!prueba && tipo === "gol" && !ajustes.festejoGol) return;
  if (!prueba && tipo === "bienvenida" && !ajustes.fuegosBienvenida) return;
  if (!document.body) return;
  avisar({ tipo: "festejo", cual: tipo, prueba });
  if (!capa) {
    capa = document.createElement("canvas");
    capa.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000";
    document.body.appendChild(capa);
  }
  const ahora = performance.now();
  const dura = tipo === "gol" ? 3800 : 3200;
  finFestejo = Math.max(finFestejo, ahora + dura);
  const cuantos = tipo === "gol" ? (ajustes.pirotecnia === false ? 0 : 9) : 6;
  for (let i = 0; i < cuantos; i++) setTimeout(() => lanzar(), i * (tipo === "gol" ? 260 : 380));
  cartel = { texto: tipo === "gol" ? "GOL" : "VAMOS RIVER", desde: ahora, dura: tipo === "gol" ? 2600 : 1800, grande: tipo === "gol",
             gol: tipo === "gol", inicio: Date.now() };
  if (!animando) { animando = true; requestAnimationFrame(dibujar); }
}

function lanzar() {
  const W = innerWidth, H = innerHeight;
  cohetes.push({ x: W * (0.15 + Math.random() * 0.7), y: H + 10, vx: (Math.random() - 0.5) * 1.5,
                 vy: -(H * 0.012 + Math.random() * H * 0.006), objetivo: H * (0.15 + Math.random() * 0.3),
                 color: COLORES[Math.floor(Math.random() * COLORES.length)] });
}

function explotar(c) {
  const n = 46 + Math.floor(Math.random() * 20);
  for (let i = 0; i < n && particulas.length < 700; i++) {
    const ang = (Math.PI * 2 * i) / n + Math.random() * 0.2, vel = 2 + Math.random() * 3.2;
    particulas.push({ x: c.x, y: c.y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, vida: 1,
                      color: Math.random() < 0.7 ? c.color : "#ffffff", r: 1.6 + Math.random() * 1.4 });
  }
}

function dibujar(t) {
  const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  if (capa.width !== Math.round(W * dpr)) { capa.width = Math.round(W * dpr); capa.height = Math.round(H * dpr); }
  const g = capa.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  for (const c of cohetes) {
    c.x += c.vx; c.y += c.vy; c.vy += 0.05;
    g.fillStyle = c.color; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(c.x, c.y, 2.2, 0, Math.PI * 2); g.fill();
    if (c.y <= c.objetivo || c.vy >= 0) { c.listo = true; explotar(c); }
  }
  cohetes = cohetes.filter((c) => !c.listo);
  for (const p of particulas) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.vx *= 0.985; p.vy *= 0.985; p.vida -= 0.012;
    g.globalAlpha = Math.max(0, p.vida);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
  }
  particulas = particulas.filter((p) => p.vida > 0);
  g.globalCompositeOperation = "source-over";
  if (cartel) dibujarCartel(g, W, H, t);
  if (cohetes.length || particulas.length || (cartel && t - cartel.desde < cartel.dura) || t < finFestejo) {
    requestAnimationFrame(dibujar);
  } else {
    g.clearRect(0, 0, W, H);
    animando = false; cartel = null;
  }
}

function dibujarCartel(g, W, H, t) {
  const pasado = t - cartel.desde;
  if (pasado > cartel.dura) return;
  const entrada = Math.min(1, pasado / 220), salida = Math.min(1, (cartel.dura - pasado) / 300);
  const alfa = Math.min(entrada, salida);
  const tam = cartel.grande ? Math.min(150, W / 6) : Math.min(46, W / 18);
  g.save();
  g.globalAlpha = alfa;
  g.translate(W / 2, H * (cartel.grande ? 0.32 : 0.2));
  g.font = `900 ${tam}px Impact, "Arial Black", sans-serif`;
  const ancho = g.measureText(cartel.texto).width;
  // la banda roja de la camiseta, cruzando por atrás del texto
  g.save();
  g.transform(1, 0, -0.55, 1, 0, 0);
  g.fillStyle = "#e30613";
  const desliza = (1 - entrada) * -60;
  g.fillRect(-ancho / 2 - tam * 0.5 + desliza, -tam * 0.78, ancho + tam, tam * 1.15);
  g.restore();
  g.fillStyle = "#ffffff";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 10;
  g.fillText(cartel.texto, 0, -tam * 0.2);
  // quién la metió y quién asistió (si la sala lo anunció en el chat hace poco)
  const sub = cartel.gol ? textoDelGol(cartel.inicio) : "";
  if (sub) {
    g.font = `800 ${Math.round(tam * 0.3)}px "Segoe UI", Arial, sans-serif`;
    g.fillText(sub, 0, tam * 0.58);
  }
  g.restore();
}


// ---------- el chat: atajos y silenciar ----------
// Los atajos sólo cambian el texto antes de mandarlo (como escribirlo entero vos). No tocan el juego.
const ENTRADA_CHAT = '[data-hook="input"]';
const LINEAS_CHAT = '[data-hook="log-contents"] > p, [class*="chatbox"] [class*="log-contents"] > p';

function expandirAtajo(texto) {
  for (const { atajo, texto: largo } of ajustes.atajosChat || []) {
    if (!atajo || !largo) continue;
    if (texto === atajo || texto.startsWith(atajo + " ")) return (largo + texto.slice(atajo.length)).slice(0, 140);
  }
  return texto;
}

function notaEnElChat(texto) {
  const log = document.querySelector('[data-hook="log-contents"]') || document.querySelector('[class*="log-contents"]');
  if (!log) return;
  const p = document.createElement("p");
  p.className = "river-nota";
  p.textContent = texto;
  log.appendChild(p);
  p.scrollIntoView({ block: "end" });
}

window.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  const campo = e.target;
  if (!(campo instanceof HTMLInputElement) || !campo.matches(ENTRADA_CHAT)) return;
  const t = campo.value.trim();
  const orden = t.match(/^\/(silenciar|desilenciar)(?:\s+(.+))?$/i);
  if (orden) {  // no se manda a la sala: es sólo para vos
    e.preventDefault();
    e.stopImmediatePropagation();
    campo.value = "";
    const nick = (orden[2] || "").trim(), quitar = orden[1].toLowerCase() === "desilenciar";
    if (!nick) return notaEnElChat("Escribí /silenciar y el nick. Ej.: /silenciar Pepe");
    avisar({ tipo: "silenciar", nick, quitar });
    notaEnElChat(quitar ? `Volviste a ver los mensajes de ${nick}.`
      : `Silenciaste a ${nick} (sólo vos dejás de verlo). Para volver a verlo: /desilenciar ${nick}`);
    return;
  }
  const largo = expandirAtajo(campo.value);
  if (largo !== campo.value) campo.value = largo;
}, true);

function quienDijo(p) {  // las líneas de los jugadores son «Nick: mensaje»
  if (p.classList.contains("river-nota")) return null;
  const t = p.textContent || "";
  const i = t.indexOf(": ");
  return i > 0 ? t.slice(0, i) : null;
}
function esconderSilenciados() {
  const lista = ajustes.silenciados || [];
  if (!lista.length) return;
  for (const p of document.querySelectorAll(LINEAS_CHAT)) {
    if (p.dataset.riverVisto) continue;
    p.dataset.riverVisto = "1";
    if (lista.includes(quienDijo(p))) p.classList.add("river-silenciado");
  }
}
function mostrarSilenciados() {  // al cambiar la lista se revisa todo de nuevo
  const lista = ajustes.silenciados || [];
  for (const p of document.querySelectorAll(LINEAS_CHAT)) {
    delete p.dataset.riverVisto;
    p.classList.toggle("river-silenciado", lista.includes(quienDijo(p)));
  }
}

// ---------- tu ping al chat: doble clic en el gráfico de ping (abajo, al lado del chat) ----------
// Sirve para reclamar en un ofi: manda ping, ping máximo, FPS y los paquetes perdidos (las barritas rojas del gráfico).
function paquetesPerdidos(vista) {
  const lienzo = vista.querySelector("canvas");
  if (!lienzo || !lienzo.width) return null;
  try {
    const g = lienzo.getContext("2d"), alto = lienzo.height;
    const fila = g.getImageData(0, alto - 1, lienzo.width, 1).data;  // la base de cada barra
    let rojas = 0, antes = false;
    for (let x = 0; x < lienzo.width; x++) {
      const [r, v, a] = [fila[x * 4], fila[x * 4 + 1], fila[x * 4 + 2]];
      const roja = r > 150 && v < 90 && a < 90;
      if (roja && !antes) rojas++;  // cuenta barras, no píxeles
      antes = roja;
    }
    return rojas;
  } catch { return null; }
}
document.addEventListener("dblclick", (e) => {
  const vista = e.target.closest?.(".stats-view");
  if (!vista) return;
  const dato = (hook) => vista.querySelector(`[data-hook="${hook}"]`)?.textContent.trim();
  const ping = dato("ping"), max = dato("max-ping"), fps = dato("fps"), perdidos = paquetesPerdidos(vista);
  const partes = ping ? [`Ping ${ping}`, max && `máx ${max}`, fps && `FPS ${fps}`] : [vista.innerText.replace(/\s+/g, " ").trim()];
  if (perdidos !== null) partes.push(`paquetes perdidos ${perdidos}`);
  const texto = partes.filter(Boolean).join(" · ").slice(0, 140);
  const campo = document.querySelector(ENTRADA_CHAT);
  if (!campo || !texto) return;
  campo.value = texto;
  const mandar = document.querySelector('[data-hook="send"]');
  if (mandar) mandar.click();
  else campo.focus();  // si Haxball no tiene el botón, queda escrito y lo mandás con Enter
}, true);


// ---------- quién hizo el gol: lo que anuncia la sala en el chat ----------
// La sala de River Camp anuncia «⚽ GOL de X · asistencia de Y · 51 km/h»; muchas salas de ligas anuncian algo parecido.
// Sólo se leen los anuncios de la sala, no lo que escriben los jugadores.
let ultimoGol = null;
const GOL_DE = /\b(?:gol(?:azo)?|goal)\b\s*(?:de|del|by|:)\s*/i;
const ASIST_DE = /\b(?:asistencia|asist\.?|assist(?:ed)?(?:\s+by)?)\s*(?:de|:)?\s*/i;
// corta el nombre en el primer separador con espacios (« · », « | », « (», « - », «, »); si no hay, en «! »
function hastaSeparador(t) {
  const fuertes = [" · ", " | ", " (", " - ", ", ", " ⚽", " 🅰"].map((x) => t.indexOf(x)).filter((x) => x > 0);
  let fin = fuertes.length ? Math.min(...fuertes) : -1;
  if (fin < 0) { const m = t.match(/!\s/); fin = m ? m.index : t.length; }
  return t.slice(0, fin).replace(/[(:]\s*$/, "").trim().slice(0, 40);
}
function leerGol(texto) {
  const m = texto.match(GOL_DE);
  if (!m) return null;
  const resto = texto.slice(m.index + m[0].length);
  const autor = hastaSeparador(resto.split(ASIST_DE)[0]);
  const a = resto.match(ASIST_DE);
  const asist = a ? hastaSeparador(resto.slice(a.index + a[0].length)).replace(/\)$/, "") : "";
  return autor ? { autor, asist } : null;
}
const limpiarNombre = (t) => String(t || "").replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim();
function revisarAnuncioDeGol(p) {
  const texto = (p.textContent || "").trim();
  if (!texto || p.classList.contains("river-nota")) return;
  const deJugador = /^[^:]{1,30}: /.test(texto) && !p.style.color;  // «Nick: mensaje» = lo escribió alguien
  if (deJugador || /\ben contra\b|own goal/i.test(texto)) return;
  const g = leerGol(texto);
  if (!g) return;
  const autor = limpiarNombre(g.autor), asist = limpiarNombre(g.asist);
  if (autor) ultimoGol = { autor, asist, t: Date.now() };
}
function textoDelGol(inicio) {
  if (!ultimoGol || Math.abs(ultimoGol.t - inicio) > 3000) return "";
  return ultimoGol.asist ? `${ultimoGol.autor}  ·  asist. ${ultimoGol.asist}` : ultimoGol.autor;
}
function vigilarChat() {
  const log = document.querySelector('[data-hook="log-contents"]');
  if (!log || log.dataset.riverGoles) return;
  log.dataset.riverGoles = "1";
  new MutationObserver((cambios) => {
    for (const c of cambios) for (const n of c.addedNodes) if (n.nodeType === 1 && n.tagName === "P") revisarAnuncioDeGol(n);
  }).observe(log, { childList: true });
}
setInterval(vigilarChat, 1500);


// ---------- clips: los últimos 30 segundos de la cancha, con F9 ----------
// Mientras estás en una sala se graba la cancha a 30 cuadros por segundo y se comprime en H.264 (hasta 1280x720).
// Se guardan sólo los últimos ~32 segundos ya comprimidos (poca memoria). Con F9 la app arma el MP4.
// Los cuadros los saca Chromium directo de la cancha (captureStream) y se comprimen aparte: el hilo del juego no
// copia ni dibuja nada, así no le saca tiempo al juego ni a las teclas. Sólo se lee lo que ya se ve: no toca el juego.
const CLIP_SEG = 30, CLIP_FPS = 30, CLIP_MAX_W = 1280, CLIP_MAX_H = 720;
let codificador = null, lector = null, pista = null, pedazos = [], descripcion = null, cuadroClip = 0, origenClip = 0;
let clipActivo = false, clipW = 0, clipH = 0, canchaClip = null;

let canchaGuardada = null, canchaRevisada = 0;
function canchaDelJuego() {
  // se busca una vez por segundo (no en cada cuadro): Haxball casi nunca cambia el canvas de la cancha
  const ahora = performance.now();
  if (canchaGuardada && canchaGuardada.isConnected && ahora - canchaRevisada < 1000) return canchaGuardada;
  canchaRevisada = ahora;
  canchaGuardada = buscarCancha();
  return canchaGuardada;
}
function buscarCancha() {
  let mejor = null;
  for (const c of document.querySelectorAll("canvas")) {
    if (c === capa || !c.width || !c.height || !c.getClientRects().length) continue;
    if (!mejor || c.width * c.height > mejor.width * mejor.height) mejor = c;
  }
  return mejor && mejor.width >= 400 ? mejor : null;
}

function prenderClips(cancha) {
  if (clipActivo || typeof VideoEncoder === "undefined" || typeof MediaStreamTrackProcessor === "undefined") return;
  try {
    pista = cancha.captureStream(CLIP_FPS).getVideoTracks()[0];
    const l = lector = new MediaStreamTrackProcessor({ track: pista }).readable.getReader();
    canchaClip = cancha; clipActivo = true; origenClip = performance.now();
    leerCuadros(l);
  } catch (e) { apagarClips(); }
}
async function leerCuadros(l) {
  while (clipActivo && lector === l) {
    let r;
    try { r = await l.read(); } catch (e) { break; }
    if (r.done) break;
    try { comprimir(r.value); } catch (e) { /* un cuadro que no se pudo: se sigue */ } finally { r.value.close(); }
  }
  if (lector === l) apagarClips();
}
function configurar(w, h) {
  // el tamaño del clip: el de la cancha, achicado hasta 1280x720 si hace falta (y par, como pide H.264)
  const escala = Math.min(1, CLIP_MAX_W / w, CLIP_MAX_H / h);
  clipW = Math.max(2, Math.round(w * escala) & ~1); clipH = Math.max(2, Math.round(h * escala) & ~1);
  try { if (codificador && codificador.state !== "closed") codificador.close(); } catch (e) { /* ya estaba */ }
  pedazos = []; descripcion = null; cuadroClip = 0;
  codificador = new VideoEncoder({
    output: (pedazo, meta) => {
      if (meta && meta.decoderConfig && meta.decoderConfig.description) descripcion = new Uint8Array(meta.decoderConfig.description);
      const datos = new Uint8Array(pedazo.byteLength);
      pedazo.copyTo(datos);
      pedazos.push({ datos, tipo: pedazo.type, ts: pedazo.timestamp, dur: pedazo.duration || Math.round(1e6 / CLIP_FPS) });
      // se tiran los viejos, pero siempre arrancando de un cuadro clave (si no, el video no se puede ver)
      const limite = pedazo.timestamp - (CLIP_SEG + 2) * 1e6;
      let corte = 0;
      for (let i = 0; i < pedazos.length && pedazos[i].ts < limite; i++) if (pedazos[i].tipo === "key") corte = i;
      if (corte > 0) pedazos.splice(0, corte);
    },
    error: () => apagarClips(),
  });
  codificador.configure({ codec: "avc1.4d0028", width: clipW, height: clipH, bitrate: 4e6, framerate: CLIP_FPS,
                          avc: { format: "avc" }, latencyMode: "realtime" });
}
let tamCancha = "";
function comprimir(cuadro) {
  const tam = cuadro.displayWidth + "x" + cuadro.displayHeight;
  if (!codificador || tam !== tamCancha) { tamCancha = tam; configurar(cuadro.displayWidth, cuadro.displayHeight); }  // cambió la ventana
  if (codificador.state !== "configured" || codificador.encodeQueueSize > 3) return;  // si la PC no da abasto, se saltea un cuadro
  const conTiempo = new VideoFrame(cuadro, { timestamp: Math.round((performance.now() - origenClip) * 1000) });
  codificador.encode(conTiempo, { keyFrame: cuadroClip % CLIP_FPS === 0 });  // un cuadro clave por segundo
  conTiempo.close();
  cuadroClip++;
}
function apagarClips() {
  clipActivo = false;
  const l = lector; lector = null;
  try { if (l) l.cancel(); } catch (e) { /* ya estaba */ }
  try { if (pista) pista.stop(); } catch (e) { /* ya estaba */ }
  try { if (codificador && codificador.state !== "closed") codificador.close(); } catch (e) { /* ya estaba */ }
  codificador = null; pista = null; canchaClip = null; pedazos = []; descripcion = null; tamCancha = "";
}
function revisarClips() {
  const cancha = ajustes.clips !== false && enSala ? canchaDelJuego() : null;
  if (cancha && clipActivo && cancha !== canchaClip) apagarClips();  // Haxball cambió la cancha: se graba la nueva
  if (cancha && !clipActivo) prenderClips(cancha);
  else if (!cancha && clipActivo && (!enSala || ajustes.clips === false)) apagarClips();  // también si lo apagan en Ajustes
}
setInterval(revisarClips, 2000);

// F9 (clip) y F11 (pantalla completa) se atienden acá, en el marco del juego: así las teclas del juego no tienen que
// pasar por el proceso principal de la app antes de llegar (eso metía delay en cada tecla).
window.addEventListener("keydown", (e) => {
  if (e.key !== "F9" && e.key !== "F11") return;
  e.preventDefault();
  if (!e.repeat) ipcRenderer.send("atajo", e.key);
}, true);

function cartelito(texto) {
  if (!document.body) return;
  const d = document.createElement("div");
  d.textContent = texto;
  d.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483001;pointer-events:none;" +
    "background:rgba(11,11,11,.88);color:#fff;font:600 15px 'Segoe UI',Arial,sans-serif;padding:9px 16px;border-radius:10px;" +
    "border-left:4px solid #e30613;box-shadow:0 8px 24px rgba(0,0,0,.4);transition:opacity .3s";
  document.body.appendChild(d);
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, 2600);
}

ipcRenderer.on("clip", async () => {
  if (!codificador) return;  // este marco no está grabando (la app se lo pide a todos)
  try { await codificador.flush(); } catch (e) { return; }
  if (!pedazos.length || !descripcion) return cartelito("Todavía no hay nada para el clip");
  const fin = pedazos[pedazos.length - 1].ts;
  let desde = 0;
  for (let i = 0; i < pedazos.length; i++) if (pedazos[i].tipo === "key" && pedazos[i].ts <= fin - CLIP_SEG * 1e6) desde = i;
  const elegidos = pedazos.slice(desde);
  const base = elegidos[0].ts;
  ipcRenderer.send("clip-datos", { ancho: clipW, alto: clipH, descripcion,
    pedazos: elegidos.map((p) => ({ datos: p.datos, tipo: p.tipo, ts: p.ts - base, dur: p.dur })) });
  cartelito("🎬 Guardando el clip…");
});
ipcRenderer.on("clip-listo", (e, { ok, segundos }) => cartelito(ok ? `🎬 Clip guardado (${segundos} s) en Documentos\\River Haxball\\Clips` : "No pude guardar el clip"));
