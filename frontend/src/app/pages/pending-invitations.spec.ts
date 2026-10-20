import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PendingInvitations } from './pending-invitations';

const ITEM = {
  id: 'a1b2c3d4e5f6a7b8c9d0e1f2',
  email: 'erreur@gmal.com',
  first_name: 'Babacar',
  last_name: 'Diouf',
  role: 'fondateur',
  role_label: 'Membre fondateur',
  territory: null,
  invited_by: 'Ibrahima Sow',
  created_at: '2026-10-18T12:07:00Z',
  expires_at: '2026-10-25T12:07:00Z',
  expired: false,
};
const LIST = '/api/auth/invitations/pending/';

@Component({ template: '<app-pending-invitations />', imports: [PendingInvitations] })
class Host {}

describe('Invitations en attente', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  // Les tests partent d'un encadré déplié ; celui du repli le replie lui-même.
  beforeEach(async () => {
    localStorage.setItem('tabaxi.encadre.invitations-en-attente', '1');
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
    localStorage.removeItem('tabaxi.encadre.invitations-en-attente');
  });

  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(label));

  it('liste les invitations qui attendent', async () => {
    http.expectOne(LIST).flush([ITEM, { ...ITEM, id: 'autre', email: 'vieux@example.org', expired: true }]);
    await settle();
    expect(root.textContent).toContain('erreur@gmal.com');
    expect(root.textContent).toContain('par Ibrahima Sow');
    expect(root.textContent).toContain('Expirée');
  });

  it('se replie : titre, compteur et bouton restent, la liste disparaît', async () => {
    http.expectOne(LIST).flush([ITEM]);
    await settle();
    const toggle = () => root.querySelector('.admin-panel-toggle') as HTMLButtonElement;
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    toggle().click();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.admin-panel-toggle .count')?.textContent).toContain('1');
    expect(root.textContent).toContain('Inviter au bureau');
    expect(root.textContent).not.toContain('erreur@gmal.com');
    expect(localStorage.getItem('tabaxi.encadre.invitations-en-attente')).toBe('0');
    toggle().click();
    await settle();
    expect(root.textContent).toContain('erreur@gmal.com');
  });

  it('dit qu’il n’y en a aucune', async () => {
    http.expectOne(LIST).flush([]);
    await settle();
    expect(root.textContent).toContain('Aucune invitation en attente.');
  });

  it('demande une confirmation avant d’annuler, puis annule', async () => {
    http.expectOne(LIST).flush([ITEM]);
    await settle();
    button('Annuler l’invitation')!.click();
    await settle();
    // Rien n'est envoyé tant que l'annulation n'est pas confirmée.
    http.expectNone(`/api/auth/invitations/${ITEM.id}/cancel/`);
    button('Confirmer l’annulation')!.click();
    const request = http.expectOne(`/api/auth/invitations/${ITEM.id}/cancel/`);
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    http.expectOne(LIST).flush([]);
    await settle();
    expect(root.textContent).toContain('est annulée');
    expect(root.textContent).toContain('Aucune invitation en attente.');
  });

  it('permet de garder l’invitation', async () => {
    http.expectOne(LIST).flush([ITEM]);
    await settle();
    button('Annuler l’invitation')!.click();
    await settle();
    button('Garder')!.click();
    await settle();
    expect(button('Annuler l’invitation')).toBeDefined();
    expect(button('Confirmer l’annulation')).toBeUndefined();
  });

  it('affiche l’erreur du serveur', async () => {
    http.expectOne(LIST).flush([ITEM]);
    await settle();
    button('Annuler l’invitation')!.click();
    await settle();
    button('Confirmer l’annulation')!.click();
    http
      .expectOne(`/api/auth/invitations/${ITEM.id}/cancel/`)
      .flush({ detail: 'Cette invitation n’existe plus ou a déjà été acceptée.' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(root.textContent).toContain('Cette invitation n’existe plus');
  });
});
