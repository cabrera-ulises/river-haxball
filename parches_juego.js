// Cambios de River adentro del juego de Haxball (el archivo game-min.js que baja haxball.com).
// Cuando Haxball lo pide, la app lo baja igual, le aplica estos cambios y se lo pasa. Cada cambio busca un patrón del
// código (no nombres fijos, que cambian cuando Haxball se actualiza): si el patrón no está, ese cambio no se aplica y el
// juego carga igual que siempre. Cualquier otro pedido pasa sin tocar. Se apaga en Ajustes → Avanzado.
const ES_JUEGO = /^https:\/\/(www\.|html5\.)?haxball\.com\/[^?#]*\/game-min\.js(\?|$)/;

// [nombre, qué hace (para Ajustes), función que recibe el texto y devuelve el texto cambiado o null si no encontró el patrón]
const { capaSala, encontrarNombres, CAPA_BASE } = require("./capa_sala");

// cambia un pedazo que tiene que estar una sola vez (si está dos veces o ninguna, no se arriesga)
function unaVez(js, re, por) {
  const todas = js.match(new RegExp(re.source, "g"));
  return todas && todas.length === 1 ? js.replace(re, por) : null;
}

const PARCHES = [
  ["zoom89", "Zoom con 8 y 9 (2,75x y 3x), además del 0 al 7 de Haxball", (js) => {
    // en las salas y en el visor de recs: «case 55:<si es tecla de control, al juego; si no> b.ia(7);break;»
    const re = /case 55:([^;]{1,80}?)\.ia\(7\);break;/g;
    if (!re.test(js)) return null;
    return js.replace(/case 55:([^;]{1,80}?)\.ia\(7\);break;/g,
      (todo, antes) => `${todo}case 56:${antes}.ia(8);break;case 57:${antes}.ia(9);break;`);
  }],
  ["capa", "La capa de River en la cancha: último toque, halo, estela, minimapa y grosores", (js) => {
    const N = encontrarNombres(js);
    if (!N) return null;
    const pasos = [
      // el dibujador: (a = la sala, b = mi número). Ahí empieza cada cuadro
      [/(\(a,b\)\{)(var c=window\.performance\.now\(\);let d=\(c-this\.[\w$]+\)\/1E3;)/, "$1window.__RC&&window.__RC.inicio(a,b,this);$2"],
      // la cancha ya está dibujada y todavía no los discos: va lo de abajo
      [/(this\.([\w$]+)\.lineWidth=)3(;this\.[\w$]+\(c\.[\w$]+\);this\.[\w$]+\(c\.[\w$]+\);)/,
        "$1window.__RC?window.__RC.lineas():3$3window.__RC&&window.__RC.abajo(this.$2,a);"],
      // el borde de los discos
      [/(this\.[\w$]+\.lineWidth=)2(;f=0;for\()/, "$1window.__RC?window.__RC.borde():2$2"],
      // terminó la cancha y sigue lo de la pantalla (pausa, goles): va lo de arriba
      // (con lo que ocupan el marcador de arriba y el chat de abajo, para no quedar tapado)
      [/this\.([\w$]+)\.lineWidth=3;this\.\1\.resetTransform\(\);this\.\1\.translate\(this\.([\w$]+)\.width\/2,([\w$]+)\+\(this\.\2\.height-\3-([\w$]+)\)\/2\)/,
        (todo, c, lienzo, marcador, chat) => `window.__RC&&window.__RC.arriba(this.${c},a,${marcador},${chat});${todo}`],
      // el halo de siempre, sólo si no está el nuestro
      [/null!=g&&(this\.[\w$]+\(g\.[\w$]+\);)(?=this\.[\w$]+\.lineWidth=)/, "null!=g&&!(window.__RC&&window.__RC.sinHalo())&&$1"],
      // las flechas de los que quedan afuera
      [/(this\.([\w$]+)\.rotate\(c\);)(this\.\2\.beginPath\(\);this\.\2\.moveTo\(15,0\))/,
        "$1window.__RC&&this.$2.scale(window.__RC.flechas(),window.__RC.flechas());$3"],
    ];
    // el reloj de la sala: cada cuadro se pide por la capa, que puede ir más rápido que el monitor. En la sala y en el
    // visor de recs; si no está justo así, queda el de Haxball (los otros pasos valen igual)
    const reloj = /window\.requestAnimationFrame\((\w+)\(this,this\.([\w$]+)\)\)/g;
    if ((js.match(reloj) || []).length === 4 && (js.match(/window\.cancelAnimationFrame\(this\.[\w$]+\)/g) || []).length === 2) {
      js = js.replace(/(\{this\.[\w$]+=)window\.requestAnimationFrame(\([\w$]+\(this,this\.[\w$]+\)\))/g,
        "$1(window.__RC?window.__RC.cuadro$2:window.requestAnimationFrame$2)")
        .replace(/window\.cancelAnimationFrame\((this\.[\w$]+)\)/g, "(window.__RC?window.__RC.cancelar($1):window.cancelAnimationFrame($1))");
    }
    // cada renglón de la lista de jugadores dice de qué jugador es (para el VOS); si no está así, el VOS va por nick
    js = js.replace(/this\.([\w$]+)\.ondragstart=function\((\w)\)\{\2\.dataTransfer\.setData\("player",[\w$]+\.[\w$]+\(\w\.([\w$]+)\)\)\}/,
      "this.$1.dataset.rvId=this.$3;$&");
    // con más cuadros que el monitor, el «canvas de baja latencia» no frena: junta segundos de cola y se ve el pasado.
    // Mientras se dibuja rápido, Haxball usa el canvas común (él mismo sabe cambiarlo en el momento)
    js = js.replace(/(A\(a\)\{var b=)([\w$.]+\.v\(\))(;if\(this\.([\w$]+)\.[\w$]+!=b\)\{let c=this\.\4\.[\w$]+;this\.\4=new )/,
      "$1$2&&!(window.__RC&&window.__RC.rapido())$3");
    for (const [re, por] of pasos) { js = unaVez(js, re, por); if (!js) return null; }
    return `(${capaSala})(${JSON.stringify(N)},${JSON.stringify(CAPA_BASE)});\n${js}`;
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
