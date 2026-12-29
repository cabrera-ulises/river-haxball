// El estadio alrededor de la cancha de las salas (carteles LED y tribunas) y los sonidos de cancha (palo, red, silbato, grito
// de gol, tres tiros). `estadioSala` viaja como texto adentro de game-min.js, igual que la capa: no puede usar nada de afuera.
// Mira y dibuja: no toca la física ni lo que se manda. Todo apagado de fábrica. Si falla 3 veces se apaga solo.
// Los sonidos se hacen en el momento con osciladores y ruido: la app no trae ninguna grabación.

const ESTADIO_BASE = { estadio: "no", estTexto: "", sonPalo: true, sonGol: true, sonSilbato: true, sonTiros: false, sonVol: 0.5 };

// El dibujo, aparte: lo usan las salas y la cancha de Ajustes. Las tribunas se arman una sola vez (un tramo derecho y una
// esquina, con la gente en otra hoja para que salte) y después sólo se pegan alrededor: no pesan mientras jugás.
function dibujoEstadio() {
  "use strict";
  const ALTO = 18, R = 26, LARGO = 176, FONDO = 400, K = 2, FILA = 15, CARTEL = 168;
  const LETRA = (n) => `800 ${n}px "River Barlow","Barlow Condensed",Impact,sans-serif`;
  let hojas = null, cinta = null, luz = null;
  const lienzo = (w, h, k) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext("2d"); g.scale(k, k); return [c, g]; };
  const azarDe = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  // de adentro hacia afuera: baranda, pasillo, bandeja baja, pasillo con baranda y bandeja alta
  const FILAS = []; for (let i = 0; i < 10; i++) FILAS.push([28 + i * FILA, i]); for (let i = 0; i < 13; i++) FILAS.push([202 + i * FILA, i + 11]);
  const oscuro = (d) => 0.24 + 0.5 * Math.max(0, d - 60) / FONDO;  // la bandeja alta se pierde en la noche
  function asiento(g, x, y, blanco, pasa) { g.fillStyle = blanco ? "#8d8587" : "#5f0a10"; g.fillRect(x - 4, y - 3.6, 8, 8); g.fillStyle = blanco ? "#f4efec" : pasa ? "#d41822" : "#c3141d"; g.fillRect(x - 4, y - 3.6, 8, 5.6); }
  const ROPA = ["#e0202a", "#f4f1ee", "#e0202a", "#f4f1ee", "#17141a", "#b9131b"], PIEL = ["#e6b48b", "#c48a60", "#8d5b3b", "#f0c9a4"], PELO = ["#241812", "#3b2618", "#120e0d", "#6b4a2a"];
  function hincha(g, x, y, az) {  // visto de arriba: hombros, cabeza y pelo; algunos con los brazos en alto
    const ropa = ROPA[Math.floor(az() * ROPA.length)], piel = PIEL[Math.floor(az() * PIEL.length)];
    g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse(x, y + 1.4, 4.9, 3.6, 0, 0, 7); g.fill();
    if (az() < 0.28) { g.strokeStyle = piel; g.lineWidth = 1.5; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 3.6, y); g.lineTo(x - 4.6, y - 5); g.moveTo(x + 3.6, y); g.lineTo(x + 4.6, y - 5); g.stroke(); }
    g.fillStyle = ropa; g.beginPath(); g.ellipse(x, y, 4.6, 3.1, 0, 0, 7); g.fill();
    if (ropa === "#f4f1ee") { g.strokeStyle = "#e0202a"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 3, y - 2); g.lineTo(x + 3, y + 2); g.stroke(); }
    g.fillStyle = piel; g.beginPath(); g.arc(x, y - 0.9, 2.3, 0, 7); g.fill(); g.fillStyle = PELO[Math.floor(az() * PELO.length)]; g.beginPath(); g.arc(x, y - 0.4, 2.2, 0, Math.PI); g.fill();
  }
  function armar() {
    // el tramo derecho: x va a lo largo del borde, y se aleja de la cancha
    const [base, g] = lienzo(LARGO, FONDO, K), [gente, q] = lienzo(LARGO, FONDO, K), az = azarDe(23);
    g.fillStyle = "#3c363b"; g.fillRect(0, 0, LARGO, FONDO);
    for (const [y, n] of FILAS) {
      g.fillStyle = n % 2 ? "#554d53" : "#4e474c"; g.fillRect(0, y - 6, LARGO, FILA); g.fillStyle = "#29242a"; g.fillRect(0, y + FILA - 8, LARGO, 2);
      for (let i = 0; i < 17; i++) {
        const x = 15 + i * 9.4, blanco = Math.abs(i - (n * 0.72 - 0.5)) < 1.7;  // la banda, cruzada en cada tramo
        if (x > LARGO - 9) continue;
        asiento(g, x, y, blanco, n % 2);
        if (az() < 0.5) hincha(q, x + az() - 0.5, y - 1, az);
      }
      g.fillStyle = "#8b8288"; g.fillRect(-1, y - 6, 9, 3); g.fillStyle = "#6c6469"; g.fillRect(-1, y - 3, 9, FILA - 5);  // la escalera
    }
    const pasillo = (y, alto) => { g.fillStyle = "#6a6167"; g.fillRect(0, y, LARGO, alto); g.fillStyle = "rgba(0,0,0,.28)"; for (let x = 0; x < LARGO; x += LARGO / 4) g.fillRect(x, y, 1, alto); };
    pasillo(7, 14); pasillo(180, 15);
    const cano = (y, alto) => { const d = g.createLinearGradient(0, y, 0, y + alto); d.addColorStop(0, "#77727a"); d.addColorStop(0.35, "#f1eef0"); d.addColorStop(1, "#4c474e"); g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, y + alto, LARGO, 3); g.fillStyle = d; g.fillRect(0, y, LARGO, alto); };
    cano(0, 7); cano(194, 3.5);
    for (const [h, op] of [[g, "source-atop"], [q, "source-atop"]]) { const d = h.createLinearGradient(0, 0, 0, FONDO); for (let i = 0; i <= 8; i++) d.addColorStop(i / 8, `rgba(16,8,13,${Math.min(0.94, oscuro((i / 8) * FONDO) + (i > 7 ? 0.24 : 0)).toFixed(3)})`); h.globalCompositeOperation = op; h.fillStyle = d; h.fillRect(0, 0, LARGO, FONDO); h.globalCompositeOperation = "source-over"; }
    // la esquina: lo mismo en arcos, con centro arriba a la izquierda
    const L = R + FONDO, [ebase, e] = lienzo(L, L, K), [egente, eq] = lienzo(L, L, K), cuarto = Math.PI / 2;
    const arco = (r, an, color) => { e.beginPath(); e.arc(0, 0, r, 0, cuarto); e.lineWidth = an; e.strokeStyle = color; e.stroke(); };
    e.save(); e.beginPath(); e.arc(0, 0, L, 0, cuarto); e.lineTo(0, 0); e.clip(); arco(R + FONDO / 2, FONDO, "#3c363b");
    for (const [y, n] of FILAS) {
      const r = R + y; arco(r + 1.5, FILA, n % 2 ? "#554d53" : "#4e474c"); arco(r + FILA - 7, 2, "#29242a");
      const cuantos = Math.floor((r * cuarto - 6) / 9.4);
      for (let i = 0; i < cuantos; i++) {
        const a = (i + 0.7) * cuarto / (cuantos + 0.4); if (r > 60 && Math.abs((a % (cuarto / 2)) - cuarto / 4) * r < 8) continue;
        for (const h of [e, eq]) { h.save(); h.rotate(a - cuarto); h.translate(0, r); }
        asiento(e, 0, 0, n === 9 || n === 10 || n === 23, n % 2); if (az() < 0.5) hincha(eq, 0, -1, az); e.restore(); eq.restore();
      }
    }
    for (const a of [cuarto / 4, cuarto * 3 / 4]) { e.save(); e.rotate(a - cuarto); for (const [y] of FILAS) if (R + y > 60) { e.fillStyle = "#8b8288"; e.fillRect(-4.5, R + y - 6, 9, 3); e.fillStyle = "#6c6469"; e.fillRect(-4.5, R + y - 3, 9, FILA - 5); } e.restore(); }
    arco(R + 14, 14, "#6a6167"); arco(R + 187, 15, "#6a6167");
    for (const [y, an] of [[0, 7], [194, 3.5]]) { arco(R + y + an + 1.5, 3, "rgba(0,0,0,.45)"); arco(R + y + an / 2, an, "#9d98a0"); arco(R + y + an * 0.35, an * 0.3, "#f1eef0"); }
    e.restore();
    for (const h of [e, eq]) { const d = h.createRadialGradient(0, 0, R, 0, 0, L); for (let i = 0; i <= 8; i++) d.addColorStop(i / 8, `rgba(16,8,13,${Math.min(0.94, oscuro((i / 8) * FONDO) + (i > 7 ? 0.24 : 0)).toFixed(3)})`); h.globalCompositeOperation = "source-atop"; h.fillStyle = d; h.fillRect(0, 0, L, L); h.globalCompositeOperation = "source-over"; }
    return { base, gente, ebase, egente, L };
  }
  function armarCinta(propio) {  // los carteles: paneles fijos, como los de una cancha de verdad
    const t = (propio || "").toUpperCase(), frases = t ? [t, t, t, t] : ["RIVER CAMP #5", "DALE RIVER", "RIVERCAMP.PAGES.DEV", "EL MÁS GRANDE"];
    const estilos = [["#fbf9f8", "#d9d4d5", "#c3141d"], ["#e02531", "#a80f19", "#ffffff"], ["#2a2329", "#120d12", "#ffffff"], ["#fbf9f8", "#d9d4d5", "#17121a"]], [c, g] = lienzo(CARTEL * 4, ALTO, 4);
    frases.forEach((f, i) => {
      const [a, b, letra] = estilos[i], x = i * CARTEL, d = g.createLinearGradient(0, 0, 0, ALTO); d.addColorStop(0, a); d.addColorStop(1, b); g.fillStyle = d; g.fillRect(x, 0, CARTEL, ALTO);
      g.save(); g.beginPath(); g.rect(x, 0, CARTEL, ALTO); g.clip();
      if (i === 0 || i === 3) for (const px of [x + 12, x + CARTEL - 22]) { g.fillStyle = "#d91c27"; g.beginPath(); g.moveTo(px + 6, 0); g.lineTo(px + 14, 0); g.lineTo(px + 4, ALTO); g.lineTo(px - 4, ALTO); g.fill(); }
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = letra; let n = 14; g.font = LETRA(n); const w = g.measureText(f).width; if (w > CARTEL - 50) { n = Math.max(7, n * (CARTEL - 50) / w); g.font = LETRA(n); }
      g.fillText(f, x + CARTEL / 2, ALTO / 2 + 0.8); g.restore(); g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(x, 0, 0.8, ALTO);
    });
    g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, ALTO - 1.4, CARTEL * 4, 1.4);
    return { c, de: propio || "", w: CARTEL * 4 };
  }
  // {bx, by: el borde de afuera de los carteles; tribunas, texto, gol y recibe (arrancó el partido): hace cuántos ms fue (0, nada), vuelta: cancha espejada}
  function pintar(c, o) {
    const { bx, by } = o; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "medium";
    const inv = c.getTransform().inverse(), a = inv.transformPoint({ x: 0, y: 0 }), b = inv.transformPoint({ x: c.canvas.width, y: c.canvas.height });
    const x0 = Math.min(a.x, b.x) - 4, x1 = Math.max(a.x, b.x) + 4, y0 = Math.min(a.y, b.y) - 4, y1 = Math.max(a.y, b.y) + 4, seVe = (x, y, w, h) => x < x1 && x + w > x0 && y < y1 && y + h > y0;
    const lados = [[-1, 1, bx - R, 0], [1, 1, bx - R, 1], [-1, 0, by - R, 2], [1, 0, by - R, 3]];  // arriba, abajo, izquierda, derecha
    // pone el eje x a lo largo del lado y el y para afuera
    const poner = (i) => { if (i === 0) { c.translate(-bx + R, -by); c.scale(1, -1); } else if (i === 1) c.translate(-bx + R, by); else if (i === 2) { c.translate(-bx, -by + R); c.rotate(Math.PI / 2); } else { c.translate(bx, -by + R); c.rotate(Math.PI / 2); c.scale(1, -1); } };
    if (o.tribunas && (x0 < -bx || x1 > bx || y0 < -by || y1 > by)) {
      hojas = hojas || armar();
      const salto = o.gol ? Math.abs(Math.sin(o.gol / 115)) * 4.5 * Math.min(1, (4500 - o.gol) / 700) : o.recibe ? Math.abs(Math.sin(o.recibe / 170)) * 3 * Math.min(1, (6000 - o.recibe) / 700) : 0, F = FONDO;
      c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.rect(bx, -by, -2 * bx, 2 * by); c.clip("evenodd"); c.fillStyle = "#12090e"; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.restore();
      const zona = [[-bx, -by - F, 2 * bx, F], [-bx, by, 2 * bx, F], [-bx - F, -by, F, 2 * by], [bx, -by, F, 2 * by]];
      for (const [, , medio, i] of lados) {
        if (medio <= 0 || !seVe(...zona[i])) continue;
        const n = Math.max(1, Math.round((2 * medio) / LARGO)), w = (2 * medio) / n; c.save(); poner(i);
        for (let k = 0; k < n; k++) {
          const p = -medio + k * w; if (i < 2 ? !seVe(p, zona[i][1], w, F) : !seVe(zona[i][0], p, F, w)) continue;
          c.drawImage(hojas.base, k * w, 0, w + 0.4, F); c.drawImage(hojas.gente, k * w, (k % 2 ? salto : -salto) * 0.5 + salto * 0.5, w, F);
        }
        c.restore();
      }
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = sx * (bx - R), y = sy * (by - R); if (!seVe(sx < 0 ? x - hojas.L : x, sy < 0 ? y - hojas.L : y, hojas.L, hojas.L)) continue;
        c.save(); c.translate(x, y); c.scale(sx, sy); c.drawImage(hojas.ebase, 0, 0, hojas.L, hojas.L); c.drawImage(hojas.egente, salto * 0.5, salto * 0.5, hojas.L, hojas.L); c.restore();
      }
      const fiesta = o.gol || o.recibe, dura = o.gol ? 4500 : 6000;
      if (fiesta) {  // bengalas: en los goles y en el recibimiento
        if (!luz) { const [h, g] = lienzo(64, 64, 2), d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, "rgba(255,240,215,1)"); d.addColorStop(0.09, "rgba(255,150,110,.9)"); d.addColorStop(0.35, "rgba(255,45,40,.36)"); d.addColorStop(1, "rgba(200,10,20,0)"); g.fillStyle = d; g.fillRect(0, 0, 64, 64); luz = h; }
        const az = azarDe(91), n = 16; c.globalCompositeOperation = "lighter";
        for (let i = 0; i < n; i++) {
          const lado = i % 4, m = lados[lado][2], u = (az() * 2 - 1) * m, d = 45 + az() * 190, [x, y] = lado < 2 ? [u, (lado ? 1 : -1) * (by + d)] : [(lado === 3 ? 1 : -1) * (bx + d), u], r = 80 + 24 * Math.sin(fiesta / 47 + i * 2);
          c.globalAlpha = Math.min(1, Math.max(0, (fiesta - i * 45) / 200)) * Math.min(1, (dura - fiesta) / 900); c.drawImage(luz, x - r, y - r, 2 * r, 2 * r);
        }
        // los tres tiros: tres fogonazos blancos arriba de las cabeceras
        if (o.recibe) for (let k = 0; k < 3; k++) { const q = o.recibe - 250 - k * 520; if (q < 0 || q > 420) continue; const x = [-0.55, 0.5, 0][k] * bx, r = 60 + q * 0.42; c.globalAlpha = 1 - q / 420; for (const y of [-by - 90, by + 90]) c.drawImage(luz, x - r, y - r, 2 * r, 2 * r); }
        // las candelas: desde atrás de los arcos, bolas de fuego que salen para la cancha, hacen la curva y se apagan
        if (o.recibe) for (let k = 0; k < 10; k++) {
          const lado = k % 2 ? 1 : -1, y0 = (((k >> 1) - 2) / 2.4) * (by - 30);
          for (let n = 0; n < 6; n++) {
            const q = (o.recibe - 1500 - n * 560 - k * 70) / 900; if (q < 0 || q > 1) continue;
            for (let e = 0; e < 4; e++) {
              const u = Math.max(0, q - e * 0.035), x = lado * (bx + 50 - u * 150), y = y0 + ((n * 37 + k * 11) % 40 - 20) * u - Math.sin(u * Math.PI) * 34;
              c.globalAlpha = (1 - q * q * q) * (1 - e * 0.22); c.fillStyle = ["#ff3b3b", "#ffffff", "#ffb04a"][(n + k) % 3]; c.beginPath(); c.arc(x, y, 5.6 - e, 0, 7); c.fill();
            }
          }
        }
        c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
      }
    }
    if (!cinta || cinta.de !== (o.texto || "")) cinta = armarCinta(o.texto);
    // la sombra que los carteles tiran sobre el piso y las cuatro tiras. Con la cancha espejada se dan vuelta para que se lean
    c.strokeStyle = "rgba(0,0,0,.16)"; for (const an of [10, 5]) { c.lineWidth = an; c.strokeRect(-bx + ALTO + an / 2, -by + ALTO + an / 2, 2 * (bx - ALTO) - an, 2 * (by - ALTO) - an); }
    const titila = o.gol && Math.floor(o.gol / 200) % 2 === 0;
    for (const [x, y, giro, largo] of [[-bx + R, -by, 0, 2 * (bx - R)], [-bx + R, by - ALTO, 0, 2 * (bx - R)], [-bx, by - R, -Math.PI / 2, 2 * (by - R)], [bx, -by + R, Math.PI / 2, 2 * (by - R)]]) {
      if (largo <= 0) continue;
      c.save(); c.translate(x, y); c.rotate(giro); if (o.vuelta) { c.translate(largo, 0); c.scale(-1, 1); } c.beginPath(); c.rect(0, 0, largo, ALTO); c.clip();
      if (o.gol) { c.fillStyle = titila ? "#e02531" : "#fbf9f8"; c.fillRect(0, 0, largo, ALTO); c.fillStyle = titila ? "#fff" : "#d0141e"; c.font = LETRA(15); c.textBaseline = "middle"; c.textAlign = "center"; const n = Math.max(1, Math.round(largo / 90)); for (let k = 0; k < n; k++) c.fillText("¡GOL!", (k + 0.5) * largo / n, ALTO / 2 + 1); }
      else { const n = Math.max(1, Math.round(largo / CARTEL)), w = largo / n; for (let k = 0; k < n; k++) c.drawImage(cinta.c, (k % 4) * CARTEL * 4, 0, CARTEL * 4, ALTO * 4, k * w, 0, w + 0.3, ALTO); }
      c.restore();
    }
    for (const [sx, sy, g0] of [[-1, -1, Math.PI], [1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2]]) {  // las puntas, de metal
      const x = sx * (bx - R), y = sy * (by - R); c.beginPath(); c.arc(x, y, R - ALTO / 2, g0, g0 + Math.PI / 2); c.lineWidth = ALTO; c.strokeStyle = "#d9d4d6"; c.stroke();
      c.beginPath(); c.arc(x, y, R - ALTO + 1, g0, g0 + Math.PI / 2); c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.5)"; c.stroke(); c.beginPath(); c.arc(x, y, R - 4, g0, g0 + Math.PI / 2); c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke();
    }
    c.restore();
  }
  return { ALTO, pintar };
}

function estadioSala(N, BASE, DIBUJO) {
  "use strict";
  if (window.__RE) return;
  let aj = { ...BASE }, fallas = 0;
  const cuidado = (fn) => (...a) => { if (fallas >= 3) return; try { fn(...a); } catch (e) { if (++fallas >= 3) console.warn("River: apagué el estadio", e); } };

  // ---------- sonidos ----------
  let audio = null, ruido = null;
  function volumen() {  // el de la app por el de Haxball; si silenciaste el juego, tampoco suena esto
    let v = aj.sonVol;
    try { if (localStorage.getItem("sound_main") === "0") return 0; const h = parseFloat(localStorage.getItem("sound_volume")); if (h >= 0 && h <= 1) v *= h; } catch { /* sin permiso: vale el de la app */ }
    return v;
  }
  function mesa() {
    if (!audio) {
      audio = new AudioContext();
      ruido = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  // una perilla que sube a `alto`, aguanta y se apaga
  function perilla(t, sube, aguanta, baja, alto) {
    const g = audio.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, alto), t + sube);
    g.gain.setValueAtTime(Math.max(0.0002, alto), t + sube + aguanta); g.gain.exponentialRampToValueAtTime(0.0001, t + sube + aguanta + baja);
    g.connect(audio.destination); return g;
  }
  function tono(f, t, dur, g, tipo = "sine") { const o = audio.createOscillator(); o.type = tipo; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur); return o; }
  function soplo(t, dur, tipo, f, q, g) {
    const s = audio.createBufferSource(), x = audio.createBiquadFilter(); s.buffer = ruido; s.loop = true; x.type = tipo; x.frequency.value = f; x.Q.value = q;
    s.connect(x); x.connect(g); s.start(t, Math.random()); s.stop(t + dur); return x;
  }
  const SONIDOS = {
    palo(v, fuerza = 1) { const t = audio.currentTime, a = v * (0.25 + 0.45 * fuerza); for (const [f, k] of [[587, 1], [1480, 0.5], [2630, 0.25]]) tono(f, t, 0.6, perilla(t, 0.002, 0.01, 0.4 * (1 + k) / 1.5, a * k)); soplo(t, 0.05, "highpass", 2500, 0.7, perilla(t, 0.001, 0.005, 0.03, a * 0.6)); },
    red(v) { const t = audio.currentTime; soplo(t, 0.5, "bandpass", 3200, 0.8, perilla(t, 0.015, 0.05, 0.35, v * 0.5)); },
    grito(v) {
      const t = audio.currentTime, g = perilla(t, 0.18, 2.2, 3, v * 0.9), l = audio.createOscillator(), p = audio.createGain();
      l.frequency.value = 5.5; p.gain.value = v * 0.16; l.connect(p); p.connect(g.gain); l.start(t); l.stop(t + 2.3);
      soplo(t, 5.5, "bandpass", 620, 0.9, g); soplo(t, 5.5, "bandpass", 1250, 1.4, g);
    },
    lamento(v) { const t = audio.currentTime, x = soplo(t, 2.2, "bandpass", 420, 1.6, perilla(t, 0.25, 0.5, 1.3, v * 0.6)); x.frequency.setValueAtTime(420, t); x.frequency.linearRampToValueAtTime(210, t + 1.8); },
    silbato(v, pitazos = [0.35]) {
      let t = audio.currentTime + 0.02;
      for (const d of pitazos) {
        const g = perilla(t, 0.012, d, 0.05, v * 0.22), l = audio.createOscillator(), p = audio.createGain(); l.type = "square"; l.frequency.value = 31; p.gain.value = v * 0.09; l.connect(p); p.connect(g.gain); l.start(t); l.stop(t + d);
        tono(2140, t, d + 0.1, g); tono(2265, t, d + 0.1, g); t += d + 0.16;
      }
    },
    tiros(v) { for (let i = 0; i < 3; i++) { const t = audio.currentTime + 0.05 + i * 0.62, x = soplo(t, 1.3, "lowpass", 1400, 0.5, perilla(t, 0.004, 0.03, 1.1, v)); x.frequency.setValueAtTime(1400, t); x.frequency.exponentialRampToValueAtTime(90, t + 0.7); const o = tono(75, t, 0.5, perilla(t, 0.004, 0.03, 0.4, v * 0.9)); o.frequency.exponentialRampToValueAtTime(34, t + 0.4); } },
  };
  function sonar(cual, ...a) { const v = volumen(); if (v <= 0.001 || typeof AudioContext === "undefined") return; mesa(); SONIDOS[cual](v, ...a); }

  // ---------- qué está pasando ----------
  let antes = null, pel = null, ultimoPalo = 0, gol = 0, visto = 0, saque = 0;
  const mirar = cuidado((s, yo) => {
    const j = s[N.juego], ahora = performance.now();
    if (ahora - visto > 1200) antes = pel = null;  // otra sala, o la ventana estuvo tapada: lo de antes no cuenta
    visto = ahora;
    if (j == null) {
      if (antes && antes.t > 30 && aj.sonSilbato) sonar("silbato", [0.3, 0.3, 0.9]);  // se terminó: tres pitazos
      antes = pel = null; return;
    }
    if (N.tiempo && N.golesRojo) {
      const n = { t: j[N.tiempo] | 0, r: j[N.golesRojo] | 0, a: j[N.golesAzul] | 0 };
      if (n.t < 2 && (!antes || antes.t > n.t + 3)) { saque = ahora; if (aj.sonTiros) sonar("tiros"); if (aj.sonSilbato) sonar("silbato", [0.45]); }
      else if (antes && n.r + n.a === antes.r + antes.a + 1) {
        gol = ahora;
        const rojo = n.r > antes.r, mio = N.numEquipo ? s[N.jugadores].find((x) => x[N.id] === yo) : null, eq = mio && mio[N.equipo] ? mio[N.equipo][N.numEquipo] : 0;
        if (aj.sonPalo) sonar("red");
        if (aj.sonGol) sonar((eq !== 1 && eq !== 2) || (eq === 1) === rojo ? "grito" : "lamento");
      }
      antes = n;
    }
    if (aj.sonPalo) oirPalo(j, s, ahora);
  });
  // la pelota cambió de rumbo de golpe al lado de un disco que no es un jugador: pegó en el palo
  function oirPalo(j, s, ahora) {
    const ds = j[N.fisica][N.discos], b = ds[0], p = b[N.pos], q = pel;
    if (q && ahora - q.t < 4) return;  // con más cuadros que el monitor, no hace falta mirar todos
    const dt = q ? (ahora - q.t) / 16.7 : 0, vx = q ? (p.x - q.x) / dt : 0, vy = q ? (p.y - q.y) / dt : 0, v = Math.hypot(vx, vy);
    if (q && q.v > 1.5 && v > 0.3 && v < 30 && q.v < 30 && ahora - ultimoPalo > 250 && (vx * q.vx + vy * q.vy) / (v * q.v) < 0.92) {
      const deJugador = new Set(s[N.jugadores].map((x) => x[N.disco]).filter(Boolean));
      for (let i = 1; i < ds.length; i++) {
        const d = ds[i], r = d[N.radio];
        if (r < 2 || r > 14 || deJugador.has(d)) continue;
        if (Math.hypot(d[N.pos].x - p.x, d[N.pos].y - p.y) - r - b[N.radio] < 3 + v * 1.5) { ultimoPalo = ahora; sonar("palo", Math.min(1, q.v / 8)); break; }
      }
    }
    pel = { x: p.x, y: p.y, vx, vy, v, t: ahora };
  }

  // ---------- el estadio ----------
  let medidas = null; const dibujo = DIBUJO();
  function medir(est) {
    if (medidas && medidas.est === est) return medidas;
    const X = est[N.limiteX], Y = est[N.limiteY]; let mx = 0, my = 0;
    for (const g of est[N.segmentos] || []) if (g[N.segVisible]) for (const p of [g[N.segDe][N.pos], g[N.segA][N.pos]]) { mx = Math.max(mx, Math.abs(p.x)); my = Math.max(my, Math.abs(p.y)); }
    const alto = dibujo.ALTO, dentro = (lim, max) => lim - max >= alto + 4;  // si las líneas llegan al borde, los carteles van afuera
    return (medidas = { est, X, Y, bx: X + (dentro(X, mx) ? 0 : alto), by: Y + (dentro(Y, my) ? 0 : alto) });
  }
  const dibujar = cuidado((c, s) => {
    if (aj.estadio === "no") return;
    const m = medir(s[N.juego][N.estadio]), t = performance.now(), hace = t - gol;
    if (!(m.X > 0 && m.Y > 0)) return;
    dibujo.pintar(c, { bx: m.bx, by: m.by, tribunas: aj.estadio === "todo", texto: aj.estTexto, gol: gol && hace < 4500 ? hace : 0, recibe: saque && t - saque < 6000 ? t - saque : 0, vuelta: !!(window.__RC && window.__RC.espejo && window.__RC.espejo()) });
  });

  window.__RE = {
    mirar, dibujar,
    probar: cuidado((cual) => { if (Object.hasOwn(SONIDOS, cual)) sonar(cual); }),
    ajustar(n) {
      const v = { ...BASE, ...(n || {}) };
      aj = { estadio: ["no", "carteles", "todo"].includes(v.estadio) ? v.estadio : "no", estTexto: String(v.estTexto || "").slice(0, 40), sonPalo: v.sonPalo !== false, sonGol: v.sonGol !== false,
             sonSilbato: v.sonSilbato !== false, sonTiros: v.sonTiros === true, sonVol: Number.isFinite(+v.sonVol) ? Math.min(1, Math.max(0, +v.sonVol)) : 0.5 };
      fallas = 0;
    },
    estado: () => ({ aj, fallas, antes, gol }),
  };
  window.__RE.ajustar(window.__riverCapa);
}

if (typeof module !== "undefined") module.exports = { estadioSala, dibujoEstadio, ESTADIO_BASE };
