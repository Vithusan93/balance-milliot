// Pont sécurisé entre la fenêtre et le processus principal
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("balance", {
  listerPorts: () => ipcRenderer.invoke("lister-ports"),
  ouvrir: (reglages) => ipcRenderer.invoke("ouvrir", reglages),
  fermer: () => ipcRenderer.invoke("fermer"),
  ecrire: (hex) => ipcRenderer.invoke("ecrire", hex),
  surTrame: (fn) => ipcRenderer.on("trame", (_e, t) => fn(t)),
  surBrut: (fn) => ipcRenderer.on("brut", (_e, t) => fn(t)),
  surEtat: (fn) => ipcRenderer.on("etat", (_e, t) => fn(t)),
  version: () => ipcRenderer.invoke("version"),
  surMaj: (fn) => ipcRenderer.on("maj", (_e, t) => fn(t)),
  majVerifier: () => ipcRenderer.invoke("maj-verifier"),
  majTelecharger: () => ipcRenderer.invoke("maj-telecharger"),
  majInstaller: () => ipcRenderer.invoke("maj-installer"),
  surErreur: (fn) => ipcRenderer.on("erreur", (_e, t) => fn(t)),
});
