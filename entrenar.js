// Modo Entrenar: abre la ventana de la cancha propia (entrenar.html) y corre el partido contra la IA en la app,
// 60 cuadros por segundo, con la física real de Haxball (entrenar_motor.js). Todo local: sin sala, sin internet.
"use strict";
const { app, BrowserWindow, ipcMain, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const { performance } = require("perf_hooks");
const { crearPartido } = require("./entrenar_motor");

const PASO = 1000 / 60;
let ventana = null, partido = null, reloj = null, teclas = 0, pausado = false, perfil = () => ({});
let cosas = null; // node-haxball, la IA, el modelo y la cancha (se cargan la primera vez)

// la IA vive en analizador/ia del repo; en la app instalada viaja en resources/ia (extraResources del package.json)
const carpetaIA = () => (app.isPackaged ? path.join(process.resourcesPath, "ia") : path.join(__dirname, "..", "analizador", "ia"));

function cargar() {
  if (cosas) return cosas;
  let haxball;
  try { haxball = require("node-haxball"); }
  catch { haxball = require(path.join(__dirname, "..", "analizador", "node_modules", "node-haxball")); } // probando desde el repo
  const ia = require(path.join(carpetaIA(), "jugador_ia.js"));
  const modelos = path.join(carpetaIA(), "modelos");
  const ultimo = fs.readdirSync(modelos).filter((n) => /^jugador_v\d+\.json$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).pop();
  cosas = {
    API: haxball(), ia,
    modelo: JSON.parse(fs.readFileSync(path.join(modelos, ultimo), "utf8")),
    canchaTexto: fs.readFileSync(path.join(carpetaIA(), "canchas", "futsal_x5.hbs"), "utf8"),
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
  const p = perfil() || {};
  const formato = [1, 3, 5].includes(cfg.formato) ? cfg.formato : 5;
  const nivel = cfg.nivel === "max" ? "max" : Math.min(5, Math.max(1, Number(cfg.nivel) || 3));
  const minutos = [3, 5, 7].includes(cfg.minutos) ? cfg.minutos : 3;
  partido = crearPartido({ API, ia, modelo, canchaTexto, formato, nivel, minutos, nombre: p.nombre || "Vos", avatar: p.avatar || "" });
  let siguiente = performance.now();
  reloj = setInterval(() => {
    if (!partido || !ventana || ventana.isDestroyed()) return parar();
    const ahora = performance.now();
    if (pausado) { siguiente = ahora; return; }
    let c = null, n = 0;
    const ev = [];
    while (ahora >= siguiente && n < 5) { c = partido.paso(teclas); ev.push(...c.ev || []); siguiente += PASO; n++; }
    if (n === 5) siguiente = ahora; // si la PC se trabó, no intenta recuperar todo de golpe
    if (!c) return;
    ventana.webContents.send("entrenar-cuadro", { ...c, ev });
    if (c.fin) { clearInterval(reloj); reloj = null; }
  }, 2);
  return partido.cancha;
}

function abrir() {
  if (ventana && !ventana.isDestroyed()) { ventana.show(); ventana.focus(); return; }
  ventana = new BrowserWindow({
    width: 1280, height: 760, minWidth: 900, minHeight: 540, show: false, backgroundColor: "#0b0b0b",
    title: "River Haxball · Entrenar", autoHideMenuBar: true,
    icon: nativeImage.createFromPath(path.join(__dirname, "recursos", "icono.png")),
    webPreferences: { preload: path.join(__dirname, "preload-entrenar.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  ventana.loadFile(path.join(__dirname, "entrenar.html"));
  ventana.once("ready-to-show", () => { ventana.maximize(); ventana.show(); });
  ventana.on("closed", () => { parar(); ventana = null; });
}

// se llama una vez desde main.js; `datosPerfil` devuelve { nombre, avatar } del perfil activo
function registrar(datosPerfil) {
  perfil = datosPerfil;
  const deLaVentana = (e) => ventana && !ventana.isDestroyed() && e.sender === ventana.webContents;
  ipcMain.handle("entrenar", () => abrir());
  ipcMain.handle("entrenar-empezar", (e, cfg) => (deLaVentana(e) ? empezar(cfg || {}) : null));
  ipcMain.on("entrenar-teclas", (e, n) => { if (deLaVentana(e)) teclas = n & 31; });
  ipcMain.on("entrenar-pausa", (e, si) => { if (deLaVentana(e)) { pausado = !!si; if (si) teclas = 0; } });
  ipcMain.on("entrenar-parar", (e) => { if (deLaVentana(e)) parar(); });
  ipcMain.on("entrenar-salir", (e) => { if (deLaVentana(e)) ventana.close(); });
}

module.exports = { registrar, abrir };
