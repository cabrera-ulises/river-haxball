// La cancha de Ajustes: una jugada que termina en gol, con los colores, las medidas y las texturas de Haxball y con TODO lo
// que tenés puesto en Gráficos (estadio, estela, cartel, pirotecnia, repetición), para ver qué cambia antes de entrar.
"use strict";
const VistaCancha = (() => {
  const VUELTA = 10, TIRO = 4.1, GOL = 4.62, FIN = 9.1, AN = 370, AL = 170, estadio = dibujoEstadio(), baldosas = new Map(), discos = new Map();
  const suave = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, mez = (a, b, k) => a + (b - a) * k, frena = (k) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 2;
  const tramo = (T, puntos) => { let i = 0; while (i < puntos.length - 2 && T > puntos[i + 1][0]) i++; const [a, b] = [puntos[i], puntos[i + 1]], k = suave((T - a[0]) / (b[0] - a[0])); return [mez(a[1], b[1], k), mez(a[2], b[2], k)]; };
  const yoEn = (T) => tramo(T, [[0, -60, 60], [2, 88, 22], [3.6, 200, 40], [5.4, 250, 10], [8, 120, 30], [VUELTA, -60, 60]]);
  const nueve = (T) => tramo(T, [[0, 170, -96], [2.6, 215, -92], [3.5, 262, -66], [4.4, 285, -52], [6, 300, -10], [VUELTA, 170, -96]]);
  function pelota(T) {
    if (T < 2) { const [x, y] = yoEn(T); return [x + 23, y - 5]; }
    if (T < 2.9) { const [x, y] = nueve(2.9), k = frena((T - 2) / 0.9), [a, b] = yoEn(2); return [mez(a + 23, x + 24, k), mez(b - 5, y + 4, k)]; }
    if (T < TIRO) { const [x, y] = nueve(T); return [x + 24, y + 4]; }
    const [x, y] = nueve(TIRO), k = (T - TIRO) / (GOL - TIRO); if (k < 1) return [mez(x + 24, 372, k), mez(y + 4, 30, k)];
    if (T < FIN) return [372 + 16 * frena((T - GOL) / 0.5), 30 + 6 * frena((T - GOL) / 0.5)];
    const [i, j] = yoEn(0); return [i + 23, j - 5];
  }
  // la textura, achicada una sola vez al tamaño justo en píxeles: así no tiembla cuando la cámara se mueve
  function baldosa(g, img, E, nombre) {
    const lado = Math.max(12, Math.round(img.width * 0.36 * E)), id = nombre + lado; let c = baldosas.get(id);
    if (!c) { if (baldosas.size > 12) baldosas.clear(); let de = img, w = img.width; c = document.createElement("canvas");
      while (w > lado * 2) { w = Math.ceil(w / 2); const m = document.createElement("canvas"); m.width = m.height = w; m.getContext("2d").drawImage(de, 0, 0, w, w); de = m; }
      c.width = c.height = lado; const q = c.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(de, 0, 0, lado, lado); baldosas.set(id, c); }
    const p = g.createPattern(c, "repeat"); p.setTransform(new DOMMatrix().scale(1 / E)); return p;
  }
  const bola = { de: null, img: null };
  function brillo(donde, g) { for (const [x, y, R] of donde) { const d = g.createRadialGradient(x - R * 0.3, y - R * 0.42, 1, x, y, R); d.addColorStop(0, "rgba(255,255,255,.5)"); d.addColorStop(0.36, "rgba(255,255,255,.1)"); d.addColorStop(0.62, "rgba(0,0,0,0)"); d.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = d; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } }
  function disco(kit, letra) { const id = JSON.stringify(kit) + letra; if (!discos.has(id)) { if (discos.size > 60) discos.clear(); const c = document.createElement("canvas"); c.width = c.height = 128; Camisetas.dibujar(c.getContext("2d"), kit, 128, letra); discos.set(id, c); } return discos.get(id); }

  // la cancha en el momento T. o: { capa, kits, piso, texturas, avatar, estadio (0 no se dibuja), t }
  function escena(g, W, H, T, o, alto) {
    const E = H / alto, v = o.capa, cem = o.piso === "cemento", { rojo, azul } = o.kits, b = pelota(T), yo = yoEn(T);
    const seguir = T < FIN ? mez(yo[0], b[0], 0.55) : mez(pelota(FIN - 0.01)[0] * 0.55 + yoEn(FIN)[0] * 0.45, yoEn(0)[0] * 0.45 + pelota(0)[0] * 0.55, suave((T - FIN) / (VUELTA - FIN)));
    const tope = Math.max(0, AN + 112 - W / E / 2), cx = Math.max(-tope, Math.min(tope, seguir)), cy = Math.max(-26, Math.min(26, b[1] * 0.25)), ox = Math.round(W / 2 - cx * E), oy = Math.round(H / 2 - cy * E);
    const base = () => g.setTransform(E, 0, 0, E, ox, oy); base();
    const piso = (img, nombre, color) => (img ? baldosa(g, img, E, nombre) : color);
    g.fillStyle = cem ? piso(o.texturas.concrete2, "c2", "#575757") : "#718c5a"; g.fillRect(-900, -700, 1800, 1400);
    g.fillStyle = cem ? piso(o.texturas.concrete, "c", "#6d6d6d") : piso(o.texturas.grass, "g", "#718c5a"); g.fillRect(-AN, -AL, 2 * AN, 2 * AL);
    if (o.estadio && v.estadio !== "no") estadio.pintar(g, { bx: AN + 56, by: AL + 44, tribunas: v.estadio === "todo", texto: v.estTexto, gol: T > GOL && T < GOL + 4.4 ? (T - GOL) * 1000 : 0 });
    g.lineWidth = v.lineas; g.strokeStyle = cem ? "#f4f4f2" : "#c7e6bd"; g.strokeRect(-AN, -AL, 2 * AN, 2 * AL); g.beginPath(); g.moveTo(0, -AL); g.lineTo(0, AL); g.stroke(); g.beginPath(); g.arc(0, 0, 75, 0, 7); g.stroke();
    for (const s of [-1, 1]) { g.strokeRect(s > 0 ? AN : -AN - 28, -64, 28, 128); g.beginPath(); g.ellipse(s * AN, 0, 105, 125, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.stroke(); }
    const redondo = (x, y, R, c, an = 2) => { g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = an; g.strokeStyle = "#000"; g.stroke(); };
    for (const y of [-64, 64]) { redondo(AN, y, 8, "#ccccff"); redondo(-AN, y, 8, "#ffcccc"); }
    const deque = T >= 2 ? nueve : yoEn, color = v.pelota === "no" ? "#ffffff" : v.pelColor;
    if (v.estela) { for (let i = 18; i > 0; i--) { const q = T - i * 0.025; if (q < 0) continue; const p = pelota(q); if (Math.hypot(p[0] - b[0], p[1] - b[1]) > 200) continue; g.globalAlpha = 0.34 * (1 - i / 19); g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], 9 * (1 - i / 22), 0, 7); g.fill(); } g.globalAlpha = 1; }
    const w = Math.sin(o.t / 700) * 8, J = [[...yo, rojo, o.avatar, ""], [-95, -92 + w, rojo, "5", "tebam"], [...nueve(T), rojo, "7", "Pereyra"], [150 + w, 104, azul, "2", "rival"], [mez(308, 322, suave((T - 3.4) / 0.8)), mez(8 + w, -34, suave((T - 3.4) / 0.8)), azul, "1", "rival"], [40 - w, -34, azul, "8", "rival"]];
    g.beginPath(); g.arc(yo[0], yo[1], v.halo ? v.haloTam : 25, 0, 7); g.globalAlpha = v.halo ? 0.75 : 0.3; g.strokeStyle = v.halo ? v.haloColor : "#fff"; g.lineWidth = v.halo ? 3 : 2; g.stroke(); g.globalAlpha = 1;
    const patea = [T > 1.95 && T < 2.15, false, T > TIRO - 0.05 && T < TIRO + 0.15]; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = '15px "Segoe UI",Arial,sans-serif';
    if (v.relieve) for (const [x, y, R] of [...J.map((j) => [j[0], j[1], 15]), [b[0], b[1], 10]]) { const d = g.createRadialGradient(x + 4, y + 5, R * 0.7, x + 4, y + 5, R * 1.5); d.addColorStop(0, "rgba(0,0,0,.5)"); d.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = d; g.beginPath(); g.arc(x + 4, y + 5, R * 1.5, 0, 7); g.fill(); }
    J.forEach((j, i) => { const x = disco(j[2], j[3]), m = 15 + v.borde / 2; g.fillStyle = "#000"; g.beginPath(); g.arc(j[0], j[1], m, 0, 7); g.fill(); g.drawImage(x, j[0] - 16.5, j[1] - 16.5, 33, 33);
      if (patea[i]) { g.beginPath(); g.arc(j[0], j[1], 15, 0, 7); g.lineWidth = 2; g.strokeStyle = v.falseo && !i ? "#ff3030" : "#fff"; g.stroke(); } if (j[4]) { g.fillStyle = "#fff"; g.fillText(j[4], j[0], j[1] + 32); } });
    if (v.toque === "aro" || v.toque === "ambos") { g.beginPath(); g.arc(b[0], b[1], 14, 0, 7); g.lineWidth = 3; g.strokeStyle = rojo.c[Math.min(1, rojo.c.length - 1)]; g.stroke(); }
    if (v.pelota === "no" || v.pelota === "lisa") redondo(b[0], b[1], 10, color);
    else { const id = [v.pelota, v.pelColor, v.pelColor2, (v.pelFoto || "").length].join(); if (bola.de !== id) { bola.de = id; bola.img = pelotaRiver(v, () => { bola.de = null; }); }
      g.save(); g.translate(b[0], b[1]); g.rotate((b[0] + b[1]) * 0.035); g.drawImage(bola.img, -10, -10, 20, 20); g.restore(); g.beginPath(); g.arc(b[0], b[1], 10, 0, 7); g.lineWidth = v.borde; g.strokeStyle = "#000"; g.stroke(); }
    if (v.relieve) brillo([...J.map((j) => [j[0], j[1], 15]), [b[0], b[1], 10]], g);
    return { J, b, ultimo: deque === nueve ? "Pereyra" : "vos", rojo };
  }
  function fuegos(g, W, H, q) {  // la pirotecnia del festejo
    const C = ["#ff2b3a", "#ffffff", "#ffd166", "#ff5a4a"]; g.globalCompositeOperation = "lighter";
    for (let k = 0; k < 7; k++) { const d = q - k * 0.28; if (d < 0 || d > 1.5) continue; const x = W * (0.14 + ((k * 37) % 71) / 98), y = H * (0.16 + ((k * 53) % 31) / 100);
      if (d < 0.35) { g.globalAlpha = 0.9; g.fillStyle = C[k % 4]; g.beginPath(); g.arc(x, mez(H, y, frena(d / 0.35)), 2.2, 0, 7); g.fill(); continue; }
      const z = d - 0.35; g.fillStyle = C[k % 4]; g.globalAlpha = Math.max(0, 1 - z / 1.1); for (let i = 0; i < 34; i++) { const a = i * 0.185 + k, r = 62 * frena(z / 1.1) * (0.6 + ((i * 29) % 40) / 100); g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r + z * z * 26, 1.7, 0, 7); g.fill(); } }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  function cartelGol(g, W, H, q) {
    if (q < 0 || q > 2.6) return; const e = Math.min(1, q / 0.22), a = Math.min(e, (2.6 - q) / 0.3), tam = Math.min(74, W / 6);
    g.save(); g.globalAlpha = Math.max(0, a); g.translate(W / 2, H * 0.34); g.font = `900 ${tam}px Impact,"Arial Black",sans-serif`; const an = g.measureText("GOL").width;
    g.save(); g.transform(1, 0, -0.55, 1, 0, 0); g.fillStyle = "#e30613"; g.fillRect(-an / 2 - tam * 0.5 - (1 - e) * 60, -tam * 0.78, an + tam, tam * 1.15); g.restore();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("GOL", 0, -tam * 0.2); g.font = `800 ${tam * 0.26}px "Segoe UI",Arial,sans-serif`; g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 6; g.fillText("Pereyra", 0, tam * 0.58); g.restore();
  }
  let chico = null;
  function dibujar(lienzo, t, o) {
    if (!lienzo.clientWidth) return;
    const r = Math.min(devicePixelRatio || 1, 2), W = Math.round(lienzo.clientWidth * r), H = Math.round(lienzo.clientHeight * r);
    if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
    const g = lienzo.getContext("2d"), v = o.capa, T = (t / 1000) % VUELTA; o.t = t;
    const { J, b, ultimo, rojo } = escena(g, W, H, T, { ...o, estadio: 1 }, 590);
    g.setTransform(r, 0, 0, r, 0, 0); const w = W / r, h = H / r, q = T - GOL;
    const lugar = (d, an, al) => { const [y, x] = String(d).split("-"); return [x === "izq" ? 10 : x === "der" ? w - an - 10 : (w - an) / 2, y === "abajo" ? h - al - 10 : 10]; };
    if (v.toque === "cartel" || v.toque === "ambos") { const [x, y] = lugar(v.toquePos, 130, 26); g.fillStyle = "rgba(24,6,12,.86)"; g.beginPath(); g.roundRect(x, y, 130, 26, 6); g.fill(); g.fillStyle = "#fff"; g.font = '600 13px "Segoe UI",sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(`La tocó ${ultimo}`, x + 65, y + 13.5); g.fillStyle = rojo.c[0]; g.fillRect(x, y + 5, 3, 16); }
    if (v.mini) {
      const lar = Math.min(w * 0.5, v.miniTam * 0.6), an = v.miniGiro ? lar / 2 : lar, al = v.miniGiro ? lar : lar / 2, [x, y] = lugar(v.miniPos, an, al), z = (lar - 16) / 740 * v.miniZoom;
      g.save(); g.globalAlpha = v.miniOpacidad; g.fillStyle = "#1a0a10"; g.beginPath(); g.roundRect(x, y, an, al, 6); g.fill(); g.clip(); g.translate(x + an / 2, y + al / 2); if (v.miniGiro) g.rotate(-Math.PI / 2); if (v.miniZoom > 1) g.translate(-b[0] * z, -b[1] * z);
      g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 1; g.strokeRect(-AN * z, -AL * z, 740 * z, 340 * z); g.beginPath(); g.moveTo(0, -AL * z); g.lineTo(0, AL * z); g.stroke();
      J.forEach((j, i) => { g.fillStyle = i ? j[2].c[0] : "#fff"; g.beginPath(); g.arc(j[0] * z, j[1] * z, 3, 0, 7); g.fill(); }); g.fillStyle = "#ffd34d"; g.beginPath(); g.arc(b[0] * z, b[1] * z, 2.3, 0, 7); g.fill(); g.restore();
    }
    if (q > 0 && q < 4.4) { if (o.festejo && o.pirotecnia) fuegos(g, w, h, q); if (o.festejo) cartelGol(g, w, h, q); }
    if (o.repeticion && q > 1 && q < 4.2) {  // la ventanita de la repetición
      const an = Math.round(w * 0.34), al = Math.round(an * 0.56), x = w - an - 10, y = 10; chico ||= document.createElement("canvas"); const cw = Math.round(an * r), ch = Math.round(al * r); if (chico.width !== cw || chico.height !== ch) { chico.width = cw; chico.height = ch; }
      escena(chico.getContext("2d"), cw, ch, Math.min(GOL + 0.4, 1.9 + (q - 1)), { ...o, estadio: 0 }, 430);
      g.save(); g.globalAlpha = Math.min(1, (q - 1) / 0.2, (4.2 - q) / 0.2); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 14; g.fillStyle = "#000"; g.fillRect(x, y, an, al); g.shadowBlur = 0; g.drawImage(chico, x, y, an, al); g.fillStyle = "#e30613"; g.fillRect(x, y + al - 3, an * Math.min(1, (q - 1) / 3), 3); g.fillRect(x + 6, y + 6, 74, 16); g.fillStyle = "#fff"; g.font = '800 10px "Segoe UI",sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("REPETICIÓN", x + 43, y + 14.5); g.restore();
    }
  }
  return { dibujar, FOTO: (GOL + 0.7) * 1000 };
})();
