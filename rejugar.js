// «Rejugá tu jugada»: de un gol de la página saca dónde estaba cada uno unos segundos antes, para jugarlo en Entrenar.
// Con ELECTRON_RUN_AS_NODE corre aparte (no frena la app): lee la rec y deja la situación en un JSON.
"use strict";
const fs = require("fs"), path = require("path"), { fork } = require("child_process");
const ANTES = 240;  // cuánto antes del gol arranca: 4 segundos
const VERSION = 2;  // si cambia lo que se guarda, las de antes se vuelven a armar

const sinAdornos = (n) => String(n || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// a: la lectura de la rec. Devuelve la situación siempre con el que hizo el gol de rojo, atacando para la derecha.
function leer(API, bytes, { d, g, autor, contra }) {
  return new Promise((listo, fallo) => {
    const raf = (cb) => setImmediate(() => cb(performance.now()));
    let lector, foto = null; const camino = [], cuadros = [], ultimo = Math.max(d, g - 60);
    let f = Math.max(d, g - ANTES);
    const fin = (e, r) => { try { lector.destroy(); } catch { /* ya está */ } e ? fallo(e) : listo(r); };
    const armar = () => {
      if (!foto) return fin(new Error("no encontré la jugada en la rec"));
      const a = foto.jugadores.find((x) => x.nick === autor) || foto.jugadores.find((x) => sinAdornos(x.nick) && sinAdornos(x.nick) === sinAdornos(autor));
      const nuestro = a ? (contra ? 3 - a.eq : a.eq) : (camino.at(-1)?.[0] || 0) > 0 ? 1 : 2;
      const k = nuestro === 1 ? 1 : -1, red = (n) => Math.round(n * 1000) / 1000, gira = ([x, y, vx, vy]) => [red(x * k), red(y), red(vx * k), red(vy)];
      const jugadores = foto.jugadores.map((x) => ({ nick: x.nick, av: x.av, eq: x.eq === nuestro ? 1 : 2, p: gira(x.p), autor: x === a }));
      if (!jugadores.some((x) => x.eq === 1) || !jugadores.some((x) => x.eq === 2)) return fin(new Error("en esa jugada falta un equipo"));
      fin(null, { v: VERSION, estadio: foto.estadio, pelota: gira(foto.pelota), jugadores, camino: camino.map(([x, y]) => [Math.round(x * k), Math.round(y)]),
        cuadros: cuadros.filter((c) => c.length === foto.jugadores.length + 1).map((c) => c.map(gira)) });  // la jugada entera, cada 6 cuadros: [pelota, ...jugadores]
    };
    const anotar = () => {
      const gs = lector.gameState, st = lector.state;
      if (gs && !foto && gs.state === 1 && f <= ultimo) {
        const de = (x) => [x.pos.x, x.pos.y, x.speed.x, x.speed.y];
        foto = { estadio: API.Utils.exportStadium(gs.stadium || st.stadium), pelota: de(gs.physicsState.discs[0]),
          ids: (st.players || []).filter((p) => p.disc && p.team?.id).map((p) => p.id),
          jugadores: (st.players || []).filter((p) => p.disc && p.team?.id).map((p) => ({ nick: String(p.name).slice(0, 25), eq: p.team.id, p: de(p.disc),
            av: [...String(p.headlessAvatar || p.avatar || p.avatarNumber || "")].slice(0, 2).join("") })) };
        if (typeof foto.estadio !== "string") foto.estadio = JSON.stringify(foto.estadio);
      }
      if (gs && foto) {
        const de = (x) => [x.pos.x, x.pos.y, x.speed.x, x.speed.y], b = gs.physicsState.discs[0]; camino.push([b.pos.x, b.pos.y]);
        const ds = foto.ids.map((id) => (st.players || []).find((p) => p.id === id)?.disc); if (gs.state === 1 && ds.every(Boolean)) cuadros.push([de(b), ...ds.map(de)]);
      }
      if (f >= g || (!foto && f > ultimo)) return armar();
      f = Math.min(g, f + 6); lector.setCurrentFrameNo(f);
    };
    try {
      globalThis.__hxRaros = [];
      lector = API.Replay.read(bytes, {}, { requestAnimationFrame: raf, cancelAnimationFrame: clearImmediate });
      lector.onDestinationTimeReached = () => setImmediate(() => { try { anotar(); } catch (e) { fin(e); } });
      lector.onEnd = () => armar();
      lector.setCurrentFrameNo(f);
    } catch (e) { fin(e); }
  });
}

// quién sos en la jugada: el que tiene tu nick; si no estabas, el que hizo el gol; si fue en contra, el que tenía la pelota más cerca
function quienSos(j, nick) {
  const mios = j.jugadores.map((x, i) => ({ ...x, i })).filter((x) => x.eq === 1), n = sinAdornos(nick);
  const cerca = [...mios].sort((a, b) => Math.hypot(a.p[0] - j.pelota[0], a.p[1] - j.pelota[1]) - Math.hypot(b.p[0] - j.pelota[0], b.p[1] - j.pelota[1]))[0];
  return ((n && mios.find((x) => sinAdornos(x.nick) === n)) || mios.find((x) => x.autor) || cerca).i;
}

function crear({ carpeta, pagina, bajar = fetch }) {
  const enCurso = new Map();
  async function hacer(q, archivo) {
    const r = await bajar(`${pagina}/${q.rec}`);
    if (!r.ok) throw new Error("no se pudo bajar la rec (" + r.status + ")");
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > 12e6) throw new Error("la rec es muy grande");
    fs.mkdirSync(carpeta, { recursive: true });
    const rec = archivo.replace(/\.json$/, ".hbr2"); fs.writeFileSync(rec, bytes);
    try {
      await new Promise((ok, mal) => {
        const fuera = (p) => p.replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep);
        const h = fork(fuera(__filename), [rec, archivo, JSON.stringify(q)], { silent: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
        const t = setTimeout(() => h.kill(), 60000); let err = "";
        h.stderr.on("data", (x) => { err = (err + x).slice(-300); });
        h.on("error", mal);
        h.on("exit", (c) => { clearTimeout(t); c === 0 ? ok() : mal(new Error(err.split("\n")[0] || "código " + c)); });
      });
    } finally { try { fs.unlinkSync(rec); } catch { /* ya no está */ } }
    const guardadas = fs.readdirSync(carpeta).filter((n) => n.endsWith(".json")).map((n) => ({ n, t: fs.statSync(path.join(carpeta, n)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const x of guardadas.slice(40)) try { fs.unlinkSync(path.join(carpeta, x.n)); } catch { /* la usa otro */ }
  }
  // r: el partido como viene de la página; i: qué gol
  return async function pedir(r, i) {
    const c = (r?.clips || []).find((x) => x.i === i);
    if (!c || !/^recs\/\d{5,25}\.hbr2$/.test(r.rec_pagina || "") || !(c.g > c.d)) throw new Error("ese gol no tiene la rec guardada");
    const archivo = path.join(carpeta, `${String(r.id).replace(/\D/g, "")}-${Number(i)}.json`);
    const leida = () => { try { const j = JSON.parse(fs.readFileSync(archivo, "utf8")); return j.v === VERSION ? j : null; } catch { return null; } };
    if (!leida()) {
      if (!enCurso.has(archivo)) enCurso.set(archivo, hacer({ rec: r.rec_pagina, d: c.d, g: c.g, autor: c.autor || "", contra: !!c.contra }, archivo).finally(() => enCurso.delete(archivo)));
      await enCurso.get(archivo);
    }
    const j = leida(); if (!j) throw new Error("no se pudo leer la jugada");
    return { ...j, gol: { autor: c.autor || "", contra: !!c.contra, min: c.min, rival: r.rival && r.rival !== "???" ? r.rival : "", id: String(r.id), i } };
  };
}
module.exports = { leer, crear, quienSos };

if (require.main === module) {
  const [, , rec, salida, q] = process.argv;
  const API = require("./vendor/haxball-api.js")({ setTimeout, clearTimeout, setInterval, clearInterval, console, performance,
    requestAnimationFrame: (cb) => setImmediate(() => cb(performance.now())), cancelAnimationFrame: clearImmediate,
    JSON5: { parse: JSON.parse, stringify: JSON.stringify }, crypto: globalThis.crypto, fetch: null,
    pako: { inflateRaw: (b) => new Uint8Array(require("zlib").inflateRawSync(b)), deflateRaw: (b) => new Uint8Array(require("zlib").deflateRawSync(b)) },
    WebSocket: null, RTCPeerConnection: null, RTCIceCandidate: null, RTCSessionDescription: null }, { proxy: { WebSocketChangeOriginAllowed: true } });
  leer(API, new Uint8Array(fs.readFileSync(rec)), JSON.parse(q)).then((j) => {
    fs.writeFileSync(salida + ".tmp", JSON.stringify(j)); fs.renameSync(salida + ".tmp", salida); process.exit(0);
  }).catch((e) => { console.error(e.message || e); process.exit(1); });
}
