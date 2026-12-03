// River Haxball: el Haxball oficial adentro, con la interfaz de River alrededor
// (riel a la izquierda con paneles: Jugar, Gráficos, River Bot y Ajustes).
// El juego en sí no se toca: las salas, el clic en tu nick y el cartel del medio para la SS quedan igual.
const { app, BaseWindow, WebContentsView, ipcMain, shell, dialog, nativeImage, nativeTheme } = require("electron");
const path = require("path");
const fs = require("fs");
const net = require("net");
const { spawn } = require("child_process");
const { Presencia } = require("./discord");

const HAXBALL = process.env.RIVERHAX_URL || "https://www.haxball.com/play";  // RIVERHAX_URL solo para probar
const RIEL = 68, PANEL = 400;
const PUERTO_BOT = 47555;
const PAGINA = "https://cabrera-ulises.github.io/rivercamp";
const DATOS_CLUB = process.env.RIVERHAX_DATOS || `${PAGINA}/datos.json`;  // lo que publica River Bot para la página

// ---------- ajustes (se leen antes de arrancar: los FPS ilimitados se prenden al iniciar) ----------
const AJUSTES_BASE = {
  discordPresencia: true, discordAppId: "", discordMostrarSala: false,
  preset: "equilibrado", fpsIlimitados: false, fuegosBienvenida: true, festejoGol: true,
  carpetaBot: "", nickManual: "", marcarVos: true, salasRecientes: [], sinAnuncios: true,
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
try { ajustes = { ...AJUSTES_BASE, ...JSON.parse(fs.readFileSync(RUTA_AJUSTES, "utf8")) }; } catch { /* primera vez */ }
const FPS_AL_ARRANCAR = ajustes.fpsIlimitados;
if (FPS_AL_ARRANCAR) {  // sin tope de cuadros (como "FPS ilimitados" de otros clientes); usa más placa de video
  app.commandLine.appendSwitch("disable-frame-rate-limit");
  app.commandLine.appendSwitch("disable-gpu-vsync");
}
const guardarAjustes = () => { try { fs.writeFileSync(RUTA_AJUSTES, JSON.stringify(ajustes, null, 2)); } catch { /* no es grave */ } };

let ventana, interfaz, juego, panelAbierto = false, pantallaCompleta = false;

// ---------- Discord: "Jugando River Haxball" en tu perfil ----------
let estadoDiscord = "apagado";
const presencia = new Presencia((estado) => { estadoDiscord = estado; interfaz?.webContents.send("discord", estado); });
let partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
function actualizarPresencia() {
  const base = { assets: { large_image: `${PAGINA}/img/river-haxball.png`, large_text: "River Haxball · River Camp #5" },
                 buttons: [{ label: "River Camp #5", url: PAGINA }] };
  if (!partido.enSala) return presencia.poner({ ...base, details: "Buscando sala" });
  const equipo = { rojo: "Rojo", azul: "Azul" }[partido.equipo];
  const hayPartido = partido.rojo + partido.azul > 0 || equipo;
  presencia.poner({
    ...base,
    details: (ajustes.discordMostrarSala && partido.nombre ? partido.nombre : "En una sala de Haxball").slice(0, 120),
    state: hayPartido ? `Rojo ${partido.rojo} - ${partido.azul} Azul${equipo ? ` · juega en ${equipo}` : ""}` : "Esperando el partido",
    timestamps: { start: partido.desde },
  });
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
// después la carpeta elegida en Ajustes y las carpetas de al lado de esta app.
function ubicacionAnotada() {
  try {
    const u = JSON.parse(fs.readFileSync(path.join(app.getPath("appData"), "RiverBot", "ubicacion.json"), "utf8"));
    if (u.carpeta && fs.existsSync(path.join(u.carpeta, "bot.py"))) return u;
  } catch { /* todavía no se abrió nunca */ }
  return null;
}
function buscarCarpetaBot() {
  const anotada = ubicacionAnotada();
  const candidatos = [ajustes.carpetaBot, anotada?.carpeta, path.dirname(app.getAppPath()), path.dirname(path.dirname(app.getAppPath())),
                      path.dirname(process.execPath)].filter(Boolean);
  return candidatos.find((c) => fs.existsSync(path.join(c, "bot.py"))) || null;
}
async function elegirCarpetaBot() {
  const r = await dialog.showOpenDialog(ventana, { title: "¿Dónde está la carpeta de River Bot? (la que tiene bot.py)", properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return null;
  const c = r.filePaths[0];
  if (!fs.existsSync(path.join(c, "bot.py"))) {
    dialog.showMessageBox(ventana, { type: "warning", message: "En esa carpeta no está bot.py.", detail: "Elegí la carpeta donde tenés River Bot (bot.py, RiverBot.pyw, el .env…)." });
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
  const exe = path.join(c, "RiverBot.exe"), pyw = path.join(c, "RiverBot.pyw");
  if (fs.existsSync(exe)) formas.push([exe]);
  if (fs.existsSync(pyw)) {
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
    return { ok: false, mensaje: "River Bot no se abrió. Abrilo una vez con doble clic en RiverBot.pyw (o RiverBot.exe) para ver qué pasa; si hay un error queda en logs/error_app.log." };
  }
  return { ok: false, mensaje: "No pude abrir River Bot (" + errores.join(" · ") + "). ¿Está instalado Python? Probá abrir RiverBot.pyw con doble clic." };
}

// ---------- ventana ----------
function acomodar() {
  const [ancho, alto] = ventana.getContentSize();
  const izquierda = pantallaCompleta ? 0 : RIEL;
  interfaz.setBounds({ x: 0, y: 0, width: pantallaCompleta ? 0 : (panelAbierto ? RIEL + PANEL : RIEL), height: alto });
  juego.setBounds({ x: izquierda, y: 0, width: Math.max(0, ancho - izquierda), height: alto });
}
const esHaxball = (url) => { try { return /(^|\.)haxball\.com$/i.test(new URL(url).hostname) || url.startsWith(HAXBALL); } catch { return false; } };

function abrirSala(texto) {
  const t = String(texto || "").trim();
  if (!t) return juego.webContents.loadURL(HAXBALL);
  const codigo = t.match(/[?&]c=([\w-]+)/)?.[1] || (/^[\w-]{6,20}$/.test(t) ? t : null);
  if (codigo) return juego.webContents.loadURL(`https://www.haxball.com/play?c=${codigo}`);
  if (esHaxball(t)) return juego.webContents.loadURL(t);
}
function anotarSala(url) {
  const codigo = String(url).match(/[?&]c=([\w-]+)/)?.[1];
  if (!codigo) return;
  ajustes.salasRecientes = [{ codigo, cuando: Date.now(), nombre: ajustes.salasRecientes.find((s) => s.codigo === codigo)?.nombre || "" },
                            ...ajustes.salasRecientes.filter((s) => s.codigo !== codigo)].slice(0, 10);
  guardarAjustes();
  interfaz.webContents.send("ajustes", ajustes);
}

function atajos(evento, tecla) {
  if (tecla.type !== "keyDown") return;
  if (tecla.key === "F11") { evento.preventDefault(); pantallaCompleta = !pantallaCompleta; ventana.setFullScreen(pantallaCompleta); acomodar(); }
}

function aLosMarcos(canal, dato) {  // el juego vive en un iframe: hay que mandarle a cada marco
  for (const marco of juego.webContents.mainFrame.framesInSubtree) { try { marco.send(canal, dato); } catch { /* se fue */ } }
}

function crearVentana() {
  nativeTheme.themeSource = "dark";  // Windows dibuja la barra de arriba negra (no blanca ni del color de acento)
  ventana = new BaseWindow({ width: 1440, height: 860, minWidth: 1000, minHeight: 620, backgroundColor: "#0b0b0b",
                             title: "River Haxball", autoHideMenuBar: true,
                             icon: nativeImage.createFromPath(path.join(__dirname, "recursos", "icono.png")) });
  ventana.setMenu?.(null);
  interfaz = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-interfaz.js"), contextIsolation: true, sandbox: true,
                                                     backgroundThrottling: false } });  // los fundidos siguen aunque la ventana quede atrás
  interfaz.setBackgroundColor("#00000000");
  juego = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-juego.js"), contextIsolation: true, sandbox: true,
                                                  nodeIntegrationInSubFrames: true, backgroundThrottling: false } });
  ventana.contentView.addChildView(juego);
  ventana.contentView.addChildView(interfaz);
  interfaz.webContents.loadFile(path.join(__dirname, "interfaz.html"));
  juego.webContents.session.webRequest.onBeforeRequest(FILTRO_ANUNCIOS, (detalle, responder) =>
    responder({ cancel: ajustes.sinAnuncios !== false }));
  juego.webContents.loadURL(HAXBALL);
  acomodar();
  ventana.on("resize", acomodar);
  ventana.on("closed", () => app.quit());

  const afuera = (url) => { if (!esHaxball(url)) { shell.openExternal(url); return true; } return false; };
  juego.webContents.setWindowOpenHandler(({ url }) => { if (!afuera(url)) juego.webContents.loadURL(url); return { action: "deny" }; });
  juego.webContents.on("will-navigate", (e, url) => { if (afuera(url)) e.preventDefault(); });
  juego.webContents.on("did-navigate", (e, url) => anotarSala(url));
  juego.webContents.on("did-navigate-in-page", (e, url) => anotarSala(url));
  interfaz.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  juego.webContents.on("before-input-event", atajos);
  interfaz.webContents.on("before-input-event", atajos);
  juego.webContents.on("page-title-updated", (e) => { e.preventDefault(); ventana.setTitle("River Haxball"); });
}

// ---------- lo que piden la interfaz y el juego ----------
ipcMain.handle("ajustes", () => ({ ...ajustes, fpsActivos: FPS_AL_ARRANCAR }));
ipcMain.handle("guardar-ajustes", (e, cambios) => {
  Object.assign(ajustes, cambios);
  guardarAjustes();
  if (["discordPresencia", "discordAppId", "discordMostrarSala"].some((k) => k in cambios)) configurarDiscord();
  aLosMarcos("ajustes", ajustes);
  return { ...ajustes, fpsActivos: FPS_AL_ARRANCAR };
});
ipcMain.handle("abrir-carpeta", () => { fs.mkdirSync(carpetaBase(), { recursive: true }); return shell.openPath(carpetaBase()); });
ipcMain.handle("estado-bot", () => estadoBot());
ipcMain.handle("accion-bot", async (e, orden) => {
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
});
ipcMain.handle("elegir-carpeta-bot", async () => (await elegirCarpetaBot()) || ajustes.carpetaBot || "");
ipcMain.handle("carpeta-bot", () => buscarCarpetaBot() || "");
ipcMain.handle("sala", (e, texto) => { abrirSala(texto); juego.webContents.focus(); });
ipcMain.handle("panel", (e, abierto) => { panelAbierto = !!abierto; acomodar(); if (!abierto) juego.webContents.focus(); });
ipcMain.handle("enfocar-juego", () => juego.webContents.focus());
ipcMain.handle("pagina-club", () => shell.openExternal(PAGINA));
ipcMain.handle("estado-discord", () => estadoDiscord);
ipcMain.handle("proximo-partido", async () => {
  try {
    const r = await fetch(DATOS_CLUB, { cache: "no-store" });
    if (!r.ok) return null;
    const d = await r.json();
    return (d.proximos || []).find((p) => p.ts * 1000 > Date.now() - 3 * 3600 * 1000) || null;
  } catch { return null; }
});
ipcMain.handle("reiniciar-app", () => { app.relaunch(); app.exit(0); });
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
ipcMain.on("juego", (e, evento) => {
  if (process.env.RIVERHAX_DEBUG) console.log("[juego]", JSON.stringify(evento));
  interfaz.webContents.send("juego", evento);
  if (evento.tipo === "sala") partido = { enSala: true, nombre: evento.nombre || "", desde: Date.now(), rojo: 0, azul: 0, equipo: partido.equipo };
  else if (evento.tipo === "salir") partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
  else if (evento.tipo === "marcador") Object.assign(partido, { rojo: evento.rojo, azul: evento.azul, equipo: evento.equipo || partido.equipo });
  else if (evento.tipo === "equipo") partido.equipo = evento.equipo;
  else if (evento.tipo === "nombre") partido.nombre = evento.nombre || partido.nombre;
  else return;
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

// ---------- arranque ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
  app.whenReady().then(() => { crearVentana(); configurarDiscord(); });
  app.on("before-quit", () => presencia.cerrar());
  app.on("window-all-closed", () => app.quit());
}
