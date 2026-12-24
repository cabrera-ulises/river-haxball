// Partidos sin pantalla con la física real (sandbox de node-haxball) entre dos equipos de IA, en cualquier cancha.
//   const { jugar } = require("./simular_ia");
//   jugar({ cancha: "x5_novato", minutos: 3, rojo: { tipo: "cerebro", n: 5, formacion: "2-1-1", params: {...}, nivel: "max" },
//           azul: { tipo: "pelota" | "red" | "cerebro", n: 5 } })  → [golesRojo, golesAzul]
const path = require("path"), fs = require("fs");
const API = require("./motor_haxball").cargarAPI();
const IA = require("./jugador_ia");
const modeloRed = JSON.parse(fs.readFileSync(path.join(__dirname, "modelos", "jugador_v1.json"), "utf8"));
const canchas = new Map();
function cancha(nombre) {
  if (!canchas.has(nombre)) canchas.set(nombre, API.Utils.parseStadium(fs.readFileSync(path.join(__dirname, "canchas", nombre + ".hbs"), "utf8")));
  return canchas.get(nombre);
}
function botPelota() {
  return { decidir(c, pid) {
    const yo = c.p.find((q) => q[0] === pid); if (!yo) return 0;
    const ataque = yo[1] === 1 ? 1 : -1, tx = c.b[0] - ataque * 12, ty = c.b[1], dx = tx - yo[2], dy = ty - yo[3];
    const d = Math.hypot(c.b[0] - yo[2], c.b[1] - yo[3]);
    return (dy < -4 ? 1 : 0) | (dy > 4 ? 2 : 0) | (dx < -4 ? 4 : 0) | (dx > 4 ? 8 : 0) | (d < 30 ? 16 : 0);
  } };
}
// linea: {} → linea.cuadros en el mismo formato que entrenamiento/linea.js saca de una rec ({f, b, p:[id,eq,x,y,vx,vy,teclas],
// ev}), con un evento más: ["ia", id, lo que quiso hacer al patear]. Así el analizador aprende de los partidos de la IA.
function jugar({ cancha: nombre = "x5_novato", minutos = 3, rojo, azul, cambiar = false, azar = Math.random, mirar = null, linea = null, cadaCuanto = 1 }) {
  const st = cancha(nombre), campo = IA.campoDe(st);
  const goles = [0, 0]; let terminado = false, ev = [];
  const control = new Map(), puestos = new Map(), teclas = new Map(); let id = 1;
  const anotar = linea ? {
    onPlayerBallKick: (pid) => { ev.push(["k", pid]); const q = control.get(pid)?.intencion?.(pid); if (q) ev.push(["ia", pid, q.quiero + (q.pared ? "+pared" : ""), q.x, q.y]); },
    onCollisionDiscVsDisc: (d1, p1, d2, p2) => { if (d1 === 0 || d2 === 0) { const q = d1 === 0 ? p2 : p1; if (q >= 0) ev.push(["t", q]); } else if (p1 >= 0 && p2 >= 0) ev.push(["c", p1, p2]); },
    onCollisionDiscVsSegment: (d) => { if (d === 0) ev.push(["w"]); },
    onCollisionDiscVsPlane: (d) => { if (d === 0) ev.push(["w"]); },
  } : {};
  const sala = API.Room.sandbox({ ...anotar, onTeamGoal: (e) => { goles[e - 1]++; if (linea) ev.push(["g", e]); }, onGameEnd: () => { terminado = true; } },
    { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  sala.setSimulationSpeed(0); sala.setCurrentStadium(st, 0); sala.setScoreLimit(0, 0); sala.setTimeLimit(minutos, 0);
  const equipos = cambiar ? [[2, rojo], [1, azul]] : [[1, rojo], [2, azul]];
  for (const [eq, e] of equipos) {
    const forms = IA.FORMACIONES[e.n] || {}, form = forms[e.formacion] || Object.values(forms)[0] || [];
    const ids = [];
    for (let k = 0; k < e.n; k++, id++) {
      sala.playerJoin(id, `${e.tipo}${k + 1}`, "ar", "", "", ""); sala.setPlayerTeam(id, eq, 0);
      puestos.set(id, form[k] || ["med", 0, 0]); ids.push(id);
    }
    for (const pid of ids) control.set(pid, e.crear ? e.crear({ campo, puestos, azar }) : e.tipo === "pelota" ? botPelota() : e.tipo === "quieto" ? { decidir: () => 0 }
      : e.tipo === "red" ? IA.crearJugadorIA(modeloRed, { nivel: e.nivel || "max" })
      : IA.crearCerebro({ nivel: e.nivel || "max", params: e.params, campo, puestos, azar }));
  }
  sala.startGame(0);
  const tope = (minutos * 60 + 60) * 60;
  for (let t = 0; t < tope && !terminado; t++) {
    const c = IA.cuadroDe(sala);
    if (c) for (const [pid, ctl] of control) { const k = t < 30 ? Math.floor(azar() * 16) : t % cadaCuanto ? teclas.get(pid) : ctl.decidir(c, pid); teclas.set(pid, k); sala.playerInput(k, pid); }
    if (linea && c) {
      const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
      linea.cuadros.push({ f: t, b: c.b.map((x, i) => i < 2 ? r1(x) : r2(x)), p: c.p.map((q) => [q[0], q[1], r1(q[2]), r1(q[3]), r2(q[4]), r2(q[5]), teclas.get(q[0]) || 0]), ev });
    }
    ev = [];
    if (mirar && c && t % mirar.cada === 0) mirar.cuadros.push(c);
    sala.runSteps(1);
  }
  if (mirar) mirar.campo = campo;
  if (linea) linea.nombres = Object.fromEntries([...control.keys()].map((pid) => [pid, `IA ${pid}`]));
  const info = { cuadros: 0, tiempo: sala.gameState ? sala.gameState.timeElapsed : -1, terminado };
  sala.destroy?.();
  const r = cambiar ? [goles[1], goles[0]] : goles; r.info = info;
  return r;
}
// varios partidos, la mitad de cada lado
function serie(conf, n) {
  const tot = [0, 0], g = [0, 0, 0];
  for (let i = 0; i < n; i++) { const r = jugar({ ...conf, cambiar: i % 2 === 1 }); tot[0] += r[0]; tot[1] += r[1]; g[r[0] > r[1] ? 0 : r[0] < r[1] ? 1 : 2]++; }
  return { goles: tot, ganados: g };
}
module.exports = { jugar, serie, cancha };
if (require.main === module) {
  const [a = "cerebro", z = "pelota", n = "6", jug = "5", map = "x5_novato", min = "3"] = process.argv.slice(2);
  const t0 = Date.now();
  const r = serie({ cancha: map, minutos: Number(min), rojo: { tipo: a, n: Number(jug) }, azul: { tipo: z, n: Number(jug) } }, Number(n));
  console.log(`${a} ${r.goles[0]} - ${r.goles[1]} ${z} · ganó ${a} ${r.ganados[0]}, ${z} ${r.ganados[1]}, empates ${r.ganados[2]} (${((Date.now() - t0) / 1000).toFixed(0)} s, ${map}, ${jug}v${jug})`);
  process.exit(0);
}
