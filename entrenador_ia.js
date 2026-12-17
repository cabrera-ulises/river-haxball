// La IA sigue aprendiendo en tu PC (reemplaza al .bat de la noche): corre ia/ajustar_ia.js en un proceso aparte, con
// prioridad baja, jugando partidos contra sí misma. Lo que aprende queda en tus datos (userData/ia/cerebro_local.json)
// y Entrenar lo usa solo si le ganó a la que vino con la app. Se actualiza sola con la app: el código del ajuste viaja
// en ia/ y, si la app trae una IA nueva, lo aprendido con la vieja se guarda aparte y se empieza de la nueva.
"use strict";
const { app } = require("electron");
const { fork } = require("child_process");
const path = require("path"), fs = require("fs"), os = require("os");

// qué tamaños se entrenan, por turno: [clave en el modelo, canchas:jugadores]
const TANDAS = [
  ["pocos", "x1x2_bazinga:1,x1x2_bazinga:2"],
  ["medio", "x3_bazinga:3,x4_bazinga:4"],
  ["params", "x5_novato:5,x5_lhl:5,x7_lhl:7,x7_haxarg:6"],
];
const VUELTAS = 6; // por tanda; después pasa a la siguiente
// lo que mejora se manda solo a la página del club; GitHub lo prueba jugando y, si gana, lo suma a la app para todos
const SUBIR = "https://rivercamp.pages.dev/api/ia/";

// lo de adentro del instalador (app.asar) se lee desempaquetado para poder correrlo en otro proceso
const desempaquetado = (p) => p.replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
const carpetaIA = () => desempaquetado(path.join(__dirname, "ia"));
const carpetaDatos = () => path.join(app.getPath("userData"), "ia");
const archivoLocal = () => path.join(carpetaDatos(), "cerebro_local.json");
const archivoEstado = () => path.join(carpetaDatos(), "estado.json");
const archivoMejoras = () => path.join(carpetaDatos(), "mejoras.json"); // aparte: el ajuste escribe cerebro_local.json

let hijo = null, tanda = 0, alCambiar = () => {};
let estado = { activo: false, tanda: null, vuelta: 0, mejoras: 0, ultimaMejora: null, log: [], error: null };

function modeloDeLaApp() {
  const dir = path.join(carpetaIA(), "modelos");
  const nombre = fs.readdirSync(dir).filter((n) => /^cerebro_v\d+\.json$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).pop();
  return { nombre, ruta: path.join(dir, nombre) };
}
// lo aprendido en esta PC, si es sobre la IA que trae esta versión de la app (si no, se guarda aparte)
function local() {
  try {
    const l = JSON.parse(fs.readFileSync(archivoLocal(), "utf8"));
    if (!l.base) return null; // a medio escribir: se vuelve a leer después
    if (l.base !== modeloDeLaApp().nombre) {
      fs.renameSync(archivoLocal(), archivoLocal().replace(/\.json$/, `_${l.base}.json`));
      try { fs.unlinkSync(archivoMejoras()); } catch {}
      return null;
    }
    const m = mejoras();
    return { ...l, mejorado: m.base === l.base ? m : {} };
  } catch { return null; }
}
// el cerebro que usa Entrenar: el de la app con lo que mejoró acá encima (cada tamaño por separado)
function cerebroCombinado(deLaApp) {
  const l = local();
  if (!l || !deLaApp) return deLaApp;
  const r = { ...deLaApp };
  for (const k of ["pocos", "medio", "params"]) if (l.mejorado?.[k] && l[k]) r[k] = { ...(deLaApp[k] || {}), ...l[k] };
  return r;
}

function guardarEstado() {
  try { fs.mkdirSync(carpetaDatos(), { recursive: true }); fs.writeFileSync(archivoEstado(), JSON.stringify({ ...estado, activo: undefined })); } catch {}
  alCambiar({ ...estado });
}
function anotar(linea) {
  estado.log = [...estado.log, linea].slice(-30);
  const v = /vuelta (\d+)/.exec(linea); if (v) estado.vuelta = Number(v[1]);
  if (/NUEVO CAMPEÓN/.test(linea)) { estado.mejoras++; estado.ultimaMejora = Date.now(); marcarMejora(estado.tanda); }
  guardarEstado();
}
function mejoras() { try { return JSON.parse(fs.readFileSync(archivoMejoras(), "utf8")); } catch { return {}; } }
function marcarMejora(clave) {
  const m = mejoras(); const base = local()?.base;
  try { fs.writeFileSync(archivoMejoras(), JSON.stringify({ ...m, base, [clave]: true, actualizado: Date.now() })); } catch {}
}

// id al azar de esta instalación (para no repetir envíos; no dice nada de quién sos)
function idInstalacion() {
  const f = path.join(carpetaDatos(), "id.txt");
  try { return fs.readFileSync(f, "utf8").trim(); } catch {}
  const id = require("crypto").randomUUID().replace(/[^a-z0-9-]/g, "").slice(0, 36);
  try { fs.mkdirSync(carpetaDatos(), { recursive: true }); fs.writeFileSync(f, id); } catch {}
  return id;
}
function compartirActivo() { try { return JSON.parse(fs.readFileSync(path.join(carpetaDatos(), "compartir.json"), "utf8")).si !== false; } catch { return true; } }
async function compartir(clase) {
  if (!compartirActivo()) return;
  try {
    const l = JSON.parse(fs.readFileSync(archivoLocal(), "utf8"));
    if (!l[clase] || !l.base) return;
    const cuerpo = JSON.stringify({ base: l.base, clase, params: l[clase], partidos: VUELTAS * 12, app: app.getVersion() });
    const r = await fetch(SUBIR + idInstalacion() + ".json", { method: "PUT", body: cuerpo, headers: { "Content-Type": "application/json" } });
    estado.compartido = r.ok ? Date.now() : estado.compartido;
    if (!r.ok) estado.error = `No se pudo compartir (${r.status})`;
    guardarEstado();
  } catch (e) { /* sin internet: se intenta de nuevo con la próxima mejora */ }
}

function arrancarTanda() {
  const [clave, mesas] = TANDAS[tanda % TANDAS.length];
  fs.mkdirSync(carpetaDatos(), { recursive: true });
  const app0 = modeloDeLaApp();
  // el archivo de trabajo arranca con lo que ya había aprendido acá (o con la IA de la app)
  let l = local();
  if (!l && !fs.existsSync(archivoLocal())) { l = { ...JSON.parse(fs.readFileSync(app0.ruta, "utf8")), base: app0.nombre }; fs.writeFileSync(archivoLocal(), JSON.stringify(l, null, 1)); }
  const parar = path.join(carpetaDatos(), "PARAR");
  try { fs.unlinkSync(parar); } catch {}
  estado = { ...estado, activo: true, tanda: clave, vuelta: 0, error: null };
  hijo = fork(path.join(carpetaIA(), "ajustar_ia.js"), [String(VUELTAS), archivoLocal()], {
    cwd: carpetaIA(), silent: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", IA_API: desempaquetado(path.join(__dirname, "vendor", "haxball-api.js")),
      IA_DESDE: clave, IA_CLAVE: clave, IA_MESAS: mesas, IA_PARTIDOS: "12", IA_PARAR: parar, IA_SEMILLA: String(Date.now() % 100000) },
  });
  try { os.setPriority(hijo.pid, os.constants.priority.PRIORITY_LOW); } catch {}
  let resto = "";
  const leer = (d) => { resto += d; const ls = resto.split(/\r?\n/); resto = ls.pop(); for (const x of ls) if (x.trim()) anotar(x.trim()); };
  hijo.stdout.on("data", leer); hijo.stderr.on("data", (d) => { estado.error = String(d).slice(-300); guardarEstado(); });
  hijo.on("exit", (codigo) => {
    hijo = null;
    if (!estado.activo) return guardarEstado();
    if (codigo !== 0) { estado.activo = false; estado.error = estado.error || `se cortó (código ${codigo})`; return guardarEstado(); }
    if (local()?.mejorado?.[clave]) compartir(clave); // terminó la tanda con mejoras: se manda
    tanda++; arrancarTanda(); // sigue con el siguiente tamaño
  });
  guardarEstado();
}

function prender() { if (hijo) return { ...estado }; try { estado.activo = true; arrancarTanda(); } catch (e) { estado.activo = false; estado.error = String(e.message || e); } return { ...estado }; }
function apagar() {
  estado.activo = false;
  if (hijo) { try { fs.writeFileSync(path.join(carpetaDatos(), "PARAR"), "1"); } catch {} const h = hijo; setTimeout(() => { try { h.kill(); } catch {} }, 4000); }
  guardarEstado();
  return { ...estado };
}
function leerEstado() {
  if (!hijo) try { estado = { ...estado, ...JSON.parse(fs.readFileSync(archivoEstado(), "utf8")), activo: false }; } catch {}
  const l = local();
  return { ...estado, mejorado: l?.mejorado || {}, base: l?.base || null, compartir: compartirActivo() };
}
// para mandarle a Claude/al repo lo que aprendió esta PC
function exportar(destino) { fs.copyFileSync(archivoLocal(), destino); return destino; }

function registrar({ ipcMain, cambio }) {
  alCambiar = cambio || (() => {});
  ipcMain.handle("ia-entrenador", (e, accion, arg) => {
    if (accion === "prender") return prender();
    if (accion === "apagar") return apagar();
    if (accion === "exportar") return exportar(arg);
    if (accion === "compartir") { try { fs.mkdirSync(carpetaDatos(), { recursive: true }); fs.writeFileSync(path.join(carpetaDatos(), "compartir.json"), JSON.stringify({ si: !!arg })); } catch {} return leerEstado(); }
    return leerEstado();
  });
  app.on("before-quit", () => { if (hijo) try { hijo.kill(); } catch {} });
}

function ponerCompartir(si) { try { fs.mkdirSync(carpetaDatos(), { recursive: true }); fs.writeFileSync(path.join(carpetaDatos(), "compartir.json"), JSON.stringify({ si: !!si })); } catch {} return leerEstado(); }
module.exports = { registrar, cerebroCombinado, prender, apagar, leerEstado, ponerCompartir };
