// Lo que la barra de arriba puede pedirle a la app.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("river", {
  ajustes: () => ipcRenderer.invoke("ajustes"),
  guardarAjustes: (cambios) => ipcRenderer.invoke("guardar-ajustes", cambios),
  canciones: () => ipcRenderer.invoke("canciones"),
  abrirCanciones: () => ipcRenderer.invoke("abrir-canciones"),
  estadoBot: () => ipcRenderer.invoke("estado-bot"),
  accionBot: (orden) => ipcRenderer.invoke("accion-bot", orden),
  sala: (texto) => ipcRenderer.invoke("sala", texto),
  enfocarJuego: () => ipcRenderer.invoke("enfocar-juego"),
  diagnostico: () => ipcRenderer.invoke("diagnostico"),
  desplegar: (abierto) => ipcRenderer.invoke("desplegar", abierto),  // agranda la barra mientras hay un menú abierto
  alAtajo: (fn) => ipcRenderer.on("atajo", (e, cual) => fn(cual)),
  alJuego: (fn) => ipcRenderer.on("juego", (e, evento) => fn(evento)),
});
