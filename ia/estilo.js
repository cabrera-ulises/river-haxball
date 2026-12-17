// Estilo de juego: la misma vara para medir una rec real (River Analizador) y un partido de la IA (Entrenar, ajustar_ia).
// Así las dos IAs hablan el mismo idioma: la que analiza recs dice "así juega River" y la que juega se compara con eso.
//
// Entra una lista de cuadros {b:[x,y,vx,vy], p:[[id,equipo,x,y,vx,vy,...],...]} tomados cada `cada` cuadros del juego
// (60 por segundo) y sale, por equipo y promediado, cuántos toques, pases, tiros y robos hay por minuto, cómo son los
// pases y los tiros, y cómo se para el equipo (abierto, alto, cerca de la pelota).
(function (raiz) {
  const R_JUG = 15, R_PEL = 6.25;   // radios de Haxball (jugador y pelota)
  const CERCA = R_JUG + R_PEL + 3;  // a esta distancia la pelota "es" de ese jugador
  const CLAVES = ["toques", "pases", "paseBien", "paseLargo", "paseAdelante", "tiros", "tiroLejos", "robos",
    "abierto", "alto", "cercaPelota", "velPelota"];

  function estiloDe(cuadros, { cada = 2 } = {}) {
    if (!cuadros || cuadros.length < 60) return null;
    // el ancho de la cancha sale de los mismos cuadros (igual en la rec y en la simulación)
    const xs = []; for (const c of cuadros) for (const q of c.p) xs.push(Math.abs(q[2]));
    xs.sort((a, b) => a - b);
    const ancho = Math.max(150, xs[Math.floor(xs.length * 0.98)] || 300);
    const eq = { 1: nuevo(), 2: nuevo() };
    let dueno = null, desde = null; // último jugador que la tuvo: [id, equipo, x, y]
    let n = { 1: 0, 2: 0 }, tieneBalon = 0;
    for (let i = 0; i < cuadros.length; i++) {
      const c = cuadros[i], [bx, by, bvx, bvy] = c.b;
      const vel = Math.hypot(bvx, bvy);
      for (const t of [1, 2]) {
        const mios = c.p.filter((q) => q[1] === t);
        if (!mios.length) continue;
        const s = t === 1 ? 1 : -1; // todos atacan para +x
        const cx = mios.reduce((a, q) => a + q[2], 0) / mios.length, cy = mios.reduce((a, q) => a + q[3], 0) / mios.length;
        const e = eq[t]; n[t]++;
        e.abierto += mios.reduce((a, q) => a + Math.hypot(q[2] - cx, q[3] - cy), 0) / mios.length / ancho;
        e.alto += (cx * s / ancho + 1) / 2;
        e.cercaPelota += Math.min(...mios.map((q) => Math.hypot(q[2] - bx, q[3] - by))) / ancho;
        e.velPelota += vel;
      }
      // quién toca la pelota
      let toca = null, mejor = CERCA;
      for (const q of c.p) { const d = Math.hypot(q[2] - bx, q[3] - by); if (d < mejor) { mejor = d; toca = q; } }
      if (!toca) continue;
      tieneBalon++;
      if (dueno && toca[0] === dueno[0]) { dueno = [toca[0], toca[1], toca[2], toca[3]]; continue; }
      const e = eq[toca[1]]; e.toques++;
      if (dueno) {
        const largo = Math.hypot(toca[2] - dueno[2], toca[3] - dueno[3]) / ancho;
        if (dueno[1] === toca[1]) {
          const s = toca[1] === 1 ? 1 : -1;
          e.pases++; e.paseLargo += largo; e.paseAdelante += (toca[2] - dueno[2]) * s > 20 ? 1 : 0;
        } else { eq[dueno[1]].perdidas++; e.robos++; }
      }
      dueno = [toca[0], toca[1], toca[2], toca[3]];
      // ¿salió un tiro? la pelota se va rápido para el arco rival desde este toque
      const sig = cuadros[Math.min(cuadros.length - 1, i + Math.ceil(6 / cada))];
      if (sig) {
        const [sx, sy, svx, svy] = sig.b, s = toca[1] === 1 ? 1 : -1;
        if (Math.hypot(svx, svy) > 5.5 && svx * s > 3) {
          const llega = sy + (svy / svx) * ((ancho * s) - sx); // dónde cruza la línea del arco
          if (Math.abs(llega) < ancho * 0.22) { e.tiros++; e.tiroLejos += (ancho - toca[2] * s) / ancho; }
        }
      }
    }
    const minutos = (cuadros.length * cada) / 3600;
    const res = {};
    for (const k of CLAVES) res[k] = 0;
    for (const t of [1, 2]) {
      const e = eq[t], m = Math.max(1, n[t]);
      res.toques += e.toques / minutos / 2; res.pases += e.pases / minutos / 2; res.tiros += e.tiros / minutos / 2;
      res.robos += e.robos / minutos / 2;
      res.paseBien += e.pases / Math.max(1, e.pases + e.perdidas) / 2;
      res.paseLargo += (e.pases ? e.paseLargo / e.pases : 0) / 2;
      res.paseAdelante += (e.pases ? e.paseAdelante / e.pases : 0) / 2;
      res.tiroLejos += (e.tiros ? e.tiroLejos / e.tiros : 0) / 2;
      for (const k of ["abierto", "alto", "cercaPelota", "velPelota"]) res[k] += e[k] / m / 2;
    }
    res.minutos = minutos;
    res.porEquipo = Math.round(cuadros.reduce((a, c) => a + c.p.length, 0) / cuadros.length / 2);
    return res;
  }
  function nuevo() { return { toques: 0, pases: 0, perdidas: 0, robos: 0, paseLargo: 0, paseAdelante: 0, tiros: 0, tiroLejos: 0,
    abierto: 0, alto: 0, cercaPelota: 0, velPelota: 0 }; }

  // promedio de varios partidos (pesado por minutos) y cuánto varía cada número entre partidos
  function promedio(lista) {
    lista = lista.filter(Boolean);
    const tot = lista.reduce((a, e) => a + e.minutos, 0);
    const media = {}, desvio = {};
    for (const k of CLAVES) media[k] = lista.reduce((a, e) => a + e[k] * e.minutos, 0) / tot;
    for (const k of CLAVES) desvio[k] = Math.sqrt(lista.reduce((a, e) => a + (e[k] - media[k]) ** 2 * e.minutos, 0) / tot) || 1e-6;
    return { media, desvio, partidos: lista.length, minutos: tot };
  }
  // qué tan lejos está un estilo del real: promedio de |diferencia| en desvíos (0 = igual a River)
  function distancia(estilo, perfil) {
    if (!estilo || !perfil) return 0;
    let d = 0; for (const k of CLAVES) d += Math.min(4, Math.abs(estilo[k] - perfil.media[k]) / perfil.desvio[k]);
    return d / CLAVES.length;
  }
  // el perfil para tantos por equipo (o el más parecido que haya)
  function perfilPara(perfiles, n) {
    if (!perfiles) return null;
    if (perfiles[n]) return perfiles[n];
    const ks = Object.keys(perfiles).map(Number).sort((a, b) => Math.abs(a - n) - Math.abs(b - n));
    return ks.length && Math.abs(ks[0] - n) <= 1 ? perfiles[ks[0]] : null;
  }
  // en palabras, para el chat de Entrenar y el reporte: en qué se diferencia de cómo juega River
  const DICHO = { toques: ["la tocan poco", "la tocan de más"], pases: ["pasan poco", "pasan de más"],
    paseBien: ["pierden muchos pases", "casi no pierden pases"], paseLargo: ["pases muy cortos", "pases muy largos"],
    paseAdelante: ["pasan mucho para atrás", "solo pasan para adelante"], tiros: ["tiran poco", "tiran de más"],
    tiroLejos: ["tiran solo de cerca", "tiran de muy lejos"], robos: ["roban poco", "roban mucho"],
    abierto: ["juegan muy amontonados", "juegan muy abiertos"], alto: ["se paran muy atrás", "se paran muy arriba"],
    cercaPelota: ["están todos encima de la pelota", "nadie va a la pelota"], velPelota: ["la mueven lento", "la mueven muy rápido"] };
  function diferencias(estilo, perfil, max = 3) {
    if (!estilo || !perfil) return [];
    return CLAVES.map((k) => [k, (estilo[k] - perfil.media[k]) / perfil.desvio[k]]).filter(([, z]) => Math.abs(z) > 1.2)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, max).map(([k, z]) => DICHO[k][z > 0 ? 1 : 0]);
  }

  const exportar = { estiloDe, promedio, distancia, perfilPara, diferencias, CLAVES };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.EstiloIA = exportar;
})(typeof self !== "undefined" ? self : this);
