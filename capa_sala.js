// La capa de River en la cancha de las salas: lo que se dibuja adentro del lienzo de Haxball, en el mismo cuadro.
// `capaSala` viaja como texto adentro de game-min.js (la agrega parches_juego.js), así que no puede usar nada de afuera.
// Sólo mira el estado del juego y dibuja: no toca la física, ni lo que se manda a la sala, ni lo que ven los demás.
// N = cómo se llama cada cosa en esta versión de Haxball (los nombres cambian: los encuentra `encontrarNombres`).
// Si algo falla 3 veces, la capa se apaga sola y Haxball sigue dibujando como siempre.

const CAPA_BASE = { toque: "no", toquePos: "arriba", estela: false, halo: false, haloColor: "#ffffff", haloTam: 25,
                    mini: false, miniPos: "abajo-der", miniTam: 220, miniOpacidad: 0.75, lineas: 3, borde: 2, flechas: 1 };

function capaSala(N, BASE) {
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

  const inicio = cuidado((s, miId) => {
    yo = miId;
    const juego = s[N.juego];
    if (juego == null) { sala = null; toque = null; rastro = []; return; }
    if (sala !== juego[N.fisica]) { sala = juego[N.fisica]; rastro = []; }
    const pelota = pelotaDe(s), p = pos(pelota);
    if (aj.toque !== "no") mirarToque(s, pelota);
    if (aj.estela) {
      const u = rastro[rastro.length - 1];
      if (u && Math.hypot(u.x - p.x, u.y - p.y) > 120) rastro = [];  // saque: la pelota volvió al medio
      rastro.push({ x: p.x, y: p.y, t: performance.now() });
      while (rastro.length > 90 || (rastro.length && rastro[0].t < performance.now() - 450)) rastro.shift();
    } else if (rastro.length) rastro = [];
  });

  // debajo de los discos, con las coordenadas de la cancha
  const abajo = cuidado((c, s) => {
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

  // arriba de todo: el aro del último toque, el cartel y el minimapa
  const arriba = cuidado((c, s, marcador, chat) => {
    const pelota = pelotaDe(s);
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
    c.restore();
  });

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
    const k = Math.min(aj.miniTam / ancho, zona.w * 0.45 / ancho, (zona.hasta - zona.desde) * 0.5 / alto);
    const w = ancho * k, h = alto * k, { x, y } = lugar(aj.miniPos, w, h, zona);
    c.globalAlpha = aj.miniOpacidad;
    c.fillStyle = "#14161a";
    c.beginPath(); c.roundRect(x, y, w, h, 8); c.fill();
    c.save();
    c.clip();
    c.translate(x + w / 2, y + h / 2); c.scale(k, k);
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2 / k;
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
      c.beginPath(); c.arc(pos(d).x, pos(d).y, r / k, 0, 2 * Math.PI);
      c.fillStyle = relleno; c.fill();
      if (borde) { c.strokeStyle = borde; c.lineWidth = 1.5 / k; c.stroke(); }
    };
    for (const j of jugadoresEnCancha(s)) punto(j[N.disco], j[N.id] === yo ? 5 : 4, color(j[N.equipo][N.color]), j[N.id] === yo ? "#fff" : null);
    const pelota = pelotaDe(s);
    punto(pelota, 3, color(pelota[N.color]), "#000");
    c.restore();
  }

  window.__RC = {
    inicio, abajo, arriba,
    sinHalo: () => aj.halo && fallas < 3,
    lineas: () => aj.lineas, borde: () => aj.borde, flechas: () => aj.flechas,
    ajustar(n) {
      const v = { ...BASE, ...(n || {}) };
      aj = { ...v,
        toque: ["no", "aro", "cartel", "ambos"].includes(v.toque) ? v.toque : "no",
        toquePos: /^(arriba|abajo)(-izq|-der)?$/.test(v.toquePos) ? v.toquePos : BASE.toquePos,
        miniPos: /^(arriba|abajo)(-izq|-der)?$/.test(v.miniPos) ? v.miniPos : BASE.miniPos,
        haloColor: /^#[0-9a-f]{6}$/i.test(v.haloColor) ? v.haloColor : BASE.haloColor,
        haloTam: num(v.haloTam, 16, 60, 25), miniTam: num(v.miniTam, 120, 480, 220), miniOpacidad: num(v.miniOpacidad, 0.2, 1, 0.75),
        lineas: num(v.lineas, 1, 8, 3), borde: num(v.borde, 0.5, 6, 2), flechas: num(v.flechas, 0.5, 3, 1) };
      if (aj.toque === "no") toque = null;
      fallas = 0;
    },
    estado: () => ({ fallas, toque, rastro: rastro.length, yo, aj }),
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
  [`!a\\.${ID}\\?"black":a\\.\\1&&0>=a\\.`, ["patea"]],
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

module.exports = { capaSala, encontrarNombres, CAPA_BASE };
