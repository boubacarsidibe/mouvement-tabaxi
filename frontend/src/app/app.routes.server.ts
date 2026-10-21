import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Pages écrites en dur dans le HTML à la construction du site, pour que Google (et les aperçus de liens) lisent
 * leur contenu sans exécuter de JavaScript. Les autres pages (connexion, espace membre, bureau, pages à lien
 * personnel) dépendent de la session ou de l'API : elles restent rendues dans le navigateur.
 * Toute nouvelle page publique s'ajoute ici, dans `app.routes.ts` et dans `public/sitemap.xml`.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'adherer', renderMode: RenderMode.Prerender },
  { path: 'confidentialite', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
