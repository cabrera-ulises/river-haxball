// «Entrenador que te conoce»: mira los números de los últimos partidos del club (los que saca River Bot de las recs), te compara
// con los demás que jugaron en cancha y elige qué ejercicios de la rutina te conviene hacer. No inventa: si hay pocos partidos, lo dice.
"use strict";
const sinAdornos = (n) => String(n || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const MINUTOS = 30, PARTIDOS = 3, GENTE = 6;
const n1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
// [ejercicio, cómo se mide, cómo se cuenta]. Todo por cada 10 minutos, para que no importe cuánto jugó cada uno
const COSAS = [
  ["pared", (p) => (p.pas >= 40 ? (100 * p.ok) / p.pas : null), (yo, m) => `Completás ${Math.round(yo)}% de los pases; lo normal en el club es ${Math.round(m)}%.`, "los pases"],
  ["esquina", (p) => (10 * (p.l["con la pared"] || 0)) / p.min, (yo, m) => `Usás la pared ${n1(yo)} veces cada 10 minutos; lo normal en el club es ${n1(m)}.`, "usar la pared"],
  ["rifle", (p) => (10 * (p.l.RF || 0)) / p.min, (yo, m) => `Te salen ${n1(yo)} rifles cada 10 minutos; lo normal en el club es ${n1(m)}.`, "los rifles"],
  ["x1", (p) => (10 * (p.l.cortes || 0)) / p.min, (yo, m) => `Cortás ${n1(yo)} pelotas cada 10 minutos; lo normal en el club es ${n1(m)}.`, "cortar pelotas"],
];
// partidos: los JSON de la página (partidos/<id>.json) → lo de cada jugador, sumado. Al arco no cuenta: se juega a otra cosa
function sumar(partidos) {
  const gente = new Map();
  for (const d of partidos) for (const j of d?.jugadores || []) {
    if (j.q !== 1 || j.gk || !(j.min > 0)) continue;
    const k = sinAdornos(j.n) || j.n, p = gente.get(k) || { n: j.n, pj: 0, min: 0, pas: 0, ok: 0, l: {} };
    p.pj++; p.min += j.min; p.pas += j.pas || 0; p.ok += j.ok || 0;
    for (const x of j.luj || []) { const m = /^(\d+) (.+)$/.exec(x); if (m) p.l[m[2]] = (p.l[m[2]] || 0) + Number(m[1]); }
    gente.set(k, p);
  }
  return gente;
}
function aconsejar(partidos, nick) {
  const gente = sumar(partidos), yo = gente.get(sinAdornos(nick)), otros = [...gente.values()].filter((p) => p !== yo && p.min >= MINUTOS);
  if (!yo || yo.pj < PARTIDOS || yo.min < MINUTOS) return { pocos: true, pj: yo ? yo.pj : 0, faltan: PARTIDOS };
  if (otros.length < GENTE) return { pocos: true, pj: yo.pj, club: true };
  const l = [];
  for (const [id, mide, dice, que] of COSAS) {
    const v = mide(yo), o = otros.map(mide).filter((x) => x != null).sort((a, b) => a - b); if (v == null || o.length < GENTE) continue;
    const m = o.length % 2 ? o[o.length >> 1] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2, puesto = (o.filter((x) => x < v).length + o.filter((x) => x === v).length / 2) / o.length;
    l.push({ id, puesto, floja: puesto < 0.4 && m >= 0.3 && v <= m * 0.9, dice: dice(v, m), que });
  }
  l.sort((a, b) => a.puesto - b.puesto);
  const mejor = l.at(-1);  // floja: bastante menos que lo normal, y en algo que en el club se hace seguido
  return { pj: yo.pj, min: Math.round(yo.min), consejos: l.filter((x) => x.floja).slice(0, 3), fuerte: mejor && mejor.puesto >= 0.6 ? mejor : null };
}
module.exports = { aconsejar, sumar };
