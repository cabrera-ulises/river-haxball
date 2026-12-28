// EL ARMAZÓN: la barra con cuatro pantallas, Ajustes en seis temas con la cancha a la vista, y la pantalla Partidos.
// Va después de noche.js. No saca ninguna opción: junta las de siempre en menos lugares.
"use strict";
(() => {
  // ---------- Ajustes en seis temas (cada uno, con las secciones de siempre como pestañas) ----------
  const GRUPOS = [
    ["Cancha", ["cancha", "camisetas", "mapas"]], ["Juego", ["juego", "rendimiento", "clips"]], ["Teclas", ["controles", "teclas"]],
    ["Sonido y chat", ["sonido", "chat"]], ["Cuenta", ["discord"]], ["La app", ["general", "avanzado"]],
  ];
  const NOMBRES = { cancha: "Lo que se ve", juego: "Vista y extrapolación", controles: "Las de jugar", teclas: "Atajos y macros", general: "Aspecto y avisos", discord: "Discord" };
  for (const [k, n] of Object.entries(NOMBRES)) { const b = document.querySelector(`.cats [data-ir="${k}"]`), t = [...b.childNodes].find((x) => x.nodeType === 3 && x.textContent.trim()); if (t) t.textContent = n; }
  document.querySelectorAll(".de-cat").forEach((t) => { const k = t.closest(".cat")?.dataset.cat || t.dataset.cat, g = GRUPOS.find(([, c]) => c.includes(k)); if (g) t.textContent = `${g[0]}: ${document.querySelector(`.cats [data-ir="${k}"]`).textContent.toLowerCase()}`; });
  const ajustes = document.querySelector(".ajustes"), cats = document.querySelector(".cats"), nav = document.createElement("div");
  cats.setAttribute("aria-orientation", "horizontal"); cats.setAttribute("aria-label", "Secciones del tema");
  nav.className = "grupos"; nav.setAttribute("role", "tablist"); nav.setAttribute("aria-orientation", "vertical"); nav.setAttribute("aria-label", "Temas de ajustes");
  const ultima = {};  // por tema, la pestaña en la que estabas
  for (const [nombre, claves] of GRUPOS) { const b = document.createElement("button"); b.textContent = nombre; b.setAttribute("role", "tab"); b.dataset.grupo = claves[0]; b.onclick = () => document.querySelector(`.cats [data-ir="${ultima[nombre] || claves[0]}"]`).click(); nav.append(b); }
  ajustes.prepend(nav);
  const perfiles = document.createElement("button"); perfiles.textContent = "Perfiles"; perfiles.onclick = () => abrir("perfiles"); cats.append(perfiles);
  const vista = document.createElement("aside"); vista.className = "vista-cancha"; vista.setAttribute("aria-label", "Cómo se ve la cancha");
  vista.innerHTML = '<canvas id="vistaLienzo" role="img" aria-label="La cancha con tus ajustes"></canvas><div class="elegir" role="group" aria-label="Piso"><button class="chip" data-piso="cemento">Cemento</button><button class="chip" data-piso="pasto">Pasto</button></div><p class="nota">Así se ve en la sala. Cambiá algo y mirá.</p>';
  ajustes.append(vista);
  function pintarGrupo() {
    const k = catAjustes, g = GRUPOS.find(([, c]) => c.includes(k)) || GRUPOS[5]; ultima[g[0]] = k;
    nav.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.grupo === g[1][0])));
    cats.querySelectorAll("button").forEach((b) => b.classList.toggle("otro-grupo", b === perfiles ? g[0] !== "Cuenta" : b.id === "catBot" ? g[0] !== "La app" : !g[1].includes(b.dataset.ir)));
    cats.classList.toggle("uno", cats.querySelectorAll("button:not(.otro-grupo):not([hidden])").length < 2);
    ajustes.classList.toggle("con-vista", k === "cancha" || k === "camisetas");
    $("panelSub").textContent = document.querySelector(`.cat[data-cat="${k}"]`).dataset.sub;
    verVista();
  }
  const irDeAntes = irCat;
  irCat = function (k) { irDeAntes(k); pintarGrupo(); };  // también la usan el buscador y los avisos
  catAjustes = "cancha";
  // Ctrl con flechas no: las pestañas se recorren con las flechas, como cualquier lista de pestañas
  for (const lista of [nav, cats]) lista.addEventListener("keydown", (e) => {
    const paso = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!paso) return;
    const b = [...lista.querySelectorAll("button:not(.otro-grupo):not([hidden])")], i = b.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); e.stopPropagation(); const s = b[(i + paso + b.length) % b.length]; s.focus(); if (s.dataset.ir || s.dataset.grupo) s.click();
  });

  // ---------- la cancha de Ajustes: los colores, las medidas y las texturas de Haxball, con lo que tenés puesto ----------
  const lienzo = $("vistaLienzo"), texturas = {}; let piso = "cemento", vistaAnda = false;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  river.texturas?.().then(async (t) => { for (const [k, u] of Object.entries(t || {})) { const i = new Image(); i.src = u; try { await i.decode(); texturas[k] = i; } catch { /* queda el color liso */ } } if (quieto) dibujarVista(1500); }).catch(() => {});
  const pintarPiso = () => vista.querySelectorAll("[data-piso]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.piso === piso)));
  vista.querySelectorAll("[data-piso]").forEach((b) => (b.onclick = () => { piso = b.dataset.piso; pintarPiso(); if (quieto) dibujarVista(1500); })); pintarPiso();
  const seVe = () => abierta === "ajustes" && ajustes.classList.contains("con-vista") && !document.hidden;
  function verVista() { if (!seVe()) return; if (quieto) return dibujarVista(1500); if (!vistaAnda) { vistaAnda = true; requestAnimationFrame(pasoVista); } }
  function pasoVista(t) { if (!seVe()) { vistaAnda = false; return; } dibujarVista(t); requestAnimationFrame(pasoVista); }
  document.addEventListener("visibilitychange", verVista);
  const suave = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, mez = (a, b, k) => a + (b - a) * k;
  const discos = new Map();
  function disco(kit, letra) {  // el jugador, con el mismo dibujo que la app le pone encima a Haxball
    const id = JSON.stringify(kit) + letra; if (!discos.has(id)) { if (discos.size > 60) discos.clear(); const c = document.createElement("canvas"); c.width = c.height = 128; Camisetas.dibujar(c.getContext("2d"), kit, 128, letra); discos.set(id, c); } return discos.get(id);
  }
  function dibujarVista(t) {
    if (!lienzo.clientWidth) return;
    const r = Math.min(devicePixelRatio || 1, 2), W = Math.round(lienzo.clientWidth * r), H = Math.round(lienzo.clientHeight * r);
    if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
    const g = lienzo.getContext("2d"), v = capaDe(), T = (t / 1000) % 6, E = Math.max(W / 480, H / 330), kits = Camisetas.limpiar(aj.camisetas);
    const rojo = kits.para === "no" ? { a: 0, t: "#ffffff", c: ["#e56e56"] } : kits.rojo, azul = kits.para === "no" ? { a: 0, t: "#ffffff", c: ["#5689e5"] } : kits.azul;
    const yo = [mez(-60, 90, suave(T / 2)) + mez(0, -150, suave((T - 3.6) / 2.4)), mez(70, 20, suave(T / 2)) + mez(0, 50, suave((T - 3.6) / 2.4))];
    const pel = (q) => q < 2 ? [mez(-37, 115, suave(q / 2)), mez(68, 16, suave(q / 2))] : q < 3.4 ? [mez(115, 225, 1 - (1 - (q - 2) / 1.4) ** 2), mez(16, -78, 1 - (1 - (q - 2) / 1.4) ** 2)] : [mez(225, -37, suave((q - 3.6) / 2.4)), mez(-78, 68, suave((q - 3.6) / 2.4))];
    const b = pel(T), cam = [yo[0] * 0.6 + 40, yo[1] * 0.35], cem = piso === "cemento";
    const fondo = (img, color) => { if (!img) return color; const p = g.createPattern(img, "repeat"); p.setTransform(new DOMMatrix().scale(0.5)); return p; };  // Haxball las dibuja a la mitad… del zoom 2x
    const base = () => g.setTransform(E, 0, 0, E, W / 2 - cam[0] * E, H / 2 - cam[1] * E);
    base(); g.imageSmoothingEnabled = false;
    g.fillStyle = cem ? fondo(texturas.concrete2, "#575757") : "#718c5a"; g.fillRect(cam[0] - 500, cam[1] - 400, 1000, 800);
    g.fillStyle = cem ? fondo(texturas.concrete, "#6d6d6d") : fondo(texturas.grass, "#718c5a"); g.fillRect(-370, -170, 740, 340);
    g.imageSmoothingEnabled = true; g.lineWidth = 3; g.strokeStyle = cem ? "#e9cc6e" : "#c7e6bd"; g.strokeRect(-370, -170, 740, 340);
    g.beginPath(); if (cem) g.setLineDash([15, 15]); g.moveTo(0, -170); g.lineTo(0, 170); g.stroke(); g.setLineDash([]);
    if (cem) { g.beginPath(); g.strokeStyle = "#85acf3"; g.arc(0, 0, 75, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.strokeStyle = "#e18977"; g.arc(0, 0, 75, Math.PI / 2, -Math.PI / 2); g.stroke(); } else { g.beginPath(); g.arc(0, 0, 75, 0, 7); g.stroke(); }
    const redondo = (x, y, R, c, borde = "#000") => { g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = borde; g.stroke(); };
    for (const y of [-64, 64]) redondo(370, y, 8, "#ccccff");
    if (v.estela) for (let i = 16; i > 0; i--) { const p = pel(Math.max(0, T - i * 0.03)); g.globalAlpha = 0.3 * (1 - i / 17); g.fillStyle = "#fff"; g.beginPath(); g.arc(p[0], p[1], 9 * (1 - i / 20), 0, 7); g.fill(); } g.globalAlpha = 1;
    const w = Math.sin(t / 700) * 8, p = (aj.perfiles || []).find((x) => x.id === aj.perfilActivo);
    const J = [[yo[0], yo[1], rojo, [...(p?.avatar || "9")].slice(0, 2).join(""), ""], [-55, -70 + w, rojo, "5", "tebam"], [212 + w, -100, rojo, "7", "Pereyra"], [165, 52 - w, azul, "2", "rival"], [262, -20 + w, azul, "10", "rival"], [20 - w, -10, azul, "8", "rival"]];
    if (v.halo) { g.beginPath(); g.arc(yo[0], yo[1], v.haloTam, 0, 7); g.globalAlpha = 0.75; g.strokeStyle = v.haloColor; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; }
    else { g.beginPath(); g.arc(yo[0], yo[1], 25, 0, 7); g.globalAlpha = 0.3; g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
    const patea = T > 1.95 && T < 2.2; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = '14px "Segoe UI",Arial,sans-serif';
    J.forEach((j, i) => { g.drawImage(disco(j[2], j[3]), j[0] - 16.5, j[1] - 16.5, 33, 33); if (!i && patea) { g.beginPath(); g.arc(j[0], j[1], 15, 0, 7); g.lineWidth = 2; g.strokeStyle = v.falseo ? "#ff3030" : "#fff"; g.stroke(); } g.fillStyle = "#fff"; if (j[4]) g.fillText(j[4], j[0], j[1] + 31); });
    if (v.toque === "aro" || v.toque === "ambos") { g.beginPath(); g.arc(b[0], b[1], 14, 0, 7); g.lineWidth = 3; g.strokeStyle = rojo.c[Math.min(1, rojo.c.length - 1)]; g.stroke(); }
    redondo(b[0], b[1], 10, "#fff");
    g.setTransform(r, 0, 0, r, 0, 0); const w2 = W / r, h2 = H / r;
    const lugar = (d, an, al) => { const [y, x] = String(d).split("-"); return [x === "izq" ? 10 : x === "der" ? w2 - an - 10 : (w2 - an) / 2, y === "abajo" ? h2 - al - 10 : 10]; };
    if (v.toque === "cartel" || v.toque === "ambos") { const [x, y] = lugar(v.toquePos, 130, 26); g.fillStyle = "rgba(16,16,18,.82)"; g.beginPath(); g.roundRect(x, y, 130, 26, 6); g.fill(); g.fillStyle = "#fff"; g.font = '600 13px "Segoe UI",sans-serif'; g.fillText(`Último: ${p?.nombre || "vos"}`.slice(0, 20), x + 65, y + 18); }
    if (v.mini) {
      const an = Math.min(w2 * 0.6, v.miniTam * 0.72), al = an / 2, [x, y] = lugar(v.miniPos, an, al), z = (an - 16) / 740 * v.miniZoom;
      g.save(); g.globalAlpha = v.miniOpacidad; g.fillStyle = "#17181a"; g.beginPath(); g.roundRect(x, y, an, al, 6); g.fill(); g.clip(); g.translate(x + an / 2, y + al / 2); if (v.miniZoom > 1) g.translate(-b[0] * z, -b[1] * z);
      g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1; g.strokeRect(-370 * z, -170 * z, 740 * z, 340 * z); g.beginPath(); g.moveTo(0, -170 * z); g.lineTo(0, 170 * z); g.stroke();
      J.forEach((j, i) => { g.fillStyle = i ? j[2].c[0] : "#fff"; g.beginPath(); g.arc(j[0] * z, j[1] * z, 3.2, 0, 7); g.fill(); }); g.fillStyle = "#ffd34d"; g.beginPath(); g.arc(b[0] * z, b[1] * z, 2.4, 0, 7); g.fill(); g.restore();
    }
  }

  // ---------- Salas: dos columnas ----------
  const sj = document.querySelector('[data-seccion="jugar"]'), izq = document.createElement("div"), der = document.createElement("div");
  izq.className = "sj-lista"; der.className = "sj-lado"; sj.dataset.titulo = "Salas"; sj.dataset.sub = "Elegí una de la lista o pegá el link.";
  const hijos = [...sj.children], titulo = (t) => hijos.find((h) => h.tagName === "H3" && h.textContent.trim() === t), arriba = document.createElement("div"); arriba.className = "sj-arriba";
  const crearBtn = document.createElement("button"); crearBtn.className = "btn"; crearBtn.textContent = "Crear sala"; crearBtn.onclick = () => abrir("sala");
  $("verSalas").lastChild.textContent = "La lista de Haxball"; arriba.append($("formSala"), crearBtn, $("verSalas"));
  titulo("Todas las salas").remove();
  izq.append(arriba, sj.querySelector(".filtros-salas"), $("paisesSalas"), $("tablaSalas"));
  der.append($("proximo"), titulo("Amigos del club"), $("amigos"), $("bloqueFavoritas"), titulo("Salas recientes"), $("salas"));
  hijos.filter((h) => h.classList.contains("fila-btns") && h.parentElement === sj).forEach((h) => { h.style.marginTop = "18px"; $("verClips").hidden = true; der.append(h); });
  sj.append(izq, der);

  // ---------- Partidos: los del club, uno por uno, y tus clips ----------
  const COMO = { g: "Ganamos", e: "Empatamos", p: "Perdimos" }, TIPOS = { ofi: "Ofi", amistoso: "Amistoso" };
  let partidos = [], elegido = null, filtro = "todos", escudosPa = new Map();
  const dos = (n) => String(n).padStart(2, "0"), minuto = (s) => `${Math.floor(s / 60)}:${dos(Math.floor(s % 60))}`;
  const nombreDe = (p) => (p.rival && p.rival !== "???" ? p.rival : "Rival sin cargar"), escudoPa = (n) => escudoDe(n === "Rival sin cargar" ? { nombre: n, iniciales: "?" } : escudosPa.get(n) || { nombre: n, iniciales: "?" });
  const queSalio = (p) => (p.gf > p.gc ? "g" : p.gf < p.gc ? "p" : "e");
  async function verPartidos() {
    if (filtro === "solas") pintarPartidos();
    const d = await river.partidos().catch(() => null); if (!d) { if (filtro === "solas") return; $("paLista").innerHTML = '<li class="nota">No pude traer los partidos. ¿Hay internet?</li>'; return; }
    partidos = d.partidos; escudosPa = new Map(((await river.escudos("lista", partidos.map(nombreDe)).catch(() => null)) || []).map((x) => [x.nombre, x]));
    if (!partidos.some((p) => p.id === elegido)) elegido = partidos[0]?.id || null;
    pintarPartidos();
  }
  // las que se guardaron solas (recs_solas.js): qué partido fue, y qué hacer con cada una
  let solas = null, sola = null, dicho = "";
  async function verSolas() { solas = await river.recsSolas().catch(() => null); if (abierta === "partidos" && filtro === "solas") pintarSolas(); }
  const cuantoDuro = (s) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`), nombreSala = (x) => x.sala || "Sala sin nombre";
  const tantos = (x) => x.partidos.filter((p) => p.t > 0 || p.r || p.a).map((p) => `${p.r} - ${p.a}`);
  const diaHora = (t) => new Date(t).toLocaleString("es-AR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  function pintarSolas() {
    const l = [...(solas?.ahora || []).map((x) => ({ ...x, nombre: "ahora", vivo: true })), ...(solas?.recs || [])], ul = $("paLista");
    $("paRecord").innerHTML = `<span>${aj.recSola === false ? "Está apagado: prendelo en Ajustes, Juego, Clips." : `Quedan los últimos ${aj.recCuantas || 20} partidos, hasta 30 días, aunque no hayas tocado Rec.`}</span>`;
    if (!l.some((x) => x.nombre === sola)) { sola = l[0]?.nombre || null; dicho = ""; }
    ul.replaceChildren(...l.map((x) => {
      const li = document.createElement("li"), b = document.createElement("button"), t = tantos(x); b.className = "pa-sola"; b.setAttribute("aria-pressed", String(x.nombre === sola));
      b.innerHTML = `<b class="pa-res">${esc(t[t.length - 1] || "0 - 0")}</b><span><b>${esc(nombreSala(x))}</b><small>${esc(diaHora(x.cuando))}</small></span><span class="pa-como ${x.vivo ? "p" : "e"}">${x.vivo ? "Grabando" : cuantoDuro(x.segundos)}</span>`;
      b.onclick = () => { sola = x.nombre; dicho = ""; pintarSolas(); ul.querySelector("[aria-pressed=true]")?.focus(); }; li.append(b); return li;
    }));
    if (!l.length) ul.innerHTML = `<li class="nota">${solas ? "Todavía no hay ninguna. Jugá un partido y aparece acá sola." : "No pude leer la carpeta de las recs."}</li>`;
    pintarSola(l.find((x) => x.nombre === sola));
  }
  function pintarSola(x) {
    const c = $("paUno"); c.hidden = !x; if (!x) return;
    const t = tantos(x), eq = (n) => x.son.filter((j) => j.eq === n).map((j) => `<li>${esc(j.nick)}</li>`).join("") || "<li>Nadie</li>";
    c.innerHTML = `<h3 class="pa-tit">${esc(nombreSala(x))}</h3><p class="cuando">${esc(diaHora(x.cuando))}, ${cuantoDuro(x.segundos)}</p>
      ${t.length > 1 ? `<p class="cuando">Tiene ${t.length} partidos: ${esc(t.join(", "))}</p>` : ""}
      <div class="pa-eq"><div><b>Rojo</b><ul>${eq(1)}</ul></div><b class="pa-res">${esc(t[t.length - 1] || "0 - 0")}</b><div><b>Azul</b><ul>${eq(2)}</ul></div></div><div class="pa-botones"></div><p class="nota" role="status">${esc(dicho)}</p>`;
    const poner = (texto, clase, que, tipo) => { const b = document.createElement("button"); b.className = clase; b.textContent = texto; c.querySelector(".pa-botones").append(b);
      b.onclick = async () => { b.disabled = true; const r = await river.recSola(que, x.nombre, tipo).catch(() => null); b.disabled = false;
        if (r?.cerrar) return cerrar(); dicho = r?.mensaje || (r?.ok ? (que === "ya" ? "Guardada hasta acá. Sigue grabando." : "") : "No pude."); que === "ya" ? verSolas() : (c.querySelector("[role=status]").textContent = dicho); }; };
    if (x.vivo) return poner("Guardar lo que va", "btn rojo", "ya");
    poner("Mandar como ofi", "btn rojo", "mandar", "ofi"); poner("Mandar como amistoso", "btn", "mandar", "amistoso"); poner("Ver", "btn", "ver"); poner("Guardar para siempre", "btn", "guardar"); poner("Abrir la carpeta", "btn", "carpeta");
  }
  river.alRecsSolas?.(() => verSolas());
  function pintarPartidos() {
    if (filtro === "solas") { document.querySelectorAll("[data-pa]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pa === filtro))); return void (solas ? pintarSolas() : 0, verSolas()); }
    const l = partidos.filter((p) => filtro === "todos" || p.tipo === filtro), n = { g: 0, e: 0, p: 0 }; l.forEach((p) => n[queSalio(p)]++);
    $("paRecord").innerHTML = l.length ? `<span><b>${n.g}</b>${n.g === 1 ? "ganado" : "ganados"}</span><span><b>${n.e}</b>${n.e === 1 ? "empatado" : "empatados"}</span><span><b>${n.p}</b>${n.p === 1 ? "perdido" : "perdidos"}</span>` : "";
    document.querySelectorAll("[data-pa]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pa === filtro)));
    $("paLista").replaceChildren(...l.map((p) => {
      const li = document.createElement("li"), b = document.createElement("button"), q = queSalio(p); b.setAttribute("aria-pressed", String(p.id === elegido));
      b.innerHTML = `<b class="pa-res">${p.gf} - ${p.gc}</b><span><b>${esc(nombreDe(p))}</b><small>${esc(cuando(p, "short"))}</small></span><span class="pa-como ${q}">${COMO[q]}</span>`;
      b.prepend(escudoPa(nombreDe(p))); b.onclick = () => { elegido = p.id; pintarPartidos(); $("paLista").querySelector("[aria-pressed=true]")?.focus(); }; li.append(b); return li;
    }));
    if (!l.length) $("paLista").innerHTML = '<li class="nota">No hay partidos de este tipo todavía.</li>';
    pintarUno(partidos.find((p) => p.id === elegido));
  }
  const cuando = (p, largo) => [`${TIPOS[p.tipo] || "Partido"}${p.liga && p.tipo === "ofi" ? " de la " + p.liga : ""}`, p.modo, new Date(p.ts * 1000).toLocaleDateString("es-AR", { day: "numeric", month: largo })].filter(Boolean).join(", ");
  function pintarUno(p) {
    const c = $("paUno"); c.hidden = !p; if (!p) return;
    c.innerHTML = `<div class="duelo"><div class="mio"></div><b>${p.gf} - ${p.gc}</b><div class="suyo"></div></div><p class="cuando">${esc(cuando(p, "long"))}${p.df ? ". Se definió por DF" : ""}</p>
      ${p.goles.length ? `<ul class="pa-goles">${p.goles.map((g, i) => `<li class="${g.nuestro ? "" : "ellos"}"><time>${Number.isFinite(g.t) ? minuto(g.t) : ""}</time><span>${esc(g.autor || "Gol")}${g.contra ? " en contra" : g.asist && g.asist !== g.autor ? `, pase de ${esc(g.asist)}` : ""}</span>${p.jugadas.includes(i) ? `<button class="btn chico" data-rejugar="${i}" title="Jugala vos, contra la IA, desde 4 segundos antes">Rejugar</button>` : ""}</li>`).join("")}</ul>` : ""}
      ${p.posesion ? `<div class="pa-pose"><span><b>${Math.round(p.posesion)}%</b>Posesión<b>${100 - Math.round(p.posesion)}%</b></span><div><i style="width:${Math.round(p.posesion)}%"></i></div></div>` : ""}
      ${p.figura ? `<p style="margin:14px 0 0">La figura fue <b>${esc(p.figura.replace(/\s*\(([\d.,]+)\)$/, ""))}</b>${/\(([\d.,]+)\)$/.test(p.figura) ? `, con ${esc(p.figura.match(/\(([\d.,]+)\)$/)[1].replace(".", ","))}` : ""}.</p>` : ""}<div class="pa-botones"></div>`;
    c.querySelector(".mio").append(escudoDe({ nombre: "River", url: "recursos/escudo.png" }), "River"); c.querySelector(".suyo").append(escudoPa(nombreDe(p)), nombreDe(p));
    c.querySelectorAll("[data-rejugar]").forEach((x) => (x.onclick = async () => {
      const antes = x.textContent; x.disabled = true; x.textContent = "Armando…";
      const r = await river.rejugar(p.id, Number(x.dataset.rejugar)).catch(() => null);
      x.disabled = false; x.textContent = antes; if (r?.bien) { cerrar(); return; }
      const m = c.querySelector(".pa-error") || c.appendChild(Object.assign(document.createElement("p"), { className: "nota pa-error" })); m.setAttribute("role", "status"); m.textContent = r?.error || "No pude armar la jugada.";
    }));
    const b = document.createElement("button"); b.className = p.rec ? "btn rojo" : "btn"; b.textContent = p.rec ? "Ver la rec y los números" : "Verlo en la página"; b.onclick = () => river.verPartido(p.id); c.querySelector(".pa-botones").append(b);
  }
  document.querySelectorAll("[data-pa]").forEach((b) => (b.onclick = () => { filtro = b.dataset.pa; pintarPartidos(); }));
  $("paClips").onclick = () => abrirVisor();
  river.alEscudos?.(() => abierta === "partidos" && verPartidos());

  // ---------- la barra ----------
  const abrirDeAntes = abrir;
  abrir = function (nombre, lado) { abrirDeAntes(nombre, lado); if (abierta === "partidos") verPartidos(); if (abierta === "ajustes") pintarGrupo(); pintarBarra(); };
  const cerrarDeAntes = cerrar;
  cerrar = function () { cerrarDeAntes(); pintarBarra(); };
  function pintarBarra() {
    const ini = !abierta && window.inicioAbierto?.();
    $("navInicio").classList.toggle("activo", !!ini);
    document.querySelector('.nav[data-panel="jugar"]').classList.toggle("activo", abierta === "jugar" || abierta === "sala");
  }
  $("navInicio").onclick = () => { if (abierta) cerrar(); if (!window.inicioAbierto()) window.abrirInicio(); pintarBarra(); };
  for (const k of ["abrirInicio", "cerrarInicio"]) { const f = window[k]; window[k] = (...a) => { const r = f(...a); pintarBarra(); return r; }; }
  new MutationObserver(pintarBarra).observe($("noche"), { attributes: true, attributeFilter: ["hidden"] });
  document.querySelectorAll(".nav[data-panel]").forEach((b) => (b.onclick = () => abrir(b.dataset.panel)));
  $("cerrar").onclick = () => cerrar();
  $("yo").title = "Tus perfiles"; pintarBarra();
})();
