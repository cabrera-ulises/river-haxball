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
  river.texturas?.().then(async (t) => { for (const [k, u] of Object.entries(t || {})) { const i = new Image(); i.src = u; try { await i.decode(); texturas[k] = i; } catch { /* queda el color liso */ } } if (quieto) dibujarVista(VistaCancha.FOTO); }).catch(() => {});
  const pintarPiso = () => vista.querySelectorAll("[data-piso]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.piso === piso)));
  vista.querySelectorAll("[data-piso]").forEach((b) => (b.onclick = () => { piso = b.dataset.piso; pintarPiso(); if (quieto) dibujarVista(VistaCancha.FOTO); })); pintarPiso();
  const seVe = () => abierta === "ajustes" && ajustes.classList.contains("con-vista") && !document.hidden;
  function verVista() { if (!seVe()) return; if (quieto) return dibujarVista(VistaCancha.FOTO); if (!vistaAnda) { vistaAnda = true; requestAnimationFrame(pasoVista); } }
  function pasoVista(t) { if (!seVe()) { vistaAnda = false; return; } requestAnimationFrame(pasoVista); dibujarVista(t); }
  document.addEventListener("visibilitychange", verVista);
  function dibujarVista(t) {
    const kits = Camisetas.limpiar(aj.camisetas), no = kits.para === "no", p = (aj.perfiles || []).find((x) => x.id === aj.perfilActivo);
    VistaCancha.dibujar(lienzo, t, { capa: capaDe(), piso, texturas, avatar: [...(p?.avatar || "9")].slice(0, 2).join(""),
      kits: { rojo: no ? { a: 0, t: "#ffffff", c: ["#e56e56"] } : kits.rojo, azul: no ? { a: 0, t: "#ffffff", c: ["#5689e5"] } : kits.azul },
      festejo: aj.festejoGol !== false, pirotecnia: aj.pirotecnia !== false, repeticion: aj.repeticionGol !== false });
  }

  // ---------- Salas: la lista, lo tuyo y lo del club. Cada columna baja sola: al girar la ruedita no se va lo demás ----------
  const sj = document.querySelector('[data-seccion="jugar"]'), columna = (c) => { const d = document.createElement("div"); d.className = c; return d; }, izq = columna("sj-lista"), der = columna("sj-lado col"), mas = columna("sj-club col");
  sj.dataset.titulo = "Salas"; sj.dataset.sub = "Elegí una de la lista o pegá el link.";
  const hijos = [...sj.children], titulo = (t) => hijos.find((h) => h.tagName === "H3" && h.textContent.trim() === t), arriba = columna("sj-arriba");
  const crearBtn = document.createElement("button"); crearBtn.className = "btn blanco"; crearBtn.textContent = "Crear sala"; crearBtn.onclick = () => abrir("sala");
  $("verSalas").lastChild.textContent = "La lista de Haxball"; arriba.append($("formSala"), crearBtn, $("verSalas"));
  titulo("Todas las salas").remove();
  const pie = columna("pie-salas"); pie.append($("cuentaSalas"), $("actualizarSalas"));
  izq.append(arriba, sj.querySelector(".filtros-salas"), $("paisesSalas"), pie, $("tablaSalas"));
  der.append($("proximo"), titulo("Salas recientes"), $("salas"), $("bloqueFavoritas"), titulo("Amigos del club"), $("amigos"));
  mas.innerHTML = '<div class="sj-server" id="sjServer" hidden></div><h3>Últimos resultados</h3><ul class="sj-res" id="sjRes"></ul><h3>Noticias</h3><div id="sjNoticias"></div>';
  hijos.filter((h) => h.classList.contains("fila-btns") && h.parentElement === sj).forEach((h) => { h.style.marginTop = "18px"; $("verClips").hidden = true; mas.append(h); });
  sj.append(izq, der, mas);
  async function pintarLadoSalas() {
    const [c, n] = await Promise.all([river.clubResumen().catch(() => null), river.noticias().catch(() => null)]), s = c?.servidor;
    $("sjServer").hidden = !s;
    if (s) { $("sjServer").innerHTML = `${s.icono ? `<img src="${esc(s.icono)}" alt="">` : ""}<span><b>${esc(s.nombre || "River Camp #5")}</b><small><i></i>${Number(s.enLinea ?? s.online ?? 0)} en línea, ${Number(s.miembros ?? 0)} miembros</small></span><button class="btn blanco chico">Discord</button>`; $("sjServer").querySelector("button").onclick = () => river.abrirDiscord(); }
    const r = c?.resultados || []; escudosPa.size || (escudosPa = new Map(((await river.escudos("lista", r.map(nombreDe)).catch(() => null)) || []).map((x) => [x.nombre, x])));
    $("sjRes").replaceChildren(...r.map((p) => { const li = document.createElement("li"), q = queSalio(p); li.className = q; li.innerHTML = `<b class="pa-res">${p.gf} - ${p.gc}</b><span>${esc(nombreDe(p))}</span>`; li.prepend(escudoPa(nombreDe(p))); return li; }));
    if (!r.length) $("sjRes").innerHTML = '<li class="nota">Todavía no hay resultados.</li>';
    const l = [...(n?.club || []).slice(0, 2).map((x) => [x.texto, x.autor ? "Discord, " + x.autor : "Discord del club", x.link]), ...(n?.river || []).slice(0, 8).map((x) => [x.titulo, x.medio || "River", x.link])];
    $("sjNoticias").replaceChildren(...l.map(([t, m, u]) => { const b = document.createElement("button"); b.className = "n-noticia"; b.innerHTML = `${esc(window.sinMarcas(t))}<small>${esc(m)}</small>`; if (u) b.onclick = () => river.abrirNoticia(u); return b; }));
    if (!l.length) $("sjNoticias").innerHTML = '<p class="nota">Sin noticias por ahora.</p>';
  }

  // ---------- Partidos: los del club, uno por uno, y tus clips ----------
  const COMO = { g: "Ganamos", e: "Empatamos", p: "Perdimos" }, TIPOS = { ofi: "Ofi", amistoso: "Amistoso" };
  let partidos = [], posiciones = [], elegido = null, filtro = "todos", escudosPa = new Map();
  const dos = (n) => String(n).padStart(2, "0"), minuto = (s) => `${Math.floor(s / 60)}:${dos(Math.floor(s % 60))}`;
  const nombreDe = (p) => (p.rival && p.rival !== "???" ? p.rival : "Rival sin cargar"), escudoPa = (n) => escudoDe(n === "Rival sin cargar" ? { nombre: n, iniciales: "?" } : escudosPa.get(n) || { nombre: n, iniciales: "?" });
  const queSalio = (p) => (p.gf > p.gc ? "g" : p.gf < p.gc ? "p" : "e");
  async function verPartidos() {
    if (filtro === "solas") pintarPartidos();
    const d = await river.partidos().catch(() => null); if (!d) { if (filtro === "solas") return; $("paLista").innerHTML = '<li class="nota">No pude traer los partidos. ¿Hay internet?</li>'; return; }
    partidos = d.partidos; posiciones = d.ranking || []; escudosPa = new Map(((await river.escudos("lista", partidos.map(nombreDe)).catch(() => null)) || []).map((x) => [x.nombre, x]));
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
      const li = document.createElement("li"), b = document.createElement("button"), q = queSalio(p); b.className = "de-" + q; b.setAttribute("aria-pressed", String(p.id === elegido));
      b.innerHTML = `<b class="pa-res">${p.gf} - ${p.gc}</b><span><b>${esc(nombreDe(p))}</b><small>${esc(cuando(p, "short"))}</small></span><span class="pa-como ${q}">${COMO[q]}</span>`;
      b.prepend(escudoPa(nombreDe(p))); b.onclick = () => { elegido = p.id; pintarPartidos(); $("paLista").querySelector("[aria-pressed=true]")?.focus(); }; li.append(b); return li;
    }));
    if (!l.length) $("paLista").innerHTML = '<li class="nota">No hay partidos de este tipo todavía.</li>';
    pintarUno(partidos.find((p) => p.id === elegido)); pintarVenimos(l);
  }
  // cómo venimos: la racha, los goles y quiénes los hicieron, de los partidos que estás viendo
  function pintarVenimos(l) {
    const c = $("paVenimos"); c.hidden = !l.length; if (!l.length) return;
    const suma = (k) => l.reduce((n, p) => n + p[k], 0), ultimos = l.slice(0, 10).reverse(), gana = Math.round(100 * l.filter((p) => queSalio(p) === "g").length / l.length), tabla = new Map();
    for (const p of l) for (const g of p.goles) if (g.nuestro && !g.contra && g.autor) tabla.set(g.autor, (tabla.get(g.autor) || 0) + 1);
    const top = [...tabla].sort((a, b) => b[1] - a[1]).slice(0, 6), max = top[0]?.[1] || 1, t = Math.max(...ultimos.map((p) => Math.max(p.gf, p.gc)), 1);
    c.innerHTML = `<h3>Cómo venimos</h3><div class="pa-numeros"><span><b>${gana}%</b>ganados</span><span><b>${suma("gf")}</b>a favor</span><span><b>${suma("gc")}</b>en contra</span></div>
      <div class="pa-racha" role="img" aria-label="Los últimos ${ultimos.length}, del más viejo al más nuevo: ${ultimos.map((p) => COMO[queSalio(p)].toLowerCase()).join(", ")}">${ultimos.map((p) => `<i class="${queSalio(p)}" title="${esc(nombreDe(p))}: ${p.gf} - ${p.gc}"><u style="height:${8 + 40 * p.gf / t}px"></u><s style="height:${8 + 40 * p.gc / t}px"></s></i>`).join("")}</div>
      ${top.length ? `<h3>Goleadores</h3><ol class="pa-top">${top.map(([n, g]) => `<li><span>${esc(n)}</span><i><b style="width:${Math.round(100 * g / max)}%"></b></i><strong>${g}</strong></li>`).join("")}</ol>` : ""}
      ${posiciones.length ? `<h3 title="Sube el que rinde más de lo que se esperaba de él en cada partido con rec">Ranking del club</h3><ol class="pa-elo">${posiciones.map((x) => `<li><b>${x.puesto}</b><span>${esc(x.nombre)}</span><small class="${x.cambio > 0 ? "g" : x.cambio < 0 ? "p" : ""}">${x.cambio > 0 ? "+" : ""}${x.cambio}</small><strong>${x.elo}</strong></li>`).join("")}</ol>` : ""}`;
  }
  const cuando = (p, largo) => [`${TIPOS[p.tipo] || "Partido"}${p.liga && p.tipo === "ofi" ? " de la " + p.liga : ""}`, p.modo, new Date(p.ts * 1000).toLocaleDateString("es-AR", { day: "numeric", month: largo })].filter(Boolean).join(", ");
  // los números de la rec, acá mismo: comparación, dónde se pateó y cómo jugó cada uno de los nuestros
  const numeros = new Map(), dec = (n, k = 1) => (Number(n) || 0).toFixed(k).replace(".", ",");
  async function ponerNumeros(c, p) {
    if (!numeros.has(p.id)) { const d = await river.numeros(p.id).catch(() => null); if (!d) return; numeros.set(p.id, d); }
    const d = numeros.get(p.id), caja = c.querySelector(".pa-num"); if (!caja || elegido !== p.id || filtro === "solas") return;
    const a = d.river || {}, b = d.rival || {}, pc = (x) => (x.pas ? Math.round(100 * x.ok / x.pas) : 0);
    const barra = (t, x, y, f = String) => `<div class="pa-pose"><span><b>${f(x || 0)}</b>${t}<b>${f(y || 0)}</b></span><div><i style="width:${x || y ? Math.round(100 * (x || 0) / ((x || 0) + (y || 0))) : 50}%"></i></div></div>`;
    const W = 370, H = 176, X = (t) => 10 + (W - 20) * (t.q ? t.x : 1 - t.x), Y = (t) => 8 + (H - 16) * (t.q ? t.y : 1 - t.y), linea = 'fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.5"';
    const tiros = d.tiros.filter((t) => Number.isFinite(t.x) && Number.isFinite(t.y)).sort((x, y) => x.g - y.g);
    const nuestros = d.jugadores.filter((j) => j.q).sort((x, y) => (y.nota || 0) - (x.nota || 0));
    caja.innerHTML = `${barra("Tiros", a.rem, b.rem)}${barra("Al arco", a.arco, b.arco)}${barra("Goles esperados", a.xg, b.xg, (n) => dec(n))}${barra("Pases bien", pc(a), pc(b), (n) => n + "%")}
      ${tiros.length ? `<h3>Dónde se pateó</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de tiros: River ataca hacia la derecha"><rect x="10" y="8" width="${W - 20}" height="${H - 16}" rx="4" fill="#2f5c2b" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/><path d="M${W / 2} 8V${H - 8}" ${linea}/><circle cx="${W / 2}" cy="${H / 2}" r="26" ${linea}/><path d="M10 ${H * 0.38}h-6v${H * 0.24}h6M${W - 10} ${H * 0.38}h6v${H * 0.24}h-6" fill="none" stroke="#fff" stroke-width="2"/>
        ${tiros.map((t) => `<circle cx="${X(t).toFixed(1)}" cy="${Y(t).toFixed(1)}" r="${(3.5 + 11 * Math.sqrt(Math.min(1, t.xg || 0))).toFixed(1)}" fill="${t.q ? "#ff2b3a" : "#9ec5ff"}" fill-opacity="${t.g ? 1 : t.o ? 0.55 : 0.12}" stroke="${t.g ? "#fff" : t.q ? "#ff6a74" : "#9ec5ff"}" stroke-width="${t.g ? 2.2 : 1.2}"><title>${esc(minuto(t.t))} ${esc(t.n)}: ${t.g ? "gol" : t.o ? "al arco" : "afuera"}</title></circle>`).join("")}</svg><p class="pa-leyenda"><i></i>River<i class="r"></i>${esc(nombreDe(p))}<span>Con borde blanco, los goles</span></p>` : ""}
      ${nuestros.length ? `<h3>Los nuestros</h3><table class="pa-tabla"><thead><tr><th>Jugador</th><th>Nota</th><th title="Goles">G</th><th title="Asistencias">A</th><th>Tiros</th><th>Pases</th></tr></thead><tbody>${nuestros.map((j) => `<tr><td>${esc(j.n)}</td><td><b>${dec(j.nota)}</b></td><td>${j.g || 0}</td><td>${j.a || 0}</td><td>${j.rem || 0}</td><td>${pc(j)}%</td></tr>`).join("")}</tbody></table>` : ""}`;
  }
  function pintarUno(p) {
    const c = $("paUno"); c.hidden = !p; if (!p) return; c.className = "tarjeta pa-uno de-" + queSalio(p);
    const otros = partidos.filter((x) => x.id !== p.id && nombreDe(x) === nombreDe(p) && nombreDe(p) !== "Rival sin cargar");
    c.innerHTML = `<div class="duelo"><div class="mio"></div><b>${p.gf} - ${p.gc}</b><div class="suyo"></div></div><p class="cuando">${esc(cuando(p, "long"))}${p.df ? ". Se definió por DF" : ""}</p>
      ${p.goles.length ? `<ul class="pa-goles">${p.goles.map((g, i) => `<li class="${g.nuestro ? "" : "ellos"}"><time>${Number.isFinite(g.t) ? minuto(g.t) : ""}</time><span>${esc(g.autor || "Gol")}${g.contra ? " en contra" : g.asist && g.asist !== g.autor ? `, pase de ${esc(g.asist)}` : ""}</span>${p.jugadas.includes(i) ? `<button class="btn chico" data-rejugar="${i}" title="Jugala vos, contra la IA, desde 4 segundos antes">Rejugar</button>` : ""}</li>`).join("")}</ul>` : ""}
      ${p.posesion ? `<div class="pa-pose"><span><b>${Math.round(p.posesion)}%</b>Posesión<b>${100 - Math.round(p.posesion)}%</b></span><div><i style="width:${Math.round(p.posesion)}%"></i></div></div>` : ""}
      ${p.figura ? `<p style="margin:14px 0 0">La figura fue <b>${esc(p.figura.replace(/\s*\(([\d.,]+)\)$/, ""))}</b>${/\(([\d.,]+)\)$/.test(p.figura) ? `, con ${esc(p.figura.match(/\(([\d.,]+)\)$/)[1].replace(".", ","))}` : ""}.</p>` : ""}<div class="pa-num"></div>${otros.length ? `<div class="pa-otros"><b>Las otras veces</b>${otros.slice(0, 5).map((x) => `<span class="${queSalio(x)}">${x.gf} - ${x.gc}</span>`).join("")}</div>` : ""}<div class="pa-botones"></div>`;
    if (p.rec) ponerNumeros(c, p);
    c.querySelector(".mio").append(escudoDe({ nombre: "River", url: "recursos/escudo.png" }), "River"); c.querySelector(".suyo").append(escudoPa(nombreDe(p)), nombreDe(p));
    c.querySelectorAll("[data-rejugar]").forEach((x) => (x.onclick = async () => {
      const antes = x.textContent; x.disabled = true; x.textContent = "Armando…";
      const r = await river.rejugar(p.id, Number(x.dataset.rejugar)).catch(() => null);
      x.disabled = false; x.textContent = antes; if (r?.bien) { cerrar(); return; }
      const m = c.querySelector(".pa-error") || c.appendChild(Object.assign(document.createElement("p"), { className: "nota pa-error" })); m.setAttribute("role", "status"); m.textContent = r?.error || "No pude armar la jugada.";
    }));
    const b = document.createElement("button"); b.className = p.rec ? "btn rojo" : "btn"; b.textContent = p.rec ? "Ver la rec en la página" : "Verlo en la página"; b.onclick = () => river.verPartido(p.id); c.querySelector(".pa-botones").append(b);
  }
  document.querySelectorAll("[data-pa]").forEach((b) => (b.onclick = () => { filtro = b.dataset.pa; pintarPartidos(); }));
  $("paClips").onclick = () => abrirVisor();
  river.alEscudos?.(() => abierta === "partidos" && verPartidos());

  // ---------- la barra y a dónde se vuelve ----------
  // Tus pantallas son éstas: la lista propia de Haxball aparece sólo si la pedís. Al cerrar un panel, salir de una sala o de
  // Entrenar, volvés a una pantalla de River (o a la sala, si estás en una).
  let enSala = false, entrenando = false, vieja = false, yendo = 0;
  const enCasa = () => !enSala && !entrenando && !vieja && Date.now() - yendo > 5000;
  const abrirDeAntes = abrir, cerrarDeAntes = cerrar;
  abrir = function (nombre, lado) {
    if (nombre === "jugar") { vieja = false; if (abierta !== "jugar") pintarLadoSalas(); }
    if (abierta !== nombre) Sonidos.sonar("abrir");
    abrirDeAntes(nombre, lado); document.body.dataset.panel = abierta || "";
    if (abierta === "partidos") verPartidos(); if (abierta === "ajustes") pintarGrupo(); pintarBarra();
  };
  // los sonidos de la app (sonidos.js): el Inicio ya tiene los suyos en cada botón
  const verSonidos = () => { const s = Sonidos.limpiar(aj.sonidosApp); Sonidos.ajustar(s); document.querySelectorAll("[data-son]").forEach((x) => { if (x.type === "checkbox") x.checked = s[x.dataset.son]; else if (!x.matches(":active")) x.value = s.vol; }); $("sonVolApp").textContent = Math.round(s.vol * 100) + "%"; };
  document.querySelectorAll("[data-son]").forEach((x) => { x.onchange = () => { aj.sonidosApp = { ...Sonidos.limpiar(aj.sonidosApp), [x.dataset.son]: x.type === "checkbox" ? x.checked : Number(x.value) }; guardar({ sonidosApp: aj.sonidosApp }); verSonidos(); Sonidos.sonar({ sala: "equipo", chat: "mensaje" }[x.dataset.son] || "tocar"); };
    if (x.type === "range") x.oninput = () => { $("sonVolApp").textContent = Math.round(x.value * 100) + "%"; }; });
  const pintarDeAntes = pintarAjustes; pintarAjustes = function (...a) { const r = pintarDeAntes(...a); verSonidos(); return r; };
  Sonidos.escuchar(document, "#noche"); if (typeof aj === "object" && aj) verSonidos();
  const soltar = () => { if (abierta) cerrarDeAntes(); document.body.dataset.panel = ""; };
  cerrar = function () { if (abierta) Sonidos.sonar("cerrar"); soltar(); if (enCasa() && !window.inicioAbierto()) window.abrirInicio(); pintarBarra(); };
  // «Entrando a la sala»: tapa la ventana desde que tocás la sala hasta que se ve la cancha (o hasta que Haxball te pide
  // algo: la contraseña, el nick, avisarte que está llena). Así nunca se ve su lista vieja mientras carga.
  let tEntrando = 0;
  function entrando(si) {
    clearTimeout(tEntrando); if ($("entrandoSala").hidden === !si) { if (si) tEntrando = setTimeout(() => entrando(false), 12000); return; }
    $("entrandoSala").hidden = !si; river.entrando(si); if (si) tEntrando = setTimeout(() => entrando(false), 12000);
  }
  river.alLibre?.((hz) => ponerRitmo(hz));
  river.alEntrando(() => entrando(true));
  $("entrandoCancelar").onclick = () => { entrando(false); river.sala(""); yendo = 0; vieja = false; abrir("jugar"); };
  window.entrarA = (codigo) => {
    const t = String(codigo || "").trim(), sala = /[?&]c=[\w-]|^[\w-]{6,20}$/.test(t);
    if (!sala && !/^https?:\/\/([\w-]+\.)*haxball\.com(\/|$)/i.test(t)) return avisar("Eso no es un link de sala. Tiene que ser como haxball.com/play?c=… o el código solo.");
    yendo = Date.now(); if (sala) entrando(true); soltar(); window.cerrarInicio(); river.sala(codigo); pintarBarra(); };
  // desde una sala es para calentar: va derecho a Solo. Desde los menús se elige
  window.irAEntrenar = (modo = enSala ? "solo" : "elegir") => { yendo = Date.now(); soltar(); window.cerrarInicio(); river.entrenar(modo); };
  window.irAHaxball = () => {
    if (enSala) { cerrar(); return avisar("Estás en una sala: salí y ahí aparece la lista."); }
    vieja = true; soltar(); window.cerrarInicio(); river.sala(""); pintarBarra();
  };
  window.enSalaAhora = () => enSala;
  river.alJuego((e) => {
    if (e.tipo === "sala" || e.tipo === "pide" || e.tipo === "sin-red") entrando(false);
    // Haxball no cargó: sin esto quedaba la ventana vacía y no se sabía qué había pasado
    if (e.tipo === "sin-red") { enSala = false; if ((vieja || Date.now() - yendo < 40000) && !entrenando) { vieja = false; yendo = 0; abrir("jugar"); avisar("No se pudo abrir Haxball. Fijate si tenés internet y probá de nuevo."); } return; }
    if (e.tipo === "sala") Sonidos.sonar("adentro"); else if (e.tipo === "salir" && enSala) Sonidos.sonar("afuera");
    if (e.tipo === "equipo" && enSala && (e.equipo === "rojo" || e.equipo === "azul")) Sonidos.sonar("equipo");
    if (e.tipo === "mensaje") return void Sonidos.sonar("mensaje");
    if (e.tipo === "son") return void (["pasar", "tocar"].includes(e.cual) && Sonidos.sonar(e.cual));
    if (e.tipo === "sala") { enSala = true; if (abierta === "jugar") soltar(); }
    if (e.tipo === "salir") enSala = false;
    if (e.tipo === "lista") { enSala = false; entrando(false); if (!vieja && !entrenando && !abierta && !window.inicioAbierto() && $("visor").hidden) { yendo = 0; abrir("jugar"); } }
    pintarBarra();
  });
  river.alEntrenar((si) => { entrenando = si; pintarBarra(); });
  river.alVolver((de) => { entrenando = false; yendo = 0; if (!enSala && !abierta && !window.inicioAbierto()) de === "partidos" ? abrir("partidos") : window.abrirInicio(); pintarBarra(); });
  river.alCerrarInicio(() => { yendo = Date.now(); soltar(); pintarBarra(); });
  function pintarBarra() {
    const ini = !abierta && window.inicioAbierto?.();
    $("navInicio").classList.toggle("activo", !!ini); $("navEntrenar").classList.toggle("activo", entrenando && !abierta && !ini);
    document.querySelector('.nav[data-panel="jugar"]').classList.toggle("activo", abierta === "jugar" || abierta === "sala");
  }
  $("navInicio").onclick = () => { vieja = false; soltar(); if (!window.inicioAbierto()) window.abrirInicio(); pintarBarra(); };
  for (const k of ["abrirInicio", "cerrarInicio"]) { const f = window[k]; window[k] = (...a) => { const r = f(...a); pintarBarra(); return r; }; }
  new MutationObserver(pintarBarra).observe($("noche"), { attributes: true, attributeFilter: ["hidden"] });
  // tocar la pantalla en la que ya estás no la cierra (salvo en una sala, donde te devuelve al partido)
  document.querySelectorAll(".nav[data-panel]").forEach((b) => (b.onclick = () => { if (abierta !== b.dataset.panel || enSala || vieja) abrir(b.dataset.panel); }));
  $("cerrar").onclick = () => cerrar();
  $("yo").title = "Tus perfiles"; pintarBarra();
})();
