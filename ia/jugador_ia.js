// La IA que juega: decide las teclas de un jugador con la red de modelos/jugador_vN.json.
// Sirve en Node (partidos sin pantalla, salas) y en la app (modo Entrenar): no usa nada de Node.
//
//   const ia = crearJugadorIA(modelo, { nivel: 3 });   // nivel 1..5, o "max"
//   teclas = ia.decidir(cuadro, idJugador);            // cuadro = { b:[x,y,vx,vy], p:[[id,equipo,x,y,vx,vy], ...] }
//
// Lo que ve es exactamente lo mismo que fila_de() en dataset_juego.py (está probado en tests/paridad_ia).
(function (raiz) {
  const ARRIBA = 1, ABAJO = 2, IZQ = 4, DER = 8, PATEA = 16;

  // Qué cambia con la dificultad: cuánto tarda en reaccionar (cuadros), cuánto "duda" al elegir (temperatura),
  // cada cuánto se equivoca a propósito y cuánto le cuesta decidirse a patear.
  const NIVELES = {
    1: { demora: 24, temp: 2.2, error: 0.25, umbral: 0.75, cambia: 8 },
    2: { demora: 16, temp: 1.6, error: 0.15, umbral: 0.6, cambia: 6 },
    3: { demora: 10, temp: 1.2, error: 0.08, umbral: 0.5, cambia: 4 },
    4: { demora: 5, temp: 0.8, error: 0.03, umbral: 0.42, cambia: 3 },
    5: { demora: 2, temp: 0.5, error: 0.01, umbral: 0.38, cambia: 2 },
    max: { demora: 0, temp: 0, error: 0, umbral: 0.35, cambia: 1 }, // usa todo lo que aprendió, sin ayudas
  };

  // Lo que ve el jugador pid (mismo orden de columnas que COLUMNAS en dataset_juego.py)
  function fila(c, pid) {
    const yo = c.p.find((q) => q[0] === pid);
    if (!yo) return null;
    const [, eq, x, y, vx, vy] = yo;
    const [bx, by, bvx, bvy] = c.b;
    const s = eq === 2 ? -1 : 1;
    const X0 = x * s, VX0 = vx * s, BX = bx * s, BVX = bvx * s;
    const otros = c.p.filter((q) => q[0] !== pid).map((q) => [q[1] === eq, q[2] * s - X0, q[3] - y, q[4] * s, q[5]]);
    const d2 = (o) => o[1] * o[1] + o[2] * o[2];
    const porDist = (a, b) => d2(a) - d2(b);
    const riv = otros.filter((o) => !o[0]).sort(porDist).slice(0, 2);
    const com = otros.filter((o) => o[0]).sort(porDist).slice(0, 1);
    while (riv.length < 2) riv.push([false, 0, 0, 0, 0]);
    const f = [X0, y, VX0, vy, BX, by, BVX, bvy, BX - X0, by - y, Math.hypot(BX - X0, by - y), Math.hypot(bvx, bvy)];
    for (const r of riv) f.push(r[1], r[2], r[3], r[4]);
    f.push(com.length ? com[0][1] : 0, com.length ? com[0][2] : 0);
    f.push(c.p.length);
    return { f, espejo: s < 0 };
  }

  // Red de sklearn (MLPClassifier): capas ocultas con relu; la última, softmax (varias clases) o logística (sí/no)
  function red(capas, x) {
    let a = x;
    capas.forEach((c, i) => {
      const n = c.b.length, z = c.b.slice();
      for (let j = 0; j < a.length; j++) {
        const aj = a[j], Wj = c.W[j];
        if (aj !== 0) for (let k = 0; k < n; k++) z[k] += aj * Wj[k];
      }
      a = i < capas.length - 1 ? z.map((v) => (v > 0 ? v : 0)) : z;
    });
    if (a.length === 1) return [1 / (1 + Math.exp(-a[0]))];
    const m = Math.max(...a), e = a.map((v) => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0);
    return e.map((v) => v / s);
  }

  function probabilidades(modelo, f) {
    const x = f.map((v, i) => (v - modelo.media[i]) / modelo.desvio[i]);
    return { dir: red(modelo.direccion, x), patea: red(modelo.patea, x)[0] };
  }

  // dirección 0..8 (fila = vertical, columna = horizontal) → teclas de Haxball
  function teclasDe(dir, patea, espejo) {
    const dy = Math.floor(dir / 3) - 1;
    let dx = (dir % 3) - 1;
    if (espejo) dx = -dx;
    return (dy < 0 ? ARRIBA : 0) | (dy > 0 ? ABAJO : 0) | (dx < 0 ? IZQ : 0) | (dx > 0 ? DER : 0) | (patea ? PATEA : 0);
  }

  function crearJugadorIA(modelo, opciones = {}) {
    const cfg = { ...(NIVELES[opciones.nivel] || NIVELES[3]), ...(opciones.umbral ? { umbral: opciones.umbral } : {}), ...(opciones.cambia ? { cambia: opciones.cambia } : {}) };
    const azar = opciones.azar || Math.random;
    const memoria = []; // los últimos cuadros, para reaccionar con demora
    let ultima = 0, quedan = 0;

    function elegir(p, temp) {
      if (!temp) return p.indexOf(Math.max(...p));
      const w = p.map((v) => Math.pow(v, 1 / temp)), s = w.reduce((a, b) => a + b, 0);
      let r = azar() * s;
      for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return i;
      return w.length - 1;
    }

    return {
      nivel: opciones.nivel || 3,
      decidir(cuadro, pid) {
        memoria.push(cuadro);
        if (memoria.length > cfg.demora + 1) memoria.shift();
        if (quedan-- > 0) return ultima; // sostiene la tecla unos cuadros (los niveles bajos cambian menos seguido)
        quedan = cfg.cambia - 1;
        const visto = fila(memoria[0], pid) || fila(cuadro, pid);
        if (!visto) return (ultima = 0);
        const pr = probabilidades(modelo, visto.f);
        let dir = azar() < cfg.error ? Math.floor(azar() * 9) : elegir(pr.dir, cfg.temp);
        let patea = pr.patea >= cfg.umbral;
        // Saque: en las recs la gente espera quieta en el saque, así que la red aprendió a quedarse quieta (o irse) con la
        // pelota parada en el medio y nadie sacaba nunca. Si la pelota está quieta y soy el más cerca de mi equipo,
        // voy a buscarla (el que no saca no puede entrar al círculo, así que no molesta).
        const c = cuadro, yo = c.p.find((q) => q[0] === pid);
        if (yo && Math.hypot(c.b[2], c.b[3]) < 0.05) {
          const d = (q) => Math.hypot(c.b[0] - q[2], c.b[1] - q[3]);
          if (!c.p.some((q) => q[1] === yo[1] && q[0] !== pid && d(q) < d(yo))) {
            const s = yo[1] === 2 ? -1 : 1, dx = (c.b[0] - yo[2]) * s, dy = c.b[1] - yo[3];
            dir = (dy < -4 ? 0 : dy > 4 ? 2 : 1) * 3 + (dx < -4 ? 0 : dx > 4 ? 2 : 1);
            patea = d(yo) < 30;
            return (ultima = teclasDe(dir, patea, s < 0));
          }
        }
        return (ultima = teclasDe(dir, patea, visto.espejo));
      },
    };
  }

  // ===================== el cerebro táctico (fase 3) =====================
  // Juega por puestos según la formación, lee el tamaño de cualquier cancha y decide tirar, pasar, gambetear o
  // despejar. Sus números (PARAMS) los ajusta él solo jugando contra sí mismo (ajustar_ia.js).
  const PARAMS_BASE = {
    tiro: 380,        // desde qué distancia al arco rival tira (px; una patada llega a ~500 px como mucho)
    alinear: 0.80,    // qué tan alineado tiene que estar para patear (coseno)
    detras: 9,        // cuánto se pone detrás de la pelota antes de empujarla
    presion: 70,      // a qué distancia siente que lo apuran (para pasar o tirar antes)
    pase: 0.55,       // cuánto prefiere pasar (0 nunca, 1 siempre que haya alguien mejor)
    apoyo: 1,         // cuántos compañeros van a la pelota además del más cerca (0..2)
    adelanta: 0.35,   // cuánto se corre el equipo con la pelota (0 quieto en su puesto, 1 sigue la pelota)
    cierra: 0.55,     // sin la pelota, cuánto se mete entre la pelota y su arco
    arquero: 0.06,    // qué tan adelante del arco se para el arquero (fracción de la cancha)
    sale: 0.22,       // a qué fracción de la cancha sale el arquero a buscar la pelota
    previsor: 14,     // cuántos cuadros adelanta dónde va a estar la pelota
    despeje: 0.25,    // por debajo de esta fracción, despeja en vez de salir jugando
    angulo: 0.10,     // ángulo mínimo de arco que tiene que ver para tirar (radianes)
    fondo: 130,       // a cuánto de la línea de fondo deja de gambetear y tira el centro atrás
  };
  // Formaciones: x de -1 (tu arco) a 1 (arco rival), y de -1 a 1. Los puestos: arq, def, med, del.
  const FORMACIONES = {
    1: { "Solo": [["del", 0, 0]] },
    2: { "Arquero y 1": [["arq", -0.92, 0], ["del", 0.05, 0]], "Los dos arriba": [["def", -0.25, -0.35], ["del", 0.15, 0.35]] },
    3: { "1-1": [["arq", -0.92, 0], ["def", -0.45, 0], ["del", 0.3, 0]], "0-2": [["arq", -0.92, 0], ["del", 0.05, -0.4], ["del", 0.05, 0.4]],
      "Sin arquero": [["def", -0.5, 0], ["med", 0, -0.45], ["del", 0.3, 0.45]] },
    4: { "2-1": [["arq", -0.92, 0], ["def", -0.5, -0.35], ["def", -0.5, 0.35], ["del", 0.3, 0]],
      "1-2": [["arq", -0.92, 0], ["def", -0.5, 0], ["del", 0.2, -0.4], ["del", 0.2, 0.4]],
      "1-1-1": [["arq", -0.92, 0], ["def", -0.55, 0], ["med", -0.05, 0], ["del", 0.4, 0]] },
    5: { "2-1-1": [["arq", -0.92, 0], ["def", -0.55, -0.35], ["def", -0.55, 0.35], ["med", -0.05, 0], ["del", 0.4, 0]],
      "2-2": [["arq", -0.92, 0], ["def", -0.55, -0.35], ["def", -0.55, 0.35], ["del", 0.25, -0.4], ["del", 0.25, 0.4]],
      "1-2-1": [["arq", -0.92, 0], ["def", -0.6, 0], ["med", -0.1, -0.45], ["med", -0.1, 0.45], ["del", 0.4, 0]],
      "3-1": [["arq", -0.92, 0], ["def", -0.6, -0.5], ["def", -0.65, 0], ["def", -0.6, 0.5], ["del", 0.25, 0]] },
    6: { "2-2-1": [["arq", -0.92, 0], ["def", -0.6, -0.35], ["def", -0.6, 0.35], ["med", -0.15, -0.45], ["med", -0.15, 0.45], ["del", 0.4, 0]],
      "3-1-1": [["arq", -0.92, 0], ["def", -0.6, -0.5], ["def", -0.65, 0], ["def", -0.6, 0.5], ["med", -0.1, 0], ["del", 0.4, 0]],
      "2-1-2": [["arq", -0.92, 0], ["def", -0.6, -0.35], ["def", -0.6, 0.35], ["med", -0.15, 0], ["del", 0.35, -0.4], ["del", 0.35, 0.4]] },
    7: { "2-3-1": [["arq", -0.92, 0], ["def", -0.6, -0.35], ["def", -0.6, 0.35], ["med", -0.2, -0.55], ["med", -0.2, 0], ["med", -0.2, 0.55], ["del", 0.4, 0]],
      "3-2-1": [["arq", -0.92, 0], ["def", -0.6, -0.5], ["def", -0.65, 0], ["def", -0.6, 0.5], ["med", -0.15, -0.35], ["med", -0.15, 0.35], ["del", 0.4, 0]],
      "2-2-2": [["arq", -0.92, 0], ["def", -0.6, -0.35], ["def", -0.6, 0.35], ["med", -0.15, -0.4], ["med", -0.15, 0.4], ["del", 0.35, -0.3], ["del", 0.35, 0.3]] },
  };
  const NOMBRE_PUESTO = { arq: "Arquero", def: "Defensor", med: "Volante", del: "Delantero" };

  // Las medidas de la cancha que importan, sacadas del estadio de node-haxball
  function campoDe(st) {
    let arcoX = 0, arcoY = 0, arcoMedio = 0;
    for (const g of st.goals || []) {
      arcoX = Math.max(arcoX, Math.abs(g.p0.x), Math.abs(g.p1.x));
      arcoY = Math.max(arcoY, Math.abs(g.p0.y - g.p1.y) / 2);
    }
    let alto = Infinity;
    for (const pl of st.planes || []) if (Math.abs(pl.normal.y) > 0.9 && Math.abs(pl.dist) > 50) alto = Math.min(alto, Math.abs(pl.dist));
    if (!isFinite(alto)) alto = (st.height || 300) * 0.88;
    const pp = st.playerPhysics || {}, bp = st.ballPhysics || {};
    return { arcoX: arcoX || st.width * 0.88, arcoY: arcoY || 80, arcoMedio, alto,
      rJug: pp.radius || 15, rPel: bp.radius || 6.25, fuerza: pp.kickStrength || 5 };
  }

  // los números ajustados que van según cuántos hay por equipo (1 y 2 se juegan muy distinto)
  function paramsPara(modelo, n) {
    if (!modelo) return undefined;
    if (n <= 2 && modelo.pocos) return modelo.pocos;
    if (n <= 4 && modelo.medio) return modelo.medio;
    return modelo.params || undefined;
  }

  function crearCerebro(opciones = {}) {
    const P = { ...PARAMS_BASE, ...(opciones.params || {}) };
    const cfg = NIVELES[opciones.nivel] || NIVELES.max;
    const azar = opciones.azar || Math.random;
    const campo = opciones.campo || { arcoX: 951, arcoY: 90, alto: 456, rJug: 15, rPel: 6.4, fuerza: 5 };
    const puestos = opciones.puestos || new Map(); // pid -> [rol, x, y]
    const memoria = [];
    let ultima = 0, quedan = 0;
    const L = campo.arcoX, H = campo.alto, alcance = campo.rJug + campo.rPel + 3.5;
    const prever = (b, t) => { const k = (1 - Math.pow(0.99, t)) / 0.01; return [b[0] + b[2] * k, b[1] + b[3] * k]; };
    const clamp = (v, a, z) => (v < a ? a : v > z ? z : v);

    // teclas para ir hacia (tx, ty) en coordenadas "atacando para +x", frenando al llegar
    function irA(yo, tx, ty, llegar = 18) {
      const dx = tx - yo.x, dy = ty - yo.y, d = Math.hypot(dx, dy);
      const vmax = 2.6, v = d < llegar ? (vmax * d) / llegar : vmax;
      const ax = (d > 0.01 ? (dx / d) * v : 0) - yo.vx, ay = (d > 0.01 ? (dy / d) * v : 0) - yo.vy;
      const m = Math.hypot(ax, ay);
      if (m < 0.08) return [0, 0];
      return [Math.abs(ax) > m * 0.38 ? Math.sign(ax) : 0, Math.abs(ay) > m * 0.38 ? Math.sign(ay) : 0];
    }

    function decidirCerebro(c, pid) {
      const crudo = c.p.find((q) => q[0] === pid);
      if (!crudo) return 0;
      const eq = crudo[1], s = eq === 2 ? -1 : 1;
      const loc = (q) => ({ id: q[0], eq: q[1], x: q[2] * s, y: q[3], vx: q[4] * s, vy: q[5] });
      const yo = loc(crudo);
      const b = [c.b[0] * s, c.b[1], c.b[2] * s, c.b[3]];
      const mios = c.p.filter((q) => q[1] === eq).map(loc), suyos = c.p.filter((q) => q[1] !== eq).map(loc);
      const dist = (a, x, y) => Math.hypot(a.x - x, a.y - y);
      const pel = prever(b, P.previsor);
      // quién llega primero a la pelota (en cuadros, más o menos)
      const llega = (q) => dist(q, pel[0], pel[1]) / 2.4;
      const ordenMios = mios.slice().sort((a, z) => llega(a) - llega(z));
      const miRango = ordenMios.findIndex((q) => q.id === pid);
      const rivalMasCerca = suyos.reduce((m, q) => Math.min(m, llega(q)), Infinity);
      const tenemos = llega(ordenMios[0]) < rivalMasCerca - 4;
      const puesto = puestos.get(pid) || ["del", 0, 0];
      const rol = puesto[0];
      const fx = (b[0] + L) / (2 * L); // 0 = mi arco, 1 = el rival
      const dB = dist(yo, b[0], b[1]);
      let mx = 0, my = 0, patea = false;

      const vaALaPelota = miRango === 0 || (miRango <= Math.round(P.apoyo) && !tenemos && rol !== "arq")
        || (rol === "arq" && fx < P.sale && miRango <= 1);
      if (vaALaPelota) {
        // ¿hacia dónde la quiero mandar?
        let ax = L + 30, ay = 0, quiero = "avanzar";
        const presionado = suyos.some((q) => dist(q, b[0], b[1]) < P.presion);
        const ang = Math.abs(Math.atan2(campo.arcoY - pel[1], L - pel[0]) - Math.atan2(-campo.arcoY - pel[1], L - pel[0]));
        if (pel[0] > L - P.fondo && Math.abs(pel[1]) > campo.arcoY * 1.1 && ang < P.angulo * 2.5) {
          // en el fondo, sin ángulo: centro atrás
          ax = L - 260; ay = -Math.sign(pel[1]) * 40; quiero = "centro";
        } else if (Math.hypot(L - pel[0], pel[1]) <= P.tiro && ang >= P.angulo) {
          // tiro: al palo más lejos del rival más cerca del arco
          const guarda = suyos.slice().sort((a, z) => dist(a, L, 0) - dist(z, L, 0))[0];
          const palo = campo.arcoY * 0.6;
          ay = guarda ? (guarda.y > 0 ? -palo : palo) : 0;
          ax = L + 20; quiero = "tirar";
        } else if (fx < P.despeje && presionado) {
          ax = b[0] + 400; ay = b[1] > 0 ? H * 0.9 : -H * 0.9; quiero = "despejar";
        } else if (presionado || azar() < 0.02) {
          // pase: a un compañero más adelantado y sin rivales en el camino
          let mejor = null, valor = -Infinity;
          for (const q of mios) {
            if (q.id === pid) continue;
            const adelante = q.x - b[0];
            if (adelante < -60 || dist(q, b[0], b[1]) > 480) continue;
            const libre = suyos.every((r) => {
              const tx = q.x - b[0], ty = q.y - b[1], t = clamp(((r.x - b[0]) * tx + (r.y - b[1]) * ty) / (tx * tx + ty * ty || 1), 0, 1);
              return Math.hypot(b[0] + tx * t - r.x, b[1] + ty * t - r.y) > 28;
            });
            const v = adelante * 0.6 - dist(q, b[0], b[1]) * 0.2 + (libre ? 200 : -400);
            if (v > valor) { valor = v; mejor = q; }
          }
          if (mejor && valor > 120 * (1 - P.pase)) { ax = mejor.x + mejor.vx * 10; ay = mejor.y + mejor.vy * 10; quiero = "pasar"; }
        }
        // ponerse detrás de la pelota mirando hacia (ax, ay)
        const ux0 = ax - pel[0], uy0 = ay - pel[1], un = Math.hypot(ux0, uy0) || 1, ux = ux0 / un, uy = uy0 / un;
        const atras = campo.rJug + campo.rPel + P.detras;
        const px = pel[0] - ux * atras, py = pel[1] - uy * atras;
        // ¿estoy del lado correcto? (detrás de la pelota respecto al objetivo)
        const rel = ((yo.x - b[0]) * ux + (yo.y - b[1]) * uy) / (dB || 1);
        let tx = px, ty = py;
        if (rel > -0.2 && dB < atras + 40) {
          // estoy adelante de la pelota: la rodeo por el costado
          const lado = (yo.x - b[0]) * -uy + (yo.y - b[1]) * ux > 0 ? 1 : -1;
          tx = b[0] - ux * atras * 0.6 + -uy * lado * (atras + 6);
          ty = b[1] - uy * atras * 0.6 + ux * lado * (atras + 6);
        } else if (dist(yo, px, py) < 14 || (rel < -0.6 && dB < atras + 12)) {
          // alineado: empujo hacia el objetivo
          tx = b[0] + ux * 40; ty = b[1] + uy * 40;
        }
        [mx, my] = irA(yo, tx, ty, 6);
        const alineado = (((b[0] - yo.x) * ux + (b[1] - yo.y) * uy) / (dB || 1)) > P.alinear;
        if (dB < alcance + 2 && alineado && quiero !== "avanzar") patea = true;
        // si un rival está por sacármela y estoy más o menos alineado hacia adelante, la saco igual
        if (dB < alcance + 1 && rivalMasCerca < 8 && ((b[0] - yo.x) / (dB || 1)) > 0.2) patea = true;
      } else if (rol === "arq") {
        const x = -L + 2 * L * P.arquero;
        const yb = clamp(b[1] * 0.5 + b[3] * 8, -campo.arcoY * 0.8, campo.arcoY * 0.8);
        [mx, my] = irA(yo, x, yb, 20);
        if (dB < alcance + 1) patea = true;
      } else {
        // sin la pelota: mi puesto corrido con la pelota, y si no la tenemos, cerrando hacia mi arco
        let tx = puesto[1] * L + (b[0] - puesto[1] * L) * P.adelanta * (tenemos ? 1 : 0.6);
        let ty = puesto[2] * H * 0.8 + (b[1] - puesto[2] * H * 0.8) * 0.3;
        if (!tenemos && (rol === "def" || rol === "med")) {
          const k = rol === "def" ? P.cierra : P.cierra * 0.6;
          const gx = -L, gy = 0;
          const cx = b[0] + (gx - b[0]) * 0.35, cy = b[1] + (gy - b[1]) * 0.35;
          tx = tx * (1 - k) + cx * k; ty = ty * (1 - k) + cy * k;
        }
        if (tenemos && rol === "del") tx = Math.max(tx, b[0] + 60);
        [mx, my] = irA(yo, clamp(tx, -L + 20, L - 20), clamp(ty, -H + 15, H - 15), 30);
        if (dB < alcance && b[0] > yo.x) patea = true;
      }
      return (my < 0 ? ARRIBA : 0) | (my > 0 ? ABAJO : 0) | ((mx * s) < 0 ? IZQ : 0) | ((mx * s) > 0 ? DER : 0) | (patea ? PATEA : 0);
    }

    return {
      nivel: opciones.nivel || "max",
      decidir(cuadro, pid) {
        memoria.push(cuadro);
        if (memoria.length > cfg.demora + 1) memoria.shift();
        if (quedan-- > 0) return ultima;
        quedan = Math.max(0, Math.round(cfg.cambia / 2) - 1);
        let t = decidirCerebro(memoria[0], pid);
        if (cfg.error && azar() < cfg.error) t = (t & PATEA) | [0, 1, 2, 4, 8, 5, 6, 9, 10][Math.floor(azar() * 9)];
        if (cfg.temp && azar() < cfg.temp * 0.04) t &= ~PATEA;
        return (ultima = t);
      },
    };
  }

  // El cuadro que necesita decidir() armado desde el estado de node-haxball (sala, sandbox o rec)
  function cuadroDe(sala) {
    const g = sala.gameState;
    if (!g) return null;
    const b = g.physicsState.discs[0];
    const p = [];
    for (const q of sala.state.players) {
      if (!q.disc || !q.team || !q.team.id) continue;
      p.push([q.id, q.team.id, q.disc.pos.x, q.disc.pos.y, q.disc.speed.x, q.disc.speed.y]);
    }
    return { b: [b.pos.x, b.pos.y, b.speed.x, b.speed.y], p };
  }

  const exportar = { crearJugadorIA, crearCerebro, paramsPara, campoDe, cuadroDe, fila, probabilidades, teclasDe, NIVELES, PARAMS_BASE, FORMACIONES, NOMBRE_PUESTO };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.JugadorIA = exportar;
})(typeof self !== "undefined" ? self : this);
