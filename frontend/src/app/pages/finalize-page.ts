import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiProblem, readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { PHOTO_TOO_LARGE, PhotoService } from '../core/photo.service';
import { RegistrationLinkInfo, RegistrationService } from '../core/registration.service';
import { AccessFrame, initialsOf } from '../shared/access-frame';
import { PasswordPair } from '../shared/password-pair';
import { UiIcon } from '../shared/ui-icon';

@Component({
  selector: 'app-finalize-page',
  imports: [AccessFrame, PasswordPair, RouterLink, UiIcon],
  template: `
    <app-access-frame [wide]="true" [step]="3" outline="Bienvenue" gold="au Mouvement TABAXI">
      @if (loading()) {
        <div class="access-state" role="status">
          <span class="login-sent-icon" aria-hidden="true"
            ><ui-icon class="access-spin" name="loader"
          /></span>
          <p class="login-eyebrow">Un instant</p>
          <h1>Vérification de votre lien…</h1>
          <p class="access-intro">
            Nous vérifions que le lien reçu par courriel est toujours valable.
          </p>
        </div>
      } @else if (link(); as info) {
        <form class="access-form" (submit)="submit($event)">
          <p class="login-eyebrow">Profil membre</p>
          <h1>Finalisez votre adhésion, {{ info.first_name }}.</h1>
          <p class="access-intro">Votre demande est acceptée : il reste quelques informations.</p>
          <div class="access-who">
            <span class="access-initials" aria-hidden="true">{{
              initials(info.first_name, info.last_name)
            }}</span>
            <span
              ><strong>{{ info.first_name }} {{ info.last_name }}</strong
              ><small>{{ info.email }} · {{ info.territory.path }}</small></span
            >
          </div>

          @if (error()) {
            <p class="form-alert" role="alert">
              <ui-icon name="alert" /><span>{{ error() }}</span>
            </p>
          }

          <label class="login-label">
            Adresse complète
            <span class="login-field"
              ><ui-icon name="home" /><input
                name="address"
                autocomplete="street-address"
                maxlength="255"
                placeholder="Numéro, rue, quartier, ville"
                required
                [attr.aria-invalid]="fieldErrors()['address'] ? 'true' : null"
            /></span>
            @if (fieldErrors()['address']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
          <div class="access-grid">
            <label class="login-label">
              <span>Téléphone <small>(facultatif)</small></span>
              <span class="login-field"
                ><ui-icon name="phone" /><input
                  type="tel"
                  name="phone"
                  autocomplete="tel"
                  placeholder="+221 77 000 00 00"
                  [attr.aria-invalid]="fieldErrors()['phone'] ? 'true' : null"
              /></span>
              @if (fieldErrors()['phone']; as message) {
                <span class="field-error" role="alert">{{ message }}</span>
              }
            </label>
            <div class="login-label">
              <span aria-hidden="true">Photo de profil</span>
              <label class="access-photo">
                <span class="access-photo-icon" aria-hidden="true"><ui-icon name="camera" /></span>
                <span class="access-photo-text"
                  ><strong>{{ photoName() || 'Choisir une photo' }}</strong
                  ><small>JPG ou PNG · les photos lourdes sont réduites avant l’envoi</small></span
                >
                <input
                  class="access-file"
                  type="file"
                  name="photo"
                  accept="image/jpeg,image/png"
                  aria-label="Photo de profil"
                  required
                  (change)="photoChosen($event)"
                  [attr.aria-invalid]="fieldErrors()['photo'] ? 'true' : null"
                />
              </label>
              @if (preparingPhoto()) {
                <small role="status">Préparation de la photo…</small>
              }
              @if (fieldErrors()['photo']; as message) {
                <span class="field-error" role="alert">{{ message }}</span>
              }
            </div>
          </div>
          <app-password-pair
            label="Créer un mot de passe"
            [sideBySide]="true"
            [errors]="fieldErrors()"
          />
          <label class="access-check"
            ><input type="checkbox" name="rules" required /><span
              >J’accepte les statuts et le règlement intérieur du Mouvement TABAXI.</span
            >
            @if (fieldErrors()['accept_rules']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>

          <button class="login-primary" type="submit" [disabled]="busy()">
            {{ busy() ? 'Création du compte…' : 'Finaliser mon adhésion' }}
            @if (!busy()) {
              <ui-icon name="arrow-right" />
            }
          </button>
          <p class="login-secure">
            <ui-icon name="shield" /> Lien à usage unique · il expire le
            {{ expiry(info.expires_at) }}
          </p>
        </form>
      } @else {
        <div class="access-state" role="alert">
          <span class="login-sent-icon is-bad" aria-hidden="true"><ui-icon name="alert" /></span>
          <p class="login-eyebrow">Lien inutilisable</p>
          <h1>{{ problem()?.message }}</h1>
          @if (problem()?.code === 'link_used') {
            <p class="access-intro">
              Votre compte est déjà créé : connectez-vous avec votre adresse courriel et votre mot
              de passe.
            </p>
            <a class="login-primary" routerLink="/connexion"
              >Me connecter <ui-icon name="arrow-right"
            /></a>
          } @else {
            <a class="login-ghost" routerLink="/"
              ><ui-icon name="arrow-left" /> Retour à l’accueil</a
            >
          }
        </div>
      }
    </app-access-frame>
  `,
})
export class FinalizePage {
  private readonly registration = inject(RegistrationService);
  private readonly photos = inject(PhotoService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('jeton') ?? '';

  protected readonly loading = signal(true);
  protected readonly link = signal<RegistrationLinkInfo | null>(null);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly preparingPhoto = signal(false);
  protected readonly photoName = signal('');
  protected readonly initials = initialsOf;
  /** Photo choisie, réduite pendant que la personne remplit le reste du formulaire. */
  private photo: Promise<File | null> | null = null;

  constructor() {
    void this.check();
  }

  private async check(): Promise<void> {
    try {
      this.link.set(await this.registration.check(this.token));
    } catch (error) {
      const problem = readProblem(error);
      this.problem.set(
        this.token
          ? problem
          : { ...problem, message: 'Ce lien est incomplet. Ouvrez le lien reçu par courriel.' },
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected expiry(iso: string): string {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Dakar',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  }

  protected photoChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.photoName.set(file?.name ?? '');
    this.fieldErrors.update(({ photo: _removed, ...rest }) => rest);
    if (!file) {
      this.photo = null;
      return;
    }
    this.preparingPhoto.set(true);
    const photo = this.photos.prepare(file).then(
      (reduced) => reduced,
      () => {
        input.value = '';
        this.photoName.set('');
        this.fieldErrors.update((errors) => ({ ...errors, photo: PHOTO_TOO_LARGE }));
        return null;
      },
    );
    this.photo = photo;
    void photo.then(() => {
      if (this.photo === photo) this.preparingPhoto.set(false);
    });
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    let photo = data.get('photo') as File;
    if (this.photo) {
      this.busy.set(true);
      const reduced = await this.photo;
      if (!reduced) {
        // Une photo trop lourde a déjà son message sous le champ.
        this.busy.set(false);
        return;
      }
      photo = reduced;
    }
    const body = new FormData();
    body.set('token', this.token);
    body.set('address', String(data.get('address') ?? '').trim());
    body.set('phone', String(data.get('phone') ?? '').trim());
    body.set('photo', photo);
    body.set('password', String(data.get('password') ?? ''));
    body.set('password_confirm', String(data.get('passwordConfirm') ?? ''));
    body.set('accept_rules', data.get('rules') === 'on' ? 'true' : 'false');

    this.error.set('');
    this.fieldErrors.set({});
    this.busy.set(true);
    try {
      const result = await this.registration.complete(body);
      this.auth.signedIn(result.user);
      await this.router.navigateByUrl('/membre');
    } catch (error) {
      const problem = readProblem(error);
      if (
        problem.code === 'link_used' ||
        problem.code === 'link_expired' ||
        problem.code === 'invalid_link'
      ) {
        this.link.set(null);
        this.problem.set(problem);
      } else {
        this.error.set(problem.message);
        this.fieldErrors.set(problem.fields);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
