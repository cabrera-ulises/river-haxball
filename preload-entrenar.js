// Lo que la cancha de Entrenar (entrenar.html) puede pedirle a la app: empezar, mandar tus teclas, pausar y salir.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("entrenador", {
  empezar: (cfg) => ipcRenderer.invoke("entrenar-empezar", cfg),
  preferencias: () => ipcRenderer.invoke("entrenar-preferencias"),
  recursos: () => ipcRenderer.invoke("entrenar-recursos"),
  mapas: (archivo) => ipcRenderer.invoke("entrenar-mapas", archivo),
  archivosHaxball: () => ipcRenderer.invoke("entrenar-archivos-haxball"),
  iaPC: (accion) => ipcRenderer.invoke("entrenar-ia-pc", accion),
  alCambiarIaPC: (fn) => ipcRenderer.on("entrenar-ia-pc-estado", (e, est) => fn(est)),
  atajo: (tecla) => ipcRenderer.send("entrenar-atajo", tecla),
  fuentePropia: () => ipcRenderer.invoke("fuente-propia", "leer"),
  teclas: (n) => ipcRenderer.send("entrenar-teclas", n),
  pausa: (si) => ipcRenderer.send("entrenar-pausa", si),
  parar: () => ipcRenderer.send("entrenar-parar"),
  jugada: () => ipcRenderer.invoke("entrenar-jugada"),
  desafio: () => ipcRenderer.invoke("entrenar-desafio"),
  copiar: (t) => ipcRenderer.send("entrenar-copiar", t),
  quePasaba: (j, yo) => ipcRenderer.invoke("entrenar-que-pasaba", j, yo),
  alQuePasaba: (fn) => ipcRenderer.on("entrenar-que-pasaba", (e, van) => fn(van)),
  frenarQuePasaba: () => ipcRenderer.send("entrenar-que-pasaba-no"),
  usarExtrapolation: (n) => ipcRenderer.invoke("entrenar-usar-ext", n),
  alJugar: (fn) => ipcRenderer.on("entrenar-jugada", (e, j) => fn(j)),
  salir: () => ipcRenderer.send("entrenar-salir"),
  // la sala en la que estás, en vivo al lado de la cancha
  sala: () => ipcRenderer.invoke("entrenar-sala"),
  alSala: (fn) => ipcRenderer.on("entrenar-sala", (e, s) => fn(s)),
  huecoSala: (h) => ipcRenderer.send("entrenar-hueco", h),
  chatear: (texto) => ipcRenderer.send("entrenar-chatear", texto),
  alChatSala: (fn) => ipcRenderer.on("entrenar-chat-sala", (e, l) => fn(l)),
  alModo: (fn) => ipcRenderer.on("entrenar-modo", (e, m) => fn(m)),
  alCuadro: (fn) => ipcRenderer.on("entrenar-cuadro", (e, c) => fn(c)),
});
