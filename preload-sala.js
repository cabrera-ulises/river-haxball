// La ventana de la sala (la página headless oficial de Haxball). El script de River Camp le avisa a la app
// el link de la sala, cuántos hay y la rec cuando se corta. Nada más: esta página no puede pedirle otra cosa a la app.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("riverHost", {
  enviar: (evento) => ipcRenderer.send("sala-evento", evento),
});
