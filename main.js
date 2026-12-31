// River Haxball: el Haxball oficial adentro, con la interfaz de River alrededor
// (riel a la izquierda con paneles: Jugar, Gráficos, River Bot y Ajustes).
// El juego en sí no se toca: las salas, el clic en tu nick y el cartel del medio para la SS quedan igual.
const { app, BaseWindow, BrowserWindow, WebContentsView, ipcMain, shell, dialog, nativeImage, nativeTheme, Notification, Tray, Menu, clipboard, desktopCapturer, safeStorage, screen } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const net = require("net");
const { spawn } = require("child_process");
const crypto = require("crypto");
const { Presencia, actividadDe } = require("./discord");

const HAXBALL = process.env.RIVERHAX_URL || "https://www.haxball.com/play";  // RIVERHAX_URL solo para probar
const TAMANOS = [0.9, 1, 1.15, 1.3];  // el tamaño de la interfaz de River (Ajustes → Cancha → Pantalla)
const BARRA = 56;  // la barra de River, arriba
const PUERTO_BOT = 47555;
const PAGINA = "https://rivercamp.pages.dev";
// Los links que vienen de la sala (el chat, un cartel) se abren en el navegador solo si son páginas web: un link con
// otro esquema (file:, ms-settings:, un programa registrado) podría abrir cualquier cosa en la PC.
const abrirWeb = (url) => { if (/^https?:\/\//i.test(String(url || ""))) shell.openExternal(url); };
const DATOS_CLUB = process.env.RIVERHAX_DATOS || "https://cabrera-ulises.github.io/rivercamp/datos.json";  // lo que publica River Bot para la página
const PAGINA_ARCHIVOS = DATOS_CLUB.replace(/\/datos\.json.*$/, "");  // de ahí salen también las recs y los escudos
const HEADLESS = process.env.RIVERHAX_HEADLESS || "https://www.haxball.com/headless";  // la página oficial para hostear

// ---------- ajustes ----------
const AJUSTES_BASE = {
  discordPresencia: true, discordAppId: "", discordMostrarSala: false, discordUnirse: false,
  fuegosBienvenida: true, festejoGol: true, pirotecnia: true, escala: 1, fps: 0, motorPlaca: true, entrarYa: true, paginaLiviana: true, prioridadAlta: true, memoriaJuego: true, tamInterfaz: 1,
  carpetaBot: "", nickManual: "", marcarVos: true, salasRecientes: [], sinAnuncios: true, inicioEstilo: "noche",
  salasFavoritas: [], favoritasLista: [], perfiles: [], perfilActivo: "", limitesSala: "clasico", discordCuenta: null, fotosCancha: true, avisosPartido: true, clips: true, recSola: true, recCuantas: 20, arrancarConWindows: false, tema: "noche", silenciados: [],
  bienvenidaVista: false, panelGrande: false,
  atajosChat: [{ atajo: "/e", texto: "/extrapolation" }, { atajo: ";vr", texto: "VAMOS RIVER" }],
};

// ---------- sin anuncios: no se descargan (los de Haxball y los que meten otras redes) ----------
// Nunca se bloquea haxball.com ni el captcha de Google (google.com/recaptcha, gstatic.com): sin eso no se puede entrar a algunas salas.
const REDES_DE_ANUNCIOS = [
  "doubleclick.net", "googlesyndication.com", "googleadservices.com", "googletagservices.com", "adservice.google.com",
  "fundingchoicesmessages.google.com", "googletagmanager.com", "google-analytics.com", "2mdn.net",
  "amazon-adsystem.com", "adnxs.com", "pubmatic.com", "rubiconproject.com", "criteo.com", "criteo.net", "casalemedia.com",
  "openx.net", "adsrvr.org", "taboola.com", "outbrain.com", "moatads.com", "smartadserver.com", "adinplay.com",
  "venatus.com", "venatusmedia.com", "playwire.com", "media.net", "33across.com", "sharethrough.com", "teads.tv",
  "yieldmo.com", "indexww.com", "quantserve.com", "scorecardresearch.com", "adform.net", "lijit.com", "sovrn.com",
];
const FILTRO_ANUNCIOS = { urls: REDES_DE_ANUNCIOS.map((d) => `*://*.${d}/*`) };
const RUTA_AJUSTES = path.join(app.getPath("userData"), "ajustes.json");
let ajustes = { ...AJUSTES_BASE };
const guardado = require("./guardado");
ajustes = { ...AJUSTES_BASE, ...guardado.leer(RUTA_AJUSTES) };
// Ya no hay límite de FPS: Chromium sin tope de cuadros (disable-frame-rate-limit + disable-gpu-vsync) hacía que las
// teclas llegaran con segundos de delay. La cancha se dibuja siempre a la par del monitor.
delete ajustes.fpsIlimitados; delete ajustes.preset; delete ajustes.fpsLimite;
// Más FPS que los del monitor: con el motor de la placa (carpeta motor) Chromium arranca sin su límite (video.js) y el tope lo
// pone el motor, que mira que las teclas no se atrasen. Sin ese motor lo hace la capa (capa_sala.js, `cuadro`), sin tocar el vsync.
// El «Sin límite» experimental de antes (--disable-frame-rate-limit con D3D9) pasa a 240.
if (ajustes.fpsSinLimite) ajustes.fps = 240;
delete ajustes.fpsSinLimite;
// «Baja» apagaba también el cartel de GOL: ahora lo deja, quieto y sin pirotecnia (interfaz.html, CALIDADES)
if (ajustes.graficosV !== 2) { if (ajustes.festejoGol === false && ajustes.fuegosBienvenida === false && ajustes.pirotecnia === false) ajustes.festejoGol = true; ajustes.graficosV = 2; }
if (![0, 120, 240, 480, 5000].includes(ajustes.fps)) ajustes.fps = 0;
if (![1, 0.75, 0.5].includes(ajustes.escala)) ajustes.escala = 1;
// Lo recomienda la wiki del headless de Haxball: sin esto a algunos jugadores les cuesta conectarse a la sala que hostea la PC
app.commandLine.appendSwitch("disable-features", "WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion");
// el juego crea y tira miles de objetos por segundo: con más lugar para los nuevos, frena mucho menos seguido a limpiar
if (ajustes.memoriaJuego !== false) app.commandLine.appendSwitch("js-flags", "--max-semi-space-size=64 --min-semi-space-size=16");
const { dosVentanas, mismoLugar } = require("./ventanas"), video = require("./video"), MARCA_VIDEO = path.join(app.getPath("userData"), "probando-video");
const arranqueVideo = video.alArrancar({ ...ajustes, grafica: ajustes.grafica || "auto" }, MARCA_VIDEO);
if (arranqueVideo.volvio) { ajustes.grafica = "auto"; ajustes.placaPotente = false; ajustes.fps = 0; }
for (const i of arranqueVideo.interruptores) app.commandLine.appendSwitch(...i);
const videoAhora = { grafica: ajustes.grafica || "auto", placaPotente: ajustes.placaPotente === true, motorPlaca: ajustes.motorPlaca !== false, libre: arranqueVideo.libre === true, memoriaJuego: ajustes.memoriaJuego !== false };
const guardarAjustes = () => guardado.guardar(RUTA_AJUSTES, ajustes);

let ventana = null, interfaz = null, juego = null, panelAbierto = false, pantallaCompleta = false, visorAbierto = false;
let salaChica = false, entrandoSala = false;  // la sala en vivo adentro de Entrenar · el cartel «Entrando a la sala» tapa todo
let enCancha = false;  // el juego avisa si estás dentro de una sala (la cancha) o en los menús
let bandeja = null;  // el escudo al lado del reloj (si River Haxball arranca con Windows)
const RECURSO = (n) => path.join(__dirname, "recursos", n);
const entrenar = require("./entrenar");
const parchesJuego = require("./parches_juego");
const cantos = require("./cantos");
const camisetas = require("./camisetas"), colorTema = require("./color_tema"), teclas = require("./teclas"), mapas = require("./mapas"), { crearAmigos, partidoEnVivo } = require("./amigos");
const ajustesPerfil = require("./ajustes_perfil");
app.setAppUserModelId?.("ar.rivercamp5.riverhaxball");  // sin esto Windows no muestra las notificaciones

// ---------- Discord: "Jugando River Haxball" en tu perfil ----------
let estadoDiscord = "apagado";
const presencia = new Presencia((estado) => { estadoDiscord = estado; interfaz?.webContents.send("discord", estado); });
let amigos = null;  // los amigos del club (amigos.js); se arma cuando la app está lista
let partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
function actualizarPresencia() {
  amigos?.cambio();
  if (!ventana) return presencia.poner(null);  // la ventana está cerrada (River Haxball quedó en la bandeja)
  presencia.poner(actividadDe(partido, ajustes, PAGINA));
}
const configurarDiscord = () => { presencia.configurar(ajustes.discordAppId, ajustes.discordPresencia); actualizarPresencia(); };

const carpetaBase = () => path.join(app.getPath("documents"), "River Haxball");  // ahí queda el diagnóstico

// ---------- River Bot (habla con la app RiverBot por el puerto local) ----------
function hablarConBot(orden) {
  return new Promise((listo) => {
    let respuesta = "";
    const s = net.createConnection({ host: "127.0.0.1", port: PUERTO_BOT });
    s.setTimeout(1500);
    s.on("connect", () => s.write(orden + "\n"));
    s.on("data", (d) => (respuesta += d));
    s.on("close", () => listo(respuesta || null));
    s.on("timeout", () => { s.destroy(); listo(null); });
    s.on("error", () => listo(null));
  });
}
async function estadoBot() {
  const r = await hablarConBot("estado");
  if (!r) return { estado: "cerrado" };
  try { return JSON.parse(r); } catch { return { estado: "viejo" }; }  // contesta, pero es un River Bot de antes
}

// Dónde está River Bot: primero lo que dejó anotado él mismo al abrirse (%APPDATA%\RiverBot\ubicacion.json),
// después la carpeta elegida en Ajustes, donde lo deja el instalador y las carpetas de al lado de esta app.
// Sirve la carpeta del programa instalado (RiverBot.exe y bot\bot.py) o la de antes (todo suelto, con bot.py).
const esCarpetaBot = (c) => fs.existsSync(path.join(c, "bot", "bot.py")) || fs.existsSync(path.join(c, "bot.py"));
function ubicacionAnotada() {
  try {
    const u = JSON.parse(fs.readFileSync(path.join(app.getPath("appData"), "RiverBot", "ubicacion.json"), "utf8"));
    if (u.carpeta && esCarpetaBot(u.carpeta)) return u;
  } catch { /* todavía no se abrió nunca */ }
  return null;
}
function buscarCarpetaBot() {
  const anotada = ubicacionAnotada();
  const instalado = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs", "River Bot") : null;
  const candidatos = [ajustes.carpetaBot, anotada?.carpeta, instalado, path.dirname(app.getAppPath()), path.dirname(path.dirname(app.getAppPath())),
                      path.dirname(process.execPath)].filter(Boolean);
  return candidatos.find(esCarpetaBot) || null;
}
// La carpeta donde River Bot agarra las recs para subirlas: la que anotó él (Documentos\River Bot\Recs para subir)
// o, en un River Bot de antes, recs_entrantes al lado de bot.py.
function carpetaRecsParaSubir(c) {
  const anotada = ubicacionAnotada();
  if (anotada?.recs_para_subir && path.resolve(anotada.carpeta) === path.resolve(c)) return anotada.recs_para_subir;
  return path.join(c, "recs_entrantes");
}
async function elegirCarpetaBot() {
  const r = await dialog.showOpenDialog(ventana, { title: "¿Dónde está River Bot? (la carpeta donde está instalado)", properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return null;
  const c = r.filePaths[0];
  if (!esCarpetaBot(c)) {
    dialog.showMessageBox(ventana, { type: "warning", message: "Ahí no está River Bot.", detail: "Elegí la carpeta donde está instalado River Bot (la que tiene RiverBot.exe). Si lo instalaste con el setup, está en AppData\\Local\\Programs\\River Bot." });
    return null;
  }
  ajustes.carpetaBot = c;
  guardarAjustes();
  return c;
}

// Las formas de abrir River Bot, de la más segura a la menos.
function formasDeAbrir(c) {
  const formas = [];
  const anotada = ubicacionAnotada();
  if (anotada && path.resolve(anotada.carpeta) === path.resolve(c) && Array.isArray(anotada.comando) && anotada.comando[0]) {
    formas.push(anotada.comando);  // el mismo Python (o el .exe) con el que River Bot ya se abrió bien
  }
  const exe = path.join(c, "RiverBot.exe");
  const pyw = [path.join(c, "escritorio", "RiverBot.pyw"), path.join(c, "RiverBot.pyw")].find((x) => fs.existsSync(x)) || "";
  if (fs.existsSync(exe)) formas.push([exe]);
  if (pyw) {
    if (process.platform === "win32") formas.push(["pythonw", pyw], ["pyw", pyw]);
    else formas.push(["python3", pyw]);
  }
  return formas;
}

function lanzar(comando, cwd) {
  // Ojo: nada de windowsHide. En Windows eso le dice al programa nuevo que esconda su primera ventana,
  // y River Bot abría sin que se viera nada.
  return new Promise((listo) => {
    let hijo;
    try { hijo = spawn(comando[0], comando.slice(1), { cwd, detached: true, stdio: "ignore" }); }
    catch (e) { return listo(e); }
    hijo.once("error", (e) => listo(e));
    hijo.once("spawn", () => { hijo.unref(); listo(null); });
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrirRiverBot(verVentana) {
  let c = buscarCarpetaBot();
  if (!c) {
    c = await elegirCarpetaBot();
    if (!c) return { ok: false, mensaje: "No sé dónde está River Bot. Elegí su carpeta en Ajustes." };
  }
  const formas = formasDeAbrir(c);
  if (!formas.length) return { ok: false, mensaje: `En ${c} no están RiverBot.exe ni RiverBot.pyw.` };
  const errores = [];
  for (const forma of formas) {
    const error = await lanzar(verVentana ? [...forma, "--ventana"] : forma, c);
    if (error) { errores.push(`${path.basename(forma[0])}: ${error.code || error.message}`); continue; }
    // arrancó: esperar a que conteste (hasta 25 s; la primera vez puede tardar)
    for (let i = 0; i < 25; i++) {
      await esperar(1000);
      if ((await estadoBot()).estado !== "cerrado") return { ok: true };
    }
    return { ok: false, mensaje: "River Bot no se abrió. Abrilo una vez desde su acceso directo para ver qué pasa; si hay un error queda en Documentos\\River Bot\\Registros\\error_app.log." };
  }
  return { ok: false, mensaje: "No pude abrir River Bot (" + errores.join(" · ") + "). Probá abrirlo desde su acceso directo, o reinstalalo con RiverBot-Setup.exe." };
}

// ---------- ventana ----------
function acomodar() {
  if (!ventana || ventana.isDestroyed?.() || !interfaz || !juego) return;  // cerrando la app: ya no hay nada que acomodar
  const [ancho, alto] = ventana.getContentSize();
  // en pantalla completa la barra se va sólo dentro de una sala (para ver la cancha entera); en la lista de salas
  // y los demás menús sigue, porque ahí sobra lugar
  const sinBarra = pantallaCompleta && enCancha && !entrenar.activo();
  const tam = TAMANOS.includes(ajustes.tamInterfaz) ? ajustes.tamInterfaz : 1;
  if (interfaz.webContents.getZoomFactor() !== tam) interfaz.webContents.setZoomFactor(tam);
  const arriba = sinBarra ? 0 : Math.round(BARRA * tam);
  // con un panel, el visor o el cartel abiertos, la interfaz ocupa toda la ventana (afuera del panel es transparente
  // y tocarlo lo cierra); si no, sólo la barra de arriba.
  const todo = cartelAbierto || visorAbierto || panelAbierto || entrandoSala;  // también en una sala a pantalla completa: ahí Ajustes se abre desde la barra de la sala
  interfaz.setBounds(todo ? { x: 0, y: 0, width: ancho, height: alto } : { x: 0, y: 0, width: sinBarra ? 0 : ancho, height: arriba });
  const zona = { x: 0, y: arriba, width: ancho, height: Math.max(0, alto - arriba) };
  // con la cancha de Entrenar abierta, ocupa el lugar de Haxball (Haxball queda atrás, sin tamaño)
  // salvo que estés en una sala: ahí la sala se sigue viendo en vivo, chiquita, donde la cancha de Entrenar le hace lugar
  const chica = entrenar.activo() && partido.enSala ? entrenar.lugarSala() : null;
  if (entrenar.activo()) { juego.setBounds(chica ? { ...chica, x: chica.x, y: arriba + chica.y } : { x: 0, y: arriba, width: 0, height: 0 }); entrenar.acomodar(zona); }
  else juego.setBounds(zona);
  if (salaChica !== !!chica) { salaChica = !!chica; try { juego.setBorderRadius(salaChica ? 10 : 0); } catch { /* este Electron no lo tiene */ } aLosMarcos("sala-chica", salaChica); }
  aLosMarcos("completa", pantallaCompleta);
  elegirVentana();
}
const esHaxball = (url) => { try { return /(^|\.)haxball\.com$/i.test(new URL(url).hostname) || url.startsWith(HAXBALL); } catch { return false; } };

function abrirSala(texto) {
  const t = String(texto || "").trim();
  if (!t) return juego.webContents.loadURL(HAXBALL);
  const codigo = t.match(/[?&]c=([\w-]+)/)?.[1] || (/^[\w-]{6,20}$/.test(t) ? t : null);
  if (codigo) {
    interfaz?.webContents.send("entrando");
    const url = `https://www.haxball.com/play?c=${codigo}`;
    return void entrarYa(codigo, /[?&]p=1/.test(t)).then((si) => { if (si) anotarSala(url); else juego?.webContents.loadURL(url); });
  }
  if (esHaxball(t)) return juego.webContents.loadURL(t);
}
// Con Haxball ya abierto en su lista se entra ahí mismo, sin volver a cargar la página: tarda lo que tarda la conexión
async function entrarYa(codigo, conClave) {
  if (ajustes.entrarYa === false || enCancha || !juego) return false;
  for (const marco of juego.webContents.mainFrame.framesInSubtree) {
    const si = await marco.executeJavaScript(`(()=>{if(!window.__cero||!__cero.entrar||!document.querySelector(".roomlist-view"))return false;window.__rvSala=null;__cero.entrar(${JSON.stringify(codigo)},${!!conClave});return true})()`).catch(() => false);
    if (si === true) return true;
  }
  return false;
}
function anotarSala(url) {
  const codigo = String(url).match(/[?&]c=([\w-]+)/)?.[1];
  if (!codigo) return;
  ajustes.salasRecientes = [{ codigo, cuando: Date.now(), nombre: ajustes.salasRecientes.find((s) => s.codigo === codigo)?.nombre || "" },
                            ...ajustes.salasRecientes.filter((s) => s.codigo !== codigo)].slice(0, 10);
  guardarAjustes();
  interfaz?.webContents.send("ajustes", ajustes);
}
// Haxball muestra el nombre de la sala recién adentro: se le pone a la sala reciente (y a la favorita) para reconocerla
function nombrarSala(nombre) {
  const codigo = partido.codigo || juego?.webContents.getURL().match(/[?&]c=([\w-]+)/)?.[1];
  if (!codigo || !nombre) return;
  let cambio = false;
  for (const s of [...ajustes.salasRecientes, ...ajustes.salasFavoritas]) {
    if (s.codigo === codigo && s.nombre !== nombre) { s.nombre = nombre; cambio = true; }
  }
  if (cambio) { guardarAjustes(); interfaz?.webContents.send("ajustes", ajustes); }
}

// F9 y F11. En el juego los atiende su propio marco (preload-juego.js) y avisa por "atajo": el juego NO tiene
// before-input-event, porque con eso cada tecla pasaba primero por este proceso y llegaba con delay.
function atajo(tecla) {
  if (tecla === "clip" || tecla === "F9") return aLosMarcos("clip");
  // se le pregunta a la ventana si está en pantalla completa (con una variable propia se desincronizaba si salías con Esc
  // o desde Windows, y el F11 siguiente parecía no hacer nada)
  if ((tecla === "completa" || tecla === "F11") && ventana && !ventana.isDestroyed?.()) { pantallaCompleta = !ventana.isFullScreen(); dos?.anotar(); ventana.setFullScreen(pantallaCompleta); if (!pantallaCompleta) dos?.reponer(); acomodar(); }
}
function atajos(evento, tecla) {  // sólo en la barra y el panel de River (no en el juego)
  if (tecla.type !== "keyDown" || esperandoTecla || !/^F\d/.test(tecla.code) || tecla.alt) return;  // las otras se escriben
  const que = teclas.mapa(ajustes.teclas, [])[tecla.code]?.a;
  if (que !== "clip" && que !== "completa") return;
  evento.preventDefault();
  if (!tecla.isAutoRepeat) atajo(que);
}
let esperandoTecla = false;  // en Ajustes están eligiendo una tecla: F9 y F11 también se pueden elegir
ipcMain.on("esperando-tecla", (e, si) => { if (interfaz && e.sender === interfaz.webContents) esperandoTecla = !!si; });
// la barra de la sala (adentro de Haxball) abre los paneles de River
ipcMain.on("abrir-panel-juego", (e, nombre) => { if (["perfiles", "ajustes", "jugar", "sala", "partidos"].includes(nombre)) interfaz?.webContents.send("abrir-panel", nombre); });
// Entrenar con la sala en vivo al lado: lo que se escribe allá sale para acá, y al revés
ipcMain.on("sala-chica-chat", (e, l) => { if (juego && e.sender === juego.webContents && l && typeof l.texto === "string") entrenar.mandar("entrenar-chat-sala", { texto: l.texto.slice(0, 300), color: String(l.color || "").slice(0, 40), viejo: l.viejo === true }); });
ipcMain.on("sala-chica-volver", (e) => { if (juego && e.sender === juego.webContents && entrenar.activo()) entrenar.salir(); });
ipcMain.on("atajo", (e, tecla) => { if (juego && e.sender === juego.webContents) atajo(String(tecla)); });

function aLosMarcos(canal, dato) {
  if (canal === "ajustes") dato = ajustesParaJuego();  // el juego vive en un iframe: hay que mandarle a cada marco
  if (!juego) return;
  for (const marco of juego.webContents.mainFrame.framesInSubtree) { try { marco.send(canal, dato); } catch { /* se fue */ } }
}

// «Sólo la red principal»: que Haxball no use los adaptadores de VPN, Hamachi, Radmin, máquinas virtuales, etc.
function ponerConexion() {
  try { juego?.webContents.setWebRTCIPHandlingPolicy(ajustes.conexion === "principal" ? "default_public_interface_only" : "default"); }
  catch (e) { console.error("conexión:", e.message); }
}
// ---------- el motor de la cancha (carpeta motor, el mismo de Cero) ----------
const hzMonitor = () => (ventana && !ventana.isDestroyed() ? screen.getDisplayMatching(ventana.getBounds()).displayFrequency : 0) || 60;
const paraMotor = () => {
  const hz = hzMonitor();
  if (!videoAhora.motorPlaca) return { soloMide: true, gl: false, hz };
  return { gl: true, sinPlaca: true, hz, ritmo: videoAhora.libre ? "libre" : "monitor", tope: !ajustes.fps ? hz : Math.min(1000, ajustes.fps), ...(process.env.RIVERHAX_GL ? { forzarGL: true } : {}) };
};
// que Windows atienda primero al juego y a la placa: sin esto, algo pesado de fondo puede robarle cuadros
const conPrioridad = new Set();
function prioridad() {
  if (ajustes.prioridadAlta === false || !juego) return;
  const pids = [process.pid, juego.webContents.getOSProcessId(), ...app.getAppMetrics().filter((m) => m.type === "GPU").map((m) => m.pid)];
  for (const p of pids) if (p && !conPrioridad.has(p)) { try { os.setPriority(p, os.constants.priority.PRIORITY_HIGH); conPrioridad.add(p); } catch { /* Windows no dejó */ } }
}
// si con la página liviana el juego no aparece en 15 segundos, se carga la entera (y no se vuelve a probar hasta reabrir la app)
let livianaFalla = false, esperaLiviana = null;
function vigilarLiviana(url) {
  clearTimeout(esperaLiviana);
  if (ajustes.paginaLiviana === false || livianaFalla || !/^https:\/\/(www\.)?haxball\.com\/play/.test(url)) return;
  esperaLiviana = setTimeout(async () => {
    if (!juego) return;
    for (const m of juego.webContents.mainFrame.framesInSubtree) if (await m.executeJavaScript(`!!document.querySelector('body>div>[class$="-view"], .game-view, .roomlist-view, input')`).catch(() => false)) return;
    livianaFalla = true; juego?.webContents.reload();
  }, 15000);
}
// lo que rinde de verdad en esta PC, medido adentro de la sala (Ajustes → Rendimiento → Medir)
ipcMain.handle("medir-juego", async () => {
  if (!juego || !enCancha) return { error: "Entrá a una sala con un partido en juego y tocá Medir de nuevo." };
  const enTodos = async (codigo) => { for (const m of juego.webContents.mainFrame.framesInSubtree) { const r = await m.executeJavaScript(codigo).catch(() => null); if (r) return r; } return null; };
  if (!(await enTodos("!!window.__cero&&(__cero.olvidar(),true)"))) return { error: "Con las mejoras adentro del juego apagadas no se puede medir." };
  await new Promise((r) => setTimeout(r, 6000));
  const r = await enTodos("window.__cero?__cero.resumen():null");
  if (!r || !(r.fps > 0)) return { error: "No llegó a dibujar nada: fijate que haya un partido en juego." };
  const con = videoAhora.motorPlaca ? "placa" : "comun", clave = `${con}-${ajustes.fps || 0}`, n = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
  const una = { clave, motor: con, dibujo: r.dibujo || "Canvas 2D", tope: ajustes.fps || 0, fps: Math.round(r.fps), bajo1: Math.round(r.bajo1), tirones: r.tirones, tecla: n(r.tecla), t: Date.now() };
  ajustes.medidasFps = [una, ...(Array.isArray(ajustes.medidasFps) ? ajustes.medidasFps : []).filter((x) => x.clave !== clave)].slice(0, 8); guardarAjustes();
  return { medidas: ajustes.medidasFps, ahora: clave };
});
// la ventana de los menús y la de la cancha (ventanas.js)
let dos = null, tElegir = null;
function elegirVentana() {
  if (!videoAhora.libre || !dos) return;
  clearTimeout(tElegir); tElegir = setTimeout(() => {
    if (!ventana || ventana.isDestroyed() || ssAntes) return;
    dos.pasar(enCancha || entrenar.activo() ? "libre" : "comun");
  }, 60);
}
function crearVentana() {
  nativeTheme.themeSource = "dark";  // Windows dibuja la barra de arriba negra (no blanca ni del color de acento)
  const antes = video.dondeEstaba(ajustes.ventanaDonde, screen.getAllDisplays());
  // para abrir la próxima vez donde la dejaste
  let anotar = null;
  const guardarDonde = () => { clearTimeout(anotar); if (!ventana || ventana.isDestroyed?.() || ventana.isFullScreen() || ventana.isMinimized()) return;
    if (ssAntes) return; ajustes.ventanaDonde = { ...mismoLugar(dos.lugar(), ajustes.ventanaDonde), maximizada: ventana.isMaximized() }; guardarAjustes(); };
  const donde = () => { clearTimeout(anotar); anotar = setTimeout(guardarDonde, 800); };
  dos = dosVentanas({ app, crear: (cual, show) => {
    const w = new BaseWindow({ width: 1440, height: 860, ...(antes || {}), minWidth: 1000, minHeight: 620, backgroundColor: "#0b0b0b", show,
                               title: "River Haxball", autoHideMenuBar: true,
                               icon: nativeImage.createFromPath(path.join(__dirname, "recursos", "icono.png")) });
    w.setMenu?.(null); eventosVentana(w); return w;
  }, alPasar: (w, cual, foco) => {
    ventana = w; ultimoEstadoBot = null; ponerBarraDeTareas(); acomodar(); donde();
    interfaz?.webContents.send("libre", cual === "libre" ? Math.round(hzMonitor()) : 0);
    for (const ms of [90, 350, 900]) setTimeout(acomodar, ms);  // Windows a veces avisa el tamaño final un rato después de mostrarla
    if (foco) panelAbierto ? interfaz?.webContents.focus() : entrenar.activo() ? entrenar.enfocar() : juego?.webContents.focus();
  } });
  ventana = dos.empezar();
  if (ajustes.ventanaDonde?.maximizada) ventana.maximize();
  if (ajustes.abrirCompleta === true) { pantallaCompleta = true; dos.anotar(!!ajustes.ventanaDonde?.maximizada); ventana.setFullScreen(true); }
  function eventosVentana(w) {
    const mia = (f) => () => { if (w === ventana) f(); };
    for (const q of ["resize", "move", "maximize", "unmaximize"]) w.on(q, mia(donde));
    let luego = null; w.on("resize", mia(() => { acomodar(); clearTimeout(luego); luego = setTimeout(acomodar, 120); }));  // el aviso puede llegar antes que el tamaño nuevo
    w.on("focus", mia(() => w.flashFrame(false)));
    for (const q of ["show", "restore"]) w.on(q, mia(elegirVentana));
    // se puede salir de la pantalla completa sin F11 (Win + flecha, por ejemplo): si no se mira, la barra de arriba seguía escondida
    for (const q of ["enter-full-screen", "leave-full-screen", "resize"]) w.on(q, mia(() => { const si = w.isFullScreen(); if (si !== pantallaCompleta) { pantallaCompleta = si; if (interfaz && juego) acomodar(); } }));
    w.on("close", mia(guardarDonde)); w.on("closed", mia(() => alCerrarVentana()));
  }
  interfaz = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-interfaz.js"), contextIsolation: true, sandbox: true,
                                                     backgroundThrottling: false } });  // los fundidos siguen aunque la ventana quede atrás
  interfaz.setBackgroundColor("#00000000");
  juego = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-juego.js"), contextIsolation: true, sandbox: true,
                                                  nodeIntegrationInSubFrames: true, backgroundThrottling: false } });
  ponerConexion();
  juego.setBackgroundColor("#0b0b0b");  // mientras carga Haxball se ve el negro de River, no un blanco
  ventana.contentView.addChildView(juego);
  ventana.contentView.addChildView(interfaz);
  interfaz.webContents.loadFile(path.join(__dirname, "interfaz.html"));
  vigilarDescargas(juego.webContents.session);
  // las mejoras de River adentro del juego (parches_juego.js): sólo toca game-min.js; todo lo demás pasa igual
  try { parchesJuego.instalar(juego.webContents.session, { activo: () => ajustes.parchesJuego !== false, motor: paraMotor, liviana: () => ajustes.paginaLiviana !== false && !livianaFalla }); }
  catch (e) { console.error("parches del juego:", e.message); }
  juego.webContents.session.webRequest.onBeforeRequest(FILTRO_ANUNCIOS, (detalle, responder) =>
    responder({ cancel: ajustes.sinAnuncios !== false }));
  juego.webContents.loadURL(HAXBALL);
  acomodar();
  function alCerrarVentana() {
    // con BaseWindow, Electron no cierra solo lo de adentro: si no, Haxball seguiría en la sala de fondo
    try { entrenar.cerrar(); } catch { /* que el cierre nunca quede a medias */ }
    for (const vista of [juego, interfaz]) { try { vista?.webContents.close(); } catch { /* ya estaba cerrada */ } }
    ventana = interfaz = juego = null; clearTimeout(tElegir); dos.cerrar();
    ssAntes = null; try { ssGuia?.destroy(); } catch { /* ya estaba */ } ssGuia = null;
    cartelAbierto = false;
    partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
    actualizarPresencia();
    amigos?.cerrar();
    if (!bandeja) app.quit();  // con «Arrancar con Windows» queda en la bandeja y sigue avisando de los partidos
  }
  ponerBarraDeTareas();

  const afuera = (url) => { if (!esHaxball(url)) { abrirWeb(url); return true; } return false; };
  juego.webContents.setWindowOpenHandler(({ url }) => { if (!afuera(url)) juego.webContents.loadURL(url); return { action: "deny" }; });
  juego.webContents.on("will-navigate", (e, url) => { if (afuera(url)) e.preventDefault(); });
  juego.webContents.on("did-navigate", (e, url) => { vigilarLiviana(url); anotarSala(url); if (enCancha) { enCancha = false; acomodar(); } });
  juego.webContents.on("did-fail-load", (e, cod, que, url, principal) => { if (principal && cod !== -3) interfaz?.webContents.send("juego", { tipo: "sin-red" }); });
  juego.webContents.on("did-navigate-in-page", (e, url) => anotarSala(url));
  interfaz.webContents.setWindowOpenHandler(({ url }) => { abrirWeb(url); return { action: "deny" }; });
  interfaz.webContents.on("before-input-event", atajos);
  juego.webContents.on("page-title-updated", (e) => { e.preventDefault(); ventana.setTitle("River Haxball"); });
}

// ---------- lo que piden la interfaz y el juego ----------
// el juego (Haxball) recibe los ajustes sin las claves de identidad de los perfiles: esas sólo las ve la interfaz de River
const kitsParaJuego = () => { const k = camisetas.paraCapa(ajustes.camisetas); if (!k) return null; const l = camisetas.limpiar(ajustes.camisetas); return { ...k, fondoRojo: camisetas.degrade(l.rojo), fondoAzul: camisetas.degrade(l.azul) }; };
const ajustesParaJuego = () => ({ ...ajustes, acento: colorTema.acento(ajustes.colorTema), kits: kitsParaJuego(), mapaTeclas: teclas.mapa(ajustes.teclas, ajustes.macros), perfiles: (ajustes.perfiles || []).map(({ clave, ...resto }) => ({ ...resto, conClave: !!clave })) });
const esDelJuego = (e) => juego && e.sender === juego.webContents;
ipcMain.handle("ajustes", (e) => (esDelJuego(e) ? ajustesParaJuego() : { ...ajustes }));
ipcMain.handle("video-ahora", () => ({ ...videoAhora, volvio: arranqueVideo.volvio }));
ipcMain.handle("reiniciar-app", () => { video.anduvo(MARCA_VIDEO); app.relaunch(); app.exit(0); });
ipcMain.on("ajustes-ya", (e) => { e.returnValue = ajustesParaJuego(); });  // el juego, antes de que arranque Haxball
ipcMain.handle("version", () => app.getVersion());
// modo Entrenar: partido contra la IA de River en una ventana aparte, con el nick y el avatar del perfil activo
const partidosEnteros = new Map();
const partidoEntero = async (id) => { if (!partidosEnteros.has(id)) { const r = await fetch(`${PAGINA_ARCHIVOS}/partidos/${id}.json`, { signal: AbortSignal.timeout(12000) }).catch(() => null); if (r?.ok) partidosEnteros.set(id, await r.json().catch(() => null)); } return partidosEnteros.get(id); };
entrenar.registrar({
  mapas: () => misMapas,
  consejos: async () => {  // qué te conviene practicar, por tus últimos partidos (consejero.js)
    const nick = (ajustes.perfiles || []).find((x) => x.id === ajustes.perfilActivo)?.nombre; if (!nick) return { sinPerfil: true };
    await traerProximos(); if (!datosClub) return { error: true };
    const ids = (datosClub.resultados || []).filter((r) => /^\d{5,25}$/.test(String(r.id))).sort((a, b) => b.ts - a.ts).slice(0, 30).map((r) => String(r.id));
    const l = await Promise.all(ids.map(partidoEntero));
    return { nick, ...require("./consejero").aconsejar(l.filter(Boolean), nick) };
  },
  // «Ensayar al rival» (ensayo.js): sin nombre, la lista (el próximo primero); con nombre, cómo juegan
  ensayo: async (nombre) => {
    await traerProximos(); if (!datosClub) return { error: "No se pudo traer la lista. Fijate si tenés internet." };
    const llave = (t) => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const l = (datosClub.resultados || []).filter((r) => r.rec_pagina && /^\d{5,25}$/.test(String(r.id))), con = l.filter((r) => llave(r.rival)), prox = proximos.find((p) => p.ts * 1000 > Date.now() && llave(p.rival));
    if (!nombre) {
      const m = new Map(); for (const r of con) { const k = llave(r.rival), x = m.get(k) || { nombre: r.rival, pj: 0 }; x.pj++; m.set(k, x); }
      const k = prox && llave(prox.rival); return { rivales: [...m].map(([q, x]) => ({ ...x, proximo: q === k })).sort((a, b) => b.proximo - a.proximo || b.pj - a.pj), sinDatos: prox && !m.has(k) ? prox.rival : null };
    }
    const todos = await Promise.all(l.slice(0, 40).map(async (r) => ({ r, modo: r.modo, d: await partidoEntero(String(r.id)) }))), k = llave(nombre);
    const e = require("./ensayo").estilo(todos.filter((x) => x.d && llave(x.r.rival) === k), todos.filter((x) => x.d && llave(x.r.rival) !== k));
    return e ? { nombre, ...e } : { error: "No pude traer los partidos contra ellos. Probá de nuevo." };
  },
  desafio: async () => {  // la jugada de la semana (desafio.js), siempre desde el que hizo el gol
    await traerProximos();
    const { semana, lista } = require("./desafio").candidatas(datosClub?.resultados);
    for (const x of lista.slice(0, 4)) try { const j = await pedirJugada(x.r, x.i); return { ...j, yo: quienSos(j, ""), desafio: semana }; } catch (e) { console.error("desafío:", e.message); }
    return { error: datosClub ? "Esta semana no hay ninguna jugada con la rec guardada." : "No se pudo traer la jugada. Fijate si tenés internet." };
  },
  atajo: (tecla) => atajo(tecla),
  ritmo: () => (videoAhora.libre ? Math.min(1000, ajustes.fps || Math.round(hzMonitor())) : 0),
  alSalir: (de) => interfaz?.webContents.send("volver", de),  // vuelve a la pantalla de River de la que salió, no a la lista de Haxball
  ventana: () => ventana,
  sala: () => ({ enSala: partido.enSala, nombre: partido.nombre || "" }),
  acomodar: () => acomodar(),
  chatSala: (texto) => aLosMarcos("sala-chica-mandar", texto),
  alCambiar: (si) => { acomodar(); if (!si) juego?.webContents.focus(); amigos?.cambio(); interfaz?.webContents.send("entrenando", !!si); },  // al abrir o cerrar la cancha de Entrenar, Haxball se esconde o vuelve
  perfil: () => {
    const p = (ajustes.perfiles || []).find((x) => x.id === ajustes.perfilActivo);
    return p ? { nombre: p.nombre, avatar: p.avatar } : {};
  },
  // las teclas, la extrapolación y los sonidos que tenés en Haxball (si Haxball no cargó todavía, los de siempre)
  haxball: async () => {
    const marco = marcosHaxball()[0];
    const crudos = marco ? await marco.executeJavaScript(`(() => { const o = {}; for (const k of ${JSON.stringify(ajustesHaxball.CLAVES)}) o[k] = localStorage.getItem(k); return o; })()`).catch(() => null) : null;
    const v = ajustesHaxball.leer(crudos || {});
    return { teclas: v.player_keys, extrapolacion: v.extrapolation, sonido: { volumen: v.sound_volume, juego: v.sound_main, hinchada: v.sound_crowd } };
  },
  usarExtrapolation: (n) => haxballAjustes("aplicar", { extrapolation: n }),
  // las imágenes y los sonidos de Haxball, de la misma carpeta de haxball.com de donde los carga el juego
  archivosHaxball: () => archivosHaxball(),
});
ipcMain.on("riel-ya", (e) => { e.returnValue = 0; });  // con la barra arriba, los menús de Haxball ya quedan al medio
ipcMain.on("completa-ya", (e) => { e.returnValue = pantallaCompleta; });
ipcMain.on("en-cancha", (e, si) => {
  if (!juego || e.sender !== juego.webContents) return;
  si = !!si;
  if (si === enCancha) return;
  enCancha = si;
  if (ventana && interfaz) acomodar();
});
let logoRiver = null;  // el logo de River Haxball para la pantalla de inicio de Haxball
ipcMain.on("logo-river", (e) => {
  if (logoRiver === null) { try { logoRiver = "data:image/png;base64," + fs.readFileSync(RECURSO("logo.png")).toString("base64"); } catch { logoRiver = ""; } }
  e.returnValue = logoRiver;
});
let fuentesRiver = null;  // las letras de River Haxball para el tema de Haxball (se leen una vez)
ipcMain.on("fuentes-river", (e) => {
  if (!fuentesRiver) {
    fuentesRiver = {};
    for (const peso of [600, 800]) {
      try { fuentesRiver[peso] = fs.readFileSync(RECURSO(`BarlowCondensed-${peso}.ttf`)).toString("base64"); } catch { /* sin esa letra */ }
    }
  }
  e.returnValue = fuentesRiver;
});
// lo último que cambiaste en Ajustes se puede volver atrás (Ctrl+Z o «Deshacer»). Lo que se arrastra cuenta como un solo cambio.
const SIN_DESHACER = new Set(["perfiles", "perfilActivo", "discordCuenta", "salasRecientes", "salasFavoritas", "favoritasLista", "carpetaBot", "silenciados"]);
let cambiosHechos = [];
function anotarCambio(cambios) {
  const claves = Object.keys(cambios || {}).filter((k) => !SIN_DESHACER.has(k) && JSON.stringify(ajustes[k]) !== JSON.stringify(cambios[k])); if (!claves.length) return;
  const u = cambiosHechos.at(-1), junto = claves.join();
  if (u && u.junto === junto && Date.now() - u.cuando < 1200) { u.cuando = Date.now(); return; }
  cambiosHechos.push({ junto, cuando: Date.now(), antes: Object.fromEntries(claves.map((k) => [k, ajustes[k] === undefined ? null : structuredClone(ajustes[k])])) }); cambiosHechos = cambiosHechos.slice(-30);
}
ipcMain.handle("deshacer-ajuste", () => cambiosHechos.pop()?.antes || null);
ipcMain.handle("guardar-ajustes", (e, cambios, deshaciendo) => {
  if (!cambios || typeof cambios !== "object" || Array.isArray(cambios)) return esDelJuego(e) ? ajustesParaJuego() : { ...ajustes };
  if (!esDelJuego(e) && !deshaciendo) anotarCambio(cambios);
  Object.assign(ajustes, cambios);
  guardarAjustes();
  if (["discordPresencia", "discordAppId", "discordMostrarSala", "discordUnirse"].some((k) => k in cambios)) configurarDiscord();
  if ("arrancarConWindows" in cambios) ponerArranque();
  if ("tamInterfaz" in cambios) acomodar();
  if ("conexion" in cambios) ponerConexion();
  if ("teclas" in cambios) ajustes.teclas = teclas.limpiarTeclas(ajustes.teclas);
  if ("macros" in cambios) ajustes.macros = teclas.limpiarMacros(ajustes.macros);
  if ("camisetas" in cambios) ajustes.camisetas = camisetas.limpiar(ajustes.camisetas);
  if ("cantos" in cambios) { ajustes.cantos = cantos.limpiar(ajustes.cantos); if (!ajustes.cantos.partido && !ajustes.cantos.gol) callar(); }
  aLosMarcos("ajustes", ajustesParaJuego());
  if (esDelJuego(e)) interfaz?.webContents.send("ajustes", ajustes);  // que el panel no se quede con lo viejo y lo pise
  return esDelJuego(e) ? ajustesParaJuego() : { ...ajustes };
});
ipcMain.handle("abrir-carpeta", () => { fs.mkdirSync(carpetaBase(), { recursive: true }); return shell.openPath(carpetaBase()); });
ipcMain.handle("estado-bot", () => estadoBot());
async function accionBot(orden) {
  const { estado } = await estadoBot();
  if (estado === "cerrado") {
    if (orden !== "prender" && orden !== "mostrar") return { ok: false, mensaje: "River Bot está cerrado." };
    return abrirRiverBot(orden === "mostrar");
  }
  if (estado === "viejo" && orden !== "mostrar") {
    return { ok: false, mensaje: "Tu River Bot es de una versión vieja y no entiende esta orden. Cerralo (clic derecho en el escudo, al lado del reloj → Salir) y abrilo de nuevo." };
  }
  const r = await hablarConBot(orden);
  return r ? { ok: true } : { ok: false, mensaje: "River Bot no contestó." };
}
ipcMain.handle("accion-bot", (e, orden) => accionBot(orden));
ipcMain.handle("elegir-carpeta-bot", async () => (await elegirCarpetaBot()) || ajustes.carpetaBot || "");
ipcMain.handle("carpeta-bot", () => buscarCarpetaBot() || "");
ipcMain.handle("sala", (e, texto) => { entrenar.cerrar(); interfaz?.webContents.send("cerrar-inicio"); abrirSala(texto); juego.webContents.focus(); });
ipcMain.handle("panel", (e, abierto) => { panelAbierto = !!abierto; acomodar();
  if (!abierto) entrenar.activo() ? entrenar.enfocar() : juego.webContents.focus(); });
ipcMain.on("entrando", (e, si) => { if (!interfaz || e.sender !== interfaz.webContents) return; entrandoSala = !!si; acomodar(); if (!si && !entrenar.activo() && !panelAbierto) juego?.webContents.focus(); });
ipcMain.handle("enfocar-juego", () => juego.webContents.focus());
ipcMain.handle("pagina-club", () => shell.openExternal(PAGINA));
ipcMain.handle("estado-discord", () => estadoDiscord);
ipcMain.handle("proximo-partido", async () => {
  await traerProximos();
  return proximos.find((p) => p.ts * 1000 > Date.now() - 3 * 3600 * 1000) || null;
});
// el server de Discord como se ve en las invitaciones (ícono, nombre, descripción, en línea y miembros): lo da la
// API pública de invitaciones de Discord, sin bot ni clave. Se pide como mucho cada 10 minutos.
let servidorDiscord = null, servidorPedido = 0;
async function traerServidor(invitacion) {
  const codigo = String(invitacion || "").match(/(?:discord\.gg|discord\.com\/invite)\/([\w-]+)/i)?.[1];
  if (!codigo) return null;
  if (servidorDiscord && Date.now() - servidorPedido < 10 * 60 * 1000) return servidorDiscord;
  servidorPedido = Date.now();
  try {
    const r = await fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(codigo)}?with_counts=true`, { cache: "no-store" });
    if (!r.ok) return servidorDiscord;
    const d = await r.json();
    const g = d.guild || {};
    servidorDiscord = {
      nombre: g.name || null, descripcion: g.description || null,
      icono: g.id && g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${g.icon.startsWith("a_") ? "gif" : "png"}?size=128` : null,
      enLinea: d.approximate_presence_count ?? null, miembros: d.approximate_member_count ?? null,
    };
  } catch { /* sin internet: queda lo de antes */ }
  return servidorDiscord;
}

// ---------- noticias: las de River (Google Noticias, sin clave) y las del club (#noticias, vía River Bot) ----------
// De las de River sólo se muestran el título, el medio y la hora; al tocarla se abre la nota en el navegador.
const RSS_RIVER = "https://news.google.com/rss/search?q=%22River+Plate%22+when:7d&hl=es-419&gl=AR&ceid=AR:es-419";
let noticiasRiver = [], noticiasPedidas = 0;
const entidades = (t) => String(t || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (x, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
function leerRss(xml) {
  const items = [];
  for (const [, item] of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const campo = (n) => entidades(item.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1]);
    const medio = campo("source");
    let titulo = campo("title");
    if (medio && titulo.endsWith(` - ${medio}`)) titulo = titulo.slice(0, -(medio.length + 3));  // Google le suma « - Medio»
    const link = campo("link"), ts = Date.parse(campo("pubDate"));
    if (titulo && /^https:\/\//.test(link)) items.push({ titulo, medio, link, ts: Number.isFinite(ts) ? Math.round(ts / 1000) : null });
  }
  return items.sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 20);
}
async function traerNoticiasRiver() {
  if (Date.now() - noticiasPedidas < 15 * 60 * 1000 && noticiasRiver.length) return noticiasRiver;
  noticiasPedidas = Date.now();
  try {
    const r = await fetch(RSS_RIVER, { headers: { "Accept-Language": "es-AR,es;q=0.9" } });
    if (r.ok) { const lista = leerRss(await r.text()); if (lista.length) noticiasRiver = lista; }
  } catch { /* sin internet: quedan las de antes */ }
  return noticiasRiver;
}
ipcMain.handle("noticias", async () => {
  const [river] = await Promise.all([traerNoticiasRiver(), traerProximos()]);
  return { river, club: (datosClub?.noticias || []).map(({ texto, ts, autor, link, imagen }) => ({ texto, ts, autor, link, imagen })) };
});
ipcMain.handle("abrir-noticia", (e, url) => {
  // sólo notas de Google Noticias o mensajes del Discord del club
  if (/^https:\/\/(news\.google\.com|discord\.com)\//i.test(String(url || ""))) shell.openExternal(url);
});

// para la columna de River al lado de la lista de salas: lo mismo que muestra la página del club
// ---------- el Inicio nuevo (noche.js): el último partido, el gol de fondo y los escudos ----------
const CLUB = require("./club.json");
const escudos = require("./escudos").crear({ carpeta: path.join(app.getPath("userData"), "escudos"), pagina: PAGINA_ARCHIVOS });
const golDeFondo = require("./gol_fondo").crear({ carpeta: path.join(app.getPath("userData"), "inicio"), pagina: PAGINA_ARCHIVOS });
let escudosPedidos = 0;
function clubesConocidos() {
  const n = [...proximos.map((p) => p.rival), ...(datosClub?.resultados || []).map((r) => r.rival)];
  return n.filter((x) => x && x !== "???");
}
ipcMain.handle("inicio-datos", async () => {
  await traerProximos();
  if (Date.now() - escudosPedidos > 30 * 60 * 1000) { escudosPedidos = Date.now(); escudos.traer().then((si) => si && interfaz?.webContents.send("escudos")); }
  const u = (datosClub?.resultados || [])[0];
  return {
    club: { nombre: CLUB.nombre, corto: CLUB.corto, escudo: CLUB.escudo, colores: CLUB.colores },
    proximo: proximos.find((p) => p.ts * 1000 > Date.now() - 2 * 3600 * 1000) || null,
    ultimo: u ? { rival: u.rival, gf: u.gf, gc: u.gc, ts: u.ts, tipo: u.tipo, liga: u.liga, df: !!u.df, figura: u.figura || "", id: u.id, rec: !!u.rec_pagina,
      goles: (u.goles_detalle || []).slice(0, 30).map((g) => ({ t: g.t, nuestro: !!g.river, autor: g.autor || "", contra: !!g.contra })) } : null,
    racha: (datosClub?.resultados || []).filter((r) => Number.isFinite(r.gf) && Number.isFinite(r.gc)).slice(0, 6).map((r) => (r.gf > r.gc ? "g" : r.gf < r.gc ? "p" : "e")),
    sala: salaDelPartido, enSala: partido.enSala,
  };
});
// «Rejugá tu jugada»: el gol i de un partido, en la cancha de Entrenar
const { crear: crearRejugar, quienSos } = require("./rejugar");
const pedirJugada = crearRejugar({ carpeta: path.join(app.getPath("userData"), "jugadas"), pagina: PAGINA_ARCHIVOS });
ipcMain.handle("rejugar", async (e, id, i) => {
  try {
    await traerProximos();
    const r = (datosClub?.resultados || []).find((x) => String(x.id) === String(id));
    if (!r) return { error: "No encontré ese partido." };
    const j = await pedirJugada(r, Number(i));
    const p = (ajustes.perfiles || []).find((x) => x.id === ajustes.perfilActivo);
    j.yo = quienSos(j, p?.nombre);
    interfaz?.webContents.send("cerrar-inicio"); entrenar.rejugar(j);
    return { bien: true };
  } catch (err) { console.error("Rejugar:", err.message); return { error: `No pude armar la jugada: ${err.message}.` }; }
});
ipcMain.handle("partidos", async () => {
  await traerProximos();
  if (!datosClub) return null;
  return { ranking: (datosClub.ranking || []).slice(0, 10).map((x) => ({ puesto: Number(x.puesto) || 0, nombre: String(x.nombre || ""), elo: Number(x.elo) || 0, cambio: Number(x.cambio) || 0 })), partidos: (datosClub.resultados || []).filter((r) => Number.isFinite(r.gf) && Number.isFinite(r.gc)).map((r) => ({ id: String(r.id), ts: r.ts, tipo: r.tipo, liga: r.liga, modo: r.modo, rival: r.rival, gf: r.gf, gc: r.gc,
    df: !!r.df, figura: r.figura || "", posesion: r.posesion || null, rec: !!r.rec_pagina,
    goles: (r.goles_detalle || []).slice(0, 40).map((g) => ({ t: g.t, nuestro: !!g.river, autor: g.autor || "", asist: g.asist || "", contra: !!g.contra })),
    jugadas: r.rec_pagina ? (r.clips || []).filter((c) => c.g > c.d).map((c) => c.i) : [] })) };
});
// los números de un partido con rec (los mismos que muestra la página)
const numerosPartido = new Map();
ipcMain.handle("numeros", async (e, id) => {
  if (!/^\d{5,25}$/.test(String(id))) return null;
  if (!numerosPartido.has(id)) {
    try { const r = await fetch(`${PAGINA_ARCHIVOS}/partidos/${id}.json`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) return null; const d = await r.json(); numerosPartido.set(id, { river: d.river, rival: d.rival, jugadores: d.jugadores || [], tiros: (d.tiros || []).slice(0, 200) }); } catch { return null; }
  }
  return numerosPartido.get(id);
});
// el pasto y el cemento de Haxball, para la cancha de Ajustes: los de la página del club, guardados después de la primera vez
ipcMain.handle("texturas", async () => {
  const dir = path.join(app.getPath("userData"), "texturas"), out = {};
  await Promise.all(["grass", "concrete", "concrete2"].map(async (k) => {
    const f = path.join(dir, k + ".png");
    try {
      if (!fs.existsSync(f)) { const r = await fetch(`${PAGINA_ARCHIVOS}/img/cancha/${k}.png`); if (!r.ok) return; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
      out[k] = "data:image/png;base64," + fs.readFileSync(f).toString("base64");
    } catch { /* sin internet: va el color liso */ }
  }));
  return out;
});
ipcMain.handle("inicio-gol", () => golDeFondo(datosClub?.resultados));
ipcMain.handle("ver-partido", (e, id) => { if (/^\d{5,25}$/.test(String(id))) shell.openExternal(`${PAGINA.replace(/\/$/, "")}/partido.html?id=${id}`); });
ipcMain.handle("escudos", async (e, accion, dato) => {
  if (accion === "lista") return escudos.lista([...clubesConocidos(), ...(Array.isArray(dato) ? dato.map(String) : [])]);
  let r = null;
  if (accion === "borrar") r = { ok: escudos.borrar(dato) };
  else if (accion === "soltar") r = escudos.guardar((Array.isArray(dato) ? dato : []).slice(0, 200));
  else if (accion === "elegir") {
    const d = await dialog.showOpenDialog(ventana, { title: "Elegí los escudos (podés marcar varios)", properties: ["openFile", "multiSelections"], filters: [{ name: "Imágenes", extensions: ["png", "webp", "jpg", "jpeg", "svg", "gif"] }] });
    if (d.canceled) return null;
    r = escudos.guardar(d.filePaths.slice(0, 200).map((f) => ({ nombre: dato && d.filePaths.length === 1 ? dato + path.extname(f) : path.basename(f), bytes: fs.statSync(f).size > 4e6 ? null : fs.readFileSync(f) })));
  }
  if (r) interfaz?.webContents.send("escudos");
  return r;
});

// ---------- !ss: todo acomodado para la captura de la firma (ss.js) ----------
const ss = require("./ss");
let ssAntes = null, ssGuia = null;
async function armarSS() {
  if (!ventana || !partido.enSala) return { ok: false, mensaje: "Primero entrá a la sala: en la captura se tiene que ver su nombre y tu nick." };
  if (ssAntes) return { ok: true };
  mostrarVentana();
  ssAntes = { completa: ventana.isFullScreen(), maximizada: dos.maximizada(), bounds: dos.lugar(), minimo: ventana.getMinimumSize(), discord: null };
  const pantalla = screen.getDisplayMatching(ventana.getBounds()), r = ss.repartir(pantalla.workArea);
  if (panelAbierto || visorAbierto) interfaz?.webContents.send("cerrar-todo");
  if (ssAntes.completa) { pantallaCompleta = false; ventana.setFullScreen(false); await new Promise((ok) => setTimeout(ok, 500)); }
  if (!ventana) return { ok: false };
  if (ventana.isMaximized()) ventana.unmaximize();
  ventana.setMinimumSize(640, 480);
  ventana.setBounds(r.app); acomodar();
  aLosMarcos("ss", true);
  mostrarGuiaSS(pantalla, "Acomodando Discord…");
  // tu perfil: Discord lo abre con su propio link. Sin la cuenta vinculada no se sabe cuál es.
  const id = /^\d{15,22}$/.test(ajustes.discordCuenta?.id || "") ? ajustes.discordCuenta.id : null;
  await shell.openExternal(id ? `discord://-/users/${id}` : "discord://").catch(() => {});
  const fisico = process.platform === "win32" ? screen.dipToScreenRect(null, r.discord) : r.discord;
  const d = await ss.moverPrograma(ss.DISCORD, fisico);
  if (!ssAntes || !ventana) return { ok: false };  // lo cortaste mientras tanto
  ssAntes.discord = d.ok ? d : null;
  if (id) await shell.openExternal(`discord://-/users/${id}`).catch(() => {});  // al achicarse, Discord a veces cierra el perfil
  setTimeout(() => { if (ssAntes && ventana) { ventana.moveTop(); ventana.focus(); aLosMarcos("ss", true); ssGuia?.moveTop(); } }, 700);
  mostrarGuiaSS(pantalla, !d.ok ? "No encontré Discord abierto: ponelo a la izquierda." : id ? "" : "Vinculá tu Discord en Perfiles y la próxima se abre tu perfil solo.");
  return { ok: true };
}
async function volverDeSS() {
  const a = ssAntes; if (!a) return;
  ssAntes = null;
  try { ssGuia?.destroy(); } catch { /* ya no estaba */ } ssGuia = null;
  aLosMarcos("ss", false);
  if (a.discord) ss.moverPrograma(ss.DISCORD, a.discord, { maximizada: a.discord.maximizada });
  if (!ventana || ventana.isDestroyed?.()) return;
  ventana.setMinimumSize(...a.minimo); ventana.setBounds(a.bounds);
  if (a.maximizada) ventana.maximize();
  if (a.completa) { pantallaCompleta = true; ventana.setFullScreen(true); }
  dos.quedar(a.completa, a.maximizada); elegirVentana();  // si saliste de la sala en el medio, recién ahora se cambia de ventana
  acomodar(); juego?.webContents.focus();
}
// la barra con la cámara va arriba de todas las apps, en el borde de arriba de la pantalla, y Windows no la deja salir en las capturas
let ssPantalla = null, ssFoto = null;
function mostrarGuiaSS(pantalla, nota) {
  ssPantalla = pantalla;
  if (!ssGuia || ssGuia.isDestroyed()) {
    const a = pantalla.workArea, ancho = Math.min(470, a.width), alto = 108;
    ssFoto = null;
    ssGuia = new BrowserWindow({ width: ancho, height: alto, x: Math.round(a.x + (a.width - ancho) / 2), y: a.y + 8, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true,
      focusable: true, show: false, backgroundColor: "#260e16", webPreferences: { preload: path.join(__dirname, "preload-ss.js"), contextIsolation: true, sandbox: true } });
    ssGuia.setAlwaysOnTop(true, "screen-saver");
    ssGuia.setContentProtection(true);
    ssGuia.loadFile(path.join(__dirname, "ss.html"));
    ssGuia.once("ready-to-show", () => ssGuia?.showInactive());
    ssGuia.on("closed", () => { ssGuia = null; volverDeSS(); });
  }
  const mandar = () => ssGuia?.webContents.send("nota", nota);
  ssGuia.webContents.isLoading() ? ssGuia.webContents.once("did-finish-load", mandar) : mandar();
}
// la foto de la pantalla entera (con la barra de Windows y la hora): queda copiada y guardada
async function sacarSS() {
  const p = screen.getAllDisplays().find((x) => x.id === ssPantalla?.id) || screen.getPrimaryDisplay(), g = ssGuia;
  try {
    g?.hide(); await esperar(200);  // Windows ya no la deja salir en la foto; esto es por si alguno la muestra como un rectángulo negro
    const foto = await ss.sacarFoto(desktopCapturer, p);
    if (!foto) return { ok: false };
    const dir = path.join(carpetaBase(), "SS"); fs.mkdirSync(dir, { recursive: true });
    ssFoto = path.join(dir, `SS-${fechaRec()}${String(new Date().getSeconds()).padStart(2, "0")}.png`);
    fs.writeFileSync(ssFoto, foto.toPNG()); clipboard.writeImage(foto);
    return { ok: true };
  } catch (err) { console.error("SS:", err.message); return { ok: false }; }
  finally { if (g && !g.isDestroyed()) g.showInactive(); }
}
const deLaGuia = (e) => ssGuia && e.sender === ssGuia.webContents;
ipcMain.handle("ss-sacar", (e) => (deLaGuia(e) ? sacarSS() : { ok: false }));
ipcMain.on("ss-carpeta", (e) => { if (deLaGuia(e) && ssFoto) shell.showItemInFolder(ssFoto); });
ipcMain.handle("ss", () => armarSS());
ipcMain.on("ss-volver", (e) => { if (ssGuia && e.sender === ssGuia.webContents) volverDeSS(); });

// ---------- el link del aviso de Discord: riverhaxball://sala/CODIGO entra directo ----------
let salaDelPartido = null;  // la que llegó por el aviso: el Inicio la usa para «Entrar a la sala»
const linkDe = (argv) => (argv || []).map((a) => /^riverhaxball:\/\/sala\/([\w-]{6,30})\/?$/i.exec(String(a))?.[1]).find(Boolean) || null;
function entrarPorLink(codigo) {
  salaDelPartido = codigo;
  mostrarVentana();
  const ir = () => { entrenar.cerrar(); interfaz?.webContents.send("cerrar-inicio"); abrirSala(codigo); juego?.webContents.focus(); };
  if (interfaz?.webContents.isLoading()) interfaz.webContents.once("did-finish-load", () => setTimeout(ir, 300)); else ir();
}

ipcMain.handle("club-resumen", async () => {
  await traerProximos();
  if (!datosClub) return null;
  const d = datosClub;
  const servidor = await traerServidor(d.invitacion);
  return {
    servidor,
    proximo: proximos.find((p) => p.ts * 1000 > Date.now() - 3 * 3600 * 1000) || null,
    resultados: (d.resultados || []).slice(0, 5).map((r) => ({ gf: r.gf, gc: r.gc, rival: r.rival, ts: r.ts })),
    record: d.record || null, invitacion: d.invitacion || null, miembros: d.discord?.miembros || null,
  };
});
ipcMain.handle("abrir-discord", () => {
  const link = datosClub?.invitacion;
  if (link && /^https:\/\/(discord\.gg|discord\.com\/invite)\//i.test(link)) shell.openExternal(link);
});
ipcMain.handle("favorita", (e, codigo) => {
  const ya = ajustes.salasFavoritas.some((s) => s.codigo === codigo);
  if (ya) ajustes.salasFavoritas = ajustes.salasFavoritas.filter((s) => s.codigo !== codigo);
  else {
    const reciente = ajustes.salasRecientes.find((s) => s.codigo === codigo);
    ajustes.salasFavoritas = [...ajustes.salasFavoritas, { codigo, nombre: reciente?.nombre || "" }].slice(0, 20);
  }
  guardarAjustes();
  return ajustes;
});
ipcMain.handle("auth", (e, accion) => manejarAuth(accion));
ipcMain.handle("probar-festejo", (e, tipo) => aLosMarcos("festejo", { tipo }));
ipcMain.handle("diagnostico", async () => {
  // Guarda cómo arma Haxball la pantalla (HTML) y qué dibuja en la cancha durante unos segundos.
  // Con eso se puede cambiar la cara de las pantallas de Haxball y hacer pelotas, avatar con imagen, estadio y palo.
  const partes = [`<!-- River Haxball · diagnóstico · ${new Date().toISOString()} -->`];
  for (const marco of juego.webContents.mainFrame.framesInSubtree) {
    try { partes.push(`<!-- MARCO ${marco.url} -->\n` + await marco.executeJavaScript("document.documentElement.outerHTML.slice(0, 400000)")); }
    catch (err) { partes.push(`<!-- MARCO ${marco.url}: ${err} -->`); }
    try { partes.push(`<!-- DIBUJO ${marco.url} -->\n` + await marco.executeJavaScript(GRABADOR, true)); }
    catch (err) { partes.push(`<!-- DIBUJO ${marco.url}: ${err} -->`); }
  }
  const archivo = path.join(carpetaBase(), "diagnostico.html");
  fs.mkdirSync(carpetaBase(), { recursive: true });
  fs.writeFileSync(archivo, partes.join("\n\n"));
  shell.showItemInFolder(archivo);
  return archivo;
});
// ---------- los cantos de la hinchada (cantos.js) ----------
let ultimoCanto = "", cantosDe = { carpeta: null, lista: [], cuando: 0 };
function listaCantos() {
  const { carpeta } = cantos.limpiar(ajustes.cantos);
  if (cantosDe.carpeta !== carpeta || Date.now() - cantosDe.cuando > 60000) cantosDe = { carpeta, lista: cantos.listar(carpeta), cuando: Date.now() };
  return cantosDe.lista;
}
function cantar(motivo) {
  const c = cantos.limpiar(ajustes.cantos);
  if (!c[motivo]) return;
  const x = cantos.elegir(listaCantos(), c.apagados, ultimoCanto);
  if (!x) return;
  ultimoCanto = x.archivo;
  interfaz?.webContents.send("canto", { motivo, url: x.url, nombre: x.nombre, volumen: c.volumen, segundos: motivo === "gol" ? c.segundos : 0 });
}
const callar = () => interfaz?.webContents.send("canto", { motivo: "nada" });
ipcMain.handle("cantos", () => { cantosDe.cuando = 0; const c = cantos.limpiar(ajustes.cantos); return { ...c, lista: listaCantos().map(({ nombre, archivo, url }) => ({ nombre, archivo, url })) }; });
ipcMain.handle("cantos-carpeta", async () => {
  const r = await dialog.showOpenDialog(ventana, { title: "¿Dónde están tus cantos?", defaultPath: cantos.limpiar(ajustes.cantos).carpeta || app.getPath("music"), properties: ["openDirectory"] });
  if (!r.canceled && r.filePaths[0]) { ajustes.cantos = { ...cantos.limpiar(ajustes.cantos), carpeta: r.filePaths[0], apagados: [] }; guardarAjustes(); }
  return true;
});
ipcMain.on("canto-termino", () => { if (partido.enSala) cantar("partido"); });  // el que sigue, mientras estés en la sala

ipcMain.on("juego", (e, evento) => {
  if (!evento?.tipo) return;
  if (evento.tipo === "ss") return void armarSS().then((r) => { if (!r.ok && r.mensaje) aLosMarcos("nota-chat", r.mensaje); });
  if (process.env.RIVERHAX_DEBUG) console.log("[juego]", JSON.stringify(evento));
  interfaz?.webContents.send("juego", evento);
  if (evento.tipo === "silenciar") return silenciar(evento.nick, evento.quitar);
  if (evento.tipo === "sala" || evento.tipo === "nombre") nombrarSala(evento.nombre);
  if (evento.tipo === "gol" && evento.nuestro) cantar("gol");
  if (evento.tipo === "sala") cantar("partido");
  if (evento.tipo === "salir") { callar(); volverDeSS(); }
  if (evento.tipo === "empezo") {  // arrancó el partido y estás en otra ventana
    if (!ventana || ventana.isFocused() || !evento.equipo) return;
    if (ajustes.alEmpezar === "parpadea") ventana.flashFrame(true);
    else if (ajustes.alEmpezar === "frente") { if (ventana.isMinimized()) ventana.restore(); ventana.show(); ventana.focus(); juego.webContents.focus(); }
    return;
  }
  if (evento.tipo === "sala") partido = { enSala: true, codigo: null, nombre: evento.nombre || "", desde: Date.now(), rojo: 0, azul: 0, equipo: partido.equipo };
  else if (evento.tipo === "salir") {
    partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
    if (cartelPendiente) setTimeout(ofrecerActualizacion, 1500);  // la versión nueva se ofrece al salir de la sala, no en el medio
  }
  else if (evento.tipo === "marcador") Object.assign(partido, { rojo: evento.rojo, azul: evento.azul, equipo: evento.equipo || partido.equipo }), amigos?.marcador();
  else if (evento.tipo === "equipo") partido.equipo = evento.equipo;
  else if (evento.tipo === "nombre") partido.nombre = evento.nombre || partido.nombre;
  else if (evento.tipo === "codigo" && partido.enSala) {  // en qué sala estás, entres por link o por la lista
    const codigo = /^[\w-]{6,30}$/.test(evento.codigo || "") ? evento.codigo : null;
    if (partido.codigo && partido.codigo !== codigo) partido.nombre = "";  // pasaste a otra: el nombre llega enseguida
    if (codigo && codigo !== partido.codigo && ajustes.salasRecientes[0]?.codigo !== codigo) anotarSala(`?c=${codigo}`);
    Object.assign(partido, { codigo, conClave: evento.conClave === true });
    nombrarSala(partido.nombre);
  }
  else if (evento.tipo === "lista" && partido.enSala) partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };  // no pudiste entrar a la otra
  else return;
  if (entrenar.activo() && ["sala", "salir", "nombre", "codigo", "lista"].includes(evento.tipo)) entrenar.cambioSala();
  actualizarPresencia();
});

// Graba ~4 segundos de lo que Haxball dibuja en el canvas (círculos, textos, líneas, colores).
// Corre en el mundo de la página porque ahí es donde Haxball llama al canvas. Después deja todo como estaba.
const GRABADOR = `new Promise((listo) => {
  if (!document.querySelector("canvas")) return listo("sin canvas");
  const P = CanvasRenderingContext2D.prototype, nombres = ["arc","fillText","strokeText","moveTo","lineTo","drawImage",
    "setTransform","translate","scale","rotate","fill","stroke","beginPath","save","restore","clearRect","fillRect","bezierCurveTo","arcTo"];
  const orig = {}, log = []; let cuadro = 0;
  const redondo = (v) => typeof v === "number" ? Math.round(v * 100) / 100 : (typeof v === "string" ? v.slice(0, 40) : (v && v.constructor ? v.constructor.name : v));
  for (const n of nombres) { orig[n] = P[n]; P[n] = function (...a) {
    if (log.length < 60000) log.push([cuadro, n, this.canvas.width + "x" + this.canvas.height, String(this.fillStyle), String(this.strokeStyle),
      this.lineWidth, this.font, ...a.map(redondo)]);
    return orig[n].apply(this, a); }; }
  const contar = () => { cuadro++; if (cuadro < 240) requestAnimationFrame(contar); else terminar(); };
  const terminar = () => { for (const n of nombres) P[n] = orig[n]; listo(JSON.stringify({ cuadros: cuadro, llamadas: log.length, log })); };
  requestAnimationFrame(contar);
  setTimeout(terminar, 8000);
})`;

// ---------- la ventana, la bandeja y las tareas de la barra de Windows ----------
function mostrarVentana() {
  if (!ventana || ventana.isDestroyed?.()) { ventana = null; return crearVentana(); }  // si quedó una ventana cerrada a medias, se arma otra
  if (ventana.isMinimized()) ventana.restore();
  ventana.show();
  ventana.focus();
}

// «Arrancar con Windows»: arranca sin ventana, con el escudo al lado del reloj
function ponerArranque() {
  if (process.platform === "win32" || process.platform === "darwin") {
    const args = app.isPackaged ? ["--bandeja"] : [app.getAppPath(), "--bandeja"];
    app.setLoginItemSettings({ openAtLogin: !!ajustes.arrancarConWindows, path: process.execPath, args });
  }
  if (ajustes.arrancarConWindows) crearBandeja();
  else if (bandeja && ventana) { bandeja.destroy(); bandeja = null; }
}
function crearBandeja() {
  if (bandeja) return;
  bandeja = new Tray(nativeImage.createFromPath(RECURSO("icono.png")).resize({ width: 16, height: 16 }));
  bandeja.setToolTip("River Haxball");
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: "Abrir River Haxball", click: mostrarVentana },
    { label: "Volver a la última sala", click: () => hacerTarea(["--tarea=ultima-sala"]) },
    { label: "Prender River Bot", click: () => accionBot("prender") },
    { label: "Página del club", click: () => shell.openExternal(PAGINA) },
    { type: "separator" },
    { label: "Salir", click: () => { bandeja?.destroy(); bandeja = null; app.quit(); } },
  ]));
  bandeja.on("click", mostrarVentana);
}

// Clic derecho en River Haxball en la barra de tareas: tres atajos
const tareaDe = (argv) => (argv || []).find((a) => String(a).startsWith("--tarea="))?.slice(8) || null;
async function hacerTarea(argv) {
  const tarea = tareaDe(argv);
  if (!tarea) return false;
  if (tarea === "pagina") shell.openExternal(PAGINA);
  else if (tarea === "bot") await accionBot("prender");
  else if (tarea === "ultima-sala") {
    mostrarVentana();
    const ultima = ajustes.salasRecientes[0];
    if (ultima) abrirSala(ultima.codigo);
  } else return false;
  return true;
}
function ponerBarraDeTareas() {
  if (process.platform !== "win32") return;
  const programa = process.execPath, base = app.isPackaged ? [] : [`"${app.getAppPath()}"`];
  const tarea = (t, titulo, descripcion) => ({ program: programa, arguments: [...base, `--tarea=${t}`].join(" "),
                                              iconPath: programa, iconIndex: 0, title: titulo, description: descripcion });
  app.setUserTasks([
    tarea("ultima-sala", "Volver a la última sala", "Entra a la última sala de Haxball en la que estuviste"),
    tarea("bot", "Prender River Bot", "Abre River Bot y lo conecta a Discord"),
    tarea("pagina", "Página del club", "Abre la página de River Camp #5"),
  ]);
  pintarEstadoBot();
}

// El estado de River Bot en el ícono de la barra de tareas (puntito) y un botón en la miniatura
const PUNTOS = { conectado: "punto-verde.png", prendiendo: "punto-ambar.png", reconectando: "punto-ambar.png",
                 caido: "punto-rojo.png", error: "punto-rojo.png" };
const DICE = { conectado: "River Bot conectado", prendiendo: "River Bot conectando", reconectando: "River Bot reconectando",
               caido: "River Bot se cayó", error: "River Bot no pudo arrancar" };
let ultimoEstadoBot = null;
async function pintarEstadoBot() {
  if (!ventana || process.platform !== "win32") return;
  const { estado } = await estadoBot();
  if (!ventana || estado === ultimoEstadoBot) return;
  ultimoEstadoBot = estado;
  ventana.setOverlayIcon?.(PUNTOS[estado] ? nativeImage.createFromPath(RECURSO(PUNTOS[estado])) : null, DICE[estado] || "");
  const vivo = ["conectado", "prendiendo", "reconectando"].includes(estado);
  ventana.setThumbarButtons?.([
    { tooltip: vivo ? "Abrir la ventana de River Bot" : "Prender River Bot", icon: nativeImage.createFromPath(RECURSO("barra-bot.png")),
      click: () => accionBot(vivo ? "mostrar" : "prender").then(() => { ultimoEstadoBot = null; pintarEstadoBot(); }) },
    { tooltip: "Página del club", icon: nativeImage.createFromPath(RECURSO("barra-pagina.png")), click: () => shell.openExternal(PAGINA) },
  ]);
}

// ---------- avisos antes de los partidos (30 y 5 minutos antes) ----------
let proximos = [], datosClub = null;
const avisados = new Set();
async function traerProximos() {
  try {
    const r = await fetch(DATOS_CLUB, { cache: "no-store" });
    if (r.ok) { datosClub = await r.json(); proximos = datosClub.proximos || []; }
  } catch { /* sin internet: quedan los de antes */ }
  return proximos;
}
function revisarAvisos() {
  const ahora = Date.now();
  for (const p of proximos) {
    const faltan = (p.ts * 1000 - ahora) / 60000;
    for (const min of p.tipo === "ofi" ? [30, 15, 5] : [30, 5]) {
      const clave = `${p.ts}|${p.rival}|${min}`;
      // se avisa sólo si se llega a tiempo (no un aviso de «en 30 minutos» cuando faltan 10)
      if (faltan <= min && faltan > min - 4 && !avisados.has(clave)) {
        avisados.add(clave);
        if (ajustes.avisosPartido) avisarPartido(p, min);
      }
    }
  }
}
// 15 minutos antes de un ofi: qué te falta para estar listo
function loQueFalta() {
  const falta = [];
  if (!partido.enSala) falta.push("entrar a la sala");
  if (!(ajustes.perfiles || []).some((x) => x.id === ajustes.perfilActivo)) falta.push("elegir tu perfil");
  if (!ajustes.discordCuenta) falta.push("vincular tu Discord para la SS");
  if (ajustes.recSola === false) falta.push("prender las recs que se guardan solas");
  return falta.length ? `Te falta ${falta.length > 1 ? falta.slice(0, -1).join(", ") + " y " + falta.at(-1) : falta[0]}.` : "Tenés todo listo. Sacá la SS escribiendo !ss en la sala.";
}
function avisarPartido(p, min) {
  if (process.env.RIVERHAX_DEBUG) console.log("[aviso]", min, p.rival);
  if (min === 5 && ventana && !ventana.isFocused()) ventana.flashFrame(true);  // el ícono titila hasta que vuelvas
  if (!Notification.isSupported()) return;
  const tipo = p.liga || (p.tipo === "ofi" ? "Oficial" : "Amistoso");
  const n = new Notification({
    title: `En ${min} minutos: River vs ${p.rival || "rival a confirmar"}`,
    body: min === 15 ? loQueFalta() : `${tipo}${p.modo ? " · " + p.modo : ""}. ${min === 5 ? "Entrá a la sala." : "Andá preparándote."}`,
    icon: RECURSO("icono.png"),
  });
  n.on("click", () => { mostrarVentana(); setTimeout(() => interfaz?.webContents.send("abrir-panel", "jugar"), 800); });
  n.show();
}

// ---------- la rec del partido: cuando Haxball la baja, la app pregunta qué hacer ----------
// En la PC donde corre River Bot, la deja en su carpeta «Recs para subir» y el bot la sube a #recs y la analiza.
// En las demás abre #recs en Discord y la carpeta con la rec, para arrastrarla (la app no lleva ninguna clave).
const carpetaRecs = () => path.join(carpetaBase(), "Recs");
const TITULOS_REC = { ofi: "🏆 Rec del ofi", amistoso: "🤝 Rec del amistoso", entrenamiento: "🏋️ Rec del entrenamiento" };
let descargasVigiladas = false;
function vigilarDescargas(sesion) {
  if (descargasVigiladas) return;
  descargasVigiladas = true;
  sesion.on("will-download", (e, item) => {
    const nombre = item.getFilename();
    if (!/\.hbr2?$/i.test(nombre)) return;  // sólo las recs; lo demás se baja como siempre
    fs.mkdirSync(carpetaRecs(), { recursive: true });
    let destino = path.join(carpetaRecs(), nombre);
    for (let n = 2; fs.existsSync(destino); n++) destino = path.join(carpetaRecs(), nombre.replace(/(\.hbr2?)$/i, ` (${n})$1`));
    item.setSavePath(destino);  // sin el cartel de "Guardar como"
    item.once("done", (ev, estado) => {
      if (estado !== "completed") return;
      if (process.env.RIVERHAX_DEBUG) console.log("[rec]", destino);
      interfaz?.webContents.send("rec", { ruta: destino, nombre: path.basename(destino) });
      if (ventana && !ventana.isFocused()) ventana.flashFrame(true);
    });
  });
}
async function miNickEnHaxball() {
  if (ajustes.nickManual) return ajustes.nickManual;
  const m = (await marcosDelJuego()).find((x) => x.nick);
  try { const v = JSON.parse(m.nick); if (typeof v === "string") return v; } catch { /* no era JSON */ }
  return m ? m.nick : "";
}
async function mandarRec(ruta, tipo) {
  if (!ruta || !fs.existsSync(ruta) || !carpetaBase() || !path.resolve(ruta).startsWith(path.resolve(carpetaRecs()))) {
    return { ok: false, mensaje: "No encontré la rec." };
  }
  if (tipo === "guardar") { shell.showItemInFolder(ruta); return { ok: true, mensaje: "Quedó guardada en Documentos\\River Haxball\\Recs." }; }
  if (!TITULOS_REC[tipo]) return { ok: false };
  const quien = (await miNickEnHaxball()) || "alguien";
  const c = buscarCarpetaBot(), { estado } = await estadoBot();
  if (c && ["conectado", "prendiendo", "reconectando"].includes(estado)) {
    const entrantes = carpetaRecsParaSubir(c);
    fs.mkdirSync(entrantes, { recursive: true });
    const destino = path.join(entrantes, path.basename(ruta));
    fs.writeFileSync(destino + ".json", JSON.stringify({ tipo, quien }));
    fs.copyFileSync(ruta, destino + ".parte");  // primero con otro nombre: el bot no la agarra a medio copiar
    fs.renameSync(destino + ".parte", destino);
    return { ok: true, mensaje: "Listo: River Bot la sube a #recs y la analiza en unos segundos." };
  }
  // a mano: el título copiado, la carpeta con la rec y #recs abierto en Discord
  if (!datosClub) await traerProximos();
  clipboard.writeText(TITULOS_REC[tipo]);
  shell.showItemInFolder(ruta);
  const g = datosClub?.discord?.id, r = datosClub?.discord?.recs;
  if (g && r && /^\d+$/.test(g) && /^\d+$/.test(r)) {
    await shell.openExternal(`discord://-/channels/${g}/${r}`).catch(() => shell.openExternal(`https://discord.com/channels/${g}/${r}`));
    return { ok: true, manual: true, mensaje: "Te abrí #recs en Discord y la carpeta con la rec: arrastrala al canal y pegá el título con Ctrl+V (ya está copiado)." };
  }
  return { ok: true, manual: true, mensaje: "Te abrí la carpeta con la rec: subila a #recs en Discord y pegá el título con Ctrl+V (ya está copiado)." };
}
// ---------- las recs que se guardan solas: aunque nadie toque Rec, quedan los últimos partidos ----------
const recsSolas = require("./recs_solas").crear({ carpeta: () => path.join(carpetaRecs(), "Automaticas"), cuantas: () => Number(ajustes.recCuantas) || 20, avisar: () => interfaz?.webContents.send("recs-solas") });
ipcMain.on("rec-sola", (e, parte) => { if (juego && e.sender === juego.webContents) try { recsSolas.recibir(parte); } catch (err) { console.error("Rec sola:", err.message); } });
setInterval(() => recsSolas.revisar(), 5000);
app.whenReady().then(() => setTimeout(() => { try { recsSolas.recuperar(); recsSolas.limpiar(); } catch (err) { console.error("Recs solas:", err.message); } }, 4000));
app.on("will-quit", () => { try { recsSolas.revisar(true); } catch { /* se recupera al abrir */ } });
ipcMain.handle("recs-solas", () => recsSolas.listar());
ipcMain.handle("rec-sola-hacer", async (e, que, nombre, tipo) => {
  if (que === "ya") { const n = recsSolas.ya(); interfaz?.webContents.send("recs-solas"); return n ? { ok: true, nombre: n } : { ok: false, mensaje: "Todavía no hay nada grabado." }; }
  const ruta = recsSolas.rutaDe(nombre); if (!ruta) return { ok: false, mensaje: "Esa rec ya no está." };
  if (que === "carpeta") { shell.showItemInFolder(ruta); return { ok: true }; }
  if (que === "guardar") return recsSolas.guardar(nombre) ? { ok: true, mensaje: "Guardada en Documentos\\River Haxball\\Recs. Esa no se borra sola." } : { ok: false, mensaje: "No pude guardarla." };
  if (que === "mandar") return mandarRec(ruta, tipo);
  if (que === "ver") return verRec(ruta);
  return { ok: false };
});
// la abre en el visor de Haxball, como si la eligieras vos en «Replays»
async function verRec(ruta) {
  if (partido.enSala) return { ok: false, mensaje: "Salí de la sala y tocá Ver de nuevo." };
  const datos = fs.readFileSync(ruta).toString("base64"), abrir = `(() => { const i = document.querySelector('[data-hook="replayfile"]'); if (!i) return false;
    const c = atob(${JSON.stringify(datos)}), b = new Uint8Array(c.length); for (let k = 0; k < c.length; k++) b[k] = c.charCodeAt(k);
    const d = new DataTransfer(); d.items.add(new File([b], "partido.hbr2")); i.files = d.files; i.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`;
  const probar = async () => { for (const m of marcosHaxball()) if (await m.executeJavaScript(abrir).catch(() => false)) return true; return false; };
  let bien = await probar();
  if (!bien) { await juego.webContents.loadURL(HAXBALL).catch(() => {}); for (let n = 0; n < 24 && !bien; n++) { await esperar(500); bien = await probar(); } }
  if (!bien) return { ok: false, mensaje: "Haxball no abrió el visor. Probá de nuevo con la lista de salas a la vista." };
  entrenar.cerrar(); interfaz?.webContents.send("cerrar-inicio"); juego.webContents.focus();
  return { ok: true, cerrar: true };
}
ipcMain.handle("mandar-rec", (e, ruta, tipo) => mandarRec(ruta, tipo));

// ---------- la sala de River Camp (script de host) ----------
// Se abre la página headless oficial en una ventana chica para que la persona pase el captcha; cuando aparece el link,
// la ventana se esconde y la sala sigue andando mientras River Haxball esté abierta. Una sola sala a la vez.
let ventanaSala = null, sala = null;
const TIPO_DE_MODO = { ofis: "ofi", amis: "amistoso", trains: "entrenamiento" };
const avisarSala = () => interfaz?.webContents.send("sala", sala);
const fechaRec = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}m`;

const { nombreDeSala } = require("./nombres_sala");
ipcMain.handle("proximos", async () => { await traerProximos(); return proximos.map((p) => ({ ts: p.ts, tipo: p.tipo, liga: p.liga || "", modo: p.modo || "", rival: p.rival || "" })); });
async function crearSala(pedido) {
  if (ventanaSala) return { ok: false, mensaje: "Ya hay una sala abierta: cerrala antes de crear otra." };
  const modo = ["ofis", "amis", "trains", "gana", "sin"].includes(pedido.modo) ? pedido.modo : "sin";
  if (!datosClub) await traerProximos();
  const elegido = proximos.find((p) => p.ts === Number(pedido.partido)) || null;
  const deSiempre = nombreDeSala({ modo, partido: elegido, porEquipo: pedido.porEquipo, ban: pedido.ban, nick: (ajustes.perfiles || []).find((x) => x.id === ajustes.perfilActivo)?.nombre });
  const config = {
    // ofis, amis y trains llevan siempre el mismo nombre (así se reconocen en la lista de salas)
    modo, nombre: (["ofis", "amis", "trains"].includes(modo) ? "" : String(pedido.nombre || "").trim().slice(0, 60)) || deSiempre,
    clave: String(pedido.clave || "").trim().slice(0, 30) || null, publica: !!pedido.publica,
    maxJugadores: Math.max(2, Math.min(30, parseInt(pedido.maxJugadores, 10) || 16)),
    riverEs: pedido.riverEs === "azul" ? "azul" : "rojo",
    porEquipo: Math.max(1, Math.min(8, parseInt(pedido.porEquipo, 10) || 5)),
    claveAdmin: String(1000 + require("crypto").randomInt(9000)),
    plantel: (datosClub?.plantel || []).map((j) => ({ nombre: j.nombre, posiciones: j.posiciones || [] })),
    discord: typeof datosClub?.invitacion === "string" ? datosClub.invitacion : null,  // para !dc
  };
  ventanaSala = new BrowserWindow({
    width: 480, height: 680, title: "River Haxball · pasá el captcha para crear la sala", autoHideMenuBar: true,
    backgroundColor: "#121214", icon: nativeImage.createFromPath(RECURSO("icono.png")),
    webPreferences: { preload: path.join(__dirname, "preload-sala.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  ventanaSala.setMenu?.(null);
  ventanaSala.webContents.on("page-title-updated", (e) => e.preventDefault());
  ventanaSala.webContents.setWindowOpenHandler(({ url }) => { abrirWeb(url); return { action: "deny" }; });
  ventanaSala.on("closed", () => { ventanaSala = null; sala = null; avisarSala(); });
  sala = { modo, nombre: config.nombre, clave: config.clave, claveAdmin: config.claveAdmin, link: null, jugadores: 0, riverEs: config.riverEs };
  avisarSala();
  try {
    await ventanaSala.loadURL(HEADLESS);
    await ventanaSala.webContents.executeJavaScript(`new Promise((listo, error) => { let n = 0;
      (function esperar() { if (window.HBInit) return listo(true); if (++n > 300) return error(new Error("no cargó")); setTimeout(esperar, 100); })(); })`);
    const fuente = fs.readFileSync(path.join(__dirname, "anfitrion.js"), "utf8");
    await ventanaSala.webContents.executeJavaScript(`${fuente}\nriverCampHost(${JSON.stringify(config)}); true`);
  } catch (e) {
    ventanaSala?.destroy();
    return { ok: false, mensaje: "No pude abrir la página de Haxball para hostear. ¿Hay internet? Probá de nuevo en un rato." };
  }
  return { ok: true };
}

async function cerrarSala() {
  if (!ventanaSala) return;
  try { await ventanaSala.webContents.executeJavaScript("window.riverCerrar ? window.riverCerrar() : false"); } catch { /* ya no anda */ }
  await esperar(600);  // que llegue la rec
  ventanaSala?.destroy();
}

function guardarRecDeSala(datos, modo) {
  if (!(datos instanceof Uint8Array) || datos.length < 200 || datos.length > 60 * 1024 * 1024) return;
  fs.mkdirSync(carpetaRecs(), { recursive: true });
  // el mismo formato de nombre que usa Haxball (el bot saca la fecha de ahí)
  let ruta = path.join(carpetaRecs(), `HBReplay-${fechaRec()}-${modo}.hbr2`);
  for (let n = 2; fs.existsSync(ruta); n++) ruta = path.join(carpetaRecs(), `HBReplay-${fechaRec()}-${modo} (${n}).hbr2`);
  fs.writeFileSync(ruta, Buffer.from(datos));
  if (process.env.RIVERHAX_DEBUG) console.log("[sala] rec", ruta, datos.length);
  interfaz?.webContents.send("rec", { ruta, nombre: path.basename(ruta), tipo: TIPO_DE_MODO[modo] || null });
}

ipcMain.on("sala-evento", (e, evento) => {
  if (!ventanaSala || e.sender !== ventanaSala.webContents || !sala || !evento) return;  // sólo la ventana de la sala
  if (process.env.RIVERHAX_DEBUG && evento.tipo !== "rec") console.log("[sala]", JSON.stringify(evento));
  if (evento.tipo === "link" && typeof evento.link === "string" && esHaxball(evento.link)) {
    sala.link = evento.link;
    ventanaSala.hide();  // la sala sigue andando escondida
    mostrarVentana();
    avisarSala();
  } else if (evento.tipo === "jugadores") {
    sala.jugadores = Number(evento.cantidad) || 0;
    avisarSala();
  } else if (evento.tipo === "rec") {
    guardarRecDeSala(evento.datos, sala.modo);
  }
});
ipcMain.handle("crear-sala", (e, pedido) => crearSala(pedido || {}));

// ---------- clips: el juego manda los últimos 30 segundos ya comprimidos y acá se arma el MP4 ----------
const carpetaClips = () => path.join(carpetaBase(), "Clips");
ipcMain.on("clip-datos", (e, clip) => {
  if (!juego || e.sender !== juego.webContents) return;
  let ok = false, segundos = 0;
  try {
    const { Muxer, ArrayBufferTarget } = require("mp4-muxer");
    const ancho = Number(clip.ancho) || 1280, alto = Number(clip.alto) || 720;
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: ancho, height: alto }, fastStart: "in-memory" });
    const codec = /^avc1\.[0-9a-f]{6}$/i.test(clip.codec || "") ? clip.codec : "avc1.4d0028";
    const pedazos = (clip.pedazos || []).filter((p) => p && p.datos instanceof Uint8Array).slice(0, 4000);
    pedazos.forEach((p, i) => muxer.addVideoChunkRaw(p.datos, p.tipo === "key" ? "key" : "delta", Number(p.ts) || 0, Number(p.dur) || 33333,
      i === 0 ? { decoderConfig: { codec, codedWidth: ancho, codedHeight: alto, description: clip.descripcion } } : undefined));
    muxer.finalize();
    fs.mkdirSync(carpetaClips(), { recursive: true });
    const archivo = path.join(carpetaClips(), `River-${fechaRec()}${String(new Date().getSeconds()).padStart(2, "0")}${clip.gol ? "-gol" : ""}.mp4`);
    fs.writeFileSync(archivo, Buffer.from(muxer.target.buffer));
    segundos = pedazos.length ? Math.round((pedazos[pedazos.length - 1].ts + pedazos[pedazos.length - 1].dur) / 1e6) : 0;
    ok = true;
    if (process.env.RIVERHAX_DEBUG) console.log("[clip]", archivo, pedazos.length, segundos);
    interfaz?.webContents.send("clip-nuevo");
  } catch (err) {
    console.error("No pude armar el clip:", err);
  }
  try { e.senderFrame?.send("clip-listo", { ok, segundos }); } catch { /* el marco se fue */ }
});
ipcMain.handle("abrir-clips", () => { fs.mkdirSync(carpetaClips(), { recursive: true }); return shell.openPath(carpetaClips()); });
// ---------- el visor de clips: verlos sin abrir la carpeta ----------
// La interfaz ocupa toda la ventana mientras el visor está abierto (como el cartel de versión nueva).
ipcMain.handle("visor", (e, abierto) => { visorAbierto = !!abierto; acomodar(); if (!abierto && !panelAbierto) juego?.webContents.focus(); }); // con el Inicio abierto, el teclado sigue en el Inicio
const clipDe = (nombre) => {
  const base = path.basename(String(nombre || ""));
  return /\.mp4$/i.test(base) ? path.join(carpetaClips(), base) : null;
};
ipcMain.handle("clips", () => {
  try {
    return fs.readdirSync(carpetaClips()).filter((n) => /\.mp4$/i.test(n)).map((nombre) => {
      const ruta = path.join(carpetaClips(), nombre), st = fs.statSync(ruta);
      return { nombre, url: require("url").pathToFileURL(ruta).href, tam: st.size, fecha: st.mtimeMs };
    }).sort((a, b) => b.fecha - a.fecha).slice(0, 300);
  } catch { return []; }
});
ipcMain.handle("clip-carpeta", (e, nombre) => { const r = clipDe(nombre); if (r && fs.existsSync(r)) shell.showItemInFolder(r); });
ipcMain.handle("clip-borrar", async (e, nombre) => {
  const r = clipDe(nombre);
  if (!r || !fs.existsSync(r)) return false;
  try { await shell.trashItem(r); return true; } catch { return false; }  // a la papelera: se puede recuperar
});
ipcMain.on("ver-clips", (e) => {
  if (!juego || e.sender !== juego.webContents) return;
  mostrarVentana();
  interfaz?.webContents.send("abrir-visor");
});
ipcMain.handle("cerrar-sala", async () => { await cerrarSala(); return true; });
ipcMain.handle("sala-actual", () => sala);
ipcMain.handle("copiar", (e, texto) => { clipboard.writeText(String(texto || "").slice(0, 500)); return true; });

// ---------- actualización automática ----------
// Sólo en la app instalada: busca en GitHub Releases (repo público river-haxball). Cuando hay una versión nueva aparece
// el cartel «Se detectó una nueva versión… ¿Actualizar ahora?» (nunca en el medio de una sala: espera a que salgas).
// «Actualizar ahora» la baja, la instala y vuelve a abrir la app; «Más tarde» la baja igual y se instala al cerrar.
let estadoActualizacion = { estado: app.isPackaged ? "desconocido" : "sin-instalar" }, actualizador = null;
let cartelAbierto = false, cartelPendiente = false, instalarAlBajar = false, bajando = false;
const yaOfrecidas = new Set();
let buscadaAMano = false;  // si la búsqueda la pidió la persona (Buscar ahora), el cartel sale aunque ya lo haya visto
function avisarActualizacion(e) {
  estadoActualizacion = { ...e, version: app.getVersion() };
  interfaz?.webContents.send("actualizacion", estadoActualizacion);
}
function ofrecerActualizacion(aMano = false) {
  if (!["disponible", "lista"].includes(estadoActualizacion.estado) || !interfaz) return;
  if (partido.enSala && aMano !== true) { cartelPendiente = true; return; }
  cartelPendiente = false;
  yaOfrecidas.add(estadoActualizacion.nueva);
  cartelAbierto = true;
  acomodar();
  interfaz.webContents.send("cartel-actualizacion", estadoActualizacion);
  interfaz.webContents.focus();
}
function cerrarCartel() {
  if (!cartelAbierto) return;
  cartelAbierto = false;
  acomodar();
  juego?.webContents.focus();
}
function bajarActualizacion() {
  if (estadoActualizacion.estado === "lista") {
    if (instalarAlBajar) setTimeout(() => actualizador.quitAndInstall(true, true), 600);
    return;
  }
  if (bajando || !actualizador) return;
  bajando = true;
  actualizador.downloadUpdate().catch(() => { bajando = false; });
}
function buscarActualizaciones(aMano = false) {
  if (!app.isPackaged) return avisarActualizacion({ estado: "sin-instalar" });
  if (!actualizador) {
    try { actualizador = require("electron-updater").autoUpdater; } catch { return; }
    actualizador.autoDownload = false;          // primero se pregunta (el cartel)
    actualizador.autoInstallOnAppQuit = true;   // con «Más tarde», se instala al cerrar
    actualizador.on("checking-for-update", () => { if (!bajando) avisarActualizacion({ estado: "buscando" }); });
    actualizador.on("update-not-available", () => avisarActualizacion({ estado: "al-dia" }));
    actualizador.on("update-available", (i) => {
      if (bajando || estadoActualizacion.estado === "lista") return;
      avisarActualizacion({ estado: "disponible", nueva: i.version });
      if (buscadaAMano || !yaOfrecidas.has(i.version)) ofrecerActualizacion(buscadaAMano);
    });
    actualizador.on("download-progress", (p) => {
      ventana?.setProgressBar(p.percent / 100);
      avisarActualizacion({ estado: "bajando", nueva: estadoActualizacion.nueva, porcentaje: Math.round(p.percent) });
    });
    actualizador.on("update-downloaded", (i) => {
      bajando = false;
      ventana?.setProgressBar(-1);
      avisarActualizacion({ estado: "lista", nueva: i.version });
      if (instalarAlBajar) setTimeout(() => actualizador.quitAndInstall(true, true), 600);  // se instala y vuelve a abrir sola
    });
    actualizador.on("error", (err) => {
      bajando = false; instalarAlBajar = false;
      ventana?.setProgressBar(-1);
      avisarActualizacion({ estado: "error", mensaje: String((err && err.message) || err).slice(0, 160) });
    });
  }
  buscadaAMano = aMano === true;
  if (buscadaAMano && ["disponible", "lista"].includes(estadoActualizacion.estado)) return ofrecerActualizacion(true);
  if (bajando) return;
  actualizador.checkForUpdates().catch(() => { /* el evento "error" ya avisó */ });
}
ipcMain.handle("actualizacion", () => ({ ...estadoActualizacion, version: app.getVersion() }));
ipcMain.handle("buscar-actualizacion", () => { buscarActualizaciones(true); return true; });
ipcMain.handle("instalar-actualizacion", () => { instalarAlBajar = true; bajarActualizacion(); });
ipcMain.handle("responder-actualizacion", (e, respuesta) => {
  if (respuesta === "ahora") { instalarAlBajar = true; bajarActualizacion(); return true; }  // el cartel queda con la barra
  cerrarCartel();
  if (respuesta === "despues") bajarActualizacion();  // se baja igual y se instala al cerrar la app
  return true;
});

// ---------- tu clave de Haxball (auth): verla, copiarla, guardarla y restaurarla ----------
// Haxball la guarda en el navegador de la app. Si se borra, Haxball te da una nueva y las salas con
// registro (las de las ligas) dejan de reconocerte. Por eso conviene tener una copia.
const CLAVE = "player_auth_key";
async function marcosDelJuego() {
  if (!juego) return [];
  const marcos = [];
  for (const marco of juego.webContents.mainFrame.framesInSubtree) {
    try {
      const datos = await marco.executeJavaScript(`({ clave: localStorage.getItem(${JSON.stringify(CLAVE)}), nick: localStorage.getItem("player_name") })`);
      marcos.push({ marco, ...datos });
    } catch { /* un marco de otro lado */ }
  }
  return marcos;
}
const claveValida = (t) => /^[\w.+/=-]{20,600}$/.test(t);
async function manejarAuth(accion) {
  const marcos = await marcosDelJuego();
  const conClave = marcos.find((m) => m.clave);
  const clave = conClave?.clave || null;
  if (accion === "ver") return { clave };
  if (accion === "copiar") { if (clave) clipboard.writeText(clave); return { ok: !!clave }; }
  if (accion === "guardar") {
    if (!clave) return { ok: false, mensaje: "Todavía no hay clave: entrá una vez a Haxball." };
    fs.mkdirSync(carpetaBase(), { recursive: true });
    const r = await dialog.showSaveDialog(ventana, { title: "Guardar una copia de tu clave de Haxball",
      defaultPath: path.join(carpetaBase(), "clave-haxball.txt"), filters: [{ name: "Texto", extensions: ["txt"] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, clave + "\n");
    return { ok: true, mensaje: "Copia guardada. No se la pases a nadie: con eso pueden entrar como vos." };
  }
  if (accion === "restaurar") {
    const r = await dialog.showOpenDialog(ventana, { title: "Elegí el archivo con tu clave de Haxball", defaultPath: carpetaBase(),
      properties: ["openFile"], filters: [{ name: "Texto", extensions: ["txt"] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const nueva = fs.readFileSync(r.filePaths[0], "utf8").trim();
    if (!claveValida(nueva)) return { ok: false, mensaje: "Ese archivo no tiene una clave de Haxball." };
    if (nueva === clave) return { ok: true, mensaje: "Esa ya es tu clave." };
    const ok = await dialog.showMessageBox(ventana, { type: "warning", buttons: ["Restaurar", "Cancelar"], defaultId: 1, cancelId: 1,
      message: "¿Cambiar tu clave de Haxball por la del archivo?",
      detail: clave ? "La de ahora se guarda antes en Documentos\\River Haxball por si te arrepentís." : "Haxball se vuelve a cargar." });
    if (ok.response !== 0) return { ok: false };
    if (clave) {
      fs.mkdirSync(carpetaBase(), { recursive: true });
      fs.writeFileSync(path.join(carpetaBase(), `clave-anterior-${new Date().toISOString().slice(0, 10)}.txt`), clave + "\n");
    }
    // donde Haxball la guarda: el marco que ya la tenía, o el del juego (el que guarda tu nick)
    const destino = conClave || marcos.find((m) => m.nick) || marcos.find((m) => /game/i.test(m.marco.url)) || marcos[marcos.length - 1];
    if (!destino) return { ok: false, mensaje: "Abrí la lista de salas de Haxball y probá de nuevo." };
    await destino.marco.executeJavaScript(`localStorage.setItem(${JSON.stringify(CLAVE)}, ${JSON.stringify(nueva)})`);
    juego.webContents.reload();
    return { ok: true, mensaje: "Listo: ya tenés tu clave de antes." };
  }
  return { ok: false };
}

// ---------- perfiles: varios nicks (con avatar, bandera, extrapolación y su propia clave) para cambiar con un clic ----------
// Haxball guarda todo eso en el localStorage de haxball.com: «Usar perfil» lo escribe ahí y vuelve a cargar Haxball.
const PAISES = (() => { try { return JSON.parse(fs.readFileSync(RECURSO("paises.json"), "utf8")); } catch { return []; } })();
ipcMain.handle("paises", () => PAISES);
const marcosHaxball = () => (juego ? juego.webContents.mainFrame.framesInSubtree.filter((f) => esHaxball(f.url)) : []);
async function leerDeHaxball() {
  for (const marco of marcosHaxball()) {
    try {
      const d = await marco.executeJavaScript(`(() => { const g = (k) => localStorage.getItem(k);
        return { nombre: g("player_name"), avatar: g("avatar"), geo: g("geo_override"), extrapolacion: g("extrapolation"), clave: g("player_auth_key") }; })()`);
      if (d && (d.nombre || d.clave)) return d;
    } catch { /* ese marco no */ }
  }
  return null;
}
// ---------- los ajustes de Haxball (vista, sonido, chat, teclas) desde el panel de River ----------
// Se leen y escriben en el localStorage de haxball.com con el formato exacto de Haxball (ajustes_haxball.js) y
// Haxball los toma al volver a cargar (si estás en una sala, antes se pregunta).
const ajustesHaxball = require("./ajustes_haxball");
// ---------- las texturas y los sonidos de Haxball para Entrenar ----------
// No vienen con la app: se bajan de haxball.com (como hace el juego) la primera vez y quedan en memoria.
const ARCHIVOS_HAXBALL = { grass: "images/grass.png", concrete: "images/concrete.png", concrete2: "images/concrete2.png", typing: "images/typing.png",
  kick: "sounds/kick.wav", goal: "sounds/goal.wav", crowd: "sounds/crowd.ogg" };
let archivosHx = null;
async function carpetaJuegoHaxball() {
  const marco = marcosHaxball().find((f) => /__cache_static__\/g\/game\.html/.test(f.url));
  if (marco) return marco.url.replace(/game\.html.*$/, "");
  const r = await fetch(HAXBALL).catch(() => null);
  const html = r && r.ok ? await r.text() : "";
  const ruta = html.match(/src="(\/[^"]*__cache_static__\/g\/)game\.html/);
  return ruta ? "https://www.haxball.com" + ruta[1] : null;
}
async function archivosHaxball() {
  if (archivosHx) return archivosHx;
  const carpeta = await carpetaJuegoHaxball(), out = {};
  await Promise.all(Object.entries(ARCHIVOS_HAXBALL).map(async ([k, ruta]) => {
    // de haxball.com; si no se pudo, los pisos están también en la página del club; y si no hay internet, los de la última vez
    const guardado = path.join(app.getPath("userData"), "haxball", ruta.replace("/", "-"));
    for (const de of [carpeta && carpeta + ruta, /^(grass|concrete)/.test(k) && `${PAGINA.replace(/\/$/, "")}/img/cancha/${k}.png`]) {
      if (!de || out[k]) continue;
      try { const r = await fetch(de, { signal: AbortSignal.timeout(6000) }); if (r.ok && !/html/.test(r.headers.get("content-type") || "")) out[k] = new Uint8Array(await r.arrayBuffer()); } catch { /* sin ese archivo */ }
    }
    try { if (out[k]) { fs.mkdirSync(path.dirname(guardado), { recursive: true }); fs.writeFileSync(guardado, out[k]); } else out[k] = new Uint8Array(fs.readFileSync(guardado)); } catch { /* sin copia */ }
  }));
  if (Object.keys(ARCHIVOS_HAXBALL).every((k) => out[k])) archivosHx = out;  // si faltó alguno, se prueba de nuevo la próxima vez
  return out;
}

// ---------- la lista de salas de Haxball (para la pantalla Jugar, como la de HaxOfi) ----------
let apiSalas = null, cacheSalas = null;
function motorSalas() {
  if (apiSalas) return apiSalas;
  const init = require("./vendor/haxball-api.js");
  const nada = () => { throw new Error("sin conexión de juego"); };
  apiSalas = init({ setTimeout, clearTimeout, setInterval, clearInterval, console, performance,
    requestAnimationFrame: (cb) => setTimeout(cb, 16), cancelAnimationFrame: clearTimeout,
    JSON5: { parse: JSON.parse, stringify: JSON.stringify }, pako: null, crypto: globalThis.crypto, fetch: (...a) => fetch(...a),
    WebSocket: nada, RTCPeerConnection: nada, RTCIceCandidate: nada, RTCSessionDescription: nada }, { proxy: { WebSocketChangeOriginAllowed: true } });
  return apiSalas;
}
ipcMain.handle("salas-lista", async (e, forzar) => {
  if (!forzar && cacheSalas && Date.now() - cacheSalas.t < 8000) return cacheSalas.r;
  const U = motorSalas().Utils;
  const [lista, geo] = await Promise.all([U.getRoomList(), U.getGeo().catch(() => null)]);
  if (geo) try { U.calculateAllRoomDistances(geo, lista); } catch { /* sin distancias */ }
  const salas = lista.map((r) => ({ id: r.id, nombre: r.data.name, bandera: String(r.data.flag || "").toLowerCase(), jugadores: r.data.players,
    max: r.data.maxPlayers, clave: !!r.data.password, dist: Number.isFinite(r.dist) ? Math.round(r.dist) : null }));
  const r = { salas, yo: geo ? { bandera: String(geo.flag || "").toLowerCase() } : null, t: Date.now() };
  cacheSalas = { t: Date.now(), r };
  return r;
});

// ---------- Inicio (el menú principal): fondo con la IA jugando en vivo ----------
ipcMain.handle("inicio-fondo", (e, prendido) => {
  try { return entrenar.fondoInicio(prendido && interfaz ? interfaz.webContents : null); }
  catch (err) { console.error("Fondo del Inicio:", err); return null; }
});
// ---------- la fuente que cargó cada uno (Ajustes → General → Fuente) ----------
// Se copia a la carpeta de la app y se le pasa a la interfaz como bytes (no sale de la PC).
ipcMain.handle("fuente-propia", async (e, accion) => {
  const ruta = ajustes.fuentePropia ? path.join(app.getPath("userData"), ajustes.fuentePropia) : null;
  if (accion === "leer") return ruta && fs.existsSync(ruta) ? new Uint8Array(fs.readFileSync(ruta)) : null;
  if (accion === "elegir") {
    const r = await dialog.showOpenDialog(ventana, { title: "Elegí tu fuente", properties: ["openFile"], filters: [{ name: "Fuentes", extensions: ["ttf", "otf", "woff", "woff2"] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const origen = r.filePaths[0], ext = path.extname(origen).toLowerCase();
    if (fs.statSync(origen).size > 8 * 1024 * 1024) return { ok: false, mensaje: "Esa fuente pesa demasiado (más de 8 MB)." };
    const nombre = "fuente-propia" + ext;
    fs.copyFileSync(origen, path.join(app.getPath("userData"), nombre));
    ajustes.fuentePropia = nombre; ajustes.fuentePropiaNombre = path.basename(origen);
    guardarAjustes();
    return { ok: true };
  }
  return null;
});
async function leerAjustesHaxball(marco) {
  const crudos = await marco?.executeJavaScript(`(() => { const o = {}; for (const k of ${JSON.stringify(ajustesHaxball.CLAVES)}) o[k] = localStorage.getItem(k); return o; })()`).catch(() => null);
  return crudos ? ajustesHaxball.leer(crudos) : null;
}
// ---------- la configuración en un archivo, para pasarla a otra PC o a otro del club (ajustes_perfil.js dice qué va) ----------
// ---------- mapas (mapas.js): guardarlos, ponerlos en la sala y usarlos en Entrenar ----------
let motorMapas = null;
const misMapas = mapas.crear(path.join(carpetaBase(), "Mapas"), () => (motorMapas ||= entrenar.nucleoHaxball()));
const pedidosMapa = new Map(); let numPedido = 0;
// se le pide a todos los marcos y contesta el que está en la sala
function alMarcoDeLaSala(canal, dato, ms) {
  return new Promise((listo) => {
    const id = ++numPedido, fin = (r) => { clearTimeout(t); pedidosMapa.delete(id); listo(r); }, t = setTimeout(() => fin(null), ms);
    pedidosMapa.set(id, fin); aLosMarcos(canal, { id, ...dato });
  });
}
ipcMain.on("mapa-respuesta", (e, id, r) => { if (esDelJuego(e)) pedidosMapa.get(id)?.(r); });
const ponerMapa = async (archivo) => (await alMarcoDeLaSala("poner-mapa", { nombre: archivo.replace(/\.[^.]+$/, ""), texto: misMapas.texto(archivo) }, 6000)) || { ok: false, mensaje: "Entrá primero a una sala." };
ipcMain.handle("mapas", async (e, accion, archivo, dato) => {
  if (esDelJuego(e) && !["nombres", "texto"].includes(accion)) return { ok: false };
  try {
    if (accion === "listar") return { ok: true, mapas: misMapas.listar() };
    if (accion === "nombres") return misMapas.listar().filter((m) => !m.error).map(({ archivo, nombre }) => ({ archivo, nombre }));
    if (accion === "texto") return misMapas.texto(archivo);
    if (accion === "nota") { misMapas.anotar(archivo, dato); return { ok: true }; }
    if (accion === "renombrar") return { ok: true, archivo: misMapas.renombrar(archivo, dato) };
    if (accion === "poner") return await ponerMapa(archivo);
    if (accion === "carpeta") { fs.mkdirSync(path.join(carpetaBase(), "Mapas"), { recursive: true }); shell.openPath(path.join(carpetaBase(), "Mapas")); return { ok: true }; }
    if (accion === "borrar") { await shell.trashItem(misMapas.ruta(archivo)); return { ok: true }; }  // a la papelera
    if (accion === "de-la-sala") {
      const r = await alMarcoDeLaSala("leer-mapa", {}, 3000);
      if (!r || r.error === "sala") return { ok: false, mensaje: "Entrá primero a una sala." };
      if (r.error) return { ok: false, mensaje: "El que hizo ese mapa no deja guardarlo." };
      return { ok: true, ...misMapas.guardar(r.texto) };
    }
    if (accion === "importar") {
      const r = await dialog.showOpenDialog(ventana, { title: "Importar mapas", properties: ["openFile", "multiSelections"], filters: [{ name: "Mapas de Haxball", extensions: ["hbs", "json", "json5"] }] });
      if (r.canceled) return { ok: false };
      let hechos = 0; const mal = [];
      for (const f of r.filePaths.slice(0, 200)) { try { misMapas.guardar(fs.readFileSync(f, "utf8"), path.basename(f).replace(/\.[^.]+$/, "")); hechos++; } catch (err) { mal.push(`${path.basename(f)}: ${err.message}`); } }
      return { ok: hechos > 0, hechos, mensaje: mal.length ? (mal.length === 1 ? mal[0] : `${mal.length} archivos no se pudieron importar. ${mal[0]}`) : "" };
    }
  } catch (err) { return { ok: false, mensaje: err.code === "ENOENT" ? "Ese mapa ya no está en la carpeta." : err.message }; }
  return { ok: false };
});
ipcMain.handle("ajustes-fabrica", () => ajustesPerfil.fabrica());
ipcMain.handle("ajustes-archivo", async (e, accion) => {
  if (esDelJuego(e)) return { ok: false };
  const filters = [{ name: "Configuración de River Haxball", extensions: ["json"] }];
  try {
    if (accion === "guardar") {
      const haxball = await leerAjustesHaxball(marcosHaxball()[0]);
      const r = await dialog.showSaveDialog(ventana, { title: "Guardar mi configuración", defaultPath: path.join(app.getPath("documents"), "Mi River Haxball.json"), filters });
      if (r.canceled || !r.filePath) return { ok: false };
      fs.writeFileSync(r.filePath, ajustesPerfil.exportar(ajustes, haxball, app.getVersion()));
      return { ok: true, sinHaxball: !haxball };
    }
    if (accion === "cargar") {
      const r = await dialog.showOpenDialog(ventana, { title: "Cargar una configuración", properties: ["openFile"], filters });
      if (r.canceled || !r.filePaths[0]) return { ok: false };
      if (fs.statSync(r.filePaths[0]).size > 200000) return { ok: false, mensaje: "Ese archivo no es una configuración de River Haxball." };
      return ajustesPerfil.importar(fs.readFileSync(r.filePaths[0], "utf8"));
    }
  } catch (err) { return { ok: false, mensaje: `No pude ${accion === "guardar" ? "guardarlo" : "abrirlo"}: ${err.message}` }; }
  return { ok: false };
});
ipcMain.handle("haxball-ajustes", (e, accion, cambios) => haxballAjustes(accion, cambios));
async function haxballAjustes(accion, cambios) {
  const marco = marcosHaxball()[0];
  if (!marco) return { ok: false, mensaje: "Esperá a que cargue Haxball y probá de nuevo." };
  if (accion === "leer") {
    const valores = await leerAjustesHaxball(marco);
    return valores ? { ok: true, valores } : { ok: false, mensaje: "No pude leer los ajustes de Haxball." };
  }
  if (accion === "aplicar") {
    const escribir = ajustesHaxball.serializar(cambios);
    if (!Object.keys(escribir).length) return { ok: false, mensaje: "No había nada para cambiar." };
    const enSala = !!(await marco.executeJavaScript(`!!document.querySelector(".game-view")`).catch(() => false));
    if (enSala) {
      const r = await dialog.showMessageBox(ventana, { type: "question", buttons: ["Aplicar y recargar", "Cancelar"], defaultId: 0, cancelId: 1,
        message: "¿Aplicar los ajustes de Haxball?", detail: "Haxball se vuelve a cargar, así que salís de la sala en la que estás." });
      if (r.response !== 0) return { ok: false };
    }
    await marco.executeJavaScript(`(() => { const d = ${JSON.stringify(escribir)}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); })()`);
    juego.webContents.loadURL(HAXBALL);
    return { ok: true };
  }
  return { ok: false };
}
function nuevaClave() {
  // como la arma Haxball: una clave ECDSA P-256 → «idkey.x.y.d»
  const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = privateKey.export({ format: "jwk" });
  return `idkey.${jwk.x}.${jwk.y}.${jwk.d}`;
}
const claveDeHaxball = (t) => /^idkey\.[\w-]+\.[\w-]+\.[\w-]+$/.test(String(t || "").trim());
function limpiarPerfil(p) {
  const n = (v, max) => String(v ?? "").trim().slice(0, max);
  const bandera = PAISES.some(([c]) => c === p.bandera) ? p.bandera : "auto";
  const extra = Number.isFinite(Number(p.extrapolacion)) && String(p.extrapolacion).trim() !== "" ? Math.max(0, Math.min(1000, Math.round(Number(p.extrapolacion)))) : null;
  return { id: n(p.id, 40) || crypto.randomUUID(), nombre: n(p.nombre, 25), avatar: [...n(p.avatar, 8)].slice(0, 2).join(""), bandera,
           extrapolacion: extra, nota: n(p.nota, 200), clave: claveDeHaxball(p.clave) ? String(p.clave).trim() : null,
           foto: ["discord", "propia"].includes(p.foto) ? p.foto : "",
           fotoPropia: /^data:image\/png;base64,[\w+/=]+$/.test(String(p.fotoPropia || "")) && p.fotoPropia.length < 200000 ? p.fotoPropia : null };
}
ipcMain.handle("perfiles", async (e, accion, dato) => {
  if (esDelJuego(e) && accion !== "usar") return { ok: false };  // desde Haxball sólo se puede elegir un perfil (la pantalla de inicio)
  ajustes.perfiles = Array.isArray(ajustes.perfiles) ? ajustes.perfiles : [];
  const guardarYAvisar = () => { guardarAjustes(); aLosMarcos("ajustes"); interfaz?.webContents.send("ajustes", ajustes); return { ...ajustes }; };
  if (accion === "clave-nueva") return nuevaClave();
  if (accion === "clave-valida") return claveDeHaxball(dato);
  if (accion === "importar") {
    // el primer perfil: lo que Haxball ya tiene guardado
    const d = await leerDeHaxball();
    if (!d) return { ok: false, mensaje: "Entrá una vez a Haxball (con tu nick) y probá de nuevo." };
    let bandera = "auto";
    try { bandera = JSON.parse(d.geo || "null")?.code?.toLowerCase() || "auto"; } catch { /* sin bandera elegida */ }
    const p = limpiarPerfil({ nombre: d.nombre || "Mi perfil", avatar: d.avatar || "", bandera, extrapolacion: d.extrapolacion, clave: d.clave });
    ajustes.perfiles = [...ajustes.perfiles, p].slice(0, 30);
    ajustes.perfilActivo = p.id;
    guardarYAvisar();
    return { ok: true, id: p.id };
  }
  if (accion === "guardar") {
    const p = limpiarPerfil(dato || {});
    if (!p.nombre) return { ok: false, mensaje: "Ponele un nombre." };
    const i = ajustes.perfiles.findIndex((x) => x.id === p.id);
    if (i >= 0) ajustes.perfiles[i] = p; else ajustes.perfiles = [...ajustes.perfiles, p].slice(0, 30);
    guardarYAvisar();
    return { ok: true, id: p.id };
  }
  if (accion === "borrar") {
    ajustes.perfiles = ajustes.perfiles.filter((x) => x.id !== dato);
    if (ajustes.perfilActivo === dato) ajustes.perfilActivo = "";
    guardarYAvisar();
    return { ok: true };
  }
  if (accion === "usar") {
    const p = ajustes.perfiles.find((x) => x.id === dato);
    if (!p) return { ok: false, mensaje: "Ese perfil ya no está." };
    const marco = marcosHaxball().find((f) => /\/game\.html/i.test(f.url)) || marcosHaxball()[0];
    if (!marco) return { ok: false, mensaje: "Esperá a que cargue Haxball y probá de nuevo." };
    const enSala = !!(await marco.executeJavaScript(`!!document.querySelector(".game-view")`).catch(() => false));
    if (enSala) {
      const r = await dialog.showMessageBox(ventana, { type: "question", buttons: ["Cambiar de perfil", "Cancelar"], defaultId: 0, cancelId: 1,
        message: `¿Usar el perfil «${p.nombre}»?`, detail: "Haxball se vuelve a cargar, así que salís de la sala en la que estás." });
      if (r.response !== 0) return { ok: false };
    }
    const pais = PAISES.find(([c]) => c === p.bandera);
    const escribir = {
      player_name: p.nombre, avatar: p.avatar || null,
      geo_override: pais ? JSON.stringify({ lat: pais[2], lon: pais[3], code: pais[0] }) : null,
      extrapolation: p.extrapolacion === null ? null : String(p.extrapolacion),
    };
    if (p.clave) escribir.player_auth_key = p.clave;  // sin clave propia, queda la que ya tenía Haxball
    await marco.executeJavaScript(`(() => { const d = ${JSON.stringify(escribir)};
      for (const [k, v] of Object.entries(d)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } })()`);
    ajustes.perfilActivo = p.id;
    ajustes.nickManual = "";
    guardarYAvisar();
    juego.webContents.loadURL(HAXBALL);
    return { ok: true };
  }
  return { ok: false };
});

// ---------- Discord: vincular la cuenta (sólo nombre y foto) y las fotos en la cancha ----------
// «Vincular Discord» abre el permiso de Discord (scope identify) con la app del bot del club; con el permiso se leen
// tu nombre y tu foto y la llave se tira enseguida (no se guarda). Para que ande, la app de Discord tiene que tener
// http://127.0.0.1/callback en OAuth2 → Redirects.
const PUERTO_VUELTA = 53134;
const VUELTA_DISCORD = `http://127.0.0.1:${PUERTO_VUELTA}/callback`;  // la que hay que agregar en OAuth2 → Redirects
const FALTA_REDIRECT = `Si Discord dijo «redirect_uri no válido»: en discord.com/developers → la app de River Bot → OAuth2 → Redirects, agregá ${VUELTA_DISCORD} y guardá.`;
async function aDatoUrl(url, lado = 128) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const img = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer()));
  if (img.isEmpty()) throw new Error("no es una imagen");
  return img.resize({ width: lado, height: lado, quality: "best" }).toDataURL();
}
// lo que vuelve de Discord (en la ventana de la app o en el navegador): la llave se usa una vez y se tira
async function cuentaDesdeVuelta(params, estado, usar) {
  if (params.get("state") !== estado) return { ok: false, mensaje: "La respuesta de Discord no coincide. Probá de nuevo." };
  const llave = params.get("access_token");
  if (!llave) return { ok: false, mensaje: params.get("error") === "access_denied" ? "Cancelaste el permiso." : FALTA_REDIRECT };
  if (usar) return usar(llave);
  try {
    const r = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${llave}` } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const u = await r.json();
    const fotoUrl = u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(u.id) >> 22n) % 6}.png`;
    let foto = null;
    try { foto = await aDatoUrl(fotoUrl); } catch { /* sin foto */ }
    ajustes.discordCuenta = { id: u.id, usuario: u.username, nombre: u.global_name || u.username, foto };
    guardarAjustes(); aLosMarcos("ajustes"); interfaz?.webContents.send("ajustes", ajustes);
    return { ok: true };
  } catch { return { ok: false, mensaje: "No pude leer tu cuenta de Discord. Probá de nuevo." }; }
}
// permiso: qué se le pide a Discord. usar: qué hacer con la llave (si no, sólo se leen nombre y foto)
function vincularDiscord(modo, { permiso = "identify", usar = null } = {}) {
  // para vincular se usa la app de River Bot (la del club, que tiene el redirect); el «Application ID» de Ajustes es
  // otra cosa: la app de «Jugando River Haxball» en tu perfil, y sólo se usa si todavía no se sabe la del club
  const app = String(datosClub?.discord?.app || ajustes.discordAppId || "").trim();
  if (!/^\d{15,22}$/.test(app)) return Promise.resolve({ ok: false, mensaje: "Todavía no sé la app de Discord del club: abrí la lista de salas un momento y probá de nuevo." });
  const estado = crypto.randomBytes(12).toString("hex");
  const q = new URLSearchParams({ client_id: app, response_type: "token", scope: permiso, redirect_uri: VUELTA_DISCORD, state: estado, prompt: "consent" });
  const url = `https://discord.com/oauth2/authorize?${q}`;
  if (modo === "navegador") return vincularEnNavegador(url, estado, usar);
  return new Promise((listo) => {
    const ventanaLogin = new BrowserWindow({ width: 520, height: 820, title: "Vincular Discord",
      autoHideMenuBar: true, backgroundColor: "#121214", webPreferences: { sandbox: true, contextIsolation: true, partition: "vincular-discord" } });
    let terminado = false;
    const terminar = (r) => { if (terminado) return; terminado = true; try { ventanaLogin.close(); } catch { /* ya */ } listo(r); };
    const mirar = async (e, destino) => {
      if (!String(destino).startsWith(VUELTA_DISCORD)) return;
      e.preventDefault();
      terminar(await cuentaDesdeVuelta(new URLSearchParams(String(destino).split("#")[1] || String(destino).split("?")[1] || ""), estado, usar));
    };
    ventanaLogin.webContents.on("will-redirect", mirar);
    ventanaLogin.webContents.on("will-navigate", mirar);
    ventanaLogin.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    ventanaLogin.on("closed", () => terminar({ ok: false, mensaje: FALTA_REDIRECT }));
    ventanaLogin.loadURL(url);
  });
}
// con el navegador: Discord vuelve a http://127.0.0.1:53134/callback, donde la app escucha un ratito (5 minutos, sólo
// en esta PC). La llave viene después del #, que el navegador no manda: una paginita la lee y se la pasa a la app.
let servidorVuelta = null, cortarVuelta = null;
function vincularEnNavegador(url, estado, usar) {
  const http = require("http");
  try { servidorVuelta?.close(); } catch { /* ya */ }
  cortarVuelta?.();  // si cerraste la pestaña y tocaste de nuevo, no hay que esperar a que venza la anterior
  return new Promise((listo) => {
    let terminado = false;
    cortarVuelta = () => terminar({ ok: false, otraVez: true, mensaje: "" });
    const terminar = (r) => { if (terminado) return; terminado = true; clearTimeout(reloj); setTimeout(() => { try { servidor.close(); } catch { /* ya */ } }, r.otraVez ? 0 : 1500); listo(r); };
    const pagina = (titulo, texto) => `<!doctype html><meta charset="utf-8"><title>River Haxball</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0b;color:#f4f4f5;font:16px 'Segoe UI',sans-serif;text-align:center"><div><h1 style="font-size:34px;margin:0 0 10px">${titulo}</h1><p style="color:#9b9ea6;margin:0">${texto}</p></div>`;
    const servidor = servidorVuelta = http.createServer(async (pedido, resp) => {
      const u = new URL(pedido.url, `http://127.0.0.1:${PUERTO_VUELTA}`);
      resp.setHeader("Content-Type", "text/html; charset=utf-8");
      if (u.pathname === "/callback") {
        // la paginita: manda lo que hay después del # a /listo (sin la llave en el historial del navegador)
        return resp.end(`<!doctype html><meta charset="utf-8"><script>const h=location.hash.slice(1)||location.search.slice(1);history.replaceState(null,"","/callback");location.replace("/listo?"+h);</script>`);
      }
      if (u.pathname === "/listo") {
        const r = await cuentaDesdeVuelta(u.searchParams, estado, usar);
        resp.end(r.ok ? pagina("¡Listo!", "Tu Discord quedó vinculado. Podés cerrar esta pestaña y volver a River Haxball.")
                      : pagina("No se pudo", r.mensaje || ""));
        if (r.ok) mostrarVentana();
        return terminar(r);
      }
      resp.statusCode = 404; resp.end("");
    });
    const reloj = setTimeout(() => terminar({ ok: false, mensaje: "Pasaron 5 minutos sin respuesta de Discord. Probá de nuevo." }), 5 * 60 * 1000);
    let intentos = 0;
    servidor.on("error", () => (++intentos < 8 && !terminado) ? setTimeout(() => { try { servidor.listen(PUERTO_VUELTA, "127.0.0.1", () => shell.openExternal(url)); } catch { /* sigue el próximo */ } }, 300) : terminar({ ok: false, mensaje: `No pude escuchar en el puerto ${PUERTO_VUELTA}: cerrá otra River Haxball abierta y probá de nuevo.` }));
    servidor.listen(PUERTO_VUELTA, "127.0.0.1", () => shell.openExternal(url));
  });
}
// ---------- amigos del club (amigos.js) ----------
function armarAmigos() {
  let cifrar = null;
  try { if (safeStorage.isEncryptionAvailable()) cifrar = { cerrar: (t) => safeStorage.encryptString(t).toString("base64"), abrir: (t) => safeStorage.decryptString(Buffer.from(t, "base64")) }; } catch { /* sin cifrado */ }
  amigos = crearAmigos({ archivo: path.join(app.getPath("userData"), "amigos.json"), servidor: process.env.RIVERHAX_API || PAGINA, cifrar,
    situacion: () => (partido.enSala ? { estado: "sala", codigo: partido.codigo, nombre: partido.nombre, conClave: partido.conClave } : entrenar.activo() ? { estado: "entrenar" } : { estado: "menu" }),
    enVivo: () => partidoEnVivo(partido, proximos), alCambiar: (e) => interfaz?.webContents.send("amigos", e) });
  amigos.arrancar();
}
ipcMain.handle("amigos", async (e, accion, dato) => {
  if (esDelJuego(e) || !amigos) return null;
  if (accion === "estado") return amigos.estado();
  if (accion === "lista") return amigos.lista();
  if (accion === "mostrar") return amigos.mostrar(dato);
  if (accion === "salir") return amigos.salir();
  if (accion === "conectar" || accion === "conectar-navegador") {
    await traerProximos();
    const r = await vincularDiscord(accion === "conectar-navegador" ? "navegador" : "app", { permiso: "identify guilds",
      usar: async (llave) => { const x = await amigos.entrar(llave); return x.ok ? x : { ok: false, mensaje: x.error }; } });
    return { ...amigos.estado(), ok: r.ok, otraVez: r.otraVez, mensaje: r.mensaje };
  }
  return null;
});
ipcMain.handle("discord-cuenta", async (e, accion) => {
  if (esDelJuego(e)) return null;
  if (accion === "vincular" || accion === "vincular-navegador") {
    await traerProximos();
    return vincularDiscord(accion === "vincular-navegador" ? "navegador" : "app");
  }
  if (accion === "desvincular") {
    ajustes.discordCuenta = null;
    for (const p of ajustes.perfiles || []) if (p.foto === "discord") p.foto = "";
    guardarAjustes(); aLosMarcos("ajustes"); interfaz?.webContents.send("ajustes", ajustes);
    return { ok: true };
  }
  return null;
});
ipcMain.handle("elegir-foto", async (e) => {
  if (esDelJuego(e)) return null;
  const r = await dialog.showOpenDialog(ventana, { title: "Elegí una foto para tu avatar", properties: ["openFile"],
    filters: [{ name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) return { ok: false, mensaje: "Esa imagen no se pudo abrir." };
  const { width: w, height: h } = img.getSize(), lado = Math.min(w, h);
  const cuadrada = img.crop({ x: Math.floor((w - lado) / 2), y: Math.floor((h - lado) / 2), width: lado, height: lado });  // el centro, cuadrado
  return { ok: true, foto: cuadrada.resize({ width: 128, height: 128, quality: "best" }).toDataURL() };
});
// las fotos para la cancha: la tuya (la del perfil activo) y las del club (/foto), ya bajadas como data: para que el
// lienzo de Haxball no quede «manchado» (si no, los clips con F9 dejan de andar)
const fotosBajadas = new Map();
async function fotoDe(url) {
  if (!fotosBajadas.has(url)) fotosBajadas.set(url, aDatoUrl(url, 64).catch(() => null));
  return fotosBajadas.get(url);
}
function miFoto() {
  const p = (ajustes.perfiles || []).find((x) => x.id === ajustes.perfilActivo);
  const cual = p ? p.foto : (ajustes.discordCuenta ? "discord" : "");
  if (cual === "propia" && p?.fotoPropia) return p.fotoPropia;
  if (cual === "discord" && ajustes.discordCuenta?.foto) return ajustes.discordCuenta.foto;
  return null;
}
ipcMain.handle("fotos-cancha", async () => {
  if (ajustes.fotosCancha === false) return { mia: null, club: {} };
  await traerProximos();
  const club = {};
  for (const f of (datosClub?.fotos || []).slice(0, 200)) {
    if (!f?.nick || !/^https:\/\/cdn\.discordapp\.com\//.test(f.foto || "")) continue;
    const dato = await fotoDe(f.foto);
    if (dato) club[f.nick] = dato;
  }
  return { mia: miFoto(), club };
});

// ---------- silenciar a alguien en el chat (sólo para vos: los demás lo siguen viendo) ----------
function silenciar(nick, quitar) {
  const n = String(nick || "").trim().slice(0, 40);
  if (!n) return;
  ajustes.silenciados = quitar ? ajustes.silenciados.filter((x) => x !== n) : [...new Set([...ajustes.silenciados, n])];
  guardarAjustes();
  aLosMarcos("ajustes", ajustes);
  interfaz?.webContents.send("ajustes", ajustes);
}

// ---------- arranque ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // otra vez abierto (doble clic, o una tarea del clic derecho en la barra de tareas): se usa la que ya está
  app.on("second-instance", (e, argv) => { if (process.env.RIVERHAX_DEBUG) console.log("[segunda]", argv.join(" ")); if (linkDe(argv)) entrarPorLink(linkDe(argv)); else if (tareaDe(argv)) hacerTarea(argv); else mostrarVentana(); });
  if (app.isPackaged) app.setAsDefaultProtocolClient("riverhaxball");
  app.whenReady().then(async () => {
    configurarDiscord();
    ponerArranque();
    if (ajustes.arrancarConWindows) crearBandeja();
    const tarea = tareaDe(process.argv);
    const soloBandeja = process.argv.includes("--bandeja") && bandeja;
    if (tarea === "pagina" || tarea === "bot") {  // desde la barra de tareas, sin River Haxball abierto
      await hacerTarea(process.argv);
      if (!bandeja) return app.quit();
    } else if (!soloBandeja) {
      crearVentana();
      if (linkDe(process.argv)) entrarPorLink(linkDe(process.argv));
      else if (tarea) hacerTarea(process.argv);
    }
    traerProximos().then(revisarAvisos);
    setInterval(traerProximos, 5 * 60 * 1000);
    setInterval(revisarAvisos, 30 * 1000);
    setInterval(pintarEstadoBot, 10 * 1000);
    armarAmigos();
    setTimeout(prioridad, 1500); setInterval(prioridad, 5000);
    if (arranqueVideo.volvio) guardarAjustes();
    if (arranqueVideo.interruptores.length) { video.probar(MARCA_VIDEO); setTimeout(() => video.anduvo(MARCA_VIDEO), 20000); }
    setTimeout(buscarActualizaciones, 15 * 1000);  // al rato de abrir, y después cada 6 horas
    if (process.env.RIVERHAX_CARTEL) setTimeout(() => { avisarActualizacion({ estado: "disponible", nueva: process.env.RIVERHAX_CARTEL }); ofrecerActualizacion(true); }, 6000);  // sólo para probar
    setInterval(buscarActualizaciones, 6 * 3600 * 1000);
  });
  let saliendo = false;
  let despedido = false;
  app.on("before-quit", (e) => {
    video.anduvo(MARCA_VIDEO);  // se cerró bien
    presencia.cerrar();
    if (!despedido && !ventanaSala && amigos && amigos.estado().mostrar !== "no") {  // avisa que ya no estás (como mucho 1,5 s)
      e.preventDefault(); despedido = true;
      return void Promise.race([amigos.cerrar(), new Promise((r) => setTimeout(r, 1500))]).finally(() => app.quit());
    }
    if (ventanaSala && !saliendo) {  // primero se guarda la rec de la sala
      e.preventDefault();
      saliendo = true;
      cerrarSala().finally(() => app.quit());
    }
  });
  app.on("window-all-closed", () => { if (!bandeja) app.quit(); });
}
