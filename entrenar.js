// Modo Entrenar: la cancha propia (entrenar.html) dentro de la misma ventana de River Haxball, en el lugar de Haxball
// (la barra de River queda arriba), y el partido contra la IA corriendo en la app a 60 cuadros por segundo con la
// física real de Haxball (entrenar_motor.js). Todo local: sin sala, sin internet.
"use strict";
const { app, WebContentsView, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { performance } = require("perf_hooks");
const { crearPartido } = require("./entrenar_motor");
const quePasaba = require("./que_pasaba"); // «¿Y si pateaba?»
const entrenador = require("./entrenador_ia"); // lo que la IA aprendió en esta PC

// la red que River IA está entrenando en esta PC: la deja ahí el botón «Jugar contra ella». Sirve si tiene la forma que entiende red_jugador.js
const esRed = (m) => { const [a, b] = m?.capas || [], n = m?.acciones; return [60, 90].includes(m?.obs) && a > 0 && b > 0 && n > 0 && Array.isArray(m.w) && m.w.length >= m.obs * a + a + a * b + b + b * n + n && m.w.every(Number.isFinite); };
function redDePrueba(dir) { try { const f = path.join(dir, "River IA", "para_jugar.json"); if (fs.statSync(f).size > 3e7) return null; const m = JSON.parse(fs.readFileSync(f, "utf8")); return esRed(m) ? { obs: m.obs, capas: m.capas, acciones: m.acciones, salto: m.salto, w: m.w } : null; } catch { return null; } }

const PASO = 1000 / 60;
let vista = null, partido = null, reloj = null, teclas = 0, pausado = false;
let ctx = { ventana: () => null, alCambiar: () => {}, perfil: () => ({}), haxball: async () => null, archivosHaxball: async () => null, alSalir: () => {}, sala: () => ({ enSala: false }), acomodar: () => {}, chatSala: () => {} };
let retraso = 0, entradas = []; // ping simulado: tus teclas llegan tarde, como en una sala de verdad
let cosas = null; // el núcleo de Haxball, la IA, el modelo y la cancha (se cargan la primera vez)

// la IA que juega viaja adentro de la app (app-haxball/ia): el instalador se arma desde el repo público, que sólo tiene
// esta carpeta. Es una copia de analizador/ia (tests/test_ia_copia.py avisa si se desincronizan).
const carpetaIA = () => path.join(__dirname, "ia");

// Sólo el núcleo de node-haxball (vendor/haxball-api.js): física, canchas y sandbox. Lo de red (WebRTC, websockets)
// no se usa en un partido local, así que no se carga (era lo que fallaba: necesita librerías nativas).
function nucleoHaxball() {
  const initAPI = require("./vendor/haxball-api.js");
  const nada = () => { throw new Error("sin red en el modo Entrenar"); };
  return initAPI({
    setTimeout, clearTimeout, setInterval, clearInterval, console, performance,
    requestAnimationFrame: (cb) => setTimeout(cb, PASO), cancelAnimationFrame: clearTimeout,
    JSON5: { parse: JSON.parse, stringify: JSON.stringify }, pako: null, crypto: globalThis.crypto, fetch: nada,
    WebSocket: nada, RTCPeerConnection: nada, RTCIceCandidate: nada, RTCSessionDescription: nada,
  }, { proxy: { WebSocketChangeOriginAllowed: true } });
}

// las canchas de Entrenar: [archivo, nombre, jugadores por equipo que le van]
const CANCHAS = [["x5_novato", "x5 nOVATO", 5], ["x5_lhl", "x5 LHL", 5], ["x7_haxarg", "x7 HaxArg", 7], ["x7_lhl", "x7 LHL", 7],
  ["x4_bazinga", "x4 Bazinga", 4], ["x3_bazinga", "x3 Bazinga", 3], ["x1x2_bazinga", "x1 y x2 Bazinga", 2]];
function cargar() {
  if (cosas) return cosas;
  const ia = require(path.join(carpetaIA(), "jugador_ia.js"));
  const modelos = path.join(carpetaIA(), "modelos");
  const ultimo = fs.readdirSync(modelos).filter((n) => /^jugador_v\d+\.json$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).pop();
  const cerebro = fs.readdirSync(modelos).filter((n) => /^cerebro_v\d+\.json$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).pop();
  const canchas = {};
  for (const [id, nombre, jugadores] of CANCHAS) {
    try { canchas[id] = { nombre, jugadores, texto: fs.readFileSync(path.join(carpetaIA(), "canchas", id + ".hbs"), "utf8") }; } catch { /* falta el archivo */ }
  }
  cosas = {
    API: nucleoHaxball(), ia, canchas,
    modelo: JSON.parse(fs.readFileSync(path.join(modelos, ultimo), "utf8")),
    cerebro: cerebro ? JSON.parse(fs.readFileSync(path.join(modelos, cerebro), "utf8")) : null,
    // las redes que aprendieron solas, por jugadores por equipo: red_1v1.json, red_3v3.json...
    redes: Object.fromEntries(fs.readdirSync(modelos).map((n) => [n, n.match(/^red_(\d)v\1\.json$/)]).filter((x) => x[1]).map(([n, m]) => [m[1], JSON.parse(fs.readFileSync(path.join(modelos, n), "utf8"))])),
    // cómo juega River según la IA que analiza las recs (analizador/ia/perfil_recs.js)
    estilo: (() => { try { return JSON.parse(fs.readFileSync(path.join(modelos, "estilo_river.json"), "utf8")).perfiles; } catch { return null; } })(),
    canchaTexto: canchas.x5_novato ? canchas.x5_novato.texto : fs.readFileSync(path.join(carpetaIA(), "canchas", "futsal_x5.hbs"), "utf8"),
  };
  return cosas;
}

function parar() {
  clearInterval(reloj); reloj = null;
  if (partido) partido.cerrar();
  partido = null; teclas = 0; pausado = false;
}

function empezar(cfg) {
  parar();
  const { API, ia, modelo, canchaTexto } = cargar();
  const p = ctx.perfil() || {};
  const formato = [1, 3, 5].includes(cfg.formato) ? cfg.formato : 5;
  const nivel = cfg.nivel === "max" ? "max" : Math.min(5, Math.max(1, Number(cfg.nivel) || 3));
  const minutos = [3, 5, 7].includes(cfg.minutos) ? cfg.minutos : 3;
  partido = crearPartido({ API, ia, modelo, canchaTexto, formato, nivel, minutos, nombre: p.nombre || "Vos", avatar: p.avatar || "" });
  const ping = Math.min(300, Math.max(0, Number(cfg.ping) || 0));
  retraso = Math.round(ping / 2 / PASO); entradas = [];
  let siguiente = performance.now();
  reloj = setInterval(() => {
    if (!partido || !vista) return parar();
    const ahora = performance.now();
    if (pausado) { siguiente = ahora; return; }
    let c = null, n = 0;
    const ev = [];
    while (ahora >= siguiente && n < 5) {
      entradas.push(teclas);
      const aplicar = entradas.length > retraso ? entradas.shift() : 0;
      c = partido.paso(aplicar); ev.push(...(c.ev || [])); siguiente += PASO; n++;
    }
    if (n === 5) siguiente = ahora; // si la PC se trabó, no intenta recuperar todo de golpe
    if (!c) return;
    vista.webContents.send("entrenar-cuadro", { ...c, ev });
    if (c.fin) { clearInterval(reloj); reloj = null; }
  }, 2);
  return partido.cancha;
}

// Fondo del Inicio: la IA jugando contra sí misma (3 vs 3), en vivo, mientras el menú está abierto. Se manda un cuadro
// de cada dos (30 por segundo) y se reinicia solo cuando termina. Apagado cuando el menú no se ve.
let fondo = null;
function fondoInicio(destino) {
  if (fondo) { clearInterval(fondo.reloj); fondo.partido.cerrar(); fondo = null; }
  if (!destino) return null;
  const { API, ia, modelo, cerebro, redes, canchaTexto } = cargar();
  const nuevo = () => crearPartido({ API, ia, modelo, cerebro, redes, canchaTexto, formato: 3, nivel: "max", minutos: 2, humano: false });
  fondo = { partido: nuevo(), n: 0 };
  fondo.reloj = setInterval(() => {
    if (destino.isDestroyed()) return fondoInicio(null);
    const c = fondo.partido.paso(0);
    if (c.fin) { fondo.partido.cerrar(); fondo.partido = nuevo(); return; }
    if (++fondo.n % 2 === 0) destino.send("inicio-fondo", c);
  }, PASO);
  return fondo.partido.cancha;
}

// abre la cancha dentro de la ventana principal, entre Haxball y la barra de River (los paneles se abren encima)
let hueco = null;  // el lugar que deja la página para la sala en vivo
function abrir(modo) {
  const v = ctx.ventana();
  if (!v) return;
  if (!vista) {
    vista = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload-entrenar.js"), contextIsolation: true,
      sandbox: true, backgroundThrottling: false } });
    vista.setBackgroundColor("#0b0b0b");
    hueco = null;
    vista.webContents.loadFile(path.join(__dirname, "entrenar.html"), { query: { modo: ["ia", "elegir"].includes(modo) ? modo : "solo", ...(ctx.ritmo?.() ? { ritmo: String(ctx.ritmo()) } : {}) } });
    v.contentView.addChildView(vista, 0);  // abajo de todo: arriba van la sala en vivo (si estás en una) y la interfaz
    ctx.alCambiar(true);
  }
  vista.webContents.focus();
}

function cerrar() {
  parar(); quePasaba.frenar();
  if (!vista) return;
  try { ctx.ventana()?.contentView.removeChildView(vista); } catch { /* la ventana ya se cerró */ }
  try { vista.webContents.close(); } catch { /* ya estaba cerrada */ }
  vista = null; hueco = null;
  try { ctx.alCambiar(false); } catch { /* la ventana se está cerrando */ }
}

// «Rejugá tu jugada»: abre la cancha con una situación de una rec (rejugar.js)
let jugada = null, vieneDe = "inicio";  // de qué pantalla se abrió, para volver ahí
function rejugar(j) {
  vieneDe = "partidos";
  if (vista) return vista.webContents.send("entrenar-jugada", j), enfocar();
  jugada = j; abrir("ia");
}
const activo = () => !!vista;
function acomodar(zona) { if (vista) vista.setBounds(zona); }
const lugarSala = () => hueco;
const mandar = (canal, dato) => { if (vista) vista.webContents.send(canal, dato); };
const cambioSala = () => { mandar("entrenar-sala", ctx.sala()); ctx.acomodar(); };
function salir() { const de = vieneDe; cerrar(); ctx.alSalir(de); }
function enfocar() { if (vista) vista.webContents.focus(); }

// se llama una vez desde main.js
function registrar(opciones) {
  ctx = { ...ctx, ...opciones };
  const deLaVista = (e) => vista && e.sender === vista.webContents;
  ipcMain.handle("entrenar", (e, modo) => { if (!vista) vieneDe = "inicio"; else if (modo) { if (modo !== "elegir") mandar("entrenar-modo", modo === "ia" ? "ia" : "solo"); } abrir(modo); });
  ipcMain.handle("entrenar-sala", (e) => (deLaVista(e) ? ctx.sala() : null));
  ipcMain.on("entrenar-hueco", (e, h) => {
    if (!deLaVista(e)) return;
    const n = (x) => Math.max(0, Math.min(4000, Math.round(Number(x) || 0)));
    hueco = h && h.width > 60 && h.height > 40 ? { x: n(h.x), y: n(h.y), width: n(h.width), height: n(h.height) } : null; ctx.acomodar();
  });
  ipcMain.on("entrenar-chatear", (e, texto) => { if (deLaVista(e) && typeof texto === "string" && texto.trim()) ctx.chatSala(texto.trim().slice(0, 140)); });
  ipcMain.handle("entrenar-empezar", (e, cfg) => {
    if (!deLaVista(e)) return null;
    try { return empezar(cfg || {}); }
    catch (err) { console.error("Entrenar no pudo arrancar:", err); throw new Error(String(err && err.message || err)); }
  });
  ipcMain.on("entrenar-teclas", (e, n) => { if (deLaVista(e)) teclas = n & 31; });
  // lo que necesita la página para jugar: el modelo de la IA, la cancha y tu nick/avatar (Haxball corre en la página)
  ipcMain.handle("entrenar-recursos", (e) => {
    if (!deLaVista(e)) return null;
    const { modelo, cerebro, redes, canchas, canchaTexto, estilo } = cargar();
    let combinado = cerebro; try { combinado = entrenador.cerebroCombinado(cerebro); } catch {}
    return { modelo, cerebro: combinado, redes, canchas, cancha: canchaTexto, estilo, perfil: ctx.perfil() || {} };
  });
  ipcMain.handle("entrenar-jugada", (e) => { if (!deLaVista(e)) return null; const j = jugada; jugada = null; return j; });
  // tus mapas guardados (los que tienen dos arcos)
  ipcMain.handle("entrenar-mapas", (e, archivo) => {
    if (!deLaVista(e)) return null;
    try { const m = ctx.mapas(); return archivo ? m.abrir(m.texto(archivo)).json : m.listar().filter((x) => x.jugadores).map((x) => ["mio:" + x.archivo, x.nombre.slice(0, 40), x.jugadores]); } catch { return archivo ? null : []; }
  });
  ipcMain.handle("entrenar-archivos-haxball", async (e) => (deLaVista(e) ? await ctx.archivosHaxball().catch(() => null) : null));
  // tus teclas y tu extrapolación de Haxball, para jugar igual que en las salas
  ipcMain.handle("entrenar-preferencias", async (e) => (deLaVista(e) ? (await ctx.haxball().catch(() => null)) : null));
  ipcMain.on("entrenar-pausa", (e, si) => { if (deLaVista(e)) { pausado = !!si; if (si) teclas = 0; } });
  ipcMain.on("entrenar-parar", (e) => { if (deLaVista(e)) parar(); });
  ipcMain.on("entrenar-salir", (e) => { if (deLaVista(e)) salir(); });
  // la IA que aprende en tu PC (entrenador_ia.js): prender, apagar, ver cómo va y exportar
  ipcMain.handle("entrenar-ia-pc", async (e, accion) => {
    if (!deLaVista(e)) return null;
    if (accion === "prender") return entrenador.prender();
    if (accion === "compartir-si") return entrenador.ponerCompartir(true);
    if (accion === "compartir-no") return entrenador.ponerCompartir(false);
    if (accion === "apagar") return entrenador.apagar();
    if (accion === "exportar") {
      const { dialog } = require("electron");
      const r = await dialog.showSaveDialog(ctx.ventana(), { title: "Guardar lo que aprendió la IA", defaultPath: "ia_river_aprendido.json", filters: [{ name: "JSON", extensions: ["json"] }] });
      if (r.canceled || !r.filePath) return entrenador.leerEstado();
      try { fs.copyFileSync(path.join(app.getPath("userData"), "ia", "cerebro_local.json"), r.filePath); } catch (err) { return { ...entrenador.leerEstado(), error: "No hay nada aprendido todavía" }; }
      return { ...entrenador.leerEstado(), exportado: r.filePath };
    }
    return entrenador.leerEstado();
  });
  ipcMain.handle("entrenar-consejos", async (e) => (deLaVista(e) ? await ctx.consejos().catch(() => null) : null));
  ipcMain.handle("entrenar-red-prueba", (e) => (deLaVista(e) ? redDePrueba(app.getPath("appData")) : null));
  ipcMain.handle("entrenar-ensayo", async (e, nombre) => (deLaVista(e) ? await ctx.ensayo(typeof nombre === "string" ? nombre.slice(0, 60) : null).catch((x) => ({ error: String(x.message || x) })) : null));
  ipcMain.handle("entrenar-desafio", async (e) => (deLaVista(e) ? await ctx.desafio().catch((x) => ({ error: String(x.message || x) })) : null));
  ipcMain.on("entrenar-copiar", (e, t) => { if (deLaVista(e) && typeof t === "string") require("electron").clipboard.writeText(t.slice(0, 300)); });
  ipcMain.handle("entrenar-que-pasaba", async (e, j, yo) => {
    if (!deLaVista(e) || !Array.isArray(j?.jugadores) || !j.jugadores[yo]) return null;
    try { return await quePasaba.pedir({ estadio: j.estadio, jugadores: j.jugadores.map((x) => ({ nick: x.nick, eq: x.eq })), cuadros: j.cuadros }, yo, (van) => mandar("entrenar-que-pasaba", van)); }
    catch (err) { return { error: String(err && err.message || err) }; }
  });
  ipcMain.on("entrenar-que-pasaba-no", (e) => { if (deLaVista(e)) quePasaba.frenar(); });
  ipcMain.handle("entrenar-usar-ext", (e, n) => (deLaVista(e) && Number.isInteger(n) && n >= 0 && n <= 1000 ? ctx.usarExtrapolation(n) : null));
  ipcMain.on("entrenar-atajo", (e, tecla) => { if (deLaVista(e) && tecla === "F11") ctx.atajo?.("F11"); });
}

module.exports = { lugarSala, mandar, cambioSala, salir, registrar, abrir, rejugar, cerrar, activo, acomodar, enfocar, nucleoHaxball, fondoInicio };
