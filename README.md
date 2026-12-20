# Wanoflix TV

Site TV-friendly (10-foot UI) pour parcourir le catalogue Wanoflix depuis le navigateur de votre téléviseur Samsung (Tizen) ou n'importe quel navigateur TV.

## Aperçu

- Interface "10 pieds" : gros texte, lignes horizontales, navigation aux flèches de la télécommande
- Accueil : tendances, films populaires, séries populaires, anime
- Catalogue Films / Séries avec pagination
- Recherche
- Fiche détail avec affiche, synopsis et bouton "Regarder sur Wanoflix" (ouvre wanoflix.cc)
- Site statique : aucun serveur nécessaire, hébergeable gratuitement sur **GitHub Pages**

## Prérequis : une clé API TMDB (gratuite)

Le site affiche les affiches et infos via [TMDB](https://www.themoviedb.org). La lecture elle-même se fait sur wanoflix.cc.

1. Allez sur https://www.themoviedb.org/settings/api et créez un compte gratuit.
2. Demandez une clé API v3 (Developer).
3. Ouvrez `app.js` et collez votre clé à la ligne `TMDB_KEY: ''`.
4. Enregistrez et rafraîchissez.

## Héberger sur GitHub Pages (gratuit)

1. Créez un dépôt public sur GitHub, par exemple `wanoflix-tv`.
2. Uploadez tous les fichiers de ce dossier à la racine du dépôt :
   - `index.html`
   - `style.css`
   - `app.js`
   - `manifest.webmanifest`
   - `404.html`
3. Dans le dépôt GitHub : **Settings → Pages → Build and deployment → Source** = "Deploy from a branch", branch = `main` (ou `master`), dossier = `/ (root)`. Cliquez sur Save.
4. Quelques instants plus tard, votre site est en ligne à l'adresse :
   `https://<votre-pseudo>.github.io/wanoflix-tv/`

## Ouvrir sur votre Samsung TV

1. Allumez la TV et ouvrez le navigateur Internet (Samsung Internet).
2. Allez sur l'adresse GitHub Pages ci-dessus.
3. Naviguez avec les flèches de la télécommande :
   - ← / → : se déplacer dans une ligne
   - ↑ / ↓ : passer à la ligne suivante
   - OK / Entrée : ouvrir une fiche
   - Retour : revenir à l'écran précédent

## Structure

```
index.html      coque de l'app + sections (accueil, catalogue, recherche, détail)
style.css       UI 10-foot (thème sombre, gros focus, lignes horizontales)
app.js          logique : appels TMDB, routage, navigation télécommande
404.html        fallback GitHub Pages pour conserver l'URL de la route
manifest.webmanifest PWA (installable)
```

## Notes

- Ce site est une interface de navigation : il ne héberge aucune vidéo. Les boutons de lecture renvoient vers wanoflix.cc.
- CORS : l'API TMDB autorise les appels depuis le navigateur, donc ça fonctionne directement depuis GitHub Pages sans backend.
- Si vous changez de clé TMDB, modifiez `app.js` et redeployez.
