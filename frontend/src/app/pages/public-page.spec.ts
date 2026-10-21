import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PublicPage } from './public-page';

const WHATSAPP = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv';

describe('Page d’accueil', () => {
  let page: HTMLElement;
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '', component: PublicPage }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    page = harness.routeNativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  const links = () =>
    [...page.querySelectorAll('a[href]')].map((link) => link.getAttribute('href') ?? '');

  // Le lien du groupe est lu sans connexion : la page l'affiche à tout visiteur.
  async function answerCommunity(whatsapp_url: string | null) {
    http.expectOne('/api/community/').flush({ whatsapp_url });
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('ne mène directement ni à l’interface du bureau ni à l’espace membre', async () => {
    await answerCommunity(WHATSAPP);
    expect(links().filter((href) => /^\/(bureau|membre)(\/|$)/.test(href))).toEqual([]);
  });

  it('ne propose plus de cartes d’accès : l’en-tête garde Adhérer et Se connecter', async () => {
    await answerCommunity(null);
    expect(page.querySelectorAll('.role-row, .role-card').length).toBe(0);
    expect(links()).toContain('/adherer');
    expect(links()).toContain('/connexion');
  });

  it('n’affiche ni actualités ni programmes inventés', async () => {
    await answerCommunity(null);
    const text = page.textContent ?? '';
    for (const invented of [
      'Saint-Louis accueille',
      'arbres plantés à Ziguinchor',
      'écoles de Thiès',
      'Brigades citoyennes',
      'Éducation civique',
      'Autonomie des femmes',
      'Actualités',
    ]) {
      expect(text).not.toContain(invented);
    }
    expect(page.querySelector('#actualites')).toBeNull();
    expect(links().some((href) => href.includes('#actualites'))).toBe(false);
  });

  it('le lien « Découvrir les programmes » mène à une section qui existe', async () => {
    await answerCommunity(null);
    expect(links()).toContain('/#programmes');
    expect(page.querySelector('#programmes')).not.toBeNull();
  });

  it('invite tout visiteur à rejoindre le groupe WhatsApp, sans connexion', async () => {
    await answerCommunity(WHATSAPP);
    const card = page.querySelector('.public-whatsapp .whatsapp-card');
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain('Rejoindre le groupe WhatsApp du mouvement');
    const join = card!.querySelector('a') as HTMLAnchorElement;
    expect(join.getAttribute('href')).toBe(WHATSAPP);
    expect(join.getAttribute('target')).toBe('_blank');
    expect(join.getAttribute('rel')).toContain('noopener');
  });

  it('n’affiche aucune carte WhatsApp tant qu’aucun lien n’est réglé', async () => {
    await answerCommunity(null);
    expect(page.querySelector('.whatsapp-card')).toBeNull();
    expect(links().some((href) => href.includes('whatsapp'))).toBe(false);
  });

  describe('référencement', () => {
    beforeEach(async () => {
      await answerCommunity(WHATSAPP);
    });

    it('a un seul titre principal, qui nomme le mouvement', () => {
      const titles = page.querySelectorAll('h1');
      expect(titles.length).toBe(1);
      expect(titles[0].textContent).toContain('Mouvement TABAXI');
    });

    it('ne saute aucun niveau de titre', () => {
      const levels = [...page.querySelectorAll('h1, h2, h3, h4')].map((title) =>
        Number(title.tagName.slice(1)),
      );
      expect(levels[0]).toBe(1);
      levels.forEach((level, index) => {
        if (index > 0) expect(level - levels[index - 1], `titre n° ${index + 1}`).toBeLessThanOrEqual(1);
      });
    });

    it('décrit chaque image, et charge l’illustration de l’accueil en priorité avec sa taille', () => {
      for (const image of page.querySelectorAll('img')) {
        expect(image.getAttribute('alt')?.trim(), image.getAttribute('src') ?? '').toBeTruthy();
      }
      const hero = page.querySelector('.public-hero-art')!;
      expect(hero.getAttribute('fetchpriority')).toBe('high');
      expect(hero.getAttribute('width')).toBe('1800');
      expect(hero.getAttribute('height')).toBe('675');
      expect(page.querySelector('.public-footer img')?.getAttribute('loading')).toBe('lazy');
    });

    it('explique comment adhérer et répond aux questions courantes, avec des liens explicites', () => {
      const steps = page.querySelectorAll('#comment-adherer ol > li');
      expect(steps.length).toBe(3);
      expect(page.querySelectorAll('#questions article').length).toBeGreaterThanOrEqual(5);
      const join = page.querySelector('#comment-adherer a[href="/adherer"]');
      expect(join?.textContent).toContain('demande d’adhésion');
      expect(page.querySelector('#questions a[href="/confidentialite"]')?.textContent).toContain(
        'confidentialité',
      );
      expect(page.querySelector('#questions a[href^="mailto:tabaxi.senegal"]')).not.toBeNull();
    });
  });
});
