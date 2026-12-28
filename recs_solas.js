// Las recs que se guardan solas: aunque te olvides de tocar Rec, los últimos partidos quedan en Recs\Automaticas.
// Adentro de Haxball corre su mismo grabador, aparte del botón Rec (que sigue igual). Cada 2 segundos la app se lleva lo nuevo
// y lo escribe en el disco: si se corta la luz o se cierra Haxball, la rec llega hasta ahí.
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");

// ---------- adentro de Haxball ----------
const ID = "[\\w$]+";
// Haxball deja un solo oyente para grabar; con esto hay varios (tu Rec y la nuestra) sin pisarse.
function parche(js, encontrarNombres) {
  const m = js.match(new RegExp(`class (${ID})\\{constructor\\(a,b\\)\\{this\\.(${ID})=0;this\\.version=\\s*1;this\\.(${ID})=0;this\\.(${ID})=(${ID})\\.(${ID})\\(1E3\\);this\\.(${ID})=\\5\\.\\6\\(16384\\);` +
    `this\\.version=b;let c=this\\.\\3=a\\.(${ID});this\\.(${ID})=a;a\\.(${ID})\\.${ID}\\(this\\.\\7\\);let d=this;a\\.(${ID})=(function\\(f\\)\\{[^{}]*\\});([^{}]*?)a\\.\\10\\.(${ID})\\((function\\(f\\)\\{[^{}]*\\})\\)\\}` +
    `stop\\(\\)\\{this\\.\\9\\.\\11=null;this\\.\\9\\.\\10\\.\\14\\(null\\);`.replace(/\s+/g, "")));
  if (!m) return null;
  const [todo, clase, cuantas, desde, marcas, , , cuerpo, cuadro, sala, estado, oye, fn1, medio, oyeMarca, fn2] = m;
  const N = encontrarNombres(js); if (!N) return null;
  const e$ = (t) => t.replace(/\$/g, "\\$");
  const version = js.match(new RegExp(`this\\.${ID}=new ${e$(clase)}\\(this\\.(${ID}),(\\d+)\\)`));
  const largo = js.match(new RegExp(`${ID}\\(\\)\\{return new Uint8Array\\(this\\.(${ID})\\.buffer,this\\.\\1\\.byteOffset,this\\.(${ID})\\)\\}`));
  const nombre = js.match(new RegExp(`this\\.(${ID})!=a\\.(${ID})&&\\(this\\.\\1=a\\.\\2,this\\.\\2\\.textContent=a\\.\\2\\)`));
  const equipo = js.match(/\?\w\.[\w$]+\[a\.[\w$]+\.([\w$]+)\]:a\./);
  if (!version || !largo) return null;
  const entrada = new RegExp(`this\\.${e$(version[1])}=a;(?=a\\.${e$(estado)}\\.${ID}=function)`, "g");
  if ((js.match(entrada) || []).length !== 1) return null;
  const golesDe = (cual) => { const v = js.match(new RegExp(`this\\.(${ID})=new ${ID}\\(${ID}\\.get\\("${cual}-score"\\)`)); return v && js.match(new RegExp(`this\\.${e$(v[1])}\\.set\\(${ID}\\.(${ID})\\)`))?.[1]; };
  const R = { ...N, cuantas, desde, marcas, cuerpo, cuadro, estado, vista: largo[1], largo: largo[2], sala: nombre?.[2], numEquipo: equipo?.[1], rojo: golesDe("red"), azul: golesDe("blue"),
    tiempo: js.match(/this\.[\w$]+\.[\w$]+\([\w$]+\.([\w$]+)\|0\),this\.[\w$]+\.set\(/)?.[1] };
  js = js.replace(todo, () => todo.replace(`a.${oye}=${fn1};`, () => `window.__rvOir(a,"${oye}",this,${fn1});`)
    .replace(`a.${estado}.${oyeMarca}(${fn2})`, () => `window.__rvOir(a.${estado},"${oyeMarca}",this,${fn2},1)`)
    .replace(`this.${sala}.${oye}=null;this.${sala}.${estado}.${oyeMarca}(null);`, () => `window.__rvCallar(this.${sala},"${oye}",this);window.__rvCallar(this.${sala}.${estado},"${oyeMarca}",this,1);`));
  js = js.replace(entrada, (x) => `${x}window.__rvRecs&&window.__rvRecs.entrar(a,function(r){return new ${clase}(r,${version[2]})});`);
  return `(${enElJuego})(${JSON.stringify(R)},${version[2]});\n${js}`;
}

function enElJuego(R, version) {
  "use strict";
  if (window.__rvOir) return;
  const oidos = new WeakMap();
  const poner = (o, k, f, metodo) => { if (metodo) o[k](f); else o[k] = f; };
  window.__rvOir = (o, k, quien, f, metodo) => {
    let t = oidos.get(o); if (!t) oidos.set(o, t = {});
    const m = t[k] || (t[k] = new Map()); m.set(quien, f);
    poner(o, k, (x) => { for (const g of [...m.values()]) g(x); }, metodo);
  };
  window.__rvCallar = (o, k, quien, metodo) => { const m = oidos.get(o)?.[k]; m?.delete(quien); if (!m || !m.size) poner(o, k, null, metodo); };

  const MAX = 90 * 60 * 60, QUIETO = 10 * 60 * 1000, base = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let sala = null, crear = null, va = null, listas = [], juego = null, quietoDesde = 0, fallas = 0, n = 0;
  const jugando = () => sala[R.estado][R.juego] || null;
  const quienes = () => (sala[R.estado][R.jugadores] || []).filter((j) => j[R.disco] != null).map((j) => ({ id: j[R.id], nick: String(j[R.nombre] || "").slice(0, 30), eq: j[R.equipo]?.[R.numEquipo] || 0 }));
  const cuadros = (r) => sala[R.cuadro] - r.g[R.desde];
  const terminar = () => { if (!va) return; const r = va; va = null; r.fin = true; r.cuadros = cuadros(r); try { r.g.stop(); } catch { /* quedó lo que ya se sacó */ } listas.push(r); };
  // son otros si queda menos de la mitad de los que estaban jugando
  const otros = (a, b) => { const s = new Set(a.map((x) => x.nick)); return b.filter((x) => s.has(x.nick)).length * 2 < Math.min(a.length, b.length); };
  function mirar() {
    if (!sala || fallas > 3) return;
    try {
      if (window.__rvRecsNo || !window.top.document.body.classList.contains("hb-playing")) { terminar(); if (!window.__rvRecsNo) sala = null; juego = null; return; }
      const g = jugando();
      if (g && g !== juego) {
        juego = g; const son = quienes();
        if (va && son.length && (otros(va.son, son) || cuadros(va) > MAX)) terminar();
        if (!va) va = { id: `${base}-${++n}`, g: crear(sala), son, cuando: Date.now(), partidos: [], mandado: [0, 0] };
        va.partidos.push({ r: 0, a: 0, t: 0 });
      }
      if (!va) return;
      if (!g) { juego = null; quietoDesde = quietoDesde || Date.now(); if (Date.now() - quietoDesde > QUIETO) terminar(); return; }
      quietoDesde = 0;
      const p = va.partidos[va.partidos.length - 1]; p.r = g[R.rojo] | 0; p.a = g[R.azul] | 0; p.t = Math.round(Number(g[R.tiempo]) || 0);
      const son = quienes(); if (son.length >= va.son.length) va.son = son;
    } catch (e) { if (++fallas > 3) { console.warn("River: no se graban más las recs solas", e); try { terminar(); } catch { /* nada */ } } }
  }
  const trozo = (w, desde) => new Uint8Array(w[R.vista].buffer, w[R.vista].byteOffset, w[R.largo]).slice(desde);
  function parte(r) {
    // al frenar, Haxball pega el cuerpo atrás de las marcas: de las marcas va sólo lo suyo
    if (!r.fin) { r.cuadros = cuadros(r); }
    const marcas = trozo(r.g[R.marcas], r.mandado[0]), cuerpo = trozo(r.g[R.cuerpo], r.mandado[1]);
    const suyas = r.fin ? marcas.slice(0, Math.max(0, r.g[R.marcas][R.largo] - r.g[R.cuerpo][R.largo] - r.mandado[0])) : marcas;
    const x = { id: r.id, version, desde: [...r.mandado], marcas: suyas, cuerpo, cuantas: r.g[R.cuantas], cuadros: r.cuadros, fin: !!r.fin,
      cuando: r.cuando, sala: String((sala || r.sala || {})[R.estado]?.[R.sala] || r.nombre || ""), son: r.son, partidos: r.partidos };
    r.nombre = x.sala; r.mandado = [r.mandado[0] + suyas.length, r.mandado[1] + cuerpo.length];
    return x;
  }
  window.__rvRecs = {
    entrar(a, f) { try { terminar(); } catch { /* la sala de antes ya no está */ } sala = a; crear = f; juego = null; quietoDesde = 0; fallas = 0; },
    sacar() { mirar(); try { const s = listas.splice(0).map(parte); if (va) s.push(parte(va)); return s; } catch (e) { fallas++; return []; } },
    mirar,
  };
  setInterval(mirar, 100);
}

// ---------- en la app ----------
const NOMBRE = /^HBReplay-[\w -]+( \(\d+\))?\.hbr2$/;
function armar({ version, cuadros, cuantas }, marcas, cuerpo) {
  const m = Buffer.from(marcas); m.writeUInt16BE(cuantas & 0xffff, 0);
  const cabeza = Buffer.alloc(12); cabeza.write("HBR2", 0, "latin1"); cabeza.writeUInt32BE(version, 4); cabeza.writeUInt32BE(cuadros, 8);
  return Buffer.concat([cabeza, zlib.deflateRawSync(Buffer.concat([m, cuerpo]))]);
}
const DIAS = 30, MINIMO = 45 * 60;  // menos de 45 segundos no es un partido

function crear({ carpeta, cuantas = () => 20, avisar = () => {}, ahora = Date.now }) {
  const dir = () => carpeta(), curso = () => path.join(dir(), "en curso"), vivas = new Map();
  const dos = (n) => String(n).padStart(2, "0");
  const fecha = (t) => { const d = new Date(t); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}h${dos(d.getMinutes())}m`; };
  const de = (id, que) => path.join(curso(), `${id}.${que}`);
  const borrar = (id) => { for (const q of ["marcas", "cuerpo", "json"]) try { fs.unlinkSync(de(id, q)); } catch { /* no estaba */ } };
  const texto = (v, n) => String(v ?? "").slice(0, n);
  const limpia = (x) => ({ version: x.version >>> 0, cuadros: x.cuadros >>> 0, cuantas: x.cuantas >>> 0, cuando: Number(x.cuando) || ahora(), sala: texto(x.sala, 80),
    son: (Array.isArray(x.son) ? x.son : []).slice(0, 40).map((j) => ({ nick: texto(j?.nick, 30), eq: j?.eq === 2 ? 2 : 1 })),
    partidos: (Array.isArray(x.partidos) ? x.partidos : []).slice(-60).map((p) => ({ r: p?.r | 0, a: p?.a | 0, t: p?.t | 0 })) });

  // lo nuevo de una rec, desde el juego. Sólo se agrega si sigue justo donde había quedado.
  function recibir(x) {
    if (!x || !/^[a-z0-9]{5,30}-\d{1,4}$/.test(x.id || "") || !(x.marcas instanceof Uint8Array) || !(x.cuerpo instanceof Uint8Array)) return;
    fs.mkdirSync(curso(), { recursive: true });
    const tam = (q) => { try { return fs.statSync(de(x.id, q)).size; } catch { return 0; } };
    if (tam("marcas") !== x.desde?.[0] || tam("cuerpo") !== x.desde?.[1] || tam("cuerpo") + x.cuerpo.length > 80e6) return;
    if (x.marcas.length) fs.appendFileSync(de(x.id, "marcas"), x.marcas);
    if (x.cuerpo.length) fs.appendFileSync(de(x.id, "cuerpo"), x.cuerpo);
    const info = limpia(x); fs.writeFileSync(de(x.id, "json"), JSON.stringify(info));
    const nueva = !vivas.has(x.id); vivas.set(x.id, { info, visto: ahora() });
    if (x.fin) terminar(x.id); else if (nueva) avisar();
  }
  function escribir(id, info) {
    const base = `HBReplay-${fecha(info.cuando)}`; let nombre = base + ".hbr2";  // el mismo nombre que usa Haxball: el bot saca la fecha de ahí
    for (let n = 2; fs.existsSync(path.join(dir(), nombre)); n++) nombre = `${base} (${n}).hbr2`;
    const ruta = path.join(dir(), nombre);
    fs.writeFileSync(ruta + ".tmp", armar(info, fs.readFileSync(de(id, "marcas")), fs.readFileSync(de(id, "cuerpo")))); fs.renameSync(ruta + ".tmp", ruta);
    const { sala, son, partidos, cuando, cuadros } = info;
    fs.writeFileSync(ruta.replace(/\.hbr2$/, ".json"), JSON.stringify({ sala, son, partidos, cuando, segundos: Math.round(cuadros / 60) }));
    return ruta;
  }
  function terminar(id) {
    vivas.delete(id); let ruta = null;
    try { const info = JSON.parse(fs.readFileSync(de(id, "json"), "utf8")); if (info.cuadros >= MINIMO) ruta = escribir(id, info); borrar(id); }
    catch (e) { console.error("Rec sola:", e.message); if (!fs.existsSync(de(id, "json"))) borrar(id); }
    limpiar(); avisar();
    return ruta;
  }
  // quedan las últimas y nada de hace más de 30 días
  function limpiar() {
    leer().forEach((x, i) => { if (i < cuantas() && ahora() - x.cuando < DIAS * 864e5) return; for (const f of [x.ruta, x.ruta.replace(/\.hbr2$/, ".json")]) try { fs.unlinkSync(f); } catch { /* en uso */ } });
  }
  function leer() {
    let l = []; try { l = fs.readdirSync(dir()).filter((n) => NOMBRE.test(n)); } catch { return []; }
    return l.map((nombre) => { const ruta = path.join(dir(), nombre); let i = {}; try { i = JSON.parse(fs.readFileSync(ruta.replace(/\.hbr2$/, ".json"), "utf8")); } catch { /* sin datos */ }
      return { sala: "", son: [], partidos: [], segundos: 0, ...i, cuando: i.cuando || fs.statSync(ruta).mtimeMs, nombre, ruta }; }).sort((a, b) => b.cuando - a.cuando);
  }
  const rutaDe = (nombre) => (NOMBRE.test(String(nombre)) && fs.existsSync(path.join(dir(), nombre)) ? path.join(dir(), nombre) : null);
  return {
    recibir, limpiar, rutaDe,
    // las que dejaron de llegar (saliste de la sala, se recargó Haxball) se cierran con lo que había
    revisar(ya = false) { for (const [id, v] of [...vivas]) if (ya || ahora() - v.visto > 12000) terminar(id); },
    // al abrir la app: lo que quedó a medias de la vez anterior
    recuperar() { let l = []; try { l = fs.readdirSync(curso()).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)); } catch { /* nada */ } for (const id of l) if (!vivas.has(id)) terminar(id); },
    listar: () => ({ ahora: [...vivas.values()].map(({ info }) => ({ ...info, segundos: Math.round(info.cuadros / 60) })), recs: leer().map(({ ruta, ...x }) => x) }),
    // «Guardar ya»: lo que va del partido, sin cortar la grabación
    ya() { const [id, v] = [...vivas].pop() || []; return id && v.info.cuadros > 60 ? path.basename(escribir(id, v.info)) : null; },
    // la pasa a la carpeta Recs, que no se borra sola
    guardar(nombre) {
      const r = rutaDe(nombre); if (!r) return null;
      const fuera = path.dirname(dir()); let d = path.join(fuera, nombre);
      for (let n = 2; fs.existsSync(d); n++) d = path.join(fuera, nombre.replace(/( \(\d+\))?\.hbr2$/, ` (${n}).hbr2`));
      fs.copyFileSync(r, d); return d;
    },
  };
}
module.exports = { parche, enElJuego, crear, armar };
