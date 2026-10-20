import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../core/auth.service';
import { TEST_DEVELOPER } from '../core/testing';
import { ManagersPanel } from './managers-panel';

const ROW = {
  id: '6f1c2a7e-3b9d-4c51-9a8e-2d4f0b7c1e93',
  number: 'TBX-2026-00012',
  first_name: 'Mamadou',
  last_name: 'Diop',
  email: 'mamadou@example.org',
  role: 'coordonnateur',
  role_label: 'Coordonnateur',
  territory: null,
  joined_on: '2026-03-12',
  status: 'actif',
  status_label: 'Actif',
  is_manager: false,
};
const PAGE = (results: unknown[]) => ({ count: results.length, next: null, previous: null, results });

@Component({ template: '<app-managers-panel />', imports: [ManagersPanel] })
class Host {}

describe('Gestionnaires des adhésions', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  async function mount(open: boolean | null) {
    localStorage.removeItem('tabaxi.encadre.gestionnaires');
    if (open !== null) localStorage.setItem('tabaxi.encadre.gestionnaires', open ? '1' : '0');
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'comptes', component: Host }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).signedIn(TEST_DEVELOPER);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/comptes');
    root = harness.routeNativeElement as HTMLElement;
  }

  // Les tests partent d'un encadré déplié ; ceux du repli le montent eux-mêmes.
  beforeEach(async () => mount(true));

  afterEach(() => {
    http.verify();
    localStorage.removeItem('tabaxi.encadre.gestionnaires');
  });

  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
  const managersRequest = () =>
    http.expectOne((r) => r.url === '/api/members/' && r.params.get('manager') === 'true');
  const candidatesRequest = () =>
    http.expectOne((r) => r.url === '/api/members/' && r.params.get('manager') === 'false');

  it('liste les gestionnaires actuels et propose d’en retirer', async () => {
    managersRequest().flush(PAGE([{ ...ROW, is_manager: true }]));
    await settle();
    expect(root.textContent).toContain('Mamadou Diop');
    expect(button('Retirer')).toBeDefined();
  });

  it('dit qu’il n’y a aucun gestionnaire', async () => {
    managersRequest().flush(PAGE([]));
    await settle();
    expect(root.textContent).toContain('Aucun gestionnaire pour le moment');
  });

  it('choisit un compte existant comme gestionnaire', async () => {
    managersRequest().flush(PAGE([]));
    await settle();
    button('Ajouter un gestionnaire')!.click();
    const request = candidatesRequest();
    expect(request.request.params.get('role')).toBe('coordonnateur,fondateur');
    expect(request.request.params.get('status')).toBe('actif');
    request.flush(PAGE([ROW, { ...ROW, id: 'autre', email: TEST_DEVELOPER.email, first_name: 'Boubacar' }]));
    await settle();
    expect(root.textContent).toContain('Mamadou Diop');
    // Le développeur ne se propose pas lui-même.
    expect(root.textContent).not.toContain('Boubacar');
    button('Choisir')!.click();
    const post = http.expectOne(`/api/members/${ROW.id}/manager/`);
    expect(post.request.body).toEqual({ manager: true });
    post.flush({ ...ROW, is_manager: true });
    await settle();
    managersRequest().flush(PAGE([{ ...ROW, is_manager: true }]));
    await settle();
    candidatesRequest().flush(PAGE([]));
    await settle();
    expect(root.textContent).toContain('Mamadou Diop est maintenant gestionnaire des adhésions.');
  });

  it('retire la marque de gestionnaire', async () => {
    managersRequest().flush(PAGE([{ ...ROW, is_manager: true }]));
    await settle();
    button('Retirer')!.click();
    const post = http.expectOne(`/api/members/${ROW.id}/manager/`);
    expect(post.request.body).toEqual({ manager: false });
    post.flush({ ...ROW, is_manager: false });
    await settle();
    managersRequest().flush(PAGE([]));
    await settle();
    expect(root.textContent).toContain('n’est plus gestionnaire');
  });

  it('affiche l’erreur du serveur', async () => {
    managersRequest().flush(PAGE([]));
    await settle();
    button('Ajouter un gestionnaire')!.click();
    candidatesRequest().flush(PAGE([ROW]));
    await settle();
    button('Choisir')!.click();
    http
      .expectOne(`/api/members/${ROW.id}/manager/`)
      .flush({ detail: 'Ce compte est désactivé.', code: 'inactive_account' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(root.textContent).toContain('Ce compte est désactivé.');
  });

  it('se replie et se déplie, en retenant le choix', async () => {
    managersRequest().flush(PAGE([{ ...ROW, is_manager: true }]));
    await settle();
    const toggle = () => root.querySelector('.admin-panel-toggle') as HTMLButtonElement;
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    toggle().click();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    // Replié : le titre, le compteur et le bouton restent, la liste et l'explication disparaissent.
    expect(root.querySelector('.admin-panel')?.classList).toContain('is-collapsed');
    expect(root.textContent).toContain('Gestionnaires des adhésions');
    expect(root.querySelector('.admin-panel-toggle .count')?.textContent).toContain('1');
    expect(button('Ajouter un gestionnaire')).toBeDefined();
    expect(root.textContent).not.toContain('Mamadou Diop');
    expect(root.textContent).not.toContain('Seuls les gestionnaires acceptent');
    expect(localStorage.getItem('tabaxi.encadre.gestionnaires')).toBe('0');
    toggle().click();
    await settle();
    expect(root.textContent).toContain('Mamadou Diop');
    expect(localStorage.getItem('tabaxi.encadre.gestionnaires')).toBe('1');
  });

  it('s’ouvre quand on ajoute un gestionnaire', async () => {
    managersRequest().flush(PAGE([]));
    await settle();
    (root.querySelector('.admin-panel-toggle') as HTMLButtonElement).click();
    await settle();
    expect(root.textContent).not.toContain('Aucun gestionnaire pour le moment');
    button('Ajouter un gestionnaire')!.click();
    candidatesRequest().flush(PAGE([ROW]));
    await settle();
    expect(root.querySelector('.admin-panel-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(root.textContent).toContain('Mamadou Diop');
  });
});
