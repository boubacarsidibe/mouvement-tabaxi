import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { InvitationService, PendingInvitation } from '../core/invitation.service';

/**
 * Invitations au bureau que la personne n'a pas encore acceptées. Une invitation envoyée à une mauvaise
 * adresse s'annule ici : le compte vide est supprimé et la personne peut être invitée de nouveau.
 * Réservé aux fondateurs et au développeur.
 */
@Component({
  selector: 'app-pending-invitations',
  imports: [DatePipe, RouterLink],
  template: `
    <section class="panel pending-panel">
      <header class="panel-title">
        <div>
          <h2>Invitations en attente</h2>
          <p>
            Personnes invitées au bureau qui n’ont pas encore choisi leur mot de passe. Annulez une invitation
            envoyée à une mauvaise adresse, puis invitez de nouveau la personne.
          </p>
        </div>
        <a class="btn btn-outline" routerLink="/bureau/comptes/inviter">Inviter au bureau</a>
      </header>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      @if (done()) {
        <p class="inline-success" role="status">✓ {{ done() }}</p>
      }

      @for (item of items(); track item.id) {
        <div class="manager-row">
          <span
            ><strong>{{ item.first_name }} {{ item.last_name }}</strong
            ><small
              >{{ item.email }} · {{ item.role_label }}{{ item.territory ? ' · ' + item.territory : '' }}</small
            ><small>
              Envoyée le {{ item.created_at | date: 'dd/MM/yyyy' }}
              @if (item.invited_by) {
                par {{ item.invited_by }}
              }
              ·
              @if (item.expired) {
                <span class="badge danger">Expirée</span>
              } @else {
                valable jusqu’au {{ item.expires_at | date: 'dd/MM/yyyy' }}
              }
            </small></span
          >
          @if (confirming() === item.id) {
            <span class="manager-actions">
              <button class="btn btn-danger-outline" type="button" [disabled]="busy()" (click)="cancel(item)">
                Confirmer l’annulation
              </button>
              <button class="btn" type="button" (click)="confirming.set('')">Garder</button>
            </span>
          } @else {
            <button class="btn btn-danger-outline" type="button" (click)="ask(item)">
              Annuler l’invitation
            </button>
          }
        </div>
      } @empty {
        @if (!loading()) {
          <p class="history-empty">Aucune invitation en attente.</p>
        }
      }
    </section>
  `,
})
export class PendingInvitations implements OnInit {
  private readonly invitations = inject(InvitationService);
  protected readonly items = signal<PendingInvitation[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal('');
  /** Invitation dont l'annulation attend une confirmation. */
  protected readonly confirming = signal('');

  async ngOnInit() {
    await this.load();
  }

  private async load() {
    try {
      this.items.set(await this.invitations.pending());
    } catch (error) {
      this.error.set(readProblem(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected ask(item: PendingInvitation) {
    this.error.set('');
    this.done.set('');
    this.confirming.set(item.id);
  }

  protected async cancel(item: PendingInvitation) {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.invitations.cancel(item.id);
      this.confirming.set('');
      this.done.set(
        `L’invitation de ${item.first_name} ${item.last_name} (${item.email}) est annulée. Vous pouvez inviter la personne de nouveau.`,
      );
      await this.load();
    } catch (error) {
      this.error.set(readProblem(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
