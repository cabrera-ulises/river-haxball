const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("guia", { volver: () => ipcRenderer.send("ss-volver"), sacar: () => ipcRenderer.invoke("ss-sacar"), carpeta: () => ipcRenderer.send("ss-carpeta"),
  alNota: (fn) => ipcRenderer.on("nota", (e, t) => fn(t)) });
