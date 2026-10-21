# Référencement (SEO)

Ce que fait le site pour être trouvé sur Google et pour bien s'afficher quand on partage un lien, et ce qui reste à faire en dehors du code. Personne ne peut garantir une place dans les résultats : le code rend le site facile à lire pour les moteurs de recherche, la position dépend ensuite du contenu, des liens depuis d'autres sites et du temps.

## Ce que fait le site

| Élément | Où | Détail |
|---|---|---|
| Pages écrites en dur | `app.routes.server.ts`, `angular.json` (`outputMode: static`) | À chaque `ng build`, l'accueil, `/adherer` et `/confidentialite` sont écrites en HTML complet (texte, titres, balises). Google lit leur contenu sans exécuter de JavaScript ; le navigateur les « reprend » ensuite (hydratation). Les autres pages restent rendues dans le navigateur. |
| Titre, description, adresse canonique, partage, `robots` | `core/seo.ts`, `data.seo` de chaque route dans `app.routes.ts` | Une route qui n'a pas de `seo` est servie en `noindex, nofollow` : on ne peut pas indexer une page par oubli. |
| Données structurées (JSON-LD) | `core/seo.ts`, accueil seulement | `Organization` et `WebSite` : nom, logo, courriel de contact, pays. Rien d'autre que ce que le site publie déjà. |
| Aperçu de partage | `public/partage-tabaxi.jpg` (1200 × 630) | Logo sur l'illustration de l'accueil ; balises Open Graph et Twitter Card. |
| `robots.txt`, `sitemap.xml` | `public/` | Les trois pages publiques dans le plan du site. L'espace membre, le bureau, les pages à lien personnel et `/api/` sont interdits d'exploration. |
| Vérification Google | `public/google63c3b88ee041384e.html` et balise `google-site-verification` dans `src/index.html` | Fichier et balise fournis par Google Search Console pour prouver que le site appartient au mouvement. À laisser en place : Google les revérifie, et les retirer ferait perdre la propriété. |
| En-tête `X-Robots-Tag: noindex` | `vercel.json` | Pour chaque page privée, en plus de la balise : fonctionne même sans JavaScript. `/connexion` et `/mot-de-passe-oublie` ne sont volontairement pas dans `robots.txt` : Google ne peut lire leur « noindex » que s'il a le droit de les ouvrir. |
| Pages non pré-rendues | `vercel.json` | Redirigées vers `index.csr.html` (le site sans contenu écrit), au lieu de `index.html` qui est maintenant l'accueil pré-rendue. |
| Images | `public/hero-tabaxi-*.webp` | L'illustration d'accueil existe en WebP de 900 et 1800 pixels (30 et 80 Ko au lieu de 176 Ko), chargée en priorité, avec sa taille déclarée. |

## Contrôler après une modification

```bash
cd frontend
npx ng test --watch=false
npm run build
npm run verifier:index
```

`verifier:index` lit le site construit : une seule balise `<h1>` par page, titre, description, adresse canonique, aperçu de partage, JSON-LD valide, aucun script exécutable dans les pages (la politique de contenu `script-src 'self'` les refuserait), `robots.txt` et `sitemap.xml` d'accord avec l'adresse du site (`SITE_URL` dans `core/seo.ts`) et avec les pages pré-rendues.

Les résultats de Lighthouse (mobile, sur la version construite, servie compressée comme sur Vercel) : accessibilité 100, bonnes pratiques 100, SEO 100, performance 89 sur l'accueil et 96 sur `/adherer`.

## Ajouter une page publique

1. La route dans `app.routes.ts`, avec `title` et `data: { seo: { description } }` (titre de 65 caractères au plus, description de 70 à 160).
2. `{ path: '…', renderMode: RenderMode.Prerender }` dans `app.routes.server.ts`, avant la ligne `**`.
3. L'adresse dans `public/sitemap.xml`.
4. Un seul `<h1>` dans la page, des titres sans saut de niveau, un texte alternatif sur chaque image.

Les tests (`core/seo.spec.ts`) et `verifier:index` échouent si l'une de ces étapes manque.

## Changer d'adresse (nom de domaine)

À faire en une seule fois, puis redéployer le site :

1. `SITE_URL` dans `frontend/src/app/core/seo.ts` ;
2. l'adresse dans `frontend/public/robots.txt` (ligne `Sitemap:`) et dans `frontend/public/sitemap.xml` ;
3. côté API (voir [DEPLOIEMENT.md](DEPLOIEMENT.md)) : `CORS_ALLOWED_ORIGINS` et `FRONTEND_URL` ;
4. dans Vercel, ajouter le domaine au projet `mouvement-tabaxi-app` et rediriger l'ancienne adresse `vercel.app` vers la nouvelle ;
5. dans Google Search Console, ajouter la nouvelle propriété, puis utiliser « Changement d'adresse » si l'ancienne est déjà connue de Google.

## Limites connues

- Une adresse inconnue renvoie encore la page d'accueil avec le code 200 (le site statique ne distingue pas une page privée d'une adresse fausse). Sans lien cassé vers le site, Google ne les rencontre pas.
- Le CSS (85 Ko, 15 Ko compressé) est commun à tout le site, y compris au bureau : il bloque l'affichage le temps de son chargement. Le découper par espace (public, membre, bureau) améliorerait encore la performance.
- Les pages de cet espace public ne contiennent que ce que le mouvement a déjà écrit. Pour apparaître sur des recherches comme « jeunesse » ou « engagement citoyen », il faudra des textes réels du mouvement (sa mission, ses valeurs, ses actions, des comptes rendus) : voir la marche à suivre du propriétaire ci-dessous.

## Marche à suivre pour le propriétaire (hors code)

1. **Google Search Console** (gratuit, https://search.google.com/search-console) : ajouter le site comme « propriété » de type *Préfixe d'URL* avec `https://mouvement-tabaxi-app.vercel.app`. Choisir la vérification « Balise HTML » ou « Fichier HTML » (le développeur ajoute alors la balise ou le fichier, en une petite modification). Une fois vérifié : menu *Sitemaps*, envoyer `sitemap.xml` ; menu *Inspection de l'URL*, saisir l'adresse de l'accueil, puis « Demander l'indexation ». Refaire de même pour `/adherer`.
2. **Un nom de domaine propre** (par exemple `tabaxi.org` ou un `.sn`) : plus facile à retenir, plus crédible, et il évite de changer d'adresse plus tard. Un `.sn` se demande au registre sénégalais (NIC Sénégal), qui indique les pièces à fournir ; un `.org` ou `.com` s'achète chez n'importe quel bureau d'enregistrement. Après l'achat, suivre « Changer d'adresse » ci-dessus. Mieux vaut le faire avant de communiquer largement l'adresse.
3. **Fiche Google** (Google Business Profile) : seulement si le mouvement a un lieu ou un local où l'on peut venir. Sans adresse physique, ce n'est pas adapté ; mieux vaut soigner Search Console.
4. **Liens vers le site depuis des pages existantes** : c'est ce qui compte le plus après le contenu. Mettre l'adresse dans la présentation de la page Facebook, du compte Instagram, X, TikTok, YouTube ou LinkedIn du mouvement, dans la description du groupe WhatsApp, dans la signature de la messagerie, sur les affiches. Demander à la presse locale, à des associations amies et aux coordonnateurs de citer le mouvement avec un lien.
5. **Publier régulièrement du contenu utile et vrai** : mission et valeurs du mouvement, comptes rendus des activités, présentation des coordonnateurs avec leur accord, réponses aux questions que se posent les futurs membres. Le développeur en fait des pages du site. Rien de fictif : Google et le public repèrent vite un contenu creux.
6. **Patience** : Google met quelques jours à quelques semaines à explorer le site, et plusieurs mois à lui donner une place durable. Chercher « Mouvement TABAXI » (le nom exact) peut donner la première place assez vite. « Tabaxi » seul sera difficile : c'est aussi le nom d'un peuple du jeu *Donjons et Dragons*, très présent dans les résultats. Les recherches très larges (« jeunesse », « mouvement citoyen Sénégal ») demandent beaucoup de contenu et de liens : viser le top 5 de ces recherches n'est pas une promesse que quelqu'un peut tenir.
