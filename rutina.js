// La rutina de Entrenar: los ejercicios, cuánto dura cada uno y cómo se cuentan solos. Sin pantalla (eso está en
// entrenar.html): recibe un cuadro por tick de la física y devuelve cómo venís. Se prueba con tests/test_rutina.js
(function (raiz) {
  "use strict";
  const FPS = 60, PARED = 26;  // a menos de esto entre la pelota y la pared, está pegada
  const EJERCICIOS = [
    { id: "girar", nombre: "Girar alrededor", min: 5, unidad: "vueltas", una: "vuelta", que: "Dale vueltas a la pelota de cerca, sin tocarla.", para: "Para dejar de resbalarte." },
    { id: "pared", nombre: "Autopases", min: 8, unidad: "pases", una: "pase", que: "Pateala contra la pared y agarrala cuando vuelve. Empezá lejos y acercate. Cambiá de pared cada 2 minutos.", para: "Es la base de casi todo." },
    { id: "bunny", nombre: "Bunny jump", min: 5, unidad: "seguidos", una: "toque", que: "Pegado a la pared, toquecitos cortos: la pelota rebota y vuelve a vos, sin que se escape.", para: "Para tener más control." },
    { id: "esquina", nombre: "Cambio de esquina", min: 5, unidad: "cambios", una: "cambio", que: "En un rincón, pasala de una pared a la otra sin perderla. Hacelo en los cuatro.", para: "Es el primer paso del esquineo." },
    { id: "rifle", nombre: "Rifle (RF)", min: 5, unidad: "rifles", una: "rifle", que: "Dos patadas muy seguidas: la segunda, apenas vuelve de la pared, sale mucho más fuerte.", para: "El tiro de los que esquinean." },
    { id: "x1", nombre: "Tres 1 contra 1", min: 0, unidad: "partidos", una: "partido", que: "Tres partidos cortos contra la IA. Todo lo de antes, pero con alguien encima.", para: "Es lo que más hace mejorar." },
  ];
  // los números del RF son los del analizador de recs (analizador/analizar_rec.js)
  const RIFLE_CUADROS = 12, RIFLE_VEL = 8.5, RIFLE_SUBE = 1.4;

  // campo: { x, y } hasta dónde llega la pelota, desde el centro
  function contador(id, campo) {
    let n = 0, racha = 0, mejor = 0, t = 0;
    let angulo = null, giro = 0, vAntes = null, rebote = null, control = -1e9, tocaba = false, patada = null, ultPared = null, tPared = -1e9, espera = null;
    const suma = () => { n++; racha++; if (racha > mejor) mejor = racha; };
    const corta = () => { racha = 0; };
    // q: { px, py, pvx, pvy, pr, jx, jy, jr, patea } — la pelota, tu jugador y si le pegaste en este cuadro
    function paso(q) {
      t++;
      const d = Math.hypot(q.jx - q.px, q.jy - q.py), toca = d < q.pr + q.jr + 1.2, vel = Math.hypot(q.pvx, q.pvy);
      let sono = false;
      const cuenta = () => { suma(); sono = true; };
      // ¿rebotó en una pared? cambió el sentido contra esa pared y no fue por vos
      let reb = null;
      if (vAntes) {
        if (vAntes.y * q.pvy < 0 && Math.abs(q.py) > campo.y - PARED && Math.abs(vAntes.y) > 0.3) reb = q.py < 0 ? "arriba" : "abajo";
        else if (vAntes.x * q.pvx < 0 && Math.abs(q.px) > campo.x - PARED && Math.abs(vAntes.x) > 0.3) reb = q.px < 0 ? "izquierda" : "derecha";
      }
      if (id === "girar") {
        const a = Math.atan2(q.jy - q.py, q.jx - q.px);
        if (d > 90 || vel > 1.5) { giro = 0; if (d > 90) corta(); }
        else if (angulo != null) { let x = a - angulo; if (x > Math.PI) x -= 2 * Math.PI; if (x < -Math.PI) x += 2 * Math.PI; giro += x; }
        angulo = a;
        if (toca && !tocaba) { giro = 0; corta(); }
        if (Math.abs(giro) >= 2 * Math.PI) { giro -= Math.sign(giro) * 2 * Math.PI; cuenta(); }
      } else if (id === "pared") {
        if (q.patea) espera = { t, reb: false };
        if (espera && reb) espera.reb = true;
        if (espera && espera.reb && t - espera.t > 8 && (toca || q.patea)) { espera = q.patea ? { t, reb: false } : null; cuenta(); control = t; }
        if (espera && t - espera.t > 3 * FPS) { espera = null; corta(); }
      } else if (id === "bunny") {
        const pegada = Math.abs(q.py) > campo.y - 3 * PARED || Math.abs(q.px) > campo.x - 3 * PARED;
        if (reb && d < 80) rebote = t;
        if (rebote != null && (toca && !tocaba || q.patea) && t - rebote < 0.6 * FPS && pegada) { rebote = null; cuenta(); control = t; }
        if (d > 95 || t - control > 2 * FPS && racha) corta();
      } else if (id === "esquina") {
        const cx = Math.abs(q.px) > campo.x - 5 * PARED, cy = Math.abs(q.py) > campo.y - 5 * PARED;
        const enX = Math.abs(q.px) > campo.x - PARED, enY = Math.abs(q.py) > campo.y - PARED;
        const cual = enX && !enY ? "x" : enY && !enX ? "y" : null;
        if (cx && cy && d < 95) {
          if (cual && (toca || q.patea || reb)) { if (ultPared && cual !== ultPared && t - tPared < 2.5 * FPS) cuenta(); ultPared = cual; tPared = t; }
        } else { ultPared = null; if (d > 95 || !(cx && cy)) corta(); }
      } else if (id === "rifle") {
        if (q.patea) {
          if (patada && t - patada.t <= RIFLE_CUADROS && vel >= RIFLE_VEL && vel >= RIFLE_SUBE * patada.vel) { cuenta(); patada = null; }
          else patada = { t, vel };
        }
      }
      vAntes = { x: q.pvx, y: q.pvy }; tocaba = toca;
      return { n, racha, mejor, sono };
    }
    return { paso, estado: () => ({ n, racha, mejor }) };
  }

  // ---------- encontrá tu extrapolation: pruebas cortas a ciegas alrededor del que usás ----------
  // Triangular, como la sensibilidad del mouse: la mitad, el tuyo y una vez y media; después se afina alrededor del mejor.
  const cinco = (v) => Math.round(v / 5) * 5;
  function triangulo(base) { const b = Math.max(40, Math.min(300, cinco(Number(base) || 100))); return [cinco(b / 2), b, cinco(b * 1.5)]; }
  // l: [{ ext, puntos }] de la primera vuelta → los dos que faltan probar, pegados al mejor
  function afinar(l) {
    const o = [...l].sort((a, b) => a.ext - b.ext), i = o.indexOf(mejorDe(o)), paso = (a, b) => cinco((a + b) / 2);
    const s = [];
    s.push(i > 0 ? paso(o[i - 1].ext, o[i].ext) : cinco(o[i].ext * 0.6));
    s.push(i < o.length - 1 ? paso(o[i].ext, o[i + 1].ext) : cinco(o[i].ext * 1.2));
    return s.filter((v) => !o.some((x) => x.ext === v));
  }
  // empatados, gana el más bajo: la pelota se ve menos a los saltos
  function mejorDe(l) { return [...l].sort((a, b) => b.puntos - a.puntos || a.ext - b.ext)[0]; }
  // hay diferencia de verdad o te da lo mismo
  function claro(l) { const o = [...l].sort((a, b) => b.puntos - a.puntos); return o.length > 1 && o[0].puntos >= 3 && o[0].puntos - o[1].puntos >= Math.max(2, o[0].puntos * 0.2); }
  function mezclar(l, azar = Math.random) { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

  const todo = { EJERCICIOS, contador, triangulo, afinar, mejorDe, claro, mezclar, FPS };
  if (typeof module !== "undefined" && module.exports) module.exports = todo; else raiz.Rutina = todo;
})(typeof window !== "undefined" ? window : globalThis);
