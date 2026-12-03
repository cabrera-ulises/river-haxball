// Lo que la interfaz de River Haxball (riel y paneles) puede pedirle a la app.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("river", {
  ajustes: () => ipcRenderer.invoke("ajustes"),
  guardarAjustes: (cambios) => ipcRenderer.invoke("guardar-ajustes", cambios),
  abrirCarpeta: () => ipcRenderer.invoke("abrir-carpeta"),
  estadoBot: () => ipcRenderer.invoke("estado-bot"),
  accionBot: (orden) => ipcRenderer.invoke("accion-bot", orden),
  carpetaBot: () => ipcRenderer.invoke("carpeta-bot"),
  elegirCarpetaBot: () => ipcRenderer.invoke("elegir-carpeta-bot"),
  sala: (texto) => ipcRenderer.invoke("sala", texto),
  panel: (abierto) => ipcRenderer.invoke("panel", abierto),
  enfocarJuego: () => ipcRenderer.invoke("enfocar-juego"),
  paginaClub: () => ipcRenderer.invoke("pagina-club"),
  reiniciarApp: () => ipcRenderer.invoke("reiniciar-app"),
  probarFestejo: (tipo) => ipcRenderer.invoke("probar-festejo", tipo),
  diagnostico: () => ipcRenderer.invoke("diagnostico"),
  estadoDiscord: () => ipcRenderer.invoke("estado-discord"),
  proximoPartido: () => ipcRenderer.invoke("proximo-partido"),
  favorita: (codigo) => ipcRenderer.invoke("favorita", codigo),
  auth: (accion) => ipcRenderer.invoke("auth", accion),
  alAbrirPanel: (fn) => ipcRenderer.on("abrir-panel", (e, nombre) => fn(nombre)),
  alRec: (fn) => ipcRenderer.on("rec", (e, rec) => fn(rec)),
  mandarRec: (ruta, tipo) => ipcRenderer.invoke("mandar-rec", ruta, tipo),
  alDiscord: (fn) => ipcRenderer.on("discord", (e, estado) => fn(estado)),
  alJuego: (fn) => ipcRenderer.on("juego", (e, evento) => fn(evento)),
  alAjustes: (fn) => ipcRenderer.on("ajustes", (e, a) => fn(a)),
});
