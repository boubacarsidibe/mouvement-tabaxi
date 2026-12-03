import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { InvitationInfo, InvitationService } from '../core/invitation.service';
import { AccessFrame, initialsOf } from '../shared/access-frame';
import { PasswordPair } from '../shared/password-pair';
import { UiIcon } from '../shared/ui-icon';

type Step = 'checking' | 'form' | 'refused';

@Component({
  selector: 'app-invitation-page',
  imports: [AccessFrame, PasswordPair, RouterLink, UiIcon],
  template: `
    <app-access-frame
      outline="Bureau"
      gold="exécutif TABAXI"
      roles="Coordonnateurs · Membres fondateurs"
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
            <p class="login-eyebrow">Invitation inutilisable</p>
            <h1>{{ error() }}</h1>
            <p class="access-intro">
              Les invitations sont valables 7 jours et ne servent qu’une fois. Demandez à un membre
              fondateur de vous en renvoyer une.
            </p>
            <a class="login-secondary" routerLink="/connexion"
              >Se connecter <ui-icon name="arrow-right"
            /></a>
          </div>
        }
        @default {
          <form class="access-form" (submit)="submit($event)">
            <p class="login-eyebrow">Invitation</p>
            <h1>Rejoindre le bureau exécutif.</h1>
            <p class="access-intro">
              Choisissez votre mot de passe pour activer votre accès. L’invitation est valable 7
              jours.
            </p>
            @if (info(); as person) {
              <div class="access-who">
                <span class="access-initials" aria-hidden="true">{{
                  initials(person.first_name, person.last_name)
                }}</span>
                <span
                  ><strong>{{ person.first_name }} {{ person.last_name }}</strong
                  ><small
                    >{{ person.role_label }}
                    @if (person.territory_name) {
                      · {{ person.territory_name }}
                    }
                  </small></span
                >
              </div>
            }
            @if (error()) {
              <p class="form-alert" role="alert">
                <ui-icon name="alert" /><span>{{ error() }}</span>
              </p>
            }
            <app-password-pair [errors]="fieldErrors()" />
            <button class="login-primary" type="submit" [disabled]="busy()">
              {{ busy() ? 'Enregistrement…' : 'Accepter l’invitation' }}
              @if (!busy()) {
                <ui-icon name="arrow-right" />
              }
            </button>
            <p class="login-secure">
              <ui-icon name="shield" /> L’invitation ne sert qu’une fois · vos données restent
              protégées
            </p>
          </form>
        }
      }
    </app-access-frame>
  `,
})
export class InvitationPage {
  private readonly invitations = inject(InvitationService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly info = signal<InvitationInfo | null>(null);
  protected readonly initials = initialsOf;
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
      this.error.set('Cette invitation n’est pas valide. Vérifiez que le lien est complet.');
      this.step.set('refused');
      return;
    }
    try {
      this.info.set(await this.invitations.check(this.token));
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
      const user = await this.invitations.accept(
        this.token,
        String(data.get('password') ?? ''),
        String(data.get('passwordConfirm') ?? ''),
      );
      this.auth.signedIn(user);
      await this.router.navigateByUrl(this.auth.homeFor(user));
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
