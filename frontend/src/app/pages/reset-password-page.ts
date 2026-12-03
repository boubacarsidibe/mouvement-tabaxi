import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { PasswordService } from '../core/password.service';
import { AccessFrame } from '../shared/access-frame';
import { PasswordPair } from '../shared/password-pair';
import { UiIcon } from '../shared/ui-icon';

type Step = 'checking' | 'form' | 'done' | 'refused';

@Component({
  selector: 'app-reset-password-page',
  imports: [AccessFrame, PasswordPair, RouterLink, UiIcon],
  template: `
    <app-access-frame
      outline="Espace"
      gold="Membres TABAXI"
      roles="Membres · Coordonnateurs · Fondateurs"
    >
      @switch (step()) {
        @case ('checking') {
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
        }
        @case ('refused') {
          <div class="access-state" role="alert">
            <span class="login-sent-icon is-bad" aria-hidden="true"><ui-icon name="alert" /></span>
            <p class="login-eyebrow">Lien inutilisable</p>
            <h1>{{ error() }}</h1>
            <p class="access-intro">
              Les liens de réinitialisation sont valables une heure et ne servent qu’une fois.
              Demandez-en un nouveau : il arrive en quelques minutes.
            </p>
            <a class="login-primary" routerLink="/mot-de-passe-oublie"
              >Demander un nouveau lien <ui-icon name="arrow-right"
            /></a>
          </div>
        }
        @case ('done') {
          <div class="access-state" role="status">
            <span class="login-sent-icon" aria-hidden="true"><ui-icon name="check" /></span>
            <p class="login-eyebrow">C’est fait</p>
            <h1>Mot de passe modifié.</h1>
            <p class="access-intro">
              Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
            </p>
            <a class="login-primary" routerLink="/connexion"
              >Se connecter <ui-icon name="arrow-right"
            /></a>
          </div>
        }
        @default {
          <form class="access-form" (submit)="submit($event)">
            <p class="login-eyebrow">Réinitialisation</p>
            <h1>Choisir un nouveau mot de passe.</h1>
            <p class="access-intro">
              Le lien reçu par courriel est valable une heure et ne sert qu’une fois.
            </p>
            @if (error()) {
              <p class="form-alert" role="alert">
                <ui-icon name="alert" /><span>{{ error() }}</span>
              </p>
            }
            <app-password-pair [errors]="fieldErrors()" />
            <button class="login-primary" type="submit" [disabled]="busy()">
              {{ busy() ? 'Enregistrement…' : 'Enregistrer le mot de passe' }}
              @if (!busy()) {
                <ui-icon name="arrow-right" />
              }
            </button>
            <p class="login-secure">
              <ui-icon name="shield" /> Le lien ne sert qu’une fois · vos données restent protégées
            </p>
          </form>
        }
      }
    </app-access-frame>
  `,
})
export class ResetPasswordPage {
  private readonly passwords = inject(PasswordService);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('jeton') ?? '';
  protected readonly step = signal<Step>('checking');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fieldErrors = signal<Record<string, string>>({});

  constructor() {
    void this.check();
  }

  private async check(): Promise<void> {
    if (!this.token) {
      this.error.set('Ce lien n’est pas valide. Vérifiez qu’il est complet.');
      this.step.set('refused');
      return;
    }
    try {
      await this.passwords.check(this.token);
      this.step.set('form');
    } catch (error) {
      this.error.set(readProblem(error).message);
      this.step.set('refused');
    }
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    this.error.set('');
    this.fieldErrors.set({});
    this.busy.set(true);
    try {
      await this.passwords.reset(
        this.token,
        String(data.get('password') ?? ''),
        String(data.get('passwordConfirm') ?? ''),
      );
      this.step.set('done');
    } catch (error) {
      const problem = readProblem(error);
      if (problem.status === 404 || problem.status === 410) {
        this.error.set(problem.message);
        this.step.set('refused');
      } else {
        this.error.set(problem.message);
        this.fieldErrors.set(problem.fields);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
