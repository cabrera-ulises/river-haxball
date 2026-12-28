// Script de host de River Camp #5. River Haxball lo carga adentro de la página headless oficial de Haxball
// (https://www.haxball.com/headless) después de que la página define HBInit. El captcha lo pasa una persona.
// Modos: "ofis" y "amis" (equipos bloqueados, camiseta de River), "trains" (arma equipos por posición), "gana" (gana
// sigue: el que pierde sale y entran los que esperan) y "sin" (una sala común, sin nada). En todos menos "sin" se graba
// la rec y se anuncian los goles. Comandos comunes de las salas: !bb/!nv, !afk, !t (equipo), !dc, !swap, !rr, !p, !mute.
// No toca la física ni nada del juego: sólo maneja la sala (equipos, camisetas, mensajes y la rec).
/* exported riverCampHost */
function riverCampHost(cfg) {
  "use strict";
  const ROJO = 1, AZUL = 2;
  const BLANCO = 0xFFFFFF, ROJO_RIVER = 0xE30613, GRIS = 0xB8BCC4, VERDE = 0x5BD38A;
  const METROS_POR_UNIDAD = 0.0434;  // la misma escala que el analizador del bot (cancha de x7 = 105 m)
  const ASISTENCIA_MS = 8000;
  const GRABACION_MAX_MS = 100 * 60 * 1000;  // se corta sola a los 100 minutos (si no, la memoria crece sin parar)
  const modo = ["ofis", "amis", "trains", "gana", "sin"].includes(cfg.modo) ? cfg.modo : "sin";
  const conScript = modo !== "sin";

  const enviar = (evento) => { try { if (window.riverHost) window.riverHost.enviar(evento); } catch (e) { /* la app se fue */ } };
  const room = HBInit({
    roomName: String(cfg.nombre || "River Camp #5").slice(0, 60),
    maxPlayers: Math.max(2, Math.min(30, cfg.maxJugadores || 16)),
    public: !!cfg.publica,
    password: cfg.clave || null,
    noPlayer: true,
  });
  const decir = (texto, a, color, estilo, sonido) =>
    room.sendAnnouncement(texto, a == null ? null : a, color == null ? BLANCO : color, estilo || "normal", sonido == null ? 0 : sonido);

  // ---------- camisetas ----------
  const CAMISETA_RIVER = [60, 0x000000, [0xFFFFFF, ROJO_RIVER, 0xFFFFFF]];  // blanca con la banda roja cruzada
  const CAMISETA_BASE = { [ROJO]: [0, 0xFFFFFF, [0xE56E56]], [AZUL]: [0, 0xFFFFFF, [0x5689E5]] };  // las de siempre
  let ladoRiver = cfg.riverEs === "azul" ? AZUL : ROJO;
  function camisetas() {
    if (modo !== "ofis" && modo !== "amis") return;
    room.setTeamColors(ladoRiver, ...CAMISETA_RIVER);
    const otro = ladoRiver === ROJO ? AZUL : ROJO;
    room.setTeamColors(otro, ...CAMISETA_BASE[otro]);
  }

  // ---------- la rec ----------
  let grabando = false, grabandoDesde = 0;
  function arrancarRec() {
    if (!conScript || grabando) return;
    room.startRecording();
    grabando = true;
    grabandoDesde = Date.now();
  }
  function cortarRec() {
    if (!grabando) return false;
    grabando = false;
    const datos = room.stopRecording();  // siempre se corta: si no, la memoria crece sin parar
    if (datos && datos.length > 200) enviar({ tipo: "rec", datos, modo });
    return true;
  }
  window.riverCerrar = () => cortarRec();  // la app lo llama antes de cerrar la sala

  // ---------- quién tocó la pelota (para el gol, la asistencia y la posesión) ----------
  let toques = [], posesion = { [ROJO]: 0, [AZUL]: 0 }, velocidades = {};
  const enCancha = () => room.getPlayerList().filter((p) => p.team === ROJO || p.team === AZUL);
  function tocar(p) {
    if (p.team !== ROJO && p.team !== AZUL) return;  // los que esperan afuera no juegan
    const u = toques[toques.length - 1];
    if (u && u.id === p.id) { u.t = Date.now(); return; }
    toques.push({ id: p.id, nombre: p.name, equipo: p.team, t: Date.now() });
    if (toques.length > 8) toques.shift();
  }

  // ---------- trains: equipos por posición ----------
  const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const plantel = (cfg.plantel || []).map((j) => ({ clave: normal(j.nombre), posiciones: j.posiciones || [] })).filter((j) => j.clave);
  function posicionesDe(nick) {
    const n = normal(nick);
    if (!n) return [];
    const j = plantel.find((x) => x.clave === n) || plantel.find((x) => n.length >= 3 && x.clave.length >= 3 && (x.clave.includes(n) || n.includes(x.clave)));
    return j ? j.posiciones : [];
  }
  const LINEA = { DFC: 0, LAT: 0, MC: 1, MCO: 1, EXT: 2, DC: 2 };
  const lineaDe = (pos) => { const p = pos.find((x) => x !== "GK"); return p in LINEA ? LINEA[p] : 3; };
  const afk = new Set();
  function armar(quien) {
    const porEquipo = Math.max(1, Math.min(8, cfg.porEquipo || 5));
    const lista = room.getPlayerList().filter((p) => !afk.has(p.id)).map((p) => ({ p, pos: posicionesDe(p.name) }));
    if (lista.length < 2) return decir("Hacen falta al menos 2 jugadores (que no estén !afk).", quien, GRIS);
    const equipos = { [ROJO]: [], [AZUL]: [] }, usados = new Set();
    // un arquero en cada equipo: primero los que sólo atajan
    lista.filter((x) => x.pos.includes("GK")).sort((a, b) => a.pos.length - b.pos.length).slice(0, 2)
      .forEach((x, i) => { equipos[i === 0 ? ROJO : AZUL].push(x); usados.add(x.p.id); });
    // el resto por línea (defensores, medios, delanteros, sin posición) y alternando: quedan parejos en cada línea
    const resto = lista.filter((x) => !usados.has(x.p.id)).map((x) => ({ ...x, azar: Math.random() }))
      .sort((a, b) => lineaDe(a.pos) - lineaDe(b.pos) || a.azar - b.azar);
    const afuera = [];
    for (const x of resto) {
      const t = equipos[ROJO].length <= equipos[AZUL].length ? ROJO : AZUL;
      if (equipos[t].length >= porEquipo) afuera.push(x); else equipos[t].push(x);
    }
    if (room.getScores()) room.stopGame();
    for (const t of [ROJO, AZUL]) for (const x of equipos[t]) room.setPlayerTeam(x.p.id, t);
    for (const x of afuera) room.setPlayerTeam(x.p.id, 0);
    for (const id of afk) room.setPlayerTeam(id, 0);
    const nombres = (t) => equipos[t].map((x) => (x.pos.includes("GK") && equipos[t][0] === x ? "🧤 " : "") + x.p.name).join(", ") || "nadie";
    decir("⚖️ Equipos armados por posición", null, ROJO_RIVER, "bold", 1);
    decir(`🔴 ${nombres(ROJO)}`, null, 0xFF8A8A);
    decir(`🔵 ${nombres(AZUL)}`, null, 0x8AB4FF);
    if (afuera.length) decir(`Esperan: ${afuera.map((x) => x.p.name).join(", ")}`, null, GRIS);
  }

  // ---------- gana sigue: el que pierde sale al final de la cola y entran los que esperan ----------
  const cola = [];  // ids de los que esperan, en orden de llegada (los afk no cuentan)
  const porEquipoGana = Math.max(1, Math.min(8, cfg.porEquipo || 3));
  const enCola = (id) => { if (!cola.includes(id)) cola.push(id); };
  function completar(arrancar) {
    if (modo !== "gana") return;
    const lista = room.getPlayerList();
    for (const p of lista) if (p.team === 0 && !afk.has(p.id)) enCola(p.id);
    for (let i = cola.length - 1; i >= 0; i--) if (!lista.some((p) => p.id === cola[i] && p.team === 0 && !afk.has(p.id))) cola.splice(i, 1);
    for (const t of [ROJO, AZUL]) {
      while (lista.filter((p) => p.team === t).length < porEquipoGana && cola.length) {
        const id = cola.shift(); room.setPlayerTeam(id, t);
        const q = lista.find((p) => p.id === id); if (q) q.team = t;
      }
    }
    const listos = [ROJO, AZUL].every((t) => lista.filter((p) => p.team === t).length >= Math.min(porEquipoGana, 1));
    if (arrancar && listos && !room.getScores()) room.startGame();
  }

  // ---------- comandos ----------
  const silenciados = new Set();
  const AYUDA = {
    todos: "!bb o !nv (salir) · !afk · !t mensaje (a tu equipo) · !poss · !dc · !ayuda",
    trains: "",
    admin: { ofis: "Admin: !river rojo|azul · !rec · !swap · !rr · !p · !mute nick · !unmute nick · !clearbans",
             amis: "Admin: !river rojo|azul · !rec · !swap · !rr · !p · !mute nick · !unmute nick · !clearbans",
             trains: "Admin: !armar (equipos por posición) · !rec · !swap · !rr · !p · !mute nick · !clearbans",
             gana: "Admin: !rec · !swap · !rr · !p · !mute nick · !unmute nick · !clearbans",
             sin: "Admin: !swap · !rr · !p · !mute nick · !unmute nick · !clearbans" },
  };
  const NOMBRE_MODO = { ofis: "Ofis", amis: "Amis", trains: "Trains", gana: "Gana sigue", sin: "sin script" };
  const buscar = (nick) => { const n = normal(nick); return room.getPlayerList().find((x) => normal(x.name) === n) || room.getPlayerList().find((x) => n && normal(x.name).includes(n)); };
  function comando(p, texto) {
    const [orden, ...resto] = texto.slice(1).trim().split(/\s+/);
    const arg = resto.join(" ");
    const o = (orden || "").toLowerCase();
    const soloAdmin = () => { if (!p.admin) decir("Ese comando es sólo para el admin.", p.id, GRIS); return !p.admin; };
    if (["ayuda", "help", "comandos", "h"].includes(o)) {
      decir(modo === "sin" ? "Comandos de la sala" : `Sala de River Camp, modo ${NOMBRE_MODO[modo]}`, p.id, ROJO_RIVER, "bold");
      decir(AYUDA.todos, p.id, GRIS);
      if (p.admin && AYUDA.admin[modo]) decir(AYUDA.admin[modo], p.id, GRIS);
    } else if (o === "admin") {
      if (cfg.claveAdmin && arg === String(cfg.claveAdmin)) { room.setPlayerAdmin(p.id, true); decir("Ya sos admin.", p.id, VERDE); }
      else decir("Clave incorrecta.", p.id, GRIS);
    } else if (["bb", "nv", "cya", "gn", "chau", "nosvemos", "bye"].includes(o)) {
      room.kickPlayer(p.id, "¡Nos vemos! ⚪🔴", false);
    } else if (o === "afk") {
      if (afk.has(p.id)) { afk.delete(p.id); decir(`${p.name} volvió.`, null, GRIS); if (modo === "gana") { enCola(p.id); completar(true); } }
      else {
        afk.add(p.id); const estaba = p.team; room.setPlayerTeam(p.id, 0);
        const i = cola.indexOf(p.id); if (i >= 0) cola.splice(i, 1);
        decir(`${p.name} está afk${modo === "gana" ? ": no entra en la cola hasta que escriba !afk de nuevo" : ""}.`, null, GRIS);
        if (modo === "gana" && estaba) completar(false);
      }
    } else if (o === "t" || o === "team" || o === "equipo") {
      if (!arg) return decir("Usá !t mensaje (lo ve sólo tu equipo).", p.id, GRIS);
      const color = p.team === ROJO ? 0xFF8A8A : p.team === AZUL ? 0x8AB4FF : GRIS;
      for (const x of room.getPlayerList()) if (x.team === p.team) decir(`[equipo] ${p.name}: ${arg}`, x.id, color, "bold");
    } else if (o === "dc" || o === "discord") {
      decir(cfg.discord ? `Discord del club: ${cfg.discord}` : "Pedile el Discord del club a un admin.", p.id, VERDE);
    } else if (o === "poss") {
      const total = posesion[ROJO] + posesion[AZUL];
      if (!total) return decir("Todavía no hay posesión para mostrar.", p.id, GRIS);
      const r = Math.round((100 * posesion[ROJO]) / total);
      decir(`⚽ Posesión: 🔴 ${r}% · ${100 - r}% 🔵`, null, BLANCO);
    } else if (o === "armar" && modo === "trains") {
      if (!soloAdmin()) armar(p.id);
    } else if (o === "river" && (modo === "ofis" || modo === "amis")) {
      if (soloAdmin()) return;
      const lado = /^az/i.test(arg) ? AZUL : /^ro/i.test(arg) ? ROJO : null;
      if (!lado) return decir("Usá !river rojo o !river azul.", p.id, GRIS);
      ladoRiver = lado;
      camisetas();
      decir(`⚪🔴 River juega de ${lado === ROJO ? "rojo" : "azul"}.`, null, ROJO_RIVER, "bold");
    } else if (o === "rec" && conScript) {
      if (soloAdmin()) return;
      const habia = cortarRec();
      if (room.getScores()) arrancarRec();
      decir(habia ? "💾 Rec guardada en la PC del host." : "No había nada grabándose.", p.id, habia ? VERDE : GRIS);
    } else if (o === "swap") {
      if (soloAdmin()) return;
      const enJuego = !!room.getScores(); if (enJuego) room.stopGame();
      for (const x of room.getPlayerList()) if (x.team) room.setPlayerTeam(x.id, x.team === ROJO ? AZUL : ROJO);
      decir("🔄 Se cambiaron los equipos.", null, GRIS); if (enJuego) room.startGame();
    } else if (o === "rr" || o === "restart") {
      if (soloAdmin()) return;
      room.stopGame(); room.startGame(); decir("🔁 Partido reiniciado.", null, GRIS);
    } else if (o === "p" || o === "pausa" || o === "pause") {
      if (soloAdmin()) return;
      const s = room.getScores(); if (!s) return decir("No hay partido en juego.", p.id, GRIS);
      pausado = !pausado; room.pauseGame(pausado);
    } else if (o === "mute" || o === "unmute") {
      if (soloAdmin()) return;
      const x = buscar(arg); if (!x) return decir("No encontré a ese jugador.", p.id, GRIS);
      if (o === "mute") { silenciados.add(x.id); decir(`🔇 ${x.name} no puede escribir.`, null, GRIS); }
      else { silenciados.delete(x.id); decir(`🔊 ${x.name} puede escribir de nuevo.`, null, GRIS); }
    } else if (o === "clearbans") {
      if (soloAdmin()) return;
      room.clearBans(); decir("Se sacaron todos los bans.", p.id, VERDE);
    } else {
      decir("No conozco ese comando. Escribí !ayuda.", p.id, GRIS);
    }
  }
  let pausado = false;

  // ---------- eventos de la sala ----------
  const contar = () => enviar({ tipo: "jugadores", cantidad: room.getPlayerList().length });
  room.onRoomLink = (link) => { enviar({ tipo: "link", link }); camisetas(); };
  room.onPlayerJoin = (p) => {
    contar();
    if (cfg.adminPrimero !== false && !room.getPlayerList().some((x) => x.admin && x.id !== p.id)) room.setPlayerAdmin(p.id, true);
    decir(`⚪🔴 Bienvenido a la sala de River Camp #5 · modo ${NOMBRE_MODO[modo]}. Escribí !ayuda.`, p.id, ROJO_RIVER, "bold");
    if (modo === "gana") { enCola(p.id); completar(true); if (p.team === 0) decir(`Estás en la cola: te toca después de ${Math.max(0, cola.indexOf(p.id))} jugador(es). !afk si no querés entrar.`, p.id, GRIS); }
  };
  room.onPlayerLeave = (p) => {
    afk.delete(p.id); silenciados.delete(p.id); const i = cola.indexOf(p.id); if (i >= 0) cola.splice(i, 1);
    contar(); if (modo === "gana" && p.team) completar(false); // entra el siguiente de la cola
  };
  room.onPlayerChat = (p, texto) => {
    if (!texto.startsWith("!")) { if (silenciados.has(p.id)) { decir("Estás silenciado.", p.id, GRIS); return false; } return true; }
    try { comando(p, texto); } catch (e) { decir("Ese comando falló.", p.id, GRIS); }
    return false;  // los comandos no se muestran en el chat
  };
  if (!conScript) return;  // sin script: sala común

  if (modo === "ofis" || modo === "amis") room.setTeamsLock(true);
  if (modo === "trains" || modo === "gana") { room.setScoreLimit(cfg.goles || 3); room.setTimeLimit(cfg.minutos || 3); }
  if (modo === "gana") {
    // el que pierde sale al final de la cola; el que gana se queda y entran los que esperan
    room.onTeamVictory = (sc) => {
      const perdedor = sc.red > sc.blue ? AZUL : ROJO;
      const ganador = perdedor === ROJO ? AZUL : ROJO;
      decir(`🏆 Ganó ${ganador === ROJO ? "Rojo" : "Azul"} y sigue. Entran los que esperaban.`, null, ganador === ROJO ? 0xFF8A8A : 0x8AB4FF, "bold");
      setTimeout(() => {
        room.stopGame();
        for (const x of room.getPlayerList()) if (x.team === perdedor) { room.setPlayerTeam(x.id, 0); if (!afk.has(x.id)) enCola(x.id); }
        completar(true);
      }, 2500);
    };
  }
  room.onGameStart = () => { arrancarRec(); toques = []; posesion = { [ROJO]: 0, [AZUL]: 0 }; velocidades = {}; };
  room.onPositionsReset = () => { toques = []; pararTitila(); };
  room.onPlayerBallKick = (p) => {
    tocar(p);
    const b = room.getDiscProperties(0);
    if (b) velocidades[p.id] = { v: Math.hypot(b.xspeed, b.yspeed), t: Date.now() };
  };
  room.onGameTick = () => {
    const b = room.getDiscProperties(0);
    if (!b) return;
    for (const p of enCancha()) {
      const d = room.getPlayerDiscProperties(p.id);
      if (d && Math.hypot(d.x - b.x, d.y - b.y) <= d.radius + b.radius + 0.1) tocar(p);
    }
    const u = toques[toques.length - 1];
    if (u) posesion[u.equipo] += 1;
    if (grabando && Date.now() - grabandoDesde > GRABACION_MAX_MS) { cortarRec(); arrancarRec(); }
  };
  // ---------- gol de River: la pelota titila blanca y roja durante el festejo ----------
  // River es el equipo elegido en Ofis/Amis; en los otros modos, el que tiene más jugadores del plantel (por el nick)
  function equipoRiver() {
    if (modo === "ofis" || modo === "amis") return ladoRiver;
    const del = (t) => enCancha().filter((p) => p.team === t && posicionesDe(p.name).length).length;
    const r = del(ROJO), a = del(AZUL);
    return r > a ? ROJO : a > r ? AZUL : null;
  }
  let titila = null, colorPelota = null;
  function festejoRiver() {
    const b = room.getDiscProperties(0);
    if (!b) return;
    if (colorPelota == null) colorPelota = b.color;
    let n = 0; clearInterval(titila);
    titila = setInterval(() => {
      room.setDiscProperties(0, { color: n++ % 2 ? ROJO_RIVER : BLANCO });
      if (n > 22) pararTitila();
    }, 140);
  }
  function pararTitila() {
    clearInterval(titila); titila = null;
    if (colorPelota != null) { room.setDiscProperties(0, { color: colorPelota }); colorPelota = null; }
  }
  room.onTeamGoal = (equipo) => {
    if (equipo === equipoRiver()) festejoRiver();
    const u = toques[toques.length - 1];
    if (!u) return;
    let texto;
    if (u.equipo !== equipo) {
      texto = `⚽ Gol en contra de ${u.nombre}`;
    } else {
      const pase = [...toques].reverse().slice(1).find((t) => t.equipo === equipo && t.id !== u.id && u.t - t.t <= ASISTENCIA_MS);
      const pateo = velocidades[u.id], reciente = pateo && Date.now() - pateo.t < 3000;  // si entró de rebote, sin km/h
      const kmh = reciente ? Math.round(pateo.v * 60 * METROS_POR_UNIDAD * 3.6) : null;
      texto = `⚽ GOL de ${u.nombre}${pase ? ` · asistencia de ${pase.nombre}` : ""}${kmh ? ` · ${kmh} km/h` : ""}`;
    }
    decir(texto, null, equipo === ROJO ? 0xFF8A8A : 0x8AB4FF, "bold", 2);
    toques = [];
  };
  room.onGameStop = () => { toques = []; pararTitila(); };
}
