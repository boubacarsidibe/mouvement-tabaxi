import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * Adresse du site. Si le mouvement prend un nom de domaine, c'est ici (et dans `public/robots.txt` et
 * `public/sitemap.xml`) qu'il faut la changer : le script `verifier:index` contrôle que les trois concordent.
 */
export const SITE_URL = 'https://mouvement-tabaxi-app.vercel.app';
export const SITE_NAME = 'Mouvement TABAXI';
export const CONTACT_EMAIL = 'tabaxi.senegal@gmail.com';

/** Image de partage (réseaux sociaux, WhatsApp) : le logo sur l'illustration de l'accueil, en 1200 × 630. */
export const SHARE_IMAGE = {
  path: '/partage-tabaxi.jpg',
  width: 1200,
  height: 630,
  alt: 'Mouvement TABAXI : des citoyens réunis face à Dakar et aux territoires du Sénégal',
};

const SITE_DESCRIPTION =
  'Mouvement citoyen au Sénégal : des citoyens engagés pour des communautés plus fortes, plus solidaires et mieux organisées.';

/**
 * Ce qu'une page publique dit d'elle-même aux moteurs de recherche. Une route sans `data.seo` n'est jamais
 * indexée : l'espace connecté et les pages à lien personnel restent hors de Google même si on les oublie ici.
 */
export interface SeoData {
  description: string;
  /** Joint à la page les données structurées de l'organisation et du site (page d'accueil seulement). */
  structuredData?: boolean;
}

/** Données structurées (schema.org) : uniquement ce que le site publie déjà. */
export function structuredData(): object {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organisation`,
        name: SITE_NAME,
        alternateName: 'TABAXI',
        url: `${SITE_URL}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/logo-tabaxi-transparent.png`,
          width: 414,
          height: 221,
        },
        description: SITE_DESCRIPTION,
        email: CONTACT_EMAIL,
        areaServed: { '@type': 'Country', name: 'Sénégal' },
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'Contact',
          email: CONTACT_EMAIL,
          availableLanguage: 'fr',
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#site`,
        name: SITE_NAME,
        alternateName: 'TABAXI',
        url: `${SITE_URL}/`,
        inLanguage: 'fr',
        publisher: { '@id': `${SITE_URL}/#organisation` },
      },
    ],
  };
}

const LD_JSON_ID = 'donnees-structurees';

/** Balises de la page (description, adresse canonique, partage, robots) mises à jour à chaque navigation. */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  /** `path` : adresse de la page sans paramètres (« / », « /adherer »). */
  update(title: string, path: string, seo: SeoData | undefined): void {
    if (!seo) {
      // Page privée ou à lien personnel : on ne l'indexe pas, on ne la suit pas, et on n'annonce aucune adresse.
      this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
      this.setCanonical(null);
      this.setStructuredData(false);
      return;
    }

    const url = SITE_URL + path;
    const image = SITE_URL + SHARE_IMAGE.path;
    this.meta.updateTag({ name: 'robots', content: 'index, follow, max-image-preview:large' });
    this.meta.updateTag({ name: 'description', content: seo.description });
    this.setCanonical(url);

    const property = (name: string, content: string) =>
      this.meta.updateTag({ property: name, content });
    property('og:type', 'website');
    property('og:site_name', SITE_NAME);
    property('og:locale', 'fr_FR');
    property('og:title', title);
    property('og:description', seo.description);
    property('og:url', url);
    property('og:image', image);
    property('og:image:width', String(SHARE_IMAGE.width));
    property('og:image:height', String(SHARE_IMAGE.height));
    property('og:image:alt', SHARE_IMAGE.alt);

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: seo.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });
    this.meta.updateTag({ name: 'twitter:image:alt', content: SHARE_IMAGE.alt });

    this.setStructuredData(seo.structuredData === true);
  }

  private setCanonical(url: string | null): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (url === null) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  private setStructuredData(present: boolean): void {
    const head = this.document.head;
    let script = head.querySelector<HTMLScriptElement>(`script#${LD_JSON_ID}`);
    if (!present) {
      script?.remove();
      return;
    }
    if (!script) {
      script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('id', LD_JSON_ID);
      head.appendChild(script);
    }
    script.textContent = JSON.stringify(structuredData());
  }
}

/** Titre de l'onglet, et avec lui les balises de référencement de la page affichée. */
@Injectable({ providedIn: 'root' })
export class SeoTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly seo = inject(Seo);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot) ?? `${SITE_NAME} — Mouvement citoyen au Sénégal`;
    this.title.setTitle(title);
    this.seo.update(
      title,
      pathOf(snapshot.url),
      leafOf(snapshot).data['seo'] as SeoData | undefined,
    );
  }
}

function leafOf(snapshot: RouterStateSnapshot): ActivatedRouteSnapshot {
  let route = snapshot.root;
  while (route.firstChild) route = route.firstChild;
  return route;
}

/** « /adherer?x=1#haut » → « /adherer ». */
function pathOf(url: string): string {
  return url.split(/[?#]/)[0] || '/';
}
