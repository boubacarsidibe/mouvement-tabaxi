import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RenderMode } from '@angular/ssr';
import vercel from '../../../vercel.json';
import { routes } from '../app.routes';
import { serverRoutes } from '../app.routes.server';
import { SITE_URL, SeoData, SeoTitleStrategy, structuredData } from './seo';

@Component({ template: '' })
class Blank {}

const PUBLIC: SeoData = { description: 'Description de la page publique.' };
const HOME: SeoData = { description: 'Description de l’accueil.', structuredData: true };

describe('Référencement', () => {
  let harness: RouterTestingHarness;

  const head = () => document.head;
  const meta = (selector: string) =>
    head().querySelector<HTMLMetaElement>(selector)?.content ?? null;
  const canonical = () =>
    head().querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Blank, title: 'Accueil — Test', data: { seo: HOME } },
          { path: 'adherer', component: Blank, title: 'Adhérer — Test', data: { seo: PUBLIC } },
          { path: 'connexion', component: Blank, title: 'Connexion — Test' },
        ]),
        { provide: TitleStrategy, useClass: SeoTitleStrategy },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    head()
      .querySelectorAll(
        'meta[name="robots"], meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], script#donnees-structurees',
      )
      .forEach((element) => element.remove());
  });

  it('écrit le titre, la description et l’adresse canonique d’une page publique', async () => {
    await harness.navigateByUrl('/adherer?source=lien#haut');
    expect(document.title).toBe('Adhérer — Test');
    expect(meta('meta[name="description"]')).toBe(PUBLIC.description);
    expect(meta('meta[name="robots"]')).toContain('index, follow');
    // Ni paramètres ni ancre dans l'adresse canonique : une seule adresse par page.
    expect(canonical()).toBe(`${SITE_URL}/adherer`);
  });

  it('prépare l’aperçu de partage avec une image absolue de 1200 × 630', async () => {
    await harness.navigateByUrl('/adherer');
    expect(meta('meta[property="og:title"]')).toBe('Adhérer — Test');
    expect(meta('meta[property="og:description"]')).toBe(PUBLIC.description);
    expect(meta('meta[property="og:url"]')).toBe(`${SITE_URL}/adherer`);
    expect(meta('meta[property="og:site_name"]')).toBe('Mouvement TABAXI');
    expect(meta('meta[property="og:locale"]')).toBe('fr_FR');
    expect(meta('meta[property="og:image"]')).toBe(`${SITE_URL}/partage-tabaxi.jpg`);
    expect(meta('meta[property="og:image:width"]')).toBe('1200');
    expect(meta('meta[property="og:image:height"]')).toBe('630');
    expect(meta('meta[property="og:image:alt"]')).toBeTruthy();
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(meta('meta[name="twitter:image"]')).toBe(`${SITE_URL}/partage-tabaxi.jpg`);
  });

  it('l’accueil porte l’adresse « / » et les données structurées, les autres pages non', async () => {
    await harness.navigateByUrl('/');
    expect(canonical()).toBe(`${SITE_URL}/`);
    expect(head().querySelectorAll('script#donnees-structurees').length).toBe(1);

    await harness.navigateByUrl('/adherer');
    expect(head().querySelector('script#donnees-structurees')).toBeNull();

    await harness.navigateByUrl('/');
    expect(head().querySelectorAll('script#donnees-structurees').length).toBe(1);
  });

  it('une page sans description de référencement n’est pas indexée et n’a pas d’adresse canonique', async () => {
    await harness.navigateByUrl('/adherer');
    expect(canonical()).not.toBeNull();

    await harness.navigateByUrl('/connexion');
    expect(document.title).toBe('Connexion — Test');
    expect(meta('meta[name="robots"]')).toBe('noindex, nofollow');
    expect(canonical()).toBeNull();
    expect(head().querySelector('script#donnees-structurees')).toBeNull();
  });

  it('ne répète jamais une balise en changeant de page', async () => {
    for (const url of ['/', '/adherer', '/', '/connexion', '/adherer'])
      await harness.navigateByUrl(url);
    for (const selector of [
      'meta[name="robots"]',
      'meta[name="description"]',
      'meta[property="og:title"]',
      'link[rel="canonical"]',
    ]) {
      expect(head().querySelectorAll(selector).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('Données structurées', () => {
  const graph = (structuredData() as { '@graph': Record<string, unknown>[] })['@graph'];
  const organisation = graph.find((item) => item['@type'] === 'Organization')!;

  it('décrit l’organisation et le site avec ce que le site publie déjà', () => {
    expect(graph.map((item) => item['@type'])).toEqual(['Organization', 'WebSite']);
    expect(organisation['name']).toBe('Mouvement TABAXI');
    expect(organisation['url']).toBe(`${SITE_URL}/`);
    expect(organisation['email']).toBe('tabaxi.senegal@gmail.com');
    expect(JSON.stringify(organisation)).toContain(`${SITE_URL}/logo-tabaxi-transparent.png`);
  });

  it('n’invente ni adresse, ni téléphone, ni réseau social, ni chiffre', () => {
    const json = JSON.stringify(structuredData());
    for (const invented of [
      'telephone',
      'address',
      'sameAs',
      'foundingDate',
      'numberOfEmployees',
      'aggregateRating',
      'review',
    ]) {
      expect(json).not.toContain(invented);
    }
  });

  it('se lit comme du JSON valide', () => {
    expect(() => JSON.parse(JSON.stringify(structuredData()))).not.toThrow();
  });
});

describe('Pages publiques et pages privées', () => {
  const withSeo = routes.filter((route) => route.data?.['seo']);
  const publicPaths = withSeo.map((route) => route.path);
  const privatePaths = routes
    .filter((route) => !route.data?.['seo'] && route.path !== '**')
    .map((route) => route.path!);

  it('seules l’accueil, l’adhésion et la confidentialité sont indexables', () => {
    expect(publicPaths).toEqual(['', 'adherer', 'confidentialite']);
  });

  it('chaque page indexable a un titre et une description de bonne longueur', () => {
    for (const route of withSeo) {
      const title = route.title as string;
      const description = (route.data!['seo'] as SeoData).description;
      expect(title.length, title).toBeLessThanOrEqual(65);
      expect(title).toContain('TABAXI');
      expect(description.length, description).toBeGreaterThanOrEqual(70);
      expect(description.length, description).toBeLessThanOrEqual(160);
    }
  });

  it('deux pages indexables n’ont ni le même titre ni la même description', () => {
    const titles = withSeo.map((route) => route.title);
    const descriptions = withSeo.map((route) => (route.data!['seo'] as SeoData).description);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('les pages indexables sont pré-rendues, les autres restent dans le navigateur', () => {
    const prerendered = serverRoutes
      .filter((route) => route.renderMode === RenderMode.Prerender)
      .map((route) => route.path);
    expect(prerendered).toEqual(publicPaths);
    expect(serverRoutes.at(-1)).toEqual({ path: '**', renderMode: RenderMode.Client });
  });

  it('chaque page privée porte l’en-tête « noindex » chez l’hébergeur', () => {
    const sources = vercel.headers
      .filter((rule) =>
        rule.headers.some((h) => h.key === 'X-Robots-Tag' && h.value.includes('noindex')),
      )
      .map((rule) => rule.source);
    for (const path of privatePaths) {
      const direct = `/${path}`;
      const parent = `/${path.split('/')[0]}/:path*`;
      expect(sources.includes(direct) || sources.includes(parent), path).toBe(true);
    }
    // Rien de public n'est marqué « noindex ».
    for (const path of publicPaths) expect(sources).not.toContain(`/${path}`);
  });

  it('les pages non pré-rendues passent par la page « navigateur seul »', () => {
    const fallback = vercel.rewrites.find((rewrite) => !rewrite.source.startsWith('/api/'));
    expect(fallback?.destination).toBe('/index.csr.html');
    expect(vercel.rewrites[0].source).toBe('/api/(.*)');
  });
});
