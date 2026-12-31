// En la ventana de la cancha no hay límite de cuadros (ventanas.js), y ahí también se abren paneles y los menús de Entrenar: esto les pone un tope.
// Entrenar lo trae en la dirección (`?ritmo=`); la interfaz lo prende y lo apaga con ponerRitmo(cuadros por segundo) al cambiar de ventana.
// En la ventana de los menús va apagado: dibujan a la par del monitor, que es como se ve parejo. Va antes que los demás scripts.
(() => {
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  let T = 0, cola = new Map(), id = 0, prox = 0, puesto = 0;
  const paso = (t) => {
    if (T && t < prox - 0.6) { puesto = raf(paso); return; }
    puesto = 0; prox = Math.max(prox + T, t); const l = cola; cola = new Map();
    for (const f of l.values()) try { f(t); } catch (e) { reportError(e); }
  };
  const programar = () => { if (puesto) return; const falta = T ? prox - performance.now() : 0; puesto = -1; if (falta > 3) setTimeout(() => { puesto = raf(paso); }, falta - 2); else puesto = raf(paso); };  // esperar sin gastar
  const tapado = (f) => { cola.set(++id, f); programar(); return -id; };
  window.requestAnimationFrame = (f) => (T || cola.size ? tapado(f) : raf(f));
  window.cancelAnimationFrame = (n) => { if (n < 0) cola.delete(-n); else caf(n); };
  window.ponerRitmo = (hz) => { T = hz > 0 ? 1000 / hz : 0; if (!T) prox = 0; document.documentElement.classList.toggle("con-ritmo", !!T); };
  const pedido = Number(new URLSearchParams(location.search).get("ritmo")); if (pedido > 0) ponerRitmo(pedido);
})();
