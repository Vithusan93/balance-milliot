// Processus principal : il parle au port série (COM) de la balance
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { SerialPort } = require("serialport");
const { autoUpdater } = require("electron-updater");

let fenetre = null;
let port = null;
let tampon = "";
let minuteur = null;

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 900,
    height: 700,
    title: "Balance Milliot",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  fenetre.removeMenu();
  fenetre.loadFile("index.html");
}

function envoyer(canal, donnees) {
  if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send(canal, donnees);
}

// Une "trame" = un message complet de la balance.
// On coupe sur retour à la ligne, ou après 150 ms de silence (certaines balances n'envoient pas de fin de ligne).
function viderTampon() {
  const texte = tampon.trim();
  tampon = "";
  if (texte) envoyer("trame", texte);
}

ipcMain.handle("lister-ports", async () => {
  const ports = await SerialPort.list();
  return ports.map((p) => ({
    path: p.path,
    nom: [p.manufacturer, p.friendlyName].filter(Boolean).join(" · ") || p.path,
  }));
});

ipcMain.handle("ouvrir", async (_e, reglages) => {
  if (port && port.isOpen) await new Promise((ok) => port.close(() => ok()));
  return new Promise((ok) => {
    port = new SerialPort(
      {
        path: reglages.path,
        baudRate: Number(reglages.baudRate),
        dataBits: Number(reglages.dataBits),
        parity: reglages.parity,
        stopBits: Number(reglages.stopBits),
      },
      (err) => ok(err ? { ok: false, erreur: err.message } : { ok: true })
    );
    port.on("data", (morceau) => {
      // On retire les caractères de contrôle (STX, ETX…) sauf les fins de ligne
      const texte = morceau.toString("latin1");
      envoyer("brut", morceau.toString("hex").match(/../g).join(" "));
      for (const c of texte) {
        if (c === "\r" || c === "\n" || c === "\x03") viderTampon();
        else if (c >= " ") tampon += c;
      }
      clearTimeout(minuteur);
      minuteur = setTimeout(viderTampon, 150);
    });
    port.on("close", () => envoyer("etat", "ferme"));
    port.on("error", (err) => envoyer("erreur", err.message));
  });
});

ipcMain.handle("fermer", async () => {
  if (port && port.isOpen) await new Promise((ok) => port.close(() => ok()));
  return true;
});

// Envoie une commande à la balance (certaines ne donnent le poids que sur demande)
ipcMain.handle("ecrire", async (_e, hex) => {
  if (!port || !port.isOpen) return false;
  const octets = Buffer.from(hex.replace(/[^0-9a-f]/gi, ""), "hex");
  if (octets.length === 0) return false;
  return new Promise((ok) => port.write(octets, (err) => ok(!err)));
});

ipcMain.handle("version", () => app.getVersion());

// ---------- Mises à jour : le client décide ----------
// Rien n'est téléchargé ni installé sans son accord.
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true; // seulement pour une version déjà acceptée et téléchargée
let verificationManuelle = false;

function texteNotes(notes) {
  if (!notes) return "";
  const brut = Array.isArray(notes) ? notes.map((n) => n.note || "").join("\n") : String(notes);
  return brut.replace(/<[^>]+>/g, "").trim();
}

function verifierMisesAJour(manuelle = false) {
  if (!app.isPackaged) {
    if (manuelle) envoyer("maj", { etape: "dev" });
    return;
  }
  verificationManuelle = manuelle;
  autoUpdater.checkForUpdates().catch(() => {});
}

autoUpdater.on("checking-for-update", () => {
  if (verificationManuelle) envoyer("maj", { etape: "verification" });
});
autoUpdater.on("update-available", (info) =>
  envoyer("maj", {
    etape: "disponible",
    version: info.version,
    actuelle: app.getVersion(),
    notes: texteNotes(info.releaseNotes),
  })
);
autoUpdater.on("update-not-available", () => {
  if (verificationManuelle) envoyer("maj", { etape: "a-jour", version: app.getVersion() });
});
autoUpdater.on("download-progress", (p) =>
  envoyer("maj", {
    etape: "telechargement",
    pourcent: p.percent,
    recu: p.transferred,
    total: p.total,
    vitesse: p.bytesPerSecond,
  })
);
autoUpdater.on("update-downloaded", (info) => envoyer("maj", { etape: "prete", version: info.version }));
autoUpdater.on("error", (err) => {
  if (verificationManuelle || autoUpdater.isUpdaterActive()) {
    envoyer("maj", { etape: "erreur", message: err.message });
  }
});

ipcMain.handle("maj-verifier", () => verifierMisesAJour(true));
ipcMain.handle("maj-telecharger", () => autoUpdater.downloadUpdate().catch(() => {}));
ipcMain.handle("maj-installer", async () => {
  if (port && port.isOpen) await new Promise((ok) => port.close(() => ok()));
  autoUpdater.quitAndInstall(false, true);
});

app.whenReady().then(() => {
  creerFenetre();
  setTimeout(() => verifierMisesAJour(false), 3000);
  setInterval(() => verifierMisesAJour(false), 4 * 60 * 60 * 1000);
});

app.on("window-all-closed", () => {
  if (port && port.isOpen) port.close();
  app.quit();
});
