// Fenêtre : choix du port, affichage du poids en direct
const $ = (id) => document.getElementById(id);
let connecte = false;
let repetition = null;

function journal(texte) {
  const j = $("journal");
  const heure = new Date().toLocaleTimeString("fr-FR");
  j.textContent += `[${heure}] ${texte}\n`;
  const lignes = j.textContent.split("\n");
  if (lignes.length > 300) j.textContent = lignes.slice(-300).join("\n");
  j.scrollTop = j.scrollHeight;
}

function majStatut(on) {
  connecte = on;
  $("statut").textContent = on ? "Connectée" : "Déconnectée";
  $("statut").className = "pastille " + (on ? "on" : "off");
  $("connecter").textContent = on ? "Déconnecter" : "Connecter";
}

async function actualiserPorts() {
  const ports = await window.balance.listerPorts();
  const choix = $("port");
  const avant = choix.value;
  choix.innerHTML = "";
  if (ports.length === 0) {
    choix.innerHTML = "<option value=''>Aucun port trouvé</option>";
    return;
  }
  for (const p of ports) {
    const o = document.createElement("option");
    o.value = p.path;
    o.textContent = p.nom === p.path ? p.path : `${p.path} – ${p.nom}`;
    choix.appendChild(o);
  }
  if (ports.some((p) => p.path === avant)) choix.value = avant;
}

// Cherche un poids dans le message reçu, par exemple "ST,GS,+0001.235kg" ou "  1235 g"
function lirePoids(trame) {
  const m = trame.match(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g)?/i);
  if (!m) return null;
  let valeur = parseFloat(m[1].replace(/\s/g, "").replace(",", "."));
  const unite = (m[2] || "").toLowerCase();
  if (unite === "g") valeur = valeur / 1000;
  else if (!unite && !/[.,]/.test(m[1])) valeur = valeur / 1000; // sans virgule ni unité : on suppose des grammes
  const instable = /\b(US|UNST|M)\b/i.test(trame) || /\?/.test(trame);
  return { kg: valeur, instable };
}

$("connecter").addEventListener("click", async () => {
  if (connecte) {
    await window.balance.fermer();
    arreterAuto();
    majStatut(false);
    journal("Déconnectée.");
    return;
  }
  if (!$("port").value) {
    journal("Choisissez d'abord un port.");
    return;
  }
  const reglages = {
    path: $("port").value,
    baudRate: $("baud").value,
    dataBits: $("bits").value,
    parity: $("parite").value,
    stopBits: $("stop").value,
  };
  try {
    localStorage.setItem("reglages", JSON.stringify({ ...reglages, auto: $("auto").checked, commande: $("commande").value }));
  } catch {}
  const r = await window.balance.ouvrir(reglages);
  if (r.ok) {
    majStatut(true);
    journal(`Connectée sur ${reglages.path} (${reglages.baudRate} bauds, ${reglages.dataBits} bits, parité ${reglages.parity}, ${reglages.stopBits} stop).`);
    if ($("auto").checked) demarrerAuto();
  } else {
    journal("Erreur : " + r.erreur);
  }
});

$("actualiser").addEventListener("click", actualiserPorts);
$("effacer").addEventListener("click", () => ($("journal").textContent = ""));

async function envoyerCommande() {
  const ok = await window.balance.ecrire($("commande").value);
  if (!ok) journal("Commande non envoyée (balance non connectée ou commande vide).");
}
function demarrerAuto() {
  arreterAuto();
  repetition = setInterval(envoyerCommande, 500);
}
function arreterAuto() {
  clearInterval(repetition);
  repetition = null;
}
$("envoyer").addEventListener("click", envoyerCommande);
$("auto").addEventListener("change", (e) => {
  if (e.target.checked && connecte) demarrerAuto();
  else arreterAuto();
});

window.balance.surTrame((trame) => {
  journal("Reçu : " + trame);
  const p = lirePoids(trame);
  if (!p) return;
  $("poids").textContent = p.kg.toFixed(3).replace(".", ",") + " kg";
  $("poids").className = p.instable ? "instable" : "";
  $("detail").textContent = `${Math.round(p.kg * 1000)} g` + (p.instable ? " · poids pas encore stable" : " · stable");
});
window.balance.surBrut((hex) => journal("Octets : " + hex));
window.balance.surEtat((etat) => {
  if (etat === "ferme") {
    majStatut(false);
    arreterAuto();
  }
});
window.balance.surErreur((msg) => journal("Erreur : " + msg));

window.balance.surMaj((texte) => ($("maj").textContent = texte));
window.balance.version().then((v) => ($("version").textContent = "v" + v));

$("autoConnexion").addEventListener("change", (e) => {
  try {
    localStorage.setItem("autoConnexion", e.target.checked ? "1" : "0");
  } catch {}
});

// Au démarrage : on remet les derniers réglages et on se reconnecte tout seul
async function demarrer() {
  await actualiserPorts();
  let reglages = null;
  try {
    reglages = JSON.parse(localStorage.getItem("reglages") || "null");
    $("autoConnexion").checked = localStorage.getItem("autoConnexion") !== "0";
  } catch {}
  if (!reglages) return;
  $("baud").value = reglages.baudRate;
  $("bits").value = reglages.dataBits;
  $("parite").value = reglages.parity;
  $("stop").value = reglages.stopBits;
  $("auto").checked = !!reglages.auto;
  if (reglages.commande) $("commande").value = reglages.commande;
  const portPresent = [...$("port").options].some((o) => o.value === reglages.path);
  if (portPresent) {
    $("port").value = reglages.path;
    if ($("autoConnexion").checked) $("connecter").click();
  } else {
    journal(`Le port ${reglages.path} utilisé la dernière fois n'est pas branché.`);
  }
}
demarrer();
