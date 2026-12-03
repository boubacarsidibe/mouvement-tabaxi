import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../core/auth.service';
import { TEST_COORDINATOR, TEST_FOUNDER } from '../core/testing';
import { InvitationPage } from './invitation-page';
import { InviteForm } from './invite-form';

const INFO = {
  email: 'mamadou@example.org',
  first_name: 'Mamadou',
  last_name: 'Diop',
  role: 'coordonnateur',
  role_label: 'Coordonnateur',
  territory: 5,
  territory_name: 'Dakar',
  expires_at: '2026-10-30T10:00:00Z',
};
const MANAGED = [
  { id: 1, name: 'Sénégal', kind: 'pays', kind_label: 'Pays', path: 'Sénégal', parent: null, is_active: true },
  { id: 5, name: 'Dakar', kind: 'region', kind_label: 'Région', path: 'Sénégal › Dakar', parent: 1, is_active: true },
];

@Component({ selector: 'app-blank', template: '' })
class Blank {}

describe('Invitation au bureau', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'invitation', component: InvitationPage },
          { path: 'inviter', component: InviteForm },
          { path: 'bureau', component: Blank },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const root = () => harness.routeNativeElement as HTMLElement;
  const flush = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const submit = () =>
    root().querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
  function input(name: string, value: string) {
    (root().querySelector(`[name=${name}]`) as HTMLInputElement).value = value;
  }

  it('envoie l’invitation et confirme', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/inviter');
    http.expectOne('/api/territories/managed/').flush(MANAGED);
    await flush();
    input('first_name', 'Mamadou');
    input('last_name', 'Diop');
    input('email', 'mamadou@example.org');
    input('territory', '5');
    submit();
    const request = http.expectOne('/api/auth/invitations/');
    expect(request.request.body).toEqual({
      email: 'mamadou@example.org', first_name: 'Mamadou', last_name: 'Diop',
      role: 'coordonnateur', territory: 5,
    });
    request.flush({ ...INFO }, { status: 201, statusText: 'Created' });
    await flush();
    expect(root().textContent).toContain('Invitation envoyée à mamadou@example.org');
  });

  it('propose aussitôt une localité nouvellement ajoutée, pays compris, et distingue la région de la commune du même nom', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/inviter');
    http.expectOne('/api/territories/managed/').flush([
      ...MANAGED,
      { id: 6, name: 'Dakar', kind: 'commune', kind_label: 'Commune', path: 'Sénégal › Dakar › Dakar', parent: 5, is_active: true },
      { id: 7, name: 'Keur Massar', kind: 'commune', kind_label: 'Commune', path: 'Sénégal › Dakar › Keur Massar', parent: 5, is_active: true },
      { id: 8, name: 'France', kind: 'pays', kind_label: 'Pays', path: 'France', parent: null, is_active: true },
      { id: 9, name: 'Fermée', kind: 'region', kind_label: 'Région', path: 'Sénégal › Fermée', parent: 1, is_active: false },
      { id: 10, name: 'Sous Fermée', kind: 'commune', kind_label: 'Commune', path: 'Sénégal › Fermée › Sous Fermée', parent: 9, is_active: true },
    ]);
    await flush();
    const options = [...root().querySelectorAll<HTMLOptionElement>('select[name=territory] option')];
    const labels = options.map((option) => option.textContent!.trim());
    expect(labels).toEqual([
      'Aucun territoire', 'Sénégal (pays)', 'Dakar (région)', 'Dakar (commune)', 'Keur Massar (commune)', 'France (pays)',
    ]);
    input('first_name', 'Fatou');
    input('last_name', 'Sow');
    input('email', 'fatou@example.org');
    input('territory', '8');
    submit();
    const request = http.expectOne('/api/auth/invitations/');
    expect(request.request.body.territory).toBe(8);
    request.flush({ ...INFO, territory: 8, territory_name: 'France' }, { status: 201, statusText: 'Created' });
  });

  it('affiche l’échec d’envoi du courriel', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/inviter');
    http.expectOne('/api/territories/managed/').flush(MANAGED);
    await flush();
    input('first_name', 'Mamadou');
    input('last_name', 'Diop');
    input('email', 'mamadou@example.org');
    submit();
    http.expectOne('/api/auth/invitations/').flush(
      { detail: 'Le courriel d’invitation n’a pas pu être envoyé : aucun compte n’a été créé.', code: 'email_not_sent' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await flush();
    expect(root().textContent).toContain('aucun compte n’a été créé');
  });

  const PENDING = {
    email: ["Mamadou Diop a reçu une invitation le 12 novembre (expirée le 19 novembre) et ne l'a pas encore acceptée."],
    code: 'invitation_pending',
  };
  const resendButton = () =>
    [...root().querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Renvoyer l’invitation'),
    ) as HTMLButtonElement | undefined;

  async function inviteKnownAddress(answer: object) {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/inviter');
    http.expectOne('/api/territories/managed/').flush(MANAGED);
    await flush();
    input('first_name', 'Mamadou');
    input('last_name', 'Diop');
    input('email', 'mamadou@example.org');
    input('territory', '5');
    submit();
    http.expectOne('/api/auth/invitations/').flush(answer, { status: 400, statusText: 'Bad Request' });
    await flush();
  }

  it('propose de renvoyer une invitation restée sans réponse', async () => {
    await inviteKnownAddress(PENDING);
    expect(root().querySelector('.field-error')?.textContent).toContain(
      'a reçu une invitation le 12 novembre (expirée le 19 novembre)',
    );
    const resend = resendButton()!;
    expect(resend.type).toBe('button');
    resend.click();
    const request = http.expectOne('/api/auth/invitations/');
    expect(request.request.body).toEqual({
      email: 'mamadou@example.org', first_name: 'Mamadou', last_name: 'Diop',
      role: 'coordonnateur', territory: 5, resend: true,
    });
    request.flush({ ...INFO }, { status: 200, statusText: 'OK' });
    await flush();
    expect(root().textContent).toContain('Nouvelle invitation envoyée à mamadou@example.org');
    expect(resendButton()).toBeUndefined();
  });

  it('ne propose rien pour un compte déjà au bureau', async () => {
    await inviteKnownAddress({
      email: [
        "Cette adresse est celle d'un compte existant : Mamadou Diop, Coordonnateur (Dakar). L'invitation sert aux personnes qui n'ont pas encore de compte.",
      ],
    });
    expect(root().querySelector('.field-error')?.textContent).toContain('compte existant');
    expect(resendButton()).toBeUndefined();
    expect(promoteButton()).toBeUndefined();
  });

  it('retire le renvoi dès que le courriel change', async () => {
    await inviteKnownAddress(PENDING);
    const email = root().querySelector('input[name=email]') as HTMLInputElement;
    email.value = 'autre@example.org';
    email.dispatchEvent(new Event('input'));
    await flush();
    expect(resendButton()).toBeUndefined();
  });

  const PROMOTABLE = {
    email: [
      "Cette adresse est celle d'un compte existant : Awa Ndiaye, Membre simple (Pikine). Cette personne peut être nommée au bureau sans nouvelle invitation.",
    ],
    code: 'account_promotable',
    account: { name: 'Awa Ndiaye' },
  };
  // Bouton « Nommer … », proposé pour un membre qui a déjà un compte.
  const promoteButton = () =>
    [...root().querySelectorAll('button')].find((button) => button.textContent?.includes('Nommer')) as
      | HTMLButtonElement
      | undefined;

  it('nomme coordonnateur un membre qui a déjà un compte, sans invitation', async () => {
    await inviteKnownAddress(PROMOTABLE);
    const promote = promoteButton()!;
    expect(promote.type).toBe('button');
    expect(promote.textContent?.trim()).toBe('Nommer Awa Ndiaye coordonnateur');
    promote.click();
    const request = http.expectOne('/api/auth/invitations/');
    expect(request.request.body).toEqual({
      email: 'mamadou@example.org', first_name: 'Mamadou', last_name: 'Diop',
      role: 'coordonnateur', territory: 5, promote: true,
    });
    request.flush({ ...INFO, first_name: 'Awa', last_name: 'Ndiaye' }, { status: 200, statusText: 'OK' });
    await flush();
    expect(root().querySelector('.inline-success')?.textContent).toContain(
      'Awa Ndiaye est maintenant coordonnateur (Dakar).',
    );
    expect(promoteButton()).toBeUndefined();
  });

  it('nomme selon la fonction choisie', async () => {
    await inviteKnownAddress(PROMOTABLE);
    const role = root().querySelector('select[name=role]') as HTMLSelectElement;
    role.value = 'fondateur';
    role.dispatchEvent(new Event('change'));
    await flush();
    expect(promoteButton()!.textContent?.trim()).toBe('Nommer Awa Ndiaye membre fondateur');
  });

  it('retire la nomination dès que le courriel change', async () => {
    await inviteKnownAddress(PROMOTABLE);
    const email = root().querySelector('input[name=email]') as HTMLInputElement;
    email.value = 'autre@example.org';
    email.dispatchEvent(new Event('input'));
    await flush();
    expect(promoteButton()).toBeUndefined();
  });

  it('refuse une invitation expirée', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/invitation?jeton=abc');
    http.expectOne('/api/auth/invitation/check/').flush(
      { detail: 'Cette invitation a expiré : elle était valable 7 jours.', code: 'link_expired' },
      { status: 410, statusText: 'Gone' },
    );
    await flush();
    expect(root().textContent).toContain('Cette invitation a expiré');
  });

  it('ouvre la session et mène au bureau après l’acceptation', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/invitation?jeton=abc');
    http.expectOne('/api/auth/invitation/check/').flush(INFO);
    await flush();
    expect(root().textContent).toContain('Mamadou Diop');
    input('password', 'Bureau-executif-2026');
    input('passwordConfirm', 'Bureau-executif-2026');
    submit();
    const request = http.expectOne('/api/auth/invitation/accept/');
    expect(request.request.body.token).toBe('abc');
    request.flush(TEST_COORDINATOR, { status: 201, statusText: 'Created' });
    await flush();
    expect(TestBed.inject(AuthService).user()).toEqual(TEST_COORDINATOR);
    expect(TEST_FOUNDER.role).toBe('fondateur');
  });
});
