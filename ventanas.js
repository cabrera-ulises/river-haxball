// Con los FPS en 120 o más, sólo la cancha tiene que ir más rápido que el monitor. El límite de cuadros de Chromium es de cada ventana y se
// decide al crearla, así que hay dos: la común, a la par del monitor, para los menús, y la libre para la cancha y Entrenar. Las pantallas
// pasan de una a la otra sin recargarse. Antes toda la app corría sin límite: tocar un interruptor de Ajustes eran más de mil refrescos por segundo.
"use strict";
const LIMITE = "disable-frame-rate-limit";
// Con Windows al 125 o 150 %, el tamaño que devuelve viene redondeado para arriba: volver a ponerlo tal cual agrandaba y corría la ventana
// un poco en cada pase. Si está a dos o tres píxeles de lo que se pidió, vale lo pedido.
const mismoLugar = (b, pedido) => (pedido && ["x", "y", "width", "height"].every((k) => Math.abs(b[k] - pedido[k]) <= 3) ? { x: pedido.x, y: pedido.y, width: pedido.width, height: pedido.height } : b);
function dosVentanas({ app, crear, alPasar = () => {}, despues = (f, ms) => setTimeout(f, ms), reloj = Date.now }) {
  const v = { comun: null, libre: null }; let recien = null, actual = "comun", pedido = null, grandeAntes = false;  // si estaba maximizada antes de ponerla en pantalla completa: ahí Windows ya no lo dice
  const viva = (w) => !!w && !w.isDestroyed();
  // Chromium lo mira cuando la ventana empieza a dibujar: tiene que estar bien puesto desde antes de crearla hasta que se ve
  const limite = (cual) => { app.commandLine.removeSwitch(LIMITE); if (cual === "libre") app.commandLine.appendSwitch(LIMITE); };
  const armar = (cual, mostrar) => { limite(cual); const w = v[cual] = crear(cual, mostrar); w.on("closed", () => { if (v[cual] === w) v[cual] = null; }); return w; };
  function pasar(cual) {
    const de = v[actual]; if (cual === actual) return false;
    if (!viva(de) || de.isMinimized() || !de.isVisible()) return false;  // escondida no se toca: se revisa de nuevo cuando vuelve
    const a = viva(v[cual]) ? v[cual] : armar(cual, false); limite(cual);
    // recién pasada, la ventana todavía puede no saber cómo quedó: vale lo que se le pidió (entrar y salir muy rápido)
    const r = recien && reloj() - recien.t < 700 ? recien : null;
    const foco = de.isFocused(), completa = r ? r.completa : de.isFullScreen(), grande = r ? r.grande : completa ? grandeAntes : de.isMaximized();
    const lugar = pedido = mismoLugar(de.getNormalBounds(), pedido); a.setMinimumSize(...de.getMinimumSize()); if (!a.isFullScreen() && !a.isMaximized()) a.setBounds(lugar);
    actual = cual; recien = { t: reloj(), completa, grande };
    for (const x of [...de.contentView.children]) a.contentView.addChildView(x);  // en el mismo orden: la de más arriba queda arriba
    if (foco) a.show(); else a.showInactive();
    if (!completa && a.isFullScreen()) a.setFullScreen(false);
    if (!a.isFullScreen() && a.isMaximized() !== grande) grande ? a.maximize() : a.unmaximize();  // también antes de la completa: es a lo que vuelve con F11
    if (completa && !a.isFullScreen()) a.setFullScreen(true);
    if (!completa && !grande) a.setBounds(lugar);  // si venía de estar completa o maximizada, recién ahora toma el tamaño
    alPasar(a, cual, foco);
    despues(() => { if (viva(de) && v[actual] !== de) de.hide(); }, 80);  // la de antes se va cuando la nueva ya está encima
    return true;
  }
  return {
    empezar: () => { actual = "comun"; return armar("comun", true); }, pasar, cual: () => actual, esActual: (w) => v[actual] === w,
    lugar: () => (pedido = mismoLugar(v[actual].getNormalBounds(), pedido)),
    maximizada: () => (v[actual].isFullScreen() ? grandeAntes : v[actual].isMaximized()),
    quedar: (completa, grande) => { recien = { t: reloj(), completa, grande }; grandeAntes = grande; },  // lo que se le acaba de pedir desde afuera (al volver del !ss)
    // al salir de la pantalla completa vuelve a estar maximizada, aunque en el medio se haya cambiado de ventana
    reponer: () => despues(() => { const w = v[actual]; if (viva(w) && w.isVisible() && !w.isFullScreen() && !w.isMinimized() && grandeAntes && !w.isMaximized()) w.maximize(); }, 150),
    anotar: (si) => { recien = null; const w = v[actual]; if (viva(w) && !w.isFullScreen()) grandeAntes = si ?? w.isMaximized(); },  // llamarla justo antes de setFullScreen(true)
    cerrar: () => { for (const w of [v.comun, v.libre]) if (viva(w)) w.destroy(); v.comun = v.libre = null; actual = "comun"; },
  };
}
module.exports = { dosVentanas, mismoLugar, LIMITE };
