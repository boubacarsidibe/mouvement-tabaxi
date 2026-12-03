import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { PasswordService } from '../core/password.service';
import { UiIcon } from '../shared/ui-icon';

@Component({
  selector: 'app-auth-page',
  imports: [RouterLink, UiIcon],
  template: `
    <main class="login-canvas">
      <img class="login-backdrop" src="hero-tabaxi-900.webp" alt="" aria-hidden="true" />
      <div class="login-shell">
        <section class="login-art" aria-label="Le Mouvement TABAXI">
          <img
            class="login-art-image"
            src="hero-tabaxi.jpg"
            srcset="hero-tabaxi-900.webp 900w, hero-tabaxi-1800.webp 1800w"
            sizes="(min-width: 901px) 1800px, 900px"
            width="1800"
            height="675"
            fetchpriority="high"
            decoding="async"
            alt="Illustration TABAXI : des citoyennes et des citoyens regardent Dakar, la carte du Sénégal dans le ciel"
          />
          <div class="login-chip">
            <a class="login-chip-logo" routerLink="/" aria-label="Accueil TABAXI">
              <img src="logo-tabaxi-transparent.png" alt="Mouvement TABAXI" />
            </a>
            <span class="login-chip-sep" aria-hidden="true"></span>
            <a class="login-chip-back" routerLink="/"
              ><ui-icon name="arrow-left" /><span>Retour à l’accueil</span></a
            >
          </div>
          <div class="login-badge">
            <span class="login-badge-outline">Espace</span>
            <span class="login-badge-gold">Membres TABAXI</span>
            <span class="login-badge-roles">Membres · Coordonnateurs · Fondateurs</span>
          </div>
        </section>

        <section class="login-panel">
          <img class="login-panel-texture" src="hero-tabaxi-900.webp" alt="" aria-hidden="true" />
          <div class="login-panel-inner">
            @if (isForgot && submitted()) {
              <div class="login-sent" role="status">
                <span class="login-sent-icon"><ui-icon name="check" /></span>
                <h1>Vérifiez votre messagerie</h1>
                <p>Si un compte correspond à cette adresse, un courriel vient d’être envoyé.</p>
                <a class="login-primary" routerLink="/connexion">Retour à la connexion</a>
              </div>
            } @else {
              <form class="login-form" (submit)="submit($event)">
                <p class="login-eyebrow">{{ isForgot ? 'Réinitialisation' : 'Connexion' }}</p>
                <h1>{{ isForgot ? 'Retrouver votre accès.' : 'Heureux de vous revoir.' }}</h1>
                <p class="login-intro">
                  {{
                    isForgot
                      ? 'Indiquez l’adresse courriel associée à votre compte. Nous vous enverrons un lien valable pendant une heure.'
                      : 'Utilisez votre adresse courriel et le mot de passe que vous avez choisi.'
                  }}
                </p>
                @if (notice) {
                  <p class="form-notice" role="status">
                    <ui-icon name="clock" /><span>{{ notice }}</span>
                  </p>
                }
                @if (error()) {
                  <p class="form-alert" role="alert">
                    <ui-icon name="alert" /><span>{{ error() }}</span>
                  </p>
                }
                <label class="login-label">
                  Adresse courriel
                  <span class="login-field"
                    ><ui-icon name="mail" /><input
                      type="email"
                      name="email"
                      autocomplete="email"
                      placeholder="prenom.nom@exemple.com"
                      required
                  /></span>
                </label>
                @if (!isForgot) {
                  <label class="login-label">
                    Mot de passe
                    <span class="login-field"
                      ><ui-icon name="lock" /><input
                        id="password"
                        [type]="showPassword() ? 'text' : 'password'"
                        name="password"
                        autocomplete="current-password"
                        placeholder="Votre mot de passe"
                        required /><button
                        class="login-eye"
                        type="button"
                        aria-controls="password"
                        [attr.aria-pressed]="showPassword()"
                        [attr.aria-label]="
                          showPassword() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                        "
                        (click)="togglePassword()"
                      >
                        <ui-icon [name]="showPassword() ? 'eye-off' : 'eye'" /></button
                    ></span>
                  </label>
                  <div class="login-inline">
                    <label class="login-remember"
                      ><input type="checkbox" name="remember" /><span>Rester connecté</span></label
                    >
                    <a routerLink="/mot-de-passe-oublie">Mot de passe oublié ?</a>
                  </div>
                }
                <button class="login-primary" type="submit" [disabled]="busy()">
                  @if (isForgot) {
                    {{ busy() ? 'Envoi…' : 'Envoyer le lien' }}
                  } @else {
                    {{ busy() ? 'Connexion…' : 'Se connecter' }}
                    <ui-icon name="arrow-right" />
                  }
                </button>
                @if (isForgot) {
                  <a class="login-ghost" routerLink="/connexion"
                    ><ui-icon name="arrow-left" /> Retour à la connexion</a
                  >
                } @else {
                  <p class="login-divider">
                    <span><strong>Pas encore</strong> membre ?</span>
                  </p>
                  <a class="login-secondary" routerLink="/adherer"
                    ><ui-icon name="user-plus" /> Déposer une demande d’adhésion</a
                  >
                }
              </form>
            }
            <p class="login-secure">
              <ui-icon name="shield" /> Connexion sécurisée · session fermée après 30 minutes sans
              activité
            </p>
          </div>
        </section>
      </div>
    </main>
  `,
})
export class AuthPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly passwords = inject(PasswordService);
  protected readonly isForgot = this.route.snapshot.data['mode'] === 'forgot';
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly showPassword = signal(false);
  protected readonly notice =
    this.route.snapshot.queryParamMap.get('motif') === 'inactivite'
      ? 'Votre session a été fermée après 30 minutes sans activité. Reconnectez-vous.'
      : '';

  protected togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    this.error.set('');
    this.busy.set(true);
    try {
      if (this.isForgot) {
        await this.passwords.forgot(String(data.get('email') ?? '').trim());
        this.submitted.set(true);
        return;
      }
      const user = await this.auth.login(
        String(data.get('email') ?? '').trim(),
        String(data.get('password') ?? ''),
        data.get('remember') === 'on',
      );
      await this.router.navigateByUrl(this.nextUrl() ?? this.auth.homeFor(user));
    } catch (error) {
      this.error.set(readProblem(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Page demandée avant la connexion, seulement si elle appartient au site. */
  private nextUrl(): string | null {
    const next = this.route.snapshot.queryParamMap.get('suivant');
    return next && next.startsWith('/') && !next.startsWith('//') && next !== '/connexion'
      ? next
      : null;
  }
}
