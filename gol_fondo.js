// El último gol del club, para verlo jugarse de fondo en el Inicio.
// Con ELECTRON_RUN_AS_NODE corre aparte (no frena la app): lee la rec y deja en un JSON dónde estaba cada uno en cada cuadro.
"use strict";
const fs = require("fs"), path = require("path"), { fork } = require("child_process");
const PASO = 2;  // un cuadro de cada dos: 30 por segundo, el dibujo completa lo del medio

// la jugada que va: el último gol nuestro (no en contra) de un partido con rec en la página
function elegir(resultados) {
  for (const r of resultados || []) {
    if (!/^recs\/\d{5,25}\.hbr2$/.test(r?.rec_pagina || "")) continue;
    const c = [...(r.clips || [])].reverse().find((x) => !x.contra && x.h > x.d && x.h - x.d < 1500);
    if (c) return { id: `${r.id}-${c.i}`, rec: r.rec_pagina, d: c.d, h: c.h, g: c.g, autor: c.autor || "", rival: r.rival && r.rival !== "???" ? r.rival : "" };
  }
  return null;
}

function leer(API, bytes, { d, h, g, autor }) {
  return new Promise((listo, fallo) => {
    const raf = (cb) => setImmediate(() => cb(performance.now()));
    let lector, f = d; const quienes = new Map(), cuadros = [];
    const red = (n) => Math.round(n * 10) / 10;
    const fin = (e) => { try { lector.destroy(); } catch { /* ya está */ } e ? fallo(e) : listo(armar()); };
    let cancha = null;
    const armar = () => {
      const lista = [...quienes.values()];
      // el equipo que hizo el gol: el del autor; si no aparece con ese nick, el que atacaba el arco donde terminó la pelota
      const a = lista.find((x) => x.nick === autor);
      const enElGol = cuadros[Math.min(cuadros.length - 1, Math.max(0, Math.round((g - d) / PASO)))];
      const nuestro = a ? a.eq : (enElGol?.b[0] || 0) > 0 ? 1 : 2;
      return { cancha, jugadores: lista, cuadros, gol: Math.round((g - d) / PASO), nuestro };
    };
    const anotar = () => {
      const gs = lector.gameState, st = lector.state;
      if (gs) {
        if (!cancha) {
          const s = gs.stadium || st.stadium;
          const lineas = [];  // cada línea, con las curvas ya hechas puntitos: [color, x, y, x, y…]
          for (const x of s.segments || []) {
            if (!x.vis || lineas.length > 160) continue;
            const a = x.v0.pos, b = x.v1.pos, c = x.arcCenter, l = [typeof x.color === "number" ? x.color & 0xffffff : 0xffffff];
            if (c && 0 * x.curveF === 0) {
              const R = Math.hypot(a.x - c.x, a.y - c.y), i = Math.atan2(a.y - c.y, a.x - c.x); let g = Math.atan2(b.y - c.y, b.x - c.x) - i; if (g < 0) g += 2 * Math.PI;
              const n = Math.max(3, Math.min(40, Math.ceil(g / 0.16)));
              for (let k = 0; k <= n; k++) l.push(red(c.x + R * Math.cos(i + g * k / n)), red(c.y + R * Math.sin(i + g * k / n)));
            } else l.push(red(a.x), red(a.y), red(b.x), red(b.y));
            lineas.push(l);
          }
          cancha = { ancho: s.width, alto: s.height, bg: { tipo: s.bgType, ancho: s.bgWidth, alto: s.bgHeight, saque: s.bgKickOffRadius },
            arcos: (s.goals || []).map((z) => [red(z.p0.x), red(z.p0.y), red(z.p1.x), red(z.p1.y)]), lineas };
        }
        const ps = [];
        for (const p of st.players || []) {
          if (!p.disc || !p.team?.id) continue;
          if (!quienes.has(p.id)) quienes.set(p.id, { nick: String(p.name).slice(0, 25), av: [...String(p.headlessAvatar || p.avatar || p.avatarNumber || "")].slice(0, 2).join(""), eq: p.team.id, r: red(p.disc.radius) });
          ps.push([[...quienes.keys()].indexOf(p.id), red(p.disc.pos.x), red(p.disc.pos.y)]);
        }
        const b = gs.physicsState.discs[0];
        cuadros.push({ b: [red(b.pos.x), red(b.pos.y), red(b.radius)], p: ps });
      }
      f += PASO;
      if (f > h) return fin(cuadros.length > 20 ? null : new Error("la jugada quedó vacía"));
      lector.setCurrentFrameNo(f);
    };
    try {
      globalThis.__hxRaros = [];
      lector = API.Replay.read(bytes, {}, { requestAnimationFrame: raf, cancelAnimationFrame: clearImmediate });
      lector.onDestinationTimeReached = () => setImmediate(() => { try { anotar(); } catch (e) { fin(e); } });
      lector.onEnd = () => fin(cuadros.length > 20 ? null : new Error("se terminó la rec"));
      lector.setCurrentFrameNo(d);
    } catch (e) { fin(e); }
  });
}

// la app lo pide: si ya está armado sale del archivo; si no, baja la rec y la lee aparte
function crear({ carpeta, pagina, bajar = fetch }) {
  let enCurso = null;
  const archivo = path.join(carpeta, "gol-de-fondo.json");
  const guardado = () => { try { return JSON.parse(fs.readFileSync(archivo, "utf8")); } catch { return null; } };
  async function hacer(q) {
    const r = await bajar(`${pagina}/${q.rec}`);
    if (!r.ok) throw new Error("rec " + r.status);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > 12e6) throw new Error("rec muy grande");
    const rec = path.join(carpeta, "gol-de-fondo.hbr2");
    fs.mkdirSync(carpeta, { recursive: true }); fs.writeFileSync(rec, bytes);
    try {
      return await new Promise((ok, mal) => {
        const fuera = (p) => p.replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep);
        const h = fork(fuera(__filename), [rec, archivo, JSON.stringify(q)], { silent: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
        const t = setTimeout(() => h.kill(), 60000); let err = "";
        h.stderr.on("data", (x) => { err = (err + x).slice(-300); });
        h.on("error", mal);
        h.on("exit", (c) => { clearTimeout(t); const g = guardado(); c === 0 && g?.id === q.id ? ok(g) : mal(new Error(err || "código " + c)); });
      });
    } finally { try { fs.unlinkSync(rec); } catch { /* ya no está */ } }
  }
  return function pedir(resultados) {
    const q = elegir(resultados), ya = guardado();
    if (!q || ya?.id === q.id) return Promise.resolve(ya);
    // mientras se arma el nuevo se sigue viendo el anterior; si falla, también
    enCurso ||= hacer(q).catch((e) => { console.error("Gol de fondo:", e.message); return ya; }).finally(() => { enCurso = null; });
    return enCurso;
  };
}
module.exports = { elegir, leer, crear };

if (require.main === module) {
  const [, , rec, salida, q] = process.argv, pedido = JSON.parse(q);
  const API = require("./vendor/haxball-api.js")({ setTimeout, clearTimeout, setInterval, clearInterval, console, performance,
    requestAnimationFrame: (cb) => setImmediate(() => cb(performance.now())), cancelAnimationFrame: clearImmediate,
    JSON5: { parse: JSON.parse, stringify: JSON.stringify }, crypto: globalThis.crypto, fetch: null,
    pako: { inflateRaw: (b) => new Uint8Array(require("zlib").inflateRawSync(b)), deflateRaw: (b) => new Uint8Array(require("zlib").deflateRawSync(b)) },
    WebSocket: null, RTCPeerConnection: null, RTCIceCandidate: null, RTCSessionDescription: null }, { proxy: { WebSocketChangeOriginAllowed: true } });
  leer(API, new Uint8Array(fs.readFileSync(rec)), pedido).then((g) => {
    fs.writeFileSync(salida + ".tmp", JSON.stringify({ ...pedido, ...g })); fs.renameSync(salida + ".tmp", salida); process.exit(0);
  }).catch((e) => { console.error(e.stack || e); process.exit(1); });
}
