// La IA que juega: decide las teclas de un jugador con la red de modelos/jugador_vN.json.
// Sirve en Node (partidos sin pantalla, salas) y en la app (modo Entrenar): no usa nada de Node.
//
//   const ia = crearJugadorIA(modelo, { nivel: 3 });   // nivel 1..5, o "max"
//   teclas = ia.decidir(cuadro, idJugador);            // cuadro = { b:[x,y,vx,vy], p:[[id,equipo,x,y,vx,vy], ...] }
//
// Lo que ve es exactamente lo mismo que fila_de() en dataset_juego.py (está probado en tests/paridad_ia).
(function (raiz) {
  const Mente = typeof module !== "undefined" && module.exports ? require("./mente_ia") : raiz.MenteIA;
  const ARRIBA = 1, ABAJO = 2, IZQ = 4, DER = 8, PATEA = 16;
  // Math.hypot es varias veces más lenta y acá se llama miles de veces por segundo
  const hypot = (x, y) => Math.sqrt(x * x + y * y);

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
    const f = [X0, y, VX0, vy, BX, by, BVX, bvy, BX - X0, by - y, hypot(BX - X0, by - y), hypot(bvx, bvy)];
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
        if (yo && hypot(c.b[2], c.b[3]) < 0.05) {
          const d = (q) => hypot(c.b[0] - q[2], c.b[1] - q[3]);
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
    saqueMedio: 0.5,  // en el saque: qué tan seguido saca un volante para que pique el delantero (si no, saca el 9 y la tiene)
    saqueEspera: 40,  // cuántos cuadros espera a que se acomoden antes de sacar
    saqueAtras: 0.5,  // cuando saca el 9: qué tan seguido la toca para atrás (si no, sale llevándola)
    muestra: 1,       // cuánto se mueve para mostrarse libre para el pase (0 = se queda en su lugar)
    rota: 1,          // cuánto rotan los puestos (0 = cada uno fijo en el suyo, 1 = el que esté más cerca cubre)
    palo: 0,          // a qué palo tira: -1 primer palo (el del lado de la pelota), 1 segundo palo, 0 el que deja libre el arquero
    fino: 0.7,        // cuánto afinan la puntería del pase antes de patear (si nadie los apura)
    salir: 0.5,       // en el propio tercio y apurados: cuánto intentan salir jugando (con pase seguro) en vez de despejar
    apunta: 1,        // 1 = apunta a donde va a estar la pelota al patearla (pases más precisos)
    revienta: 0,      // apurado y sin pase: cuánto la sacan para adelante igual en vez de protegerla
    cerca: 0.75,      // con la pelota nuestra, cuánto se acerca a mostrarse el compañero más cerca del que la lleva
    tiroXg: 1,        // 1 = tira según la chance de gol; 0 = la regla simple de antes (distancia y ángulo); en el medio, las dos
    directo: 0,       // al llevarla: 0 = hacia el espacio libre; 1 = derecho al arco como antes
    tiroUmbral: 0.035,
    reaccion: 6,      // cuántos cuadros tarda en reaccionar el que ataja/corta (para calcular la chance de gol) // chance de gol mínima para patear al arco (0–1)
    mano: -99,        // solo contra el arquero: la lleva y define al palo libre cuando le gana por este margen en px (-99 = no)
    menteCon: 0,      // 1: con la pelota decide con su mente (mente_ia.js): imagina cada opción y elige
    menteSin: 0,      // 1: sin la pelota se desmarca, se muestra o pica por su cuenta
    menteArq: 0,      // 1: el arquero sale, y se adelanta a marcar al último de ellos
    menteTiro: -5,    // con mente: margen (px) desde el que deja de pensar y tira
    riesgo: 1,        // cuánto le duele perderla (más alto, más seguro juega)
    empuje: 0.12,     // cuánto vale avanzar en la cancha
    peligro: 0.25,    // cuánto le escapa a jugar cerca de su propio arco
    valArco: 0.5,     // cuánto vale llegar cerca del arco de ellos
    valLejos: 0.36,   // desde qué tan lejos ya vale (parte de la cancha)
    reflejo: 7,       // cuántos cuadros cree que tarda un rival en reaccionar a su patada
    costado: 0,       // por qué costado atacan (-1 a 1); lo usa «Ensayar al rival»
    cuida: 0,         // qué costado cuidan más sin la pelota (-1 a 1); lo mueve adaptar.js según por dónde atacás
    duda: 5,          // cuánto desconfía de los pases justos
    solo: 0.45,       // cuánto le importa recibir solo
    vista: 42,        // cuántos cuadros mira adelante cuando piensa en llevarla
    soga: 1,          // cuánto se puede alejar de su puesto para desmarcarse
    picar: 0.03,      // cuánto le gusta pedirla adelante
    confia: 8,        // cuánto confía en que no se la sacan mientras la lleva (menos: suelta antes)
    suelta: 0,        // apretado, cuánto resigna de la mejor opción con tal de soltarla ya (0 a 1)
    ofrece: 0.08,     // cuánto vale para él ser una buena opción de pase
    calma: 0,         // lejos de la pelota, cuántos cuadros sostiene cada dirección (0 = decide en cada cuadro)
    sinArquero: 1,    // cuánto evita usar al arquero para jugar (deja el arco solo)
    cubre: 1,         // 1: el último hombre cubre y no se desmarca
    vuelta: 0,        // cuánto le pesa quedar mal parado si la pierden
    techo: 1,         // la chance que le da al pase más fácil
    exige: 0,         // cuántos cuadros de ventaja le pide a un pase para verlo parejo
    regala: 0,        // cuánto le cuesta reventarla a nadie cuando no hay peligro
    tenerla: 0,       // cuánto vale tener la pelota en cualquier lado (perderla cuesta lo mismo)
    menteOtro: 1,     // cuánto pesa abrirse de los compañeros y de las marcas
    arqSale: 0.6,     // hasta dónde se anima a salir el arquero (1 = justo lo que le da para volver)
    pulso: 0,         // puntería fina en tiros, pases y centros: cuántos px de error acepta en el destino (0 = como antes)
    pulsoP: 0,        // lo mismo para pases y centros
    apura: 0,         // cuánto se afloja esa exigencia por cada cuadro que tarda en acomodarse (0.05 = 5%)
    deLejos: 0,       // con pulso: igual prueba los tiros de antes si lo presionan (1) o siempre (2)
    tiroM: -12,       // con pulso: tira si le gana por este margen (px) al rival que mejor tapa
    conduce: 0.5,     // cuánto vale llevarla al espacio frente a pasarla
    gambeta: 0.6,     // cuánto buscan el amague cuando el defensor se tira a un lado
    cambio: 0.5,      // cuánto buscan el cambio de frente al compañero solo del otro lado
    ruptura: 0.5,     // cuánto pica el delantero a la espalda del último defensor cuando el que la lleva puede pasar
    amplitud: 0.5,    // cuánto se abren los de las bandas al atacar
    vigila: 0.6,      // cuánto se queda atrás el último (o los dos últimos) cuando atacamos
    contrapresion: 0.5, // al perderla: cuánto tiempo van dos a recuperarla enseguida
    repliegue: 0.5,   // al perderla: cuánto vuelven por el centro los que quedaron adelante
    gestiona: 0.7,    // cuánto cambia el juego según el resultado y el tiempo (perdiendo arriesga, ganando cuida)
    seguro: 0.6,      // cuánto margen piden para pasar (0 = se arriesgan, 1 = solo pases que llegan seguro) y cuánto apuntan
    pared: 0.5,       // después de pasarla, cuánto siguen corriendo al espacio para la devolución
    banda: 0.5,       // pegado a la banda y apurado: cada cuánto la tira contra la pared para pasar al defensor
    cortina: 0.5,     // cuánto se cruza un compañero en el camino del rival que persigue al que la lleva
    escalona: 0.5,    // si dos llegan juntos a la pelota, cuánto prefieren que vaya el de más atrás (el otro se suma adelante)
    pasaAtras: 0.4,   // cuánto se animan a dar un pase atrás cuando los apuran
    primera: 0.3,     // cada cuánto la tocan de primera cuando les llega (en los toque-toque, más)
    achica: 0.6,      // cuánto sale el arquero a achicar cuando un rival viene con la pelota (0 = se queda en la línea)
    aguanta: 0.4,     // con el rival dominándola: 0 = se tira a la pelota, 1 = se para entre él y el arco y espera el error
    marca: 0.4,       // sin la pelota, cuánto se pegan al rival de su zona (del lado del arco) en vez de quedarse en su lugar
    separa: 1,        // cuánto se alejan de un compañero cercano para ocupar el espacio vacío (0 = nada, 2 = mucho)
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
    // órdenes del momento que da un compañero por chat (Entrenar): { pasame: {id, hasta}, mostrate: {hasta}, mom: {hasta}, pared: {id, hasta} }
    const ordenes = opciones.ordenes || {};
    const activa = (o) => o && o.hasta > Date.now();
    const memoria = [];
    let ultima = 0, quedan = 0;
    const L = campo.arcoX, H = campo.alto, alcance = campo.rJug + campo.rPel + 3.5;
    const prever = (b, t) => { const k = (1 - Math.pow(0.99, t)) / 0.01; return [b[0] + b[2] * k, b[1] + b[3] * k]; };
    const clamp = (v, a, z) => (v < a ? a : v > z ? z : v);

    // teclas para ir hacia (tx, ty) en coordenadas "atacando para +x", frenando al llegar
    function irA(yo, tx, ty, llegar = 18) {
      const dx = tx - yo.x, dy = ty - yo.y, d = hypot(dx, dy);
      const vmax = 2.6, v = d < llegar ? (vmax * d) / llegar : vmax;
      const ax = (d > 0.01 ? (dx / d) * v : 0) - yo.vx, ay = (d > 0.01 ? (dy / d) * v : 0) - yo.vy;
      const m = hypot(ax, ay);
      if (m < 0.08) return [0, 0];
      return [Math.abs(ax) > m * 0.38 ? Math.sign(ax) : 0, Math.abs(ay) > m * 0.38 ? Math.sign(ay) : 0];
    }

    let esperaSaque = 0;
    const codificar = ([mx, my, patea], s) => (my < 0 ? ARRIBA : 0) | (my > 0 ? ABAJO : 0) | ((mx * s) < 0 ? IZQ : 0) | ((mx * s) > 0 ? DER : 0) | (patea ? PATEA : 0);
    // llevar la pelota hacia (ax, ay): ponerse detrás, empujar y patear si hace falta
    function conducir(yo, b, ax, ay, patear) {
      const ux0 = ax - b[0], uy0 = ay - b[1], un = hypot(ux0, uy0) || 1, ux = ux0 / un, uy = uy0 / un;
      const atras = campo.rJug + campo.rPel + 4, px = b[0] - ux * atras, py = b[1] - uy * atras;
      const dB = hypot(yo.x - b[0], yo.y - b[1]);
      const rel = ((yo.x - b[0]) * ux + (yo.y - b[1]) * uy) / (dB || 1);
      let tx = px, ty = py;
      if (rel > -0.2 && dB < atras + 40) { const lado = (yo.x - b[0]) * -uy + (yo.y - b[1]) * ux > 0 ? 1 : -1;
        tx = b[0] - ux * atras * 0.6 - uy * lado * (atras + 6); ty = b[1] - uy * atras * 0.6 + ux * lado * (atras + 6); }
      else if (hypot(yo.x - px, yo.y - py) < 10) { tx = b[0] + ux * 40; ty = b[1] + uy * 40; }
      const [mx, my] = irA(yo, tx, ty, 6);
      const alineado = (((b[0] - yo.x) * ux + (b[1] - yo.y) * uy) / (dB || 1)) > 0.9;
      return [mx, my, patear && alineado && dB < alcance + 2];
    }
    // reparto de marcas: los rivales sin la pelota que están cerca de nuestro arco (o de la jugada), cada uno para el
    // compañero más cerca de su lugar; el que va a la pelota y el arquero no marcan. Devuelve [x, y] o null
    let cacheMarca = null;
    function marcaDe(c, pid, eq, b, mios, suyos, ordenMios) {
      if (cacheMarca && cacheMarca.c === c && cacheMarca.eq === eq) return cacheMarca.m.get(pid) || null;
      const m = new Map(), presiona = ordenMios[0] ? ordenMios[0].id : null;
      const conPelota = suyos.slice().sort((a, z) => hypot(a.x - b[0], a.y - b[1]) - hypot(z.x - b[0], z.y - b[1]))[0];
      const peligrosos = suyos.filter((r) => r !== conPelota && (r.x < L * 0.25 || hypot(r.x - b[0], r.y - b[1]) < L * 0.6));
      const marcadores = mios.filter((q) => q.id !== presiona && (puestos.get(q.id) || [])[0] !== "arq");
      const pares = [];
      for (const q of marcadores) for (const r of peligrosos) pares.push([hypot(q.x - r.x, q.y - r.y) + Math.max(0, r.x - q.x) * 0.5, q, r]);
      pares.sort((a, z) => a[0] - z[0]);
      const usadosR = new Set();
      for (const [, q, r] of pares) {
        if (m.has(q.id) || usadosR.has(r)) continue;
        // del lado de nuestro arco, un poco hacia la pelota (para cortar el pase)
        const gx = -L - r.x, gy = -r.y, gn = hypot(gx, gy) || 1, bx = b[0] - r.x, by = b[1] - r.y, bn = hypot(bx, by) || 1;
        const d = campo.rJug * 2 + 6;
        m.set(q.id, [r.x + (gx / gn) * d * 0.7 + (bx / bn) * d * 0.5, r.y + (gy / gn) * d * 0.7 + (by / bn) * d * 0.5]);
        usadosR.add(r);
      }
      cacheMarca = { c, eq, m };
      return m.get(pid) || null;
    }
    // ======== LIBRO DE TEORÍA (ver analizador/ia/TEORIA.md) ========
    // chance de gol de un tiro desde p: cuánto arco se ve libre (sin rivales tapando), la distancia y el mejor punto
    function chanceDeGol(p, suyos) {
      const d = hypot(L - p[0], p[1]);
      if (p[0] > L - 5) return { xg: 0, y: 0 };
      let mejor = { libre: 0, y: 0 };
      const pasos = 9;
      let libres = 0;
      for (let k = 0; k < pasos; k++) {
        const y = (-0.85 + (1.7 * k) / (pasos - 1)) * campo.arcoY;
        // margen del rival que mejor corta la pelota en ese camino (en cuadros)
        // el arquero y los defensores no reaccionan al instante (una persona tarda ~6 cuadros): se les descuenta
        const m = margenCamino([p[0], p[1], 0, 0], L + 6, y, suyos) + P.reaccion;
        if (m > 0) libres++;
        if (m > mejor.libre) mejor = { libre: m, y };
      }
      const abierto = libres / pasos;                                    // qué parte del arco está libre
      const angulo = Math.min(1, Math.abs(Math.atan2(campo.arcoY - p[1], L - p[0]) - Math.atan2(-campo.arcoY - p[1], L - p[0])) / 0.9);
      const xg = abierto * angulo * Math.exp(-d / 330) * clamp((mejor.libre + P.reaccion) / 12, 0, 1);
      return { xg, y: mejor.y };
    }
    // una pelota que sale con (vx, vy) hacia su arco: por cuántos px le gana al rival que mejor llega a taparla
    function margenTiro(b, vx, vy, suyos) {
      let margen = 200;
      for (let t = 2, av = 0; t < 120; t += 2) {
        av = (1 - Math.pow(0.99, t)) / 0.01;
        const x = b[0] + vx * av, yy = b[1] + vy * av;
        for (const r of suyos) margen = Math.min(margen, hypot(x - r.x - r.vx * Math.min(t, 8), yy - r.y - r.vy * Math.min(t, 8)) - campo.rJug - campo.rPel - Math.max(0, t - 5) * 1.9);
        if (x > L) break;
      }
      return margen;
    }
    // el mejor tiro posible desde acá, si lo apunto bien: { y, margen }
    function mejorTiro(b, suyos) {
      let mejor = null;
      if (b[0] > L - 8) return null;
      for (let k = -3; k <= 3; k++) {
        const y = (k / 3) * (campo.arcoY - campo.rPel - 8), dx = L + 6 - b[0], dy = y - b[1], n = hypot(dx, dy) || 1;
        const v = campo.fuerza * 1.5 + Math.max(0, (b[2] * dx + b[3] * dy) / n);
        if (n > v * 75) continue;
        const m = margenTiro(b, (dx / n) * v, (dy / n) * v, suyos) - Math.abs(k); // a igual margen, más al medio
        if (!mejor || m > mejor.margen) mejor = { y, margen: m };
      }
      return mejor;
    }
    // cómo moverme para que la patada (sumada a lo que trae la pelota) salga justo hacia (tx, ty). null si no estoy atrás
    function acomodarme(yo, b, tx, ty) {
      const wx = tx - b[0], wy = ty - b[1], wn = hypot(wx, wy) || 1, ex = wx / wn, ey = wy / wn, k = campo.fuerza * 1.5;
      const dx = b[0] - yo.x, dy = b[1] - yo.y, d = hypot(dx, dy) || 1;
      if (d > alcance + 25 || (dx * ex + dy * ey) / d < 0.35) return null;
      const lat = clamp((-b[2] * ey + b[3] * ex) / k, -0.6, 0.6), ad = Math.sqrt(1 - lat * lat);
      const nx = ex * ad + ey * lat, ny = ey * ad - ex * lat;
      const corrido = (yo.x - b[0]) * -ny + (yo.y - b[1]) * nx, f = Math.abs(corrido) > 5 ? 0.35 : 1, c = clamp(-corrido / 5, -1, 1);
      const vx = b[2] + (dx / d) * k, vy = b[3] + (dy / d) * k, vn = hypot(vx, vy) || 1;
      const va = (vx * ex + vy * ey) / vn; // hacia el destino
      return { m: [nx * f - ny * c, ny * f + nx * c].map((v) => (Math.abs(v) < 0.3 ? 0 : v)), error: va > 0.1 ? Math.abs((vx * ey - vy * ex) / vn / va) * wn : 999, toca: d < alcance + 2 };
    }
    // si la toco ahora, ¿a dónde sale? La patada empuja en la dirección jugador→pelota y se suma a lo que traía. Devuelve
    // dónde cruza la línea de su arco y el margen (px) que le queda al rival que mejor llega; null si no entra
    function siPateo(yo, b, suyos) {
      const d = hypot(b[0] - yo.x, b[1] - yo.y) || 1, k = campo.fuerza * 1.5;
      const vx = b[2] + ((b[0] - yo.x) / d) * k, vy = b[3] + ((b[1] - yo.y) / d) * k, falta = L - b[0];
      if (vx < 1 || falta <= 0) return null;
      const y = b[1] + (vy / vx) * falta;
      if (Math.abs(y) > campo.arcoY - campo.rPel - 3 || falta > vx * 85) return null; // afuera, o se muere en el camino
      return { y, margen: margenTiro(b, vx, vy, suyos) };
    }
    // mano a mano: adelante de la pelota queda uno solo (el arquero) y los demás no llegan. De lejos el tiro muere en sus
    // manos: se lleva hacia el palo que deja más libre y se define cuando el tiro entra y él no llega
    const ladoMano = new Map();
    function manoAMano(pid, yo, b, suyos) {
      const adelante = suyos.filter((r) => r.x > b[0] - 10);
      if (b[0] < 0 || adelante.length > 1 || suyos.some((r) => r.x <= b[0] - 10 && hypot(r.x - b[0], r.y - b[1]) < 130)) return null;
      const dB = hypot(b[0] - yo.x, b[1] - yo.y);
      if (dB > alcance + 25 || yo.x > b[0] - 4) return null; // todavía no la tengo adelante: lo de siempre
      const arq = adelante[0], d = hypot(L - b[0], b[1]), dA = arq ? hypot(arq.x - b[0], arq.y - b[1]) : 999;
      const linea = (y) => { // qué tan lejos queda el arquero de la línea a ese punto
        if (!arq) return 0;
        const vx = L - b[0], vy = y - b[1], n = hypot(vx, vy) || 1;
        return Math.abs(((arq.x + arq.vx * 6 - b[0]) * vy - (arq.y + arq.vy * 6 - b[1]) * vx) / n);
      };
      const palo = campo.arcoY * 0.72;
      let lado = ladoMano.get(pid) || 0;
      if (!lado || linea(-lado * palo) > linea(lado * palo) + 12) { lado = linea(palo) > linea(-palo) ? 1 : -1; ladoMano.set(pid, lado); }
      const t = siPateo(yo, b, suyos), tira = !!t && dB < alcance + 2 && (t.margen > P.mano || dA < 48 || d < 80);
      // cómo pararme para que la patada (sumada a lo que trae la pelota) salga justo a ese palo
      const k = campo.fuerza * 1.5, wx = L + 6 - b[0], wy = lado * palo - b[1], wn = hypot(wx, wy) || 1, ex = wx / wn, ey = wy / wn;
      const lat = clamp((-b[2] * ey + b[3] * ex) / k, -0.6, 0.6), ad = Math.sqrt(1 - lat * lat); // tapa la deriva de costado
      const nx = ex * ad + ey * lat, ny = ey * ad - ex * lat;
      const corrido = (yo.x - b[0]) * -ny + (yo.y - b[1]) * nx; // cuánto estoy fuera de esa línea
      const f = Math.abs(corrido) > 5 ? 0.35 : 1, c = clamp(-corrido / 5, -1, 1);
      // las teclas son todo o nada: lo chico se descarta para no ir en zigzag
      const m = [nx * f - ny * c, ny * f + nx * c].map((v) => (Math.abs(v) < 0.3 ? 0 : v));
      return { x: L + 10, y: lado * palo, tira, m };
    }
    // conducir al espacio: prueba direcciones (más adelante mejor) y elige la más libre; si hay uno encima viniendo
    // de un costado, sale para el otro (gambeta / amague)
    function conduccion(p, suyos, presionado) {
      let mejor = { valor: -Infinity, x: p[0] + 100, y: p[1], espacio: 0, gambeta: false };
      const encima = suyos.filter((r) => hypot(r.x - p[0], r.y - p[1]) < 75 && r.x > p[0] - 25);
      for (let a = -90; a <= 90; a += 18) {
        const rad = (a * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad);
        const tx = p[0] + dx * 95, ty = p[1] + dy * 95;
        if (Math.abs(ty) > H - 18 || tx > L - 10) continue;
        // espacio: qué tan lejos queda el rival más cercano del camino (contando hacia dónde corre)
        let espacio = 120;
        for (const r of suyos) {
          const rx = r.x + r.vx * 10, ry = r.y + r.vy * 10;
          const k = clamp(((rx - p[0]) * dx + (ry - p[1]) * dy) / 95, 0, 1);
          espacio = Math.min(espacio, hypot(p[0] + dx * 95 * k - rx, p[1] + dy * 95 * k - ry) - campo.rJug);
        }
        // avanzar pesa más que el espacio: el espacio sirve para no chocar, no para irse de costado
        let v = dx * 100 + Math.min(espacio, 60) * 0.9 - Math.abs(ty) * 0.03;
        // amague: si el que viene encima se está yendo para un lado, la llevo para el otro
        let gambeta = false;
        for (const r of encima) { const lat = r.vy * dy; if (lat < -0.3) { v += 25 * P.gambeta; gambeta = true; } }
        if (v > mejor.valor) mejor = { valor: v, x: p[0] + dx * 220, y: clamp(p[1] + dy * 220, -H + 15, H - 15), espacio, gambeta: gambeta && encima.length > 0 };
      }
      if (presionado && mejor.espacio < 20) mejor.valor -= 60;
      return mejor;
    }
    // gestión del partido para mi equipo: >0 hay que arriesgar (perdiendo con poco tiempo), <0 cuidar (ganando)
    function gestion(c, eq) {
      if (!c.m || !c.tl || P.gestiona <= 0) return 0;
      const dif = eq === 1 ? c.m[0] - c.m[1] : c.m[1] - c.m[0];
      const falta = clamp(1 - c.t / c.tl, 0, 1), apuro = falta < 0.35 ? (0.35 - falta) / 0.35 : 0;
      if (dif < 0) return clamp((0.3 + 0.7 * apuro) * Math.min(2, -dif) / 1.5, 0, 1) * P.gestiona;
      if (dif > 0) return -clamp(0.2 + 0.8 * apuro, 0, 1) * P.gestiona;
      return 0;
    }
    let libreDeSuyos = [];
    const libreDe = (q) => Math.min(140, ...libreDeSuyos.map((r) => hypot(r.x - q.x, r.y - q.y)));
    // ---- pases: al pie o filtrado, solo si llega ----
    // la pelota pateada sale a ~VP px/cuadro y frena un poco; un jugador corre a ~2.4 px/cuadro
    const VP = 7.5, FRENO = 0.99; // medido en partidos: la pelota sale a ~7,5 px por cuadro (mediana) y frena 1% por cuadro
    const tPelota = (d) => { // cuadros que tarda la pelota en recorrer d px
      const max = VP / (1 - FRENO);
      return d >= max * 0.98 ? 999 : Math.log(1 - (d * (1 - FRENO)) / VP) / Math.log(FRENO);
    };
    // ¿algún rival corta la pelota en el camino b → (tx, ty)? devuelve el margen (cuadros) del rival más peligroso
    function margenCamino(b, tx, ty, suyos, sinContar) {
      const vx = tx - b[0], vy = ty - b[1], L2 = vx * vx + vy * vy || 1;
      let peor = Infinity;
      for (const r of suyos) {
        if (r === sinContar) continue;
        const k = clamp(((r.x - b[0]) * vx + (r.y - b[1]) * vy) / L2, 0.04, 1);
        const px = b[0] + vx * k, py = b[1] + vy * k;
        const llegaR = Math.max(0, hypot(r.x + r.vx * 4 - px, r.y + r.vy * 4 - py) - campo.rJug - campo.rPel) / 2.4;
        peor = Math.min(peor, llegaR - tPelota(Math.sqrt(L2) * k));
      }
      return peor;
    }
    // el mejor pase: [x, y, tipo, valor] o null. tipo: "pie" | "filtrada" | "atras"
    function elegirPase(pid, b, mios, suyos, presionado, g = 0) {
      let mejor = null;
      for (const q of mios) {
        if (q.id === pid) continue;
        const d0 = hypot(q.x - b[0], q.y - b[1]);
        // cambio de frente: el pase largo al compañero del otro lado, si está solo
        const cambio = Math.abs(q.y - b[1]) > H * 0.9 && d0 <= 680 && P.cambio > 0;
        if ((d0 > 520 && !cambio) || d0 < 45) continue;
        // al pie: adonde va a estar cuando llegue la pelota
        const t0 = tPelota(d0);
        const pie = [q.x + q.vx * Math.min(t0, 40) * 0.8, q.y + q.vy * Math.min(t0, 40) * 0.8];
        // filtrada: al espacio adelante (hacia el arco rival), adonde él llega antes que cualquier rival
        const fdx = L - q.x, fdy = -q.y * 0.5, fn = hypot(fdx, fdy) || 1;
        // primero al pie; la filtrada solo si al pie está marcado (o el camino está tapado)
        const opciones = [["pie", pie]];
        let pieSeguro = false;
        for (const lead of [70, 115]) {
          const f = [q.x + (fdx / fn) * lead, clamp(q.y + (fdy / fn) * lead, -H + 25, H - 25)];
          if (f[0] < L - 40) opciones.push(["filtrada", f]);
        }
        for (const [tipo, [tx, ty]] of opciones) {
          if (tipo === "filtrada" && pieSeguro) break;
          const d = hypot(tx - b[0], ty - b[1]), tb = tPelota(d);
          if (tb > 140) continue;
          // al pie el compañero va a buscarla: se encuentran antes, en el punto M del camino
          let mx0 = tx, my0 = ty;
          if (tipo === "pie") { const tm = d / (4.6 + 2.4), k = Math.min(1, (2.4 * tm) / (d || 1)); mx0 = tx + (b[0] - tx) * k; my0 = ty + (b[1] - ty) * k; }
          const dm = hypot(mx0 - b[0], my0 - b[1]), tbm = tPelota(dm);
          const camino = margenCamino(b, mx0, my0, suyos);
          // en el punto de encuentro: ¿llega primero mi compañero?
          const llegaYo = Math.max(0, hypot(q.x - mx0, q.y - my0) - campo.rJug) / 2.4;
          const llegaEl = Math.min(...suyos.map((r) => Math.max(0, hypot(r.x - mx0, r.y - my0) - campo.rJug - 4) / 2.4), 999);
          const recibe = Math.max(tbm, llegaYo) - llegaEl; // < 0: él llega antes
          if (tipo === "filtrada" && llegaYo > tb + 5) continue; // tiene que llegar cuando llega la pelota
          // la filtrada además pide que ningún rival llegue al tramo donde la pelota sigue de largo
          let seguro = Math.min(camino + 2, -recibe);
          if (tipo === "filtrada") seguro = Math.min(seguro, margenCamino([tx, ty, 0, 0], tx + (fdx / fn) * 80, ty + (fdy / fn) * 80, suyos) + 4);
          // ganando se pide más margen (cuidarla); perdiendo, se arriesga un poco más
          if (seguro < 6 * P.seguro - 3 - 3 * g) continue;
          if (tipo === "pie") pieSeguro = true;
          const avance = tx - b[0];
          const v = (avance >= 0 ? avance * 0.55 : avance * 0.55 * (1 - P.pasaAtras) + (presionado ? 70 * P.pasaAtras : 0))
            + Math.min(seguro, 25) * 6 * P.seguro - d * 0.08 + (tipo === "filtrada" ? 15 : 0);
          const v2 = v + (cambio && tipo === "pie" ? 60 * P.cambio : 0);
          if (!mejor || v2 > mejor[3]) mejor = [tx, ty, avance < -20 ? "atras" : cambio && tipo === "pie" ? "cambio" : tipo, v2, q.id];
        }
      }
      return mejor;
    }
    // el que pasa sigue para la devolución (pared): pid -> cuántas decisiones le quedan
    const devolucion = new Map();
    const acomodando = new Map(); // cuántos cuadros lleva acomodándose para patear
    const traba = new Map(), ladoRodeo = new Map(); // 50/50 trabados y lado por el que rodea la pelota
    const estadoEq = new Map(); // por equipo: si la teníamos y cuándo la perdimos (contrapresión)
    // ¿la pelota va derecho a nuestro arco? devuelve el punto del camino donde cada uno la puede cortar
    function caminoAlArco(b) {
      if (b[2] > -2.2) return null;                       // no viene rápido para nuestro lado
      const t = (-L - b[0]) / b[2], y = b[1] + b[3] * t;   // dónde cruza la línea del arco (sin rebotes)
      if (t <= 0 || t > 150 || Math.abs(y) > campo.arcoY * 1.25) return null;
      return { t, y };
    }
    let tiroRival = 0; // cuadros desde que un rival tocó la pelota (los tiros de los compañeros o los pases atrás no cuentan)
    function cortarTiro(yo, b, mios, suyos) {
      const ultimo = [...mios, ...suyos].sort((a, z) => hypot(a.x - b[0], a.y - b[1]) - hypot(z.x - b[0], z.y - b[1]))[0];
      if (ultimo && hypot(ultimo.x - b[0], ultimo.y - b[1]) < alcance + 4) tiroRival = mios.includes(ultimo) ? 999 : 0; else tiroRival++;
      if (tiroRival > 90 || hypot(b[2], b[3]) < 3.2) return null;
      const ca = caminoAlArco(b);
      if (!ca) return null;
      // para cada uno: el punto del camino más cercano y si llega antes que la pelota
      const plan = (q) => {
        const vx = -L - b[0], vy = ca.y - b[1], k = clamp(((q.x - b[0]) * vx + (q.y - b[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
        const px = b[0] + vx * k, py = b[1] + vy * k, d = hypot(q.x - px, q.y - py);
        return { px, py, d, margen: ca.t * k - d / 2.4 };
      };
      const mio = plan(yo);
      const mejor = mios.map((q) => [q.id, plan(q)]).sort((a, z) => (z[1].margen > 0) - (a[1].margen > 0) || a[1].d - z[1].d)[0];
      if (!mejor || mejor[0] !== yo.id || mio.margen < -10) return null;
      if (mio.d < 4) return [0, 0, true]; // ya estoy en el camino: firme (y si me llega, la saco)
      return [...irA(yo, mio.px, mio.py, 4), false];
    }
    // qué hacer con el saque (nunca tocarla para el rival así nomás):
    //  x1: control con la pared (la tira a la pared en diagonal y la va a buscar) o de una a un palo;
    //  en equipo: toque corto para atrás, control con la pared, llevarla si no hay nadie adelante, o al arco solo si
    //  es x2/x3 y los rivales lo regalaron (nadie cerca de su arco y el camino libre).
    // Devuelve [x, y, patear]
    function jugadaDeSaque(c, b, mios, suyos, atras) {
      const libre = (tx, ty, margen = 30) => suyos.every((r) => {
        const vx = tx - b[0], vy = ty - b[1], t = clamp(((r.x - b[0]) * vx + (r.y - b[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
        return hypot(b[0] + vx * t - r.x, b[1] + vy * t - r.y) > margen;
      });
      const sorteo = (k) => (((c.goles || 0) + 1) * k) % 1; // el mismo para todo el equipo en ese saque
      const n = mios.length;
      // el palo más libre (el que queda más lejos de los rivales)
      const palos = [1, -1].map((l) => [L + 8, l * campo.arcoY * 0.75]).filter(([x, y]) => libre(x, y, 22));
      palos.sort((p1, p2) => Math.min(...suyos.map((r) => hypot(r.x - p2[0], r.y - p2[1])), 1e9) - Math.min(...suyos.map((r) => hypot(r.x - p1[0], r.y - p1[1])), 1e9));
      // la pared: del lado con menos rivales, en diagonal hacia adelante (rebota y la controla)
      const ladoPared = suyos.filter((r) => r.y > 0).length > suyos.filter((r) => r.y < 0).length ? -1 : 1;
      const paredes = [ladoPared, -ladoPared].map((l) => [b[0] + Math.min(260, L * 0.35), l * (H + 10)]).filter(([x, y]) => libre(x, y));
      const regalado = n <= 3 && suyos.every((r) => r.x < L * 0.45) && palos.length > 0;
      const adelanteLibre = libre(b[0] + 160, b[1], 45);
      if (n === 1) {
        if (palos.length && sorteo(0.6180339) < 0.5) return [...palos[0], true];   // de una a un palo
        if (paredes.length) return [...paredes[0], true];                          // control con la pared
        if (palos.length) return [...palos[0], true];
        return [b[0] + 60, b[1] + (ladoPared * 120), false];                        // la saca de costado, sin regalarla
      }
      if (regalado) return [...palos[0], true];
      const r = sorteo(0.7548776);
      if (atras && r < P.saqueAtras && libre(atras.x, atras.y)) return [atras.x, atras.y, true];   // toque corto: tenerla
      if (paredes.length && (r < 0.75 || !adelanteLibre)) return [...paredes[0], true];
      if (adelanteLibre) return [b[0] + 200, b[1], false];                                         // la lleva
      if (atras) return [atras.x, atras.y, true];
      return [...(paredes[0] || [b[0] + 60, ladoPared * 120]), !!paredes[0]];
    }
    // el saque: todos a su puesto en su mitad; si sacamos, o saca el 9 y la tiene, o saca un volante y pica el 9
    function saque(c, pid, eq, yo, b, mios, puesto, suyos = []) {
      if (P.menteCon > 0) for (const q of mios) q.arq = (puestos.get(q.id) || [])[0] === "arq";
      esperaSaque++;
      const nuestro = c.saca === eq;
      const conRol = (r) => mios.filter((q) => (puestos.get(q.id) || [])[0] === r).sort((a, z) => hypot(a.x, a.y) - hypot(z.x, z.y));
      const frac = (((c.goles || 0) + 1) * 0.6180339) % 1; // el mismo sorteo para todo el equipo
      // saca un volante para que pique el 9 solo si el 9 está cerca del medio (si el 9 sos vos y estás lejos, no)
      const nueve0 = conRol("del")[0];
      const modoMedio = nuestro && frac < P.saqueMedio && conRol("med").length > 0 && !!nueve0 && hypot(nueve0.x - b[0], nueve0.y - b[1]) < 220;
      let sacador = nuestro ? (modoMedio ? conRol("med")[0] : conRol("del")[0] || conRol("med")[0] || mios.slice().sort((a, z) => hypot(a.x - b[0], a.y - b[1]) - hypot(z.x - b[0], z.y - b[1]))[0]) : null;
      // si al que le toca sacar no va (por ejemplo vos, que estás de arquero), a los 2 s saca el que esté más cerca
      // (salvo que hayas dicho «go»: ahí te esperan)
      let reemplazo = false;
      if (sacador && esperaSaque > 120 && hypot(sacador.x - b[0], sacador.y - b[1]) > 90 && !activa(ordenes.go)) {
        sacador = mios.slice().sort((a, z) => hypot(a.x - b[0], a.y - b[1]) - hypot(z.x - b[0], z.y - b[1]))[0];
        reemplazo = true;
      }
      const nueve = conRol("del")[0];
      if (sacador && sacador.id === pid && !(activa(ordenes.go) && ordenes.go.id !== pid)) {
        const listos = esperaSaque > P.saqueEspera;
        if (P.menteCon > 0 && mios.length > 1) {
          const h = menteDe(pid).saque(yo, b, mios, suyos, esperaSaque > Math.max(20, P.saqueEspera));
          if (h.patea) intenciones.set(pid, { quiero: "pasar", x: h.x, y: h.y });
          return [...irA(yo, h.ir[0], h.ir[1], h.fino ? 10 : 6), h.patea];
        }
        if (reemplazo) return listos ? conducir(yo, b, b[0] + 200, b[1], false) : [...irA(yo, b[0] - campo.rJug - campo.rPel - 6, b[1], 8), false]; // la lleva él
        if (modoMedio && nueve) return conducir(yo, b, Math.max(nueve.x + 170, b[0] + 120), nueve.y * 0.6, listos);  // se la tira adelante al 9
        const atras = mios.filter((q) => q.id !== pid).sort((a, z) => hypot(a.x - b[0], a.y - b[1]) - hypot(z.x - b[0], z.y - b[1]))[0];
        if (!listos) return [...irA(yo, b[0] - campo.rJug - campo.rPel - 6, b[1], 8), false];
        const jugada = jugadaDeSaque(c, b, mios, suyos, atras);
        return conducir(yo, b, jugada[0], jugada[1], jugada[2]);
      }
      // los demás: a su puesto, en su mitad y fuera del círculo; el 9 listo para picar si saca el volante
      let tx = Math.min(puesto[1] * L * 0.8, -campo.rJug - 8), ty = puesto[2] * H * 0.7;
      if (nuestro && modoMedio && nueve && nueve.id === pid) { tx = -campo.rJug - 10; ty = (puesto[2] || 0.35) * H * 0.45 || 90; }
      if (!nuestro) tx = Math.min(tx, -Math.max(90, L * 0.12));
      if (P.menteCon > 0 && !nuestro && puesto[0] === "med") tx = Math.min(tx, -Math.max(90, L * 0.12) - Math.min(130, L * 0.13));
      if (!nuestro && mios.length === 1) { tx = -Math.max(95, L * 0.22); ty = 0; } // x1: tapando el arco desde el borde del círculo
      else if (!(modoMedio && nueve && nueve.id === pid)) tx = Math.min(tx, -70); // que no tape al que saca
      return [...irA(yo, tx, ty, 25), false];
    }

    // dónde queda cada lugar de la formación según la pelota
    function lugar(q, b, tenemos) {
      const [r, fx0, fy0] = q;
      let x = fx0 * L + (b[0] - fx0 * L) * P.adelanta * (tenemos ? 1 : 0.6);
      let y = fy0 * H * 0.8 + (b[1] - fy0 * H * 0.8) * 0.3;
      if (!tenemos && (r === "def" || r === "med")) {
        const k = r === "def" ? P.cierra : P.cierra * 0.6, cx = b[0] + (-L - b[0]) * 0.35, cy = b[1] * 0.65;
        x = x * (1 - k) + cx * k; y = y * (1 - k) + cy * k;
      }
      if (P.cuida && !tenemos && r !== "del") y = clamp(y + P.cuida * (r === "def" ? 0.22 : 0.16) * H, -H * 0.9, H * 0.9);
      if (tenemos && r === "del") x = Math.max(x, b[0] + 60);
      return [x, y, r];
    }
    // reparto: el arquero se queda; los demás lugares (menos el que ocupa el que fue a la pelota) los cubre el más cerca,
    // con un poco de preferencia por su propio puesto para que no cambien a cada rato
    let cacheLugar = null;
    function miLugar(c, pid, eq, b, mios, suyos, tenemos, ordenMios) {
      if (cacheLugar && cacheLugar.c === c && cacheLugar.eq === eq) return cacheLugar.m.get(pid) || lugar(puestos.get(pid) || ["med", 0, 0], b, tenemos);
      const presiona = ordenMios[0] ? ordenMios[0].id : null;
      const libres = [], jug = [];
      for (const q of mios) { const pu = puestos.get(q.id); if (pu) libres.push({ dueño: q.id, pos: lugar(pu, b, tenemos), rol: pu[0] }); }
      const m = new Map();
      // el lugar que deja el que va a la pelota: el más cerca de la pelota (ese lo "ocupa" él)
      if (presiona != null) {
        let k = -1, d = Infinity;
        libres.forEach((L2, i) => { if (L2.rol === "arq" && L2.dueño !== presiona) return; const dd = hypot(L2.pos[0] - b[0], L2.pos[1] - b[1]); if (dd < d) { d = dd; k = i; } });
        if (k >= 0) libres.splice(k, 1);
      }
      for (const q of mios) if (q.id !== presiona) jug.push(q);
      // el arquero a su lugar
      for (let i = libres.length - 1; i >= 0; i--) if (libres[i].rol === "arq") {
        const j = jug.findIndex((q) => q.id === libres[i].dueño);
        if (j >= 0) { m.set(jug[j].id, libres[i].pos); jug.splice(j, 1); libres.splice(i, 1); }
      }
      // el resto: de a pares jugador-lugar, primero los más cercanos (con preferencia por el propio)
      const pares = [];
      // rotar sí, pero entre líneas vecinas: un defensor no se va de 9 (un 9 puede bajar a volante, no a defensor)
      const LINEA = { arq: 0, def: 1, med: 2, del: 3 };
      const salto = (q, L2) => { const a = LINEA[(puestos.get(q.id) || ["med"])[0]] ?? 2, z = LINEA[L2.rol] ?? 2; return z - a; };
      jug.forEach((q) => libres.forEach((L2, i) => { const j = salto(q, L2);
        pares.push([hypot(q.x - L2.pos[0], q.y - L2.pos[1]) * P.rota + (L2.dueño === q.id ? 0 : 60 + (1 - P.rota) * 2000)
          + (Math.abs(j) >= 2 ? 6000 : j === 1 ? 90 : j === -1 ? 40 : 0), q.id, i]); }));
      pares.sort((a, z) => a[0] - z[0]);
      const usados = new Set();
      for (const [, id, i] of pares) { if (m.has(id) || usados.has(i)) continue; m.set(id, libres[i].pos); usados.add(i); }
      cacheLugar = { c, eq, m };
      return m.get(pid) || lugar(puestos.get(pid) || ["med", 0, 0], b, tenemos);
    }
    // con la pelota nuestra: buscar cerca de mi lugar el punto con la línea de pase más limpia
    function mostrarse(tx, ty, b, suyos, rol) {
      if (rol === "arq") return [tx, ty];
      let mejor = [tx, ty], valor = -Infinity;
      for (let k = 0; k <= 8; k++) {
        const a = (k * Math.PI) / 4, r = k === 0 ? 0 : 75 * P.muestra;
        const x = tx + Math.cos(a) * r, y = clamp(ty + Math.sin(a) * r, -H + 20, H - 20);
        let linea = 90, cerca = 130;
        for (const q of suyos) {
          const vx = x - b[0], vy = y - b[1], t = clamp(((q.x - b[0]) * vx + (q.y - b[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
          linea = Math.min(linea, hypot(b[0] + vx * t - q.x, b[1] + vy * t - q.y));
          cerca = Math.min(cerca, hypot(q.x - x, q.y - y));
        }
        const v = linea * 1.2 + cerca * 0.6 - hypot(x - tx, y - ty) * 0.35 + (x - tx) * 0.1;
        if (v > valor) { valor = v; mejor = [x, y]; }
      }
      return mejor;
    }

    const mentes = new Map(); // una por jugador
    const menteDe = (pid) => { if (!mentes.has(pid)) mentes.set(pid, Mente.crearMente(campo, P, azar, { 1: 0.03, 2: 0.018, 3: 0.009, 4: 0.004 }[opciones.nivel] || 0)); return mentes.get(pid); };
    const hayOrden = () => ["pasame", "pared", "toca", "tira", "mom"].some((k) => activa(ordenes[k]));
    let sostiene = 0, reloj = 0; // tiempo de juego, y desde cuándo sostiene la dirección
    const intenciones = new Map(); // pid -> {quiero} de la última patada que decidió
    function decidirCerebro(c, pid) {
      intenciones.delete(pid); // la intención vale solo para la patada que decide ahora
      const crudo = c.p.find((q) => q[0] === pid);
      if (!crudo) return 0;
      const eq = crudo[1], s = eq === 2 ? -1 : 1;
      const loc = (q) => ({ id: q[0], eq: q[1], x: q[2] * s, y: q[3], vx: q[4] * s, vy: q[5] });
      const yo = loc(crudo);
      const b = [c.b[0] * s, c.b[1], c.b[2] * s, c.b[3]];
      const mios = c.p.filter((q) => q[1] === eq).map(loc), suyos = c.p.filter((q) => q[1] !== eq).map(loc);
      if (P.menteCon > 0) for (const q of mios) q.arq = (puestos.get(q.id) || [])[0] === "arq";
      libreDeSuyos = suyos;
      const dist = (a, x, y) => hypot(a.x - x, a.y - y);
      const pel = prever(b, P.previsor);
      // quién llega primero a la pelota (en cuadros, más o menos)
      const llega = (q) => dist(q, pel[0], pel[1]) / 2.4;
      // quién va a la pelota: el que llega primero. Pero si dos llegan casi juntos y no hay un rival encima, va el que
      // deja mejor parado al otro: el que no va queda como opción de pase, así que conviene que sea el que está libre.
      // Si el de adelante está libre, va el de atrás (y el de adelante se suma a la jugada); si el de adelante está
      // marcado o sin salida, va él y se la toca al de atrás para empezar de nuevo
      const rivalLlega = suyos.reduce((m, q) => Math.min(m, llega(q)), Infinity);
      const libreDe = (q) => Math.min(140, ...suyos.map((r) => dist(r, q.x, q.y)));   // qué tan solo está
      let ordenMios = mios.slice().sort((a, z) => llega(a) - llega(z));
      if (ordenMios.length > 1 && P.escalona > 0) {
        const [a, z] = ordenMios, sinApuro = rivalLlega > llega(a) + 10;
        if (sinApuro && llega(z) - llega(a) < 10 + 14 * P.escalona && (puestos.get(z.id) || [])[0] !== "arq") {
          // ¿quién queda mejor como opción de pase si el otro va? (más solo, y un poco mejor si está adelante)
          const opcion = (q) => libreDe(q) + (q.x - pel[0]) * 0.15;
          if (opcion(a) > opcion(z) + 25 * (1 - P.escalona)) ordenMios = [z, a, ...ordenMios.slice(2)];
        }
      }
      const miRango = ordenMios.findIndex((q) => q.id === pid);
      const rivalMasCerca = suyos.reduce((m, q) => Math.min(m, llega(q)), Infinity);
      const tenemos = llega(ordenMios[0]) < rivalMasCerca - 4;
      const puesto = puestos.get(pid) || ["del", 0, 0];
      const rol = puesto[0];
      if (c.s === 0) return codificar(saque(c, pid, eq, yo, b, mios, puesto, suyos), s);
      esperaSaque = 0;
      // un tiro viene a nuestro arco: el que mejor llega se pone en el camino de la pelota (tapar / atajar)
      const corte = cortarTiro(yo, b, mios, suyos);
      if (corte) return codificar(corte, s);
      const fx = (b[0] + L) / (2 * L); // 0 = mi arco, 1 = el rival
      const dB = dist(yo, b[0], b[1]);
      let mx = 0, my = 0, patea = false;

      // contrapresión: si la acabamos de perder, durante un ratito van dos a recuperarla enseguida
      const est = estadoEq.get(eq) || { teniamos: false, perdida: -999, reloj: 0 };
      est.reloj++;
      if (est.teniamos && !tenemos) est.perdida = est.reloj;
      est.teniamos = tenemos; estadoEq.set(eq, est);
      const contra = P.contrapresion > 0 && est.reloj - est.perdida < 25 + 70 * P.contrapresion && fx > 0.3;
      // el segundo solo va a la pelota (doble marca) si amerita: cerca de nuestro arco, en contrapresión o si se lo piden («andá»)
      const ameritaDoble = fx < 0.4 || contra || activa(ordenes.anda);
      const yoPresiono = miRango === 0 && !(activa(ordenes.voy) && ordenes.voy.id !== pid && mios.some((q) => q.id === ordenes.voy.id));
      const segundoVa = miRango >= 1 && miRango <= Math.round(P.apoyo) && !tenemos && rol !== "arq" && ameritaDoble;
      const vaALaPelota = yoPresiono || segundoVa || (activa(ordenes.anda) && miRango === 1 && rol !== "arq")
        || (rol === "arq" && fx < P.sale && miRango <= 1);
      // solo contra el arquero o con un tiro bueno de verdad, define con la técnica de tiro; para todo lo demás, la mente
      const paraDefinir = P.menteCon > 0 && b[0] > 0 && dB < alcance + 28 && (() => { if (P.mano > -50 && manoAMano(pid, yo, b, suyos)) return true; const f = mejorTiro(b, suyos); return !!f && (f.margen > P.menteTiro || hypot(L - b[0], b[1]) < 130); })();
      if (P.menteCon > 0 && !paraDefinir && yoPresiono && !hayOrden() && (tenemos || dB < alcance + 2) && !suyos.some((q) => dist(q, b[0], b[1]) < dB - 3)) {
        const h = menteDe(pid).conPelota(yo, b, mios, suyos);
        if (h) {
          if (h.patea) { intenciones.set(pid, { quiero: h.quiero, pared: false, x: h.x * s, y: h.y }); if (h.quiero === "pasar") devolucion.set(pid, { quedan: 40 }); }
          return codificar([h.m[0], h.m[1], h.patea], s);
        }
      }
      if (P.menteArq > 0 && rol === "arq" && !(yoPresiono && dB < alcance + 30)) {
        const h = menteDe(pid).arquero(yo, b, mios, suyos, tenemos);
        if (h) { [mx, my] = irA(yo, h.x, h.y, h.sale ? 4 : 14); return codificar([mx, my, dB < alcance + 1 && b[0] > yo.x], s); }
      }
      if (vaALaPelota) {
        // ¿hacia dónde la quiero mandar?
        let ax = L + 30, ay = 0, quiero = "avanzar";
        const presionado = suyos.some((q) => dist(q, b[0], b[1]) < P.presion);
        const ang = Math.abs(Math.atan2(campo.arcoY - pel[1], L - pel[0]) - Math.atan2(-campo.arcoY - pel[1], L - pel[0]));
        const g = gestion(c, eq); // ganando/perdiendo y cuánto falta: >0 arriesgar, <0 cuidar
        // la chance de gol se mide desde donde la voy a patear (cerca de la pelota, no 20 cuadros después)
        const pT = dB < 90 ? prever(b, Math.min(P.previsor, dB / 2.6)) : pel;
        const tiro = chanceDeGol(pT, suyos);
        // ---- 1. tiro: si la chance de gol alcanza (perdiendo y con poco tiempo, alcanza con menos) ----
        const tiroViejo = hypot(L - pel[0], pel[1]) <= P.tiro && ang >= P.angulo; // la regla simple de antes
        const quiereTirar0 = P.tiroXg >= 1 ? tiro.xg > P.tiroUmbral * (1 - 0.35 * g) && hypot(L - pT[0], pT[1]) <= P.tiro * 1.25
          : P.tiroXg <= 0 ? tiroViejo : (tiro.xg > P.tiroUmbral * (1 - 0.35 * g) && hypot(L - pT[0], pT[1]) <= P.tiro * 1.25) || (tiroViejo && azar() > P.tiroXg);
        const fino = P.pulso > 0 ? mejorTiro(b, suyos) : null;
        const quiereTirar = P.pulso > 0 ? !!fino && b[0] > 0 && (fino.margen > P.tiroM || hypot(L - b[0], b[1]) < 130 || (quiereTirar0 && (P.deLejos > 1 || (P.deLejos > 0 && presionado)))) : quiereTirar0;
        const solo = P.mano > -50 ? manoAMano(pid, yo, b, suyos) : null;
        if (solo) { ax = solo.x; ay = solo.y; quiero = solo.tira ? "tirar" : "avanzar"; }
        else if (quiereTirar) {
          ax = L + 20; ay = tiro.xg > 0 ? tiro.y : 0; quiero = "tirar";
          if (fino) ay = fino.y;
          else if (Math.abs(P.palo) > 0.25 && tiro.xg > P.tiroUmbral * 1.5) { const lado = Math.sign(pel[1]) || 1; ay = (P.palo < 0 ? lado : -lado) * campo.arcoY * 0.6; } // 1er o 2do palo
        } else if (pel[0] > L - P.fondo && Math.abs(pel[1]) > campo.arcoY * 1.1 && ang < P.angulo * 2.5) {
          // ---- 2. centro atrás desde el fondo, sin ángulo: al compañero que llega (o al punto del penal) ----
          const llega = mios.filter((q) => q.id !== pid && q.x > L - 320 && Math.abs(q.y) < campo.arcoY * 2.2).sort((q1, q2) => libreDe(q2) - libreDe(q1))[0];
          ax = llega ? llega.x + llega.vx * 8 : L - 260; ay = llega ? llega.y + llega.vy * 8 : -Math.sign(pel[1]) * 40; quiero = "centro";
        } else {
          // ---- 3. pase (al pie, filtrada, atrás o cambio de frente) contra 4. conducir al espacio / gambeta ----
          const tapado = suyos.some((q) => q.x > pel[0] && q.x - pel[0] < 70 && Math.abs(q.y - pel[1]) < 40);
          const viene = hypot(b[2], b[3]) > 2.4 && dB < alcance + 30 && azar() < P.primera * 0.25; // de primera
          const enMiTercio = fx < P.despeje && presionado && azar() >= P.salir;
          const pase = !enMiTercio && (dB < alcance + 40 || viene || activa(ordenes.toca)) ? elegirPase(pid, b, mios, suyos, presionado, g) : null;
          const conduce = conduccion(pel, suyos, presionado);
          const umbral = (presionado || tapado ? 20 : 95) * (1.2 - P.pase) - (activa(ordenes.toca) ? 250 : 0) - (viene ? 30 : 0);
          if (pase && pase[3] > umbral && pase[3] > conduce.valor * P.conduce) {
            ax = pase[0]; ay = pase[1]; quiero = pase[2] === "filtrada" ? "filtrar" : pase[2] === "cambio" ? "cambiar" : "pasar"; devolucion.set(pid, { id: pase[4], quedan: 40 });
          } else if (presionado && Math.abs(pel[1]) > H - 55 && pel[0] < L - 140 && P.banda > 0 && azar() < P.banda * 0.015
                   && suyos.some((q) => q.x > pel[0] && Math.abs(q.y - pel[1]) < 45 && dist(q, pel[0], pel[1]) < 80)) {
            ax = pel[0] + 150; ay = Math.sign(pel[1]) * (H + 12); quiero = "pared";   // pegado a la banda: contra la pared
          } else if (fx < P.despeje && presionado && conduce.espacio < 45) {
            ax = b[0] + 400; ay = b[1] > 0 ? H * 0.95 : -H * 0.95; quiero = "despejar"; // en mi tercio, encerrado: afuera
          } else if (conduce.valor > 0 && (conduce.espacio >= 30 || !presionado || azar() >= P.revienta)) {
            // conducir hacia el espacio libre (con gambeta si hay uno adelante): no se patea, se lleva
            ax = conduce.x * (1 - P.directo) + (L + 30) * P.directo; ay = conduce.y * (1 - P.directo); quiero = conduce.gambeta && P.directo < 0.5 ? "gambeta" : "avanzar";
          } else if (presionado && azar() >= P.revienta) {
            const r = suyos.slice().sort((q1, q2) => dist(q1, pel[0], pel[1]) - dist(q2, pel[0], pel[1]))[0];
            const lado = pel[1] - r.y >= 0 ? 1 : -1;
            ax = pel[0] + 110; ay = clamp(pel[1] + lado * 90, -H + 20, H - 20); quiero = "avanzar"; // protegerla
          }
        }
        // órdenes del compañero: «pasámela» / «pared» → se la doy ya; «mom» → la aguanto
        if (activa(ordenes.tira) && miRango === 0) { ax = L + 20; ay = (Math.sign(pel[1]) || 1) * campo.arcoY * 0.5 * (P.palo > 0.25 ? -1 : 1); quiero = "tirar"; }
        const pide = activa(ordenes.pasame) ? ordenes.pasame : activa(ordenes.pared) ? ordenes.pared : null;
        const quien = pide && pide.id !== pid ? mios.find((q) => q.id === pide.id) : null;
        if (quien && miRango === 0) { ax = quien.x + quien.vx * 8; ay = quien.y + quien.vy * 8; quiero = "pasar"; }
        else if (activa(ordenes.mom) && miRango === 0) { ax = pel[0] - 120; ay = pel[1] * 0.8; quiero = "avanzar"; }
        // aguantar: si un rival la tiene dominada y yo no llego primero, no me tiro; me paro entre él y el arco
        const conLaPelota = suyos.filter((q) => dist(q, b[0], b[1]) < alcance + 6).sort((a, z) => dist(a, b[0], b[1]) - dist(z, b[0], b[1]))[0];
        if (conLaPelota && P.aguanta > 0 && rol !== "arq" && !quien && dB > alcance - 1 && dist(conLaPelota, b[0], b[1]) < dB) {
          const gx = -L - b[0], gy = -b[1] * 0.6, gn = hypot(gx, gy) || 1;
          const sep = campo.rJug + campo.rPel + 6 + P.aguanta * 34;
          const qx = b[0] + (gx / gn) * sep, qy = b[1] + (gy / gn) * sep;
          // si la pelota se le despegó (o viene hacia mí), ahí sí voy a buscarla
          const suelta = dist(conLaPelota, b[0], b[1]) > alcance + 3 || ((b[2] * -gx + b[3] * -gy) / gn) < -1.2;
          if (!suelta) {
            [mx, my] = irA(yo, qx, qy, 10);
            return codificar([mx, my, dB < alcance + 1], s);
          }
        }
        // 50/50: pelota quieta entre yo y un rival. Si sigue trabada, la toco ya (si no sale para mi arco) en vez de
        // temblar al lado esperando el ángulo perfecto
        const trabada = dB < alcance + 3 && hypot(b[2], b[3]) < 1.6 && suyos.some((q) => dist(q, b[0], b[1]) < alcance + 6);
        const tr = (traba.get(pid) || 0) + (trabada ? 1 : -traba.get(pid) || 0);
        traba.set(pid, trabada ? tr : 0);
        if (trabada && tr > 12) {
          const kx0 = (b[0] - yo.x) / (dB || 1);
          // empujo hacia la pelota (y un poco hacia adelante) y pateo si no va para mi arco
          [mx, my] = irA(yo, b[0] + 12, b[1], 2);
          if (kx0 > -0.25 || tr > 40) { intenciones.set(pid, { quiero: "destrabar", x: b[0] * s, y: b[1] }); return codificar([mx, my, true], s); }
          // si apunta a mi arco, me corro de costado para patear desde el otro lado
          [mx, my] = irA(yo, b[0] - 25, b[1] + (yo.y > b[1] ? 20 : -20), 2);
          return codificar([mx, my, false], s);
        }
        // ponerse detrás de la pelota mirando hacia (ax, ay). Cerca de la pelota se apunta a donde va a estar cuando la
        // toque (no 20 cuadros después): si no, la patada sale torcida
        const pc = dB < 90 && P.apunta > 0 ? prever(b, Math.min(P.previsor, dB / 2.6)) : pel;
        const ux0 = ax - pc[0], uy0 = ay - pc[1], un = hypot(ux0, uy0) || 1, ux = ux0 / un, uy = uy0 / un;
        const atras = campo.rJug + campo.rPel + P.detras;
        const px = pc[0] - ux * atras, py = pc[1] - uy * atras;
        // ¿estoy del lado correcto? (detrás de la pelota respecto al objetivo)
        const rel = ((yo.x - b[0]) * ux + (yo.y - b[1]) * uy) / (dB || 1);
        let tx = px, ty = py;
        if (rel > -0.2 && dB < atras + 40) {
          // estoy adelante de la pelota: la rodeo por el costado
          // el lado por el que la rodeo no cambia a cada cuadro (si no, tiembla al lado de la pelota)
          let lado = (yo.x - b[0]) * -uy + (yo.y - b[1]) * ux > 0 ? 1 : -1;
          const lp = ladoRodeo.get(pid);
          if (lp && lp.lado !== lado && lp.cuenta < 20) { lado = lp.lado; lp.cuenta++; } else ladoRodeo.set(pid, { lado, cuenta: 0 });
          tx = b[0] - ux * atras * 0.6 + -uy * lado * (atras + 6);
          ty = b[1] - uy * atras * 0.6 + ux * lado * (atras + 6);
        } else if (dist(yo, px, py) < 14 || (rel < -0.6 && dB < atras + 12)) {
          // alineado: empujo hacia el objetivo
          tx = b[0] + ux * 40; ty = b[1] + uy * 40;
        }
        [mx, my] = irA(yo, tx, ty, 6);
        if (solo) [mx, my] = solo.m;
        // precisión: en un pase, patea recién cuando el error en el compañero es chico (más lejos, más fino)
        const dObj = hypot(ax - pel[0], ay - pel[1]);
        // con un rival encima no hay tiempo de afinar: alcanza con lo de siempre
        // con un rival encima afina menos, pero nunca más de ~30 px de error en el compañero
        const esPase = quiero === "pasar" || quiero === "filtrar";
        const necesita = !esPase ? P.alinear : rivalMasCerca > 10 * (1 - P.fino) + 6
          ? Math.max(P.alinear, Math.cos(Math.atan((14 + 16 * (1 - P.seguro)) / Math.max(dObj, 40))) * P.fino + P.alinear * (1 - P.fino))
          : Math.max(P.alinear, Math.cos(Math.atan(30 / Math.max(dObj, 40))));
        // la patada sale en la dirección jugador→pelota, sumada a lo que ya traía la pelota: miro la dirección que va a salir
        const kx = (b[0] - yo.x) / (dB || 1) * campo.fuerza + b[2] * 0.5, ky = (b[1] - yo.y) / (dB || 1) * campo.fuerza + b[3] * 0.5;
        const alineado = P.apunta > 0 ? (kx * ux + ky * uy) / (hypot(kx, ky) || 1) > necesita : (((b[0] - yo.x) * ux + (b[1] - yo.y) * uy) / (dB || 1)) > necesita;
        if (solo) patea = solo.tira;
        else if (dB < alcance + 2 && alineado && quiero !== "avanzar" && quiero !== "gambeta") patea = true;
        // puntería fina: me acomodo y pateo recién cuando sale adonde quiero (con un rival encima acepto más error)
        const pulso = quiero === "tirar" ? P.pulso : ["pasar", "filtrar", "cambiar", "centro"].includes(quiero) ? P.pulsoP * 1.5 : 0;
        const apunto = pulso > 0 && !solo ? acomodarme(yo, b, ax, ay) : null;
        if (pulso > 0 && !solo) {
          patea = false;
          const va = dB < alcance + 8 ? (acomodando.get(pid) || 0) + 1 : 0; acomodando.set(pid, va);
          if (apunto) { [mx, my] = apunto.m; patea = apunto.toca && apunto.error < pulso * (rivalMasCerca < 7 ? 2.5 : 1) * (1 + P.apura * va); }
        } else acomodando.delete(pid);
        // si un rival está por sacármela: en mi campo la saco; si no, solo si sale para adelante y no se la regalo a otro
        if (!patea && !solo && dB < alcance + 1 && rivalMasCerca < 8) {
          const dirx = (b[0] - yo.x) / (dB || 1), diry = (b[1] - yo.y) / (dB || 1);
          const destino = [b[0] + dirx * 300, b[1] + diry * 300];
          // revienta: cuánto prefieren sacarla para adelante igual (antes de que se la roben) aunque no vaya a nadie
          if ((fx < P.despeje + 0.1 && dirx > 0.2) || (dirx > 0.3 && margenCamino(b, destino[0], destino[1], suyos) > 6)
              || (dirx > 0.2 && azar() < P.revienta)) { patea = true; if (quiero === "avanzar") quiero = "sacarla"; }
        }
        // lo que quiso hacer queda anotado: el analizador lo compara con lo que detecta en la rec (aprenden entre las dos)
        if (patea) intenciones.set(pid, { quiero, pared: !!(quien && activa(ordenes.pared)), x: ax * s, y: ay });
      } else if (rol === "arq") {
        // parado sobre la línea entre la pelota y el centro del arco (tapa el ángulo); achica (sale hacia la pelota)
        // cuanto más cerca viene un rival con la pelota y nadie lo frena, sin pasarse para que no lo piquen
        const pf = prever(b, 6), gx = pf[0] + L, gy = pf[1], dg = hypot(gx, gy) || 1;
        const rivalLleva = suyos.some((q) => dist(q, b[0], b[1]) < alcance + 10);
        const solo = rivalLleva && !mios.some((q) => q.id !== pid && q.x < b[0] && Math.abs(q.y - b[1]) < 90 && q.x > -L + 20);
        const cerca = clamp((L * 1.1 - dg) / (L * 0.8), 0, 1);           // 0 lejos, 1 encima del arco
        let r = 2 * L * P.arquero + (solo ? P.achica : P.achica * 0.4) * cerca * campo.arcoY * 1.8;
        r = Math.min(r, dg - (campo.rJug + campo.rPel + 12), campo.arcoY * 2.6);
        const x = -L + (gx / dg) * Math.max(r, 8), y = clamp((gy / dg) * Math.max(r, 8), -campo.arcoY * 1.1, campo.arcoY * 1.1);
        [mx, my] = irA(yo, x, y, 12);
        if (dB < alcance + 1) patea = true;
      } else {
        // sin la pelota: los lugares de la formación se mueven con la pelota y se reparten entre los que no van a ella
        const [tx0, ty0, rolLugar] = miLugar(c, pid, eq, b, mios, suyos, tenemos, ordenMios);
        let tx = tx0, ty = ty0;
        // «volvé»: los que quedaron adelante de la pelota bajan a ayudar (entre la pelota y nuestro arco)
        const vuelve = activa(ordenes.volve) && rolLugar !== "arq" && yo.x > b[0] - 40;
        if (vuelve) { tx = Math.min(tx, b[0] - 110); ty = ty * 0.5 + b[1] * 0.5; }
        // apoyo cercano: con la pelota nuestra, el compañero más cerca del que la lleva (dos si somos 4 o más) se muestra
        // cerca, con la línea de pase limpia, en vez de irse a su lugar lejos (aunque el que la lleva "ocupe" su puesto)
        if (tenemos && P.cerca > 0 && rolLugar !== "arq" && !vuelve) {
          const lleva = ordenMios[0];
          const apoyos = mios.filter((q) => q.id !== lleva.id && (puestos.get(q.id) || [])[0] !== "arq")
            .sort((a, z) => dist(a, lleva.x, lleva.y) - dist(z, lleva.x, lleva.y)).slice(0, mios.length >= 4 ? 2 : 1);
          const k = apoyos.findIndex((q) => q.id === pid);
          if (k >= 0 && dist(yo, lleva.x, lleva.y) < 320) {
            let mejorP = null, vmax = -Infinity;
            for (let a = -110; a <= 110; a += 22) {
              for (const r of [95, 135]) {
                const ang = (a * Math.PI) / 180, px = clamp(b[0] + Math.cos(ang) * r, -L + 40, L - 40), py = clamp(b[1] + Math.sin(ang) * r, -H + 20, H - 20);
                const linea = margenCamino(b, px, py, suyos);
                const solo = Math.min(...suyos.map((q) => dist(q, px, py)), 200);
                const otro = apoyos.find((q) => q.id !== pid), choca = otro ? Math.max(0, 90 - dist(otro, px, py)) : 0;
                const v = Math.min(linea, 20) * 4 + solo * 0.5 + (px - b[0]) * 0.25 - dist(yo, px, py) * 0.35 - choca * 2 - (k === 1 ? Math.abs(a) < 30 ? 30 : 0 : 0);
                if (v > vmax) { vmax = v; mejorP = [px, py]; }
              }
            }
            if (mejorP) { tx = tx * (1 - P.cerca) + mejorP[0] * P.cerca; ty = ty * (1 - P.cerca) + mejorP[1] * P.cerca; }
          }
        }
        if (tenemos && rolLugar !== "arq" && !vuelve) {
          const lleva = ordenMios[0], llevaLibre = lleva && Math.min(...suyos.map((r) => dist(r, lleva.x, lleva.y)), 999) > 45;
          // desmarque de ruptura: el que la lleva puede pasar → el de arriba pica al espacio a la espalda del último defensor
          if (rolLugar === "del" && llevaLibre && P.ruptura > 0 && lleva.id !== pid) {
            const ultimo = suyos.filter((r) => (r.x < L - 40)).reduce((m, r) => Math.max(m, r.x), -L);
            const carril = [-0.55, -0.2, 0.2, 0.55].map((f) => f * H).sort((a, z) =>
              Math.min(...suyos.map((r) => Math.abs(r.y - z))) - Math.min(...suyos.map((r) => Math.abs(r.y - a))))[0];
            const rx = Math.min(L - 70, Math.max(ultimo + 60, yo.x + 40)), ry = carril;
            if (rx > yo.x - 20) { tx = tx * (1 - P.ruptura) + rx * P.ruptura; ty = ty * (1 - P.ruptura) + ry * P.ruptura; }
          }
          // amplitud: los de las bandas se abren para estirar a la defensa
          const pu = puestos.get(pid) || ["med", 0, 0];
          if (P.amplitud > 0 && Math.abs(pu[2]) > 0.25 && rolLugar !== "def") ty = ty * (1 - P.amplitud * 0.6) + Math.sign(pu[2]) * H * 0.78 * P.amplitud * 0.6;
          // vigilancia: atacando, el último de atrás (dos si somos 5 o más) se queda cubriendo detrás de la pelota
          const fondo = mios.filter((q) => (puestos.get(q.id) || [])[0] !== "arq" && q.id !== lleva.id).sort((a, z) => a.x - z.x).slice(0, mios.length >= 5 ? 2 : 1);
          if (P.vigila > 0 && mios.length >= 3 && fondo.some((q) => q.id === pid)) tx = Math.min(tx, b[0] - 140 * P.vigila - 40);
        } else if (!tenemos && rolLugar !== "arq" && P.repliegue > 0 && !contra && yo.x > b[0] && dB > 120) {
          // repliegue: al perderla, los que quedaron adelante de la pelota vuelven por el centro
          tx = Math.min(tx, b[0] - 60 * P.repliegue); ty = ty * (1 - 0.3 * P.repliegue);
        }
        // pared: acabo de pasarla → sigo corriendo al espacio adelante para que me la devuelvan
        const dv = devolucion.get(pid);
        if (dv && dv.quedan-- > 0 && tenemos && rolLugar !== "arq" && P.pared > 0) {
          const sx = Math.min(yo.x + 150, L - 60), sy = clamp(yo.y * 0.75, -H + 30, H - 30);
          tx = tx * (1 - P.pared) + sx * P.pared; ty = ty * (1 - P.pared) + sy * P.pared;
        } else if (dv && dv.quedan <= 0) devolucion.delete(pid);
        // cortina: si la tenemos y un rival viene de atrás a sacársela al compañero, el que está más cerca se le cruza
        if (tenemos && P.cortina > 0 && rolLugar !== "arq") {
          const lleva = ordenMios[0];
          const caza = lleva && suyos.filter((r) => dist(r, lleva.x, lleva.y) < 110 && r.x < lleva.x + 10).sort((a, z) => dist(a, lleva.x, lleva.y) - dist(z, lleva.x, lleva.y))[0];
          if (caza) {
            const yo2 = mios.filter((q) => q.id !== lleva.id && (puestos.get(q.id) || [])[0] !== "arq").sort((a, z) => dist(a, caza.x, caza.y) - dist(z, caza.x, caza.y))[0];
            if (yo2 && yo2.id === pid && dist(yo, caza.x, caza.y) < 160 * P.cortina + 40) {
              const cx = caza.x + (lleva.x - caza.x) * 0.45, cy = caza.y + (lleva.y - caza.y) * 0.45;
              tx = tx * 0.2 + cx * 0.8; ty = ty * 0.2 + cy * 0.8;
            }
          }
        }
        // marcar: sin la pelota, me pego (del lado del arco) al rival de mi zona que nadie marca
        if (!tenemos && P.marca > 0 && rolLugar !== "arq") {
          const m = marcaDe(c, pid, eq, b, mios, suyos, ordenMios);
          if (m) { const k = P.marca; tx = tx0 * (1 - k) + m[0] * k; ty = ty0 * (1 - k) + m[1] * k; }
        }
        // «mostrate»: el más cerca de la pelota (que no la tiene) se abre para recibir, aunque no la tengamos todavía
        const segundo = ordenMios.find((q) => q.id !== ordenMios[0]?.id && (puestos.get(q.id) || [])[0] !== "arq");
        if (activa(ordenes.mostrate) && segundo && segundo.id === pid) { const k = P.muestra; P.muestra = 2; [tx, ty] = mostrarse(tx, ty, b, suyos, rolLugar); P.muestra = k; }
        else if (tenemos && P.muestra > 0) [tx, ty] = mostrarse(tx, ty, b, suyos, rolLugar);
        // ocupar el espacio vacío: si quedo pegado a un compañero (o vamos los dos al mismo lugar), me corro
        if (P.separa > 0 && rolLugar !== "arq") {
          const lejos = 110 * Math.min(1.6, P.separa);
          let ex = 0, ey = 0;
          for (const q of mios) {
            if (q.id === pid) continue;
            const qx = q.x + q.vx * 12, qy = q.y + q.vy * 12, d = hypot(tx - qx, ty - qy);
            if (d < lejos) { const k = (lejos - d) / lejos; ex += ((tx - qx) / (d || 1)) * k * lejos * 0.7; ey += ((ty - qy) / (d || 1)) * k * lejos * 0.7; }
          }
          tx += ex; ty += ey;
        }
        // desmarque propio: parte de la idea del equipo (tx, ty) y desde ahí busca solo dónde le pueden dar un buen pase.
        // El último hombre no: ese cubre
        if (P.menteSin > 0 && tenemos && rolLugar !== "arq" && !activa(ordenes.volve) && !activa(ordenes.mostrate)) {
          const lleva = ordenMios[0], atras = mios.filter((q) => (puestos.get(q.id) || [])[0] !== "arq" && q.id !== lleva.id).sort((a, z) => a.x - z.x).slice(0, mios.length >= 6 ? 2 : 1);
          if (!(mios.length >= 3 && P.cubre > 0 && atras.some((q) => q.id === pid))) {
            const h = menteDe(pid).sinPelota(yo, b, lleva, mios, suyos, [tx, ty], rolLugar, false, reloj); tx = h.x; ty = h.y;
          }
        }
        [mx, my] = irA(yo, clamp(tx, -L + 20, L - 20), clamp(ty, -H + 15, H - 15), 30);
        if (dB < alcance && b[0] > yo.x) patea = true;
      }
      return codificar([mx, my, patea], s);
    }

    return {
      nivel: opciones.nivel || "max",
      params: P, // se puede cambiar en vivo (los consejos del chat de Entrenar)
      intencion: (pid) => intenciones.get(pid) || null,
      decidir(cuadro, pid) {
        const antes = reloj; reloj = (cuadro.t || 0) * 60; // en cuadros de juego, decida cada cuánto decida
        if (reloj < antes) sostiene = 0;
        memoria.push(cuadro);
        if (memoria.length > cfg.demora + 1) memoria.shift();
        if (quedan-- > 0) return ultima;
        quedan = Math.max(0, Math.round(cfg.cambia / 2) - 1);
        // lejos de la jugada, una persona no cambia de tecla en cada cuadro: sostiene la dirección un ratito
        if (P.calma > 0) {
          const q = cuadro.p.find((z) => z[0] === pid);
          if (q && cuadro.s === 1) {
            const d = hypot(q[2] - cuadro.b[0], q[3] - cuadro.b[1]), espera = d > 260 ? P.calma * 1.6 : d > 90 ? P.calma : 0;
            const viene = cuadro.b[2] * (q[2] - cuadro.b[0]) + cuadro.b[3] * (q[3] - cuadro.b[1]) > 3 * d; // la pelota viene fuerte hacia mí
            if (!viene && reloj < sostiene + espera - 0.5) return ultima;
            sostiene = reloj;
          }
        }
        let visto = memoria[0];
        if (P.menteCon > 0 && cfg.demora) {
          // reaccionar tarde es a lo que hacen los demás: la pelota y a uno mismo se los siente en el momento, y a los otros
          // se los sigue con la vista por donde venían
          const d = Math.min(cfg.demora, memoria.length - 1), yo = cuadro.p.find((q) => q[0] === pid);
          visto = { ...cuadro, p: memoria[0].p.map((q) => (q[0] === pid && yo ? yo : [q[0], q[1], q[2] + q[4] * d * 0.8, q[3] + q[5] * d * 0.8, q[4], q[5]])) };
        }
        let t = decidirCerebro(visto, pid);
        if (P.menteCon > 0) return (ultima = t); // con mente, el nivel se nota en lo que elige y en lo que tarda, no en temblar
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
    const conc = g.goalConcedingTeam;
    // marcador y reloj: para gestionar el partido (ganando con poco tiempo se cuida; perdiendo se arriesga)
    const lim = (g.timeLimit || (sala.state && sala.state.timeLimit) || 0) * 60;
    return { b: [b.pos.x, b.pos.y, b.speed.x, b.speed.y], p, s: g.state, saca: conc && typeof conc === "object" ? conc.id : conc || 1,
      goles: (g.redScore || 0) + (g.blueScore || 0), m: [g.redScore || 0, g.blueScore || 0], t: g.timeElapsed || 0, tl: lim };
  }

  const exportar = { crearJugadorIA, crearCerebro, paramsPara, campoDe, cuadroDe, fila, probabilidades, teclasDe, NIVELES, PARAMS_BASE, FORMACIONES, NOMBRE_PUESTO };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.JugadorIA = exportar;
})(typeof self !== "undefined" ? self : this);
