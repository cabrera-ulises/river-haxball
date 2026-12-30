// La mente de cada jugador: en vez de seguir una lista de reglas, imagina qué pasaría con cada cosa que puede hacer y elige
// la que más conviene. Cada jugador tiene la suya (no comparten planes: leen a los compañeros por dónde están y adónde van).
//   conPelota  imagina patear en muchas direcciones (pase, filtrada, tiro, autopase, control con la pared) y llevarla para
//              cada lado, y calcula quién llegaría primero a esa pelota
//   sinPelota  busca adónde moverse para que un pase le llegue bien: desmarcarse, mostrarse, picar, sin dejar solo atrás
//   arquero    sale si llega primero, achica al que viene solo y, si nadie lo agarra, se adelanta a marcar al último de ellos
// Todo en coordenadas propias: siempre atacamos hacia +x. No usa nada de Node: la app la carga igual que jugador_ia.js.
(function (raiz) {
  "use strict";
  const hypot = (x, y) => Math.sqrt(x * x + y * y);
  const clamp = (x, a, z) => (x < a ? a : x > z ? z : x);
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const VEL = 2.45;              // lo que corre un jugador (px por cuadro)
  const FRENO3 = Math.pow(0.99, 3), AV3 = (1 - FRENO3) / 0.01; // cuánto avanza la pelota en 3 cuadros
  const REBOTE = 0.4;            // con qué parte de la velocidad vuelve de la pared (medido en las canchas)

  function crearMente(campo, P, azar, duda = 0) { // duda: nivel de dificultad, cuánto se equivoca al valorar cada opción
    const L = campo.arcoX, H = campo.alto, A = campo.arcoY, RJ = campo.rJug, RP = campo.rPel, K = campo.fuerza * 1.5;
    const alcance = RJ + RP + 3.5, contacto = RJ + RP, BORDE = H - RP;
    // cada uno con su carácter: a unos les gusta más encarar, a otros pasarla o pegarle
    const car = { encara: 1 + (azar() - 0.5) * 0.16, pasa: 1 + (azar() - 0.5) * 0.16, tira: 1 + (azar() - 0.5) * 0.16 };

    // cuánto vale tener la pelota en (x, y): más cerca y más de frente al arco, más
    // (cerca del arco crece rápido; en el resto de la cancha, avanzar también suma: si no, la toca para atrás sin parar)
    const valor = (x, y) => { const d = hypot(L - x, y * 0.9); return 0.015 + P.empuje * clamp((x + L) / (2 * L), 0, 1) + P.valArco * Math.exp(-d / (P.valLejos * L)) * (x > L - 60 && Math.abs(y) > A * 1.6 ? 0.55 : 1); };
    // por qué costado ataca (P.costado, de -1 a 1: hacia la banda de y negativa o positiva; 0 = por donde haya lugar). Pesa desde la mitad
    // de la cancha y se apaga llegando al arco, así no deja de definir. Con 0, nuestra() es valor()
    const nuestra = (x, y) => (P.costado ? valor(x, y) + 0.12 * P.costado * clamp((2 * y) / H, -1, 1) * clamp((x + 0.35 * L) / (0.4 * L), 0, 1) * clamp((L - x) / (0.3 * L), 0, 1) : valor(x, y));
    // tenerla pegada a mi arco es un riesgo aunque sea nuestra: un rebote y es gol
    const peligro = (x, y) => P.peligro * Math.exp(-hypot(x + L, y * 0.8) / (0.2 * L));
    const valorDeEllos = (x, y) => valor(-x, y) + peligro(x, y);
    const libre = (x, y, suyos, t) => { let m = 90; for (const r of suyos) m = Math.min(m, hypot(r.x + r.vx * t - x, r.y + r.vy * t - y)); return m; };

    // qué pasa si la pelota sale de (bx, by) con (vx, vy) después de `tarda` cuadros. Devuelve { v, que, x, y, id, p }
    //   que: "gol" | "mia" | "pase" | "rival" | "nadie"
    function imaginar(bx, by, vx, vy, tarda, yo, mios, suyos) {
      let x = bx, y = by, pared = false, tm = -1, tr = -1, xm = 0, ym = 0, xr = 0, yr = 0, quien = null, gap = 200;
      for (let t = 3; t <= 105; t += 3) {
        x += vx * AV3; y += vy * AV3; vx *= FRENO3; vy *= FRENO3;
        if (y > BORDE) { y = BORDE - (y - BORDE) * REBOTE; vy *= -REBOTE; pared = true; } else if (y < -BORDE) { y = -BORDE - (y + BORDE) * REBOTE; vy *= -REBOTE; pared = true; }
        if (tr < 0) for (const r of suyos) {
          const k = t + tarda, m = k < 10 ? k : 10, g = hypot(r.x + r.vx * m - x, r.y + r.vy * m - y) - alcance - VEL * Math.max(0, k - P.reflejo);
          if (g < gap) gap = g;
          if (g <= 0) { tr = t; xr = x; yr = y; break; }
        }
        if (x > L) { // llegó al fondo
          if (Math.abs(y) < A - RP) { const p = tr > 0 ? sig(-1.5 - (gap < -20 ? 2 : 0)) * 0.5 : sig((gap - 2) / 7); return { v: p * car.tira + (1 - p) * 0.03, que: "gol", x: L, y, p, pared }; }
          x = L - (x - L) * REBOTE; vx *= -REBOTE;
        } else if (x < -L) { if (Math.abs(y) < A + 10) return { v: -1, que: "rival", x, y, p: 0, pared }; x = -L; vx *= -REBOTE; }
        if (tm < 0) for (const q of mios) {
          const yoMismo = q.id === yo.id;
          if (yoMismo && t < 15) continue;
          const m = t < 10 ? t : 10, g = hypot(q.x + q.vx * m - x, q.y + q.vy * m - y) - alcance - VEL * Math.max(0, t - (yoMismo ? 4 : 9));
          if (g <= 0) { tm = t; xm = x; ym = y; quien = q; break; }
        }
        if (tm > 0 && (tr > 0 || t > tm + 24)) break;
        if (tr > 0 && t > tr + 24) break;
      }
      // tirarla a nadie o al rival está bien sólo si hay que sacarla de nuestro arco
      const regalo = P.regala * clamp((bx + 0.62 * L) / (0.2 * L), 0, 1);
      if (tm < 0 && tr < 0) return { v: -0.3 * P.tenerla - 0.6 * regalo, que: "nadie", x, y, p: 0, pared };
      const margen = tm < 0 ? -30 : tr < 0 ? 30 : tr - tm, p = P.techo * sig((margen - P.exige) / P.duda); // techo: ni el pase más fácil sale siempre
      const mia = tm > 0 ? nuestra(xm, ym) * (1 - P.solo + P.solo * libre(xm, ym, suyos, 8) / 90) * (quien.id === yo.id ? 0.97 * car.encara : car.pasa) - peligro(xm, ym) - (quien.arq ? P.sinArquero * (0.03 + 0.5 * peligro(xm, ym)) : 0) : 0; // al arquero, sólo si no hay otra: deja el arco solo
      const riv = valorDeEllos(tr > 0 ? xr : xm, tr > 0 ? yr : ym);
      return { v: p * (mia + P.tenerla) - (1 - p) * (riv * P.riesgo + P.tenerla + regalo), que: margen > 0 ? (quien.id === yo.id ? "mia" : "pase") : "rival", x: tm > 0 ? xm : xr, y: tm > 0 ? ym : yr, id: quien ? quien.id : null, p, pared };
    }
    // llevarla pegada en la dirección (dx, dy) durante un rato
    function llevar(b, dx, dy, tarda, suyos) {
      const T = P.vista, vel = 2.15; let gap = 60;
      for (let t = 3; t <= T; t += 3) {
        const av = vel * Math.max(0, t - tarda), x = b[0] + dx * av, y = b[1] + dy * av;
        if (Math.abs(y) > H - RP - 2 || x > L - 4 || x < -L + 10) return { v: -1 };
        for (const r of suyos) { const m = t < 10 ? t : 10; const g = hypot(r.x + r.vx * m - x, r.y + r.vy * m - y) - contacto - 3 - VEL * Math.max(0, t - 8) * 0.9; if (g < gap) gap = g; }
      }
      const av = vel * Math.max(0, T - tarda), x = b[0] + dx * av, y = b[1] + dy * av, p = sig((gap + P.confia) / 9);
      return { v: (p * (nuestra(x, y) * (0.55 + 0.45 * libre(x, y, suyos, 15) / 90) - peligro(x, y) + P.tenerla) - (1 - p) * (valorDeEllos(b[0], b[1]) * P.riesgo + P.tenerla)) * (p > 0.5 ? car.encara : 1), p };
    }

    // cuánto tardo en ponerme detrás de la pelota para mandarla a (dx, dy)
    const girar = (yo, b, dx, dy) => {
      const ax = b[0] - yo.x, ay = b[1] - yo.y, d = hypot(ax, ay) || 1, cos = clamp((ax * dx + ay * dy) / d, -1, 1);
      return (Math.acos(cos) * (contacto + 2)) / 2 + Math.max(0, d - alcance) / VEL;
    };

    let plan = null, edad = 0;
    function planear(yo, b, mios, suyos) {
      let mejor = null;
      const cuida = yo.arq ? 0.04 * P.sinArquero : 0; // el arquero no se pone a llevarla
      const probar = (tipo, dx, dy, r) => { if (duda > 0) r = { ...r, v: r.v + (azar() - 0.5) * duda }; if (!mejor || r.v > mejor.v) mejor = { tipo, dx, dy, v: r.v, r }; };
      const patear = (dx, dy) => { const tarda = girar(yo, b, dx, dy); const vv = K + clamp(b[2] * dx + b[3] * dy, -1, 2.5); probar("patear", dx, dy, imaginar(b[0], b[1], dx * vv, dy * vv, tarda, yo, mios, suyos)); };
      const hacia = (x, y) => { const vx = x - b[0], vy = y - b[1], n = hypot(vx, vy); if (n > 25) patear(vx / n, vy / n); };
      for (let a = 0; a < 360; a += 15) patear(Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180));
      for (const q of mios) if (q.id !== yo.id) { hacia(q.x + q.vx * 12, q.y + q.vy * 12); hacia(q.x + q.vx * 12 + 70, q.y + q.vy * 12); }
      if (b[0] > 0) for (const k of [-0.82, -0.45, 0, 0.45, 0.82]) hacia(L + 5, k * A);
      for (let a = 0; a < 360; a += 24) { const dx = Math.cos((a * Math.PI) / 180), dy = Math.sin((a * Math.PI) / 180); const r = llevar(b, dx, dy, girar(yo, b, dx, dy), suyos); probar("llevar", dx, dy, { ...r, v: r.v - cuida }); }
      return mejor;
    }
    // devuelve { m: [mx, my], patea, quiero, x, y } o null si todavía no la tiene
    function conPelota(yo, b, mios, suyos) {
      const d = hypot(b[0] - yo.x, b[1] - yo.y) || 1;
      if (d > alcance + 28) { plan = null; return null; }
      // con uno encima piensa más seguido
      const encima = suyos.some((r) => hypot(r.x + r.vx * 6 - b[0], r.y + r.vy * 6 - b[1]) < 62);
      if (!plan || ++edad >= (encima ? 2 : 5)) {
        const nuevo = planear(yo, b, mios, suyos);
        // no cambia de idea por una diferencia mínima
        if (plan && nuevo) {
          const r = plan.tipo === "llevar" ? llevar(b, plan.dx, plan.dy, girar(yo, b, plan.dx, plan.dy), suyos)
            : imaginar(b[0], b[1], plan.dx * K, plan.dy * K, girar(yo, b, plan.dx, plan.dy), yo, mios, suyos);
          if (r.v > nuevo.v - 0.012 - 0.08 * Math.abs(nuevo.v)) { plan.v = r.v; plan.r = r; } else plan = nuevo;
        } else plan = nuevo;
        edad = 0;
      }
      if (!plan) return null;
      const { dx, dy } = plan, ux = (b[0] - yo.x) / d, uy = (b[1] - yo.y) / d, cos = ux * dx + uy * dy;
      let patea = false, que = plan.tipo === "llevar" ? "avanzar" : "pasar", x = b[0] + dx * 200, y = b[1] + dy * 200;
      // si la toco ahora, ¿sale algo casi tan bueno como lo que quería? Entonces la toco
      if (d < alcance + 1.5) {
        const r = imaginar(b[0], b[1], b[2] + ux * K, b[3] + uy * K, 0, yo, mios, suyos);
        // apretado, vale más soltarla a algo decente que perderla esperando lo perfecto
        const suelta = encima && P.suelta > 0 && r.que !== "rival" && r.p > 0.55 && r.v >= plan.v * (1 - P.suelta);
        if (suelta || (r.v > 0 ? r.v >= plan.v * (plan.tipo === "llevar" ? 1.08 : 0.9) : plan.tipo === "patear" && r.v >= plan.v - 0.004)) {
          patea = true; x = r.x; y = r.y;
          que = r.que === "gol" ? "tirar" : r.que === "pase" ? "pasar" : r.que === "mia" ? (r.pared ? "pared" : "autopase") : "despejar";
        }
      }
      // moverse: detrás de la pelota, en la línea de lo que quiero hacer
      let m;
      if (cos < 0.3) { // rodearla
        const lado = ux * dy - uy * dx > 0 ? -1 : 1, tx = b[0] - dx * contacto * 0.7 - dy * lado * -(contacto + 6), ty = b[1] - dy * contacto * 0.7 + dx * lado * -(contacto + 6);
        m = [tx - yo.x, ty - yo.y];
      } else {
        const lat = clamp((-b[2] * dy + b[3] * dx) / K, -0.5, 0.5), ad = Math.sqrt(1 - lat * lat), nx = dx * ad + dy * lat, ny = dy * ad - dx * lat;
        const corrido = (yo.x - b[0]) * -ny + (yo.y - b[1]) * nx, f = Math.abs(corrido) > 6 ? 0.35 : 1, c = clamp(-corrido / 5, -1, 1);
        m = [nx * f - ny * c, ny * f + nx * c];
      }
      if (crearMente.espia) crearMente.espia(yo.id, plan, patea, suyos, b, yo);
      const n = hypot(m[0], m[1]) || 1;
      return { m: m.map((v) => (Math.abs(v / n) < 0.3 ? 0 : v)), patea, quiero: que, x, y };
    }

    // ---- sin la pelota, cuando la tenemos ----
    let meta = null, hasta = Math.floor(azar() * 8);
    function sinPelota(yo, b, lleva, mios, suyos, lugar, rol, soyUltimo, reloj) {
      if (meta && reloj < hasta && reloj > hasta - 30) return meta;
      hasta = reloj + 8;
      const bx = clamp(b[0] + lleva.vx * 14, -L, L), by = b[1] + lleva.vy * 14, otros = mios.filter((q) => q.id !== yo.id);
      const vb = Math.max(0.01, nuestra(bx, by)), apuro = clamp(1.3 - libre(b[0], b[1], suyos, 6) / 110, 0.15, 1.2);
      const soga = P.soga * (rol === "del" ? 330 : rol === "med" ? 260 : 210); // cuánto se puede alejar de su puesto
      const puntaje = (x, y) => {
        if (Math.abs(y) > H - 22 || x > L - 25 || x < -L + 30) return -9;
        const viaje = hypot(x - yo.x, y - yo.y), dl = hypot(x - lugar[0], y - lugar[1]), vx = x - bx, vy = y - by, n = hypot(vx, vy) || 1;
        // si ya estuviera ahí, ¿qué tan bien me llegaría el pase? (los rivales se mueven mientras tanto)
        const ahi = { id: -1, x, y, vx: 0, vy: 0 };
        let r = 0;
        if (n > 50 && n < 560) { const s = imaginar(bx, by, (vx / n) * K, (vy / n) * K, 4, lleva, [ahi], suyos); // ser una opción de pase vale por sí mismo, y más si la jugada mejora respecto de donde está ahora
          r = P.ofrece * s.p * clamp(nuestra(x, y) / vb, 0.5, 2.5) * (0.4 + 0.6 * libre(x, y, suyos, 12) / 90); }
        let junto = 0; // no pisarse con los compañeros
        for (const q of otros) { const dq = hypot(q.x + q.vx * 14 - x, q.y + q.vy * 14 - y), lim = q.id === lleva.id ? 85 : 150; if (dq < lim) junto += (lim - dq) / lim;
          const suyo = hypot(q.x - x, q.y - y); if (q.id !== lleva.id && suyo < 170 && suyo < viaje - 15) junto += 0.6; } // ese espacio es de él
        const marcado = Math.max(0, 1 - libre(x, y, suyos, 6) / 55);
        const atras = soyUltimo && x > b[0] - 70 ? 0.12 + (x - b[0] + 70) / 1500 : 0; // el último no se manda
        // si la perdemos ahora, ¿cuánto tardo en volver a mi lugar detrás de la pelota? Pesa más si el que la lleva está apretado
        const cubro = P.vuelta * apuro * clamp((x - (b[0] - 60)) / 400, 0, 1);
        return r - cubro + P.menteOtro * (P.picar * valorRel(x) - 0.05 * junto - 0.035 * marcado) - 0.05 * Math.pow(dl / soga, 2) - (0.012 * viaje) / 150 - atras;
      };
      const valorRel = (x) => clamp((x - bx) / 300, -1, 1);
      let mejor = null;
      const ver = (x, y, extra = 0) => { const v = puntaje(x, y) + extra; if (!mejor || v > mejor.v) mejor = { x, y, v }; };
      if (meta) ver(meta.x, meta.y, 0.008);
      ver(lugar[0], lugar[1]); ver(yo.x, yo.y);
      const giro = azar() * 0.7;
      for (let a = 0; a < 8; a++) for (const r of [80, 170]) ver(lugar[0] + Math.cos(a * 0.785 + giro) * r * P.soga, lugar[1] + Math.sin(a * 0.785 + giro) * r * P.soga);
      for (let a = 0; a < 8; a++) for (const r of [65, 150]) ver(yo.x + Math.cos(a * 0.785 + giro) * r, yo.y + Math.sin(a * 0.785 + giro) * r);
      return (meta = mejor);
    }

    // ---- arquero ---- devuelve [x, y, patear, llegar] o null (lo de siempre: tapar el ángulo)
    function arquero(yo, b, mios, suyos, tenemos) {
      const t = (q, x, y) => Math.max(0, hypot(q.x + q.vx * 8 - x, q.y + q.vy * 8 - y) - contacto) / VEL;
      const defensores = mios.filter((q) => q.id !== yo.id);
      // 1. ¿llego antes que ellos (y que los míos) a una pelota suelta en mi campo? Voy
      let x = b[0], y = b[1], vx = b[2], vy = b[3];
      for (let k = 0; k <= 60; k += 3) {
        if (x < -L * 0.3 && x > -L && t(yo, x, y) <= k) {
          const ellos = Math.min(...suyos.map((r) => t(r, x, y)), 999), nuestros = Math.min(...defensores.map((q) => t(q, x, y)), 999);
          if (t(yo, x, y) + 7 < ellos && t(yo, x, y) < nuestros + 4) return { x, y, sale: true };
          break;
        }
        x += vx * AV3; y += vy * AV3; vx *= FRENO3; vy *= FRENO3; if (Math.abs(y) > BORDE) { y = Math.sign(y) * BORDE; vy *= -REBOTE; }
      }
      // 2. el último de ellos (casi siempre el 9): si ningún compañero lo tiene, me adelanto a marcarlo
      if (b[0] < -L * 0.35) return null;
      const nueve = suyos.filter((r) => hypot(r.x - b[0], r.y - b[1]) > 60).sort((a, z) => a.x - z.x)[0];
      const dA = hypot(b[0] + L, b[1]);
      // hasta dónde puedo salir sin que me la tiren por arriba: tengo que volver a la línea antes que un pelotazo
      const vuelo = dA > 690 ? 170 : -Math.log(1 - dA / 750) / 0.01005, maximo = clamp((vuelo - 8) * VEL * P.arqSale, 15, L * 0.62);
      const u = b[0] + L, w = b[1];
      let px = -L + maximo * 0.45, py = clamp((w / (u || 1)) * (px + L), -A, A);
      if (nueve && nueve.x < L * 0.35) {
        const suelto = !defensores.some((q) => q.x < nueve.x + 10 && hypot(q.x - nueve.x, q.y - nueve.y) < 75);
        if (suelto) { // del lado de mi arco y un poco sobre la línea del pase
          const gx = -L - nueve.x, gy = -nueve.y, gn = hypot(gx, gy) || 1, ex = b[0] - nueve.x, ey = b[1] - nueve.y, en = hypot(ex, ey) || 1;
          px = nueve.x + (gx / gn) * 34 + (ex / en) * 12; py = nueve.y + (gy / gn) * 34 + (ey / en) * 12;
          const dg = hypot(px + L, py); if (dg > maximo) { px = -L + ((px + L) * maximo) / dg; py = (py * maximo) / dg; }
        }
      }
      return { x: px, y: py, sale: false };
    }
    // ---- sacar del medio ---- se la toca al compañero que la recibe más tranquilo; nunca para adelante porque sí
    let saco = null;
    function saque(yo, b, mios, suyos, listos) {
      const otros = mios.filter((q) => q.id !== yo.id);
      if (!saco || !listos) {
        let mejor = null;
        const ver = (x, y) => {
          const dx = x - b[0], dy = y - b[1], n = hypot(dx, dy); if (n < 60) return;
          const r = imaginar(b[0], b[1], (dx / n) * K, (dy / n) * K, 0, yo, otros, suyos); // sin contarme: el autopase acá es regalarla
          if (r.que !== "pase" && r.que !== "gol") return;
          const v = r.que === "gol" ? (r.p > 0.8 ? 0.9 : 0) : r.p * (0.6 + 0.4 * libre(r.x, r.y, suyos, 0) / 90) - (otros.find((q) => q.id === r.id)?.arq ? 0.25 : 0) - (saco && saco.dx * dx / n + saco.dy * dy / n > 0.97 ? -0.05 : 0);
          if (!mejor || v > mejor.v) mejor = { v, dx: dx / n, dy: dy / n };
        };
        for (const q of otros) for (const k of [-40, 0, 40]) ver(q.x, q.y + k);
        // si no hay ninguno, para atrás y afuera: por lo menos lejos de ellos
        saco = mejor || { v: 0, dx: -0.9, dy: 0.43 };
      }
      const { dx, dy } = saco, ax = yo.x - b[0], ay = yo.y - b[1], d = hypot(ax, ay) || 1, lejos = contacto + 9;
      const cos = (-ax * dx - ay * dy) / d, corrido = ax * -dy + ay * dx;
      if (listos && cos > 0.985 && Math.abs(corrido) < 4.5) return { ir: [b[0] + dx * 20, b[1] + dy * 20], patea: d < alcance + 1.5, x: b[0] + dx * 200, y: b[1] + dy * 200 };
      if (cos < 0.75) { // darle la vuelta sin tocarla
        const lado = corrido >= 0 ? 1 : -1, a = Math.atan2(ay, ax) , meta = Math.atan2(-dy, -dx); let g = meta - a; while (g > Math.PI) g -= 2 * Math.PI; while (g < -Math.PI) g += 2 * Math.PI;
        const paso = a + clamp(g, -0.7, 0.7) || a + 0.7 * lado, R = contacto + 15; return { ir: [b[0] + Math.cos(paso) * R, b[1] + Math.sin(paso) * R], patea: false };
      }
      return { ir: [b[0] - dx * lejos, b[1] - dy * lejos], patea: false, fino: true };
    }
    return { saque, conPelota, sinPelota, arquero, caracter: car, soltar: () => { plan = null; } };
  }
  const exportar = { crearMente };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar;
  else raiz.MenteIA = exportar;
})(typeof self !== "undefined" ? self : this);
