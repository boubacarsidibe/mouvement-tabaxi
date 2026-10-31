import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withNoIncrementalHydration } from '@angular/platform-browser';
import { TitleStrategy, provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { SeoTitleStrategy } from './core/seo';

// Dates et nombres en français (« samedi 24 octobre 2026 »).
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: LOCALE_ID, useValue: 'fr' },
    provideBrowserGlobalErrorListeners(),
    // Sans ce réglage, les liens du menu (#apropos, #comment-adherer…) changent l'adresse mais ne font pas défiler la page.
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
    // Le client HTTP renvoie seul le jeton anti-CSRF : cookie XSRF-TOKEN, en-tête X-XSRF-TOKEN,
    // les noms que le serveur Django attend.
    provideHttpClient(withInterceptors([authInterceptor])),
    // Les pages publiques sont écrites en dur à la construction du site : le navigateur les reprend sans les refaire.
    // Sans hydratation incrémentale (inutilisée ici) : elle ajouterait un script écrit dans chaque page, que la
    // politique de contenu (script-src 'self') refuserait.
    provideClientHydration(withNoIncrementalHydration()),
    // Titre, description, adresse canonique et aperçus de partage de chaque page (voir `core/seo.ts`).
    { provide: TitleStrategy, useClass: SeoTitleStrategy },
  ],
};
