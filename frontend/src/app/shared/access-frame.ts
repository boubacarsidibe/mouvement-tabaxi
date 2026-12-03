import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiIcon } from './ui-icon';

/**
 * Cadre des pages d'accès (adhésion, finalisation, demande reçue, nouveau mot de passe, invitation) :
 * l'illustration occupe tout le cadre et le formulaire, projeté dans le panneau, flotte à droite.
 */
@Component({
  selector: 'app-access-frame',
  imports: [RouterLink, UiIcon],
  template: `
    <main class="access-canvas">
      <img class="login-backdrop" src="hero-tabaxi-900.webp" alt="" aria-hidden="true" />
      <div class="access-shell" [class.access-wide]="wide">
        <section class="access-art" aria-label="Le Mouvement TABAXI">
          <img
            class="access-art-image"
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
            <span class="login-badge-outline" [class.is-solid]="solid">{{ outline }}</span>
            <span class="login-badge-gold">{{ gold }}</span>
            @if (step) {
              <ol class="access-steps" aria-label="Étapes de l’adhésion">
                @for (name of steps; track name; let i = $index) {
                  <li
                    [class.is-done]="i + 1 < step"
                    [class.is-current]="i + 1 === step"
                    [attr.aria-current]="i + 1 === step ? 'step' : null"
                  >
                    <b>
                      @if (i + 1 < step) {
                        <ui-icon name="check" />
                      } @else {
                        {{ i + 1 }}
                      }
                    </b>
                    {{ name }}
                  </li>
                }
              </ol>
            } @else if (roles) {
              <span class="login-badge-roles">{{ roles }}</span>
            }
          </div>
        </section>
        <section class="access-panel"><ng-content /></section>
      </div>
    </main>
  `,
})
export class AccessFrame {
  /** Panneau large, pour les formulaires en deux colonnes. */
  @Input() wide = false;
  @Input({ required: true }) outline = '';
  @Input({ required: true }) gold = '';
  /** Premier mot du badge en blanc plein plutôt qu'en contour. */
  @Input() solid = false;
  /** Publics de l'espace, sous le badge (sans étape d'adhésion). */
  @Input() roles = '';
  /** Étape d'adhésion en cours (1 à 3) ; 0 : pas d'étapes. */
  @Input() step = 0;

  protected readonly steps = ['Demande', 'Examen', 'Adhésion'];
}

/** Initiales affichées dans la pastille de la personne (« Awa Diop » → « AD »). */
export function initialsOf(first: string, last: string): string {
  return `${first.trim().charAt(0)}${last.trim().charAt(0)}`.toUpperCase();
}
