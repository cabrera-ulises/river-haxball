// Amigos del club: quién está jugando y en qué sala, sólo entre los del Discord de River Camp (el servidor es _worker.js de la página).
// Cada uno elige qué mostrar: nada, que está jugando, o también su sala para que entren. De fábrica, nada.
// El pase del servidor va en su propio archivo (amigos.json, cifrado por Windows), aparte de los ajustes: no llega al juego ni se exporta.
"use strict";
const fs = require("fs");
const NIVELES = ["no", "jugando", "sala"], CADA = 150000, MINIMO = 8000;

// ¿Estás jugando el partido que tiene programado el club? Sólo si sos del rojo o del azul, a la hora del partido y en una sala que se llama
// como el rival o como nosotros: el marcador de otra sala no va a la página. → { partido, gf, gc } o null
const palabras = (t) => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function partidoEnVivo(p, proximos, ahora = Date.now()) {
  if (!p?.enSala || !["rojo", "azul"].includes(p.equipo) || !Number.isInteger(p.rojo) || !Number.isInteger(p.azul)) return null;
  const sala = ` ${palabras(p.nombre)} `, x = (proximos || []).find((q) => ahora >= q.ts * 1000 - 5 * 60000 && ahora <= q.ts * 1000 + 75 * 60000); if (!x) return null;
  const rival = palabras(x.rival); if (!/ (river|carp|rc) | river ?camp/.test(sala) && !(rival.length >= 3 && sala.includes(rival))) return null;
  const mio = p.equipo === "rojo"; return { partido: x.ts, gf: mio ? p.rojo : p.azul, gc: mio ? p.azul : p.rojo };
}

function crearAmigos({ archivo, servidor, cifrar = null, pedir = fetch, situacion, enVivo = () => null, alCambiar = () => {} }) {
  let datos = { pase: "", id: "", nombre: "", vence: 0, mostrar: "no" }, reloj = null, proximo = null, ultimo = 0, publicado = "", cola = Promise.resolve();
  try {
    const g = JSON.parse(fs.readFileSync(archivo, "utf8"));
    const pase = g.cifrado ? (cifrar ? cifrar.abrir(g.pase) : "") : g.pase;
    if (typeof pase === "string" && pase && g.vence > Date.now()) datos = { pase, id: String(g.id || ""), nombre: String(g.nombre || ""), vence: Number(g.vence), mostrar: NIVELES.includes(g.mostrar) ? g.mostrar : "no" };
  } catch { /* no está conectado */ }
  const guardar = () => { try { fs.writeFileSync(archivo, JSON.stringify(cifrar ? { ...datos, pase: cifrar.cerrar(datos.pase), cifrado: true } : datos)); } catch { /* se pierde al cerrar */ } };
  const estado = () => ({ conectado: !!datos.pase, id: datos.id, nombre: datos.nombre, mostrar: datos.mostrar });
  function olvidar() { datos = { pase: "", id: "", nombre: "", vence: 0, mostrar: "no" }; publicado = ""; parar(); try { fs.unlinkSync(archivo); } catch { /* no estaba */ } alCambiar(estado()); }
  async function hablar(metodo, ruta, cuerpo) {
    const pase = datos.pase;
    const r = await pedir(`${servidor}/api/amigos${ruta}`, { method: metodo, cache: "no-store", signal: AbortSignal.timeout(12000),
      headers: { ...(pase ? { Authorization: `Bearer ${pase}` } : {}), "Content-Type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && pase && pase === datos.pase && ruta !== "/entrar") olvidar();  // venció
    return { ok: r.ok, ...d };
  }
  const SIN_RED = { ok: false, error: "No pude hablar con la página del club. Probá en un rato." };
  function loMio() {
    const s = situacion();
    return datos.mostrar === "sala" && s.estado === "sala" && s.codigo && !s.conClave ? { estado: "sala", codigo: s.codigo, sala: s.nombre || "" } : { estado: s.estado };
  }
  // de a uno y en orden: que un «ya no estoy» no llegue antes que el «estoy» anterior
  const enCola = (fn) => (cola = cola.then(fn, fn));
  const publicar = () => enCola(async () => {
    if (!datos.pase || datos.mostrar === "no") return;
    const x = loMio(), firma = JSON.stringify(x);
    if (firma === publicado && Date.now() - ultimo < CADA - 5000) return;
    ultimo = Date.now();
    try { if ((await hablar("PUT", "/yo", x)).ok) publicado = firma; } catch { /* sin internet: en la próxima */ }
  });
  function cambio() {  // entró, salió o cambió de sala
    if (!datos.pase || datos.mostrar === "no") return;
    clearTimeout(proximo); proximo = setTimeout(publicar, Math.max(1500, ultimo + MINIMO - Date.now()));
  }
  // el marcador del partido del club, para la portada de la página. No dice de quién viene, y sólo sale si elegiste mostrarte
  const marcador = () => enCola(async () => { const x = datos.pase && datos.mostrar !== "no" ? enVivo() : null; if (x) try { await hablar("PUT", "/vivo", x); } catch { /* en la próxima */ } });
  function parar() { clearInterval(reloj); clearTimeout(proximo); reloj = null; }
  function arrancar() { parar(); if (datos.pase && datos.mostrar !== "no") { reloj = setInterval(() => { publicar(); marcador(); }, CADA); publicar(); } }
  const borrarme = () => enCola(async () => { publicado = ""; if (datos.pase) try { await hablar("DELETE", "/yo"); } catch { /* vence solo a los 6 minutos */ } });
  return {
    estado, cambio, arrancar, marcador,
    async entrar(llave) {
      let r; try { r = await hablar("POST", "/entrar", { llave }); } catch { return SIN_RED; }
      if (!r.ok || !r.pase) return { ok: false, error: r.error || "No pude conectarte." };
      datos = { pase: r.pase, id: String(r.id), nombre: String(r.nombre), vence: Number(r.vence), mostrar: "no" }; guardar(); alCambiar(estado());
      return { ok: true };
    },
    async mostrar(nivel) {
      if (!NIVELES.includes(nivel) || !datos.pase) return estado();
      datos.mostrar = nivel; guardar(); parar(); publicado = "";
      if (nivel === "no") await borrarme(); else arrancar();
      return estado();
    },
    async lista() { if (!datos.pase) return { ok: false }; try { const r = await hablar("GET", ""); return r.ok ? { ok: true, amigos: r.amigos || [] } : r; } catch { return SIN_RED; } },
    async salir() { await borrarme(); olvidar(); return estado(); },
    async cerrar() { parar(); if (datos.pase && datos.mostrar !== "no") await borrarme(); },
  };
}
module.exports = { crearAmigos, partidoEnVivo };
