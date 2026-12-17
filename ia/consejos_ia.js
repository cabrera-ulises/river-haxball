// Entender lo que le decís a la IA en el chat de Entrenar ("pasala más", "no vayan todos a la pelota"...) y pasarlo a
// cambios en sus números. Sin internet ni IA de texto: reglas con las palabras que se usan en el club.
(function (raiz) {
  const RANGO = { tiro: [120, 650], pase: [0, 1], presion: [20, 160], apoyo: [0, 2], adelanta: [0, 1], cierra: [0, 1], arquero: [0.01, 0.2],
    sale: [0.05, 0.45], despeje: [0, 0.45], fondo: [40, 300], saqueMedio: [0, 1], saqueAtras: [0, 1], muestra: [0, 2], rota: [0, 1], alinear: [0.5, 0.98], palo: [-1, 1], angulo: [0.02, 0.4] };
  const sin = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const menos = /\b(menos|no tanto|dej[ae]n? de|nunca|no\b)/;
  // [cómo lo reconoce, qué cambia si es "más", qué cambia si es "menos", qué contesta]
  const REGLAS = [
    [/\barquero|\bgk\b|\barco\b/, null, null, null, (t) => /no salga|quede|se quede|no salir|en el arco|abajo del arco/.test(t)
      ? [{ sale: -0.08, arquero: -0.02 }, "El arquero va a salir menos y quedarse más en el arco."]
      : /salga|salir|achique|anticip/.test(t) ? [{ sale: 0.08, arquero: 0.02 }, "El arquero va a salir más a cortar."] : null],
    [/saque|sacar|arranque/, null, null, null, (t) => /medio|volante|5\b|pique|picar/.test(t) ? [{ saqueMedio: 0.85 - 0.5, saqueAtras: 0 }, "En el saque va a sacar un volante para que pique el 9."]
      : /9|nueve|delantero|tener|atras|tranqui|chill/.test(t) ? [{ saqueMedio: -0.4, saqueAtras: 0.3 }, "En el saque va a sacar el 9 y tocarla para atrás para tenerla."] : null],
    [/todos a la pelota|amontonan|amontonen|van todos|vayan todos|todos encima|enjambre/, null, null, null, () => [{ apoyo: -0.6, rota: 0.15 }, "Va a ir uno solo a la pelota; los demás cubren su zona."]],
    [/muestr|desmarc|libre|ofrez|para recibir|pidan/, { muestra: 0.35 }, { muestra: -0.35 }, ["Se van a mostrar más para el pase.", "Se van a quedar más en su lugar."]],
    [/rot|cubr|intercamb|cambien de puesto|tapen el hueco/, { rota: 0.25 }, { rota: -0.35 }, ["Van a rotar más: el que esté cerca cubre el puesto que quedó libre.", "Cada uno va a quedarse más en su puesto."]],
    [/pas[ae]|pasala|pasen|toc|asist|juego de pase/, { pase: 0.15 }, { pase: -0.15 }, ["Van a pasar más la pelota.", "Van a pasar menos y encarar más."]],
    [/gambet|encar|lujo|regat/, { pase: -0.12 }, { pase: 0.12 }, ["Van a encarar más y pasar un poco menos.", "Van a gambetear menos y soltarla antes."]],
    [/de lejos|desde lejos|larga distancia/, { tiro: 70 }, { tiro: -70 }, ["Van a tirar desde más lejos.", "Van a tirar solo de cerca."]],
    [/de cerca|mas cerca|acerc.*tir|entrar al area/, { tiro: -70 }, { tiro: 70 }, ["Van a buscar tirar más de cerca.", "Van a tirar desde más lejos."]],
    [/tir[ae]|tiren|pate|remat|defin|al arco/, { tiro: 50, alinear: -0.04 }, { tiro: -50 }, ["Van a tirar más al arco.", "Van a tirar menos y buscar mejor la jugada."]],
    [/centr/, { fondo: 40 }, { fondo: -40 }, ["Van a tirar el centro atrás antes, desde más lejos del fondo.", "Van a llegar más al fondo antes de centrar."]],
    [/despej|revent|sacala|sacarla|sin riesgo/, { despeje: 0.08 }, { despeje: -0.08 }, ["Atrás la van a sacar más rápido, sin riesgo.", "Atrás van a intentar salir jugando más."]],
    [/presion|apret|marc|vayan a buscar|recuper|encima/, { presion: 20, apoyo: 0.3 }, { presion: -20, apoyo: -0.3 }, ["Van a presionar más arriba.", "Van a presionar menos y esperar."]],
    [/sub[ae]n|subir|adelant|ataqu|mas arriba|achiquen/, { adelanta: 0.12 }, { adelanta: -0.12 }, ["El equipo se va a adelantar más con la pelota.", "El equipo se va a quedar más atrás."]],
    [/baj[ae]n|bajar|atras|defend|cuid|replieg|cierr/, { cierra: 0.15, adelanta: -0.08 }, { cierra: -0.15 }, ["Van a bajar y cerrar más cuando no la tienen.", "Van a cerrar menos atrás."]],
  ];
  function entender(texto) {
    const t = sin(texto || ""), cambios = {}, respuestas = [];
    for (const [re, mas, men, frases, especial] of REGLAS) {
      const m = t.match(re);
      if (!m) continue;
      // el "no" o "menos" cuenta solo si está pegado a lo que reconoció ("pasala más y no vayan todos" no es "pasá menos")
      const antes = t.slice(Math.max(0, m.index - 14), m.index), despues = t.slice(m.index + m[0].length, m.index + m[0].length + 14);
      const esMenos = /\b(no|nunca|dej[ae]n? de)\s+((la|lo|le|se|te|me|tan)\s+)?$/.test(antes) || /^\w*\s*(menos|no tanto)\b/.test(despues);
      if (especial) { const r = especial(t); if (r) { sumar(cambios, r[0]); respuestas.push(r[1]); } continue; }
      sumar(cambios, esMenos ? men : mas); respuestas.push(frases[esMenos ? 1 : 0]);
    }
    const quien = /rival|contrari|ellos|los otros|azul/.test(t) ? "rivales" : "compañeros"; // si no dice a quién, le habla a su equipo
    return { cambios, respuestas, quien, entendido: respuestas.length > 0 };
  }
  function sumar(a, b) { for (const k in b || {}) a[k] = (a[k] || 0) + b[k]; return a; }
  // aplicar los cambios a los números (con sus topes)
  function aplicar(params, cambios) {
    const p = { ...params };
    for (const k in cambios) { const [lo, hi] = RANGO[k] || [-Infinity, Infinity]; p[k] = Math.min(hi, Math.max(lo, (p[k] ?? 0) + cambios[k])); }
    return p;
  }
  // ---- órdenes del momento y retos (lo que se dice en una sala): «pasámela», «ahí mostrate», «mom», «pared», «era pared», «ego», «rf», «q» ----
  // devuelve { orden, segundos, cambios, respuesta } o null si no es nada de esto
  function orden(texto, azar = Math.random) {
    const t = sin(texto || "").trim();
    const r = (l) => uno(l, azar);
    if (/^(q+|que|\?+|ke)$/.test(t)) return { respuesta: r(["¿qué?", "q pasó?", "qué cosa", "?"]) };
    if (/\brf\b/.test(t) && !/hac[eé]|tira|meta/.test(t)) return { respuesta: r(["rf", "jajaja rf", "re rf", "q rf", "rfff"]) };
    if (/\bera pared\b|\btenias que (tirar|hacer) (la )?pared|\bpared!*$/.test(t) && /\bera\b|tenias/.test(t))
      return { cambios: { pase: 0.08, muestra: 0.15 }, respuesta: r(["uh sí, perdón", "tenés razón", "sí era pared, mb", "uh la vi tarde"]) };
    if (/(era|tenias que (tirar|ir)|tir[aá]|pate[aá]).{0,6}(1er|primer|1ro|1°)\s*palo/.test(t) || /^(al )?(1er|primer) palo/.test(t))
      return { cambios: { palo: -0.7 }, respuesta: r(["uh sí, primer palo", "ok, al primero", "tenés razón, la próxima al 1ro"]) };
    if (/(era|tenias que (tirar|ir)|tir[aá]|pate[aá]).{0,6}(2do|segundo|2°)\s*palo/.test(t) || /^(al )?(2do|segundo) palo/.test(t))
      return { cambios: { palo: 0.7 }, respuesta: r(["uh sí, segundo palo", "ok, cruzada", "la próxima al 2do"]) };
    if (/\bera al arco\b|era tiro|ten[ií]as que (tirar|patear)|por qu[eé] no (tiraste|pateaste)|era pa(ra)? (tirar|patear)/.test(t))
      return { cambios: { tiro: 60, angulo: -0.02 }, respuesta: r(["uh sí, era al arco", "tenés razón, tenía que patear", "mb, la próxima le pego"]) };
    if (/^peg[aá]le|^pate[aá]|^tir[aá](la)?\b|^dale que es tuya|^al arco/.test(t))
      return { orden: "tira", segundos: 2, respuesta: r(["ahí va", "le pego", "va", "toma"]) };
    if (/\bego\b|egois|morf[oó]n|morf[aá]s|comil[oó]n|no la pas[aá]s|chup[aá]s/.test(t))
      return { cambios: { pase: 0.15 }, respuesta: r(["uh perdón jaja", "ok la largo antes", "mb, la suelto", "jaja bueno"]) };
    if (/pas[aá]mela|pasame(la)?\b|d[aá]mela|dame la|ac[aá]\b|la quiero|toc[aá]mela|aca estoy|ac[aá] estoy|^solo!*$|estoy solo/.test(t) && !/m[aá]s|menos/.test(t))
      return { orden: "pasame", segundos: 3, respuesta: r(["ahí va", "tomá", "va", "ahí te la doy", "tuya"]) };
    if (/\bpared\b|tir[aá]la a la pared|una pared/.test(t))
      return { orden: "pared", segundos: 4, respuesta: r(["dale, te la devuelvo", "ok pared", "ahí", "va"]) };
    if (/\bmom\b|momento|aguant[aá]|esper[aá]|calma|tranqui|pausa|despacio/.test(t) && !/m[aá]s/.test(t))
      return { orden: "mom", segundos: 2.5, respuesta: r(["ok", "la aguanto", "tranqui", "dale"]) };
    if (/mostrate|ahi mostrate|ofrecete|aparec[eé]|desmarcate|ponete|abrite/.test(t))
      return { orden: "mostrate", segundos: 3, respuesta: r(["ahí voy", "dale", "voy", "ahí me abro", "ok"]) };
    return null;
  }

  // ---- que conteste como un jugador más (corto, como en el chat de una sala) ----
  const uno = (l, azar = Math.random) => l[Math.floor(azar() * l.length)];
  const OK = ["dale", "ok", "de una", "listo", "ahí va", "va", "joya", "oka", "sisi", "dale dale", "ok ok", "entendido"];
  const QUE = { // lo que dice según qué le pediste (más / menos)
    pase: [["la toco más", "juego más simple", "la suelto antes"], ["encaro más", "me la quedo un poco más"]],
    apoyo: [["voy a apretar con vos", "salgo a buscarla también"], ["voy uno solo, los demás cubro", "me quedo en mi zona"]],
    tiro: [["pateo más", "le pego de más lejos"], ["pateo solo si estoy cerca", "busco mejor el tiro"]],
    presion: [["aprieto arriba", "salgo a presionar"], ["espero más atrás"]],
    adelanta: [["subo más", "me adelanto"], ["me quedo más atrás"]],
    cierra: [["bajo a cerrar", "cubro atrás"], ["cierro menos"]],
    muestra: [["me muestro más", "me desmarco para que me la des"], ["me quedo en el lugar"]],
    rota: [["roto, si queda un hueco lo cubro", "cubro el puesto que quede libre"], ["me quedo en mi puesto"]],
    sale: [["salgo más a cortar"], ["me quedo en el arco"]],
    saqueMedio: [["saco yo y que pique el 9"], ["saca el 9 y la tenemos"]],
    despeje: [["la revoleo si hay riesgo"], ["salgo jugando"]],
    fondo: [["tiro el centro antes"], ["llego más al fondo"]],
  };
  function charlar(texto, r, azar = Math.random) {
    const t = sin(texto || "").trim();
    if (r && r.entendido) {
      const k = Object.keys(r.cambios).find((x) => QUE[x]);
      const que = k ? uno(QUE[k][r.cambios[k] >= 0 ? 0 : 1], azar) : "";
      return azar() < 0.35 || !que ? uno(OK, azar) : `${uno(OK, azar)}, ${que}`;
    }
    if (/^(hola|buenas|wenas|que tal|q tal|hey|ey|holis)\b/.test(t)) return uno(["buenas", "hola jaja", "qué onda", "buenas buenas", "wenas"], azar);
    if (/(golazo|crack|bien ahi|buena|genio|grande|maquina|idolo|bien jugado|bien\b|vamos)/.test(t)) return uno(["jaja gracias", "vamos!!", "eso", "jajaja", "dale que la damos vuelta", "uff"], azar);
    if (/(mal[oai]s?\b|malisim|manco|horrible|inutil|boludo|pelotudo|nabo|bot\b|muerto|tronco|patadura)/.test(t)) return uno(["perdón jaja", "uh bueno", "tranqui que ahora la meto", "ya fue, la próxima", "bueno che"], azar);
    if (/(perdon|sorry|mb\b|mala mia)/.test(t)) return uno(["tranqui", "no pasa nada", "todo bien"], azar);
    if (/\?\s*$/.test(t)) return uno(["¿qué?", "ni idea jaja", "no sé", "eh?", "qué cosa?"], azar);
    return uno(["¿qué?", "no te entendí", "q?", "eh?", "no entendí jaja, decime qué hago", "cómo?", "?"], azar);
  }

  const exportar = { entender, aplicar, sumar, charlar, orden, RANGO };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.ConsejosIA = exportar;
})(typeof self !== "undefined" ? self : this);
