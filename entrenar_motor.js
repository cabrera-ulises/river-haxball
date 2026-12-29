// Motor del modo Entrenar: un partido de Haxball que corre en tu PC (física real de node-haxball, sin internet)
// contra la IA de River. No sabe nada de ventanas: la app (entrenar.js) le pasa tus teclas y dibuja lo que devuelve.
//
//   const m = crearPartido({ API, ia, modelo, canchaTexto, formato: 5, nivel: 3, minutos: 3, nombre: "arambarri" });
//   m.cancha            → lo fijo de la cancha (fondo, líneas, arcos), se manda una vez
//   m.paso(misTeclas)   → avanza un cuadro (1/60 s) y devuelve el cuadro para dibujar
"use strict";

const YO = 1;
const color = (n) => (n == null || n < 0 ? null : "#" + (n >>> 0).toString(16).padStart(6, "0").slice(-6));

function crearPartido({ API, ia, modelo, cerebro = null, redes = {}, canchaTexto, formato = 5, nivel = 3, minutos = 3, nombre = "Vos", avatar = "", humano = true }) {
  const eventos = [];
  let terminado = false, ganador = 0, ultimoToque = 0;
  const sala = API.Room.sandbox({
    onPlayerBallKick: (id) => { eventos.push(["k", id]); ultimoToque = id; },
    onCollisionDiscVsDisc: (d1, p1, d2, p2) => {
      if (d1 === 0 || d2 === 0) { const id = d1 === 0 ? p2 : p1; if (id >= 0) ultimoToque = id; }
    },
    onTeamGoal: (eq) => { eventos.push(["g", eq, ultimoToque]); },
    onGameEnd: (eq) => { terminado = true; ganador = eq; },
  }, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  sala.setSimulationSpeed(0);
  const estadio = API.Utils.parseStadium(canchaTexto);
  sala.setCurrentStadium(estadio, 0);
  sala.setScoreLimit(0, 0);
  sala.setTimeLimit(minutos, 0);

  // vos sos el 1 (rojo = River); tus compañeros y los rivales son la IA
  const ias = new Map(), nombres = {}, puestos = new Map();
  const campo = ia.campoDe ? ia.campoDe(estadio) : null;
  const form = ia.FORMACIONES ? Object.values(ia.FORMACIONES[formato] || {})[0] || [] : [];
  let n1 = 0, n2 = 0;
  const red = redes[formato], Red = red && require("./ia/red_jugador"); // la red que aprendió sola, si hay una para esa cantidad
  const sumar = (id, eq, nom, av, conIA) => {
    sala.playerJoin(id, nom, "ar", av, "", "");
    sala.setPlayerTeam(id, eq, 0);
    nombres[id] = nom;
    puestos.set(id, form[eq === 1 ? n1++ : n2++] || ["med", 0, 0]);
    if (conIA) ias.set(id, red ? Red.crearNivel(red, campo, nivel, Math.random, formato) : ia.crearCerebro ? ia.crearCerebro({ nivel, campo, puestos, params: ia.paramsPara(cerebro, formato) }) : ia.crearJugadorIA(modelo, { nivel }));
  };
  sumar(YO, 1, humano ? nombre : "IA 1", humano ? avatar : "1", !humano); // sin humano (fondo del Inicio): IA contra IA
  for (let k = 1; k < formato; k++) sumar(YO + k, 1, `IA ${k + 1}`, String(k + 1), true);
  for (let k = 0; k < formato; k++) sumar(100 + k, 2, `IA ${k + 1}`, String(k + 1), true);
  sala.startGame(0);

  const jugadores = () => sala.state.players.filter((q) => q.disc && q.team && q.team.id);
  const discosJugador = () => new Set(jugadores().map((q) => q.disc));

  // lo fijo de la cancha, en el formato que dibuja entrenar.html
  const cancha = {
    nombre: estadio.name,
    fondo: { tipo: estadio.bgType, ancho: estadio.bgWidth, alto: estadio.bgHeight, saque: estadio.bgKickOffRadius,
      esquina: estadio.bgCornerRadius, lineaArco: estadio.bgGoalLine, color: color(estadio.bgColor) },
    ancho: estadio.width, alto: estadio.height,
    lineas: estadio.segments.filter((s) => s.vis).map((s) => {
      const curva = 0 * s.curveF === 0; // igual que el dibujador de node-haxball: curveF finito = arco
      return [s.v0.pos.x, s.v0.pos.y, s.v1.pos.x, s.v1.pos.y, curva ? s.arcCenter.x : null, curva ? s.arcCenter.y : null,
        color(s.color) || "#ffffff"];
    }),
    arcos: estadio.goals.map((g) => [g.p0.x, g.p0.y, g.p1.x, g.p1.y, g.team.id]),
    nombres,
    yo: humano ? YO : null,
    formato, nivel, minutos,
  };

  let misTeclas = 0;
  function paso(teclas) {
    misTeclas = teclas | 0;
    const c = ia.cuadroDe(sala);
    if (c && !terminado) {
      if (humano) sala.playerInput(misTeclas, YO);
      for (const [pid, j] of ias) sala.playerInput(j.decidir(c, pid), pid);
      sala.runSteps(1);
    }
    return cuadro();
  }

  function cuadro() {
    const g = sala.gameState;
    if (!g) return { fin: true, ganador };
    const dj = discosJugador();
    const discos = g.physicsState.discs;
    const b = discos[0];
    const otros = [];
    for (let i = 1; i < discos.length; i++) {
      const d = discos[i];
      if (!dj.has(d)) otros.push([d.pos.x, d.pos.y, d.radius, color(d.color)]);
    }
    const ev = eventos.splice(0);
    return {
      t: g.timeElapsed, lim: g.timeLimit, s: [g.redScore, g.blueScore],
      b: [b.pos.x, b.pos.y, b.radius, color(b.color) || "#ffffff", b.speed.x, b.speed.y],
      p: jugadores().map((q) => [q.id, q.team.id, q.disc.pos.x, q.disc.pos.y, q.disc.radius,
        q.id === YO ? (misTeclas & 16 ? 1 : 0) : 0, q.avatar || "", q.disc.speed.x, q.disc.speed.y]),
      d: otros, ev, toque: ultimoToque, teclas: misTeclas,
      fin: terminado, ganador,
    };
  }

  return { cancha, paso, cuadro, cerrar: () => { try { sala.destroy?.(); } catch {} } };
}

module.exports = { crearPartido, YO };
