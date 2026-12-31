// Con los FPS en 120 o más, sólo la cancha tiene que ir más rápido que el monitor. El límite de cuadros de Chromium es de cada ventana y se
// decide al crearla, así que hay dos: la común, a la par del monitor, para los menús, y la libre para la cancha y Entrenar. Las pantallas
// pasan de una a la otra sin recargarse. Antes toda la app corría sin límite: tocar un interruptor de Ajustes eran más de mil refrescos por segundo.
"use strict";
const LIMITE = "disable-frame-rate-limit";
function dosVentanas({ app, crear, alPasar = () => {}, despues = (f, ms) => setTimeout(f, ms) }) {
  const v = { comun: null, libre: null }; let actual = "comun";
  const viva = (w) => !!w && !w.isDestroyed();
  // Chromium lo mira cuando la ventana empieza a dibujar: tiene que estar bien puesto desde antes de crearla hasta que se ve
  const limite = (cual) => { app.commandLine.removeSwitch(LIMITE); if (cual === "libre") app.commandLine.appendSwitch(LIMITE); };
  const armar = (cual, mostrar) => { limite(cual); const w = v[cual] = crear(cual, mostrar); w.on("closed", () => { if (v[cual] === w) v[cual] = null; }); return w; };
  function pasar(cual) {
    const de = v[actual]; if (cual === actual) return false;
    if (!viva(de) || de.isMinimized() || !de.isVisible()) return false;  // escondida no se toca: se revisa de nuevo cuando vuelve
    const a = viva(v[cual]) ? v[cual] : armar(cual, false); limite(cual);
    const foco = de.isFocused(), completa = de.isFullScreen(), grande = de.isMaximized();
    const lugar = de.getNormalBounds(); a.setMinimumSize(...de.getMinimumSize()); if (!a.isFullScreen() && !a.isMaximized()) a.setBounds(lugar);
    actual = cual;
    for (const x of [...de.contentView.children]) a.contentView.addChildView(x);  // en el mismo orden: la de más arriba queda arriba
    if (foco) a.show(); else a.showInactive();
    if (a.isFullScreen() !== completa) a.setFullScreen(completa);
    if (!completa && a.isMaximized() !== grande) grande ? a.maximize() : a.unmaximize();
    if (!completa && !grande) a.setBounds(lugar);  // si venía de estar completa o maximizada, recién ahora toma el tamaño
    alPasar(a, cual, foco);
    despues(() => { if (viva(de) && v[actual] !== de) de.hide(); }, 80);  // la de antes se va cuando la nueva ya está encima
    return true;
  }
  return {
    empezar: () => { actual = "comun"; return armar("comun", true); }, pasar, cual: () => actual, esActual: (w) => v[actual] === w,
    cerrar: () => { for (const w of [v.comun, v.libre]) if (viva(w)) w.destroy(); v.comun = v.libre = null; actual = "comun"; },
  };
}
module.exports = { dosVentanas, LIMITE };
