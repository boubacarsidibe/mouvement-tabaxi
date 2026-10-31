import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CommunityService } from '../core/community.service';
import { WhatsappLink } from './whatsapp-link';

const LINK = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv';

@Component({
  template: '<app-whatsapp-link variant="card" /><app-whatsapp-link variant="nav" /><app-whatsapp-link variant="button" />',
  imports: [WhatsappLink],
})
class Host {}

@Component({
  template: '<app-whatsapp-link variant="outline" /><app-whatsapp-link variant="outline-light" />',
  imports: [WhatsappLink],
})
class OutlineHost {}

describe('Lien du groupe WhatsApp', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function show(whatsapp_url: string | null) {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    // Trois emplacements, une seule lecture : le lien est demandé une fois par session.
    http.expectOne('/api/community/').flush({ whatsapp_url });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('propose le lien partout où il est placé, dans un nouvel onglet', async () => {
    const root = await show(LINK);
    const links = Array.from(root.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.length).toBe(3);
    for (const link of links) {
      expect(link.getAttribute('href')).toBe(LINK);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    expect(root.textContent).toContain('Rejoindre le groupe WhatsApp du mouvement');
    expect(root.textContent).toContain('Groupe WhatsApp');
    expect(root.querySelector('.whatsapp-card')).not.toBeNull();
  });

  it('propose un bouton à contour, pour fond clair ou fond sombre, vers le même lien', async () => {
    const fixture = TestBed.createComponent(OutlineHost);
    fixture.detectChanges();
    http.expectOne('/api/community/').flush({ whatsapp_url: LINK });
    await fixture.whenStable();
    fixture.detectChanges();
    const [dark, light] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')) as HTMLAnchorElement[];
    expect(dark.classList).toContain('btn-outline-dark');
    expect(light.classList).toContain('btn-outline-light');
    for (const link of [dark, light]) {
      expect(link.getAttribute('href')).toBe(LINK);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.textContent).toContain('Rejoindre le groupe WhatsApp');
    }
  });

  it('n’affiche rien tant qu’aucun lien n’est réglé', async () => {
    const root = await show(null);
    expect(root.querySelectorAll('a').length).toBe(0);
    expect(root.querySelector('.whatsapp-card')).toBeNull();
  });

  it('n’affiche rien quand le serveur ne répond pas, sans erreur', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    http.expectOne('/api/community/').flush({ detail: 'Indisponible' }, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(0);
  });

  it('retient le lien réglé par le développeur sans nouvelle lecture', async () => {
    const root = await show(null);
    const service = TestBed.inject(CommunityService);
    const saving = service.saveWhatsapp(LINK);
    http.expectOne('/api/community/whatsapp/').flush({ whatsapp_url: LINK });
    await saving;
    expect(service.whatsapp()).toBe(LINK);
    expect(root).toBeDefined();
  });
});

describe('Lien du groupe WhatsApp à la construction du site', () => {
  it('ne lit rien auprès du serveur : le lien n’est pas écrit dans le HTML des pages publiques', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'server' }],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    http.expectNone('/api/community/');
    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(0);
    http.verify();
  });
});
