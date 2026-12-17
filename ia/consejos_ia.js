// Entender lo que le decís a la IA en el chat de Entrenar ("pasala más", "no vayan todos a la pelota"...) y pasarlo a
// cambios en sus números. Sin internet ni IA de texto: reglas con las palabras que se usan en el club.
(function (raiz) {
  const RANGO = { separa: [0, 2], seguro: [0, 1], fino: [0, 1], revienta: [0, 1], cerca: [0, 1], banda: [0, 1], cortina: [0, 1], escalona: [0, 1], pasaAtras: [0, 1], primera: [0, 1], marca: [0, 1], aguanta: [0, 1], achica: [0, 1], tiro: [120, 650], pase: [0, 1], presion: [20, 160], apoyo: [0, 2], adelanta: [0, 1], cierra: [0, 1], arquero: [0.01, 0.2],
    sale: [0.05, 0.45], despeje: [0, 0.45], fondo: [40, 300], saqueMedio: [0, 1], saqueAtras: [0, 1], muestra: [0, 2], rota: [0, 1], alinear: [0.5, 0.98], palo: [-1, 1], angulo: [0.02, 0.4] };
  const sin = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const menos = /\b(menos|no tanto|dej[ae]n? de|nunca|no\b)/;
  // [cómo lo reconoce, qué cambia si es "más", qué cambia si es "menos", qué contesta]
  const REGLAS = [
    [/\barquero|\bgk\b|\barco\b|achic/, null, null, null, (t) => /no salga|quede|se quede|no salir|en el arco|abajo del arco|no achique|achique menos/.test(t)
      ? [{ sale: -0.08, arquero: -0.02, achica: -0.25 }, "El arquero va a salir menos y quedarse más en el arco."]
      : /achic/.test(t) ? [{ achica: 0.3 }, "El arquero va a achicar más: sale a cerrar el ángulo cuando viene uno solo."]
      : /salga|salir|anticip/.test(t) ? [{ sale: 0.08, arquero: 0.02, achica: 0.15 }, "El arquero va a salir más a cortar."] : null],
    [/marqu|marc[aá] (al|a)|tom[aá] (al|a)|agarr[aá] (al|a)|no (lo|los) dejen solos?|dejaron solo|lo dejan solo|al hombre|hombre a hombre|tomen marca/, { marca: 0.3 }, { marca: -0.3 }, ["Van a marcar más: cada uno toma al rival de su zona y no lo deja solo.", "Van a marcar menos al hombre y cuidar más su lugar."]],
    [/de primera|toque toque|toque-toque|a un toque|toquen r[aá]pido/, { primera: 0.3, pase: 0.08 }, { primera: -0.3 }, ["Van a tocar más de primera.", "Van a parar más la pelota antes de pasar."]],
    [/(pase|pasala|tocala|toquen|juguen|jueguen) (para )?atr[aá]s|para atr[aá]s|no la regalen|salida/, { pasaAtras: 0.3 }, { pasaAtras: -0.3 }, ["Si los apuran la van a tocar para atrás en vez de regalarla.", "Van a pasar menos para atrás."]],
    [/dej[aá]la|dejasela|la dejo|dej[aá] que (vaya|la agarre)|van los dos|fueron los dos|van dos|uno solo a la pelota/, { escalona: 0.3, apoyo: -0.2 }, { escalona: -0.3 }, ["Si llegan dos, va el de atrás y el otro se suma adelante.", "Va el que esté más cerca, siempre."]],
    [/cortina|bloque[aá]|tap[aá]le el paso|cruzate/, { cortina: 0.3 }, { cortina: -0.3 }, ["Van a hacer cortina: se cruzan al que persigue al que la lleva.", "Van a hacer menos cortina."]],
    [/(con la |contra la |por la )?(pared|banda) (sola|vos)|tirala a la banda|usen la pared|usen la banda/, { banda: 0.3 }, { banda: -0.3 }, ["Pegados a la banda van a usar más la pared para pasar al rival.", "Van a usar menos la pared."]],
    [/aguant|no se tiren|no te tires|no se regalen|esper[aá]|no entren de una|paciencia/, { aguanta: 0.3 }, { aguanta: -0.3 }, ["Cuando el rival la tenga dominada no se van a tirar: lo aguantan entre él y el arco.", "Van a ir más directo a quitársela."]],
    [/saque|sacar|arranque/, null, null, null, (t) => /medio|volante|5\b|pique|picar/.test(t) ? [{ saqueMedio: 0.85 - 0.5, saqueAtras: 0 }, "En el saque va a sacar un volante para que pique el 9."]
      : /9|nueve|delantero|tener|atras|tranqui|chill/.test(t) ? [{ saqueMedio: -0.4, saqueAtras: 0.3 }, "En el saque va a sacar el 9 y tocarla para atrás para tenerla."] : null],
    [/todos a la pelota|amontonan|amontonen|van todos|vayan todos|todos encima|enjambre/, null, null, null, () => [{ apoyo: -0.6, rota: 0.15 }, "Va a ir uno solo a la pelota; los demás cubren su zona."]],
    [/no se junten|separ|abr[aá]nse|amontonados|ocupen (el )?espacio|espacio vac|huecos/, { separa: 0.4 }, { separa: -0.4 }, ["Se van a separar más: cada uno ocupa un espacio libre.", "Van a jugar más juntos."]],
    [/muestr|desmarc|libre|ofrez|para recibir|pidan/, { muestra: 0.35 }, { muestra: -0.35 }, ["Se van a mostrar más para el pase.", "Se van a quedar más en su lugar."]],
    [/rot|cubr|intercamb|cambien de puesto|tapen el hueco/, { rota: 0.25 }, { rota: -0.35 }, ["Van a rotar más: el que esté cerca cubre el puesto que quedó libre.", "Cada uno va a quedarse más en su puesto."]],
    [/pas[ae]|pasala|pasen|toc|asist|juego de pase|simple|un toque|a uno|pases/, { pase: 0.15 }, { pase: -0.15 }, ["Van a pasar más la pelota.", "Van a pasar menos y encarar más."]],
    [/gambet|encar|lujo|regat/, { pase: -0.12 }, { pase: 0.12 }, ["Van a encarar más y pasar un poco menos.", "Van a gambetear menos y soltarla antes."]],
    [/de lejos|desde lejos|larga distancia/, { tiro: 70 }, { tiro: -70 }, ["Van a tirar desde más lejos.", "Van a tirar solo de cerca."]],
    [/de cerca|mas cerca|acerc.*tir|entrar al area/, { tiro: -70 }, { tiro: 70 }, ["Van a buscar tirar más de cerca.", "Van a tirar desde más lejos."]],
    [/(?<!(?:se|te) )tir(?:[ae]n?|[aá]s?|ar)\b|pate|remat|defin|al arco/, { tiro: 50, alinear: -0.04 }, { tiro: -50 }, ["Van a tirar más al arco.", "Van a tirar menos y buscar mejor la jugada."]],
    [/centr/, { fondo: 40 }, { fondo: -40 }, ["Van a tirar el centro atrás antes, desde más lejos del fondo.", "Van a llegar más al fondo antes de centrar."]],
    [/despej|revent|sacala|sacarla|sin riesgo/, { despeje: 0.08 }, { despeje: -0.08 }, ["Atrás la van a sacar más rápido, sin riesgo.", "Atrás van a intentar salir jugando más."]],
    [/presion|apret|vayan a buscar|recuper|encima/, { presion: 20, apoyo: 0.3 }, { presion: -20, apoyo: -0.3 }, ["Van a presionar más arriba.", "Van a presionar menos y esperar."]],
    [/sub[ae]n|subir|subi[ae]?\b|adelant|ataqu|mas arriba|a?rr?iba|achiquen/, { adelanta: 0.12 }, { adelanta: -0.12 }, ["El equipo se va a adelantar más con la pelota.", "El equipo se va a quedar más atrás."]],
    [/baj[ae]n|bajar|(?<!para )atr[aá]s|defend|cuid|replieg|cierr/, { cierra: 0.15, adelanta: -0.08 }, { cierra: -0.15 }, ["Van a bajar y cerrar más cuando no la tienen.", "Van a cerrar menos atrás."]],
  ];
  function entender(texto) {
    // «por qué no pasás» / «xq no tirás» pide hacerlo más: ese «no» no niega
    const t = sin(texto || "").replace(/^(por ?que|porque|xq|pq|por q) no /, ""), cambios = {}, respuestas = [];
    if (/no (tires|tiren|tirar|patees) de (lejos|tan lejos)/.test(t)) return { cambios: { tiro: -70 }, respuestas: ["Van a tirar solo de cerca."], quien: "compañeros", entendido: true };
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
  // quien: quién contesta ("compañeros", o "rivales" si se lo dijiste al que te la hizo / al que le hiciste el ole)
  function orden(texto, azar = Math.random) {
    const t = sin(texto || "").trim().replace(/([a-z])\1{2,}/g, "$1").replace(/^(ole|oso)e$/, "$1").replace(/^zz$/, "z"); // «oleee», «zzzz», «toooca», «gooo» (la «rr» y la «ll» quedan)
    const r = (l) => uno(l, azar);
    if (/^(q+|que|\?+|ke)$/.test(t)) return { respuesta: r(["¿qué?", "q pasó?", "qué cosa", "?"]) };
    // ---- frases específicas primero (si no, las agarra una regla general y contesta cualquier cosa) ----
    if (/^(hola|buenas|wenas|que onda|q onda|como andas|como va|todo bien|holis)\b/.test(t)) return { respuesta: r(["buenas", "todo bien, vos?", "qué onda", "bien bien", "wenas"]) };
    if (/^(q|que) pasa\??$|^q pasó|^que paso/.test(t)) return { respuesta: r(["nada", "?", "todo bien", "nada jaja"]) };
    if (/^(no pasa nada|tranqui+ (que )?no pasa nada|todo bien|ya fue|no importa)\b/.test(t)) return { respuesta: r(["gracias", "dale", "vamos que la damos vuelta", "ok"]) };
    if (/^(error m[ií]o|fue mi culpa|culpa m[ií]a|mala m[ií]a|perdon|perdón)\b/.test(t)) return { respuesta: r(["tranqui", "todo bien", "no pasa nada", "ya fue"]) };
    if (/^(vamos( river)?|dale que se puede|vamos que se puede|vamo)\b/.test(t)) return { respuesta: r(["vamoos", "dale que la damos vuelta", "vamos river", "aguante"]) };
    if (/(sos un )?bot\b|parec[eé]s un bot/.test(t) && !/con/.test(t)) return { respuesta: r(["bot vos jaja", "jaja tranqui", "uh bueno", "ahora vas a ver"]) };
    // devolución de la pared: «volvé con la pared», «devolvela», «volvela», «devolveme»
    if (/devol(v[eé]|vela|veme|ve la)|^volvela|^volve(la)? con la pared|dame la pared|la pared!*$/.test(t)) return { orden: "pasame", segundos: 3, respuesta: r(["ahí te la devuelvo", "tomá", "va de vuelta", "tuya"]) };
    // «volvé», «bajá», «cubrime»: el compañero baja a ayudar atrás
    if (/^(volv[eé]+|vuelvan|baj[aá]+|bajen|baja a ayudar|ayud[aá] atr[aá]s|cubrime|marc[aá] atr[aá]s|volv[eé] a marcar)!*$|volv[eé] (a defender|atr[aá]s|que nos (la )?llegan)/.test(t)) return { orden: "volve", segundos: 4, respuesta: r(["vuelvo", "ahí bajo", "voy atrás", "ya vuelvo"]) };
    if (/^(quedate|no (subas|te vayas|vayas)|quedate ah[ií]|quedate atr[aá]s)!*$/.test(t)) return { cambios: { adelanta: -0.06 }, respuesta: r(["me quedo", "ok, me quedo acá", "dale, no subo"]) };
    // corré / buscala / hacete cargo: el que está más cerca va a la pelota
    if (/^(corr[eé]+|corr[eé] la (bocha|pelota)|buscala|and[aá] a buscarla|and[aá] a buscar|hacete cargo|ganala|anda vos|presion[aá]la|apret[aá]lo)!*$/.test(t)) return { orden: "anda", segundos: 3, respuesta: r(["voy", "ahí voy", "voy voy", "la busco"]) };
    // reproche de un pase: «a dónde la mandabas», «a dónde la tirás»
    if (/a ?d[oó]nde (la )?(mandabas|mand[aá]s|mandaste|tiras|tiraste|tir[aá]s|pas[aá]s|pasaste|la tir)|q(ue)? pase (es ese|fue ese)|pase al pedo/.test(t)) return { cambios: { seguro: 0.08, fino: 0.08 }, respuesta: r(["mb, se me fue", "uh la mandé mal", "perdón, salió larga", "la erré, mb"]) };
    if (/^(era|ten[ií]as que pasarla|era pase|pasala|era) (al|a) (9|nueve|10|diez|medio|del|delantero|de arriba|otro|costado)|estaba solo|estaba libre|no lo viste/.test(t)) return { cambios: { pase: 0.08 }, respuesta: r(["uh sí, no lo vi", "tenés razón", "mb, no lo vi", "la próxima se la doy"]) };
    // marca: «guarda con la marca», «marquen bien»
    if (/guarda con la marca|ojo con la marca|marquen bien|marc[aá] bien|tom[aá] la marca|tomen la marca|sueltan la marca|no lo sueltes/.test(t)) return { cambios: { marca: 0.25 }, respuesta: r(["ok, lo marco bien", "dale, no lo suelto", "uh sí, ahí lo tomo", "marco bien"]) };
    // jugá atrás: tocarla para atrás (no replegarse)
    if (/^(jug[aá]|jugala|toc[aá]|tocala|pas[aá]la|dala|largala) (para )?atr[aá]s|^atr[aá]s!*$|^para atr[aá]s/.test(t)) return { orden: "toca", segundos: 2, cambios: { pasaAtras: 0.15 }, respuesta: r(["ok, la toco atrás", "va para atrás", "ahí la juego atrás", "dale, atrás"]) };
    // cuidar la pelota / revolearla
    if (/no la pierdas|cuidala|cuiden la pelota|no la revientes|no la regales|tenela|tenganla|posesi[oó]n/.test(t)) return { cambios: { seguro: 0.12, revienta: -0.2 }, respuesta: r(["la cuido", "ok, no la regalo", "tranqui que la tengo", "dale, la tenemos"]) };
    if (/^(revoleala|revole[aá]|revent[aá]la|sac[aá]la (lejos|de ah[ií])|rifala|a la tribuna)!*$/.test(t)) return { cambios: { revienta: 0.15, despeje: 0.06 }, respuesta: r(["la revoleo", "afuera", "ok, sin riesgo", "va lejos"]) };
    if (/^(r[aá]pido|toc[aá] r[aá]pido|un toque|uno toque|a un toque|toquen)!*$/.test(t)) return { cambios: { primera: 0.2, pase: 0.06 }, respuesta: r(["la toco rápido", "de primera", "ok, un toque", "va rápido"]) };
    if (/^(sal[ií]+|sal[ií] arquero|achic[aá]|sal[ií] a cerrar)!*$/.test(t)) return { cambios: { achica: 0.25, sale: 0.06 }, respuesta: r(["salgo", "achico", "ok, salgo a cerrar", "voy"]) };
    if (/^(tirate|tir[aá]te|metele|entrale|and[aá] al piso)!*$/.test(t)) return { cambios: { aguanta: -0.25 }, respuesta: r(["voy", "me tiro", "ahí voy", "la voy a buscar"]) };
    if (/^cerr[aá]+!*$|^cerr[aá] (atr[aá]s|el medio|abajo)/.test(t)) return { cambios: { cierra: 0.15 }, respuesta: r(["cierro", "ok, cierro atrás", "ahí cierro"]) };
    if (/^(centro|tir[aá] el centro|cent[rr][aá]|metela al [aá]rea|al [aá]rea)!*$/.test(t)) return { cambios: { fondo: 40 }, respuesta: r(["tiro el centro", "va al área", "ok, centro", "la meto al área"]) };
    if (/^(ah[ií]+|ahi ahi)!*$/.test(t)) return { orden: "pasame", segundos: 2, respuesta: r(["va", "ahí", "tomá"]) };
    // lo más dicho en el chat de las recs del club (q, 1, x, nt, z, lag, 9, mb, go, ez, ole, rf, «jueguen simple»…)
    if (/^(acercate|vení|veni|acerca|aca cerca|ven)!*$/.test(t)) return { orden: "mostrate", segundos: 3, respuesta: r(["voy", "ahí voy", "dale"]) };
    if (/no teng[oa]? pase|no tengo a quien|nadie se muestra|muestrense/.test(t)) return { orden: "mostrate", segundos: 4, cambios: { muestra: 0.2 }, respuesta: r(["ahí me muestro", "uh sí, voy", "mb, me abro"]) };
    if (/q(ue)? es ese pase|q(ue)? pase|mal pase|pase horrible/.test(t)) return { cambios: { pase: -0.05 }, respuesta: r(["mb, mal pase", "uh se me fue", "perdón jaja", "la erré"]) };
    if (/^q(ue)? (hace|haces|hac[eé]s|hiciste|onda)\b|^q(ue)? hace+s/.test(t)) return { respuesta: r(["perdón", "q hice?", "mb", "uh la erré", "jaja nada"]) };
    if (/contra ?mano|estas al reves|para el otro lado/.test(t)) return { cambios: { rota: -0.1 }, respuesta: r(["uh sí, mb", "perdón, me ubico", "jaja me perdí"]) };
    if (/^(gol|go?l+a+zo|golaso)!*$/.test(t)) return { respuesta: r(["gooool", "vamoos", "eso", "q golazo"]) };
    if (/^(nt|nice try|buen intento)!*$/.test(t)) return { respuesta: r(["ty", "jaja casi", "gracias", "la próxima entra"]) };
    if (/^(1|11+|2|22+)!*$/.test(t)) return { respuesta: r(["jaja gracias", "eso", "1", "ty", "vamos"]) };
    if (/^(9|99+)!*$/.test(t)) return { respuesta: r(["jaja 9", "eso", "q definición", "ty"]) };
    if (/^(lag|q lag|lageo|lagea|latea)\b/.test(t)) return { respuesta: r(["q lag", "a mí tmb me laguea", "jaja lag", "uh sí"]) };
    if (/^(ez|e?z+ e?z+|facil)!*$/.test(t)) return { quien: "rivales", respuesta: r(["jaja ez", "bueno che", "q ez", "ya vas a ver"]) };
    if (/^(g|g g|g wp|gwp|buen partido)!*$/.test(t)) return { respuesta: r(["gg", "gg wp", "gg jaja", "bien jugado"]) };
    if (/^(casi|uf+|uh+|nooo?|ay+)!*$/.test(t)) return { respuesta: r(["uff casi", "por poco", "noo", "casi casi"]) };
    if (/^(c|si|sisi|ok|oka|okey|oki|dale|dle|va|listo|bue|bueno)!*$/.test(t)) return { respuesta: r(["dale", "ok", "va", "listo"]) };
    if (/^(e|eh|em|ey|eu|che)!*$/.test(t)) return { respuesta: r(["q", "?", "qué", "decime"]) };
    if (/^(afk|nv|bb|chau|me voy)\b/.test(t)) return { respuesta: r(["nv", "dale", "chau", "bb"]) };
    // reacciones de sala (no cambian nada, solo contestan como un jugador más)
    if (/^(ole|oso)(\s+(ole|oso))*!*$|^q(ue)? (ole|oso)/.test(t)) return { quien: "rivales", respuesta: r(["jaja q ole", "uff me comí el ole", "bueno che", "oso", "ya te voy a agarrar", "jajaja", "no me hagas eso"]) };
    if (/^(q(ue)? )?golaz+o|^q(ue)? (gol|golazo|tremendo)|^tom[aá]+!*$|^toma puto/.test(t)) return { respuesta: r(["q golazo", "uff", "jajaja q golazo", "tremendo", "golazo", "vamoos"]) };
    if (/^clan+k|^c?lank|^palo+!*$|^uh+ palo|^el palo/.test(t)) return { respuesta: r(["uhhh palo", "noo el palo", "clank jaja", "casi", "uff por poco"]) };
    if (/^(go+|gogo|voy a sacar|saco( yo)?|saco)!*$/.test(t)) return { orden: "go", segundos: 6, respuesta: r(["go", "dale", "ok, sacá vos", "voy"]) };
    if (/^(nada|nd|naa|nah|olvidate|ya fue|nada nada|no nada|ninguna)!*$/.test(t)) return { respuesta: r(["ah ok", "jaja ok", "ok", "bueno"]) };
    if (/^(z+|dormid[oa]s?|despert[aá]|se durmi)/.test(t)) return { cambios: { presion: 6 }, respuesta: r(["ya voy ya voy", "jaja perdón", "estoy, estoy", "uh sí", "voy"]) };
    if (/^x+!*$|^(patea+|pate[aá]la|dale x)!*$/.test(t)) return { orden: "tira", segundos: 1.5, respuesta: r(["va", "le pego", "ahí"]) };
    if (/^(and[aá]|and[aá] vos|and[aá] a buscar|and[aá] a la pelota|and[aá]la|ve|tuya)!*$/.test(t)) return { orden: "anda", segundos: 3, respuesta: r(["voy", "ahí voy", "dale", "voy voy"]) };
    if (/^voy( yo)?!*$|^m[ií]a!*$|^dej[aá]+(la|mela)?!*$|^yo!*$/.test(t)) return { orden: "voy", segundos: 3, respuesta: r(["tuya", "dale", "ok", "va"]) };
    if (/^toc+[aá]+(la)?!*$|^tocala|^largala|^soltala|^suelt[aá]la/.test(t) && !/atr[aá]s|primera/.test(t)) return { orden: "toca", segundos: 2.5, respuesta: r(["va", "ahí la toco", "ok", "toma"]) };
    if (/no se junten|separ[eé]n|abr[aá]nse|abranse|no (vayan|esten|estemos) (los )?(2|dos|todos) (en el mismo|juntos)|q(ue)? hacen (los )?(2|dos) (en el mismo|juntos|ahi)|est[aá]n (pegados|juntos|encimados)|ocupen (el )?espacio|(mismo|el mismo) (lado|jugador)|marcan al mismo/.test(t))
      return { cambios: { separa: 0.5, apoyo: -0.3 }, respuesta: r(["uh sí, me abro", "perdón, me voy al otro lado", "ok ocupo el hueco", "dale, me separo", "mb, ahí me abro"]) };
    if (/\brf\b/.test(t) && !/hac[eé]|tira|meta/.test(t)) return { respuesta: r(["rf", "jajaja rf", "re rf", "q rf", "rfff"]) };
    if (/\bera pared\b|\btenias que (tirar|hacer) (la )?pared|\bpared!*$/.test(t) && /\bera\b|tenias/.test(t))
      return { cambios: { pase: 0.08, muestra: 0.15 }, respuesta: r(["uh sí, perdón", "tenés razón", "sí era pared, mb", "uh la vi tarde"]) };
    if (/(era|tenias que (tirar|ir)|tir[aá]|pate[aá]).{0,6}(1er|primer|1ro|1°)\s*palo/.test(t) || /^(al )?(1er|primer) palo/.test(t))
      return { cambios: { palo: -0.7 }, respuesta: r(["uh sí, primer palo", "ok, al primero", "tenés razón, la próxima al 1ro"]) };
    if (/(era|tenias que (tirar|ir)|tir[aá]|pate[aá]).{0,6}(2do|segundo|2°)\s*palo/.test(t) || /^(al )?(2do|segundo) palo/.test(t))
      return { cambios: { palo: 0.7 }, respuesta: r(["uh sí, segundo palo", "ok, cruzada", "la próxima al 2do"]) };
    if (/\bera al arco\b|era tiro|ten[ií]as que (tirar|patear)|por qu[eé] no (tiraste|pateaste)|era pa(ra)? (tirar|patear)/.test(t))
      return { cambios: { tiro: 60, angulo: -0.02 }, respuesta: r(["uh sí, era al arco", "tenés razón, tenía que patear", "mb, la próxima le pego"]) };
    if (/^(peg[aá]le|pate[aá](la)?|tir[aá](la)?|tira|dale que es tuya|al arco|met[eé]la|definí|defin[ií])!*$/.test(t))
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
    marca: [["marco al mío", "no lo dejo solo", "lo tomo yo"], ["cuido mi zona"]],
    aguanta: [["lo aguanto, no me tiro", "espero que se equivoque"], ["voy a quitársela"]],
    achica: [["achico", "salgo a cerrar el ángulo"], ["me quedo en la línea"]],
    primera: [["la toco de primera"], ["la paro y después la paso"]],
    pasaAtras: [["si me apuran la toco para atrás"], ["la juego para adelante"]],
    escalona: [["si llegamos juntos te la dejo"], ["voy yo si estoy más cerca"]],
    fondo: [["tiro el centro antes"], ["llego más al fondo"]],
    separa: [["me abro, no nos juntamos", "ocupo el espacio libre"], ["me quedo más cerca tuyo"]],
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
    if (/(mal[oai]s?\b|malisim|manco|horrible|inutil|boludo|pelotudo|nabo|bot\b|muerto|tronco|patadura|burr[oa]|bobo|chancho|q paja|pajer|down|tont[oa]|queso|horrible|desastre|que hac[eé]s|q hac[eé]s|q haces)/.test(t)) return uno(["perdón jaja", "uh bueno", "tranqui que ahora la meto", "ya fue, la próxima", "bueno che"], azar);
    if (/^(x+d+|j+[aeisj]+|ja(ja)+|jsj|ka+ka|lol|lmao)\b/.test(t)) return uno(["jajaja", "jaja", "xd", "jajajaj"], azar);
    if (/(perdon|sorry|mb\b|mala mia)/.test(t)) return uno(["tranqui", "no pasa nada", "todo bien"], azar);
    if (/\?\s*$/.test(t)) return uno(["¿qué?", "ni idea jaja", "no sé", "eh?", "qué cosa?"], azar);
    return uno(["¿qué?", "no te entendí", "q?", "eh?", "no entendí jaja, decime qué hago", "cómo?", "?"], azar);
  }

  const exportar = { entender, aplicar, sumar, charlar, orden, RANGO };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.ConsejosIA = exportar;
})(typeof self !== "undefined" ? self : this);
