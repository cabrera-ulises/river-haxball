// Las teclas de River Haxball y los macros (una tecla que manda un mensaje al chat). Una tecla es el código del teclado
// («F9», «KeyT», «Digit1»), solo o con Alt («Alt+Digit1»). Ctrl y Shift no: en Haxball sirven para patear.
(function (raiz) {
  "use strict";
  const ACCIONES = [
    ["clip", "F9", "Guardar un clip", "Cuánto dura se elige en Clips."],
    ["completa", "F11", "Pantalla completa", ""],
    ["pausar", "KeyP", "Pausar o seguir", "Sólo si sos admin de la sala."],
    ["chat", "", "Escribir en el chat", "Además de Enter y Tab, que son las de Haxball."],
    ["subir", "PageUp", "Subir el volumen", "Dejala apretada para subir más."],
    ["bajar", "PageDown", "Bajar el volumen", "También con la ruedita sobre el parlante, arriba a la derecha."],
    ["mudo", "", "Silenciar o volver a oír", "Todo el sonido de Haxball."],
    ["minimapa", "", "Mostrar u ocultar el minimapa", ""],
    ["ping", "", "Mandar mi ping al chat", "Ping, máximo, FPS y paquetes perdidos. También con doble clic en el gráfico."],
    ["menu", "", "Menú de la sala", "Además de Esc."],
    ["salir", "", "Salir de la sala", ""],
    ["rapido", "F2", "Ajustes rápidos", "Extrapolación, volumen, avatar y lo de la cancha, sin salir del partido."],
    ["ajustes", "", "Abrir Ajustes", ""],
  ];
  const DEFECTO = Object.fromEntries(ACCIONES.map(([id, t]) => [id, t]));
  const FIJAS = ["Enter", "NumpadEnter", "Tab", "Escape"], MOD = /^(Alt|Control|Shift|Meta|OS)(Left|Right)?$|^(CapsLock|AltGraph|ContextMenu|Fn)$/;
  const base = (t) => String(t || "").replace(/^Alt\+/, "");
  const valida = (t) => typeof t === "string" && /^(Alt\+)?[A-Za-z0-9]{1,24}$/.test(t) && !FIJAS.includes(base(t)) && !MOD.test(base(t)) && t !== "Alt+F4";
  const deEvento = (e) => (e.altKey ? "Alt+" : "") + e.code;
  // cada tecla en una sola acción: si está repetida vale la primera
  function limpiarTeclas(v) {
    v = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    const usadas = new Set(), out = {};
    for (const [id, def] of ACCIONES) { let t = Object.hasOwn(v, id) ? v[id] : def; if (!valida(t) || usadas.has(t)) t = ""; if (t) usadas.add(t); out[id] = t; }
    return out;
  }
  const limpiarMacros = (v) => (Array.isArray(v) ? v : []).filter((m) => m && typeof m === "object").slice(0, 40)
    .map((m) => ({ tecla: valida(m.tecla) ? m.tecla : "", texto: String(m.texto ?? "").replace(/[\r\n]+/g, " ").slice(0, 140) }));
  // tecla → qué hace. Las acciones ganan; un macro sin tecla o sin texto no entra
  function mapa(teclas, macros) {
    const m = {}, tuyas = new Set(limpiarMacros(macros).filter((x) => x.texto.trim()).map((x) => x.tecla));
    // una tecla de fábrica (que no elegiste vos) no le gana a un macro tuyo: así una función nueva no te lo pisa
    for (const [id, t] of Object.entries(limpiarTeclas(teclas))) if (t && !(tuyas.has(t) && !Object.hasOwn(teclas || {}, id))) m[t] = { a: id };
    for (const { tecla, texto } of limpiarMacros(macros)) if (tecla && texto.trim() && !m[tecla]) m[tecla] = { m: texto.trim() };
    return m;
  }
  const NOMBRES = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "Espacio", ControlLeft: "Ctrl izq", ControlRight: "Ctrl der", ShiftLeft: "Shift izq", ShiftRight: "Shift der",
    AltLeft: "Alt", Backquote: "|", Minus: "'", Equal: "¿", BracketLeft: "´", BracketRight: "+", Semicolon: "Ñ", Quote: "{", Backslash: "}", Comma: ",", Period: ".", Slash: "-", IntlBackslash: "<",
    Backspace: "Borrar", Delete: "Supr", Insert: "Insert", Home: "Inicio", End: "Fin", PageUp: "Re Pág", PageDown: "Av Pág", NumpadAdd: "Num +", NumpadSubtract: "Num -", NumpadMultiply: "Num *", NumpadDivide: "Num /", NumpadDecimal: "Num ." };
  const nombre = (t) => { const c = base(t); return (String(t).startsWith("Alt+") ? "Alt + " : "") + (NOMBRES[c] || c.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ")); };  // teclado latinoamericano
  const todo = { ACCIONES, DEFECTO, FIJAS, MOD, valida, deEvento, limpiarTeclas, limpiarMacros, mapa, nombre };
  if (typeof module !== "undefined" && module.exports) module.exports = todo; else raiz.Teclas = todo;
})(typeof self !== "undefined" ? self : this);
