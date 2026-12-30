// Con los FPS en 120 o más, la app arranca sin el límite de Chromium (video.js) y todas las pantallas dibujan lo más rápido que pueden.
// La cancha tiene su tope (motor/nucleo.js); los menús y Entrenar lo toman de acá: `?ritmo=<cuadros por segundo>`. Va antes que los demás scripts.
(() => {
  const hz = Number(new URLSearchParams(location.search).get("ritmo")); if (!(hz > 0)) return;
  document.documentElement.classList.add("con-ritmo");
  const raf = window.requestAnimationFrame.bind(window), T = 1000 / hz; let cola = new Map(), id = 0, prox = 0, puesto = false;
  const paso = (t) => {
    if (t < prox - 0.6) { raf(paso); return; }
    puesto = false; prox = Math.max(prox + T, t); const l = cola; cola = new Map();
    for (const f of l.values()) try { f(t); } catch (e) { reportError(e); }
  };
  const programar = () => { if (puesto) return; puesto = true; const falta = prox - performance.now(); if (falta > 3) setTimeout(() => raf(paso), falta - 2); else raf(paso); };  // esperar sin gastar
  window.requestAnimationFrame = (f) => { cola.set(++id, f); programar(); return id; };
  window.cancelAnimationFrame = (n) => { cola.delete(n); };
})();
