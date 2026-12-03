// River Haxball: Haxball oficial adentro, con la barra de River arriba (hinchada y River Bot).
// El juego no se toca: el clic en tu nick y el cartel del medio para la SS quedan como en Haxball normal.
const { app, BaseWindow, WebContentsView, ipcMain, shell, dialog, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const net = require("net");
const { spawn } = require("child_process");
const { pathToFileURL } = require("url");

const HAXBALL = process.env.RIVERHAX_URL || "https://www.haxball.com/play";  // RIVERHAX_URL solo para probar
const ALTO_BARRA = 46;
const PUERTO_BOT = 47555;
const EXTENSIONES = [".mp3", ".ogg", ".wav", ".m4a", ".aac", ".flac", ".opus"];

let ventana, barra, juego, pantallaCompleta = false, desplegada = false;
const ALTO_DESPLEGADA = 420;  // mientras hay un menú abierto, la barra (transparente) baja sobre el juego

// ---------- ajustes (se guardan en la carpeta de datos de la app) ----------
const ARCHIVO_AJUSTES = () => path.join(app.getPath("userData"), "ajustes.json");
const AJUSTES_BASE = { volumen: 0.6, golAutomatico: true, mezclar: true, carpetaBot: "", nickManual: "", marcarVos: true };
let ajustes = { ...AJUSTES_BASE };

function leerAjustes() {
  try { ajustes = { ...AJUSTES_BASE, ...JSON.parse(fs.readFileSync(ARCHIVO_AJUSTES(), "utf8")) }; } catch { /* primera vez */ }
}
function guardarAjustes() {
  try { fs.writeFileSync(ARCHIVO_AJUSTES(), JSON.stringify(ajustes, null, 2)); } catch { /* no es grave */ }
}

// ---------- canciones de la hinchada (las pone el usuario) ----------
function carpetaCanciones() {
  const c = path.join(app.getPath("documents"), "River Haxball", "canciones");
  if (!fs.existsSync(c)) {
    fs.mkdirSync(c, { recursive: true });
    fs.writeFileSync(path.join(c, "LEEME.txt"),
      "Poné acá tus canciones de la hinchada (mp3, ogg, wav o m4a).\r\n" +
      "Las que empiecen con \"gol\" (por ejemplo gol-river.mp3) suenan cuando mete tu equipo.\r\n" +
      "Después tocá el botón de recargar en la barra de River Haxball.\r\n");
  }
  return c;
}
function listarCanciones() {
  const c = carpetaCanciones();
  return fs.readdirSync(c)
    .filter((f) => EXTENSIONES.includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "es"))
    .map((f) => ({ nombre: path.parse(f).name, url: pathToFileURL(path.join(c, f)).href,
                   gol: /^gol/i.test(f) }));
}

// ---------- River Bot (habla con la app RiverBot por el puerto local) ----------
function hablarConBot(orden) {
  return new Promise((listo) => {
    let respuesta = "";
    const s = net.createConnection({ host: "127.0.0.1", port: PUERTO_BOT });
    s.setTimeout(1500);
    s.on("connect", () => s.write(orden + "\n"));
    s.on("data", (d) => (respuesta += d));
    s.on("end", () => listo(respuesta));
    s.on("close", () => listo(respuesta || null));
    s.on("timeout", () => { s.destroy(); listo(null); });
    s.on("error", () => listo(null));
  });
}

async function estadoBot() {
  const r = await hablarConBot("estado");
  if (!r) return { estado: "cerrado", texto: "River Bot cerrado" };
  try { return JSON.parse(r); } catch { return { estado: "cerrado", texto: "River Bot cerrado" }; }
}

function buscarCarpetaBot() {
  const candidatos = [ajustes.carpetaBot, path.dirname(app.getAppPath()), path.dirname(path.dirname(app.getAppPath())),
                      path.dirname(process.execPath)].filter(Boolean);
  return candidatos.find((c) => fs.existsSync(path.join(c, "bot.py"))) || null;
}

async function abrirRiverBot() {
  let carpeta = buscarCarpetaBot();
  if (!carpeta) {
    const r = await dialog.showOpenDialog(ventana, {
      title: "¿Dónde está la carpeta de River Bot?", properties: ["openDirectory"],
      message: "Elegí la carpeta donde está bot.py (y RiverBot.exe o RiverBot.pyw).",
    });
    if (r.canceled || !r.filePaths[0]) return false;
    carpeta = r.filePaths[0];
    if (!fs.existsSync(path.join(carpeta, "bot.py"))) {
      dialog.showMessageBox(ventana, { type: "warning", message: "En esa carpeta no está bot.py." });
      return false;
    }
    ajustes.carpetaBot = carpeta;
    guardarAjustes();
  }
  const exe = path.join(carpeta, "RiverBot.exe");
  const pyw = path.join(carpeta, "RiverBot.pyw");
  const opciones = { cwd: carpeta, detached: true, stdio: "ignore", windowsHide: true };
  try {
    if (fs.existsSync(exe)) spawn(exe, ["--bandeja"], opciones).unref();
    else if (fs.existsSync(pyw)) spawn(process.platform === "win32" ? "pythonw" : "python3", [pyw, "--bandeja"], opciones).unref();
    else throw new Error("No encontré RiverBot.exe ni RiverBot.pyw en " + carpeta);
    return true;
  } catch (e) {
    dialog.showMessageBox(ventana, { type: "error", message: "No pude abrir River Bot.", detail: String(e.message || e) });
    return false;
  }
}

// ---------- ventana ----------
function acomodar() {
  const [ancho, alto] = ventana.getContentSize();
  const arriba = pantallaCompleta ? 0 : ALTO_BARRA;
  barra.setBounds({ x: 0, y: 0, width: ancho, height: pantallaCompleta ? 0 : desplegada ? Math.min(alto, ALTO_DESPLEGADA) : ALTO_BARRA });
  juego.setBounds({ x: 0, y: arriba, width: ancho, height: Math.max(0, alto - arriba) });
}

function esHaxball(url) {
  try { return /(^|\.)haxball\.com$/i.test(new URL(url).hostname) || url.startsWith(HAXBALL); }
  catch { return false; }
}

function abrirSala(texto) {
  const t = String(texto || "").trim();
  if (!t) return juego.webContents.loadURL(HAXBALL);
  const codigo = t.match(/[?&]c=([\w-]+)/)?.[1] || (/^[\w-]{6,20}$/.test(t) ? t : null);
  if (codigo) return juego.webContents.loadURL(`https://www.haxball.com/play?c=${codigo}`);
  if (esHaxball(t)) return juego.webContents.loadURL(t);
}

function atajos(evento, tecla) {
  if (tecla.type !== "keyDown") return;
  const mapa = { F7: "pausa", F8: "siguiente", F9: "gol" };
  if (mapa[tecla.key]) { evento.preventDefault(); barra.webContents.send("atajo", mapa[tecla.key]); }
  if (tecla.key === "F11") { evento.preventDefault(); pantallaCompleta = !pantallaCompleta; ventana.setFullScreen(pantallaCompleta); acomodar(); }
}

function crearVentana() {
  const icono = nativeImage.createFromPath(path.join(__dirname, "recursos", "icono.png"));
  ventana = new BaseWindow({ width: 1366, height: 820, minWidth: 960, minHeight: 600, backgroundColor: "#0b0b0b",
                             title: "River Haxball", icon: icono, autoHideMenuBar: true });
  ventana.setMenu?.(null);

  barra = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-barra.js"),
                                                  contextIsolation: true, sandbox: true } });
  barra.setBackgroundColor("#00000000");  // transparente: así los menús pueden bajar sobre el juego
  juego = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-juego.js"),
                                                  contextIsolation: true, sandbox: true,
                                                  nodeIntegrationInSubFrames: true } });  // el preload entra también al iframe del juego
  ventana.contentView.addChildView(juego);
  ventana.contentView.addChildView(barra);
  barra.webContents.loadFile(path.join(__dirname, "barra.html"));
  juego.webContents.loadURL(HAXBALL);
  acomodar();
  ventana.on("resize", acomodar);
  ventana.on("closed", () => app.quit());

  // links de afuera (Discord, YouTube...) se abren en el navegador; Haxball queda adentro
  const afuera = (url) => { if (!esHaxball(url)) { shell.openExternal(url); return true; } return false; };
  juego.webContents.setWindowOpenHandler(({ url }) => { if (!afuera(url)) juego.webContents.loadURL(url); return { action: "deny" }; });
  juego.webContents.on("will-navigate", (e, url) => { if (afuera(url)) e.preventDefault(); });
  barra.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  juego.webContents.on("before-input-event", atajos);
  barra.webContents.on("before-input-event", atajos);
  juego.webContents.on("page-title-updated", (e, titulo) => ventana.setTitle(titulo ? `River Haxball · ${titulo}` : "River Haxball"));
}

// ---------- lo que pide la barra y el juego ----------
ipcMain.handle("ajustes", () => ajustes);
ipcMain.handle("guardar-ajustes", (e, cambios) => {
  Object.assign(ajustes, cambios);
  guardarAjustes();
  for (const marco of juego.webContents.mainFrame.framesInSubtree) {  // el juego vive en un iframe adentro
    try { marco.send("ajustes", ajustes); } catch { /* marco que se fue */ }
  }
  return ajustes;
});
ipcMain.handle("canciones", () => listarCanciones());
ipcMain.handle("abrir-canciones", () => shell.openPath(carpetaCanciones()));
ipcMain.handle("estado-bot", () => estadoBot());
ipcMain.handle("accion-bot", async (e, orden) => {
  const estado = await estadoBot();
  if (estado.estado === "cerrado") {
    if (orden === "prender" || orden === "mostrar") return abrirRiverBot();
    return false;
  }
  return !!(await hablarConBot(orden));
});
ipcMain.handle("sala", (e, texto) => { abrirSala(texto); juego.webContents.focus(); });
ipcMain.handle("enfocar-juego", () => juego.webContents.focus());
ipcMain.handle("desplegar", (e, abierto) => { desplegada = !!abierto; acomodar(); });
ipcMain.handle("diagnostico", async () => {
  // Guarda cómo está armada la pantalla de Haxball, para arreglar el VOS o el gol si un día cambia el juego.
  const partes = [];
  for (const marco of juego.webContents.mainFrame.framesInSubtree) {
    try { partes.push(`<!-- ${marco.url} -->\n` + await marco.executeJavaScript("document.documentElement.outerHTML.slice(0, 300000)")); }
    catch (err) { partes.push(`<!-- ${marco.url}: ${err} -->`); }
  }
  const archivo = path.join(app.getPath("documents"), "River Haxball", "diagnostico.html");
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, partes.join("\n\n"));
  shell.showItemInFolder(archivo);
  return archivo;
});
// eventos del juego (desde el preload): gol, mi equipo
ipcMain.on("juego", (e, evento) => barra.webContents.send("juego", evento));

// ---------- arranque ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
  app.whenReady().then(() => { leerAjustes(); carpetaCanciones(); crearVentana(); });
  app.on("window-all-closed", () => app.quit());
}
