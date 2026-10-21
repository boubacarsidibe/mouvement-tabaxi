import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { WhatsappPanel } from './whatsapp-panel';

const LINK = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv?s=sw&p=a&mlu=4&ilr=4';
const KEY = 'tabaxi.encadre.groupe-whatsapp';

@Component({ template: '<app-whatsapp-panel />', imports: [WhatsappPanel] })
class Host {}

describe('Groupe WhatsApp (développeur)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(async () => {
    localStorage.setItem(KEY, '1');
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'comptes', component: Host }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/comptes');
    root = harness.routeNativeElement as HTMLElement;
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(KEY);
  });

  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
  const input = () => root.querySelector('input[name="url"]') as HTMLInputElement;
  const type = (value: string) => {
    input().value = value;
    input().dispatchEvent(new Event('input'));
  };

  async function load(whatsapp_url: string | null) {
    http.expectOne('/api/community/').flush({ whatsapp_url });
    await settle();
  }

  it('montre le lien actuel dans le champ et propose de le tester', async () => {
    await load(LINK);
    expect(input().value).toBe(LINK);
    expect(root.textContent).toContain('Actif');
    expect(root.querySelector('.whatsapp-current a')?.getAttribute('href')).toBe(LINK);
    expect(button('Retirer le lien')).toBeDefined();
  });

  it('dit qu’aucun lien n’est réglé', async () => {
    await load(null);
    expect(root.textContent).toContain('Aucun lien');
    expect(button('Retirer le lien')).toBeUndefined();
    expect(root.querySelector('.whatsapp-current')).toBeNull();
  });

  it('enregistre le lien saisi', async () => {
    await load(null);
    type(`  ${LINK}  `);
    button('Enregistrer')!.click();
    const request = http.expectOne('/api/community/whatsapp/');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ url: LINK });
    request.flush({ whatsapp_url: LINK });
    await settle();
    expect(root.textContent).toContain('Lien enregistré');
    expect(root.textContent).toContain('Actif');
  });

  it('affiche le refus du serveur sur un lien qui n’est pas celui d’un groupe', async () => {
    await load(null);
    type('https://example.org/x');
    button('Enregistrer')!.click();
    http
      .expectOne('/api/community/whatsapp/')
      .flush({ url: ['Saisissez le lien d’invitation du groupe, de la forme https://chat.whatsapp.com/… .'] }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(root.textContent).toContain('Saisissez le lien d’invitation du groupe');
    expect(root.textContent).not.toContain('Lien enregistré');
  });

  it('retire le lien', async () => {
    await load(LINK);
    button('Retirer le lien')!.click();
    const request = http.expectOne('/api/community/whatsapp/');
    expect(request.request.body).toEqual({ url: '' });
    request.flush({ whatsapp_url: null });
    await settle();
    expect(root.textContent).toContain('Lien retiré');
    expect(root.textContent).toContain('Aucun lien');
    expect(input().value).toBe('');
  });

  it('se replie en retenant le choix', async () => {
    await load(LINK);
    const toggle = () => root.querySelector('.admin-panel-toggle') as HTMLButtonElement;
    toggle().click();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('input[name="url"]')).toBeNull();
    expect(root.textContent).toContain('Groupe WhatsApp');
    expect(localStorage.getItem(KEY)).toBe('0');
  });
});
