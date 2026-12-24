// Los mapas guardados (.hbs): una carpeta común en Documentos\River Haxball\Mapas, para que también se pueda copiar y pegar ahí.
// Cada mapa se lee con el mismo motor de Haxball: si ahí no abre, no se guarda. Las notas van aparte (notas.json).
"use strict";
const fs = require("fs"), path = require("path"), JSON5 = require("./vendor/json5");
const MAX = 5 * 1024 * 1024;

const nombreLimpio = (n) => String(n || "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80) || "Mapa";
const color = (c) => (typeof c === "string" ? (/^[0-9a-f]{6}$/i.test(c) ? "#" + c : c === "transparent" ? null : null) : Array.isArray(c) ? "#" + c.slice(0, 3).map((x) => (Number(x) & 255).toString(16).padStart(2, "0")).join("") : null);
const n = (x, d = 0) => (Number.isFinite(Number(x)) && x !== null ? Math.round(Number(x) * 10) / 10 : d);

// lo justo para dibujarlo en chiquito
function dibujoDe(m) {
  const v = m.vertexes || [], bg = m.bg || {};
  return { w: n(m.width, 400), h: n(m.height, 200), fondo: color(bg.color) || (bg.type === "hockey" ? "#555555" : bg.type === "grass" ? "#718c5a" : "#4a4c53"),
    cancha: bg.width ? [n(bg.width), n(bg.height), n(bg.cornerRadius), n(bg.kickOffRadius)] : null,
    lineas: (m.segments || []).filter((s) => s.vis !== false && v[s.v0] && v[s.v1]).slice(0, 1500).map((s) => [n(v[s.v0].x), n(v[s.v0].y), n(v[s.v1].x), n(v[s.v1].y), n(s.curve), color(s.color) || "#000000"]),
    discos: (m.discs || []).slice(0, 300).filter((d) => d.pos && n(d.radius) > 0).map((d) => [n(d.pos[0]), n(d.pos[1]), n(d.radius), color(d.color) || "#ffffff"]),
    arcos: (m.goals || []).slice(0, 8).filter((g) => g.p0 && g.p1).map((g) => [n(g.p0[0]), n(g.p0[1]), n(g.p1[0]), n(g.p1[1])]) };
}
// cuántos por equipo le van, por el largo de la cancha entre arcos (como los de Entrenar)
const jugadoresPara = (largo) => (largo < 900 ? 2 : largo < 1300 ? 3 : largo < 1650 ? 4 : largo < 2150 ? 5 : 7);

// texto del .hbs → {nombre, json, dibujo, jugadores} o lanza un error que se le puede mostrar a alguien
function abrir(texto, motor) {
  if (typeof texto !== "string" || texto.length > MAX) throw new Error("El archivo es demasiado grande para ser un mapa.");
  let crudo; try { crudo = JSON5.parse(texto.replace(/^\uFEFF/, "")); } catch { throw new Error("Ese archivo no es un mapa de Haxball."); }
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo) || !crudo.bg || !Array.isArray(crudo.vertexes)) throw new Error("Ese archivo no es un mapa de Haxball.");
  const json = JSON.stringify(crudo);
  let m; try { const st = motor.Utils.parseStadium(json); if (!st) throw 0; m = JSON.parse(motor.Utils.exportStadium(st)); }
  catch { if (crudo.canBeStored !== false) throw new Error("Haxball no puede abrir ese mapa: tiene algo mal armado."); m = crudo; }
  const dibujo = dibujoDe(m), xs = dibujo.arcos.flatMap((a) => [a[0], a[2]]), izq = Math.min(0, ...xs), der = Math.max(0, ...xs);
  return { nombre: nombreLimpio(crudo.name), json, dibujo, jugadores: izq < -50 && der > 50 ? jugadoresPara(der - izq) : 0 };  // 0: sin dos arcos, no sirve para Entrenar
}

function crear(carpeta, darMotor) {
  const cache = new Map(), notasRuta = path.join(carpeta, "notas.json");
  const ruta = (archivo) => { const a = String(archivo || ""); if (a !== path.basename(a) || !/\.(hbs|json5?)$/i.test(a) || a === "notas.json") throw new Error("Ese mapa no está."); return path.join(carpeta, a); };
  const leerNotas = () => { try { const x = JSON.parse(fs.readFileSync(notasRuta, "utf8")); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; } catch { return {}; } };
  const texto = (archivo) => fs.readFileSync(ruta(archivo), "utf8");
  function listar() {
    let archivos = []; try { archivos = fs.readdirSync(carpeta); } catch { return []; }
    const notas = leerNotas(), out = [];
    for (const archivo of archivos.filter((x) => /\.(hbs|json5?)$/i.test(x) && x !== "notas.json").slice(0, 400)) {
      try {
        const st = fs.statSync(ruta(archivo)); if (!st.isFile() || st.size > MAX) continue;
        let c = cache.get(archivo);
        if (!c || c.t !== st.mtimeMs) { let d; try { const { dibujo, jugadores } = abrir(texto(archivo), darMotor()); d = { dibujo, jugadores }; } catch (e) { d = { error: e.message }; } c = { t: st.mtimeMs, d }; cache.set(archivo, c); }
        out.push({ archivo, nombre: archivo.replace(/\.[^.]+$/, ""), fecha: st.mtimeMs, nota: String(notas[archivo] || "").slice(0, 200), ...c.d });
      } catch { /* lo borraron recién */ }
    }
    return out.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  }
  // si ya hay uno con ese nombre: el mismo mapa no se repite, y uno distinto va con número
  function guardar(contenido, nombre) {
    const m = abrir(contenido, darMotor()), base = nombreLimpio(nombre || m.nombre);
    fs.mkdirSync(carpeta, { recursive: true });
    for (let k = 1; k < 200; k++) {
      const archivo = `${base}${k > 1 ? ` (${k})` : ""}.hbs`, r = path.join(carpeta, archivo);
      if (fs.existsSync(r)) { let igual = false; try { igual = abrir(fs.readFileSync(r, "utf8"), darMotor()).json === m.json; } catch { /* roto */ } if (igual) return { archivo, repetido: true }; continue; }
      fs.writeFileSync(r, contenido); return { archivo };
    }
    throw new Error("Hay demasiados mapas con ese nombre.");
  }
  function anotar(archivo, nota) { ruta(archivo); const x = leerNotas(), t = String(nota || "").replace(/\s+/g, " ").trim().slice(0, 200); if (t) x[archivo] = t; else delete x[archivo]; fs.mkdirSync(carpeta, { recursive: true }); fs.writeFileSync(notasRuta, JSON.stringify(x, null, 2)); }
  function renombrar(archivo, nombre) {
    const nuevo = nombreLimpio(nombre) + path.extname(archivo); if (nuevo === archivo) return archivo;
    const de = ruta(archivo), a = ruta(nuevo); if (fs.existsSync(a) && nuevo.toLowerCase() !== archivo.toLowerCase()) throw new Error("Ya hay un mapa con ese nombre.");
    fs.renameSync(de, a); const x = leerNotas(); if (x[archivo]) { x[nuevo] = x[archivo]; delete x[archivo]; fs.writeFileSync(notasRuta, JSON.stringify(x, null, 2)); } return nuevo;
  }
  return { listar, guardar, texto, ruta, anotar, renombrar, abrir: (t) => abrir(t, darMotor()) };
}
module.exports = { crear, abrir, nombreLimpio };
