// River Haxball: el Haxball oficial adentro, con la interfaz de River alrededor
// (riel a la izquierda con paneles: Jugar, Hinchada, Gráficos, River Bot y Ajustes).
// El juego en sí no se toca: las salas, el clic en tu nick y el cartel del medio para la SS quedan igual.
const { app, BaseWindow, WebContentsView, ipcMain, shell, dialog, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const net = require("net");
const { spawn } = require("child_process");
const { pathToFileURL } = require("url");
const { Presencia } = require("./discord");

const HAXBALL = process.env.RIVERHAX_URL || "https://www.haxball.com/play";  // RIVERHAX_URL solo para probar
const RIEL = 68, PANEL = 400;
const PUERTO_BOT = 47555;
const AUDIO = [".mp3", ".ogg", ".wav", ".m4a", ".aac", ".flac", ".opus", ".webm"];
const TIPOS = { canciones: ["canciones"] };
const PAGINA = "https://cabrera-ulises.github.io/rivercamp";
const DATOS_CLUB = process.env.RIVERHAX_DATOS || `${PAGINA}/datos.json`;  // lo que publica River Bot para la página

// ---------- ajustes (se leen antes de arrancar: los FPS ilimitados se prenden al iniciar) ----------
const AJUSTES_BASE = {
  volumen: 0.6, transicion: 3, bajarEnGoles: true,
  discordPresencia: true, discordAppId: "", discordMostrarSala: false,
  preset: "equilibrado", fpsIlimitados: false, fuegosBienvenida: true, festejoGol: true,
  carpetaBot: "", nickManual: "", marcarVos: true, salasRecientes: [],
};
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
  const base = { assets: { large_image: `${PAGINA}/img/escudo.png`, large_text: "River Camp #5" },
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

// ---------- archivos de la hinchada (las canciones que sube el usuario) ----------
const carpetaBase = () => path.join(app.getPath("documents"), "River Haxball");
function carpeta(tipo) {
  const c = path.join(carpetaBase(), ...(TIPOS[tipo] || TIPOS.canciones));
  fs.mkdirSync(c, { recursive: true });
  return c;
}
function listar(tipo) {
  const c = carpeta(tipo);
  return fs.readdirSync(c)
    .filter((f) => AUDIO.includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "es"))
    .map((f) => ({ nombre: path.parse(f).name, archivo: f, url: pathToFileURL(path.join(c, f)).href }));
}
function nombreLibre(c, archivo) {
  const { name, ext } = path.parse(archivo);
  let destino = path.join(c, archivo), n = 2;
  while (fs.existsSync(destino)) destino = path.join(c, `${name} (${n++})${ext}`);
  return destino;
}
function agregar(tipo, rutas) {
  const c = carpeta(tipo);
  let ok = 0;
  for (const r of rutas || []) {
    if (!r || !AUDIO.includes(path.extname(r).toLowerCase()) || !fs.existsSync(r)) continue;
    if (path.dirname(path.resolve(r)) === path.resolve(c)) continue;  // ya está
    fs.copyFileSync(r, nombreLibre(c, path.basename(r)));
    ok++;
  }
  return ok;
}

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
  try { return r ? JSON.parse(r) : { estado: "cerrado" }; } catch { return { estado: "cerrado" }; }
}
function buscarCarpetaBot() {
  const candidatos = [ajustes.carpetaBot, path.dirname(app.getAppPath()), path.dirname(path.dirname(app.getAppPath())),
                      path.dirname(process.execPath)].filter(Boolean);
  return candidatos.find((c) => fs.existsSync(path.join(c, "bot.py"))) || null;
}
async function abrirRiverBot() {
  let c = buscarCarpetaBot();
  if (!c) {
    const r = await dialog.showOpenDialog(ventana, { title: "¿Dónde está la carpeta de River Bot?", properties: ["openDirectory"] });
    if (r.canceled || !r.filePaths[0]) return false;
    c = r.filePaths[0];
    if (!fs.existsSync(path.join(c, "bot.py"))) {
      dialog.showMessageBox(ventana, { type: "warning", message: "En esa carpeta no está bot.py." });
      return false;
    }
    ajustes.carpetaBot = c;
    guardarAjustes();
  }
  const exe = path.join(c, "RiverBot.exe"), pyw = path.join(c, "RiverBot.pyw");
  const opciones = { cwd: c, detached: true, stdio: "ignore", windowsHide: true };
  try {
    if (fs.existsSync(exe)) spawn(exe, ["--bandeja"], opciones).unref();
    else if (fs.existsSync(pyw)) spawn(process.platform === "win32" ? "pythonw" : "python3", [pyw, "--bandeja"], opciones).unref();
    else throw new Error("No encontré RiverBot.exe ni RiverBot.pyw en " + c);
    return true;
  } catch (e) {
    dialog.showMessageBox(ventana, { type: "error", message: "No pude abrir River Bot.", detail: String(e.message || e) });
    return false;
  }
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
  const mapa = { F7: "pausa", F8: "siguiente" };
  if (mapa[tecla.key]) { evento.preventDefault(); interfaz.webContents.send("atajo", mapa[tecla.key]); }
  if (tecla.key === "F11") { evento.preventDefault(); pantallaCompleta = !pantallaCompleta; ventana.setFullScreen(pantallaCompleta); acomodar(); }
}

function aLosMarcos(canal, dato) {  // el juego vive en un iframe: hay que mandarle a cada marco
  for (const marco of juego.webContents.mainFrame.framesInSubtree) { try { marco.send(canal, dato); } catch { /* se fue */ } }
}

function crearVentana() {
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
  juego.webContents.on("page-title-updated", (e, t) => ventana.setTitle(t ? `River Haxball · ${t}` : "River Haxball"));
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
ipcMain.handle("listar", (e, tipo) => listar(tipo));
ipcMain.handle("agregar", (e, tipo, rutas) => agregar(tipo, rutas));
ipcMain.handle("agregar-dialogo", async (e, tipo) => {
  const r = await dialog.showOpenDialog(ventana, {
    title: tipo === "canciones" ? "Agregar canciones de la hinchada" : "Agregar sonido",
    properties: ["openFile", "multiSelections"], filters: [{ name: "Audio", extensions: AUDIO.map((x) => x.slice(1)) }],
  });
  return r.canceled ? 0 : agregar(tipo, r.filePaths);
});
ipcMain.handle("borrar", async (e, tipo, archivo) => {
  const ruta = path.join(carpeta(tipo), path.basename(String(archivo)));  // solo dentro de su carpeta
  if (!fs.existsSync(ruta)) return false;
  await shell.trashItem(ruta);  // va a la papelera, por si te arrepentís
  return true;
});
ipcMain.handle("abrir-carpeta", (e, tipo) => shell.openPath(carpeta(tipo)));
ipcMain.handle("estado-bot", () => estadoBot());
ipcMain.handle("accion-bot", async (e, orden) => {
  if ((await estadoBot()).estado === "cerrado") return orden === "prender" || orden === "mostrar" ? abrirRiverBot() : false;
  return !!(await hablarConBot(orden));
});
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
  interfaz.webContents.send("juego", evento);
  if (evento.tipo === "sala") partido = { enSala: true, nombre: evento.nombre || "", desde: Date.now(), rojo: 0, azul: 0, equipo: partido.equipo };
  else if (evento.tipo === "salir") partido = { enSala: false, nombre: "", desde: null, rojo: 0, azul: 0, equipo: null };
  else if (evento.tipo === "marcador") Object.assign(partido, { rojo: evento.rojo, azul: evento.azul, equipo: evento.equipo || partido.equipo });
  else if (evento.tipo === "equipo") partido.equipo = evento.equipo;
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
  app.whenReady().then(() => { for (const t of Object.keys(TIPOS)) carpeta(t); crearVentana(); configurarDiscord(); });
  app.on("before-quit", () => presencia.cerrar());
  app.on("window-all-closed", () => app.quit());
}
