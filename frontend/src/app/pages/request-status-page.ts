import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AccessFrame } from '../shared/access-frame';
import { UiIcon } from '../shared/ui-icon';

@Component({
  selector: 'app-request-status-page',
  imports: [AccessFrame, RouterLink, UiIcon],
  template: `
    <app-access-frame [solid]="true" [step]="2" outline="Rejoindre" gold="le Mouvement TABAXI">
      <div class="access-state">
        <span class="login-sent-icon" aria-hidden="true"><ui-icon name="send" /></span>
        <p class="login-eyebrow">Demande envoyée</p>
        <h1>Merci, votre demande est entre de bonnes mains.</h1>
        <p class="access-intro">
          Le bureau de TABAXI va maintenant l’examiner. Vous recevrez la réponse par courriel.
        </p>
        @if (reference) {
          <div class="access-ref">
            <span>Votre référence</span><strong>{{ reference }}</strong
            ><button type="button" aria-label="Copier la référence" (click)="copyReference()">
              <ui-icon [name]="copied() ? 'check' : 'copy'" />{{ copied() ? 'Copiée' : 'Copier' }}
            </button>
          </div>
        }
        <ol class="access-timeline" aria-label="Suivi de la demande">
          <li class="is-done">
            <b><ui-icon name="check" /></b
            ><span
              ><strong>Demande reçue</strong>
              @if (receivedAt) {
                <small>{{ receivedAt }}</small>
              }
            </span>
          </li>
          <li class="is-current" aria-current="step">
            <b>2</b><span><strong>Examen par le bureau</strong><small>Étape en cours</small></span>
          </li>
          <li>
            <b>3</b
            ><span
              ><strong>Décision et invitation</strong
              ><small>Vous serez informé par courriel</small></span
            >
          </li>
        </ol>
        <a class="login-primary" routerLink="/"><ui-icon name="arrow-left" /> Retour à l’accueil</a>
      </div>
    </app-access-frame>
  `,
})
export class RequestStatusPage {
  protected readonly copied = signal(false);
  /** Référence et date renvoyées par le serveur au dépôt, gardées dans l'historique du navigateur. */
  private readonly sent = (inject(Router).currentNavigation()?.extras.state ?? history.state) as {
    reference?: string;
    createdAt?: string;
  } | null;
  protected readonly reference = this.sent?.reference ?? '';
  protected readonly receivedAt = formatReceived(this.sent?.createdAt);

  protected async copyReference(): Promise<void> {
    await navigator.clipboard.writeText(this.reference);
    this.copied.set(true);
  }
}

/** « 15 octobre · 16 h 42 », à l'heure de Dakar. */
function formatReceived(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const zone = { timeZone: 'Africa/Dakar' } as const;
  const day = new Intl.DateTimeFormat('fr-FR', { ...zone, day: 'numeric', month: 'long' }).format(
    date,
  );
  const parts = new Intl.DateTimeFormat('fr-FR', {
    ...zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(date)
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return `${day} · ${parts['hour']} h ${parts['minute']}`;
}
