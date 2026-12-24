// Fase 3: el cerebro se ajusta solo jugando contra sí mismo (método de entropía cruzada sobre sus números).
// En cada vuelta prueba variantes de PARAMS en partidos de varios mapas y tamaños contra el campeón actual, el bot
// que va a la pelota y la red vieja; la mejor variante pasa a ser el campeón (y el rival de la vuelta siguiente).
//   node ajustar_ia.js [vueltas] [salida.json]
const fs = require("fs"), path = require("path");
const { jugar } = require("./simular_ia");
const { PARAMS_BASE } = require("./jugador_ia");
const Estilo = require("./estilo");
// lo que aprendió la IA que analiza recs: cómo juega River de verdad (perfil_recs.js). Además de ganar, la IA tiene que
// jugar parecido: cada desvío medio del estilo real resta PESO_ESTILO goles por partido (IA_ESTILO=0 lo apaga).
let PERFILES = null;
try { PERFILES = JSON.parse(fs.readFileSync(path.join(__dirname, "modelos", "estilo_river.json"), "utf8")).perfiles; } catch {}
const PESO_ESTILO = process.env.IA_ESTILO != null ? Number(process.env.IA_ESTILO) : 0.5;
const RANGOS = { tiro: [120, 650, 60], alinear: [0.5, 0.98, 0.06], detras: [0, 30, 4], presion: [20, 160, 20],
  pase: [0, 1, 0.15], apoyo: [0, 2, 0.4], adelanta: [0, 1, 0.12], cierra: [0, 1, 0.12], arquero: [0.01, 0.2, 0.03],
  sale: [0.05, 0.45, 0.06], previsor: [0, 40, 6], despeje: [0, 0.45, 0.06], angulo: [0.02, 0.4, 0.05], fondo: [40, 300, 40],
  saqueMedio: [0, 1, 0.2], saqueEspera: [0, 120, 20], saqueAtras: [0, 1, 0.2], muestra: [0, 2, 0.3], rota: [0, 1, 0.2], separa: [0, 2, 0.3], aguanta: [0, 1, 0.2], marca: [0, 1, 0.2], achica: [0, 1, 0.2], escalona: [0, 1, 0.2], pasaAtras: [0, 1, 0.2], primera: [0, 1, 0.2], banda: [0, 1, 0.2], cortina: [0, 1, 0.2], seguro: [0, 1, 0.2], pared: [0, 1, 0.2],
  fino: [0, 1, 0.2], salir: [0, 1, 0.2], apunta: [0, 1, 0.3], revienta: [0, 1, 0.2], cerca: [0, 1, 0.2],
  tiroXg: [0, 1, 0.25], directo: [0, 1, 0.25], tiroUmbral: [0.005, 0.3, 0.03], reaccion: [0, 14, 2], conduce: [0.2, 1.5, 0.2], gambeta: [0, 1, 0.2], cambio: [0, 1, 0.2], gestiona: [0, 1, 0.2],
  ruptura: [0, 1, 0.2], amplitud: [0, 1, 0.2], vigila: [0, 1, 0.2], contrapresion: [0, 1, 0.2], repliegue: [0, 1, 0.2],
  // la mente de cada jugador (mente_ia.js)
  empuje: [0.02, 0.5, 0.06], peligro: [0, 1, 0.12], riesgo: [0.2, 3, 0.35], menteOtro: [0, 3, 0.4], arqSale: [0.1, 1, 0.15], menteTiro: [-40, 20, 8],
  valArco: [0.2, 1, 0.12], valLejos: [0.12, 0.7, 0.07], reflejo: [2, 14, 2], duda: [2, 12, 1.5], solo: [0, 0.8, 0.12], vista: [18, 60, 7],
  soga: [0.1, 2, 0.15], picar: [0, 0.2, 0.03], confia: [-40, 20, 7], suelta: [0, 0.9, 0.15], ofrece: [0, 0.5, 0.05], sinArquero: [0, 1, 0.2] };
const MESAS = process.env.IA_MESAS ? process.env.IA_MESAS.split(",").map((m) => { const [c, n] = m.split(":"); return [c, Number(n)]; }) : [ // [cancha, jugadores por equipo]
  ["x1x2_bazinga", 1], ["x1x2_bazinga", 2], ["x3_bazinga", 3], ["x4_bazinga", 4], ["x5_novato", 5], ["x5_lhl", 5], ["x7_lhl", 7], ["x7_haxarg", 6]];
function rng(semilla) { let a = semilla >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
// lo que no se ajusta (mano, puntería, qué partes de la mente usa) queda como venía
const fijar = (p, base = {}) => { const o = { ...base }; for (const k in RANGOS) o[k] = Math.min(RANGOS[k][1], Math.max(RANGOS[k][0], p[k])); return o; };

// puntaje de unos números contra un rival: diferencia de gol por partido, en los mismos partidos para todos,
// menos lo lejos que juega del estilo real de River (si hay perfil para ese tamaño). Devuelve la nota con .goles y .estilo
function puntaje(params, rivales, semilla, n, { estilo = true } = {}) {
  let dif = 0, lejos = 0, medidos = 0;
  for (let i = 0; i < n; i++) {
    const [cancha, jug] = MESAS[(semilla + i) % MESAS.length], riv = rivales[i % rivales.length];
    const perfil = estilo && PESO_ESTILO > 0 ? Estilo.perfilPara(PERFILES, jug) : null;
    const mirar = perfil ? { cada: 2, cuadros: [] } : null;
    const r = jugar({ cancha, minutos: 1.5, cambiar: i % 2 === 1, azar: rng(semilla * 1000 + i),
      rojo: { tipo: "cerebro", n: jug, params }, azul: riv.crearCon ? { tipo: "x", n: jug, crear: riv.crearCon(jug) } : { ...riv, n: jug }, mirar });
    dif += r[0] - r[1];
    if (perfil) { lejos += Estilo.distancia(Estilo.estiloDe(mirar.cuadros.filter((c) => c.s === 1), { cada: 2 }), perfil); medidos++; }
  }
  const goles = dif / n, est = medidos ? lejos / medidos : 0;
  const nota = new Number(goles - PESO_ESTILO * est); nota.goles = goles; nota.estilo = est;
  return nota;
}

if (require.main === module) {
  // de noche (entrenar_ia.bat): log a archivo, su número de proceso para poder frenarlo, y frena si aparece PARAR
  if (process.env.IA_LOG) {
    const log = console.log;
    console.log = (...a) => { log(...a); try { fs.appendFileSync(process.env.IA_LOG, `${new Date().toLocaleString("es-AR")} ${a.join(" ")}\n`); } catch {} };
  }
  if (process.env.IA_PID) try { fs.writeFileSync(process.env.IA_PID, String(process.pid)); } catch {}
  const parar = () => process.env.IA_PARAR && fs.existsSync(process.env.IA_PARAR);
  const vueltas = Number(process.argv[2] || 20), salida = process.argv[3] || path.join(__dirname, "modelos", "cerebro_v2.json");
  // arranca de lo que ya aprendió (si se pide), con el tiro en px
  let desde = { ...PARAMS_BASE };
  if (process.env.IA_DESDE) { try {
    desde = { ...PARAMS_BASE, ...JSON.parse(fs.readFileSync(salida, "utf8"))[process.env.IA_DESDE] };
    if (desde.tiro < 5) desde.tiro = PARAMS_BASE.tiro; // venía en fracción de cancha (versión vieja): pasa a px
  } catch {} }
  let media = { ...desde }, campeon = { ...desde };
  const sigma = {}; for (const k in RANGOS) sigma[k] = RANGOS[k][2];
  const r = rng(Number(process.env.IA_SEMILLA) || 7), POB = 14, ELITE = 4, PARTIDOS = Number(process.env.IA_PARTIDOS) || 16;
  for (let v = 1; v <= vueltas && !parar(); v++) {
    const t0 = Date.now(), semilla = v * 97;
    const rivales = [{ tipo: "cerebro", params: campeon }, { tipo: "cerebro", params: campeon }, { tipo: "pelota" }, { tipo: "red" }];
    // IA_RIVAL_VIEJO=ruta/jugador_ia.js:ruta/cerebro.json → también juega contra una versión anterior (hay que ganarle)
    if (process.env.IA_RIVAL_VIEJO) {
      const [mod, cer] = process.env.IA_RIVAL_VIEJO.split(":"), V = require(mod), modelo = JSON.parse(fs.readFileSync(cer, "utf8"));
      const viejo = { tipo: "viejo", crearCon: (n) => ({ campo, puestos, azar }) => V.crearCerebro({ nivel: "max", params: { ...V.paramsPara(modelo, n) }, campo, puestos, azar }) };
      rivales.splice(2, 1, viejo, viejo); // en lugar del bot de la pelota, dos veces la versión anterior
    }
    const pob = [campeon];
    for (let i = 1; i < POB; i++) { const p = {}; for (const k in RANGOS) p[k] = media[k] + sigma[k] * normal(r); pob.push(fijar(p, desde)); }
    const notas = pob.map((p) => puntaje(p, rivales, semilla, PARTIDOS)).map(Number);
    const orden = notas.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]);
    const elite = orden.slice(0, ELITE).map(([, i]) => pob[i]);
    for (const k in RANGOS) {
      const vals = elite.map((p) => p[k]), m = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length);
      media[k] = m; sigma[k] = Math.max(RANGOS[k][2] * 0.15, 0.6 * sigma[k] + 0.4 * sd);
    }
    // el mejor solo destrona al campeón si le gana también en partidos nuevos
    const mejor = pob[orden[0][1]];
    let nuevo = "";
    if (orden[0][1] !== 0) {
      // tiene que ganarle al campeón (o empatarle jugando bastante más parecido a River)
      const desafio = puntaje(mejor, [{ tipo: "cerebro", params: campeon }], semilla + 5000, 16);
      const ref = puntaje(campeon, [{ tipo: "cerebro", params: campeon }], semilla + 5000, 16);
      if (desafio.goles >= -0.1 && desafio - ref > 0.15) {
        campeon = mejor;
        nuevo = ` · NUEVO CAMPEÓN (${desafio.goles >= 0 ? "+" : ""}${desafio.goles.toFixed(2)} goles/partido vs el anterior, estilo ${ref.estilo.toFixed(2)} → ${desafio.estilo.toFixed(2)})`;
      }
    }
    console.log(`vuelta ${v}: mejor ${orden[0][0].toFixed(2)} · campeón ${notas[0].toFixed(2)} (${((Date.now() - t0) / 1000).toFixed(0)} s)${nuevo}`);
    let previo = {}; try { previo = JSON.parse(fs.readFileSync(salida, "utf8")); } catch {}
    // se escribe aparte y se reemplaza de una (nadie lee el archivo a medio escribir)
    fs.writeFileSync(salida + ".tmp", JSON.stringify({ ...previo, version: 2, tipo: "cerebro", [process.env.IA_CLAVE || "params"]: campeon }, null, 1));
    fs.renameSync(salida + ".tmp", salida);
  }
  console.log("FINAL", JSON.stringify(campeon));
  process.exit(0);
}
module.exports = { puntaje, MESAS, rng, RANGOS };
