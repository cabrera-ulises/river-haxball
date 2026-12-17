// El motor de Haxball para los partidos sin pantalla: el node-haxball del analizador si está, y si no el núcleo puro JS
// que viaja con la app (haxball-api.js, sin librerías nativas). Así lo mismo corre en el servidor, acá o en la PC de Uli.
const path = require("path"), fs = require("fs");
function cargarAPI() {
  const base = path.join(__dirname, "..") + "/";
  // IA_API: el núcleo que se le pasa (la app lo usa para correr el ajuste con su vendor/haxball-api.js)
  if (!process.env.IA_API && fs.existsSync(base + "node_modules/node-haxball") && fs.existsSync(base + "parchear_node_haxball.js")) {
    require(base + "parchear_node_haxball").parchear();
    return require(base + "node_modules/node-haxball")();
  }
  const init = require(process.env.IA_API || path.join(__dirname, "haxball-api.js"));
  const nada = () => { throw new Error("sin red"); };
  return init({ setTimeout, clearTimeout, setInterval, clearInterval, console, performance,
    requestAnimationFrame: (cb) => setTimeout(cb, 16), cancelAnimationFrame: clearTimeout,
    JSON5: { parse: JSON.parse, stringify: JSON.stringify }, pako: null, crypto: globalThis.crypto, fetch: nada,
    WebSocket: nada, RTCPeerConnection: nada, RTCIceCandidate: nada, RTCSessionDescription: nada,
  }, { proxy: { WebSocketChangeOriginAllowed: true } });
}
module.exports = { cargarAPI };
