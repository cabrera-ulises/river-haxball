// Corre adentro de Haxball (también en su iframe). No cambia cómo se juega ni cómo se ve la sala:
// solo suma el "VOS" al lado de tu nick (sin tapar el clic de la SS), avisa cuando hay gol,
// agranda tus atajos del chat y esconde los mensajes de quien silenciaste (sólo para vos).
const { ipcRenderer, webFrame } = require("electron");

let ajustes = { marcarVos: true, nickManual: "", festejoGol: true, fuegosBienvenida: true, pirotecnia: true, sinAnuncios: true,
                silenciados: [], atajosChat: [], clips: true, recSola: true, escala: 1 };
try { ajustes = ipcRenderer.sendSync("ajustes-ya") || ajustes; } catch { /* se piden de nuevo abajo */ }
ipcRenderer.invoke("ajustes").then((a) => { ajustes = a; revisar(); }).catch(() => {});
ipcRenderer.on("ajustes", (e, a) => { ajustes = a; ponerCapa(); ponerEscala(); ponerTema(); ponerMarcador(); ponerChat(); setTimeout(() => pedirFotos(true), 300); limpiarVos(); mostrarSilenciados(); revisar(); });

const clipSeg = () => ([15, 30, 45, 60].includes(ajustes.clipSeg) ? ajustes.clipSeg : 30);
// ---------- la capa de River en la cancha (capa_sala.js): sus ajustes ----------
// Se dejan antes de que Haxball cargue; si ya está jugando, los toma en el momento.
function ponerCapa() {
  try {
    const capa = { ...(ajustes.capa || {}), fps: Number(ajustes.fps) || 0, conexion: ajustes.conexion || "auto", camisetas: ajustes.kits || null, clipSeg: clipSeg(), graba: ajustes.clips !== false || ajustes.repeticionGol !== false };
    webFrame.executeJavaScript(`window.__riverCapa=${JSON.stringify(capa)};window.__RC&&window.__RC.ajustar(window.__riverCapa);0`).catch(() => {});
  } catch { /* el marco se está cerrando */ }
}
ponerCapa();
// ---------- las recs que se guardan solas (recs_solas.js): cada 2 segundos la app se lleva lo nuevo ----------
let llevandoRecs = false;
async function llevarRecs() {
  if (llevandoRecs) return; llevandoRecs = true;
  try { for (const parte of (await webFrame.executeJavaScript(`window.__rvRecsNo=${ajustes.recSola === false};window.__rvRecs?window.__rvRecs.sacar():null`)) || []) ipcRenderer.send("rec-sola", parte); } catch { /* el marco se está yendo */ }
  llevandoRecs = false;
}
setInterval(llevarRecs, 2000);
// si la capa guarda los últimos segundos (posiciones, no video), los clips y la repetición salen de ahí: no pesan mientras jugás
let capaGraba = false;
const pedirCapa = (codigo) => webFrame.executeJavaScript(codigo);
function mirarCapa() { pedirCapa("!!(window.__RC&&window.__RC.graba())").then((si) => { capaGraba = si === true; }).catch(() => {}); }
window.addEventListener("river-fps-frenado", () => cartelito("Con tantos FPS andaba peor en esta PC: volví al ritmo del monitor"));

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

// ---------- lo que la lista de salas y la sala le piden a la app ----------
const guardarAjuste = (cambios) => ipcRenderer.invoke("guardar-ajustes", cambios).catch(() => {});
const abrirSalaRiver = (texto) => ipcRenderer.invoke("sala", texto).catch(() => {});
const pedirClub = () => ipcRenderer.invoke("club-resumen");
const abrirDiscord = () => ipcRenderer.invoke("abrir-discord").catch(() => {});
const abrirPagina = () => ipcRenderer.invoke("pagina-club").catch(() => {});

// ---------- lista de salas: buscador, pestañas, favoritas, filtros rápidos, ocupación y «pegar link» ----------
// Sólo se agregan cosas alrededor de la lista de Haxball y se esconden filas: la lista, la selección, el doble clic
// para entrar y los botones de Haxball siguen siendo los de Haxball.
const SALAS_CSS = `
/* lo nuestro que está escondido se esconde de verdad (si no, un display:flex le gana al hidden) */
[class^="rv-"][hidden],[class*=" rv-"][hidden],.rv-costado [hidden]{display:none!important}
.roomlist-view{flex-direction:row!important;gap:18px}
.roomlist-view>.dialog{position:relative!important;width:min(900px,calc(100vw - var(--rv-riel) - 400px))!important;max-width:none!important;min-width:560px;
  height:min(800px,calc(100vh - 36px))!important;max-height:none!important;padding:18px 20px 16px!important;box-sizing:border-box}
@media (min-width:1480px){.roomlist-view>.dialog{width:min(900px,calc(100vw - var(--rv-riel) - 720px))!important}}
@media (max-width:1479px){.rv-noticias{display:none!important}}
@media (max-width:1060px){.roomlist-view>.dialog{width:min(900px,calc(100vw - var(--rv-riel) - 30px))!important}.rv-costado{display:none!important}}
.rv-noticias{width:300px;flex:none;align-self:center;height:min(800px,calc(100vh - 36px));box-sizing:border-box;display:flex;flex-direction:column;
  padding:16px 0 0!important;font-family:var(--rv-letra);color:var(--rv-blanco)}
.rv-noticias h2{padding:0 16px}
.rv-noticias .rv-pest{display:flex;gap:2px;margin:0 16px;border-bottom:1px solid var(--rv-linea)}
.rv-noticias .rv-pest button{all:unset;cursor:pointer;padding:6px 10px 8px;font:700 15px/1 var(--rv-titulo);letter-spacing:.3px;color:var(--rv-gris);
  border-bottom:2px solid transparent;margin-bottom:-1px;background:none!important}
.rv-noticias .rv-pest button:hover{color:var(--rv-blanco)}
.rv-noticias .rv-pest button[aria-selected=true]{color:var(--rv-blanco);border-bottom-color:var(--rv-rojo)}
.rv-noticias .rv-lista{flex:1;overflow-y:auto;padding:8px 8px 12px;scrollbar-width:thin;scrollbar-color:var(--rv-hover) transparent}
.rv-nota{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;padding:10px;border-radius:10px;background:none!important}
.rv-nota:hover{background:var(--rv-tarjeta2)!important}
.rv-nota b{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font:600 13.5px/1.35 var(--rv-letra);color:var(--rv-blanco)}
.rv-nota p{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;margin:4px 0 0;font:13px/1.4 var(--rv-letra);
  color:var(--rv-blanco);white-space:pre-line}
.rv-nota small{display:flex;gap:6px;align-items:center;margin-top:5px;font-size:11.5px;color:var(--rv-gris2)}
.rv-nota small span:first-child{color:var(--rv-gris)}
.rv-nota .rv-foto{padding:0 6px;border-radius:5px;background:var(--rv-tarjeta2);color:var(--rv-gris)}
.rv-noticias .rv-nada{padding:14px 10px;color:var(--rv-gris);font-size:13px;line-height:1.45}
.roomlist-view>.dialog>p:not([data-hook]){display:none!important}
.roomlist-view>.dialog>p[data-hook=count]{display:none!important}
.roomlist-view>.dialog>h1::before{margin-right:0!important}
.roomlist-view>.dialog>h1{display:flex;align-items:center;gap:14px;font-size:34px!important;padding-bottom:10px!important;margin-bottom:12px!important}
.rv-total{margin-left:auto;font:400 13px var(--rv-letra);color:var(--rv-gris)}
.rv-total b{color:var(--rv-blanco);font-weight:600}
.roomlist-view .splitter{flex-direction:column!important;flex:1;min-height:0;width:auto!important;height:auto!important}
.roomlist-view .splitter>.list{flex:1;min-height:0;width:auto!important;height:auto!important}
.roomlist-view .splitter>.list>.content{flex:1;min-height:0;height:auto!important}
.roomlist-view .splitter>.buttons{flex-direction:row!important;flex-wrap:wrap;align-items:center;gap:8px;width:auto!important;
  margin:12px 0 0!important;padding:12px 0 0!important;border-top:1px solid var(--rv-linea)}
.roomlist-view .splitter>.buttons>button,.roomlist-view .splitter>.buttons>.file-btn label{display:flex!important;align-items:center;
  gap:7px;height:38px;padding:0 13px!important;margin:0!important;width:auto!important;font-size:13px;white-space:nowrap}
.roomlist-view .splitter>.buttons>.file-btn{margin:0!important}
.roomlist-view .splitter>.buttons>.spacer{display:none!important}
.roomlist-view .splitter>.buttons i{margin:0!important}
.roomlist-view .splitter>.buttons .rv-solo-icono>div{display:none!important}
.roomlist-view .splitter>.buttons .rv-solo-icono{padding:0 12px!important}
.rv-pegar{display:flex;gap:6px;margin-left:auto;flex:1;justify-content:flex-end;min-width:220px}
.rv-pegar input{flex:1;max-width:200px}
.rv-pegar input{width:170px;height:38px;padding:0 12px;box-sizing:border-box;background:var(--rv-negro)!important;
  border:1px solid var(--rv-linea)!important;border-radius:9px;color:var(--rv-blanco);font:13px var(--rv-letra);outline:none}
.rv-pegar input:focus{border-color:var(--rv-rojo)!important}
.rv-pegar input::placeholder{color:var(--rv-gris2)}
.rv-pegar button{height:38px;padding:0 14px;border:0;border-radius:9px;background:var(--rv-rojo)!important;color:var(--rv-sobre);font:600 13px var(--rv-letra);cursor:pointer}
.rv-pegar button:hover{background:var(--rv-rojo2)!important}

.rv-barra{display:flex;flex-direction:column;gap:10px;margin-bottom:10px}
.rv-pestanas{display:flex;gap:4px;border-bottom:1px solid var(--rv-linea)}
.rv-pestanas button{all:unset;background:none!important;border-radius:0!important;cursor:pointer;padding:8px 12px 9px;font:700 17px/1 var(--rv-titulo);letter-spacing:.3px;color:var(--rv-gris);
  border-bottom:2px solid transparent;margin-bottom:-1px}
.rv-pestanas button:hover{color:var(--rv-blanco)}
.rv-pestanas button[aria-selected=true]{color:var(--rv-blanco);border-bottom-color:var(--rv-rojo)}
.rv-pestanas b{font:600 12px var(--rv-letra);color:var(--rv-rojo);margin-left:5px;vertical-align:1px}
.rv-fila{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.rv-fila2{display:flex;gap:10px;align-items:center;justify-content:space-between}
.rv-filtros{display:flex;flex-wrap:wrap;gap:6px;flex:1;align-items:center}
.rv-filtros>button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:9px!important;
  background:var(--rv-tarjeta2)!important;color:var(--rv-gris);font:600 12.5px var(--rv-letra);border:1px solid transparent;white-space:nowrap}
.rv-filtros>button:hover{background:var(--rv-hover)!important;color:var(--rv-blanco)}
.rv-filtros>button::after{content:"";width:7px;height:7px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:translateY(-2px) rotate(45deg);opacity:.7}
.rv-filtros>button.activo{background:rgba(var(--rv-rojo-rgb),.16)!important;border-color:var(--rv-rojo);color:var(--rv-blanco)}
.rv-filtros>button.activo b{color:#ff6b73;font-weight:700}
.rv-filtros>button.rv-limpiar{background:none!important;color:var(--rv-gris2);padding:0 6px}
.rv-raya{width:1px;height:22px;background:var(--rv-linea);margin:0 4px}
.rv-filtros>button.rv-limpiar::after{display:none}
.rv-filtros>button.rv-limpiar:hover{color:var(--rv-blanco)}
.rv-menu{position:absolute;z-index:50;min-width:200px;max-height:320px;overflow-y:auto;padding:6px;border-radius:12px;background:var(--rv-tarjeta);
  border:1px solid var(--rv-linea);box-shadow:0 16px 40px rgba(0,0,0,.6);font-family:var(--rv-letra);scrollbar-width:thin}
.rv-menu p{margin:4px 8px 6px;font:700 10.5px var(--rv-letra);letter-spacing:1.3px;text-transform:uppercase;color:var(--rv-gris2)}
.rv-menu button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:10px;width:100%;height:34px;padding:0 10px;
  border-radius:8px!important;color:var(--rv-blanco);font:500 13px var(--rv-letra);background:none!important}
.rv-menu button:hover{background:var(--rv-tarjeta2)!important}
.rv-menu button[aria-pressed=true]{background:rgba(var(--rv-rojo-rgb),.18)!important}
.rv-menu button span{flex:1}
.rv-menu button small{color:var(--rv-gris2);font-size:12px;font-variant-numeric:tabular-nums}
.rv-menu button[aria-pressed=true] small{color:#ff6b73}
.rv-menu button:disabled{opacity:.4;cursor:default}
.rv-buscar{position:relative;width:230px;flex:none}
.rv-buscar input{width:100%;height:34px;box-sizing:border-box;padding:0 34px 0 12px;background:var(--rv-negro)!important;
  border:1px solid var(--rv-linea)!important;border-radius:9px;color:var(--rv-blanco);font:13px var(--rv-letra);outline:none}
.rv-buscar input:focus{border-color:var(--rv-rojo)!important}
.rv-buscar input::placeholder{color:var(--rv-gris2)}
.rv-buscar kbd{position:absolute;right:8px;top:7px;min-width:18px;height:20px;border-radius:5px;border:1px solid var(--rv-linea);
  color:var(--rv-gris);font:12px/20px var(--rv-letra);text-align:center;pointer-events:none}

.roomlist-view .list table.header td{font:600 11px var(--rv-letra)!important;letter-spacing:.8px;text-transform:uppercase;color:var(--rv-gris2)!important}
.roomlist-view .list tbody tr{height:34px}
.roomlist-view>.dialog>.splitter>.list col:nth-child(2){width:96px!important}
.roomlist-view>.dialog>.splitter>.list col:nth-child(3){width:34px!important}
.roomlist-view>.dialog>.splitter>.list col:nth-child(4){width:100px!important}
.roomlist-view .list tbody td{border-bottom:1px solid #18181b;vertical-align:middle}
.roomlist-view .list tbody tr.rv-oculta{display:none!important}
.roomlist-view .list tbody tr.rv-clave td:first-child{box-shadow:inset 3px 0 0 var(--rv-ambar)}
.roomlist-view .list tbody tr.selected td:first-child{box-shadow:inset 3px 0 0 var(--rv-rojo)!important}
.rv-estrella{display:inline-block;width:22px;margin-left:4px;text-align:center;color:#3a3a40;cursor:pointer;font-size:13px}
.rv-estrella:hover{color:var(--rv-gris)}
.rv-fav .rv-estrella{color:var(--rv-rojo)}
.roomlist-view .list tbody td[data-hook=players]{font-weight:700;white-space:nowrap}
.rv-ocupa{display:inline-block;width:36px;height:4px;margin-right:10px;border-radius:2px;background:var(--rv-tarjeta2);vertical-align:middle;overflow:hidden}
.rv-ocupa i{display:block;height:100%;background:var(--rv-verde);border-radius:2px}
tr.rv-llena .rv-ocupa i{background:var(--rv-ambar)}
tr.rv-llena td[data-hook=players]{color:var(--rv-ambar)}
tr.rv-vacia td[data-hook=players]{color:var(--rv-gris2);font-weight:400}
.roomlist-view .list td[data-hook=pass]{font-size:0!important;text-align:center}
tr.rv-clave td[data-hook=pass]::before{content:"";display:inline-block;width:12px;height:12px;background:var(--rv-ambar);
  -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z'/%3E%3C/svg%3E") center/contain no-repeat}
tr:not(.rv-clave) td[data-hook=pass]::before{content:"·";font-size:16px;color:var(--rv-gris2)}
.rv-sin-salas{padding:40px 10px;text-align:center;color:var(--rv-gris)}
.rv-costado{width:300px;flex:none;align-self:center;height:min(800px,calc(100vh - 36px));box-sizing:border-box;display:flex;flex-direction:column;gap:12px;
  overflow-y:auto;scrollbar-width:none;font-family:var(--rv-letra);color:var(--rv-blanco)}
.rv-costado::-webkit-scrollbar{display:none}
.rv-tarjeta{background:var(--rv-fondo);border:1px solid #000;border-radius:14px;padding:16px;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.rv-tarjeta h2{margin:0 0 10px;font:800 13px var(--rv-letra);letter-spacing:1.4px;text-transform:uppercase;color:var(--rv-rojo)}
.rv-tarjeta .rv-nada{color:var(--rv-gris);font-size:13px}
.rv-elegida b{display:block;font:700 17px/1.25 var(--rv-letra);word-break:break-word}
.rv-datos{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:12px 0 14px;font-size:13px}
.rv-datos dt{color:var(--rv-gris2)}.rv-datos dd{margin:0;display:flex;align-items:center;gap:8px}
.rv-datos .flagico{display:inline-block;flex:none}
.rv-acciones{display:flex;gap:8px}
.rv-acciones button,.rv-boton{all:unset;box-sizing:border-box;cursor:pointer;height:36px;padding:0 14px;border-radius:9px!important;display:inline-flex;
  align-items:center;justify-content:center;gap:7px;background:var(--rv-tarjeta2)!important;color:var(--rv-blanco);font:600 13px var(--rv-letra)}
.rv-acciones button:hover,.rv-boton:hover{background:var(--rv-hover)!important}
.rv-acciones .rv-rojo,.rv-boton.rv-rojo{background:var(--rv-rojo)!important;color:var(--rv-sobre);flex:1}
.rv-acciones .rv-rojo:hover,.rv-boton.rv-rojo:hover{background:var(--rv-rojo2)!important}
.rv-acciones .rv-fav-btn.activo{color:var(--rv-rojo)}
.rv-proximo{display:flex;flex-direction:column;gap:3px;padding:12px;border-radius:10px;background:var(--rv-tarjeta);margin-bottom:12px}
.rv-proximo .rv-vs{font:800 22px/1.1 var(--rv-titulo);letter-spacing:.3px}
.rv-proximo .rv-cuando{font-size:13px;color:var(--rv-blanco)}
.rv-proximo .rv-que{font-size:12px;color:var(--rv-gris)}
.rv-proximo .rv-falta{align-self:flex-start;margin-top:4px;padding:2px 8px;border-radius:10px;background:rgba(var(--rv-rojo-rgb),.18);color:#ff6b73;font-size:11.5px;font-weight:600}
.rv-subtitulo{margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--rv-gris2)}
.rv-resultados{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.rv-resultados li{display:flex;align-items:center;gap:10px;font-size:13px;padding:5px 0;border-bottom:1px solid var(--rv-tarjeta2)}
.rv-resultados li:last-child{border-bottom:0}
.rv-letra{width:20px;height:20px;border-radius:5px;display:grid;place-items:center;font:800 11px var(--rv-letra);color:#fff;flex:none}
.rv-letra.G{background:var(--rv-verde)}.rv-letra.E{background:#5b5d66}.rv-letra.P{background:var(--rv-rojo);color:var(--rv-sobre)}
.rv-resultados .rv-score{font-weight:700;font-variant-numeric:tabular-nums}
.rv-resultados .rv-rival{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--rv-gris)}
.rv-record{margin-top:10px;font-size:12px;color:var(--rv-gris)}
.rv-record b{color:var(--rv-blanco)}
.rv-club{display:flex;flex-direction:column;gap:12px;padding:0!important;overflow:hidden}
.rv-cartel{height:58px;background:linear-gradient(180deg,#e31b23 0%,#f0503c 70%,#f7785a 100%)}
.rv-servidor{position:relative;padding:0 16px;margin-top:-30px}
.rv-icono{display:block;width:60px;height:60px;border-radius:16px;background:var(--rv-tarjeta2);border:4px solid var(--rv-fondo);overflow:hidden}
.rv-icono img{width:100%;height:100%;object-fit:cover;display:block}
.rv-club .rv-nombre{margin-top:8px;font:800 20px/1.1 var(--rv-titulo)}
.rv-club .rv-miembros{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px;font-size:12.5px;color:var(--rv-gris)}
.rv-club .rv-miembros span{display:inline-flex;align-items:center;gap:5px}
.rv-club .rv-miembros span::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--rv-gris2)}
.rv-club .rv-miembros .rv-en-linea::before{background:var(--rv-verde)}
.rv-descripcion{margin:8px 0 0;font-size:12.5px;line-height:1.45;color:var(--rv-gris)}
.rv-club .rv-botones{display:flex;flex-direction:column;gap:8px;padding:0 16px 16px}
.rv-club .rv-botones .rv-boton{white-space:nowrap}
.rv-club .rv-botones .rv-boton{flex:none}

.roomlist-view .filters{display:flex!important;gap:16px;margin:0!important;padding:0!important}
.roomlist-view .filters .bool{font-size:0!important;display:inline-flex!important;align-items:center;gap:8px;height:28px;padding:0!important;
  background:none!important;cursor:pointer;user-select:none}
.roomlist-view .filters .bool:hover{background:none!important}
.roomlist-view .filters .bool::before{order:2;font:13px var(--rv-letra);color:var(--rv-blanco)}
.roomlist-view .filters .bool i{order:1;width:15px;height:15px;box-sizing:border-box;border-radius:4px;display:grid!important;place-items:center;
  font-size:10px!important;line-height:1!important;margin:0!important;border:1.5px solid var(--rv-gris2)}
.roomlist-view .filters .bool i.icon-ok{background:var(--rv-rojo);border-color:var(--rv-rojo);color:var(--rv-sobre)}
.roomlist-view .filters .bool i.icon-cancel{color:transparent}
.roomlist-view .filters .bool i::before{margin:0!important;width:auto!important}
.roomlist-view .filters [data-hook=fil-pass]::before{content:"Con clave"}
.roomlist-view .filters [data-hook=fil-full]::before{content:"Llenas"}
.roomlist-view .filters [data-hook=fil-empty]::before{content:"Vacías"}
.roomlist-view .filters .rv-pts::before{content:"Pts ban"}
`;

// los filtros de arriba de la lista: uno por grupo (se combinan). Se buscan en el nombre de la sala ya «normalizado»
// (minúsculas, sin acentos y con las letras raras pasadas a comunes: «𝐎𝐅𝐈𝐂𝐈𝐍𝐀» → «oficina», «Ñandutí» → «nanduti»).
const v = (n) => new RegExp(`\\b${n}\\s?v(?:s)?\\s?${n}\\b|\\bx\\s?${n}\\b|\\b${n}\\s?x\\s?${n}\\b`);
const GRUPOS_SALAS = [
  { id: "fija", nombre: "Salas 24/7", opciones: [
    ["Oficina", /oficina|\bofi\b/], ["Sanguchito", /sangu|🥪|🍞/], ["Sindicato del Hax", /sindicato|\bsdh\b/], ["Cuacki", /cuac?ki/],
    ["AHA", /\baha\b/], ["Kenny Bell", /kenny/], ["HaxArg", /haxarg|\bhax\s?arg\b/], ["Yeah", /\byeah\b/], ["Trueno", /trueno/],
    ["ÑandutíHax", /nanduti/], ["River", /river|\bcarp\b/]] },
  { id: "modalidad", nombre: "Modalidad", opciones: [
    ["Futsal", (n) => /futsal/.test(n) && !/real\s?futsal/.test(n)], ["Real Futsal", /real\s?futsal/], ["Real Soccer", /real\s?soccer|\brs\b/],
    ["Big", /\bbig\b/], ["Classic", /classic|clasica/], ["Juegan todos", /juegan\s*todos/]] },
  { id: "formato", nombre: "Formato", opciones: [["1v1", v(1)], ["x2", v(2)], ["x3", v(3)], ["x4", v(4)], ["x5", v(5)], ["x6", v(6)], ["x7", v(7)]] },
];
// «pts ban» es lo mismo que malos ban, petes ban o flotas ban: salas donde echan a los que juegan mal
const PTS_BAN = /\b(?:pts?|malos?|petes?|flotas?)\s*ban/;
const pasa = (regla, n) => (typeof regla === "function" ? regla(n) : regla.test(n));
const SIN_TEXTO = { settings: "Ajustes" };  // sólo el ícono (el nombre queda de ayuda al pasar el mouse)
const TEXTOS_SALAS = { refresh: "Actualizar", join: "Entrar", create: "Crear sala", settings: "Ajustes", changenick: "Cambiar nick" };
const salasVista = { pestana: "todas", filtros: {}, ptsBan: false, busqueda: "", cambio: 0, filtrada: -1 };

const normal = (t) => String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const favoritasSalas = () => new Set((ajustes.favoritasLista || []).map(normal));
const ultimasSalas = () => new Set((ajustes.salasRecientes || []).map((s) => normal(s.nombre)).filter(Boolean));

function datosFila(tr) {
  const nombre = tr.querySelector('[data-hook="name"]')?.textContent || "";
  const [en, de] = (tr.querySelector('[data-hook="players"]')?.textContent.match(/\d+/g) || []).map(Number);
  return { nombre, en: en || 0, de: de || 0, clave: /yes/i.test(tr.querySelector('[data-hook="pass"]')?.textContent || "") };
}

function prepararFila(tr) {
  tr.dataset.rv = "1";
  const d = datosFila(tr);
  tr.dataset.rvNombre = normal(d.nombre);
  tr.classList.toggle("rv-clave", d.clave);
  tr.classList.toggle("rv-llena", d.de > 0 && d.en >= d.de);
  tr.classList.toggle("rv-vacia", d.en === 0);
  const jug = tr.querySelector('[data-hook="players"]');
  if (jug && !jug.querySelector(".rv-ocupa")) {
    const barra = document.createElement("span");
    barra.className = "rv-ocupa";
    const relleno = document.createElement("i");
    relleno.style.width = `${d.de ? Math.min(100, Math.round((d.en / d.de) * 100)) : 0}%`;
    barra.appendChild(relleno);
    jug.prepend(barra);
  }
  const celda = tr.firstElementChild;
  if (celda && !celda.querySelector(".rv-estrella")) {
    const estrella = document.createElement("span");
    estrella.className = "rv-estrella";
    estrella.textContent = "★";
    estrella.title = "Favorita";
    celda.prepend(estrella);
  }
}

function reglaDe(grupo, opcion) {
  return GRUPOS_SALAS.find((g) => g.id === grupo)?.opciones.find(([o]) => o === opcion)?.[1] || null;
}
function filaVisible(tr, favs, ultimas, busqueda, sinGrupo) {
  const n = tr.dataset.rvNombre || "";
  if (salasVista.pestana === "favoritas" && !favs.has(n)) return false;
  if (salasVista.pestana === "ultimas" && !ultimas.has(n)) return false;
  if (salasVista.ptsBan && !PTS_BAN.test(n)) return false;
  for (const [grupo, opcion] of Object.entries(salasVista.filtros)) {
    if (grupo === sinGrupo || !opcion) continue;
    const regla = reglaDe(grupo, opcion);
    if (regla && !pasa(regla, n)) return false;
  }
  if (busqueda && !n.includes(busqueda)) return false;
  return true;
}

function armarBarraSalas(dialogo) {
  const barra = document.createElement("div");
  barra.className = "rv-barra";
  barra.innerHTML = `<div class="rv-pestanas" role="tablist">
      <button data-p="todas" role="tab">Todas<b></b></button><button data-p="favoritas" role="tab">Favoritas<b></b></button>
      <button data-p="ultimas" role="tab">Últimas visitadas</button></div>
    <div class="rv-fila"><div class="rv-filtros"></div>
      <label class="rv-buscar"><input type="text" placeholder="Buscar sala…" spellcheck="false"><kbd>/</kbd></label></div>
    <div class="rv-fila2"></div>`;
  const filtros = barra.querySelector(".rv-filtros");
  for (const g of GRUPOS_SALAS) {
    const b = document.createElement("button");
    b.dataset.g = g.id;
    filtros.appendChild(b);
    if (g.id === "fija") { const raya = document.createElement("span"); raya.className = "rv-raya"; filtros.appendChild(raya); }
  }
  const limpiar = document.createElement("button");
  limpiar.className = "rv-limpiar";
  limpiar.textContent = "Limpiar";
  filtros.appendChild(limpiar);
  // las casillas de Haxball (con clave, llenas, vacías) suben acá, al lado de los filtros (siguen siendo las de Haxball)
  const casillas = dialogo.querySelector(".list .filters");
  if (casillas) {
    barra.querySelector(".rv-fila2").appendChild(casillas);
    const pts = document.createElement("span");  // una casilla más, nuestra, con el mismo estilo
    pts.className = "bool rv-pts";
    pts.title = "Sólo salas pts ban (también malos, petes o flotas ban)";
    pts.innerHTML = `<i class="icon-cancel"></i>`;
    pts.addEventListener("click", () => {
      salasVista.ptsBan = !salasVista.ptsBan;
      pts.querySelector("i").className = salasVista.ptsBan ? "icon-ok" : "icon-cancel";
      salasVista.cambio++;
      mejorarSalas();
    });
    casillas.appendChild(pts);
  }
  barra.addEventListener("click", (e) => {
    const p = e.target.closest("[data-p]"), g = e.target.closest("[data-g]");
    if (p) { salasVista.pestana = p.dataset.p; cerrarMenuSalas(); }
    else if (g) return abrirMenuSalas(g, dialogo);
    else if (e.target.closest(".rv-limpiar")) {
      salasVista.filtros = {}; salasVista.ptsBan = false; cerrarMenuSalas();
      const i = dialogo.querySelector(".rv-pts i"); if (i) i.className = "icon-cancel";
    }
    else return;
    salasVista.cambio++;
    mejorarSalas();
  });
  const buscar = barra.querySelector("input");
  buscar.value = salasVista.busqueda;
  buscar.addEventListener("input", () => { salasVista.busqueda = normal(buscar.value.trim()); salasVista.cambio++; mejorarSalas(); });
  buscar.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { buscar.value = ""; buscar.dispatchEvent(new Event("input")); buscar.blur(); }
    e.stopPropagation();
  });
  dialogo.insertBefore(barra, dialogo.querySelector(".splitter"));

  const total = document.createElement("span");
  total.className = "rv-total";
  dialogo.querySelector("h1")?.appendChild(total);

  const botones = dialogo.querySelector(".splitter > .buttons");
  if (botones) {
    for (const [hook, texto] of Object.entries(TEXTOS_SALAS)) {
      const t = botones.querySelector(`[data-hook="${hook}"] > div`);
      if (t) t.textContent = texto;
    }
    const rep = botones.querySelector(".file-btn label");
    if (rep) { rep.title = "Repeticiones"; rep.classList.add("rv-solo-icono"); }
    for (const [hook, nombre] of Object.entries(SIN_TEXTO)) {
      const b = botones.querySelector(`[data-hook="${hook}"]`);
      if (b) { b.title = nombre; b.classList.add("rv-solo-icono"); }
    }
    const pegar = document.createElement("div");
    pegar.className = "rv-pegar";
    pegar.innerHTML = `<input type="text" placeholder="Pegar link o código" spellcheck="false"><button type="button">Unirse</button>`;
    const campo = pegar.querySelector("input");
    const unirse = () => { const t = campo.value.trim(); if (t) { abrirSalaRiver(t); campo.value = ""; } };
    pegar.querySelector("button").addEventListener("click", unirse);
    campo.addEventListener("keydown", (e) => { if (e.key === "Enter") unirse(); e.stopPropagation(); });
    botones.appendChild(pegar);
  }
  const h1 = dialogo.querySelector("h1");
  if (h1 && h1.firstChild && h1.firstChild.nodeType === 3) h1.firstChild.nodeValue = "Salas";
  const cabecera = dialogo.querySelectorAll(".list table.header thead td");
  ["Nombre", "Jug.", "", "Dist."].forEach((t, i) => { if (cabecera[i]) cabecera[i].textContent = t; });
}

// el menú de un filtro: sus opciones con cuántas salas hay de cada una (con los demás filtros que ya elegiste)
function cerrarMenuSalas() { document.querySelector(".rv-menu")?.remove(); }
function abrirMenuSalas(boton, dialogo) {
  const yaAbierto = document.querySelector(`.rv-menu[data-g="${boton.dataset.g}"]`);
  cerrarMenuSalas();
  if (yaAbierto) return;
  const g = GRUPOS_SALAS.find((x) => x.id === boton.dataset.g);
  const filas = [...dialogo.querySelectorAll('tbody[data-hook="list"] > tr')];
  const favs = favoritasSalas(), ultimas = ultimasSalas();
  const base = filas.filter((tr) => filaVisible(tr, favs, ultimas, salasVista.busqueda, g.id)).map((tr) => tr.dataset.rvNombre || "");
  const menu = document.createElement("div");
  menu.className = "rv-menu";
  menu.dataset.g = g.id;
  menu.innerHTML = `<p>${escapar(g.nombre)}</p><button data-op="" aria-pressed="${!salasVista.filtros[g.id]}"><span>Todas</span><small>${base.length}</small></button>`
    + g.opciones.map(([op, regla]) => {
    const cuantas = base.filter((n) => pasa(regla, n)).length;
    return `<button data-op="${escapar(op)}" aria-pressed="${salasVista.filtros[g.id] === op}" ${cuantas ? "" : "disabled"}>
      <span>${escapar(op)}</span><small>${cuantas}</small></button>`;
  }).join("");
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-op]");
    if (!b || b.disabled) return;
    salasVista.filtros[g.id] = !b.dataset.op || salasVista.filtros[g.id] === b.dataset.op ? null : b.dataset.op;
    salasVista.cambio++;
    cerrarMenuSalas();
    mejorarSalas();
  });
  dialogo.appendChild(menu);
  const caja = dialogo.getBoundingClientRect(), r = boton.getBoundingClientRect();
  menu.style.left = `${r.left - caja.left}px`;
  menu.style.top = `${r.bottom - caja.top + 6}px`;
}
document.addEventListener("mousedown", (e) => {
  if (!e.target.closest?.(".rv-menu, .rv-filtros [data-g]")) cerrarMenuSalas();
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarMenuSalas(); });

function mejorarSalas() {
  const vista = document.querySelector(".roomlist-view");
  const dialogo = vista?.querySelector(":scope > .dialog");
  const cuerpo = dialogo?.querySelector('tbody[data-hook="list"]');
  if (!cuerpo) return;
  if (!dialogo.querySelector(".rv-barra")) armarBarraSalas(dialogo);
  mejorarCostado();
  const filas = cuerpo.querySelectorAll(":scope > tr");
  let nuevas = false;
  for (const tr of filas) if (!tr.dataset.rv) { prepararFila(tr); nuevas = true; }
  const favs = favoritasSalas(), ultimas = ultimasSalas();
  const firma = `${salasVista.cambio}|${filas.length}|${[...favs].join("\u0001")}|${[...ultimas].join("\u0001")}`;
  if (!nuevas && firma === salasVista.filtrada) return;
  salasVista.filtrada = firma;
  let visibles = 0, jugadores = 0, enFavs = 0;
  for (const tr of filas) {
    const fav = favs.has(tr.dataset.rvNombre);
    tr.classList.toggle("rv-fav", fav);
    if (fav) enFavs++;
    const ver = filaVisible(tr, favs, ultimas, salasVista.busqueda);
    tr.classList.toggle("rv-oculta", !ver);
    if (ver) visibles++;
    jugadores += Number(tr.querySelector('[data-hook="players"]')?.textContent.match(/\d+/)?.[0] || 0);
  }
  for (const b of dialogo.querySelectorAll(".rv-pestanas [data-p]")) b.setAttribute("aria-selected", String(b.dataset.p === salasVista.pestana));
  for (const b of dialogo.querySelectorAll(".rv-filtros [data-g]")) {
    const g = GRUPOS_SALAS.find((x) => x.id === b.dataset.g), elegido = salasVista.filtros[g.id];
    b.classList.toggle("activo", !!elegido);
    b.innerHTML = elegido ? `${escapar(g.nombre)}: <b>${escapar(elegido)}</b>` : escapar(g.nombre);
  }
  const limpiar = dialogo.querySelector(".rv-limpiar");
  if (limpiar) limpiar.hidden = !Object.values(salasVista.filtros).some(Boolean) && !salasVista.ptsBan;
  const cuentaTodas = dialogo.querySelector('.rv-pestanas [data-p="todas"] b');
  if (cuentaTodas) cuentaTodas.textContent = filas.length;
  const cuentaFavs = dialogo.querySelector('.rv-pestanas [data-p="favoritas"] b');
  if (cuentaFavs) cuentaFavs.textContent = enFavs || "";
  const total = dialogo.querySelector(".rv-total");
  if (total) total.innerHTML = `<b>${jugadores}</b> jugadores en <b>${filas.length}</b> salas`;
  let vacio = dialogo.querySelector(".rv-sin-salas");
  if (!visibles && filas.length) {
    if (!vacio) {
      vacio = document.createElement("div");
      vacio.className = "rv-sin-salas";
      cuerpo.closest(".content")?.appendChild(vacio);
    }
    vacio.textContent = salasVista.pestana === "favoritas" && !enFavs ? "Todavía no tenés favoritas: tocá la ★ al lado de una sala."
      : salasVista.pestana === "ultimas" ? "Ninguna de tus últimas salas está abierta ahora."
      : "No hay salas con ese filtro.";
  } else if (vacio) vacio.remove();
}


// ---------- la columna de River, al lado de la lista ----------
// La sala que elegiste (con sus datos), el próximo partido y los últimos resultados de River Camp (lo mismo que
// publica River Bot en la página) y el Discord del club.
let club = null, clubPedido = 0;
const escapar = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
function cuandoEs(ts) {
  const f = new Date(ts * 1000), hoy = new Date();
  const dias = Math.round((new Date(f.toDateString()) - new Date(hoy.toDateString())) / 864e5);
  const hora = f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  const dia = dias === 0 ? "Hoy" : dias === 1 ? "Mañana" : `${DIAS[f.getDay()]} ${f.getDate()}/${f.getMonth() + 1}`;
  return `${dia} · ${hora}`;
}
function faltaPara(ts) {
  const min = Math.round((ts * 1000 - Date.now()) / 60000);
  if (min < -120) return "";
  if (min <= 0) return "Se está jugando";
  if (min < 60) return `En ${min} min`;
  if (min < 48 * 60) return `En ${Math.round(min / 60)} h`;
  return `En ${Math.round(min / 1440)} días`;
}
function pedirClubSiHaceFalta() {
  if (Date.now() - clubPedido < 5 * 60 * 1000) return;
  clubPedido = Date.now();
  pedirClub().then((c) => { club = c; pintarClub(); }).catch(() => {});
}
function armarCostado(vista) {
  const costado = document.createElement("aside");
  costado.className = "rv-costado";
  costado.innerHTML = `<section class="rv-tarjeta rv-elegida"><h2>Sala elegida</h2><div class="rv-cuerpo"></div></section>
    <section class="rv-tarjeta rv-partidos"><h2>River Camp</h2><div class="rv-cuerpo"><p class="rv-nada">Cargando…</p></div></section>
    <section class="rv-tarjeta rv-club"><div class="rv-cartel"></div>
      <div class="rv-servidor"><span class="rv-icono"></span><div class="rv-nombre">River Camp #5</div>
        <div class="rv-miembros" hidden></div><p class="rv-descripcion" hidden></p></div>
      <div class="rv-botones"><button class="rv-boton rv-rojo" data-accion="discord" hidden>Unirse al Discord</button>
      <button class="rv-boton" data-accion="pagina">Página del club</button></div></section>`;
  costado.addEventListener("click", (e) => {
    const b = e.target.closest("[data-accion]");
    if (!b) return;
    const accion = b.dataset.accion;
    if (accion === "discord") abrirDiscord();
    else if (accion === "pagina") abrirPagina();
    else if (accion === "entrar") document.querySelector('.roomlist-view [data-hook="join"]')?.click();
    else if (accion === "fav") document.querySelector(".roomlist-view tr.selected .rv-estrella")?.click();
  });
  vista.appendChild(costado);
  pintarClub();
}
let elegidaAntes = null;
function pintarElegida(forzar) {
  const cuerpo = document.querySelector(".rv-costado .rv-elegida .rv-cuerpo");
  if (!cuerpo) return;
  const tr = document.querySelector('.roomlist-view tbody[data-hook="list"] > tr.selected');
  const clave = tr ? `${tr.dataset.rvNombre}|${tr.classList.contains("rv-fav")}` : "";
  if (!forzar && clave === elegidaAntes) return;
  elegidaAntes = clave;
  if (!tr) { cuerpo.innerHTML = `<p class="rv-nada">Elegí una sala de la lista para ver sus datos.</p>`; return; }
  const d = datosFila(tr);
  const bandera = tr.querySelector('[data-hook="flag"]')?.className || "";
  const distancia = tr.querySelector('[data-hook="distance"]')?.textContent || "";
  const lleno = d.de ? Math.min(100, Math.round((d.en / d.de) * 100)) : 0;
  cuerpo.innerHTML = `<b>${escapar(d.nombre)}</b>
    <dl class="rv-datos"><dt>Jugadores</dt><dd><span class="rv-ocupa"><i style="width:${lleno}%;${d.en >= d.de && d.de ? "background:var(--rv-ambar)" : ""}"></i></span>${d.en}/${d.de}</dd>
      <dt>Clave</dt><dd>${d.clave ? "Sí" : "No"}</dd>
      <dt>Dónde</dt><dd><span class="${escapar(bandera)}"></span>${escapar(distancia)}</dd></dl>
    <div class="rv-acciones"><button class="rv-rojo" data-accion="entrar">Entrar</button>
      <button class="rv-fav-btn ${tr.classList.contains("rv-fav") ? "activo" : ""}" data-accion="fav" title="Favorita">★</button></div>`;
}
function pintarClub() {
  const cuerpo = document.querySelector(".rv-costado .rv-partidos .rv-cuerpo");
  if (!cuerpo) return;
  if (!club) { cuerpo.innerHTML = `<p class="rv-nada">${clubPedido ? "Sin datos del club por ahora." : "Cargando…"}</p>`; return; }
  const p = club.proximo;
  const proximo = p ? `<div class="rv-proximo"><span class="rv-vs">River vs ${escapar(p.rival || "a confirmar")}</span>
      <span class="rv-cuando">${cuandoEs(p.ts)}</span>
      <span class="rv-que">${escapar([p.liga || (p.tipo === "ofi" ? "Oficial" : "Amistoso"), p.modo].filter(Boolean).join(" · "))}</span>
      ${faltaPara(p.ts) ? `<span class="rv-falta">${faltaPara(p.ts)}</span>` : ""}</div>`
    : `<p class="rv-nada" style="margin:0 0 12px">No hay partidos anotados.</p>`;
  const lista = (club.resultados || []).map((r) => {
    const letra = r.gf > r.gc ? "G" : r.gf < r.gc ? "P" : "E";
    return `<li><span class="rv-letra ${letra}">${letra}</span><span class="rv-score">${r.gf}-${r.gc}</span><span class="rv-rival">vs ${escapar(r.rival && r.rival !== "???" ? r.rival : "rival sin cargar")}</span></li>`;
  }).join("");
  const rec = club.record;
  cuerpo.innerHTML = `<p class="rv-subtitulo">Próximo partido</p>${proximo}
    ${lista ? `<p class="rv-subtitulo">Últimos resultados</p><ul class="rv-resultados">${lista}</ul>` : ""}
    ${rec && rec.pj ? `<div class="rv-record">Oficiales: <b>${rec.pj}</b> PJ · <b>${rec.pg}</b> G · <b>${rec.pe}</b> E · <b>${rec.pp}</b> P</div>` : ""}`;
  // el server como en las invitaciones de Discord: ícono, nombre, en línea · miembros y la descripción
  const s = club.servidor || {};
  const icono = document.querySelector(".rv-costado .rv-icono");
  if (icono && s.icono && icono.dataset.src !== s.icono) {
    icono.dataset.src = s.icono;
    icono.innerHTML = "";
    const img = document.createElement("img");
    img.alt = ""; img.referrerPolicy = "no-referrer"; img.src = s.icono;
    img.onerror = () => img.remove();
    icono.appendChild(img);
  }
  const nombre = document.querySelector(".rv-costado .rv-nombre");
  if (nombre && s.nombre) nombre.textContent = s.nombre;
  const miembros = document.querySelector(".rv-costado .rv-miembros");
  const total = s.miembros ?? club.miembros;
  if (miembros) {
    miembros.hidden = !total;
    miembros.innerHTML = `${s.enLinea ? `<span class="rv-en-linea">${s.enLinea} en línea</span>` : ""}<span class="rv-total-miembros">${total} miembros</span>`;
  }
  const descripcion = document.querySelector(".rv-costado .rv-descripcion");
  if (descripcion) { descripcion.hidden = !s.descripcion; descripcion.textContent = s.descripcion || ""; }
  const discord = document.querySelector('.rv-costado [data-accion="discord"]');
  if (discord) discord.hidden = !club.invitacion;
}
// ---------- la columna de noticias, a la izquierda de la lista: River (diarios) y River Camp (#noticias del Discord) ----------
let noticias = null, noticiasPedidas = 0, pestanaNoticias = "river";
function hace(ts) {
  const min = Math.max(0, Math.round((Date.now() / 1000 - ts) / 60));
  if (min < 60) return `hace ${min || 1} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return d === 1 ? "ayer" : `hace ${d} días`;
}
function pintarNoticias() {
  const caja = document.querySelector(".rv-noticias");
  if (!caja) return;
  for (const b of caja.querySelectorAll("[data-n]")) b.setAttribute("aria-selected", String(b.dataset.n === pestanaNoticias));
  const lista = caja.querySelector(".rv-lista");
  if (!noticias) { lista.innerHTML = `<p class="rv-nada">Cargando…</p>`; return; }
  if (pestanaNoticias === "river") {
    lista.innerHTML = noticias.river.length ? noticias.river.map((n) => `<button class="rv-nota" data-link="${escapar(n.link)}">
        <b>${escapar(n.titulo)}</b><small><span>${escapar(n.medio || "")}</span>${n.ts ? `<span>${hace(n.ts)}</span>` : ""}</small></button>`).join("")
      : `<p class="rv-nada">No pude traer las noticias de River. Fijate tu conexión.</p>`;
  } else {
    lista.innerHTML = noticias.club.length ? noticias.club.map((n) => `<button class="rv-nota" data-link="${escapar(n.link || "")}">
        <p>${escapar(n.texto)}</p><small><span>${escapar(n.autor || "River Camp")}</span><span>${hace(n.ts)}</span>
        ${n.imagen ? '<span class="rv-foto">con foto</span>' : ""}</small></button>`).join("")
      : `<p class="rv-nada">Todavía no hay noticias del club. Lo que se publique en #anuncios del Discord aparece acá.</p>`;
  }
}
function pedirNoticias() {
  if (Date.now() - noticiasPedidas < 10 * 60 * 1000) return;
  noticiasPedidas = Date.now();
  ipcRenderer.invoke("noticias").then((n) => { if (n) { noticias = n; pintarNoticias(); } }).catch(() => {});
}
function armarNoticias(vista, dialogo) {
  const caja = document.createElement("aside");
  caja.className = "rv-noticias rv-tarjeta";
  caja.innerHTML = `<h2>Noticias</h2><div class="rv-pest" role="tablist"><button data-n="river" role="tab">River</button>
    <button data-n="club" role="tab">River Camp</button></div><div class="rv-lista"></div>`;
  caja.addEventListener("click", (e) => {
    const t = e.target.closest("[data-n]");
    if (t) { pestanaNoticias = t.dataset.n; return pintarNoticias(); }
    const n = e.target.closest("[data-link]");
    if (n && n.dataset.link) ipcRenderer.invoke("abrir-noticia", n.dataset.link).catch(() => {});
  });
  vista.insertBefore(caja, dialogo);
  pintarNoticias();
}

function mejorarCostado() {
  const vista = document.querySelector(".roomlist-view");
  if (!vista || !vista.querySelector(":scope > .dialog")) return;
  if (!vista.querySelector(":scope > .rv-costado")) armarCostado(vista);
  if (!vista.querySelector(":scope > .rv-noticias")) armarNoticias(vista, vista.querySelector(":scope > .dialog"));
  pedirNoticias();
  pedirClubSiHaceFalta();
  pintarElegida();
}

// la ★ de cada sala (antes que Haxball, para que no la elija ni entre con doble clic)
document.addEventListener("click", (e) => {
  const estrella = e.target.closest?.(".rv-estrella");
  if (!estrella) return;
  e.stopPropagation(); e.preventDefault();
  const tr = estrella.closest("tr");
  const nombre = datosFila(tr).nombre.trim();
  if (!nombre) return;
  const lista = (ajustes.favoritasLista || []).filter((n) => normal(n) !== normal(nombre));
  if (lista.length === (ajustes.favoritasLista || []).length) lista.unshift(nombre);
  ajustes.favoritasLista = lista.slice(0, 200);
  guardarAjuste({ favoritasLista: ajustes.favoritasLista });
  mejorarSalas();
  pintarElegida(true);
}, true);
document.addEventListener("dblclick", (e) => { if (e.target.closest?.(".rv-estrella")) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener("click", (e) => {
  if (e.target.closest?.('.roomlist-view tbody[data-hook="list"]')) setTimeout(() => pintarElegida(), 30);
});
// «/» para buscar
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.altKey || e.metaKey) return;
  if (/^(input|textarea|select)$/i.test(document.activeElement?.tagName || "")) return;
  const campo = document.querySelector(".roomlist-view .rv-buscar input");
  if (!campo) return;
  e.preventDefault();
  campo.focus();
  campo.select();
});

// ---------- la sala y el partido: encabezado, equipos con color y cantidad, ping en barras, chat con colores ----------
// Igual que con la lista: se cambian textos y se suman detalles, pero los botones, las listas (con su arrastrar)
// y todo lo que se clickea siguen siendo los de Haxball.
const SALA_CSS = `
.room-view>.container{width:min(1100px,calc(100vw - 40px))!important;max-width:none!important;padding:20px 22px 18px!important;
  box-sizing:border-box;border-top:3px solid var(--rv-rojo)!important}
.room-view>.container>h1{font-size:34px!important;border-bottom:0!important;padding:0 260px 0 0!important;margin:0!important;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.room-view>.container>h1::before{display:none!important}
.rv-sala-cabeza{display:flex;align-items:center;gap:8px;margin-bottom:4px;font:700 11px var(--rv-letra);letter-spacing:1.6px;color:var(--rv-gris2)}
.rv-estado{display:inline-flex;align-items:center;gap:6px;padding:2px 9px 2px 7px;border-radius:10px;letter-spacing:.6px;font-size:10.5px;
  background:var(--rv-tarjeta2);color:var(--rv-gris)}
.rv-estado::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--rv-gris2)}
.rv-estado.jugando{background:rgba(35,165,89,.16);color:#4fd18b}
.rv-estado.jugando::before{background:#4fd18b;box-shadow:0 0 0 3px rgba(79,209,139,.2)}
.room-view>.container>.header-btns{top:24px!important;right:22px!important;gap:8px;display:flex}
.room-view>.container>.header-btns button{height:34px;padding:0 13px!important;font:600 12.5px var(--rv-letra)!important;letter-spacing:.3px;margin:0!important}
.room-view>.container>.header-btns [data-hook=leave-btn]{background:transparent!important;box-shadow:inset 0 0 0 1px var(--rv-rojo);color:#ff5a63!important}
.room-view>.container>.header-btns [data-hook=leave-btn]:hover{background:rgba(var(--rv-rojo-rgb),.15)!important}
.room-view>.container>.teams{margin-top:16px!important;gap:10px}
.room-view>.container>.teams>.player-list-view{flex:1 1 0!important;width:auto!important;min-width:0}
.room-view .player-list-view>.buttons{display:flex;gap:4px;margin-bottom:6px}
.room-view .player-list-view>.buttons [data-hook=join-btn]{flex:1;display:flex!important;align-items:center;justify-content:space-between;
  height:40px;padding:0 14px!important;border-radius:9px!important;font:800 18px var(--rv-titulo)!important;letter-spacing:.4px;text-align:left;
  color:var(--rv-blanco)!important;background:var(--rv-tarjeta2)!important;box-shadow:inset 0 -3px 0 #5b5d66}
.room-view .player-list-view.t-red>.buttons [data-hook=join-btn]{background:linear-gradient(90deg,rgba(229,110,86,.32),rgba(229,110,86,.08))!important;box-shadow:inset 0 -3px 0 #e56e56}
.room-view .player-list-view.t-blue>.buttons [data-hook=join-btn]{background:linear-gradient(90deg,rgba(86,137,229,.32),rgba(86,137,229,.08))!important;box-shadow:inset 0 -3px 0 #5689e5}
.room-view .player-list-view>.buttons [data-hook=join-btn]:hover{filter:brightness(1.15)}
.rv-cuenta{font:800 20px var(--rv-titulo);opacity:.9}
.room-view .player-list-view .list{padding:4px!important}
.room-view .player-list-item{display:flex!important;align-items:center;gap:8px;height:34px;margin-bottom:3px;padding:0 10px!important;border-radius:7px;
  background:var(--rv-tarjeta);box-shadow:inset 3px 0 0 #5b5d66;box-sizing:border-box}
.room-view .t-red .player-list-item{box-shadow:inset 3px 0 0 #e56e56}
.room-view .t-blue .player-list-item{box-shadow:inset 3px 0 0 #5689e5}
.room-view .player-list-item.river-yo{background:rgba(var(--rv-rojo-rgb),.12)}
.room-view .player-list-item [data-hook=name]{flex:1;min-width:0;font-weight:600;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rv-foto-jug{width:22px;height:22px;border-radius:50%;object-fit:cover;flex:none;margin-left:-2px}
.room-view .player-list-item.admin [data-hook=name]::after{content:" ★";color:var(--rv-ambar);font-size:11px}
.room-view .player-list-item [data-hook=ping]{display:flex;align-items:center;gap:5px;min-width:44px;justify-content:flex-end;
  font:600 12px var(--rv-letra);color:var(--rv-gris);font-variant-numeric:tabular-nums}
.room-view .player-list-item [data-hook=ping]::before{content:"";width:13px;height:11px;flex:none;
  background:linear-gradient(var(--b1),var(--b1)) 0 100%/3px 40% no-repeat,linear-gradient(var(--b2),var(--b2)) 5px 100%/3px 70% no-repeat,
  linear-gradient(var(--b3),var(--b3)) 10px 100%/3px 100% no-repeat}
.room-view .player-list-item{--b1:#3a3a40;--b2:#3a3a40;--b3:#3a3a40}
.room-view .player-list-item.rv-ping-bien{--b1:#4fd18b;--b2:#4fd18b;--b3:#4fd18b}
.room-view .player-list-item.rv-ping-medio{--b1:var(--rv-ambar);--b2:var(--rv-ambar);--b3:#3a3a40}
.room-view .player-list-item.rv-ping-mal{--b1:var(--rv-rojo);--b2:#3a3a40;--b3:#3a3a40}
html[data-rv-limites=tarjetas] .room-view>.container>.settings{display:flex!important;gap:10px;margin-top:14px!important;align-items:stretch;width:auto!important;
  height:auto!important;align-self:stretch!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div>.lbl{flex:none!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div:last-child>.lbl{flex:0 0 100%!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div>select{margin:0!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div{display:flex!important;flex-direction:column;justify-content:center;gap:4px;padding:10px 14px!important;
  border-radius:10px;background:var(--rv-tarjeta);border:1px solid var(--rv-linea);margin:0!important;min-width:120px;width:auto!important;
  height:auto!important;justify-content:flex-start!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div:last-child{flex:1;flex-direction:row;align-items:center;flex-wrap:wrap;column-gap:12px}
html[data-rv-limites=tarjetas] .room-view>.container>.settings>div:last-child .lbl{flex-basis:100%}
html[data-rv-limites=tarjetas] .room-view>.container>.settings .lbl{font:700 10.5px var(--rv-letra)!important;letter-spacing:1.4px;text-transform:uppercase;color:var(--rv-gris2)!important;width:auto!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings select{font:800 20px var(--rv-titulo)!important;height:32px;padding:0 8px!important;width:auto!important;min-width:70px}
html[data-rv-limites=tarjetas] .room-view>.container>.settings select:disabled{opacity:1;background:transparent!important;border-color:transparent!important;-webkit-appearance:none;appearance:none;padding:0!important}
html[data-rv-limites=tarjetas] .room-view>.container>.settings [data-hook=stadium-name]{font:800 19px var(--rv-titulo)!important;letter-spacing:.3px;flex:1}
html:not([data-rv-limites=tarjetas]) .room-view>.container>.settings{margin-top:14px!important}
html:not([data-rv-limites=tarjetas]) .room-view>.container>.settings .lbl{color:var(--rv-gris)!important}
.room-view>.container>.controls{margin-top:14px!important;display:flex;justify-content:center;gap:8px}
.room-view>.container>.controls button{height:38px;padding:0 18px!important;font:700 13px var(--rv-letra)!important}

/* partido: caja de FPS y ping, marcador, chat */
.stats-view{width:auto!important;height:auto!important;display:flex!important;align-items:center;gap:12px;padding:8px 10px 8px 12px!important;border-radius:10px!important;
  background:rgba(11,11,11,.72)!important;border:1px solid rgba(255,255,255,.06);text-shadow:none!important;cursor:pointer;user-select:none}
.stats-view>p[data-hook]{display:none!important}
.rv-stats{display:grid;grid-template-columns:auto auto;align-items:baseline;gap:2px 10px;font-family:var(--rv-letra)}
.rv-stats span{font:700 10px var(--rv-letra);letter-spacing:1.5px;color:var(--rv-gris2)}
.rv-stats b{font:800 21px/1 var(--rv-titulo);color:var(--rv-blanco);font-variant-numeric:tabular-nums}
.rv-stats small{font:600 10.5px var(--rv-letra);color:var(--rv-gris);margin-left:3px}
.stats-view .graph{margin:0!important;border-left:1px solid rgba(255,255,255,.08);padding-left:10px}
.stats-view .graph canvas{width:32px!important;height:44px!important;display:block}
.game-state-view .bar{padding:4px 14px 6px!important;border:1px solid rgba(255,255,255,.06);border-top:0!important;border-top-left-radius:0!important;border-top-right-radius:0!important}
.game-state-view .bar>.scoreboard{font-family:var(--rv-titulo)!important}
.game-state-view .bar>.scoreboard .score{font:800 26px/1 var(--rv-titulo)!important;min-width:24px;text-align:center}
.game-state-view .bar>.scoreboard .teamicon{width:14px!important;height:14px!important;border-radius:4px!important}
.game-state-view .game-timer-view{font-family:var(--rv-titulo)!important;font-weight:800!important}
/* los últimos 30 segundos: Haxball marca el reloj con time-warn */
.game-state-view .game-timer-view.time-warn .digit{color:#ff5c5c!important;animation:rv-apura 1s ease-in-out infinite!important}
@keyframes rv-apura{50%{color:#fff;text-shadow:0 0 14px #ff3b3b}}
@media (prefers-reduced-motion:reduce){.game-state-view .game-timer-view.time-warn .digit{animation:none!important}}
.rv-chat-nombre{font-weight:700}
.rv-chat-nombre.rojo{color:#ff8a76}.rv-chat-nombre.azul{color:#86a9ff}.rv-chat-nombre.espectador{color:var(--rv-gris)}


/* pantalla de inicio (elegir nick) */
.choose-nickname-view>img{display:none!important}
.rv-inicio{display:flex;flex-direction:column;align-items:center;text-align:center;margin-bottom:22px;font-family:var(--rv-letra)}
.rv-inicio img{width:92px;height:92px;filter:drop-shadow(0 12px 28px rgba(var(--rv-rojo-rgb),.35))}
.rv-inicio h2{margin:12px 0 0;font:800 64px/.95 var(--rv-titulo);letter-spacing:.5px;color:var(--rv-blanco)}
.rv-inicio h2 span{color:var(--rv-rojo)}
.rv-inicio p{margin:10px 0 0;color:var(--rv-gris);font-size:15px}
.choose-nickname-view>.dialog{width:380px!important;padding:20px 22px 22px!important;box-sizing:border-box}
.choose-nickname-view>.dialog>h1{font-size:22px!important;margin-bottom:14px!important}
.choose-nickname-view .label-input{background:none!important;padding:0!important;display:block!important}
.choose-nickname-view .label-input label{display:none!important}
.choose-nickname-view .label-input input{width:100%!important;height:46px!important;box-sizing:border-box;padding:0 14px!important;font-size:17px!important}
.choose-nickname-view [data-hook=ok]{width:100%!important;height:44px!important;margin-top:12px!important;font:700 15px var(--rv-letra)!important}
.rv-inicio-perfiles{width:380px;margin-top:18px;font-family:var(--rv-letra)}
.rv-inicio-perfiles p{margin:0 0 8px;font:700 11px var(--rv-letra);letter-spacing:1.4px;text-transform:uppercase;color:var(--rv-gris2);text-align:center}
.rv-inicio-perfiles div{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.rv-inicio-perfiles button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px 0 5px;border-radius:19px;
  background:var(--rv-tarjeta2);color:var(--rv-blanco);font:600 13.5px var(--rv-letra);border:1px solid var(--rv-linea)}
.rv-inicio-perfiles button:hover{background:var(--rv-hover);border-color:var(--rv-rojo)}
.rv-inicio-perfiles i img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.rv-inicio-perfiles i{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--rv-negro);
  font:900 12px/1 'Arial Black','Arial Bold',Gadget,sans-serif;font-style:normal;letter-spacing:-.4px;color:#fff;overflow:hidden}
.rv-inicio-proximo{margin-top:22px;display:flex;align-items:center;gap:10px;padding:9px 14px;border-radius:12px;background:rgba(18,18,20,.85);
  border:1px solid var(--rv-linea);font:13px var(--rv-letra);color:var(--rv-gris)}
.rv-inicio-proximo b{color:var(--rv-blanco);font:800 17px var(--rv-titulo);letter-spacing:.3px}
.rv-inicio-proximo span.rv-falta{padding:1px 8px;border-radius:9px;background:var(--rv-rojo);color:var(--rv-sobre);font-weight:600;font-size:12px}
`;

const TEXTOS_SALA = [
  ['.header-btns [data-hook="rec-btn"]', "Grabar"], ['.header-btns [data-hook="leave-btn"]', "Salir"],
  ['.controls [data-hook="start-btn"]', "Empezar"], ['.controls [data-hook="stop-btn"]', "Detener"],
  ['.t-red [data-hook="join-btn"]', "Rojo"], ['.t-spec [data-hook="join-btn"]', "Espectadores"], ['.t-blue [data-hook="join-btn"]', "Azul"],
];
const ETIQUETAS_SALA = {  // [clásico, cuadros]
  tiempo: ["Tiempo", "Límite de tiempo"], goles: ["Goles", "Límite de goles"], estadio: ["Estadio", "Estadio"] };
const QUE_ETIQUETA = { "time limit": "tiempo", "tiempo": "tiempo", "límite de tiempo": "tiempo", "score limit": "goles", "goles": "goles",
  "límite de goles": "goles", "stadium": "estadio", "estadio": "estadio" };


const SALA_CSS_2 = `
/* herramientas de admin arriba a la derecha (Auto, Aleatorio, Bloquear, Reiniciar), como botones de River */
.room-view>.container{position:relative}
.room-view>.container>.teams>.tools{position:absolute!important;top:66px;right:22px;display:flex!important;flex-direction:row!important;gap:6px;
  width:auto!important;height:auto!important;margin:0!important;z-index:2}
.room-view>.container>.teams>.tools button{height:30px;padding:0 12px!important;margin:0!important;font:700 12px var(--rv-letra)!important;letter-spacing:.4px}
.room-view>.container>.teams>.tools [data-hook=lock-btn]{box-shadow:inset 0 0 0 1px var(--rv-ambar);color:var(--rv-ambar)!important}
.room-view>.container>.teams>.spacer{display:none!important}
.room-view>.container>.teams{margin-top:26px!important}
.room-view>.container>.controls [data-hook=pause-btn]{background:var(--rv-rojo)!important;color:var(--rv-sobre)!important;min-width:150px}
/* Shift: dar admin, kick y ban al lado de cada jugador */
.rv-acciones{display:none;gap:4px;margin-left:4px}
html.rv-shift .room-view .player-list-item .rv-acciones{display:flex}
html.rv-shift .room-view .player-list-item [data-hook=ping]{display:none!important}
.rv-acciones button{width:26px;height:24px;padding:0!important;margin:0!important;border-radius:6px;display:grid;place-items:center;font-size:13px!important;line-height:1;
  background:var(--rv-tarjeta2)!important;box-shadow:inset 0 0 0 1px var(--rv-linea);color:var(--rv-gris)!important;min-width:0!important}
.rv-acciones button:hover{filter:brightness(1.3)}
.rv-acciones .rv-admin{color:var(--rv-ambar)!important;box-shadow:inset 0 0 0 1px rgba(240,178,50,.5)}
.rv-acciones .rv-kick,.rv-acciones .rv-ban{color:#ff5a63!important;box-shadow:inset 0 0 0 1px rgba(var(--rv-rojo-rgb),.5)}
html.rv-auto [data-hook=popups]{opacity:0!important}
/* salir: la casilla de no volver a preguntar */
.rv-no-preguntar{display:flex;align-items:center;gap:8px;margin:10px 0 0;font:13px var(--rv-letra);color:var(--rv-gris);cursor:pointer}
.rv-no-preguntar input{accent-color:var(--rv-rojo);width:15px;height:15px}
/* la barra de la sala, arriba a la derecha */
/* va adentro de la cajita de botones de Haxball, al lado del sonido; su Menú y su engranaje se esconden porque están en la barra */
.game-view>.buttons.rv-con-barra{display:flex!important;align-items:center;gap:2px;padding:5px 8px!important;z-index:30}
.game-view>.buttons.rv-con-barra>[data-hook=menu],.game-view>.buttons.rv-con-barra>[data-hook=settings]{display:none!important}
.rv-barra-sala{display:flex;gap:2px}
.rv-barra-sala[hidden]{display:none}
.rv-barra-sala button{position:relative;width:38px;height:34px;padding:0!important;margin:0!important;border:0!important;border-radius:8px;display:grid;place-items:center;
  background:transparent!important;color:var(--rv-gris)!important;box-shadow:none!important;min-width:0!important}
.rv-barra-sala button:hover,.rv-barra-sala button.on{background:var(--rv-tarjeta2)!important;color:var(--rv-blanco)!important}
.rv-barra-sala button.grabando{color:#ff5a63!important}
.rv-rapido{position:fixed;right:16px;top:60px;z-index:60;width:300px;padding:14px 16px 16px;border-radius:16px;color:#fff7f2;background:linear-gradient(180deg,#2c272ff5,#17141af5);box-shadow:inset 0 1px 0 #ffffff29,0 24px 50px #000b;font:600 14.5px "Segoe UI",system-ui,sans-serif;display:grid;gap:12px;user-select:none}
.rv-rapido header,.rv-rapido label{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.rv-rapido header b{font:800 22px/1 var(--rv-titulo)}.rv-rapido output{color:#c9c3cb;font-variant-numeric:tabular-nums}
.rv-rapido input[type=range]{width:100%;margin:0;accent-color:#e30613}
.rv-rapido button{min-height:36px;padding:0 12px!important;margin:0!important;border:0!important;border-radius:9px!important;color:#fff!important;background:linear-gradient(180deg,#7a2c3e,#551d2b)!important;box-shadow:inset 0 1px 0 #ffffff2e;font:600 13.5px "Segoe UI",sans-serif!important;cursor:pointer}
.rv-rapido button:hover{filter:brightness(1.15)}.rv-rapido :focus-visible{outline:2px solid #fff;outline-offset:2px}.rv-rapido button[aria-pressed=true]{background:linear-gradient(180deg,#ee3a44,#b20d18)!important}
.rv-rapido [data-cerrar]{width:34px;padding:0!important;border-radius:50%!important;font-size:19px!important}
.rv-rapido .rv-si{display:grid;grid-template-columns:1fr 1fr;gap:7px}.rv-rapido .rv-av{display:flex;gap:8px;align-items:center;margin:0}.rv-rapido .rv-av label{flex:1}
.rv-rapido .rv-av input{width:74px;height:36px;padding:0 10px;border:0;border-radius:9px;background:#0d0b0e;color:#fff;font:600 16px "Segoe UI",sans-serif;text-align:center;user-select:text}.rv-rapido footer button{width:100%}
.rv-barra-sala svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rv-barra-sala button::after{content:attr(data-t);position:absolute;top:40px;right:0;white-space:nowrap;padding:4px 8px;border-radius:6px;
  background:#0b0b0b;color:#f4f4f5;font:600 12px var(--rv-letra);opacity:0;pointer-events:none;transition:opacity .12s}
.rv-barra-sala button:hover::after{opacity:1}
/* repetición del gol */
.rv-repe{position:fixed;top:58px;right:12px;z-index:29;width:400px;border-radius:10px;overflow:hidden;background:#000;
  box-shadow:0 10px 30px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.12);animation:rv-repe-entra .25s ease-out}
.rv-repe canvas{display:block;width:100%;height:auto}
.rv-repe b{position:absolute;left:10px;top:8px;padding:3px 10px;background:var(--rv-rojo);color:var(--rv-sobre);font:800 13px var(--rv-titulo);letter-spacing:.5px;transform:skewX(-12deg)}
.rv-repe i{position:absolute;left:0;bottom:0;height:3px;background:var(--rv-rojo);color:var(--rv-sobre)}
.rv-repe.sale{animation:rv-repe-sale .3s ease-in forwards}
@keyframes rv-repe-entra{from{opacity:0;transform:translateY(-8px)}}
@keyframes rv-repe-sale{to{opacity:0;transform:translateY(-8px)}}
`;

function ponerTextoBoton(boton, texto) {
  // el texto de un botón de Haxball, sin tocar su ícono
  let nodo = [...boton.childNodes].reverse().find((n) => n.nodeType === 3 && n.nodeValue.trim());
  if (!nodo) { nodo = document.createTextNode(""); boton.appendChild(nodo); }
  if (nodo.nodeValue !== texto) nodo.nodeValue = texto;
}

function mejorarSalaDeJuego() {
  const caja = document.querySelector(".room-view > .container");
  if (!caja) return;
  if (!caja.querySelector(":scope > .rv-sala-cabeza")) {
    const cabeza = document.createElement("div");
    cabeza.className = "rv-sala-cabeza";
    cabeza.innerHTML = `SALA <span class="rv-estado"></span>`;
    caja.insertBefore(cabeza, caja.firstChild);
  }
  const estado = caja.querySelector(".rv-estado");
  const jugando = !!document.querySelector(".game-state-view:not([hidden])");
  const textoEstado = jugando ? "EN JUEGO" : "ESPERANDO";
  if (estado.textContent !== textoEstado) {  // sólo si cambió (cada cambio despierta al vigilante de la página)
    estado.classList.toggle("jugando", jugando);
    estado.textContent = textoEstado;
  }
  for (const [sel, texto] of TEXTOS_SALA) {
    const b = caja.querySelector(sel);
    if (b) ponerTextoBoton(b, texto);
  }
  const cuadros = ajustes.limitesSala === "tarjetas" ? 1 : 0;
  for (const lbl of caja.querySelectorAll(".settings .lbl")) {
    const cual = QUE_ETIQUETA[lbl.textContent.trim().toLowerCase()];
    const t = cual && ETIQUETAS_SALA[cual][cuadros];
    if (t && lbl.textContent !== t) lbl.textContent = t;
  }
  for (const vista of caja.querySelectorAll(".player-list-view")) {
    const boton = vista.querySelector('[data-hook="join-btn"]');
    if (!boton) continue;
    let cuenta = boton.querySelector(".rv-cuenta");
    if (!cuenta) { cuenta = document.createElement("span"); cuenta.className = "rv-cuenta"; boton.appendChild(cuenta); }
    const n = vista.querySelectorAll(".player-list-item").length;
    if (cuenta.textContent !== String(n)) cuenta.textContent = n;
    for (const item of vista.querySelectorAll(".player-list-item")) {
      const caja = item.querySelector('[data-hook="name"]');
      const nombre = caja ? [...caja.childNodes].filter((x) => x.nodeType === 3).map((x) => x.nodeValue).join("").trim() : "";
      const foto = nombre && nombre === miNick() && !soyYo(caja, nombre) ? null : fotosJugadores[nombre];
      let img = item.querySelector(":scope > .rv-foto-jug");
      if (foto && !img) { img = document.createElement("img"); img.className = "rv-foto-jug"; img.alt = ""; item.insertBefore(img, caja); }
      if (img && !foto) img.remove();
      else if (img && img.getAttribute("src") !== foto) img.src = foto;
      const ping = Number(item.querySelector('[data-hook="ping"]')?.textContent) || 0;
      const clase = ping <= 80 ? "rv-ping-bien" : ping <= 150 ? "rv-ping-medio" : "rv-ping-mal";
      if (!item.classList.contains(clase)) {
        item.classList.remove("rv-ping-bien", "rv-ping-medio", "rv-ping-mal");
        item.classList.add(clase);
      }
    }
  }
}

// caja de FPS y ping: los números de Haxball, más grandes y con etiqueta (el doble clic sigue mandándolos al chat)
function decirConexion() {
  pedirCapa("window.__RC&&window.__RC.red()").then((r) => {
    if (!r) return cartelito("No pude ver la conexión");
    if (!r.conexiones) return cartelito("No hay conexión con ningún host");
    if (r.conexiones > 1) return cartelito(`El host sos vos: ${r.conexiones} jugadores conectados`);
    const camino = r.local ? "red local" : r.ipv6 == null ? "directa" : r.ipv6 ? "IPv6" : "IPv4";
    cartelito(`Conexión: ${camino}${r.relay ? ", por un intermediario" : ""} · ${r.ms} ms ida y vuelta`);
  }).catch(() => cartelito("No pude ver la conexión"));
}
function mejorarStats() {
  const vista = document.querySelector(".stats-view");
  if (!vista || vista.querySelector(".rv-stats")) return;
  const caja = document.createElement("div");
  caja.className = "rv-stats";
  caja.title = "Clic: por dónde estás conectado al host · Doble clic: manda tu ping, FPS y paquetes perdidos al chat";
  caja.style.cursor = "pointer";
  caja.addEventListener("click", (e) => { if (e.detail === 1) decirConexion(); });
  caja.innerHTML = `<span>FPS</span><b class="rv-fps">–</b><span>PING</span><b class="rv-ping">–<small>ms</small></b>`;
  vista.insertBefore(caja, vista.firstChild);
  const fps = vista.querySelector('[data-hook="fps"]'), ping = vista.querySelector('[data-hook="ping"]');
  const pintar = () => {
    const f = fps?.textContent.match(/\d+/)?.[0];
    const [p, max] = ping?.textContent.match(/\d+/g) || [];
    caja.querySelector(".rv-fps").textContent = f || "–";
    caja.querySelector(".rv-ping").innerHTML = `${p || "–"}<small>${max ? `ms · máx ${max}` : "ms"}</small>`;
  };
  pintar();
  const obs = new MutationObserver(pintar);
  for (const p of [fps, ping]) if (p) obs.observe(p, { childList: true, characterData: true, subtree: true });
}

// el nombre de quien habla, con el color de su equipo
function equiposPorNombre() {
  const mapa = new Map();
  for (const [sel, equipo] of [[".t-red", "rojo"], [".t-blue", "azul"], [".t-spec", "espectador"]]) {
    for (const n of document.querySelectorAll(`.room-view ${sel} .player-list-item [data-hook="name"]`)) {
      const nombre = [...n.childNodes].filter((x) => x.nodeType === 3).map((x) => x.nodeValue).join("").trim();
      if (nombre) mapa.set(nombre, equipo);
    }
  }
  return mapa;
}
function colorearChat() {
  const lineas = document.querySelectorAll('[data-hook="log-contents"] > p:not([class]):not([data-rv-chat])');
  if (!lineas.length) return;
  const equipos = equiposPorNombre();
  const nombres = [...equipos.keys()].sort((a, b) => b.length - a.length);  // el más largo primero («Juan» y «Juan Pablo»)
  for (const p of lineas) {
    p.dataset.rvChat = "1";
    const primero = p.firstChild;
    if (!primero || primero.nodeType !== 3) continue;
    const texto = primero.nodeValue;
    const nombre = nombres.find((n) => texto.startsWith(n + ": "));
    if (!nombre) continue;
    const span = document.createElement("span");
    span.className = `rv-chat-nombre ${equipos.get(nombre)}`;
    span.textContent = nombre;
    primero.nodeValue = texto.slice(nombre.length);
    p.insertBefore(span, primero);
  }
}

const fotoDePerfil = (x) => (x.foto === "propia" ? x.fotoPropia : x.foto === "discord" ? ajustes.discordCuenta?.foto : null) || null;
// ---------- pantalla de inicio: la de elegir nick, con la cara de River Haxball y tus perfiles ----------
let logoRiver = null;
// si ya tenés nick, la pantalla de elegirlo se pasa sola. Sólo la primera vez que carga: «Cambiar nick» la muestra igual
let entroSolo = false;
function entrarSolo(vista, dialogo) {
  if (entroSolo) return;
  const campo = dialogo.querySelector("input"), ok = dialogo.querySelector('[data-hook="ok"]');
  if (!campo || !ok) return;
  entroSolo = true;
  if ((ajustes.perfiles || []).some((x) => x.id === ajustes.perfilActivo) && campo.value.trim() && !ok.disabled) ok.click();
}
function mejorarInicio() {
  const vista = document.querySelector(".choose-nickname-view");
  const dialogo = vista?.querySelector(":scope > .dialog");
  if (!dialogo) return;
  entrarSolo(vista, dialogo);
  if (!vista.querySelector(".rv-inicio")) {
    if (logoRiver === null) { try { logoRiver = ipcRenderer.sendSync("logo-river") || ""; } catch { logoRiver = ""; } }
    const cara = document.createElement("div");
    cara.className = "rv-inicio";
    cara.innerHTML = `${logoRiver ? `<img src="${logoRiver}" alt="">` : ""}<h2>River <span>Haxball</span></h2><p>Elegí con qué nick entrás a las salas.</p>`;
    vista.insertBefore(cara, dialogo);
    const h1 = dialogo.querySelector("h1");
    if (h1) h1.textContent = "Tu nick";
    const ok = dialogo.querySelector('[data-hook="ok"]');
    if (ok) ok.textContent = "Entrar";
    const campo = dialogo.querySelector("input");
    if (campo) campo.placeholder = "Tu nick";
  }
  let perfiles = vista.querySelector(".rv-inicio-perfiles");
  const lista = (ajustes.perfiles || []).filter((x) => x.nombre);
  const firma = lista.map((x) => `${x.id}:${x.nombre}:${x.avatar}:${x.foto}:${(fotoDePerfil(x) || "").length}`).join("|");
  if (!lista.length) perfiles?.remove();
  else if (!perfiles || perfiles.dataset.firma !== firma) {
    perfiles?.remove();
    perfiles = document.createElement("div");
    perfiles.className = "rv-inicio-perfiles";
    perfiles.dataset.firma = firma;
    perfiles.innerHTML = `<p>O entrá con un perfil</p><div>${lista.map((x) =>
      `<button data-perfil="${escapar(x.id)}"><i>${fotoDePerfil(x) ? `<img src="${escapar(fotoDePerfil(x))}" alt="">` : escapar(x.avatar || x.nombre.slice(0, 1).toUpperCase())}</i>${escapar(x.nombre)}</button>`).join("")}</div>`;
    perfiles.addEventListener("click", (e) => {
      const b = e.target.closest("[data-perfil]");
      if (b) ipcRenderer.invoke("perfiles", "usar", b.dataset.perfil).catch(() => {});
    });
    dialogo.after(perfiles);
  }
  if (!vista.querySelector(".rv-inicio-proximo")) {
    const caja = document.createElement("div");
    caja.className = "rv-inicio-proximo";
    caja.hidden = true;
    vista.appendChild(caja);
    pedirClub().then((c) => {
      const p = c?.proximo;
      if (!p) return;
      const falta = faltaPara(p.ts);
      caja.innerHTML = `Próximo partido <b>River vs ${escapar(p.rival || "a confirmar")}</b> ${cuandoEs(p.ts)}${falta ? ` <span class="rv-falta">${falta}</span>` : ""}`;
      caja.hidden = false;
    }).catch(() => {});
  }
}

function mejorarPartido() {
  mejorarInicio();
  mejorarSalaDeJuego();
  mejorarStats();
  colorearChat();
}

// las barritas del gráfico de ping con colores de River: las verdes (cada ping) en blanco y las rojas (paquetes
// perdidos) en el rojo de River. Haxball las pinta en su lienzo, así que se cambia el color sólo en ESE lienzo.
try {
  webFrame.executeJavaScript(`(() => {
    if (window.__riverGrafico) return;
    window.__riverGrafico = true;
    const COLORES = { "#32ff32": "#f4f4f5", "green": "#f4f4f5", "#c13535": "#e30613" };
    const original = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "fillStyle");
    const tocar = () => {
      for (const lienzo of document.querySelectorAll(".stats-view canvas")) {
        if (lienzo.__river) continue;
        lienzo.__river = true;
        const g = lienzo.getContext("2d");
        Object.defineProperty(g, "fillStyle", { configurable: true,
          get() { return original.get.call(this); },
          set(v) { original.set.call(this, COLORES[String(v).toLowerCase()] || v); } });
      }
    };
    setInterval(tocar, 1500);
  })();`);
} catch { /* sin colores nuevos: quedan los de Haxball */ }

// ---------- tema River: toda la interfaz de Haxball con los colores y letras de River Haxball ----------
// Sólo CSS (colores, bordes, letras): no se mueve ni se tapa nada, así que todo se clickea igual que siempre.
// También saca la barra de arriba de la página (HaxBall / News / Play / About / Community).
const TEMA_RIVER = `:root{--rv-negro:#16070c;--rv-fondo:#1f0b12;--rv-tarjeta:#2d111a;--rv-tarjeta2:#471a28;--rv-hover:#58202f;--rv-linea:#5f2837;
  --rv-rojo:#e30613;--rv-rojo2:#b8050f;--rv-rojo-rgb:227,6,19;--rv-sobre:#fff;--rv-blanco:#fff7f2;--rv-gris:#e0c6c8;--rv-gris2:#b9959b;--rv-verde:#23a559;--rv-ambar:#f0b232;
  --rv-letra:"Segoe UI",system-ui,-apple-system,sans-serif;--rv-titulo:"River Barlow","Segoe UI",sans-serif}
html[data-river-tema=carbon]{--rv-negro:#1a1b1f;--rv-fondo:#202126;--rv-tarjeta:#2a2b31;--rv-tarjeta2:#34353c;--rv-hover:#3d3e46;--rv-linea:#3b3c44}
html[data-river-tema=noche],html[data-river-tema=rojo]{--rv-negro:#16070c;--rv-fondo:#1f0b12;--rv-tarjeta:#2d111a;--rv-tarjeta2:#471a28;--rv-hover:#58202f;--rv-linea:#5f2837}

/* la página de afuera: sin la barra HaxBall / News / Play / About / Community, la cancha ocupa todo */
.flexCol>.header{display:none!important}
body{color:var(--rv-blanco)!important;font-family:var(--rv-letra)!important}
/* el fondo de los menús: negro, con una cancha de Haxball apenas marcada y la banda roja cruzando por el medio
   (las dos se corren con los menús para quedar en el medio de la ventana; en el partido las tapa la cancha) */
html{--rv-riel:0px}
body{background:
  url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' fill='none' stroke='%23fff' stroke-opacity='.05' stroke-width='3'%3E%3Crect x='20' y='20' width='1160' height='660' rx='8'/%3E%3Cline x1='600' y1='20' x2='600' y2='680'/%3E%3Ccircle cx='600' cy='350' r='100'/%3E%3Ccircle cx='600' cy='350' r='5' fill='%23fff' fill-opacity='.08'/%3E%3Crect x='20' y='180' width='180' height='340'/%3E%3Crect x='1000' y='180' width='180' height='340'/%3E%3Crect x='20' y='275' width='64' height='150'/%3E%3Crect x='1116' y='275' width='64' height='150'/%3E%3Cpath d='M200 290a75 75 0 0 1 0 120M1000 290a75 75 0 0 0 0 120'/%3E%3C/svg%3E") calc(50% - var(--rv-riel) / 2) 50% / min(88vw,150vh) auto no-repeat fixed,
  linear-gradient(118deg,transparent 0 44%,rgba(var(--rv-rojo-rgb),.12) 44% 56%,transparent 56%)
    calc(var(--rv-riel) / -2) 0 / calc(100% + var(--rv-riel)) 100% no-repeat fixed,
  radial-gradient(ellipse at calc(50% - var(--rv-riel) / 2) 42%,#1b1b1f 0,var(--rv-negro) 72%) fixed!important}
body>div>[class$="-view"]:not(.game-view){padding-right:var(--rv-riel)!important;box-sizing:border-box!important}
/* el logo de HaxBall de la pantalla del nick viene corrido 20px a la derecha: al medio */
.choose-nickname-view>img{left:0!important}
::selection{background:var(--rv-rojo);color:var(--rv-sobre)}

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
.connecting-view button,.disconnected-view button[data-hook=ok]{background:var(--rv-rojo)!important;font-weight:600;color:var(--rv-sobre)}
.dialog button[data-hook=join]:hover,.dialog button[data-hook=ok]:hover,.create-room-view button[data-hook=create]:hover,
.pick-stadium-view button[data-hook=pick]:hover,.kick-player-view button[data-hook=kick]:hover,
.dialog button[data-hook=play]:hover,.connecting-view button:hover{background:var(--rv-rojo2)!important}
.dialog button[data-hook=join]:disabled{background:var(--rv-tarjeta2)!important}
.room-view button[data-hook=start-btn]{background:var(--rv-verde)!important;font-weight:600}
.room-view button[data-hook=start-btn]:hover{background:#2bbf68!important}
.room-view button[data-hook=stop-btn]{background:var(--rv-rojo)!important;font-weight:600;color:var(--rv-sobre)}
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
.roomlist-view .list tbody tr.selected{background:rgba(var(--rv-rojo-rgb),.2)!important}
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
.pick-stadium-view .list>.elem.selected,.change-location-view .list>.elem.selected{background:rgba(var(--rv-rojo-rgb),.2)!important}
.pick-stadium-view .list>.elem.custom{color:var(--rv-ambar)!important}
.rv-mis-mapas{margin:0 0 12px;font-family:var(--rv-letra)}.rv-mis-mapas p{margin:0 0 6px;color:var(--rv-gris);font-size:13px}
.rv-mis-mapas>div{display:flex;flex-wrap:wrap;gap:6px;max-height:112px;overflow-y:auto}
.rv-mis-mapas button{width:auto!important;margin:0!important;padding:6px 10px!important;font-size:13px!important;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.pick-stadium-view .list,.change-location-view .list{background:var(--rv-negro);border-radius:10px}
.settings-view .tabs button{background:var(--rv-tarjeta2)!important}
.settings-view .tabs .selected{background:var(--rv-rojo)!important;color:var(--rv-sobre)}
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
.chatbox-view-contents>.autocompletebox>div.selected{background:rgba(var(--rv-rojo-rgb),.35)!important}

/* tamaño de la letra, ancho y lugar del chat (Ajustes → Chat). Sin elegir nada, queda como el de Haxball */
.chatbox-view-contents>.log>.log-contents{zoom:var(--rv-chat-letra,1)}
html[data-rv-chat-ancho] .game-view .chatbox-view{width:var(--rv-chat-ancho)!important;max-width:calc(100% - 20px)!important;flex:0 1 auto!important}
html[data-rv-chat-pos=izq] .game-view>.bottom-section{justify-content:flex-start!important}
html[data-rv-chat-pos=izq] .game-view>.bottom-section .stats-view{flex:0 0 auto!important;margin-right:8px!important}
html[data-rv-chat-pos=izq] .game-view>.bottom-section .chatbox-view{margin-left:0!important;margin-right:auto!important}
html[data-rv-chat-pos=der] .game-view>.bottom-section .chatbox-view{margin-left:auto!important;margin-right:0!important}
html[data-rv-chat-pos] .game-view>.bottom-section .bottom-spacer{display:none!important}
.game-view .chatbox-view{transition:opacity .15s}
/* el chat que se desvanece: en el partido quedan los últimos dos mensajes sueltos y con Enter aparece el de siempre */
html.rv-chat-flota .game-view:not(.showing-room-view) .chatbox-view:not(:focus-within){opacity:0;pointer-events:none;transition:none}
.rv-flota{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:3;display:flex;flex-direction:column;align-items:center;gap:6px;width:max-content;max-width:min(720px,calc(100vw - 420px));pointer-events:none;font-family:var(--rv-letra);zoom:var(--rv-chat-letra,1)}
.rv-flota p{margin:0;max-width:100%;box-sizing:border-box;padding:7px 14px 8px 12px;border-left:4px solid #8d929c;border-radius:5px;background:rgba(18,18,22,.8);color:#fff;font-size:15px;line-height:1.3;overflow-wrap:anywhere;opacity:1;transition:opacity .9s;animation:rv-flota .16s ease-out}
.rv-flota p.rojo{border-left-color:#e56e56}.rv-flota p.azul{border-left-color:#5689e5}.rv-flota p.chau{opacity:0}
@keyframes rv-flota{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){.rv-flota p{animation:none;transition:none}}
.game-view:focus-within:has(.chatbox-view:focus-within) .rv-flota,.game-view.showing-room-view .rv-flota,html:not(.rv-chat-flota) .rv-flota{display:none}
html[data-rv-chat-pos=izq] .rv-flota{left:170px;transform:none;align-items:flex-start}
html[data-rv-chat-pos=der] .rv-flota{left:auto;right:16px;transform:none;align-items:flex-end}
/* la sala en vivo, chiquita, mientras entrenás (Entrenar le hace el lugar): sólo la cancha */
.rv-chica{display:none}
html.rv-sala-chica .rv-chica{all:initial;position:fixed;inset:0;z-index:2147483600;cursor:pointer;display:block;font-family:var(--rv-letra);color:#fff}
.rv-chica span{position:absolute;left:12px;top:10px;font-size:14px;font-weight:600;text-shadow:0 1px 3px #000}
.rv-chica div{position:absolute;left:0;right:0;bottom:0;display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;padding:7px 12px;background:rgba(18,18,22,.86);font-size:14px;font-variant-numeric:tabular-nums}
.rv-chica div b{font-size:16px}.rv-chica div em{font-style:normal;text-align:right}.rv-chica div i{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rv-chica p[hidden]{display:none!important}
.rv-chica p{position:absolute;inset:0 0 34px;margin:0;display:grid;place-items:center;font-size:15px;color:#d9dbe0}
html.rv-sala-chica .game-view>.bottom-section,html.rv-sala-chica .game-view>.buttons,html.rv-sala-chica .game-view>.top-section,html.rv-sala-chica .game-state-view .bar-container,html.rv-sala-chica .rv-flota,html.rv-sala-chica .rv-repe,html.rv-sala-chica .game-view>[data-hook=popups]{display:none!important}
html.rv-chat-quieto .game-view:not(.showing-room-view) .chatbox-view:not(:hover):not(:focus-within){opacity:0;transition:opacity .7s}

/* ---------- en el partido ---------- */
.game-view>.buttons{background:var(--rv-fondo)!important;border-bottom-left-radius:12px!important}
.game-view>[data-hook=popups]{background:rgba(0,0,0,.55)!important}
.game-state-view .bar{background:var(--rv-negro)!important;border-radius:0 0 12px 12px!important;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.game-state-view .bar>.scoreboard .teamicon{border-radius:4px!important}
.game-state-view .bar{zoom:var(--rv-mar-zoom,1);text-shadow:0 1px 3px rgba(0,0,0,.65);background:color-mix(in srgb,var(--rv-negro) var(--rv-mar-fondo,100%),transparent)!important;border-color:color-mix(in srgb,rgba(255,255,255,.06) var(--rv-mar-fondo,100%),transparent)!important;box-shadow:0 6px 20px color-mix(in srgb,rgba(0,0,0,.4) var(--rv-mar-fondo,100%),transparent)!important}
.game-state-view .bar>.scoreboard::before,.game-state-view .bar>.scoreboard::after{font:700 17px/1 var(--rv-titulo);color:var(--rv-blanco);white-space:nowrap;align-self:center}
.game-state-view .bar>.scoreboard::before{content:var(--rv-mar-rojo,none);margin-right:8px}
.game-state-view .bar>.scoreboard::after{content:var(--rv-mar-azul,none);margin-left:8px}
html[data-rv-para=mio][data-rv-equipo="2"] .game-state-view .bar>.scoreboard::before{content:var(--rv-mar-azul,none)}
html[data-rv-para=mio][data-rv-equipo="2"] .game-state-view .bar>.scoreboard::after{content:var(--rv-mar-rojo,none)}
html[data-rv-marcador=izq] .game-state-view .bar-container{justify-content:flex-start!important;padding-left:14px!important;box-sizing:border-box!important}
/* a la derecha está la barra de la sala */
html[data-rv-marcador=der] .game-state-view .bar-container{justify-content:flex-end!important;padding-right:290px!important;box-sizing:border-box!important}
html[data-rv-kits=lados] .scoreboard .teamicon.red,html[data-rv-kits=mio][data-rv-equipo="1"] .scoreboard .teamicon.red,html[data-rv-kits=mio][data-rv-equipo="2"] .scoreboard .teamicon.blue{background:var(--rv-kit-rojo)!important}
html[data-rv-kits=lados] .scoreboard .teamicon.blue,html[data-rv-kits=mio][data-rv-equipo="1"] .scoreboard .teamicon.blue,html[data-rv-kits=mio][data-rv-equipo="2"] .scoreboard .teamicon.red{background:var(--rv-kit-azul)!important}
.game-state-view.restricted{background:var(--rv-fondo)!important}
.game-state-view.restricted .bar{background:none!important;box-shadow:none}
.stats-view{background:rgba(11,11,11,.55)!important;border-radius:8px;font-family:var(--rv-letra)}
.rv-avisos{position:fixed;left:50%;top:calc(16px + 40px*var(--rv-mar-zoom,1));transform:translateX(-50%);z-index:2147483001;display:flex;flex-direction:column;align-items:center;gap:8px;max-width:calc(100vw - 40px);pointer-events:none}
.rv-volumen{display:none;pointer-events:none;width:190px;padding:10px 14px;border-radius:10px;background:rgba(11,11,11,.88);color:#fff;font:600 14px var(--rv-letra);opacity:0;transition:opacity .25s}
.rv-volumen.va{display:block;opacity:1;transition:none}
.rv-volumen i{display:block;height:5px;margin-top:8px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}.rv-volumen b{display:block;height:100%;background:var(--rv-rojo)}
.sound-button-container .sound-slider{background:var(--rv-fondo)!important;border-radius:10px!important}
.sound-button-container .sound-slider-bar-bg{background:var(--rv-hover)!important}
.sound-button-container .sound-slider-bar{background:var(--rv-rojo)!important;color:var(--rv-sobre)}
.sound-button-container .sound-slider:hover .sound-slider-bar{background:#ff2a36!important}

/* ---------- repeticiones ---------- */
.replay-controls-view{background:var(--rv-negro)!important}
.replay-controls-view .timebar .barbg{background:var(--rv-tarjeta2)!important}
.replay-controls-view .timebar .bar{background:var(--rv-rojo)!important;color:var(--rv-sobre)}

/* ---------- barras y deslizadores ---------- */
.slider::-webkit-slider-thumb{background:var(--rv-rojo)!important;color:var(--rv-sobre)}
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
  if (completa === null) { try { completa = !!ipcRenderer.sendSync("completa-ya"); } catch { completa = false; } }
  document.documentElement.classList.toggle("rv-completa", completa);  // pantalla completa (F11)
}
let completa = null;
ipcRenderer.on("completa", (e, si) => { completa = !!si; ponerRiel(); avisarCompleta(); });
// al entrar en pantalla completa dentro de una sala, un cartelito dice cómo salir (la barra de River no se ve)
let avisoCompleta = false;
function avisarCompleta() {
  if (!completa) { avisoCompleta = false; return; }
  if (avisoCompleta || !enCancha) return;
  avisoCompleta = true;
  cartelito(teclaDe("completa") ? `Pantalla completa · ${teclaDe("completa")} para salir` : "Pantalla completa");
}
// el color propio de la app (color_tema.js, lo calcula main.js)
function ponerAcento() {
  const a = ajustes.acento, st = document.documentElement.style;
  for (const [k, v] of [["rojo", a?.rojo], ["rojo2", a?.rojo2], ["rojo-rgb", a?.rgb], ["sobre", a?.sobre]]) v ? st.setProperty("--rv-" + k, v) : st.removeProperty("--rv-" + k);
}
// el marcador de arriba: tamaño, lugar, fondo, nombres de los equipos y los cuadraditos como tus camisetas. Sólo estilo:
// el marcador sigue siendo el de Haxball. Con «mi equipo y el rival», los colores siguen al equipo en el que estás (data-rv-equipo).
// si el tamaño elegido no entra al lado de la barra de la sala (ventana chica, nombres largos), se achica lo justo
let marcadorPide = 1;
function entraMarcador(pide = marcadorPide) {
  marcadorPide = pide;
  const st = document.documentElement.style, bar = document.querySelector(".game-state-view .bar"), ahora = parseFloat(st.getPropertyValue("--rv-mar-zoom")) || 1, ancho = bar ? bar.getBoundingClientRect().width / ahora : 0;
  const barra = document.querySelector(".rv-barra-sala:not([hidden])"), lado = barra ? innerWidth - barra.getBoundingClientRect().left + 10 : 20;
  const libre = document.documentElement.dataset.rvMarcador === "centro" ? innerWidth - 2 * lado : innerWidth - lado - 30;
  const va = String(Math.round((ancho > 50 && libre > 200 ? Math.min(pide, Math.max(0.6, libre / ancho)) : pide) * 100) / 100);
  if (st.getPropertyValue("--rv-mar-zoom") !== va) st.setProperty("--rv-mar-zoom", va);
}
addEventListener("resize", () => entraMarcador());
function ponerMarcador() {
  const raiz = document.documentElement, st = raiz.style, c = ajustes.capa || {}, k = ajustes.kits || null;
  const num = (v, a, b, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Math.min(b, Math.max(a, Number(v))) : d);
  const nombre = (v) => String(v || "").replace(/[^\p{L}\p{N} .\-]/gu, "").trim().slice(0, 14);
  const poner = (n, v) => (v ? st.setProperty("--rv-" + n, v) : st.removeProperty("--rv-" + n));
  entraMarcador(num(c.marTam, 0.7, 1.8, 1)); poner("mar-fondo", Math.round(num(c.marFondo, 0, 1, 1) * 100) + "%");
  for (const [q, v] of [["rojo", nombre(c.marRojo)], ["azul", nombre(c.marAzul)]]) poner("mar-" + q, v ? JSON.stringify(v) : "");
  poner("kit-rojo", k?.fondoRojo); poner("kit-azul", k?.fondoAzul);
  raiz.dataset.rvMarcador = ["izq", "der"].includes(c.marPos) ? c.marPos : "centro";
  raiz.dataset.rvPara = k ? k.para : "no";  // con «mi equipo», el nombre rojo es el tuyo juegues de lo que juegues
  raiz.dataset.rvKits = k && c.marColores !== false ? k.para : "no";
}
let chatQuieto = 0, chatApagaVa;
function ponerChat() {
  const raiz = document.documentElement, c = ajustes.capa || {}, letra = Number(c.chatLetra);
  raiz.style.setProperty("--rv-chat-letra", String(letra >= 0.7 && letra <= 2 ? letra : 1));
  const ancho = { angosto: "420px", medio: "640px", ancho: "960px", todo: "100%" }[c.chatAncho];
  if (ancho) { raiz.dataset.rvChatAncho = "1"; raiz.style.setProperty("--rv-chat-ancho", ancho); } else delete raiz.dataset.rvChatAncho;
  if (["izq", "der"].includes(c.chatPos)) raiz.dataset.rvChatPos = c.chatPos; else delete raiz.dataset.rvChatPos;
  raiz.classList.toggle("rv-chat-flota", c.chatFlota !== false);
  const apaga = `${c.chatFlota}|${c.chatApaga}`;
  if (chatApagaVa !== apaga) { chatApagaVa = apaga; moverChat(); }  // esto corre seguido: no hay que reiniciar la cuenta cada vez
}
// el chat que se esconde solo: vuelve con cada mensaje, al escribir o con el mouse encima
function moverChat() {
  clearTimeout(chatQuieto); document.documentElement.classList.remove("rv-chat-quieto");
  const seg = ajustes.capa?.chatFlota === false ? Number(ajustes.capa?.chatApaga) : 0;
  if (seg >= 1 && seg <= 60) chatQuieto = setTimeout(() => document.documentElement.classList.add("rv-chat-quieto"), seg * 1000);
}
function ponerTema() {
  if (!document.head) return;
  document.documentElement.dataset.riverTema = ajustes.tema || "noche";
  const limites = ajustes.limitesSala === "tarjetas" ? "tarjetas" : "clasico";
  if (document.documentElement.dataset.rvLimites !== limites) document.documentElement.dataset.rvLimites = limites;
  ponerAcento(); ponerMarcador(); ponerChat();
  ponerRiel();
  if (cssTemprano || document.getElementById("river-hax-tema")) return;  // ya entró antes de que cargue la página
  const s = document.createElement("style");
  s.id = "river-hax-tema";
  s.textContent = [cssFuentes(), TEMA_RIVER, SALAS_CSS, SALA_CSS, SALA_CSS_2, ESTILO_CSS].join("\n");
  document.head.appendChild(s);
}

function ponerEstilos() {
  ponerSinAnuncios();
  ponerTema();
  if (document.getElementById("river-hax-estilos") || !document.head) return;
  const s = document.createElement("style");
  s.id = "river-hax-estilos";
  s.textContent = `
    .river-vos{display:inline-block;margin-left:6px;padding:0 5px;border-radius:3px;background:var(--rv-rojo,#e30613);color:var(--rv-sobre,#fff);
      font:700 10px/15px Arial,sans-serif;letter-spacing:.4px;vertical-align:1px;pointer-events:none;user-select:none}
    .river-yo{box-shadow:inset 3px 0 0 var(--rv-rojo,#e30613)}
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

// si la capa dice qué jugador soy, manda eso: por el nick, a otro que juega con el mismo también le ponía VOS
function soyYo(celda, nick) {
  const id = celda.closest("[data-rv-id]")?.dataset.rvId, yo = document.documentElement.dataset.rvYo;
  return id != null && yo != null && Number(yo) >= 0 ? id === yo : textoPropio(celda) === nick;
}
function marcarYo() {
  const nick = miNick();
  if (!nick) return;
  const listas = listasDeLaSala();
  if (!listas.length) return;
  let equipo = null;
  for (const lista of listas) {
    for (const celda of celdasDeNombre(lista)) {
      if (textoPropio(celda) !== nick || !soyYo(celda, nick)) {
        const vos = celda.querySelector(":scope > .river-vos");
        if (vos) { vos.remove(); celda.closest(".river-yo")?.classList.remove("river-yo"); }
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

// el código de la sala (parches_juego.js, «enlace»)
let codigoAvisado = "", enPartido = null;
function mirarInicio() {  // arrancó un partido (no cuenta el que ya estaba cuando entraste)
  const va = !!document.querySelector(".game-state-view:not([hidden])");
  if (va && enPartido === false) avisar({ tipo: "empezo", equipo: miEquipo });
  enPartido = va;
}
function mirarCodigo() {
  webFrame.executeJavaScript("window.__rvSala||null").then((s) => {
    const firma = s ? `${s.c}|${s.p}` : "";
    if (!enSala || !s || firma === codigoAvisado) return;
    codigoAvisado = firma; avisar({ tipo: "codigo", codigo: s.c, conClave: s.p });
  }).catch(() => {});
}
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
    mirarCodigo(); mirarInicio();
    // los fuegos: una sola vez por sala (al entrar), nunca al abrir o cerrar el menú
    if (!festejoHecho) {
      festejoHecho = true;
      festejar("bienvenida");
    }
    return;
  }
  if (!enSala) return;
  if (!sinSalaDesde) { marcador = null; olvidarJugada(); }  // el marcador y la jugada son de esa sala: en la próxima se empieza de cero
  // sólo cuenta como que saliste si no queda nada de la sala por 3 segundos seguidos
  if (!sinSalaDesde) { sinSalaDesde = Date.now(); setTimeout(programar, 3100); return; }
  if (Date.now() - sinSalaDesde < 3000) return;
  enSala = false;
  festejoHecho = false;
  sinSalaDesde = 0;
  nombreAvisado = "";
  avisar({ tipo: "salir" }); llevarRecs();
  codigoAvisado = ""; enPartido = null; webFrame.executeJavaScript("window.__rvSala=null;0").catch(() => {});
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
    // un gol es uno más de un lado y nada del otro: cualquier otro salto es que cambió el partido
    const deQuien = m.rojo === marcador.rojo + 1 && m.azul === marcador.azul ? "rojo" : m.azul === marcador.azul + 1 && m.rojo === marcador.rojo ? "azul" : null;
    if (deQuien) avisar({ tipo: "gol", equipo: deQuien, nuestro: miEquipo === deQuien });
    if (deQuien && deQuien === miEquipo) festejar("gol");
    if (deQuien) { repeticionGol(); clipDelGol(deQuien === miEquipo); }
  }
  marcador = m;
}


// ---------- herramientas de la sala: controles en español, Shift para admin/kick/ban, salir, barra y repetición ----------
// Todo usa los botones y diálogos de Haxball por detrás (los nombres salen de su código), así nada se rompe.
const TEXTOS_HERRAMIENTAS = { auto: "Auto", rand: "Aleatorio", lock: "Bloquear", unlock: "Desbloquear", reset: "Reiniciar",
  pause: "Pausar", resume: "Seguir", unpause: "Seguir", pick: "Elegir", "start game": "Empezar", "stop game": "Detener" };
function traducirBoton(b) {
  const t = [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").trim().toLowerCase();
  if (TEXTOS_HERRAMIENTAS[t]) ponerTextoBoton(b, TEXTOS_HERRAMIENTAS[t]);
}
function mejorarHerramientas() {
  for (const b of document.querySelectorAll('.room-view .tools button, .room-view .controls button, .room-view [data-hook="stadium-pick"]')) traducirBoton(b);
  if (document.documentElement.classList.contains("rv-shift")) ponerAccionesJugadores();
}

// Shift en el lobby: al lado de cada jugador, dar/sacar admin, kick y ban (como en el menú de Haxball, sin abrirlo)
const esperarA = (f, ms = 900) => new Promise((listo) => {
  const t0 = performance.now();
  const mirar = () => { const x = f(); if (x || performance.now() - t0 > ms) return listo(x || null); requestAnimationFrame(mirar); };
  mirar();
});
async function accionJugador(item, accion) {
  const raiz = document.documentElement;
  raiz.classList.add("rv-auto");
  try {
    item.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const menu = await esperarA(() => [...document.querySelectorAll(".dialog")].find((d) => d.querySelector('[data-hook="admin"]') && d.querySelector('[data-hook="kick"]')));
    if (!menu) return notaEnElChat("Para eso tenés que ser admin de la sala.");
    if (accion === "admin") { menu.querySelector('[data-hook="admin"]').click(); menu.querySelector('[data-hook="close"]')?.click(); return; }
    menu.querySelector('[data-hook="kick"]').click();
    const kick = await esperarA(() => document.querySelector(".kick-player-view"));
    if (!kick) return;
    if (accion === "ban" && !/yes|s[ií]/i.test(kick.querySelector('[data-hook="ban-text"]')?.textContent || "")) kick.querySelector('[data-hook="ban-btn"]').click();
    kick.querySelector('[data-hook="kick"]').click();
  } catch { /* que nunca rompa el juego */ }
  finally { setTimeout(() => raiz.classList.remove("rv-auto"), 60); }
}
function ponerAccionesJugadores() {
  for (const item of document.querySelectorAll(".room-view .player-list-item")) {
    let caja = item.querySelector(":scope > .rv-acciones");
    if (!caja) {
      caja = document.createElement("span"); caja.className = "rv-acciones";
      for (const [cual, simbolo, titulo] of [["admin", "★", "Dar o sacar admin"], ["kick", "🔨", "Kick"], ["ban", "⊘", "Ban"]]) {
        const b = document.createElement("button"); b.className = "rv-" + cual; b.textContent = simbolo; b.title = titulo; b.tabIndex = -1;
        b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); accionJugador(item, cual); });
        b.addEventListener("mousedown", (e) => e.stopPropagation());
        caja.appendChild(b);
      }
      item.appendChild(caja);
    }
    const admin = caja.querySelector(".rv-admin"), estrella = item.classList.contains("admin") ? "★" : "☆";
    if (admin.textContent !== estrella) admin.textContent = estrella;
    const yo = item.classList.contains("river-yo");
    caja.querySelector(".rv-kick").hidden = yo; caja.querySelector(".rv-ban").hidden = yo;
  }
}
const sinShift = () => document.documentElement.classList.remove("rv-shift");
document.addEventListener("keydown", (e) => {
  if (e.key !== "Shift" || document.documentElement.classList.contains("rv-shift") || !document.querySelector(".room-view")) return;
  document.documentElement.classList.add("rv-shift");
  try { ponerAccionesJugadores(); } catch { /* nada */ }
}, true);
document.addEventListener("keyup", (e) => { if (e.key === "Shift") sinShift(); }, true);
addEventListener("blur", sinShift);

// Salir: el cartel de Haxball en español, con «No volver a preguntar»; con la opción prendida, sale directo
function revisarSalir() {
  const d = document.querySelector(".leave-room-view");
  if (!d || d.dataset.rv) return;
  d.dataset.rv = "1";
  if (ajustes.salirSinConfirmar) { d.querySelector('[data-hook="leave"]')?.click(); return; }
  const h1 = d.querySelector("h1"), p = d.querySelector("p");
  if (h1) h1.textContent = "¿Salir de la sala?";
  if (p) p.textContent = "Vas a salir de la sala en la que estás.";
  const cancelar = d.querySelector('[data-hook="cancel"]'), salir = d.querySelector('[data-hook="leave"]');
  if (cancelar) ponerTextoBoton(cancelar, "Cancelar");
  if (salir) ponerTextoBoton(salir, "Salir");
  const caja = document.createElement("label"); caja.className = "rv-no-preguntar";
  caja.innerHTML = '<input type="checkbox"> No volver a preguntar (se cambia en Ajustes → General)';
  caja.querySelector("input").addEventListener("change", (e) => guardarAjuste({ salirSinConfirmar: e.target.checked }));
  (d.querySelector(".buttons") || d).before(caja);
}

// la barra de la sala, arriba a la derecha (sirve sobre todo en pantalla completa, donde la barra de River se esconde)
const ICONOS_BARRA = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  rec: '<circle cx="12" cy="12" r="6"/>',
  clip: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  rapido: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  entrenar: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v4l3.5 2.5M12 7.5 8.5 10l1.3 4h4.4l1.3-4"/>',
  perfiles: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0115 0"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
};
function barraSala() {
  const juego = document.querySelector(".game-view");
  let barra = document.querySelector(".rv-barra-sala");
  if (!juego) { if (barra) barra.hidden = true; return; }
  if (!barra) {
    barra = document.createElement("div"); barra.className = "rv-barra-sala";
    const botones = [
      ["menu", "Menú de la sala (Esc)", () => document.querySelector('.game-view [data-hook="menu"]')?.click()],
      ["rec", "Grabar la rec", () => document.querySelector('.room-view [data-hook="rec-btn"]')?.click()],
      ["clip", "Clip de los últimos 30 s", () => ipcRenderer.send("atajo", "clip")],
      ["rapido", "Ajustes rápidos", () => ajustesRapidos()],
      ["entrenar", "Entrenar", () => ipcRenderer.invoke("entrenar", "solo").catch(() => {})],
      ["perfiles", "Perfiles", () => ipcRenderer.send("abrir-panel-juego", "perfiles")],
      ["ajustes", "Ajustes", () => ipcRenderer.send("abrir-panel-juego", "ajustes")],
    ];
    for (const [id, titulo, hacer] of botones) {
      const b = document.createElement("button"); b.dataset.id = id; b.dataset.t = titulo; b.setAttribute("aria-label", titulo); b.tabIndex = -1;
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICONOS_BARRA[id]}</svg>`;
      b.addEventListener("click", (e) => { e.preventDefault(); hacer(); b.blur(); });
      barra.appendChild(b);
    }
  }
  const lugar = document.querySelector(".game-view > .buttons");
  if (!lugar) return barra.remove();
  if (barra.parentElement !== lugar) lugar.appendChild(barra);
  const bClip = barra.querySelector('[data-id="clip"]'), tClip = `Clip de los últimos ${clipSeg()} s` + (teclaDe("clip") ? ` (${teclaDe("clip")})` : "");
  if (bClip.dataset.t !== tClip) { bClip.dataset.t = tClip; bClip.setAttribute("aria-label", tClip); }
  barra.hidden = ajustes.barraSala === false;
  lugar.classList.toggle("rv-con-barra", !barra.hidden);
  const rec = document.querySelector('.room-view [data-hook="rec-btn"]');
  barra.querySelector('[data-id="rec"]').classList.toggle("grabando", !!rec && /stop|parar|detener/i.test(rec.textContent || "") || !!rec?.classList.contains("active"));
}

// repetición del gol: se guardan los últimos 5 segundos de la cancha en chiquito (20 por segundo) y, con cada gol,
// se pasan en una ventanita arriba a la derecha. Usa poca memoria (100 cuadros chicos que se reciclan).
const REPE = { vez: 0, cuadros: [], prox: 0, lleno: 0, jugando: false, tomar: null };
function tomarCuadroRepe() {
  if (REPE.jugando || capaGraba || ajustes.repeticionGol === false) return;
  const cancha = canchaDelJuego();
  if (!cancha || !cancha.width || !document.querySelector(".game-view")) { REPE.lleno = 0; return; }
  const w = 400, h = Math.round(400 * cancha.height / cancha.width) || 225;
  let c = REPE.cuadros[REPE.prox];
  if (!c) { c = document.createElement("canvas"); REPE.cuadros[REPE.prox] = c; }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  try { c.getContext("2d").drawImage(cancha, 0, 0, w, h); } catch { return; }
  REPE.prox = (REPE.prox + 1) % 100; REPE.lleno = Math.min(100, REPE.lleno + 1);
}
REPE.tomar = setInterval(tomarCuadroRepe, 50);
function repeticionGol() {
  if (ajustes.repeticionGol === false || REPE.jugando) return;
  const vez = REPE.vez;
  if (capaGraba) { setTimeout(() => repeticionDeLaCapa(vez), 600); return; }
  setTimeout(() => {  // un poquito después, para que entre la pelota adentro del arco
    if (REPE.lleno < 20 || vez !== REPE.vez) return;
    const orden = [];
    for (let i = REPE.lleno; i > 0; i--) orden.push(REPE.cuadros[(REPE.prox - i + 100) % 100]);
    REPE.jugando = true;
    const caja = document.createElement("div"); caja.className = "rv-repe";
    const lienzo = document.createElement("canvas"); lienzo.width = orden[0].width; lienzo.height = orden[0].height;
    caja.append(lienzo); caja.insertAdjacentHTML("beforeend", "<b>REPETICIÓN</b><i></i>");
    document.body.appendChild(caja);
    const g = lienzo.getContext("2d"), barra = caja.querySelector("i");
    let k = 0;
    const paso = setInterval(() => {
      if (vez !== REPE.vez) return clearInterval(paso);
      if (k >= orden.length) {
        clearInterval(paso); caja.classList.add("sale");
        setTimeout(() => { caja.remove(); REPE.jugando = false; REPE.lleno = 0; }, 320);
        return;
      }
      g.drawImage(orden[k], 0, 0); barra.style.width = `${((k + 1) / orden.length) * 100}%`; k++;
    }, 50);
  }, 600);
}

// saliste de la sala: la repetición que estaba andando se va y no queda nada guardado de ese partido
function olvidarJugada() {
  REPE.vez++; REPE.lleno = 0;
  document.querySelectorAll(".rv-repe").forEach((x) => x.remove()); REPE.jugando = false;
  pedirCapa("window.__RC&&window.__RC.olvidar();0").catch(() => {});
}
async function repeticionDeLaCapa(vez) {
  if (REPE.jugando || !document.body || vez !== REPE.vez) return;
  REPE.jugando = true;
  const caja = document.createElement("div"); caja.className = "rv-repe";
  caja.innerHTML = '<canvas width="480" height="270"></canvas><b>REPETICIÓN</b><i></i>';
  document.body.appendChild(caja);
  const barra = caja.querySelector("i");
  barra.style.transition = "width 5s linear";
  requestAnimationFrame(() => { barra.style.width = "100%"; });
  try { if (!await pedirCapa('window.__RC.repetir(".rv-repe canvas",5)')) { caja.remove(); if (vez === REPE.vez) REPE.jugando = false; return; } } catch { /* se saca igual */ }
  if (vez !== REPE.vez) return caja.remove();
  caja.classList.add("sale");
  setTimeout(() => { caja.remove(); REPE.jugando = false; }, 320);
}

// ---------- vigilar la pantalla (Haxball la cambia todo el tiempo) ----------
let pendiente = false;
function revisar() {
  pendiente = false;
  try { ponerEstilos(); revisarSala(); marcarYo(); revisarGoles(); esconderSilenciados(); } catch { /* que nunca rompa el juego */ }
  try { mejorarSalas(); } catch { /* la lista de Haxball queda como viene */ }
  try { mejorarPartido(); } catch { /* la sala de Haxball queda como viene */ }
  try { misMapasEnHaxball(); } catch { /* la ventana de elegir estadio queda como viene */ }
  try { mejorarHerramientas(); revisarSalir(); barraSala(); } catch { /* quedan los de Haxball */ }
  try { if (document.querySelector(".game-view, .roomlist-view")) pedirFotos(); } catch { /* sin fotos */ }
  try { vigilarChat(); } catch { /* sin chat */ }
  try { avisarCancha(); } catch { /* la barra queda como está */ }
}
// le dice a la app si estás dentro de una sala o en los menús (en pantalla completa la barra sólo se va en la sala).
// Sólo avisa el marco donde está Haxball de verdad: los otros no tienen sus pantallas.
let enCancha = null, enLista = false, pidiendo = false, nickDesde = 0;
function avisarCancha() {
  const lista = !!document.querySelector(".roomlist-view");
  // Haxball necesita algo de vos (contraseña, nick, un aviso): el cartel de «Entrando a la sala» se corre
  const pide = !!document.querySelector(".room-password-view,.disconnected-view,.simple-dialog-view,.create-room-view,iframe[src*='recaptcha']") || (!!document.querySelector(".choose-nickname-view") && performance.now() - (nickDesde ||= performance.now()) > 900);
  if (!document.querySelector(".choose-nickname-view")) nickDesde = 0; else if (!pide) setTimeout(programar, 950);
  if (pide !== pidiendo) { pidiendo = pide; if (pide) avisar({ tipo: "pide" }); }
  if (lista !== enLista) { enLista = lista; if (lista) avisar({ tipo: "lista" }); }  // la interfaz decide si pone la suya encima
  if (!document.querySelector('body>div>[class$="-view"], .game-view, .roomlist-view')) return;
  const si = !!document.querySelector(".game-view");
  if (si === enCancha) return;
  enCancha = si;
  ipcRenderer.send("en-cancha", si);
  if (completa) avisarCompleta();
}
function programar() {
  if (pendiente) return;
  pendiente = true;
  setTimeout(revisar, 200);
}

// ---------- fotos en la cancha: la tuya y las de los del club que la compartieron (/foto en Discord) ----------
// Haxball pinta cada jugador con un dibujo de 64×64 (la camiseta y las 2 letras del avatar) y abajo su nombre en otro
// de 160×34; los dos se crean juntos para cada jugador. Acá se los junta y, si ese nombre tiene foto, al pintar el
// jugador se usa la camiseta con la foto en el medio (queda un aro con los colores del equipo). Sólo cambia lo que se
// ve en TU pantalla: la sala, la física y lo que ven los demás siguen igual.
try {
  webFrame.executeJavaScript(`(() => {
    if (window.__riverFotos) return;
    const fotos = new Map();
    let version = 0, miNombre = "";
    window.__riverFotos = (mapa, nombreMio) => {
      fotos.clear();
      miNombre = nombreMio || "";
      for (const [nombre, url] of Object.entries(mapa || {})) {
        const img = new Image();
        img.onload = () => { version++; };
        img.src = url;
        fotos.set(nombre, img);
      }
      version++;
    };
    const getContext = HTMLCanvasElement.prototype.getContext;
    let avatarSinNombre = null;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
      const ctx = getContext.call(this, tipo, ...resto);
      if (tipo === "2d" && ctx && !this.__rvVisto) {
        this.__rvVisto = true;
        if (this.width === 64 && this.height === 64) avatarSinNombre = this;
        else if (this.width === 160 && this.height === 34 && avatarSinNombre) { avatarSinNombre.__rvNombre = this; avatarSinNombre = null; }
      }
      return ctx;
    };
    const P = CanvasRenderingContext2D.prototype;
    const fillText = P.fillText, createPattern = P.createPattern, drawImage = P.drawImage;
    P.fillText = function (texto, ...resto) {
      const c = this.canvas;
      if (c && c.width === 160 && c.height === 34) c.__rvTexto = String(texto);
      return fillText.call(this, texto, ...resto);
    };
    const patrones = new WeakMap();
    P.createPattern = function (img, rep) {
      const patron = createPattern.call(this, img, rep);
      if (img && img.__rvNombre && patron) {
        // una copia de la camiseta tal como la dibujó Haxball, para armar la versión con foto
        const base = document.createElement("canvas");
        base.width = base.height = 64;
        drawImage.call(base.getContext("2d"), img, 0, 0);
        patrones.set(patron, { avatar: img, base });
      }
      return patron;
    };
    function conFoto(dato, patronHaxball) {
      const nombre = dato.avatar.__rvNombre && dato.avatar.__rvNombre.__rvTexto;
      const foto = nombre && fotos.get(nombre);
      if (!foto || !foto.complete || !foto.naturalWidth) return null;
      // otro que juega con mi mismo nick no soy yo (capa_sala.js marca cuál es mi jugador)
      if (nombre === miNombre && window.__rvMios && Number(document.documentElement.dataset.rvYo) >= 0 && !window.__rvMios.has(dato.avatar)) return null;
      if (dato.hecho && dato.version === version) return dato.hecho;
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      drawImage.call(g, dato.base, 0, 0);
      g.save();
      // alrededor queda un aro con el color del equipo, para saber de qué lado está (el borde negro de Haxball tapa una parte)
      g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.closePath(); g.clip();
      const lado = Math.min(foto.naturalWidth, foto.naturalHeight);
      drawImage.call(g, foto, (foto.naturalWidth - lado) / 2, (foto.naturalHeight - lado) / 2, lado, lado, 6, 6, 52, 52);
      g.restore();
      dato.hecho = createPattern.call(g, c, "no-repeat");
      dato.version = version; dato.lienzo = c;
      return dato.hecho;
    }
    // el dibujo por la placa (motor/lienzo_gl.js) no pasa por el Canvas 2D: pregunta acá si esa camiseta va con foto
    window.__rvFoto = (patron) => { const dato = fotos.size ? patrones.get(patron) : null; return dato && conFoto(dato, patron) ? dato.lienzo : null; };
    const relleno = Object.getOwnPropertyDescriptor(P, "fillStyle");
    Object.defineProperty(P, "fillStyle", { configurable: true, enumerable: relleno.enumerable,
      get() { return relleno.get.call(this); },
      set(v) {
        if (v && typeof v === "object" && fotos.size) {
          const dato = patrones.get(v);
          if (dato) { const otro = conFoto(dato, v); if (otro) v = otro; }
        }
        relleno.set.call(this, v);
      } });
  })();`);
} catch { /* sin fotos: Haxball pinta como siempre */ }
let fotosJugadores = {}, fotosPedidas = 0;
function pedirFotos(ya) {
  if (!ya && Date.now() - fotosPedidas < 10 * 60 * 1000) return;
  fotosPedidas = Date.now();
  ipcRenderer.invoke("fotos-cancha").then((f) => {
    const mapa = { ...(f?.club || {}) };
    const yo = miNick();
    if (f?.mia && yo) mapa[yo] = f.mia;
    fotosJugadores = mapa;
    webFrame.executeJavaScript(`window.__riverFotos && window.__riverFotos(${JSON.stringify(mapa)}, ${JSON.stringify(yo || "")})`).catch(() => {});
  }).catch(() => {});
}

// ---------- el estilo de River, ANTES de que Haxball dibuje nada ----------
// Si se pone cuando la página ya cargó, se alcanza a ver medio segundo el Haxball de siempre. Con insertCSS entra
// con la página misma (este archivo corre antes que Haxball, en cada marco).
let cssTemprano = false;

// ---------- el estilo Noche adentro de Haxball: las mismas placas, luces y botones que el resto de la app ----------
const ESTILO_CSS = `
:root{--rv-placa:linear-gradient(180deg,color-mix(in srgb,var(--rv-tarjeta2) 78%,var(--rv-tarjeta)),var(--rv-tarjeta) 58%);--rv-boton:linear-gradient(180deg,#7a2c3e,#551d2b);
  --rv-acento:linear-gradient(180deg,color-mix(in srgb,var(--rv-rojo) 84%,#fff),color-mix(in srgb,var(--rv-rojo) 84%,#000));
  --rv-som-boton:inset 0 1px 0 rgba(255,255,255,.18),0 4px 10px rgba(0,0,0,.4);--rv-som-acento:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -2px 0 rgba(0,0,0,.22),0 10px 22px -8px rgba(var(--rv-rojo-rgb),.6)}
html[data-river-tema=carbon]{--rv-boton:linear-gradient(180deg,#50525c,#3a3c45)}
body{background:radial-gradient(1000px 460px at 72% -12%,rgba(var(--rv-rojo-rgb),.3),transparent 70%) fixed,radial-gradient(700px 420px at 8% 108%,rgba(var(--rv-rojo-rgb),.16),transparent 70%) fixed,var(--rv-negro)!important}
.dialog,.room-view>.container,html[data-river-tema=rojo] .dialog,html[data-river-tema=rojo] .room-view>.container{border:0!important;border-radius:18px!important;
  background:radial-gradient(640px 260px at 82% -14%,rgba(var(--rv-rojo-rgb),.26),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--rv-tarjeta) 88%,var(--rv-tarjeta2)),var(--rv-fondo) 42%)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 34px 80px -10px rgba(0,0,0,.8)!important}
.game-view .room-view>.container{background:radial-gradient(640px 260px at 82% -14%,rgba(var(--rv-rojo-rgb),.24),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--rv-tarjeta) 95%,transparent),color-mix(in srgb,var(--rv-fondo) 95%,transparent) 42%)!important}
.dialog>h1::before,.room-view>.container>h1::before{display:none!important}
.dialog>h1{border-bottom-color:transparent!important}
.dialog button:not(.rv-pest button),.room-view button,.room-view>.container button,.disconnected-view button,.dialog .file-btn label,.room-view>.container .file-btn label,.chatbox-view-contents>.input button,.replay-controls-view button{
  background:var(--rv-boton)!important;box-shadow:var(--rv-som-boton)!important;border:0!important;transition:transform .14s cubic-bezier(.2,.8,.3,1),filter .14s!important}
.dialog button:hover:not(:disabled),.room-view button:hover:not(:disabled),.disconnected-view button:hover,.dialog .file-btn label:hover,.chatbox-view-contents>.input button:hover,.replay-controls-view button:hover{background:var(--rv-boton)!important;filter:brightness(1.14)}
.dialog button:active:not(:disabled),.room-view button:active:not(:disabled){transform:translateY(1px) scale(.98)}
.dialog button[data-hook=join]:not(:disabled),.dialog button[data-hook=ok],.dialog button[data-hook=play],.create-room-view button[data-hook=create],.pick-stadium-view button[data-hook=pick],.kick-player-view button[data-hook=kick],
.connecting-view button,.disconnected-view button[data-hook=ok],.room-view button[data-hook=stop-btn]:not(:disabled),.rv-pegar button{background:var(--rv-acento)!important;box-shadow:var(--rv-som-acento)!important;color:var(--rv-sobre)!important}
.dialog button[data-hook=join]:hover:not(:disabled),.dialog button[data-hook=ok]:hover,.create-room-view button[data-hook=create]:hover,.pick-stadium-view button[data-hook=pick]:hover,.room-view button[data-hook=stop-btn]:hover:not(:disabled),.rv-pegar button:hover{background:var(--rv-acento)!important}
.room-view button[data-hook=start-btn]:not(:disabled),.room-view button[data-hook=start-btn]:hover:not(:disabled){background:linear-gradient(180deg,#3cc173,#178243)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 10px 22px -8px rgba(35,165,89,.7)!important}
/* las pestañas y los iconos sueltos no son botones con relieve */
.dialog .rv-pestanas button,.rv-noticias .rv-pest button,.dialog .rv-estrella,.rv-acciones button{box-shadow:none!important;background:none!important}
.dialog .rv-pestanas button{padding:8px 15px!important;border:0!important;margin:0 0 8px!important;border-radius:999px!important;font:600 14.5px/1.2 var(--rv-letra)!important;color:var(--rv-blanco)!important}
.dialog .rv-pestanas button:hover{background:color-mix(in srgb,var(--rv-blanco) 11%,transparent)!important}
.dialog .rv-pestanas button[aria-selected=true]{background:linear-gradient(180deg,#fff,#dcd7d2)!important;color:#17151a!important}
.rv-pestanas{border-bottom:0!important}
.dialog input:not([type=range]):not([type=checkbox]),.room-view>.container input:not([type=range]),.dialog select,.room-view>.container select{background-color:color-mix(in srgb,var(--rv-negro) 72%,var(--rv-tarjeta))!important;box-shadow:inset 0 2px 5px rgba(0,0,0,.24)}
/* la lista y la sala */
.roomlist-view .list tbody tr:hover{background:color-mix(in srgb,var(--rv-blanco) 9%,transparent)!important}
.roomlist-view .list table.header{background:none!important}
.room-view>.container>.teams .player-list-view .list{border:0;border-radius:13px;background:color-mix(in srgb,var(--rv-negro) 62%,transparent)!important;box-shadow:inset 0 2px 8px rgba(0,0,0,.35)}
.room-view .player-list-item{border-radius:9px!important;background:var(--rv-placa)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)!important}
.room-view .t-red .player-list-item{box-shadow:inset 4px 0 0 #e56e56,inset 0 1px 0 rgba(255,255,255,.1)!important}
.room-view .t-blue .player-list-item{box-shadow:inset 4px 0 0 #5689e5,inset 0 1px 0 rgba(255,255,255,.1)!important}
.room-view .player-list-item.river-yo{background:linear-gradient(90deg,rgba(var(--rv-rojo-rgb),.34),rgba(var(--rv-rojo-rgb),.12))!important}
.room-view .player-list-view>.buttons [data-hook=join-btn]{border-radius:11px!important}
.room-view>.container>.teams .player-list-view.t-red button[data-hook=join-btn],.room-view>.container>.teams .player-list-view.t-red button[data-hook=join-btn]:hover{background:linear-gradient(180deg,#a9483a,#6d2a21)!important;color:#fff!important}
.room-view>.container>.teams .player-list-view.t-blue button[data-hook=join-btn],.room-view>.container>.teams .player-list-view.t-blue button[data-hook=join-btn]:hover{background:linear-gradient(180deg,#3d66b4,#223f78)!important;color:#fff!important}
.rv-costado>*,.rv-noticias{border:0!important;border-radius:18px!important}
/* la barrita de la sala */
.rv-barra-sala{padding:4px;border-radius:13px;background:linear-gradient(180deg,color-mix(in srgb,var(--rv-tarjeta2) 92%,transparent),color-mix(in srgb,var(--rv-fondo) 92%,transparent));box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 24px rgba(0,0,0,.5)}
.rv-barra-sala button{background:none!important;box-shadow:none!important}
.rv-barra-sala button:hover,.rv-barra-sala button.on{background:color-mix(in srgb,var(--rv-blanco) 15%,transparent)!important}
`;
try {
  const carbon = ajustes.tema === "carbon"
    ? ":root{--rv-negro:#1a1b1f;--rv-fondo:#202126;--rv-tarjeta:#2a2b31;--rv-tarjeta2:#34353c;--rv-hover:#3d3e46;--rv-linea:#3b3c44}" : "";
  const ac = ajustes.acento;
  const acentoTemprano = ac ? `:root{--rv-rojo:${ac.rojo};--rv-rojo2:${ac.rojo2};--rv-rojo-rgb:${ac.rgb};--rv-sobre:${ac.sobre}}` : "";
  let rielInicial = 0;
  try { rielInicial = Number(ipcRenderer.sendSync("riel-ya")) || 0; } catch { /* sin barra */ }
  webFrame.insertCSS([cssFuentes(), TEMA_RIVER, SALAS_CSS, SALA_CSS, SALA_CSS_2, ESTILO_CSS, carbon, acentoTemprano, `html{--rv-riel:${rielInicial}px}`].join("\n"),
    { cssOrigin: "author" });
  cssTemprano = true;
} catch { /* queda el <style> de siempre (ponerTema) */ }

function arrancar() {
  if (!document.body) return setTimeout(arrancar, 300);
  // por las dudas: si el estilo temprano no entró (alguna versión de Electron), va el <style> de siempre
  if (cssTemprano && !getComputedStyle(document.documentElement).getPropertyValue("--rv-negro").trim()) cssTemprano = false;
  new MutationObserver((cambios) => {
    // una pantalla nueva de Haxball (lista de salas, sala, nick…): se arregla en el acto, antes de que se dibuje,
    // así no se ve ni un cuadro sin lo de River. Lo demás (chat, ping) espera un poquito, como siempre.
    const pantalla = cambios.some((c) => [...c.addedNodes].some((n) => n.nodeType === 1 && /-view\b|\bdialog\b/.test(n.className || "")));
    if (pantalla) revisar(); else programar();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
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
  if (/^[!/]ss$/i.test(t)) {  // no se manda a la sala: acomoda todo para la captura (main.js, armarSS)
    e.preventDefault();
    e.stopImmediatePropagation();
    campo.value = ""; campo.blur();
    notaEnElChat("Acomodo la pantalla para la SS…");
    avisar({ tipo: "ss" });
    return;
  }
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

// ---------- !ss: la sala con el cartel de tu nick abierto, como lo piden las ligas ----------
// Es lo mismo que abrir el menú y hacer clic derecho en tu nick: no cambia nada de lo que se ve.
ipcRenderer.on("nota-chat", (e, t) => { if (document.querySelector(".game-view")) notaEnElChat(String(t)); });
ipcRenderer.on("ss", async (e, si) => {
  if (!document.querySelector(".game-view")) return;
  const cartel = () => document.querySelector('[data-hook="admin"]')?.closest(".dialog");
  if (!si) { cartel()?.querySelector('[data-hook="close"]')?.click(); return; }
  if (cartel()) return;
  if (!document.querySelector(".room-view")) { tocar("menu"); await dormir(150); }
  marcarYo();
  const nick = miNick();
  const fila = document.querySelector(".room-view .player-list-item.river-yo")
    || [...document.querySelectorAll(".room-view .player-list-item")].find((f) => textoPropio(f.querySelector('[data-hook="name"]') || f) === nick);
  if (!fila) return notaEnElChat("No encontré tu nick en la lista: hacele clic derecho vos.");
  fila.scrollIntoView({ block: "nearest" });
  fila.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
});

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
// manda un mensaje como si lo escribieras; si estabas escribiendo otro, queda como estaba
function mandarAlChat(texto) {
  const campo = document.querySelector('.game-view [class*="chatbox"] [data-hook="input"]');
  if (!campo || !texto) return false;
  const antes = campo.value;
  campo.value = texto;
  // el Enter del chat de Haxball (no tiene botón de mandar); pasa por los atajos y /silenciar como si lo escribieras
  campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, cancelable: true }));
  if (campo.value) campo.focus({ preventScroll: true });  // si no salió, queda escrito y lo mandás con Enter
  else campo.value = antes;
  return true;
}
document.addEventListener("dblclick", (e) => mandarPing(e.target.closest?.(".stats-view")), true);
function mandarPing(vista) {
  if (!vista) return;
  const dato = (hook) => vista.querySelector(`[data-hook="${hook}"]`)?.textContent.trim();
  const ping = dato("ping"), max = dato("max-ping"), fps = dato("fps"), perdidos = paquetesPerdidos(vista);
  const partes = ping ? [`Ping ${ping}`, max && `máx ${max}`, fps && `FPS ${fps}`] : [vista.innerText.replace(/\s+/g, " ").trim()];
  if (perdidos !== null) partes.push(`paquetes perdidos ${perdidos}`);
  const texto = partes.filter(Boolean).join(" · ").slice(0, 140);
  mandarAlChat(texto);
}


// ---------- mapas guardados (Ajustes → Mapas) ----------
// Para poner uno se usa la ventana «Pick a stadium» de Haxball, como si eligieras el archivo a mano: Haxball lo revisa y la
// sala decide (hay que ser admin y que no haya un partido en juego).
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function cargarEnHaxball(nombre, texto) {
  const campo = document.querySelector('.pick-stadium-view [data-hook="file"]');
  if (!campo) return { ok: false, mensaje: "Haxball no abrió la ventana de estadios." };
  const dt = new DataTransfer(); dt.items.add(new File([texto], nombre + ".hbs", { type: "application/json" }));
  campo.files = dt.files; campo.dispatchEvent(new Event("change", { bubbles: true }));
  for (let k = 0; k < 20; k++) { await dormir(60); if (!campo.isConnected) break; }
  if (campo.isConnected) return { ok: false, mensaje: "Haxball no tomó el mapa." };
  const cartel = [...document.querySelectorAll(".dialog h1")].find((h) => /error loading/i.test(h.textContent));
  return cartel ? { ok: false, mensaje: "Haxball dice que ese mapa tiene un error." } : { ok: true };
}
async function ponerMapa(nombre, texto) {
  let boton = document.querySelector('.room-view [data-hook="stadium-pick"]');
  if (!boton) { tocar("menu"); await dormir(120); boton = document.querySelector('.room-view [data-hook="stadium-pick"]'); }
  if (!boton) return { ok: false, mensaje: "Entrá primero a una sala." };
  if (!boton.getClientRects().length) return { ok: false, mensaje: "Para cambiar el mapa tenés que ser admin de la sala." };
  if (boton.disabled) return { ok: false, mensaje: "Pará el partido y probá de nuevo: con el partido en juego no se puede cambiar el mapa." };
  boton.click(); await dormir(60);
  return cargarEnHaxball(nombre, texto);
}
ipcRenderer.on("poner-mapa", async (e, { id, nombre, texto }) => {
  if (!document.querySelector(".game-view")) return;  // contesta el marco de la sala
  let r; try { r = await ponerMapa(nombre, texto); } catch { r = { ok: false, mensaje: "No pude poner el mapa." }; }
  ipcRenderer.send("mapa-respuesta", id, r);
});
ipcRenderer.on("leer-mapa", async (e, { id }) => {
  if (!document.querySelector(".game-view")) return;
  ipcRenderer.send("mapa-respuesta", id, await pedirCapa("window.__RC?window.__RC.mapa():{error:'sala'}").catch(() => ({ error: "sala" })));
});
// en la ventana de Haxball para elegir estadio, los tuyos arriba de la lista
async function misMapasEnHaxball() {
  const v = document.querySelector(".pick-stadium-view");
  if (!v || v.dataset.rv) return;
  v.dataset.rv = "1";
  const lista = await ipcRenderer.invoke("mapas", "nombres").catch(() => null), donde = v.querySelector(".splitter");
  if (!Array.isArray(lista) || !lista.length || !donde || !v.isConnected) return;
  const caja = document.createElement("div"); caja.className = "rv-mis-mapas"; caja.innerHTML = "<p>Tus mapas</p><div></div>";
  caja.lastChild.append(...lista.map(({ archivo, nombre }) => { const b = document.createElement("button"); b.type = "button"; b.textContent = nombre; b.title = "Poner este mapa";
    b.addEventListener("click", async () => { b.disabled = true; const t = await ipcRenderer.invoke("mapas", "texto", archivo).catch(() => null);
      const r = typeof t === "string" ? await cargarEnHaxball(nombre, t) : { ok: false, mensaje: "Ese mapa ya no está en la carpeta." }; if (!r.ok) { b.disabled = false; cartelito(r.mensaje); } }); return b; }));
  donde.before(caja);
}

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
  document.querySelector('.game-view [class*="chatbox"] [data-hook="input"]')?.addEventListener("blur", moverChat);
  new MutationObserver((cambios) => {
    if (ajustes.capa?.chatApaga && cambios.some((c) => c.addedNodes.length)) moverChat();
    for (const c of cambios) for (const n of c.addedNodes) if (n.nodeType === 1 && n.tagName === "P") { revisarAnuncioDeGol(n); try { mensajeNuevo(n); } catch { /* que nunca rompa el juego */ } }
  }).observe(log, { childList: true });
}
setInterval(vigilarChat, 1500);

// ---------- el chat que se desvanece, el sonido de los mensajes y la sala en vivo de Entrenar ----------
const FLOTA_DURA = 8000;
let flota = null, salaChica = false, cajaChica = null, relojChica = null, estabaAfuera = false;
const datoGuardado = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
function lineaDe(p) {  // {texto, color, equipo, de}: lo que dice un renglón del chat y quién lo escribió
  const texto = (p.textContent || "").trim(), de = quienDijo(p), equipo = de ? equiposPorNombre().get(de) : "";
  return { texto, color: p.style.color || "", equipo: equipo === "rojo" || equipo === "azul" ? equipo : "", de };
}
function mensajeNuevo(p) {
  const l = lineaDe(p);
  if (!l.texto || (l.de && (ajustes.silenciados || []).includes(l.de))) return;
  // suena cuando escribe otro. Si el sonido del chat de Haxball está prendido, alcanza con ese
  const suenaHaxball = datoGuardado("sound_main") !== "0" && datoGuardado("sound_chat") !== "0";
  if (l.de && l.de !== miNick() && !suenaHaxball) avisar({ tipo: "mensaje" });
  if (salaChica) ipcRenderer.send("sala-chica-chat", { texto: l.texto, color: colorDeLinea(l) });
  const juego = document.querySelector(".game-view"), caja = juego?.querySelector(".chatbox-view");
  if (ajustes.capa?.chatFlota === false || !juego || !caja || !caja.getClientRects().length) return;  // o escondiste el chat con la tecla de Haxball
  if (!flota || !flota.isConnected) { flota = document.createElement("div"); flota.className = "rv-flota"; juego.appendChild(flota); }
  const uno = document.createElement("p");
  uno.className = l.equipo; uno.textContent = l.texto; if (l.color) { uno.style.color = l.color; if (!l.equipo) uno.style.borderLeftColor = l.color; }
  flota.append(uno); while (flota.children.length > 2) flota.firstChild.remove();
  setTimeout(() => uno.classList.add("chau"), FLOTA_DURA); setTimeout(() => uno.remove(), FLOTA_DURA + 950);
}
const colorDeLinea = (l) => (l.equipo === "rojo" ? "#e56e56" : l.equipo === "azul" ? "#5689e5" : l.color);
// La sala en vivo: este mismo Haxball, chiquito. Encima van el nombre, el resultado y el reloj; tocarla te devuelve.
ipcRenderer.on("sala-chica", (e, si) => { if (document.querySelector(".game-view") || !si) ponerSalaChica(!!si); });
ipcRenderer.on("sala-chica-mandar", (e, texto) => { if (salaChica) mandarAlChat(String(texto)); });
function ponerSalaChica(si) {
  if (si === salaChica) return;
  salaChica = si; document.documentElement.classList.toggle("rv-sala-chica", si); clearInterval(relojChica);
  if (!si) return;
  if (!cajaChica) {
    cajaChica = document.createElement("button"); cajaChica.className = "rv-chica"; cajaChica.setAttribute("aria-label", "Volver a la sala");
    cajaChica.innerHTML = "<span>En vivo</span><p hidden>Todavía no arrancó</p><div><i></i><b></b><em></em></div>";
    cajaChica.addEventListener("click", () => ipcRenderer.send("sala-chica-volver"));
  }
  if (cajaChica.parentElement !== document.body) document.body.appendChild(cajaChica);
  // los últimos mensajes, para que allá no arranque vacío
  for (const p of [...document.querySelectorAll(LINEAS_CHAT)].slice(-12)) { const l = lineaDe(p); if (l.texto && !p.classList.contains("river-silenciado")) ipcRenderer.send("sala-chica-chat", { texto: l.texto, color: colorDeLinea(l), viejo: true }); }
  estabaAfuera = false; pintarSalaChica(); relojChica = setInterval(pintarSalaChica, 300);
}
async function pintarSalaChica() {
  if (!cajaChica) return;
  const m = leerMarcador(), jugando = !!document.querySelector(".game-state-view:not([hidden])");
  const reloj = [...(document.querySelector(".game-timer-view")?.children || [])].filter((x) => !x.classList.contains("overtime")).map((x) => x.textContent).join("");
  const [nom, res, t] = cajaChica.querySelector("div").children;
  nom.textContent = nombreSala() || nombreAvisado || "Tu sala"; res.textContent = jugando && m ? `${m.rojo} - ${m.azul}` : ""; t.textContent = jugando ? reloj : "";
  cajaChica.querySelector("p").hidden = jugando;
  // te pusieron en un equipo y se está jugando: volvés solo. Si ya estabas jugando cuando fuiste a entrenar, no te saca
  const equipo = jugando ? await pedirCapa("window.__RC&&window.__RC.miEquipoYa?window.__RC.miEquipoYa():0").catch(() => 0) : 0;
  if (!salaChica) return;
  if (!equipo) estabaAfuera = true; else if (estabaAfuera) { estabaAfuera = false; avisar({ tipo: "equipo", equipo: equipo === 1 ? "rojo" : "azul" }); ipcRenderer.send("sala-chica-volver"); }
}
// los menús de Haxball también suenan (el sonido lo hace la interfaz)
for (const [ev, cual] of [["pointerover", "pasar"], ["click", "tocar"]]) document.addEventListener(ev, ((antes) => (e) => {
  const x = e.target.closest?.("button,.roomlist-view tr,.player-list-item"); if (cual === "pasar" && x === antes) return; antes = x;
  if (x && e.isTrusted && e.detail !== (cual === "tocar" ? 0 : -1) && !x.classList.contains("rv-chica")) avisar({ tipo: "son", cual });
})(null), true);


// ---------- clips: los últimos 30 segundos de la cancha, con F9 ----------
// Lo normal es que salgan de la capa (capa_sala.js), que no graba video mientras jugás. Lo que sigue es el respaldo, por
// si Haxball cambia y la capa no se puede poner:
// Mientras estás en una sala se graba la cancha a 30 cuadros por segundo y se comprime en H.264 (hasta 1280x720).
// Se guardan sólo los últimos ~32 segundos ya comprimidos (poca memoria). Con F9 la app arma el MP4.
// Los cuadros los saca Chromium directo de la cancha (captureStream) y se comprimen aparte: el hilo del juego no
// copia ni dibuja nada, así no le saca tiempo al juego ni a las teclas. Sólo se lee lo que ya se ve: no toca el juego.
const CLIP_FPS = 30, CLIP_MAX_W = 1280, CLIP_MAX_H = 720;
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
      const limite = pedazo.timestamp - (clipSeg() + 2) * 1e6;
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
  mirarCapa();
  if (capaGraba) { if (clipActivo) apagarClips(); return; }
  const cancha = ajustes.clips !== false && enSala ? canchaDelJuego() : null;
  if (cancha && clipActivo && cancha !== canchaClip) apagarClips();  // Haxball cambió la cancha: se graba la nueva
  if (cancha && !clipActivo) prenderClips(cancha);
  else if (!cancha && clipActivo && (!enSala || ajustes.clips === false)) apagarClips();  // también si lo apagan en Ajustes
}
setInterval(revisarClips, 2000);

// Tus teclas y macros (teclas.js; main.js manda la lista ya armada) se atienden acá, en el marco del juego: así las teclas del juego no tienen que
// pasar por el proceso principal de la app antes de llegar (eso metía delay en cada tecla).
window.addEventListener("keydown", (e) => {
  if (!e.isTrusted || e.metaKey) return;
  const tecla = (e.altKey ? "Alt+" : "") + e.code, mapa = ajustes.mapaTeclas || { F9: { a: "clip" }, F11: { a: "completa" } };
  let que = mapa[tecla];
  const t = e.target, escribe = !!t && (t.isContentEditable || (t.matches?.("input,textarea,select") && !/^(checkbox|radio|range|button)$/.test(t.type)));
  if (escribe && !(/^F\d/.test(tecla) && ["clip", "completa", "rapido"].includes(que?.a))) return;
  const enJuego = !!document.querySelector(".game-view");
  // si la pausa está en otra tecla, la P de Haxball no pausa más
  if (!que) { if (tecla !== "KeyP" || !enJuego || teclaDeHaxball("KeyP")) return; que = { a: "" }; }
  else if (!e.altKey && teclaDeHaxball(e.code)) return;  // la usás para jugar: gana Haxball
  if (!enJuego && que.a !== "clip" && que.a !== "completa" && que.a !== "ajustes") return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.repeat && que.a !== "subir" && que.a !== "bajar") return;
  if (que.m) return mandarMacro(que.m);
  try { HACER[que.a]?.(); } catch { /* Haxball cambió ese botón */ }
}, true);
const teclaDe = (accion) => { const t = Object.entries(ajustes.mapaTeclas || {}).find(([, x]) => x.a === accion)?.[0]; return t ? t.replace("Alt+", "Alt + ").replace(/(Key|Digit)(?=.$)/, "") : ""; };
function teclaDeHaxball(codigo) {  // las de moverse y patear, como las tiene guardadas Haxball ahora
  try { const t = JSON.parse(localStorage.getItem("player_keys")); if (t && typeof t === "object") return Object.hasOwn(t, codigo); } catch { /* las de siempre */ }
  return /^(Arrow\w+|Key[WASDX]|Space|Control\w+|Shift\w+|Numpad0)$/.test(codigo);
}
const tocar = (hook) => { const b = document.querySelector(`.game-view [data-hook="${hook}"]`); b?.click(); return !!b; };
const HACER = {
  clip: () => ipcRenderer.send("atajo", "clip"), completa: () => ipcRenderer.send("atajo", "completa"),
  ajustes: () => ipcRenderer.send("abrir-panel-juego", "ajustes"),
  // la misma P de siempre: Haxball ya sabe si sos admin
  pausar: () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", keyCode: 80, which: 80, bubbles: true, cancelable: true })),
  chat: () => document.querySelector('.game-view [class*="chatbox"] [data-hook="input"]')?.focus({ preventScroll: true }),
  mudo: () => tocar("sound-btn"), subir: () => cambiarVolumen(0.1), bajar: () => cambiarVolumen(-0.1), menu: () => tocar("menu"),
  rapido: () => ajustesRapidos(),
  minimapa: () => { const capa = { ...(ajustes.capa || {}), mini: !ajustes.capa?.mini }; ajustes.capa = capa; ponerCapa(); guardarAjuste({ capa }); },
  ping: () => mandarPing(document.querySelector(".stats-view")),
  salir: () => { if (!document.querySelector('.room-view [data-hook="leave-btn"]')) tocar("menu"); setTimeout(() => tocar("leave-btn"), 60); },
};
// El volumen se cambia moviendo la barrita del parlante de Haxball (así lo guarda y lo aplica él). Como está escondida hasta
// que le pasás el mouse, se le dice dónde está para ese clic.
function cambiarVolumen(paso, justo = null) {
  webFrame.executeJavaScript(`(() => {
    const barra = document.querySelector('.game-view [data-hook="sound-slider"]'), fondo = document.querySelector('.game-view [data-hook="sound-bar-bg"]');
    if (!barra || !fondo) return null;
    const n = parseFloat(localStorage.getItem("sound_volume")), mudo = localStorage.getItem("sound_main") === "0", v = Number.isFinite(n) ? n : 1;
    const nuevo = Math.round(Math.min(1, Math.max(0, ${justo === null ? `(mudo ? 0 : v) + ${Number(paso)}` : Number(justo)})) * 20) / 20;
    fondo.getBoundingClientRect = () => ({ top: 0, height: 1000 });
    try { for (const [d, t] of [[barra, "mousedown"], [document, "mouseup"]]) d.dispatchEvent(new MouseEvent(t, { clientY: Math.round((1 - nuevo) * 1000), bubbles: t === "mouseup", cancelable: true })); }
    finally { delete fondo.getBoundingClientRect; }
    return nuevo;
  })()`).then((v) => { if (typeof v === "number") verVolumen(v); }).catch(() => {});
}
let volumenEsconder = 0;
// ---------- ajustes rápidos: una tecla y cambiás lo de siempre sin salir del partido ----------
const RAPIDOS = [["mini", "Minimapa"], ["halo", "Halo en tu jugador"], ["estela", "Estela de la pelota"], ["toque", "Último toque"], ["falseo", "Avisar falseo"], ["repeticionGol", "Repetición del gol"]];
function ajustesRapidos() {
  let p = document.querySelector(".rv-rapido");
  if (p) { p.remove(); return void canchaDelJuego()?.focus?.(); }
  if (!document.querySelector(".game-view")) return;
  const num = (k, d) => { const n = parseFloat(localStorage.getItem(k)); return Number.isFinite(n) ? n : d; }, capa = () => ajustes.capa || {};
  const prendido = (k) => (k === "repeticionGol" ? ajustes.repeticionGol !== false : k === "toque" ? !!capa().toque && capa().toque !== "no" : !!capa()[k]);
  p = document.createElement("section"); p.className = "rv-rapido"; p.setAttribute("aria-label", "Ajustes rápidos");
  p.innerHTML = `<header><b>Ajustes rápidos</b><button type="button" data-cerrar aria-label="Cerrar">×</button></header>
    <label>Extrapolación<output></output><input type="range" data-r="ext" min="-200" max="400" step="5" value="${num("extrapolation", 0)}"></label>
    <label>Volumen<output></output><input type="range" data-r="vol" min="0" max="100" step="5" value="${localStorage.getItem("sound_main") === "0" ? 0 : Math.round(num("sound_volume", 1) * 100)}"></label>
    <form class="rv-av"><label>Avatar<input maxlength="2" autocomplete="off" spellcheck="false"></label><button type="submit">Poner</button></form>
    <div class="rv-si">${RAPIDOS.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${prendido(k)}">${t}</button>`).join("")}</div>
    <footer><button type="button" data-todo>Todos los ajustes</button></footer>`;
  const ver = (i) => { i.previousElementSibling.textContent = i.dataset.r === "ext" ? `${i.value} ms` : i.value === "0" ? "Sin sonido" : `${i.value}%`; };
  p.querySelectorAll("[data-r]").forEach((i) => { ver(i); i.addEventListener("input", () => ver(i));
    i.addEventListener("change", () => (i.dataset.r === "ext" ? mandarAlChat(`/extrapolation ${Number(i.value)}`) : cambiarVolumen(0, Number(i.value) / 100))); });
  const av = p.querySelector(".rv-av input"); try { av.value = JSON.parse(localStorage.getItem("avatar") || '""') || ""; } catch { av.value = localStorage.getItem("avatar") || ""; }
  p.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const v = av.value.trim(); mandarAlChat(v ? `/avatar ${v}` : "/clear_avatar"); });
  p.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("cerrar" in b.dataset) return ajustesRapidos();
    if ("todo" in b.dataset) { ajustesRapidos(); return ipcRenderer.send("abrir-panel-juego", "ajustes"); }
    const k = b.dataset.k; if (!k) return;
    const si = !prendido(k), cambio = k === "repeticionGol" ? { repeticionGol: si } : { capa: { ...capa(), [k]: k === "toque" ? (si ? "aro" : "no") : si } };
    Object.assign(ajustes, cambio); ponerCapa(); guardarAjuste(cambio); b.setAttribute("aria-pressed", String(si));
  });
  // lo que se escribe acá no le llega al juego; Esc cierra
  for (const t of ["keydown", "keyup", "keypress"]) p.addEventListener(t, (e) => { e.stopPropagation(); if (t === "keydown" && e.key === "Escape") { e.preventDefault(); ajustesRapidos(); } });
  document.body.append(p); p.querySelector("[data-r]").focus({ preventScroll: true });
}
function verVolumen(v) {
  let c = document.querySelector(".rv-volumen");
  if (!c) { c = document.createElement("div"); c.className = "rv-volumen"; c.setAttribute("role", "status"); c.innerHTML = "<span></span><i><b></b></i>"; avisosJuego().prepend(c); }
  c.querySelector("span").textContent = v ? `Volumen ${Math.round(v * 100)}%` : "Sin sonido"; c.querySelector("b").style.width = `${v * 100}%`;
  c.classList.add("va"); clearTimeout(volumenEsconder); volumenEsconder = setTimeout(() => c.classList.remove("va"), 1100);
}
document.addEventListener("wheel", (e) => {
  if (!e.target.closest?.('.game-view [data-hook="sound"]') || !e.deltaY) return;
  e.preventDefault(); e.stopPropagation(); cambiarVolumen(e.deltaY < 0 ? 0.05 : -0.05);
}, { capture: true, passive: false });
// Haxball echa por mandar muchos mensajes seguidos: como mucho uno cada 0,7 segundos y 4 cada 6
let macrosHechos = [];
function mandarMacro(texto) {
  const ahora = Date.now(); macrosHechos = macrosHechos.filter((x) => ahora - x < 6000);
  if (macrosHechos.length && ahora - macrosHechos.at(-1) < 700) return;
  if (macrosHechos.length >= 4) return cartelito("Muchos mensajes seguidos: esperá unos segundos");
  if (mandarAlChat(texto)) macrosHechos.push(ahora);
}

// los avisos y el volumen van en una columna debajo del marcador: antes tapaban el resultado
function avisosJuego() {
  let c = document.querySelector(".rv-avisos");
  if (!c) { c = document.createElement("div"); c.className = "rv-avisos"; document.body.append(c); }
  return c;
}
function cartelito(texto, boton) {
  if (!document.body) return;
  const d = document.createElement("div");
  d.textContent = texto;
  d.className = "rv-aviso";
  d.style.cssText = "pointer-events:none;" +
    "background:rgba(11,11,11,.88);color:#fff;font:600 15px 'Segoe UI',Arial,sans-serif;padding:9px 16px;border-radius:10px;" +
    "border-left:4px solid #e30613;box-shadow:0 8px 24px rgba(0,0,0,.4);transition:opacity .3s;display:flex;align-items:center;gap:12px";
  if (boton) {  // un botón en el cartel (sólo el botón se puede tocar: el resto no tapa el juego)
    const b = document.createElement("button");
    b.textContent = boton.texto;
    b.style.cssText = "pointer-events:auto;cursor:pointer;border:0;border-radius:7px;background:#e30613;color:#fff;font:700 13px 'Segoe UI',Arial,sans-serif;padding:5px 12px";
    b.addEventListener("click", () => { boton.accion(); d.remove(); });
    d.appendChild(b);
  }
  const col = avisosJuego(), otros = col.querySelectorAll(".rv-aviso"); if (otros.length > 2) otros[0].remove();  // tres como mucho
  col.append(d);
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, boton ? 5000 : 2600);
}

const armarClip = (seg, antes = 0) => pedirCapa(`window.__RC.clip(${seg},${ajustes.clipCalidad === "1080x60" ? 60 : CLIP_FPS},${JSON.stringify({ alto: /^1080/.test(ajustes.clipCalidad) ? 1080 : 720, marcador: ajustes.clipMarcador !== false, antes })})`);
// el clip automático de cada gol: de 8 segundos antes a 3 después. Se arma cuando terminó la repetición, que usa el mismo dibujo
let golesEnClip = 0;
function clipDelGol(nuestro) {
  if (!capaGraba || ajustes.clips === false || !(ajustes.clipGol === "todos" || (ajustes.clipGol === "nuestros" && nuestro)) || golesEnClip > 2) return;
  const cuando = performance.now(); golesEnClip++;
  const probar = async () => {
    const pasaron = (performance.now() - cuando) / 1000;
    if (REPE.jugando && pasaron < 12) return setTimeout(probar, 500);
    golesEnClip--;
    const antes = pasaron - 3, c = await armarClip(11, antes).catch(() => null);
    if (c?.ocupado) { if (pasaron < 18) { golesEnClip++; setTimeout(probar, 700); } return; }
    if (c) ipcRenderer.send("clip-datos", { ...c, gol: true });
  };
  setTimeout(probar, 6500);
}
ipcRenderer.on("clip", async () => {
  if (capaGraba && ajustes.clips !== false) {
    if (!document.querySelector(".game-view")) return;
    cartelito("🎬 Armando el clip… podés seguir jugando");
    try {
      const c = await armarClip(clipSeg());
      if (c?.ocupado) return cartelito("Ya se está armando un clip");
      if (!c) return cartelito("Todavía no hay nada para el clip");
      ipcRenderer.send("clip-datos", c);
    } catch { cartelito("No pude armar el clip"); }
    return;
  }
  if (!codificador) return;  // este marco no está grabando (la app se lo pide a todos)
  try { await codificador.flush(); } catch (e) { return; }
  if (!pedazos.length || !descripcion) return cartelito("Todavía no hay nada para el clip");
  const fin = pedazos[pedazos.length - 1].ts;
  let desde = 0;
  for (let i = 0; i < pedazos.length; i++) if (pedazos[i].tipo === "key" && pedazos[i].ts <= fin - clipSeg() * 1e6) desde = i;
  const elegidos = pedazos.slice(desde);
  const base = elegidos[0].ts;
  ipcRenderer.send("clip-datos", { ancho: clipW, alto: clipH, descripcion,
    pedazos: elegidos.map((p) => ({ datos: p.datos, tipo: p.tipo, ts: p.ts - base, dur: p.dur })) });
  cartelito("🎬 Guardando el clip…");
});
ipcRenderer.on("clip-listo", (e, { ok, segundos }) => {
  if (!ok) return cartelito("No pude guardar el clip");
  cartelito(`🎬 Clip guardado (${segundos} s)`, { texto: "Ver", accion: () => ipcRenderer.send("ver-clips") });
});
