// Los escudos de los clubes. Salen de dos lados: los que cargaste en esta PC (mandan) y los que publica la página del club
// (img/escudos/lista.json). El nombre del archivo dice de quién es: «palmeiras.png», «Potrero Street.webp».
// Si un club no tiene, la app dibuja uno provisorio con sus iniciales.
"use strict";
const fs = require("fs"), path = require("path");
const TIPOS = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".gif": "image/gif" };
const MAXIMO = 3 * 1024 * 1024;

// palabras que van y vienen en el nombre de un club de Haxball: «Levite Hc» y «levite» son el mismo
const SOBRAN = new Set(["fc", "hc", "cf", "sc", "ac", "cd", "ca", "club", "haxball", "hax", "esports", "e-sports", "team", "de", "del", "el", "la", "los", "las", "the", "escudo", "logo"]);
function llave(nombre) {
  const limpio = String(nombre || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const queda = limpio.filter((p) => !SOBRAN.has(p));
  return (queda.length ? queda : limpio).join("");
}
function iniciales(nombre) {
  const p = String(nombre || "").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean), q = p.filter((x) => !SOBRAN.has(x.toLowerCase()));
  const l = (q.length ? q : p).filter((x, i, t) => t.length === 1 || !/^\d+$/.test(x));
  if (!l.length) return "?";
  return (l.length === 1 ? l[0].slice(0, /^[A-Z]{4}$/.test(l[0]) ? 4 : 3) : l.slice(0, 3).map((x) => x[0]).join("")).toUpperCase();
}
// una imagen de verdad, no un archivo cualquiera con la extensión cambiada
function esImagen(b, ext) {
  const t = b.subarray(0, 16).toString("latin1");
  if (ext === ".svg") return /<svg[\s>]/i.test(b.subarray(0, 4000).toString("utf8"));
  return t.startsWith("\x89PNG") || t.startsWith("\xff\xd8\xff") || t.startsWith("GIF8") || (t.startsWith("RIFF") && t.slice(8, 12) === "WEBP");
}

function crear({ carpeta, pagina, bajar = fetch }) {
  const mios = path.join(carpeta, "mios"), club = path.join(carpeta, "club");
  const leerCarpeta = (dir) => {
    const m = new Map();
    let lista = []; try { lista = fs.readdirSync(dir); } catch { /* todavía no hay */ }
    for (const a of lista) { const ext = path.extname(a).toLowerCase(), k = TIPOS[ext] && llave(path.basename(a, path.extname(a))); if (k) m.set(k, { ruta: path.join(dir, a), nombre: path.basename(a, path.extname(a)), ext }); }
    return m;
  };
  let memoria = null; const url = new Map();
  const todos = () => (memoria ||= { mios: leerCarpeta(mios), club: leerCarpeta(club) });
  const comoUrl = (x) => { if (!url.has(x.ruta)) { try { url.set(x.ruta, `data:${TIPOS[x.ext]};base64,${fs.readFileSync(x.ruta).toString("base64")}`); } catch { return null; } } return url.get(x.ruta); };
  const olvidar = () => { memoria = null; url.clear(); };
  function de(nombre) {
    const k = llave(nombre), t = todos(); if (!k) return null;
    const x = t.mios.get(k) || t.club.get(k);
    return x ? { url: comoUrl(x), mio: t.mios.has(k) } : null;
  }
  return {
    de,
    // para la pantalla: cada club pedido con su escudo o sus iniciales, más los que cargaste vos
    lista(nombres = []) {
      const out = new Map();
      for (const n of nombres) { const k = llave(n); if (k && !out.has(k)) out.set(k, { nombre: n, iniciales: iniciales(n), ...(de(n) || { url: null, mio: false }) }); }
      for (const [k, x] of [...todos().mios, ...todos().club]) if (!out.has(k)) out.set(k, { nombre: x.nombre, iniciales: iniciales(x.nombre), ...de(x.nombre) });
      return [...out.values()];
    },
    guardar(archivos) {  // [{nombre: "palmeiras.png", bytes}] → qué entró y qué no
      const si = [], no = [];
      for (const { nombre, bytes } of archivos || []) {
        const ext = path.extname(String(nombre || "")).toLowerCase(), base = path.basename(String(nombre || ""), path.extname(String(nombre || ""))).replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").trim().slice(0, 60), b = Buffer.from(bytes || []);
        if (!TIPOS[ext] || !llave(base)) { no.push({ nombre, motivo: "no es una imagen" }); continue; }
        if (b.length > MAXIMO) { no.push({ nombre, motivo: "pesa más de 3 MB" }); continue; }
        if (!esImagen(b, ext)) { no.push({ nombre, motivo: "no se puede abrir como imagen" }); continue; }
        fs.mkdirSync(mios, { recursive: true });
        const antes = todos().mios.get(llave(base)); if (antes) try { fs.unlinkSync(antes.ruta); } catch { /* ya no estaba */ }
        fs.writeFileSync(path.join(mios, base + ext), b); olvidar(); si.push(base);
      }
      return { si, no };
    },
    borrar(nombre) { const x = todos().mios.get(llave(nombre)); if (!x) return false; fs.unlinkSync(x.ruta); olvidar(); return true; },
    // los de la página: sólo baja los que cambiaron
    async traer() {
      try {
        const r = await bajar(`${pagina}/img/escudos/lista.json`, { cache: "no-store" }); if (!r.ok) return false;
        const lista = (await r.json()).filter((x) => x && /^[\w .()-]{1,80}\.(png|webp|jpe?g|svg|gif)$/i.test(x.archivo || "")).slice(0, 400);
        fs.mkdirSync(club, { recursive: true }); let cambio = false;
        for (const x of lista) {
          const destino = path.join(club, x.archivo);
          let peso = -1; try { peso = fs.statSync(destino).size; } catch { /* no lo tenía */ }
          if (peso === x.bytes) continue;
          const g = await bajar(`${pagina}/img/escudos/${encodeURIComponent(x.archivo)}`); if (!g.ok) continue;
          const b = Buffer.from(await g.arrayBuffer());
          if (b.length <= MAXIMO && esImagen(b, path.extname(x.archivo).toLowerCase())) { fs.writeFileSync(destino, b); cambio = true; }
        }
        const van = new Set(lista.map((x) => x.archivo));
        for (const a of fs.readdirSync(club)) if (!van.has(a)) { fs.unlinkSync(path.join(club, a)); cambio = true; }
        if (cambio) olvidar();
        return cambio;
      } catch { return false; }  // sin internet: quedan los de antes
    },
  };
}
module.exports = { crear, llave, iniciales, TIPOS };
