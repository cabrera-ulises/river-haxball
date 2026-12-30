// «¿Y si pateaba?»: la misma jugada de una rec, jugada muchas veces por la IA desde el momento en que tenías la pelota. Lo único
// que cambia es lo que hacés vos primero: patear al arco, pasársela a un compañero o llevarla. Después siguen todos solos.
// Corre aparte (ELECTRON_RUN_AS_NODE) para no trabar la app. La cancha y la física son las de la rec.
"use strict";
const path = require("path"), { fork } = require("child_process");
const PASO = 6, SEGUNDOS = 6, VECES = 200, TANTEO = 14, LARGO = 90;  // LARGO: cuántos cuadros manejamos lo primero que hacés
const { puestosDe } = require("./puestos_jugada");

// Cuándo decidir: medio segundo antes de la última vez que la tuviste al pie. null si no la tuviste
function momento(j, yo) {
  const c = j.cuadros || [], cerca = (q) => { const d = (p) => Math.hypot(p[0] - q[0][0], p[1] - q[0][1]), mia = d(q[yo + 1]); return mia < 34 && q.slice(1).every((p, i) => i === yo || j.jugadores[i].eq !== j.jugadores[yo].eq || d(p) >= mia); };
  let u = -1; for (let i = 0; i < c.length; i++) if (cerca(c[i])) u = i;
  if (u < 0) return null;
  let i = u; while (i > 0 && u - i < 30 / PASO && Math.hypot(c[i - 1][yo + 1][0] - c[i - 1][0][0], c[i - 1][yo + 1][1] - c[i - 1][0][1]) < 60) i--;
  return i;
}
function azarDe(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ir detrás de la pelota mirando a (tx, ty) y, si patear, soltarla cuando está alineado
function apuntar(b, yo, tx, ty, radios, patear, sirve) {
  let ux = tx - b[0], uy = ty - b[1]; const n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
  const dx = b[0] - yo[2], dy = b[1] - yo[3], d = Math.hypot(dx, dy) || 1, al = (dx * ux + dy * uy) / d;
  let px = b[0] + b[2] * 4 - ux * (radios + 1), py = b[1] + b[3] * 4 - uy * (radios + 1);
  if (al < 0.1 && d < radios + 30) { const l = dx * -uy + dy * ux > 0 ? -1 : 1; px = b[0] - uy * l * (radios + 9); py = b[1] + ux * l * (radios + 9); }  // está del otro lado: la rodea
  else if (al > 0.9) { px = b[0] + ux * 30; py = b[1] + uy * 30; }
  const ax = px - yo[2] - yo[4] * 8, ay = py - yo[3] - yo[5] * 8, m = Math.max(Math.abs(ax), Math.abs(ay)) || 1;
  return (ay < -m * 0.38 ? 1 : 0) | (ay > m * 0.38 ? 2 : 0) | (ax < -m * 0.38 ? 4 : 0) | (ax > m * 0.38 ? 8 : 0) | (patear && d < radios + 3.5 && (sirve ? sirve(dx / d, dy / d) : al > 0.97) ? 16 : 0);
}

function simular(j, yo, { API, IA, Red = null, redes = {}, cerebro = null, veces = VECES, semilla = 7, avisar = () => {} }) {
  const cual = momento(j, yo); if (cual == null) return { sinPelota: true };
  if ((j.cuadros.length - 1 - cual) * PASO < 30) return { tarde: true };  // la tocó recién en el gol: no había nada que decidir
  const foto = j.cuadros[cual], est = API.Utils.parseStadium(j.estadio), campo = IA.campoDe(est), puestos = new Map(), n = [0, 1, 2].map((e) => j.jugadores.filter((x) => x.eq === e).length);
  for (const eq of [1, 2]) { const l = j.jugadores.map((x, i) => ({ ...x, i, p: foto[i + 1] })).filter((x) => x.eq === eq), van = puestosDe(IA.FORMACIONES, l, eq, campo); for (const x of l) puestos.set(x.i + 1, van.get(x) || ["med", 0, 0]); }
  let gol = 0, pateo = false, salieron = 0;
  const sala = API.Room.sandbox({ onTeamGoal: (e) => { gol = e?.id ?? e; }, onPlayerBallKick: (id) => { if (id === yo + 1) pateo = true; } }, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  sala.setSimulationSpeed(0); sala.setCurrentStadium(est, 0); sala.setScoreLimit(0, 0); sala.setTimeLimit(0, 0);
  j.jugadores.forEach((x, i) => { sala.playerJoin(i + 1, x.nick, "ar", "", "", ""); sala.setPlayerTeam(i + 1, x.eq, 0); });
  const cuantos = Math.max(n[1], n[2]), red = Red && redes[cuantos], params = { 1: IA.paramsPara(cerebro, Math.min(7, n[1])), 2: IA.paramsPara(cerebro, Math.min(7, n[2])) };
  // si la patea con ese ángulo, ¿va entre los palos? (cuenta la velocidad que ya trae la pelota)
  const alArco = (b) => (ux, uy) => { const vx = b[2] + ux * campo.fuerza * 1.5, vy = b[3] + uy * campo.fuerza, t = (campo.arcoX - b[0]) / vx; return vx > 0.5 && Math.abs(b[1] + vy * t) < campo.arcoY - campo.rPel; };
  function una(que, s) {
    const azar = azarDe(s); gol = 0; pateo = false; sala.stopGame(0); sala.startGame(0);
    const g = sala.gameState, poner = (d, p, r) => { d.pos.x = p[0] + (azar() - 0.5) * r; d.pos.y = p[1] + (azar() - 0.5) * r; d.speed.x = p[2]; d.speed.y = p[3]; };
    g.state = 1; poner(g.physicsState.discs[0], foto[0], 0.5); for (const q of sala.state.players) if (q.disc) poner(q.disc, foto[q.id], q.id === yo + 1 ? 0.5 : 4);
    const ias = new Map(j.jugadores.map((x, i) => [i + 1, red ? Red.crearNivel(red, campo, "max", azar, cuantos) : IA.crearCerebro({ nivel: "max", campo, puestos, azar, params: params[x.eq] })]));
    const palo = (azar() * 2 - 1) * campo.arcoY * 0.8, radios = campo.rJug + campo.rPel;
    for (let t = 0; t < SEGUNDOS * 60 && !gol; t++) {
      const c = IA.cuadroDe(sala); if (!c) break;
      for (const [id, ia] of ias) {
        let k = ia.decidir(c, id);
        if (id === yo + 1 && t < LARGO && !pateo) {
          const mio = c.p.find((p) => p[0] === id);
          if (que.tipo === "tiro") k = apuntar(c.b, mio, campo.arcoX, palo, radios, true, alArco(c.b));
          else if (que.tipo === "pase") { const el = c.p.find((p) => p[0] === que.a), v = Math.hypot(el[2] - c.b[0], el[3] - c.b[1]) / 5; k = apuntar(c.b, mio, el[2] + el[4] * v * 0.7 + 12, el[3] + el[5] * v * 0.7, radios, true); }
          else k = apuntar(c.b, mio, campo.arcoX, c.b[1] * 0.75, radios, false);
        }
        sala.playerInput(k, id);
      }
      sala.runSteps(1);
    }
    if (que.tipo !== "llevar" && pateo) salieron++;
    return gol;
  }
  const serie = (que, m, desde) => { const r = { ...que, veces: m, aFavor: 0, enContra: 0 }; salieron = 0; for (let i = 0; i < m; i++) { const g = una(que, semilla * 1e5 + desde + i); if (g === 1) r.aFavor++; else if (g === 2) r.enContra++; } if (que.tipo !== "llevar") r.salieron = salieron; return r; };
  const vale = (r) => (r.aFavor - r.enContra) / r.veces;
  // primero se tantea a quién convenía dársela; después cada opción se juega de cero, con otra suerte, para no elegir la que tuvo suerte
  const b = foto[0], mates = j.jugadores.map((x, i) => ({ x, i, d: Math.hypot(foto[i + 1][0] - b[0], foto[i + 1][1] - b[1]) })).filter((m) => m.x.eq === 1 && m.i !== yo && m.d > 50).sort((p, q) => p.d - q.d).slice(0, 4);
  const total = mates.length * TANTEO * (mates.length > 1) + veces * (mates.length ? 3 : 2); let hechas = 0; const suma = (r) => { hechas += r.veces; avisar(Math.min(1, hechas / total)); return r; };
  const pase = mates.length > 1 ? mates.map((m) => ({ m, r: suma(serie({ tipo: "pase", a: m.i + 1 }, TANTEO, 50000)) })).sort((p, q) => vale(q.r) - vale(p.r))[0].m : mates[0];
  const opciones = [suma(serie({ tipo: "tiro" }, veces, 0)), ...(pase ? [{ ...suma(serie({ tipo: "pase", a: pase.i + 1 }, veces, 0)), nick: pase.x.nick }] : []), suma(serie({ tipo: "llevar" }, veces, 0))];
  try { sala.destroy?.(); } catch { /* ya está */ }
  return { opciones: opciones.sort((p, q) => vale(q) - vale(p)), mejor: conclusion(opciones), segundo: Math.round((j.cuadros.length - 1 - cual) * PASO / 6) / 10 };
}
// ¿La mejor le saca de verdad a las otras, o es suerte? (dos desvíos en la diferencia de goles). null: no hay una clara
function conclusion(ops) {
  const m = (r) => (r.aFavor - r.enContra) / r.veces, v = (r) => ((r.aFavor + r.enContra) / r.veces - m(r) ** 2) / r.veces, [a, ...l] = [...ops].sort((p, q) => m(q) - m(p));
  return l.length && l.every((b) => m(a) - m(b) > 2 * Math.sqrt(v(a) + v(b))) ? a.tipo : null;
}

// lo llama la app: { avisar(0..1) } → la respuesta. Una cuenta a la vez
let hijo = null;
function pedir(j, yo, avisar = () => {}) {
  if (hijo) hijo.kill();
  return new Promise((ok, mal) => {
    const fuera = (p) => p.replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep), h = hijo = fork(fuera(__filename), [], { silent: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
    const t = setTimeout(() => h.kill(), 180000); let fin = false, err = "";
    h.stderr.on("data", (x) => { err = (err + x).slice(-300); });
    h.on("message", (m) => { if (m.van != null) avisar(m.van); else { fin = true; m.error ? mal(new Error(m.error)) : ok(m.r); h.kill(); } });
    h.on("error", mal); h.on("exit", () => { clearTimeout(t); if (hijo === h) hijo = null; if (!fin) mal(new Error(err.split("\n")[0] || "se cortó")); });
    h.send({ j, yo });
  });
}
const frenar = () => { if (hijo) hijo.kill(); };
module.exports = { momento, simular, conclusion, pedir, frenar };

if (require.main === module && process.send) process.once("message", ({ j, yo }) => {
  try {
    const fs = require("fs"), M = path.join(__dirname, "ia", "modelos"), leer = (f) => JSON.parse(fs.readFileSync(path.join(M, f), "utf8")), v = (re) => fs.readdirSync(M).filter((f) => re.test(f)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]).pop();
    process.env.IA_API = path.join(__dirname, "vendor", "haxball-api.js");
    const redes = Object.fromEntries([1, 2, 3].flatMap((n) => { try { return [[n, leer(`red_${n}v${n}.json`)]]; } catch { return []; } }));
    const cosas = { API: require("./ia/motor_haxball").cargarAPI(), IA: require("./ia/jugador_ia"), Red: require("./ia/red_jugador"), redes, cerebro: leer(v(/^cerebro_v\d+\.json$/)) };
    process.send({ r: simular(j, yo, { ...cosas, avisar: (van) => process.send({ van }) }) });
  } catch (e) { process.send({ error: String(e.message || e) }); }
});
