import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

const STEPS = ['Votre demande', 'Examen par le bureau', 'Votre espace membre'];

/**
 * Cadre commun des pages publiques à une seule tâche (adhésion, connexion, mot de passe, invitation,
 * confidentialité) : à gauche un panneau vert avec le motif de la carte de membre et l'illustration, à droite le
 * contenu sur fond blanc. Sur téléphone, le panneau devient un bandeau au-dessus du contenu.
 *
 * - le contenu marqué `aside` (titre, phrase) se place dans le panneau vert ;
 * - `step` (1 à 3) ajoute la frise des trois étapes de l'adhésion, l'étape en cours en or ;
 * - tout le reste va dans la zone blanche. Styles : `styles.css`, bloc « Pages publiques » (classes `split-*`).
 */
@Component({
  selector: 'app-split-shell',
  imports: [RouterLink],
  template: `
    <main class="split-page">
      <aside class="split-aside">
        <a class="split-logo" routerLink="/" aria-label="Accueil TABAXI">
          <img src="logo-tabaxi-sidebar.png" alt="Mouvement TABAXI" />
        </a>
        <div class="split-copy">
          <ng-content select="[aside]" />
          @if (step() > 0) {
            <ol class="split-steps" aria-label="Étapes de l’adhésion">
              @for (label of steps; track label; let index = $index) {
                <li [class.done]="step() > index + 1" [class.current]="step() === index + 1">
                  <b aria-hidden="true">{{ step() > index + 1 ? '✓' : index + 1 }}</b>
                  <span>{{ label }}</span>
                </li>
              }
            </ol>
          }
        </div>
        <img
          class="split-art"
          src="hero-tabaxi-900.webp"
          srcset="hero-tabaxi-900.webp 900w, hero-tabaxi-1800.webp 1800w"
          sizes="50vw"
          width="900"
          height="338"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
        />
      </aside>
      <section class="split-main">
        <a class="back-link split-back" routerLink="/">← Retour à l’accueil</a>
        <div class="split-content">
          <ng-content />
        </div>
      </section>
    </main>
  `,
})
export class SplitShell {
  /** Étape de l'adhésion en cours (1 à 3), ou 0 pour ne pas montrer la frise. */
  readonly step = input(0);
  protected readonly steps = STEPS;
}
