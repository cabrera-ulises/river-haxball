const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("guia", { volver: () => ipcRenderer.send("ss-volver"), alNota: (fn) => ipcRenderer.on("nota", (e, t) => fn(t)) });
