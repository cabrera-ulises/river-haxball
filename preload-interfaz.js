// Lo que la interfaz de River Haxball (riel y paneles) puede pedirle a la app.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("river", {
  ajustes: () => ipcRenderer.invoke("ajustes"),
  guardarAjustes: (cambios) => ipcRenderer.invoke("guardar-ajustes", cambios),
  listar: (tipo) => ipcRenderer.invoke("listar", tipo),
  agregar: (tipo, archivos) => ipcRenderer.invoke("agregar", tipo, [...archivos].map((f) => webUtils.getPathForFile(f))),
  agregarDialogo: (tipo) => ipcRenderer.invoke("agregar-dialogo", tipo),
  borrar: (tipo, archivo) => ipcRenderer.invoke("borrar", tipo, archivo),
  abrirCarpeta: (tipo) => ipcRenderer.invoke("abrir-carpeta", tipo),
  estadoBot: () => ipcRenderer.invoke("estado-bot"),
  accionBot: (orden) => ipcRenderer.invoke("accion-bot", orden),
  sala: (texto) => ipcRenderer.invoke("sala", texto),
  panel: (abierto) => ipcRenderer.invoke("panel", abierto),
  enfocarJuego: () => ipcRenderer.invoke("enfocar-juego"),
  paginaClub: () => ipcRenderer.invoke("pagina-club"),
  reiniciarApp: () => ipcRenderer.invoke("reiniciar-app"),
  probarFestejo: (tipo) => ipcRenderer.invoke("probar-festejo", tipo),
  diagnostico: () => ipcRenderer.invoke("diagnostico"),
  estadoDiscord: () => ipcRenderer.invoke("estado-discord"),
  proximoPartido: () => ipcRenderer.invoke("proximo-partido"),
  alDiscord: (fn) => ipcRenderer.on("discord", (e, estado) => fn(estado)),
  alAtajo: (fn) => ipcRenderer.on("atajo", (e, cual) => fn(cual)),
  alJuego: (fn) => ipcRenderer.on("juego", (e, evento) => fn(evento)),
  alAjustes: (fn) => ipcRenderer.on("ajustes", (e, a) => fn(a)),
});
