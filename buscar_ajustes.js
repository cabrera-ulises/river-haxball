// El buscador de Ajustes: muestra en el lugar las opciones que coinciden, de todas las secciones, listas para tocar.
// No tiene una lista aparte que mantener: lee lo que ya dice la pantalla (título, explicación y botones de cada opción).
(function (raiz) {
  "use strict";
  // cómo le dice la gente a cada cosa, cuando no está escrito en la pantalla (por id del control o data-hx / data-capa)
  const PALABRAS = {
    colorTema: "acento color propio personalizar", camisetas: "kit uniforme equipo colores remera colors", marTam: "resultado reloj goles tablero", temas: "color modo oscuro negro blanco apariencia", elegirFuente: "tipografia font letras", optAnuncios: "publicidad ads propaganda bloquear", optAvisos: "notificaciones recordatorio",
    optArranque: "inicio automatico prender pc", optParches: "zoom mods", optSalirDirecto: "confirmacion cartel", optRepe: "replay repeticion camara", optFotos: "imagen avatar skin cara",
    optFuegos: "efectos animacion", optFestejo: "efectos animacion celebracion", optPirotecnia: "efectos fuegos", calidades: "graficos calidad efectos", escala: "graficos calidad pixeles fps lag tirones",
    grafica: "directx opengl api gpu video pantalla negra", optPlaca: "gpu nvidia amd notebook dedicada integrada", optCompleta: "fullscreen f11 iniciar", alEmpezar: "alt tab avisar foco ventana", fpsModo: "lag delay tirones fluidez hz hercios ilimitado graficos input", conexionModo: "lag ping host ip vpn hamachi internet red webrtc", view_mode: "zoom camara tamano", extrapolation: "lag delay ping compensar input",
    low_latency_canvas: "lag delay input", sound_volume: "audio bajar subir", sound_main: "audio mute silenciar mudo", sound_crowd: "tribuna gente", sound_highlight: "mencion", cantosCarpeta: "musica audio canciones",
    chat_opacity: "transparencia", chat_height: "tamano", hxTeclas: "botones teclado wasd flechas patear", tkMacros: "mensaje rapido bind atajo frase comando", tkAcciones: "atajos hotkey bind reasignar cambiar", misMapas: "estadio cancha hbs stadium guardar importar", chatLetra: "tamano texto grande", chatAncho: "tamano", chatPos: "posicion lugar mover", chatApaga: "ocultar esconder desvanecer", optAtajos: "macros comandos mensajes rapidos", silenciados: "mutear ignorar bloquear",
    optRecSola: "grabar repeticion replay automatico olvide hbr2 partido", recCuantas: "cuantas ultimas recs", optClips: "grabar video", clipSeg: "duracion segundos largo", clipCalidad: "resolucion hd full bitrate", optClipMarcador: "resultado reloj tablero", clipGol: "grabar solo automatico", optDiscord: "actividad presencia estado", optUnirseDiscord: "invitar entrar link privacidad boton", optSalaDiscord: "actividad presencia privacidad", mini: "radar mapa", halo: "circulo aro resaltar", pelota: "bola balon patron diseno imagen foto propia", tamFila: "agrandar achicar letra grande zoom menus escala interfaz", festGol: "goleador agranda festejo cartel", camGol: "goleador festejo seguir", zoomsFila: "zoom acercar alejar teclas numeros vista", relieve: "3d sombra volumen discos", miniGiro: "radar vertical rotar girar", pelColor: "bola balon", miniZoom: "radar acercar seguir", kitDaltonico: "daltonismo daltonico colores accesibilidad vista", toque: "quien la toco pateo",
    estela: "rastro trail", estadio: "publico tribuna gente led publicidad ambiente", estTexto: "publicidad led letrero", sonPalo: "travesano poste arco audio", sonGol: "hinchada tribuna audio", sonSilbato: "arbitro pito audio", sonTiros: "pirotecnia bombas recibimiento audio", lado: "espejo dar vuelta girar", falseo: "false kick lag", optVos: "nick nombre", clave: "auth cuenta registro", archivoAjustes: "backup copia exportar importar pasar compartir otra pc",
  };
  const plano = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  // todas las palabras de la búsqueda tienen que estar; al principio de una palabra o, si son largas, en cualquier lado
  function coincide(texto, consulta) {
    const t = " " + plano(texto).replace(/[^a-z0-9%]+/g, " "), ps = plano(consulta).replace(/[^a-z0-9%]+/g, " ").trim().split(" ").filter(Boolean);
    return ps.length > 0 && ps.every((p) => t.includes(" " + p) || (p.length >= 5 && t.includes(p)));
  }
  // lo mismo, sumando el título del grupo («tema oscuro» → Tema / Negro), pero algo tiene que decirlo la opción misma
  function coincideEn(texto, titulo, consulta) {
    return coincide(texto, consulta) || (coincide(`${texto} ${titulo}`, consulta) && plano(consulta).split(" ").some((p) => p.length > 2 && coincide(texto, p)));
  }
  const FILAS = ".opcion,.opcion-col,.hx-accion";
  const extra = (el) => [el, ...el.querySelectorAll("[id],[data-hx],[data-capa]")].map((x) => [x.id, x.dataset.hx, x.dataset.capa].map((k) => PALABRAS[k] || "").join(" ")).join(" ") + " " + (el.dataset.palabras || "");
  const textoDe = (el) => `${el.textContent} ${extra(el)}`;

  // cont: el que tiene las .cat. Devuelve cuántas opciones quedaron a la vista; con consulta vacía, deja todo como estaba.
  function filtrar(cont, consulta) {
    cont.querySelectorAll(".no-va").forEach((x) => x.classList.remove("no-va"));
    const busca = !!plano(consulta);
    cont.classList.toggle("buscando", busca);
    if (!busca) return 0;
    let total = 0;
    for (const cat of cont.querySelectorAll(".cat")) {
      let enCat = 0; const grupos = [];
      for (const el of cat.children) { if (el.tagName === "H3" || !grupos.length) grupos.push([]); grupos.at(-1).push(el); }
      for (const g of grupos) {
        const [h] = g, resto = g.filter((x) => !x.classList.contains("hx-aplicar"));
        const titulo = h.tagName === "H3" && coincide(h.textContent, consulta);
        const grupo = `${h.tagName === "H3" ? h.textContent : ""} ${cat.dataset.nombre || ""}`;
        const filas = g.flatMap((x) => (x.matches(FILAS) ? [x] : [...x.querySelectorAll(FILAS)]));
        const van = filas.filter((f) => coincideEn(textoDe(f), grupo, consulta)), sueltos = resto.filter((x) => x !== h && !filas.some((f) => x === f || x.contains(f)));
        // lo que no son renglones (los temas, los botones de calidad, la versión) se muestra entero si algo coincide
        const sueltosVan = sueltos.filter((x) => !x.matches(".nota,.fila-btns") && coincideEn(textoDe(x), grupo, consulta));
        if (titulo) { enCat += Math.max(1, filas.length); continue; }
        if (!van.length && !sueltosVan.length) { resto.forEach((x) => x.classList.add("no-va")); continue; }
        enCat += van.length + sueltosVan.length;
        filas.forEach((f) => f.classList.toggle("no-va", !van.includes(f)));
        for (const x of resto) if (x !== h && !sueltosVan.includes(x) && !filas.some((f) => van.includes(f) && (x === f || x.contains(f)))) x.classList.add("no-va");
      }
      cat.classList.toggle("no-va", !enCat);
      total += enCat;
    }
    return total;
  }
  const exportar = { filtrar, coincide, coincideEn, plano, PALABRAS };
  if (typeof module !== "undefined" && module.exports) module.exports = exportar; else raiz.BuscarAjustes = exportar;
})(typeof self !== "undefined" ? self : this);
