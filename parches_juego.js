// Cambios de River adentro del juego de Haxball (el archivo game-min.js que baja haxball.com).
// Cuando Haxball lo pide, la app lo baja igual, le aplica estos cambios y se lo pasa. Cada cambio busca un patrón del
// código (no nombres fijos, que cambian cuando Haxball se actualiza): si el patrón no está, ese cambio no se aplica y el
// juego carga igual que siempre. Cualquier otro pedido pasa sin tocar. Se apaga en Ajustes → Avanzado.
const ES_JUEGO = /^https:\/\/(www\.|html5\.)?haxball\.com\/[^?#]*\/game-min\.js(\?|$)/;
const ES_PAGINA = /^https:\/\/(www\.)?haxball\.com\/play(\?|$)/;

// [nombre, qué hace (para Ajustes), función que recibe el texto y devuelve el texto cambiado o null si no encontró el patrón]
const { parche: recsSolas } = require("./recs_solas");
const { capaSala, pelotaRiver, encontrarNombres, CAPA_BASE } = require("./capa_sala"), { estadioSala, dibujoEstadio, ESTADIO_BASE } = require("./estadio");

// El motor de Cero (carpeta motor, igual que la de app-cero): la cancha en una sola orden a la placa, la física que no se repite,
// los colores que no se arman de nuevo, entrar a las salas sin recargar y las medidas. Va después de los de River.
const motorCero = require("./motor/parches"), { soloElMarco } = require("./motor/pagina"), { lienzoGL } = require("./motor/lienzo_gl"), { nucleoCero } = require("./motor/nucleo");
const DEL_MOTOR = ["placa", "colores", "prediccion", "entrar", "medidas"];

// cambia un pedazo que tiene que estar una sola vez (si está dos veces o ninguna, no se arriesga)
function unaVez(js, re, por) {
  const todas = js.match(new RegExp(re.source, "g"));
  return todas && todas.length === 1 ? js.replace(re, por) : null;
}

// Jugar siempre del mismo lado: se espeja el dibujo (sin dar vuelta nombres ni camisetas) y se cambian izquierda y derecha
// en lo que se manda. Van las cuatro partes juntas o ninguna: con una sola, las teclas irían al revés de lo que se ve.
function espejar(js, N) {
  const E = "(window.__RC&&window.__RC.espejo())";
  const equipo = js.match(/\?\w\.[\w$]+\[a\.[\w$]+\.([\w$]+)\]:a\./);
  const teclado = js.match(/([\w$]+)\(\)\{let a=0;this\.[\w$]+\.has\("Up"\)[^{}]*a!=this\.([\w$]+)\)\{this\.\2=a;let b=new [\w$]+;b\.input=a;this\.[\w$]+\(b\)\}\}/);
  if (!equipo || !teclado) return null;
  const pasos = [
    [/(this\.([\w$]+)\.)scale\(h,h\)(;this\.\2\.translate\(-this\.)/, `$1scale(${E}?-h:h,h)$3`],
    [/(this\.([\w$]+)\.translate\(a\.[\w$]+\.x,a\.[\w$]+\.y\),this\.\2\.)scale\(b,b\)/, `$1scale(${E}?-b:b,b)`],
    [/(\(a,b,c\)\{)(a\.drawImage\(this\.[\w$]+\.canvas,0,0,160,34,b-40,c-34,80,17\))\}/, `$1if(${E}){a.save();a.translate(2*b,0);a.scale(-1,1);$2;a.restore()}else $2}`],
    [/b\.input=a;this\./, "b.input=window.__RC?window.__RC.entrada(a,this):a;this."],
  ];
  for (const [re, por] of pasos) { js = unaVez(js, re, por); if (!js) return null; }
  Object.assign(N, { numEquipo: equipo[1], mandarTeclas: teclado[1], ultimasTeclas: teclado[2] });
  return js;
}
// Las camisetas: dónde el dibujo del jugador pregunta cuál le toca, y cómo se llaman el ángulo, la letra y los colores
function cambiarCamisetas(js, N) {
  const campos = js.match(/\(a,b\)\{if\(a\.([\w$]+)!=b\.\1\|\|a\.([\w$]+)!=b\.\2\)return!1;a=a\.([\w$]+);b=b\.\3;/);
  if (!campos || !js.includes(`.${campos[1]}/128)`)) return null;
  const re = /let c=([\w$.]+\.v\(\)\?b\.[\w$]+\[a\.([\w$]+)\.([\w$]+)\]:a\.\2\.[\w$]+),/, sitio = js.match(re);
  const nuevo = sitio && unaVez(js, re, "let c=window.__RC?window.__RC.camiseta($1,a.$2.$3):$1,");
  if (nuevo) Object.assign(N, { kitAngulo: campos[1], kitLetra: campos[2], kitColores: campos[3], kitEquipo: sitio[3] });
  return nuevo;
}
// Avisar falseo: hay que saber cuándo una patada mía cuenta de verdad (el sonido de la patada sale justo ahí)
function escucharPatadas(js, N) {
  const patada = js.match(/&&\(null!=this\.[\w$]+\.([\w$]+)&&this\.[\w$]+\.\1\(d\),d\.[\w$]+=!1,/), tecla = js.match(/0==\(d\.([\w$]+)&16\)&&\(d\.[\w$]+=!1\)/);
  if (!patada || !tecla) return null;
  const nuevo = unaVez(js, new RegExp("(\\ba\\." + patada[1].replace(/\$/g, "\\$") + "=function\\()(\\)\\{)"), "$1d$2window.__RC&&window.__RC.pateo(d);");
  if (nuevo) N.teclas = tecla[1];
  return nuevo;
}

const PARCHES = [
  ["zoom89", "Zoom con 8 y 9 (2,75x y 3x), además del 0 al 7 de Haxball", (js) => {
    // en las salas y en el visor de recs: «case 55:<si es tecla de control, al juego; si no> b.ia(7);break;»
    const re = /case 55:([^;]{1,80}?)\.ia\(7\);break;/g;
    if (!re.test(js)) return null;
    return js.replace(/case 55:([^;]{1,80}?)\.ia\(7\);break;/g,
      (todo, antes) => `${todo}case 56:${antes}.ia(8);break;case 57:${antes}.ia(9);break;`);
  }],
  ["zooms", "Elegir cuánto acerca cada tecla del 1 al 9", (js) => {
    // el mismo cálculo está dos veces: en las salas y en el visor de recs
    const re = /1\+\.25\*\((\w)-1\)/g;
    return (js.match(re) || []).length === 2 ? js.replace(re, "(window.__RC?window.__RC.zoom($1):1+.25*($1-1))") : null;
  }],
  ["enlace", "El código de la sala en la que estás (el mismo del botón Link), para Recientes y para Discord", (js) =>
    unaVez(js, /(static [\w$]+\(a,b\)\{)(return""\+[\w$.]+\.location\.origin\+"\/play\?c="\+a\+)/, "$1window.__rvSala={c:\"\"+a,p:!!b};$2")],
  ["recs", "Guarda solas las recs de los últimos partidos, aparte del botón Rec", (js) => recsSolas(js, encontrarNombres)],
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
    js = espejar(js, N) || js;
    // la cámara al goleador: si hay uno, el punto que persigue la cámara es él (se mueve igual de suave y con los mismos topes)
    js = unaVez(js, /((\w)\*=60;1<\2&&\(\2=1\);)(?=(\w)=(\w);\3==\3\?\(\3=(\w),)/, (t, a, e, b, x, y) => `${a}{let q=window.__RC&&window.__RC.camara(this);q&&(${x}=q.x,${y}=q.y)}`) || js;
    js = escucharPatadas(js, N) || js;
    js = cambiarCamisetas(js, N) || js;
    const vr = js.match(/this\.([\w$]+)=new [\w$]+\([\w$]+\.get\("red-score"\)/), va = js.match(/this\.([\w$]+)=new [\w$]+\([\w$]+\.get\("blue-score"\)/), vt = js.match(/this\.[\w$]+\.[\w$]+\([\w$]+\.([\w$]+)\|0\),this\.[\w$]+\.set\(/);
    const golesDe = (v) => v && js.match(new RegExp("this\\." + v[1].replace(/\$/g, "\\$") + "\\.set\\([\\w$]+\\.([\\w$]+)\\)"));
    const gr = golesDe(vr), ga = golesDe(va);
    if (gr && ga && vt) Object.assign(N, { golesRojo: gr[1], golesAzul: ga[1], tiempo: vt[1] });  // para el marcador de los clips
    const exp = js.match(/([\w$]+)\(\)\{return JSON\.stringify\(this\.([\w$]+)\(\)\)\}\2\(\)\{if\(!this\.[\w$]+\)throw/);
    if (exp) N.exportar = exp[1];  // para guardar el mapa de la sala
    return `(${capaSala})(${JSON.stringify(N)},${JSON.stringify(CAPA_BASE)},${pelotaRiver});(${estadioSala})(${JSON.stringify(N)},${JSON.stringify(ESTADIO_BASE)},${dibujoEstadio});\n${js}`;
  }],
];

// `motor`: lo que recibe el núcleo ({gl, ritmo, tope, hz}; con soloMide no cambia nada, sólo mide); sin eso, sólo van los cambios de River
function aplicar(js, activos = () => true, motor = null) {
  const hechos = [];
  if (motor) js = js.replace(/([\w$]?)\r?\n([\w$]?)/g, (t, a, b) => (a && b ? a + " " + b : a + b));  // viene cortado en renglones, en cualquier lado
  for (const [nombre, , fn] of PARCHES) {
    if (!activos(nombre)) continue;
    try { const nuevo = fn(js); if (typeof nuevo === "string" && nuevo !== js) { js = nuevo; hechos.push(nombre); } } catch { /* ese cambio no */ }
  }
  if (motor) {
    for (const [nombre, , fn] of motorCero.PARCHES) {
      if (!(motor.soloMide ? ["medidas"] : DEL_MOTOR).includes(nombre)) continue;
      try { const nuevo = fn(js); if (typeof nuevo === "string" && nuevo !== js) { js = nuevo; hechos.push(nombre); } } catch { /* ese cambio no */ }
    }
    js = `(${nucleoCero})(${lienzoGL},Object.assign(${JSON.stringify(motor)},window.__ceroOp||{}));\n${js}`;
  }
  return { js, hechos };
}

// Instala el intermediario en la sesión del juego. `activo()` dice si están prendidos; `activos(nombre)` cada uno.
function instalar(sesion, { activo = () => true, activos = () => true, avisar = () => {}, motor = () => null, liviana = () => false } = {}) {
  const cache = new Map();
  // si la red falla, el pedido falla como siempre (sin errores sueltos en la consola de la app)
  const pasar = (req) => sesion.fetch(req, { bypassCustomProtocolHandlers: true }).catch(() => Response.error());
  sesion.protocol.handle("https", async (req) => {
    // de la página de Haxball sólo hace falta el marco donde corre el juego: el resto (menú, avisos) no se carga
    if (req.method === "GET" && ES_PAGINA.test(req.url) && liviana()) {
      const r = await pasar(req);
      try { if (!r.ok) return r; const copia = r.clone(), marco = soloElMarco(await r.text()); return marco ? new Response(marco, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }) : copia; } catch { return pasar(req); }
    }
    if (req.method !== "GET" || !ES_JUEGO.test(req.url) || !activo()) return pasar(req);
    try {
      let texto = cache.get(req.url);
      if (!texto) {
        const r = await pasar(req);
        if (!r.ok) return r;
        texto = await r.text();
        cache.set(req.url, texto);
      }
      const { js, hechos } = aplicar(texto, activos, motor());
      avisar(hechos);
      return new Response(js, { status: 200, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" } });
    } catch {
      return pasar(req); // si algo falla, el juego original
    }
  });
}

module.exports = { aplicar, instalar, PARCHES, ES_JUEGO };
