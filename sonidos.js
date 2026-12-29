// Los sonidos de la app: pasar por arriba de algo, tocarlo, abrir y cerrar, entrar a una sala, un mensaje. No son
// archivos: se arman en el momento con osciladores, así no pesan nada. Lo usan interfaz.html y entrenar.html.
(function (raiz) {
  "use strict";
  const BASE = { menu: true, sala: true, chat: true, vol: 0.5 };
  // [grupo, notas]; cada nota: [demora, frecuencia, frecuencia final, cuánto dura, fuerza, forma]
  const QUE = {
    pasar: ["menu", [[0, 1050, 760, 0.04, 0.09, "sine"]]],
    tocar: ["menu", [[0, 420, 210, 0.07, 0.34, "triangle"], [0, 1300, 900, 0.025, 0.08, "sine"]]],
    abrir: ["menu", [[0, 300, 520, 0.1, 0.2, "triangle"], [0.05, 620, 780, 0.09, 0.1, "sine"]]],
    cerrar: ["menu", [[0, 520, 290, 0.11, 0.2, "triangle"]]],
    adentro: ["sala", [[0, 392, 392, 0.16, 0.24, "triangle"], [0.09, 523, 523, 0.16, 0.24, "triangle"], [0.18, 784, 784, 0.32, 0.24, "triangle"]]],
    afuera: ["sala", [[0, 523, 523, 0.13, 0.2, "triangle"], [0.1, 349, 349, 0.24, 0.2, "triangle"]]],
    equipo: ["sala", [[0, 659, 659, 0.1, 0.26, "triangle"], [0.1, 988, 988, 0.26, 0.26, "triangle"]]],
    mensaje: ["chat", [[0, 880, 880, 0.07, 0.15, "sine"], [0.055, 1175, 1175, 0.12, 0.13, "sine"]]],
  };
  const limpiar = (v) => ({ menu: v?.menu !== false, sala: v?.sala !== false, chat: v?.chat !== false, vol: Number.isFinite(v?.vol) ? Math.min(1, Math.max(0, v.vol)) : BASE.vol });
  let aj = { ...BASE }, audio = null, ultimo = {};
  try { aj = limpiar(JSON.parse(localStorage.getItem("app.sonidos"))); } catch { /* los de siempre */ }
  function ajustar(v) { aj = limpiar(v); try { localStorage.setItem("app.sonidos", JSON.stringify(aj)); } catch { /* sin memoria */ } }
  // tono: 1 es el normal; al bajar por una lista cada fila suena apenas distinta
  function sonar(que, tono = 1) {
    const q = QUE[que]; if (!q || !aj[q[0]] || !aj.vol) return false;
    const ahora = performance.now(); if (ahora - (ultimo[que] || -1e4) < (que === "pasar" ? 28 : que === "mensaje" ? 220 : 60)) return false; // que no se amontonen
    ultimo[que] = ahora;
    try {
      audio ||= new AudioContext(); if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime + 0.004;
      for (const [d, f, f2, dura, v, forma] of q[1]) {
        const o = audio.createOscillator(), g = audio.createGain(); o.type = forma;
        o.frequency.setValueAtTime(f * tono, t + d); o.frequency.exponentialRampToValueAtTime(f2 * tono, t + d + dura);
        g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(v * aj.vol * 1.6, t + d + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d + dura);
        o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + dura + 0.02);
      }
      return true;
    } catch { return false; /* sin placa de sonido */ }
  }
  // todo lo que se puede tocar suena solo, sin tener que acordarse en cada botón. `salvo`: lo que ya tiene los suyos
  const TOCABLE = "button,a[href],select,summary,input[type=checkbox],input[type=radio],label.opcion,[role=button],[role=tab]";
  function escuchar(doc, salvo) {
    let encima = null;
    const de = (e) => { const x = e.target.closest?.(TOCABLE); return x && !x.disabled && !(salvo && x.closest(salvo)) ? x : null; };
    doc.addEventListener("pointerover", (e) => {
      const x = de(e); if (x === encima) return; encima = x; if (!x || e.pointerType === "touch") return;
      const fila = x.matches(".sala-fila") && x.parentElement ? [...x.parentElement.children].indexOf(x) % 8 : 0;
      raiz.Sonidos.sonar("pasar", 1 + fila * 0.035);
    }, true);
    doc.addEventListener("click", (e) => { if (e.isTrusted && e.detail !== 0 && de(e)) raiz.Sonidos.sonar("tocar"); }, true);
  }
  raiz.Sonidos = { sonar, ajustar, limpiar, escuchar, QUE, BASE };
  if (typeof module !== "undefined") module.exports = raiz.Sonidos;
})(typeof window !== "undefined" ? window : globalThis);
