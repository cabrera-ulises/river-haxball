// Cambios de River adentro del juego de Haxball (el archivo game-min.js que baja haxball.com).
// Cuando Haxball lo pide, la app lo baja igual, le aplica estos cambios y se lo pasa. Cada cambio busca un patrón del
// código (no nombres fijos, que cambian cuando Haxball se actualiza): si el patrón no está, ese cambio no se aplica y el
// juego carga igual que siempre. Cualquier otro pedido pasa sin tocar. Se apaga en Ajustes → Avanzado.
const ES_JUEGO = /^https:\/\/(www\.|html5\.)?haxball\.com\/[^?#]*\/game-min\.js(\?|$)/;

// [nombre, qué hace (para Ajustes), función que recibe el texto y devuelve el texto cambiado o null si no encontró el patrón]
const PARCHES = [
  ["zoom89", "Zoom con 8 y 9 (2,75x y 3x), además del 0 al 7 de Haxball", (js) => {
    // en las salas y en el visor de recs: «case 55:<si es tecla de control, al juego; si no> b.ia(7);break;»
    const re = /case 55:([^;]{1,80}?)\.ia\(7\);break;/g;
    if (!re.test(js)) return null;
    return js.replace(/case 55:([^;]{1,80}?)\.ia\(7\);break;/g,
      (todo, antes) => `${todo}case 56:${antes}.ia(8);break;case 57:${antes}.ia(9);break;`);
  }],
];

function aplicar(js, activos = () => true) {
  const hechos = [];
  for (const [nombre, , fn] of PARCHES) {
    if (!activos(nombre)) continue;
    try { const nuevo = fn(js); if (typeof nuevo === "string" && nuevo !== js) { js = nuevo; hechos.push(nombre); } } catch { /* ese cambio no */ }
  }
  return { js, hechos };
}

// Instala el intermediario en la sesión del juego. `activo()` dice si están prendidos; `activos(nombre)` cada uno.
function instalar(sesion, { activo = () => true, activos = () => true, avisar = () => {} } = {}) {
  const cache = new Map();
  // si la red falla, el pedido falla como siempre (sin errores sueltos en la consola de la app)
  const pasar = (req) => sesion.fetch(req, { bypassCustomProtocolHandlers: true }).catch(() => Response.error());
  sesion.protocol.handle("https", async (req) => {
    if (req.method !== "GET" || !ES_JUEGO.test(req.url) || !activo()) return pasar(req);
    try {
      let texto = cache.get(req.url);
      if (!texto) {
        const r = await pasar(req);
        if (!r.ok) return r;
        texto = await r.text();
        cache.set(req.url, texto);
      }
      const { js, hechos } = aplicar(texto, activos);
      avisar(hechos);
      return new Response(js, { status: 200, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" } });
    } catch {
      return pasar(req); // si algo falla, el juego original
    }
  });
}

module.exports = { aplicar, instalar, PARCHES, ES_JUEGO };
