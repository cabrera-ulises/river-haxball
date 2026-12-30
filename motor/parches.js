// Los cambios que Cero le hace al código de Haxball (game-min.js) mientras se carga. Cada uno busca un pedazo por su forma, no
// por los nombres, que cambian con cada versión del juego: si no lo encuentra, ese cambio no se hace y Haxball anda como siempre.
"use strict";
const { lienzoGL } = require("./lienzo_gl"), { nucleoCero } = require("./nucleo");
const ES_JUEGO = /^https:\/\/(www\.|html5\.)?haxball\.com\/[^?#]*\/game-min\.js(\?|$)/;
const I = "([\\w$]+)", CH = "[\\w$]+";
// tiene que estar una sola vez (los saltos de línea del archivo pueden caer en cualquier lado)
function unaVez(js, re, por) {
  const todas = js.match(new RegExp(re.source, "g"));
  return todas && todas.length === 1 ? js.replace(re, por) : null;
}
const PARCHES = [
  ["placa", "La cancha se dibuja con la placa de video en una sola orden", (js) =>
    unaVez(js, /(this\.[\w$]+)\.getContext\("2d",\{alpha:!1,desynchronized:(\w)\}\)/, "window.__cero.ctx($1,$2)")],
  ["colores", "Los colores no se arman de nuevo en cada cuadro", (js) =>
    unaVez(js, /(static [\w$]+\(a\)\{return)"rgba\("\+\[\(a&16711680\)>>>16,\(a&65280\)>>>8,a&255\]\.join\(\)\+",255\)"\}/, "$1 window.__cero.col(a)}")],
  // Para mostrarte el presente, Haxball simula en CADA cuadro todos los pasos que faltan desde lo último que llegó de la sala:
  // con 100 ms de ping y extrapolation son 6 a 12 veces la física entera, por cuadro. Pero entre cuadro y cuadro casi siempre
  // son los mismos pasos. Acá se guarda el último paso entero y se calcula sólo la fracción nueva; si llegó algo de la sala o
  // tocaste una tecla, se hace de cero. El resultado es el mismo, bit por bit (tests/test_cero.js lo compara).
  ["prediccion", "No repite la física que ya calculó en el cuadro anterior", (js) => {
    const re = new RegExp(`${I}\\(a,b\\)\\{if\\(0>=a\\)return this\\.${I};a>this\\.${I}&&\\(a=this\\.\\3\\);${I}\\.${I}\\+\\+;let c=this\\.\\2\\.${I}\\(\\);null!=b\\?\\(this\\.${I}\\.${I}\\(this\\.${I},b\\),b=this\\.\\7\\):b=this\\.\\9;b=b\\.${I};let d=0,e=b\\.length,f=this\\.${I},` +
      `g=a\\|0,h=f\\+g;for\\(;f<=h;\\)\\{for\\(;d<e;\\)\\{let k=b\\[d\\];if\\(k\\.${I}>f\\)break;k\\.${I}\\.${I}&&k\\.apply\\(c\\);\\+\\+d\\}c\\.${I}\\(f!=h\\?1:a-g\\);\\+\\+f\\}for\\(a=this\\.\\7\\.\\10;0<a\\.length;\\)a\\.pop\\(\\);return c\\}`);
    const m = js.match(re); if (!m) return null;
    const [todo, fn, T, tope, U, sello, copia, junta, juntar, cola, lista, Y, cuando, tipo, vale, avanza] = m;
    const nuevo = `${fn}(a,b){if(0>=a)return this.${T};a>this.${tope}&&(a=this.${tope});let g=a|0,o=this.${cola}.${lista},q=b?b.${lista}:null,z=this.__p,ol=o.length,ql=q?q.length:0,T=this.${T},Y=this.${Y},E=this.__ec();window.__cero.M.pred++;` +
      `if(!z||z.T!==T||z.Y!==Y||z.E!==E||z.ol!==ol||z.oz!==o[ol-1]||z.o0!==o[0]||z.ql!==ql||z.qz!==(ql?q[ql-1]:null)||z.q0!==(ql?q[0]:null)||g<z.g||z.u!==this.__v){` +
      `window.__cero.M.predRe++;${U}.${sello}++;let l;if(b){this.${junta}.${juntar}(this.${cola},b);l=this.${junta}.${lista}.slice();for(let r=this.${junta}.${lista};0<r.length;)r.pop()}else l=o.slice();` +
      `z=this.__p={T,Y,E,ol,oz:o[ol-1],o0:o[0],ql,qz:ql?q[ql-1]:null,q0:ql?q[0]:null,g:0,d:0,l,u:this.__v,c:T.${copia}()}}` +
      `let c=z.c,l=z.l;for(;z.g<g;){for(;z.d<l.length;){let k=l[z.d];if(k.${cuando}>Y+z.g)break;k.${tipo}.${vale}&&k.apply(c);++z.d}c.${avanza}(1);z.g++}` +
      `${U}.${sello}++;c=c.${copia}();for(let d=z.d;d<l.length;++d){let k=l[d];if(k.${cuando}>Y+g)break;k.${tipo}.${vale}&&k.apply(c)}c.${avanza}(a-g);return c}`;
    js = js.replace(todo, () => nuevo);
    // el número que cambia cada vez que la sala aplica algo sobre su estado de verdad: dos contadores que ya existen
    const ap = js.match(new RegExp(`a\\.${I}==this\\.${Y.replace(/\$/g, "\\$")}&&a\\.${CH}<=this\\.${I}\\?`)); if (!ap) return null;
    js = js.replace(`${fn}(a,b){if(0>=a)return this.${T};a>`, () => `__ec(){return this.${ap[2]}}${fn}(a,b){if(0>=a)return this.${T};a>`);
    // los avisos que llegan sueltos (los pings) se aplican sin pasar por esos contadores
    return unaVez(js, new RegExp(`(\\(a\\)\\{a=${CH}\\.${CH}\\(a\\);a\\.${CH}=0;a\\.${CH}=0;)(a\\.apply\\(this\\.${T.replace(/\$/g, "\\$")}\\))`), "$1this.__v=(this.__v|0)+1;$2") || js;
  }],
  // Haxball ya abierto entra a una sala sin volver a cargar la página: así tarda lo que tarda la conexión y nada más
  ["entrar", "Entrar a las salas sin recargar", (js) =>
    unaVez(js, /(static [\w$]+\(\)\{)(let a=[\w$]+\.v\(\),b=a\.get\("c"\),c=a\.get\("p"\);a\.get\("v"\);null!=b\?null!=c\?)([\w$]+)\.([\w$]+)\(b\):\3\.([\w$]+)\(b\)/,
      "$1window.__cero.entrar=(x,p)=>p?$3.$4(x):$3.$5(x);$2$3.$4(b):$3.$5(b)")],
  ["medidas", "El medidor de FPS y de atraso de las teclas", (js) =>
    unaVez(js, /(var c=window\.performance\.now\(\);let d=\(c-this\.[\w$]+\)\/1E3;)/, "window.__cero.empieza();$1")],
  ["zooms", "Elegir cuánto acerca cada tecla, y usar también el 8 y el 9", (js) => {
    if ((js.match(/1\+\.25\*\((\w)-1\)/g) || []).length === 2) js = js.replace(/1\+\.25\*\((\w)-1\)/g, "window.__cero.zoom($1)"); else return null;
    return js.replace(/case 55:([^;]{1,80}?)\.ia\(7\);break;/g, (t, a) => `${t}case 56:${a}.ia(8);break;case 57:${a}.ia(9);break;`);
  }],
];
function aplicar(js, op = {}) {
  // el archivo viene cortado en renglones de 500 letras, en cualquier lado: en uno solo, los patrones no se cortan al medio
  js = js.replace(/([\w$]?)\r?\n([\w$]?)/g, (t, a, b) => (a && b ? a + " " + b : a + b));
  const hechos = [], apagados = op.apagados || [];
  for (const [nombre, , fn] of PARCHES) {
    if (apagados.includes(nombre)) continue;
    try { const n = fn(js); if (typeof n === "string" && n !== js) { js = n; hechos.push(nombre); } } catch { /* ese no */ }
  }
  return { js: `(${nucleoCero})(${lienzoGL},Object.assign(${JSON.stringify(op.motor || {})},window.__ceroOp||{}));\n${js}`, hechos };
}
module.exports = { aplicar, PARCHES, ES_JUEGO };
