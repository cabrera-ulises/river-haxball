// «Ensayar al rival»: con los números públicos de los partidos que ya jugamos contra ellos (partidos/<id>.json), en qué se apartan de los
// demás rivales, y cómo se le dice eso a la IA. Sólo usa lo que, medido en partidos simulados, cambia de verdad cómo juega:
// por qué costado define (costado + formación corrida), desde dónde patea (menteTiro, valLejos) y si la toca o la lleva (tenerla, techo).
"use strict";
const MIN_TIROS = 8, MIN_OTROS = 6;
const medio = (l) => { const s = l.filter((x) => Number.isFinite(x)).sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const cuantos = (modo, d) => { const n = Number(/^x(\d)$/.exec(modo || "")?.[1]); if (n) return n; const j = (d.jugadores || []).filter((x) => x.q === 0).reduce((s, x) => s + (x.min || 0), 0) / Math.max(1, (d.dur || 0) / 60); return Math.round(j) || 5; };
// lo del rival en uno o varios partidos, sumado. l: [{ d: el json del partido, modo }]
function sumar(l) {
  const t = { seg: 0, tiros: [], pas: 0, ok: 0, pos: [], gente: new Map() };
  for (const { d } of l) {
    t.seg += d.dur || 0; t.pas += d.rival?.pas || 0; t.ok += d.rival?.ok || 0; if (d.rival?.pos) t.pos.push(d.rival.pos);
    for (const x of d.tiros || []) if (x.q === 0 && Number.isFinite(x.y)) t.tiros.push(x);
    for (const x of d.jugadores || []) if (x.q === 0 && x.min >= 1) { const g = t.gente.get(x.n) || { n: x.n, min: 0, g: 0, a: 0, rem: 0, gk: 0, pas: 0 }; g.min += x.min; g.g += x.g || 0; g.a += x.a || 0; g.rem += x.rem || 0; g.pas += x.pas || 0; g.gk += x.gk ? x.min : 0; t.gente.set(x.n, g); }
  }
  const n = t.tiros.length, izq = t.tiros.filter((x) => x.y < 0.36).length, der = t.tiros.filter((x) => x.y > 0.64).length;
  return { ...t, n, izq: n ? izq / n : 0, der: n ? der / n : 0, lejos: n ? t.tiros.reduce((s, x) => s + (x.d || 0), 0) / n : null, pases: t.seg ? (60 * t.pas) / t.seg : null };
}
const pc = (v) => Math.round(100 * v) + "%", n1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
const tope = (v, a, b) => Math.min(b, Math.max(a, v));
function estilo(suyos, otros) {
  if (!suyos.length) return null;
  const s = sumar(suyos), base = otros.map((x) => sumar([x])), hay = otros.length >= MIN_OTROS, params = {}, frases = []; let lado = 0;
  if (s.n >= MIN_TIROS) {
    const dif = s.izq - s.der;  // tiene que ser más que lo que da la suerte con esa cantidad de tiros
    if (Math.abs(dif) * s.n >= Math.sqrt((s.izq + s.der) * s.n) && Math.abs(dif) >= 0.12) { const f = tope(Math.abs(dif) / 0.35, 0.5, 1); lado = Math.sign(dif) * f; params.costado = 3 * lado; frases.push(`Definen más por su ${dif > 0 ? "izquierda" : "derecha"}: ${pc(Math.max(s.izq, s.der))} de los tiros, contra ${pc(Math.min(s.izq, s.der))} del otro lado.`); }
    const m = hay ? medio(base.filter((x) => x.n >= 5).map((x) => x.lejos)) : null, D = Math.max(1.5, 8 / Math.sqrt(s.n));
    if (m != null && s.lejos - m >= D) { Object.assign(params, { menteTiro: -25, valLejos: 0.7 }); frases.push(`Patean de lejos: ${n1(s.lejos)} m de promedio; lo normal es ${n1(m)}.`); }
    else if (m != null && m - s.lejos >= D) { Object.assign(params, { menteTiro: 15, valLejos: 0.27 }); frases.push(`Buscan entrar: patean a ${n1(s.lejos)} m de promedio; lo normal es ${n1(m)}.`); }
  }
  // los pases dependen de cuántos juegan: se compara con partidos de la misma cantidad
  const de = suyos[0], N = cuantos(de.modo, de.d), iguales = otros.filter((x) => cuantos(x.modo, x.d) === N).map((x) => sumar([x]).pases), mp = iguales.length >= MIN_OTROS ? medio(iguales) : null, mios = sumar(suyos.filter((x) => cuantos(x.modo, x.d) === N)).pases;
  if (mp && mios >= mp * 1.2) { Object.assign(params, { tenerla: 0.15, regala: 0.5 }); frases.push(`La tocan mucho: ${Math.round(mios)} pases por minuto; lo normal es ${Math.round(mp)}.`); }
  else if (mp && mios <= mp * 0.8) { params.techo = 0.6; frases.push(`Pasan poco y la llevan: ${Math.round(mios)} pases por minuto; lo normal es ${Math.round(mp)}.`); }
  const gente = [...s.gente.values()].sort((a, b) => b.min - a.min), def = [...gente].sort((a, b) => b.g - a.g || b.rem - a.rem)[0];
  if (def && def.rem) frases.push(`El que define es ${def.n}: ${def.g ? `${def.g} ${def.g === 1 ? "gol" : "goles"} y ` : ""}${def.rem} ${def.rem === 1 ? "tiro" : "tiros"}.`);
  return { n: tope(N, 3, 7), pj: suyos.length, tiros: s.n, params, lado, frases, distinto: Object.keys(params).length > 0, gente: equipo(gente, tope(N, 3, 7)) };
}
// los que más jugaron: el que más atajó, al arco; de los demás, el que más goles hace y más patea va adelante
function equipo(gente, n) {
  const l = gente.slice(0, n), arq = [...gente].sort((a, b) => b.gk - a.gk)[0], hay = arq && arq.gk > 0, r = (hay ? [arq, ...l.filter((x) => x !== arq)] : l).slice(0, n);
  const van = hay ? r.slice(1) : r; van.sort((a, b) => b.g - a.g || b.rem - a.rem);
  return { arq: hay ? arq.n : null, campo: van.map((x) => x.n) };
}
module.exports = { estilo, sumar, equipo };
