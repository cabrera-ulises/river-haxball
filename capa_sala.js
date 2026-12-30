// La capa de River en la cancha de las salas: lo que se dibuja adentro del lienzo de Haxball, en el mismo cuadro.
// `capaSala` viaja como texto adentro de game-min.js (la agrega parches_juego.js), así que no puede usar nada de afuera.
// Sólo mira el estado del juego y dibuja: no toca la física, ni lo que se manda a la sala, ni lo que ven los demás.
// N = cómo se llama cada cosa en esta versión de Haxball (los nombres cambian: los encuentra `encontrarNombres`).
// Si algo falla 3 veces, la capa se apaga sola y Haxball sigue dibujando como siempre.

const CAPA_BASE = { toque: "no", toquePos: "arriba", estela: false, halo: false, haloColor: "#ffffff", haloTam: 25,
                    mini: false, miniPos: "abajo-der", miniTam: 220, miniOpacidad: 0.75, miniZoom: 1, miniGiro: false, relieve: false, camGol: false, festGol: true, zooms: null, pelFoto: "", pelota: "no", pelColor: "#ffffff", pelColor2: "#111111", lineas: 3, borde: 2, flechas: 1, lado: "no", falseo: false,
                    fps: 0, graba: false, conexion: "auto", camisetas: null, clipSeg: 30 };  // fps 0 = a la par del monitor, 5000 = sin límite · graba = guardar los últimos segundos (clips y repetición)

// La pelota a tu gusto. Con tu imagen, hasta que carga va lisa y después se avisa para dibujarla de nuevo.
function pelotaRiver(aj, lista) {
  const l = document.createElement("canvas"), T = 96, m = T / 2, g = l.getContext("2d"); l.width = l.height = T;
  g.fillStyle = aj.pelColor; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill(); g.save(); g.clip(); g.fillStyle = g.strokeStyle = aj.pelColor2;
  const punta = (x, y, r, n, adentro, a0) => { g.beginPath(); for (let i = 0; i < n * (adentro ? 2 : 1); i++) { const a = a0 + (i * 2 * Math.PI) / (n * (adentro ? 2 : 1)), q = adentro && i % 2 ? r * adentro : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  if (aj.pelota === "foto" && aj.pelFoto) {
    const G = typeof window === "undefined" ? {} : (window.__rvPelota = window.__rvPelota || {});
    if (G.de !== aj.pelFoto) { G.de = aj.pelFoto; G.lista = false; G.img = new Image(); G.img.onload = () => { G.lista = true; if (lista) lista(); }; G.img.src = aj.pelFoto; }
    if (G.lista) g.drawImage(G.img, 0, 0, T, T);
  } else if (aj.pelota === "clasica" || aj.pelota === "estrellas") {
    const e = aj.pelota === "estrellas";
    punta(m, m, e ? 19 : 16, 5, e ? 0.42 : 0, -Math.PI / 2);
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; if (!e) { g.lineWidth = 4; g.beginPath(); g.moveTo(m + Math.cos(a) * 16, m + Math.sin(a) * 16); g.lineTo(m + Math.cos(a) * 34, m + Math.sin(a) * 34); g.stroke(); } punta(m + Math.cos(a) * 42, m + Math.sin(a) * 42, e ? 14 : 14, 5, e ? 0.42 : 0, a + (e ? 0 : Math.PI)); }
  } else if (aj.pelota === "banda") { g.translate(m, m); g.rotate(-Math.PI / 4); g.fillRect(-T, -T * 0.16, 2 * T, T * 0.32); }
  g.restore();
  return l;
}

function capaSala(N, BASE, PELOTA) {
  "use strict";
  if (window.__RC) return;
  let aj = { ...BASE }, fallas = 0;
  let sala = null, yo = null, toque = null, rastro = [];
  const color = (n) => "#" + ((n >>> 0) & 0xffffff).toString(16).padStart(6, "0");
  const pos = (disco) => disco[N.pos];
  const num = (v, min, max, def) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : def);

  function cuidado(fn) {
    return function (...args) {
      if (fallas >= 3) return undefined;
      try { return fn(...args); } catch (e) {
        if (++fallas >= 3) console.warn("River: apagué la capa de la cancha", e);
        return undefined;
      }
    };
  }
  const pelotaDe = (s) => s[N.juego][N.fisica][N.discos][0];
  const jugadoresEnCancha = (s) => s[N.jugadores].filter((j) => j[N.disco] != null);

  // quién la tocó último: el que está pegado a la pelota, o el que patea teniéndola al alcance (4, como en Haxball)
  function mirarToque(s, pelota) {
    const p = pos(pelota);
    let mejor = null, cerca = Infinity;
    for (const j of jugadoresEnCancha(s)) {
      const d = pos(j[N.disco]);
      const aire = Math.hypot(d.x - p.x, d.y - p.y) - j[N.disco][N.radio] - pelota[N.radio];
      if (aire < (j[N.patea] ? 4 : 0.6) && aire < cerca) { mejor = j; cerca = aire; }
    }
    if (mejor) toque = { id: mejor[N.id], nombre: String(mejor[N.nombre] || ""), color: color(mejor[N.equipo][N.color]) };
  }

  // cuál es el dibujo de mi jugador: para ponerle mi foto sólo a él, aunque haya otro con el mismo nick
  const mios = window.__rvMios = new WeakSet(), yaMarcado = new WeakMap();
  function marcarMio(dib, miId) {
    for (const m of Object.values(dib)) {
      const h = m instanceof Map ? m.get(miId) : null;
      if (!h || yaMarcado.get(dib) === h) continue;
      yaMarcado.set(dib, h);
      for (const x of Object.values(h)) if (x && x.canvas && x.canvas.width === 64) mios.add(x.canvas);
    }
  }
  // ---------- las camisetas que elegiste (camisetas.js) ----------
  // Haxball pregunta en cada cuadro qué camiseta tiene cada jugador: acá se le contesta con la tuya. `suya` es la de la sala.
  let kits = null, miEquipo = 0, ultimaSala = null;
  // el mapa de la sala como texto .hbs, con la misma función con la que Haxball lo exporta. Si el que lo hizo no deja
  // guardarlo, Haxball lanza un error y acá tampoco se guarda.
  function mapa() {
    const s = ultimaSala, e = s && ((s[N.juego] && s[N.juego][N.estadio]) || s[N.estadio]);
    if (!e || !N.exportar) return { error: "sala" };
    try { return { texto: e[N.exportar]() }; } catch { return { error: "protegido" }; }
  }
  function camiseta(suya, equipo) {
    if (!kits || fallas >= 3 || (equipo !== 1 && equipo !== 2)) return suya;
    if (kits.para === "mio") return miEquipo ? (equipo === miEquipo ? kits.rojo : kits.azul) : suya;
    return equipo === 1 ? kits.rojo : kits.azul;
  }
  function mirarEquipo(s) {
    const j = N.kitEquipo ? s[N.jugadores].find((x) => x[N.id] === yo) : null, eq = j && j[N.equipo] ? j[N.equipo][N.kitEquipo] : 0;
    if (eq !== miEquipo) { miEquipo = eq; document.documentElement.dataset.rvEquipo = eq; }
  }
  function armarKits(k) {
    if (!k || !N.kitAngulo || !["lados", "mio"].includes(k.para)) return null;
    const uno = (x) => ({ [N.kitAngulo]: x.a & 255, [N.kitLetra]: x.t & 0xffffff, [N.kitColores]: x.c.slice(0, 3).map((n) => n & 0xffffff) });
    try { return { para: k.para, rojo: uno(k.rojo), azul: uno(k.azul) }; } catch { return null; }
  }
  // ---------- la cámara va al que hizo el gol ----------
  let tantos = null, festeja = null;
  function mirarGol(s, juego) {
    if (!N.golesRojo) return;
    const r = juego[N.golesRojo] | 0, a = juego[N.golesAzul] | 0, t = performance.now(), antes = tantos;
    tantos = { r, a, t };
    if (!antes || t - antes.t > 1200) { festeja = null; return; }  // recién entro o se trabó: ese gol no lo vi
    if (r + a === antes.r + antes.a + 1 && r >= antes.r && a >= antes.a) festeja = toque ? { id: toque.id, t, eq: r > antes.r ? 1 : 2 } : null;
    else if (r + a < antes.r + antes.a) festeja = null;
    if (festeja) { const j = s[N.jugadores].find((x) => x[N.id] === festeja.id); if (!j || !j[N.disco] || t - festeja.t > 2300) festeja = null; else festeja.p = pos(j[N.disco]); }
  }
  const camara = (dibujador) => (aj.camGol && fallas < 3 && festeja && festeja.p && dibujador !== aparte ? festeja.p : null);
  const zoom = (n) => { const z = aj.zooms && aj.zooms[n - 1]; return z > 0 ? z : 1 + 0.25 * (n - 1); };

  const inicio = cuidado((s, miId, dibujador) => {
    if (dibujador !== aparte || !aparte) ultimaSala = s;
    if (dibujador) marcarMio(dibujador, miId);
    if (dibujador === aparte) return;  // es el que arma un clip o la repetición, no la cancha
    enPantalla = dibujador;
    if (yo !== miId) { yo = miId; document.documentElement.dataset.rvYo = miId; }  // para el VOS de la lista: hay quien juega con tu mismo nick
    if (aj.graba) guardarCuadro(s, dibujador);
    const juego = s[N.juego];
    if (window.__RE) window.__RE.mirar(s, miId);
    mirarLado(s);
    if (kits && kits.para === "mio") mirarEquipo(s);
    if (juego == null) { sala = null; toque = null; rastro = []; intento = null; return; }
    if (aj.falseo && N.teclas) mirarFalseo(s);
    if (sala !== juego[N.fisica]) { sala = juego[N.fisica]; rastro = []; }
    const pelota = pelotaDe(s), p = pos(pelota);
    if (aj.toque !== "no" || aj.camGol || aj.festGol) mirarToque(s, pelota);
    if (aj.camGol || aj.festGol) mirarGol(s, juego);
    if (aj.estela) {
      const u = rastro[rastro.length - 1];
      if (u && Math.hypot(u.x - p.x, u.y - p.y) > 120) rastro = [];  // saque: la pelota volvió al medio
      rastro.push({ x: p.x, y: p.y, t: performance.now() });
      while (rastro.length > 90 || (rastro.length && rastro[0].t < performance.now() - 450)) rastro.shift();
    } else if (rastro.length) rastro = [];
  });

  // ---------- jugar siempre del mismo lado ----------
  // El rojo ataca hacia la derecha y el azul hacia la izquierda. Si mi equipo arranca del otro lado del que elegí, la cancha
  // se dibuja espejada y mi izquierda se manda como derecha (la sala no se entera de nada).
  let dadoVuelta = false, teclado = null;
  const espejo = () => (dibujandoAparte ? vueltaAparte : dadoVuelta);
  function mirarLado(s) {
    let vuelta = false;
    if (aj.lado !== "no" && N.numEquipo) {
      const j = s[N.jugadores].find((x) => x[N.id] === yo), eq = j ? j[N.equipo][N.numEquipo] : 0;
      vuelta = (eq === 1 && aj.lado === "der") || (eq === 2 && aj.lado === "izq");
    }
    if (vuelta === dadoVuelta) return;
    dadoVuelta = vuelta;
    const t = teclado;
    // si cambió con una flecha apretada, se manda de nuevo para el lado que ahora corresponde
    if (t && t[N.ultimasTeclas] & 12) setTimeout(() => { if (t[N.ultimasTeclas] & 12) { t[N.ultimasTeclas] = -1; t[N.mandarTeclas](); } }, 0);
  }
  function entrada(teclas, quien) {
    teclado = quien;
    return dadoVuelta ? (teclas & ~12) | ((teclas & 4) << 1) | ((teclas & 8) >> 1) : teclas;
  }

  // ---------- avisar falseo ----------
  // Lo que ves adelanta lo que todavía no confirmó el host. Si en tu pantalla la patada salió y el host no la cuenta
  // (vuelve atrás, o pasa el tiempo sin que cuente), fue un falseo: borde rojo.
  let intento = null, usada = false, real = -1e9, aviso = -1e9;
  function mirarFalseo(s) {
    const j = s[N.jugadores].find((x) => x[N.id] === yo), t = performance.now();
    if (!j || !j[N.disco]) { intento = null; usada = false; return; }
    const tecla = (j[N.teclas] & 16) !== 0;
    if (!tecla) usada = false;  // cada vez que se aprieta vale una sola patada
    else if (!usada && !j[N.patea]) {  // en pantalla, la patada ya salió
      usada = true;
      if (!intento && t - real > 80) intento = { t, vuelta: 0 };
    }
    if (!intento) return;
    if (!tecla || !j[N.patea]) intento.vuelta = 0;
    else if (!intento.vuelta) intento.vuelta = t;  // volvió atrás: el host todavía me tiene sin patear
    if ((intento.vuelta && t - intento.vuelta > 80) || t - intento.t > 900) { aviso = t; intento = null; }
  }
  function pateo(j) {
    if (!j || j[N.id] !== yo) return;
    real = performance.now(); intento = null;
  }

  // debajo de los discos, con las coordenadas de la cancha
  const abajo = cuidado((c, s) => {
    if (!dibujandoAparte && window.__RE) window.__RE.dibujar(c, s);  // el estadio (estadio.js)
    if (aj.relieve) relieve(c, s, false);
    if (dibujandoAparte) return;
    const pelota = pelotaDe(s), r = pelota[N.radio];
    const largo = rastro.length;
    if (aj.estela && largo > 2) {
      c.save();
      c.lineCap = "butt";
      c.strokeStyle = toque && aj.toque !== "no" ? toque.color : color(pelota[N.color]);
      for (let i = 1; i < largo; i++) {
        c.globalAlpha = 0.5 * (i / largo) ** 2;
        c.lineWidth = Math.max(1, 2 * r * (i / largo));
        c.beginPath(); c.moveTo(rastro[i - 1].x, rastro[i - 1].y); c.lineTo(rastro[i].x, rastro[i].y); c.stroke();
      }
      c.restore();
    }
    if (aj.halo) {
      const j = s[N.jugadores].find((x) => x[N.id] === yo);
      if (j && j[N.disco]) {
        const d = j[N.disco];
        c.save();
        c.globalAlpha = 0.75; c.strokeStyle = aj.haloColor; c.lineWidth = 3;
        c.beginPath(); c.arc(pos(d).x, pos(d).y, Math.max(aj.haloTam, d[N.radio] + 4), 0, 2 * Math.PI); c.stroke();
        c.restore();
      }
    }
  });

  // ---------- la pelota a tu gusto: se dibuja justo encima de la de la sala, del mismo tamaño ----------
  let dibujoPelota = null, giro = 0, antesPelota = null;
  const armarPelota = () => PELOTA(aj, () => { dibujoPelota = null; });  // el dibujo (pelotaRiver) también lo usa la cancha de Ajustes
  function pintarPelota(c, pelota) {
    const p = pos(pelota), r = pelota[N.radio];
    dibujoPelota = dibujoPelota || armarPelota();
    if (antesPelota) { const dx = p.x - antesPelota.x, dy = p.y - antesPelota.y, d = Math.hypot(dx, dy); if (d < 40) giro += (d / r) * 0.35 * (Math.abs(dx) > 0.01 ? Math.sign(dx) : 1); }
    antesPelota = { x: p.x, y: p.y };
    c.save(); c.translate(p.x, p.y); c.rotate(giro); c.drawImage(dibujoPelota, -r, -r, 2 * r, 2 * r);
    c.strokeStyle = "#000"; c.lineWidth = aj.borde; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.restore();
  }

  // discos con relieve: una sombra en el piso y un brillo arriba. Las dos hojas se arman una sola vez
  let hojasRelieve = null;
  function relieve(c, s, brillo) {
    if (!hojasRelieve) hojasRelieve = [0, 1].map((b) => {
      const l = document.createElement("canvas"), g = l.getContext("2d"); l.width = l.height = 96;
      if (!b) { const d = g.createRadialGradient(48, 48, 24, 48, 48, 47); d.addColorStop(0, "rgba(0,0,0,.6)"); d.addColorStop(0.55, "rgba(0,0,0,.42)"); d.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = d; g.fillRect(0, 0, 96, 96); return l; }
      g.beginPath(); g.arc(48, 48, 47, 0, 7); g.clip();
      let d = g.createRadialGradient(34, 28, 2, 48, 48, 50); d.addColorStop(0, "rgba(255,255,255,.5)"); d.addColorStop(0.36, "rgba(255,255,255,.1)"); d.addColorStop(0.62, "rgba(0,0,0,0)"); d.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = d; g.fillRect(0, 0, 96, 96);
      return l;
    });
    const hoja = hojasRelieve[brillo ? 1 : 0], uno = (d) => { const p = pos(d), R = brillo ? d[N.radio] : d[N.radio] * 1.5; c.drawImage(hoja, p.x - R + (brillo ? 0 : 4), p.y - R + (brillo ? 0 : 5), 2 * R, 2 * R); };
    for (const j of jugadoresEnCancha(s)) uno(j[N.disco]);
    uno(pelotaDe(s));
  }

  // arriba de todo: el aro del último toque, el cartel y el minimapa
  const arriba = cuidado((c, s, marcador, chat) => {
    const pelota = pelotaDe(s);
    if (aj.pelota !== "no") pintarPelota(c, pelota);  // también en los clips
    if (aj.relieve) relieve(c, s, true);
    if (dibujandoAparte) return;
    if (aj.festGol && festeja && festeja.p) festejoEnJugador(c, s);
    if (toque && (aj.toque === "aro" || aj.toque === "ambos")) {
      c.save();
      c.strokeStyle = toque.color; c.lineWidth = 3;
      c.beginPath(); c.arc(pos(pelota).x, pos(pelota).y, pelota[N.radio] + 4, 0, 2 * Math.PI); c.stroke();
      c.restore();
    }
    c.save();
    c.resetTransform();
    const e = c.canvas.clientHeight ? c.canvas.height / c.canvas.clientHeight : 1;  // píxeles del lienzo por píxel de pantalla
    c.scale(e, e);
    // el rectángulo libre entre el marcador y el chat
    const zona = { w: c.canvas.width / e, desde: marcador / e, hasta: (c.canvas.height - chat) / e };
    if (toque && (aj.toque === "cartel" || aj.toque === "ambos")) cartel(c, zona);
    if (aj.mini) minimapa(c, s, zona);
    const hace = performance.now() - aviso;
    if (aj.falseo && hace < 420) {
      c.globalAlpha = Math.min(1, (420 - hace) / 260);
      c.strokeStyle = "#e30613"; c.lineWidth = 12;
      c.strokeRect(0, zona.desde, zona.w, zona.hasta - zona.desde);
    }
    c.restore();
  });

  // el que hizo el gol se agranda un rato, con dos ondas y el cartel: se copia lo que ya está dibujado (camiseta, foto y todo)
  function festejoEnJugador(c, s) {
    const j = s[N.jugadores].find((x) => x[N.id] === festeja.id), t = (performance.now() - festeja.t) / 1000;
    if (!j || !j[N.disco] || !c.getTransform || (N.numEquipo && j[N.equipo][N.numEquipo] !== festeja.eq)) return;  // en contra no se festeja
    const m = c.getTransform(), k = Math.abs(m.a) || 1, r = j[N.disco][N.radio] * k, x = m.a * festeja.p.x + m.e, y = m.d * festeja.p.y + m.f;
    const fuerza = Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (2.2 - t) / 0.35)), z = 1 + fuerza * (0.55 + 0.08 * Math.sin(t * 9));
    if (!(fuerza > 0) || x < -r || y < -r || x > c.canvas.width + r || y > c.canvas.height + r) return;
    const col = color(j[N.equipo][N.color]);
    c.save(); c.resetTransform();
    for (const d of [0, 0.35]) { const q = (t - d) / 0.8; if (q > 0 && q < 1) { c.globalAlpha = 1 - q; c.strokeStyle = col; c.lineWidth = 5 * k; c.beginPath(); c.arc(x, y, r * (1.4 + q * 2.6), 0, 2 * Math.PI); c.stroke(); } }
    c.globalAlpha = 1; c.save(); c.beginPath(); c.arc(x, y, r * z + k, 0, 2 * Math.PI); c.clip();
    c.drawImage(c.canvas, x - r - k, y - r - k, 2 * (r + k), 2 * (r + k), x - (r + k) * z, y - (r + k) * z, 2 * (r + k) * z, 2 * (r + k) * z); c.restore();
    c.globalAlpha = fuerza; c.font = `800 ${Math.round(17 * Math.max(1, k * 0.8))}px "Oswald River","Barlow Condensed",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const alto = 24 * Math.max(1, k * 0.8), w = c.measureText("GOL").width + alto * 0.8, cy = y - r * z - alto * 0.95;
    c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, cy - alto / 2, w, alto, alto * 0.25); c.fill(); c.fillStyle = "#fff"; c.fillText("GOL", x, cy + 1);
    c.restore();
  }

  function lugar(donde, w, h, zona) {
    const [v, l] = donde.split("-");
    return { x: l === "izq" ? 14 : l === "der" ? zona.w - w - 14 : (zona.w - w) / 2,
             y: v === "arriba" ? zona.desde + 14 : zona.hasta - h - 14 };
  }

  function cartel(c, zona) {
    c.font = "600 14px 'Segoe UI', system-ui, sans-serif";
    const nombre = toque.nombre.length > 22 ? toque.nombre.slice(0, 21) + "…" : toque.nombre;
    const w = c.measureText(nombre).width + 40, h = 28, { x, y } = lugar(aj.toquePos, w, h, zona);
    c.fillStyle = "rgba(10,10,12,.72)";
    c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
    c.fillStyle = toque.color; c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x + 15, y + h / 2, 6, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.fillStyle = "#fff"; c.textAlign = "left"; c.textBaseline = "middle";
    c.fillText(nombre, x + 28, y + h / 2 + 0.5);
  }

  function minimapa(c, s, zona) {
    const est = s[N.juego][N.estadio], ancho = est[N.limiteX] * 2, alto = est[N.limiteY] * 2;
    if (!(ancho > 0 && alto > 0)) return;
    const G = aj.miniGiro, k = Math.min(aj.miniTam / ancho, zona.w * 0.45 / (G ? alto : ancho), (zona.hasta - zona.desde) * (G ? 0.7 : 0.5) / (G ? ancho : alto));
    const w = (G ? alto : ancho) * k, h = (G ? ancho : alto) * k, { x, y } = lugar(aj.miniPos, w, h, zona);
    c.globalAlpha = aj.miniOpacidad;
    c.fillStyle = "#14161a";
    c.beginPath(); c.roundRect(x, y, w, h, 8); c.fill();
    c.save();
    c.clip();
    // con zoom, sigue a la pelota sin salirse de la cancha
    const z = aj.miniZoom, kz = k * z, b = pos(pelotaDe(s)), tope = (v, max) => Math.max(-max, Math.min(max, v));
    c.translate(x + w / 2, y + h / 2); if (G) c.rotate(-Math.PI / 2); c.scale(espejo() ? -kz : kz, kz);  // parado: el ataque para arriba
    if (z > 1) c.translate(-tope(b.x, (ancho / 2) * (1 - 1 / z)), -tope(b.y, (alto / 2) * (1 - 1 / z)));
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2 / kz;
    c.beginPath();
    for (const seg of est[N.segmentos]) {
      if (!seg[N.segVisible]) continue;
      const a = pos(seg[N.segDe]), b = pos(seg[N.segA]);
      if (0 * seg[N.segCurva] !== 0) { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); continue; }
      const m = seg[N.segCentro], r = Math.hypot(a.x - m.x, a.y - m.y), desde = Math.atan2(a.y - m.y, a.x - m.x);
      c.moveTo(a.x, a.y); c.arc(m.x, m.y, r, desde, Math.atan2(b.y - m.y, b.x - m.x));
    }
    c.stroke();
    const punto = (d, r, relleno, borde) => {
      c.beginPath(); c.arc(pos(d).x, pos(d).y, r / kz, 0, 2 * Math.PI);
      c.fillStyle = relleno; c.fill();
      if (borde) { c.strokeStyle = borde; c.lineWidth = 1.5 / kz; c.stroke(); }
    };
    for (const j of jugadoresEnCancha(s)) punto(j[N.disco], j[N.id] === yo ? 5 : 4, color(j[N.equipo][N.color]), j[N.id] === yo ? "#fff" : null);
    const pelota = pelotaDe(s);
    punto(pelota, 3, color(pelota[N.color]), "#000");
    c.restore();
  }

  // ---------- los últimos segundos, sin grabar video ----------
  // Grabar video todo el tiempo es lo que más pesaba (en una PC sin codificador en la placa lo comprime el procesador).
  // Acá se guardan sólo las posiciones de cada cuadro y, cada medio segundo, cómo está armada la sala (colores, camisetas,
  // zoom). El video se dibuja recién cuando hace falta, con el mismo dibujador de Haxball y la misma cámara.
  let SEGUNDOS = 38;  // lo que dura un clip y un poco más (el del gol se arma cuando termina la repetición)
  const CADA = 1000 / 60 - 1.5;
  let cuadros = [], molde = null, aparte = null, dibujandoAparte = false, vueltaAparte = false, principal = null, armando = false;

  const conProto = (o, cambios) => Object.assign(Object.create(Object.getPrototypeOf(o)), o, cambios);
  function armarMolde(s, dib) {
    const juego = s[N.juego], fis = juego[N.fisica], mapa = new Map();
    const discos = fis[N.discos].map((d) => {
      const p = pos(d), n = conProto(d, { [N.pos]: conProto(p, {}) });
      mapa.set(d, n);
      return n;
    });
    const jugadores = s[N.jugadores].map((j) => conProto(j, { [N.disco]: j[N.disco] ? mapa.get(j[N.disco]) || null : null }));
    const lienzo = lienzoDe(dib);
    return { t: performance.now(), discos, jugadores, activos: jugadores.filter((j) => j[N.disco]), vuelta: dadoVuelta, estadio: juego[N.estadio],
             w: lienzo.width, h: lienzo.height, zoom: dib[N.zoom], alto: dib[N.alto], escala: dib[N.escala],
             sala: conProto(s, { [N.jugadores]: jugadores, [N.juego]: conProto(juego, { [N.fisica]: conProto(fis, { [N.discos]: discos }) }) }) };
  }
  const lienzoDe = (dib) => dib.__rvLienzo || (dib.__rvLienzo = Object.values(dib).find((v) => v instanceof HTMLCanvasElement));

  function guardarCuadro(s, dib) {
    const juego = s[N.juego], t = performance.now(), ult = cuadros[cuadros.length - 1];
    if (juego == null || !dib || (ult && t - ult.t < CADA)) return;
    if (ult && t - ult.t > 2500) { cuadros = []; molde = null; }  // hubo un corte (saliste y entraste a otra sala): lo de antes no es de este partido
    principal = dib;
    const discos = juego[N.fisica][N.discos], jugs = s[N.jugadores], lienzo = lienzoDe(dib);
    let activos = 0;
    for (const j of jugs) if (j[N.disco]) activos++;
    if (!molde || t - molde.t > 500 || molde.discos.length !== discos.length || molde.jugadores.length !== jugs.length ||
        molde.activos.length !== activos || molde.estadio !== juego[N.estadio] || molde.h !== lienzo.height || molde.w !== lienzo.width ||
        molde.vuelta !== dadoVuelta || molde.zoom !== dib[N.zoom] || molde.alto !== dib[N.alto]) molde = armarMolde(s, dib);
    const d = new Float32Array(2 + discos.length * 2 + activos * 3 + 3);
    let i = 0;
    d[i++] = dib[N.camara].x; d[i++] = dib[N.camara].y;
    for (const x of discos) { const p = x[N.pos]; d[i++] = p.x; d[i++] = p.y; }
    for (const j of jugs) if (j[N.disco]) { d[i++] = j[N.patea] ? 1 : 0; d[i++] = j[N.espera1]; d[i++] = j[N.espera2]; }
    d[i++] = juego[N.golesRojo] | 0; d[i++] = juego[N.golesAzul] | 0; d[i++] = juego[N.tiempo] | 0;
    cuadros.push({ t, molde, d });
    if (cuadros.length > SEGUNDOS * 75) cuadros.splice(0, cuadros.length - SEGUNDOS * 60);  // se tiran de a muchos: cuesta menos
  }

  function dibujarCuadro(c, w, h) {
    if (!aparte || aparte.constructor !== principal.constructor) { const m = window.__cero; if (m) m.aparte = true; try { aparte = new principal.constructor(false); } finally { if (m) m.aparte = false; } }
    const m = c.molde, l = lienzoDe(aparte), d = c.d;
    if (l.width !== w || l.height !== h) { l.width = w; l.height = h; }
    aparte[N.zoom] = m.zoom; aparte[N.alto] = m.alto; aparte[N.escala] = m.escala * (h / m.h);
    aparte[N.marcador] = 0; aparte[N.chat] = 0;
    let i = 0;
    aparte[N.camara].x = d[i++]; aparte[N.camara].y = d[i++];
    for (const x of m.discos) { const p = x[N.pos]; p.x = d[i++]; p.y = d[i++]; }
    for (const j of m.activos) { j[N.patea] = d[i++] === 1; j[N.espera1] = d[i++]; j[N.espera2] = d[i++]; }
    aparte[N.reloj] = performance.now() + 5;  // sin tiempo pasado, la cámara se queda en la que se guardó
    dibujandoAparte = true; vueltaAparte = m.vuelta; if (window.__cero) window.__cero.aparte = true;
    try { aparte[N.dibujar](m.sala, yo); } finally { dibujandoAparte = false; if (window.__cero) window.__cero.aparte = false; }
    return l;
  }
  // los cuadros de los últimos `seg` segundos, a `fps` parejos
  function elegir(seg, fps, antes = 0) {
    if (!cuadros.length) return [];
    const fin = cuadros[cuadros.length - 1].t - antes * 1000, ini = Math.max(cuadros[0].t, fin - seg * 1000), out = [];
    let k = 0;
    for (let t = ini; t <= fin; t += 1000 / fps) {
      while (k < cuadros.length - 1 && cuadros[k + 1].t <= t) k++;
      out.push(cuadros[k]);
    }
    return out;
  }
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  // arma el clip: de a un cuadro cada tanto, para que el partido siga sin tirones mientras tanto
  // el marcador arriba del video, con tus nombres y camisetas (en la sala es parte de la página, no de la cancha)
  function pintarMarcador(g, w, d) {
    const [r, a, t] = d.slice(-3), vuelta = kits && kits.para === "mio" && miEquipo === 2, e = w / 1280;
    const nombre = (x) => String(x || "").slice(0, 14), noms = [nombre(aj.marRojo), nombre(aj.marAzul)], ks = kits ? [kits.rojo, kits.azul] : null;
    if (vuelta) { noms.reverse(); if (ks) ks.reverse(); }
    if (kits && kits.para === "mio" && !miEquipo) ks.length = 0;
    const cols = [0, 1].map((i) => (ks && ks[i] ? ks[i][N.kitColores].map(color) : [i ? "#5689e5" : "#e56e56"]));
    const partes = [[noms[0], 20], [cols[0]], [String(r), 27], ["-", 22], [String(a), 27], [cols[1]], [noms[1], 20], [`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`, 20]].filter((p) => p[0].length);
    g.save(); g.scale(e, e); g.textBaseline = "middle"; g.textAlign = "left";
    const fuente = (n) => { g.font = `800 ${n + 3}px "River Barlow","Barlow Condensed",Arial,sans-serif`; }, ancho = (p) => { if (p.length < 2) return 18; fuente(p[1]); return g.measureText(p[0]).width; };
    const AIRE = 12, total = partes.reduce((x, p) => x + ancho(p) + AIRE, 28);
    let x = 640 - total / 2;
    g.fillStyle = "rgba(11,11,11,.86)"; g.beginPath(); g.roundRect(x, -12, total, 54, 12); g.fill(); x += 20;
    for (const p of partes) {
      const n = ancho(p);
      if (p.length < 2) { p[0].forEach((c, i) => { g.fillStyle = c; g.fillRect(x + (i * 18) / p[0].length, 12, 18 / p[0].length + 0.4, 18); }); }
      else { g.fillStyle = "#f4f4f5"; g.fillText(p[0], x, 22); }
      x += n + AIRE;
    }
    g.restore();
  }
  // op: alto (720 o 1080), marcador (sí/no), antes (que termine hace tantos segundos)
  async function clip(seg, fps, op = {}) {
    if (armando) return { ocupado: true };
    const lista = elegir(seg, fps, op.antes || 0);
    if (lista.length < fps) return null;
    armando = true;
    let codificador = null;
    try {
      const m = lista[lista.length - 1].molde, grande = op.alto === 1080;
      // en 1080 se dibuja de nuevo a ese tamaño aunque tu ventana sea más chica: queda nítido
      const k = grande ? Math.min(1920 / m.w, 1080 / m.h) : Math.min(1, 1280 / m.w, 720 / m.h);
      const w = Math.max(2, Math.round(m.w * k) & ~1), h = Math.max(2, Math.round(m.h * k) & ~1);
      const pedazos = [], codec = grande && fps > 30 ? "avc1.4d002a" : "avc1.4d0028";
      let descripcion = null, error = null, mezcla = null;
      if (op.marcador && N.golesRojo) { mezcla = document.createElement("canvas"); mezcla.width = w; mezcla.height = h; try { await document.fonts.load('800 20px "River Barlow"'); } catch { /* va con otra letra */ } }
      codificador = new VideoEncoder({
        output: (p, meta) => {
          if (meta?.decoderConfig?.description) descripcion = new Uint8Array(meta.decoderConfig.description).slice();
          const datos = new Uint8Array(p.byteLength); p.copyTo(datos);
          pedazos.push({ datos, tipo: p.type, ts: p.timestamp, dur: Math.round(1e6 / fps) });
        },
        error: (e) => { error = e; } });
      codificador.configure({ codec, width: w, height: h, bitrate: grande ? (fps > 30 ? 14e6 : 9e6) : 5e6, framerate: fps, avc: { format: "avc" } });
      for (let i = 0; i < lista.length && !error; i++) {
        let dibujo = dibujarCuadro(lista[i], w, h);
        if (mezcla) { const g = mezcla.getContext("2d"); g.drawImage(dibujo, 0, 0); pintarMarcador(g, w, lista[i].d); dibujo = mezcla; }
        const cuadro = new VideoFrame(dibujo, { timestamp: Math.round((i * 1e6) / fps) });
        codificador.encode(cuadro, { keyFrame: i % fps === 0 });
        cuadro.close();
        await esperar(4);
        while (codificador.encodeQueueSize > 2 && !error) await esperar(4);
      }
      if (error) throw error;
      await codificador.flush();
      return descripcion && pedazos.length ? { ancho: w, alto: h, codec, descripcion, pedazos } : null;
    } finally {
      armando = false;
      try { if (codificador && codificador.state !== "closed") codificador.close(); } catch { /* ya estaba */ }
    }
  }

  // la repetición del gol: los últimos segundos, dibujados en el lienzo que puso la app
  async function repetir(selector, seg) {
    const destino = document.querySelector(selector), lista = elegir(seg, 30);
    if (!destino || lista.length < 30) return false;
    const m = lista[lista.length - 1].molde, w = 480, h = Math.round((480 * m.h) / m.w);
    destino.width = w; destino.height = h;
    const g = destino.getContext("2d"), t0 = performance.now();
    for (let i = 0; i < lista.length && destino.isConnected; i = Math.max(i + 1, Math.floor((performance.now() - t0) / (1000 / 30)))) {
      if (!armando) g.drawImage(dibujarCuadro(lista[i], w, h), 0, 0);
      await esperar(Math.max(4, t0 + (i + 1) * (1000 / 30) - performance.now()));
    }
    return true;
  }

  // ---------- más cuadros que los del monitor ----------
  // Haxball dibuja una vez por cuadro del monitor. Con esto dibuja hasta `fps` veces por segundo, así lo que llega a la
  // pantalla es más nuevo (menos delay). Entre cuadro y cuadro se devuelve el control: las teclas entran siempre primero.
  // Si igual empiezan a llegar tarde, vuelve solo al ritmo del monitor hasta que se elija otra vez en Ajustes.
  const canal = new MessageChannel();
  let tarde = [], frenado = false, turno = 0, enEspera = null, previo = 0;
  canal.port1.onmessage = () => {
    const falta = previo + 1000 / aj.fps - performance.now();
    if (falta > 0.7) { setTimeout(() => canal.port2.postMessage(0), falta - 0.5); return; }
    const f = enEspera; enEspera = null;
    previo = Math.max(previo + 1000 / (aj.fps || 60), performance.now() - 1000 / (aj.fps || 60));
    if (f) f.fn(performance.now());
  };
  // Sólo con el canvas común: el de baja latencia no frena cuando se le manda de más y la pantalla queda segundos atrás
  let enPantalla = null;
  const conMotor = () => !!window.__cero && !window.__cero.soloMide;  // con el motor de Cero (motor/nucleo.js) el ritmo lo lleva él
  const rapido = () => !conMotor() && !!aj.fps && !frenado && performance.now() >= pausaHasta;
  // Si la placa no llega a dibujar bastante más que el monitor, ir rápido no suma y agrega atraso: un minuto a la par del
  // monitor y se vuelve a probar.
  let pausaHasta = 0, dibujados = 0, mostrados = 0, contando = false, desdeCuenta = 0;
  function contar() {
    if (!rapido()) { contando = false; return; }
    window.requestAnimationFrame(contar);
    const t = performance.now();
    if (!contando) { contando = true; dibujados = mostrados = 0; desdeCuenta = t; return; }
    mostrados++;
    if (t - desdeCuenta < 2000 || mostrados < 4) return;
    if (dibujados < mostrados * 1.4) pausaHasta = t + 60000;
    dibujados = mostrados = 0; desdeCuenta = t;
  }
  function frena() {
    const c = enPantalla && lienzoDe(enPantalla);
    return !!c && c.getContext("2d").getContextAttributes?.().desynchronized === false;
  }
  // si con el motor sin límite esta PC anda peor que a la par del monitor (cinco segundos seguidos), se vuelve a eso
  function alMonitor() {
    if (frenado) return; frenado = true; tarde = [];
    if (conMotor()) window.__cero.ajustar({ tope: window.__cero.hz() });
    window.dispatchEvent(new CustomEvent("river-fps-frenado"));
  }
  let peores = 0;
  if (conMotor()) setInterval(() => {
    if (!aj.fps || frenado || document.hidden || !enPantalla || !lienzoDe(enPantalla)?.isConnected) { peores = 0; return; }
    const r = window.__cero.resumen(); if (r && r.ritmo === "libre" && r.dibujo === "WebGL" && r.peorQueMonitor) { if (++peores >= 10) alMonitor(); } else peores = 0;
  }, 500);
  function cuadro(fn) {
    if (!rapido() || document.hidden || !frena()) return window.requestAnimationFrame(fn);
    dibujados++;
    if (!contando) contar();
    enEspera = { fn, id: --turno };
    canal.port2.postMessage(0);
    return turno;
  }
  function cancelar(id) {
    if (id < 0) { if (enEspera && enEspera.id === id) enEspera = null; } else window.cancelAnimationFrame(id);
  }
  window.addEventListener("keydown", (e) => {
    if (!aj.fps || frenado || e.repeat || !e.isTrusted) return;
    tarde.push(performance.now() - e.timeStamp);
    if (tarde.length > 12) tarde.shift();
    if (tarde.filter((d) => d > 60).length >= 4) alMonitor();
  }, true);

  // ---------- la conexión con el host ----------
  // Haxball se conecta por el primer camino que anda, aunque haya otro mejor. Con «Sólo IPv4» no se ofrecen ni se prueban
  // los caminos IPv6 (en algunos proveedores andan peor). Vale desde la próxima sala. `red` dice por dónde está conectado.
  const Original = window.RTCPeerConnection, conexiones = new Set();
  const esIPv6 = (c) => String((c && c.candidate) || "").split(" ")[4]?.includes(":") === true;
  const filtrar = (c) => aj.conexion === "ipv4" && esIPv6(c);
  if (typeof Original === "function") {
    window.RTCPeerConnection = class extends Original {
      constructor(...a) { super(...a); conexiones.add(this); }
      set onicecandidate(f) { super.onicecandidate = f && ((e) => { if (!filtrar(e.candidate)) f.call(this, e); }); }
      get onicecandidate() { return super.onicecandidate; }
      addIceCandidate(c, ...r) { return filtrar(c) ? Promise.resolve() : super.addIceCandidate(c, ...r); }
      close() { conexiones.delete(this); super.close(); }
    };
  }
  async function red() {
    const vivas = [...conexiones].filter((c) => c.connectionState === "connected");
    if (vivas.length !== 1) return { conexiones: vivas.length };  // 0: sin sala · más de una: el host sos vos
    const datos = new Map();
    (await vivas[0].getStats()).forEach((x) => datos.set(x.id, x));
    const par = [...datos.values()].find((x) => x.type === "candidate-pair" && x.nominated && x.state === "succeeded");
    if (!par) return { conexiones: 1 };
    const mio = datos.get(par.localCandidateId) || {}, suyo = datos.get(par.remoteCandidateId) || {};
    const ip = suyo.address || suyo.ip || mio.address || mio.ip || "";
    return { conexiones: 1, ipv6: ip ? ip.includes(":") : null, relay: mio.candidateType === "relay" || suyo.candidateType === "relay",
             local: mio.candidateType === "host" && suyo.candidateType === "host" && !ip.includes(":"), ms: Math.round((par.currentRoundTripTime || 0) * 1000) };
  }

  window.__RC = {
    inicio, abajo, arriba, cuadro, cancelar, rapido, clip, repetir, red, espejo, entrada, pateo, camiseta, mapa, camara, zoom,
    graba: () => aj.graba && fallas < 3 && typeof VideoEncoder !== "undefined",
    sinHalo: () => aj.halo && fallas < 3 && !dibujandoAparte,
    lineas: () => aj.lineas, borde: () => aj.borde, flechas: () => aj.flechas,
    olvidar() { cuadros = []; molde = null; aparte = null; rastro = []; toque = null; intento = null; sala = null; tantos = festeja = null; },  // saliste de la sala
    ajustar(n) {
      const v = { ...BASE, ...(n || {}) };
      if (window.__RE) window.__RE.ajustar(n);
      if (v.fps !== aj.fps) { frenado = false; tarde = []; pausaHasta = 0; window.__cero?.ajustar({ tope: !v.fps ? window.__cero.hz() : v.fps >= 5000 ? 0 : v.fps }); }  // el tope del motor sólo cuenta si la app arrancó sin el límite de Chromium
      if (!v.graba) { cuadros = []; molde = null; aparte = null; }
      aj = { ...v,
        toque: ["no", "aro", "cartel", "ambos"].includes(v.toque) ? v.toque : "no",
        toquePos: /^(arriba|abajo)(-izq|-der)?$/.test(v.toquePos) ? v.toquePos : BASE.toquePos,
        miniPos: /^(arriba|abajo)(-izq|-der)?$/.test(v.miniPos) ? v.miniPos : BASE.miniPos,
        lado: ["no", "izq", "der"].includes(v.lado) ? v.lado : "no", falseo: v.falseo === true,
        haloColor: /^#[0-9a-f]{6}$/i.test(v.haloColor) ? v.haloColor : BASE.haloColor,
        haloTam: num(v.haloTam, 16, 60, 25), miniTam: num(v.miniTam, 120, 480, 220), miniOpacidad: num(v.miniOpacidad, 0.2, 1, 0.75), miniZoom: num(v.miniZoom, 1, 4, 1),
        pelota: ["no", "lisa", "clasica", "estrellas", "banda", "foto"].includes(v.pelota) ? v.pelota : "no", pelColor: /^#[0-9a-f]{6}$/i.test(v.pelColor) ? v.pelColor : BASE.pelColor, pelFoto: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{20,200000}$/.test(v.pelFoto || "") ? v.pelFoto : "", miniGiro: v.miniGiro === true, relieve: v.relieve === true, camGol: v.camGol === true, festGol: v.festGol !== false, zooms: Array.isArray(v.zooms) ? Array.from({ length: 9 }, (_, i) => (+v.zooms[i] >= 0.4 && +v.zooms[i] <= 6 ? +v.zooms[i] : 0)) : null, pelColor2: /^#[0-9a-f]{6}$/i.test(v.pelColor2) ? v.pelColor2 : BASE.pelColor2,
        fps: v.fps ? num(v.fps, 60, 5000, 0) : 0, graba: v.graba === true, conexion: v.conexion === "ipv4" ? "ipv4" : "auto",
        lineas: num(v.lineas, 1, 8, 3), borde: num(v.borde, 0.5, 6, 2), flechas: num(v.flechas, 0.5, 3, 1) };
      SEGUNDOS = num(v.clipSeg, 10, 60, 30) + 8;
      kits = armarKits(v.camisetas);
      if (aj.toque === "no" && !aj.camGol && !aj.festGol) toque = null;
      dibujoPelota = null;
      fallas = 0;
    },
    // en qué equipo estás ahora (0 espectador) según la sala, sin depender de que la lista de jugadores esté a la vista
    miEquipoYa() { const s = ultimaSala, j = s && N.kitEquipo ? s[N.jugadores].find((x) => x[N.id] === yo) : null; return j && j[N.equipo] ? j[N.equipo][N.kitEquipo] | 0 : 0; },
    estado: () => ({ fallas, toque, rastro: rastro.length, yo, aj, kits, miEquipo, dadoVuelta, falseos: aviso, cuadros: cuadros.length, frenado, enPausa: performance.now() < pausaHasta }),
  };
  window.__RC.ajustar(window.__riverCapa);
}

// Busca en el código del juego cómo se llama cada cosa. Devuelve null si falta una (entonces la capa no se pone).
const ID = "([\\w$]+)";
const PISTAS = [
  // las flechas de los que quedan fuera de la pantalla recorren la pelota y todos los jugadores
  [`var d=a\\.${ID};if\\(null!=d\\)for\\(d=d\\.${ID}\\.${ID}\\[0\\],this\\.[\\w$]+\\(d\\.${ID},d\\.${ID},b,c\\),d=0,a=a\\.${ID};d<a\\.length;\\)` +
   `\\{let e=a\\[d\\];\\+\\+d;null!=e\\.${ID}&&this\\.[\\w$]+\\(e\\.[\\w$]+\\.[\\w$]+,e\\.${ID}\\.`,
   ["juego", "fisica", "discos", "pos", "color", "jugadores", "disco", "equipo"]],
  [`\\{0>a\\.${ID}\\|\\|\\(this\\.[\\w$]+\\.beginPath\\(\\)`, ["radio"]],
  [`let L=this\\.[\\w$]+\\.get\\(z\\.${ID}\\)`, ["id"]],
  [`!a\\.${ID}\\?"black":a\\.\\1&&0>=a\\.${ID}&&0<=a\\.${ID}\\?`, ["patea", "espera1", "espera2"]],
  // el dibujador: su reloj, su función y los números de la cámara
  [`${ID}\\(a,b\\)\\{var c=window\\.performance\\.now\\(\\);let d=\\(c-this\\.${ID}\\)\\/1E3;`, ["dibujar", "reloj"]],
  [`this\\.${ID}=1;this\\.${ID}=100;this\\.${ID}=35;this\\.${ID}=0;this\\.${ID}=1\\.5;this\\.${ID}=new `,
   ["escala", "chat", "marcador", "alto", "zoom", "camara"]],
  [`a\\.${ID}!=this\\.\\1&&\\(this\\.\\1=a\\.\\1,this\\.`, ["nombre"]],
  [`a>2\\*c\\.${ID}\\?this\\.`, ["limiteX"]],
  [`b>2\\*c\\.${ID}\\?this\\.`, ["limiteY"]],
  [`this\\.[\\w$]+\\.lineWidth=3;this\\.[\\w$]+\\(c\\.${ID}\\);`, ["estadio"]],
  [`if\\(null!=a\\)\\{var b=0;for\\(a=a\\.${ID};b<a\\.length;\\)this\\.[\\w$]+\\(a\\[b\\+\\+\\]\\)`, ["segmentos"]],
  [`\\{if\\(a\\.${ID}\\)\\{this\\.[\\w$]+\\.beginPath\\(\\);this\\.[\\w$]+\\.strokeStyle=[\\w$]+\\.[\\w$]+\\(a\\.[\\w$]+\\);var b=a\\.${ID}\\.[\\w$]+,c=a\\.${ID}\\.[\\w$]+;` +
   `if\\(0!=0\\*a\\.${ID}\\)[^;]*;else\\{a=a\\.${ID};`, ["segVisible", "segDe", "segA", "segCurva", "segCentro"]],
];
function encontrarNombres(js) {
  js = js.replace(/\n/g, "");  // el archivo viene cortado en renglones
  const N = {};
  for (const [pista, claves] of PISTAS) {
    const m = js.match(new RegExp(pista));
    if (!m) return null;
    claves.forEach((k, i) => { N[k] = m[i + 1]; });
  }
  return N;
}

if (typeof module !== "undefined") module.exports = { pelotaRiver, capaSala, encontrarNombres, CAPA_BASE };
