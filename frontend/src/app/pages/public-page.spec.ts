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

  it('chaque lien du menu mène à une section qui existe', async () => {
    await answerCommunity(null);
    const menu = [...page.querySelectorAll('.home-top nav a')].map((link) => link.getAttribute('href') ?? '');
    expect(menu.length).toBeGreaterThanOrEqual(3);
    for (const href of menu) {
      expect(href, href).toMatch(/^\/#/);
      expect(page.querySelector(href.slice(1)), href).not.toBeNull();
    }
  });

  describe('lien du groupe WhatsApp', () => {
    it('est proposé à tout visiteur, sans connexion, en haut de page et dans l’appel final', async () => {
      await answerCommunity(WHATSAPP);
      for (const zone of ['.home-hero-actions', '.home-cta']) {
        const join = page.querySelector(`${zone} a[href="${WHATSAPP}"]`) as HTMLAnchorElement;
        expect(join, zone).not.toBeNull();
        expect(join.textContent).toContain('groupe WhatsApp');
        expect(join.getAttribute('target')).toBe('_blank');
        expect(join.getAttribute('rel')).toContain('noopener');
      }
    });

    it('n’apparaît nulle part tant qu’aucun lien n’est réglé', async () => {
      await answerCommunity(null);
      expect(links().some((href) => href.includes('whatsapp'))).toBe(false);
      expect(page.querySelector('.home-cta')?.textContent).not.toContain('WhatsApp');
    });
  });

  describe('mise en page', () => {
    beforeEach(async () => {
      await answerCommunity(WHATSAPP);
    });

    it('pose l’illustration en fond de l’en-tête, avec le titre par-dessus', () => {
      const hero = page.querySelector('.home-hero')!;
      const art = hero.querySelector('img.home-hero-art')!;
      expect(art).not.toBeNull();
      expect(art.getAttribute('fetchpriority')).toBe('high');
      expect(art.getAttribute('width')).toBe('1800');
      expect(art.getAttribute('height')).toBe('675');
      expect(hero.querySelector('h1')).not.toBeNull();
      expect(hero.querySelector('.home-hero-actions a[href="/adherer"]')?.textContent).toContain('adhérer');
    });

    it('reprend les quatre mots de la carte de membre dans un bandeau', () => {
      const words = [...page.querySelectorAll('.home-values li')].map((item) => item.textContent?.trim());
      expect(words).toEqual(['Engagement', 'Solidarité', 'Développement', 'Participation']);
    });

    it('n’empile pas de surtitres en majuscules devant chaque section', () => {
      expect(page.querySelector('.overline')).toBeNull();
    });

    it('montre la carte de membre dans les étapes pour adhérer', () => {
      const card = page.querySelector('#comment-adherer img')!;
      expect(card.getAttribute('alt')).toContain('carte de membre');
      expect(card.getAttribute('loading')).toBe('lazy');
    });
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
      expect(page.querySelector('.home-footer img')?.getAttribute('loading')).toBe('lazy');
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
