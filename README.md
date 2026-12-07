# Balance Milliot

Logiciel Windows qui lit le poids d'une balance (port série / USB) et l'affiche en direct.

## Installer chez un client
1. Ouvrir la page **Releases** du dépôt GitHub.
2. Télécharger le fichier `Balance.Milliot.Setup.x.y.z.exe` et le lancer.
3. Si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même** (le logiciel n'est pas signé).

Le logiciel se met ensuite à jour tout seul.

## Publier une mise à jour
1. Modifier le code.
2. Changer `"version"` dans `package.json` (ex. `1.0.0` → `1.0.1`).
3. Dans le terminal :
   ```
   git add .
   git commit -m "Version 1.0.1"
   git push
   ```
4. GitHub fabrique l'installateur (onglet **Actions**, 5 à 10 minutes) et le publie dans **Releases**.
5. Les logiciels déjà installés le téléchargent et l'installent à leur prochaine fermeture.

Si le numéro de version n'a pas changé, GitHub ne publie rien.

## Développer
```
npm install
npm start
```
