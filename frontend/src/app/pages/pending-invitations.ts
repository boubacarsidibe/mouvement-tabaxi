import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { InvitationService, PendingInvitation } from '../core/invitation.service';
import { readOpen, saveOpen } from '../shared/panel-state';
import { UiIcon } from '../shared/ui-icon';

const STATE_KEY = 'invitations-en-attente';

/**
 * Invitations au bureau que la personne n'a pas encore acceptées. Une invitation envoyée à une mauvaise
 * adresse s'annule ici : le compte vide est supprimé et la personne peut être invitée de nouveau.
 * Réservé au développeur. L'encadré se replie : seul son titre, son compteur et son bouton restent visibles.
 */
@Component({
  selector: 'app-pending-invitations',
  imports: [DatePipe, RouterLink, UiIcon],
  template: `
    <section class="panel admin-panel" [class.is-collapsed]="!open()" aria-labelledby="pending-title">
      <header class="admin-panel-head">
        <span class="admin-panel-icon" aria-hidden="true"><ui-icon name="mail" /></span>
        <div class="admin-panel-text">
          <h2 id="pending-title">
            <button
              class="admin-panel-toggle"
              type="button"
              [attr.aria-expanded]="open()"
              aria-controls="pending-body"
              (click)="toggle()"
            >
              <span>Invitations en attente</span>
              <span class="count">{{ items().length }}</span>
              <span class="chevron" aria-hidden="true"></span>
              <span class="sr-only">{{ open() ? 'Replier' : 'Déplier' }}</span>
            </button>
          </h2>
          @if (open()) {
            <p>
              Personnes invitées au bureau qui n’ont pas encore choisi leur mot de passe. Annulez une invitation
              envoyée à une mauvaise adresse, puis invitez de nouveau la personne.
            </p>
          }
        </div>
        <a class="btn btn-outline admin-panel-action" routerLink="/bureau/comptes/inviter">Inviter au bureau</a>
      </header>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      @if (done()) {
        <p class="inline-success" role="status">✓ {{ done() }}</p>
      }

      @if (open()) {
        <div id="pending-body" class="admin-panel-section">
          <ul class="people-list">
            @for (item of items(); track item.id) {
              <li class="person-row">
                <span class="person-avatar" aria-hidden="true">{{ item.first_name.charAt(0) }}{{ item.last_name.charAt(0) }}</span>
                <div class="person-main">
                  <strong>{{ item.first_name }} {{ item.last_name }}</strong>
                  <small>{{ item.email }}</small>
                  <span class="person-chips"
                    ><span class="chip">{{ item.role_label }}</span
                    >@if (item.territory) {
                      <span class="chip chip-soft">{{ item.territory }}</span>
                    }
                    @if (item.expired) {
                      <span class="chip chip-danger">Expirée</span>
                    } @else {
                      <span class="chip chip-ok">Valable jusqu’au {{ item.expires_at | date: 'dd/MM/yyyy' }}</span>
                    }</span
                  >
                  <small class="person-note">
                    Envoyée le {{ item.created_at | date: 'dd/MM/yyyy' }}
                    @if (item.invited_by) {
                      par {{ item.invited_by }}
                    }
                  </small>
                </div>
                @if (confirming() === item.id) {
                  <span class="person-actions">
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
              </li>
            } @empty {
              @if (!loading()) {
                <li class="empty-state">Aucune invitation en attente.</li>
              }
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class PendingInvitations implements OnInit {
  private readonly invitations = inject(InvitationService);
  protected readonly open = signal(readOpen(STATE_KEY));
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

  protected toggle() {
    const open = !this.open();
    this.open.set(open);
    saveOpen(STATE_KEY, open);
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
