import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { InvitationDraft, InvitationInfo, InvitationService } from '../core/invitation.service';
import { TerritoryChoice, TerritoryService, activeTerritories, territoryChoices } from '../core/territories.service';

/** Ce que fait le formulaire : inviter, renvoyer une invitation restée sans réponse, ou nommer un membre. */
type Mode = 'invite' | 'resend' | 'promote';

/** Formulaire d'invitation d'un coordonnateur (ou d'un fondateur), réservé aux fondateurs. */
@Component({
  selector: 'app-invite-form',
  imports: [RouterLink],
  template: `
    <form class="workspace-form panel admin-form" #inviteForm (submit)="submit($event)">
      <h2>Inviter un coordonnateur</h2>
      <p>La personne recevra un lien personnel, valable 7 jours, pour créer son mot de passe.</p>
      @if (error()) {
        <p class="form-alert" role="alert">{{ error() }}</p>
      }
      <div class="field-grid">
        <label
          >Prénom <input name="first_name" required />
          @if (fieldErrors()['first_name']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
        <label
          >Nom <input name="last_name" required />
          @if (fieldErrors()['last_name']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
      </div>
      <label
        >Adresse courriel
        <input type="email" name="email" required (input)="emailChanged()" />
        @if (fieldErrors()['email']; as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        }
      </label>
      @if (canResend()) {
        <!-- Invitation restée sans réponse : un nouveau lien part, avec les informations ci-dessus. -->
        <button
          class="btn btn-outline invite-resend"
          type="button"
          [disabled]="busy()"
          (click)="send(inviteForm, 'resend')"
        >
          Renvoyer l’invitation
        </button>
      } @else if (promotable()) {
        <!-- Membre qui a déjà un compte : il est nommé au bureau et garde son mot de passe. -->
        <button
          class="btn btn-outline invite-resend"
          type="button"
          [disabled]="busy()"
          (click)="send(inviteForm, 'promote')"
        >
          Nommer {{ promotable() }} {{ role() === 'fondateur' ? 'membre fondateur' : 'coordonnateur' }}
        </button>
      }
      <div class="field-grid">
        <label
          >Fonction
          <select name="role" required (change)="roleChosen($event)">
            <option value="coordonnateur">Coordonnateur</option>
            <option value="fondateur">Membre fondateur</option>
          </select>
        </label>
        <label
          >Territoire (obligatoire pour un coordonnateur)
          <select name="territory">
            <option value="">Aucun territoire</option>
            @for (option of territoryOptions(); track option.id) {
              <option [value]="option.id">{{ option.label }}</option>
            }
          </select>
          @if (fieldErrors()['territory']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
      </div>
      <div class="form-actions">
        <a class="btn btn-outline" routerLink="/bureau/comptes">Annuler</a>
        <button class="btn btn-green" type="submit" [disabled]="busy()">
          {{ busy() ? 'Envoi…' : 'Envoyer l’invitation' }}
        </button>
      </div>
      @if (done()) {
        <p class="inline-success" role="status">✓ {{ done() }}</p>
      }
    </form>
  `,
})
export class InviteForm implements OnInit {
  private readonly invitations = inject(InvitationService);
  private readonly territories = inject(TerritoryService);
  protected readonly territoryOptions = signal<TerritoryChoice[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fieldErrors = signal<Record<string, string>>({});
  /** Confirmation de la dernière action réussie. */
  protected readonly done = signal('');
  /** Le courriel a déjà une invitation sans réponse : le formulaire propose de la renvoyer. */
  protected readonly canResend = signal(false);
  /** Nom du membre qui a déjà un compte et que le formulaire propose de nommer au bureau. */
  protected readonly promotable = signal('');
  protected readonly role = signal<InvitationDraft['role']>('coordonnateur');

  async ngOnInit(): Promise<void> {
    try {
      // Même liste que l'écran des localités : une localité ajoutée (pays compris) y figure aussitôt.
      const list = await this.territories.managed();
      this.territoryOptions.set(territoryChoices(activeTerritories(list)));
    } catch (error) {
      this.error.set(readProblem(error).message);
    }
  }

  protected submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    return this.send(event.currentTarget as HTMLFormElement, 'invite');
  }

  protected emailChanged(): void {
    this.canResend.set(false);
    this.promotable.set('');
  }

  protected roleChosen(event: Event): void {
    this.role.set((event.target as HTMLSelectElement).value === 'fondateur' ? 'fondateur' : 'coordonnateur');
  }

  protected async send(form: HTMLFormElement, mode: Mode): Promise<void> {
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const territory = String(data.get('territory') ?? '');
    const draft: InvitationDraft = {
      email: String(data.get('email') ?? '').trim(),
      first_name: String(data.get('first_name') ?? '').trim(),
      last_name: String(data.get('last_name') ?? '').trim(),
      role: String(data.get('role')) === 'fondateur' ? 'fondateur' : 'coordonnateur',
      territory: territory ? Number(territory) : null,
    };
    this.error.set('');
    this.fieldErrors.set({});
    this.done.set('');
    this.emailChanged();
    this.busy.set(true);
    try {
      const sent = await this.invitations.send(
        mode === 'invite' ? draft : { ...draft, [mode]: true },
      );
      this.done.set(confirmation(mode, sent));
      form.reset();
      this.role.set('coordonnateur');
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.message);
      this.fieldErrors.set(problem.fields);
      this.canResend.set(problem.code === 'invitation_pending');
      if (problem.code === 'account_promotable' && error instanceof HttpErrorResponse) {
        this.promotable.set(String(error.error?.account?.name ?? ''));
      }
    } finally {
      this.busy.set(false);
    }
  }
}

function confirmation(mode: Mode, sent: InvitationInfo): string {
  if (mode === 'resend') return `Nouvelle invitation envoyée à ${sent.email}.`;
  if (mode === 'invite') return `Invitation envoyée à ${sent.email}.`;
  const zone = sent.territory_name ? ` (${sent.territory_name})` : '';
  return `${sent.first_name} ${sent.last_name} est maintenant ${sent.role_label.toLowerCase()}${zone}.`;
}
