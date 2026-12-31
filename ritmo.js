// En la ventana de la cancha no hay límite de cuadros (ventanas.js), y ahí también se abren paneles y los menús de Entrenar: esto les pone un tope.
// Entrenar lo trae en la dirección (`?ritmo=`); la interfaz lo prende y lo apaga con ponerRitmo(cuadros por segundo) al cambiar de ventana.
// En la ventana de los menús va apagado: dibujan a la par del monitor, que es como se ve parejo. Va antes que los demás scripts.
(() => {
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  let T = 0, apurar = false, latido = null, cola = new Map(), id = 0, prox = 0, puesto = 0;
  const paso = (t) => {
    if (T && !apurar && t < prox - 0.3) { puesto = raf(paso); return; }
    puesto = 0; apurar = false; prox = t - prox > T ? t + T : prox + T; const l = cola; cola = new Map();
    for (const f of l.values()) try { f(t); } catch (e) { reportError(e); }
  };
  // Se pregunta en cada vuelta en vez de esperar con un temporizador: los de una página no bajan de 4 ms y con 240 daba 180, desparejo
  const programar = () => { if (!puesto) puesto = raf(paso); };
  // una tecla no espera su turno: ese cuadro sale ya (igual que en la cancha, motor/nucleo.js)
  for (const q of ["keydown", "keyup"]) addEventListener(q, (e) => { if (!e.repeat) apurar = true; }, true);
  // Chromium baja a 60 si la página no cambia nada entre cuadro y cuadro: algo invisible que se mueve siempre lo mantiene despierto
  function latir(si) {
    if (!si) { latido?.remove(); latido = null; return; }
    if (latido || !document.body) return;
    latido = document.createElement("i"); latido.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;will-change:transform"; document.body.append(latido);
    latido.animate([{ transform: "none" }, { transform: "translateX(2px)" }], { duration: 1000, iterations: Infinity, direction: "alternate" });
  }
  const tapado = (f) => { cola.set(++id, f); programar(); return -id; };
  window.requestAnimationFrame = (f) => (T || cola.size ? tapado(f) : raf(f));
  window.cancelAnimationFrame = (n) => { if (n < 0) cola.delete(-n); else caf(n); };
  window.ponerRitmo = (hz) => { T = hz > 0 ? 1000 / hz : 0; if (!T) prox = 0; document.documentElement.classList.toggle("con-ritmo", !!T); };
  const pedido = Number(new URLSearchParams(location.search).get("ritmo")); if (pedido > 0) { ponerRitmo(pedido); addEventListener("DOMContentLoaded", () => latir(true)); }  // sólo en Entrenar: la interfaz no lo necesita
})();
