import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { InvitationService } from '../core/invitation.service';
import { TerritoryGroup, TerritoryService, activeTerritories, territoryGroups } from '../core/territories.service';

/** Formulaire d'invitation d'un coordonnateur (ou d'un fondateur), réservé aux fondateurs. */
@Component({
  selector: 'app-invite-form',
  imports: [RouterLink],
  template: `
    <form class="workspace-form panel admin-form" (submit)="submit($event)">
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
        >Adresse courriel <input type="email" name="email" required />
        @if (fieldErrors()['email']; as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        }
      </label>
      <div class="field-grid">
        <label
          >Fonction
          <select name="role" required>
            <option value="coordonnateur">Coordonnateur</option>
            <option value="fondateur">Membre fondateur</option>
            @if (auth.isDeveloper()) {
              <option value="gestionnaire">Gestionnaire des adhésions</option>
            }
          </select>
        </label>
        <label
          >Territoire (obligatoire pour un coordonnateur)
          <select name="territory">
            <option value="">Aucun territoire</option>
            @for (group of territoryOptions(); track group.label) {
              <optgroup [label]="group.label">
                @for (option of group.options; track option.id) {
                  <option [value]="option.id">{{ option.label }}</option>
                }
              </optgroup>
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
      @if (sentTo()) {
        <p class="inline-success" role="status">✓ Invitation envoyée à {{ sentTo() }}.</p>
      }
    </form>
  `,
})
export class InviteForm implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly invitations = inject(InvitationService);
  private readonly territories = inject(TerritoryService);
  protected readonly territoryOptions = signal<TerritoryGroup[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly sentTo = signal('');

  async ngOnInit(): Promise<void> {
    try {
      // Même liste que l'écran des localités : une localité ajoutée (pays compris) y figure aussitôt.
      const list = await this.territories.managed();
      this.territoryOptions.set(territoryGroups(activeTerritories(list)));
    } catch (error) {
      this.error.set(readProblem(error).message);
    }
  }

  private roleOf(value: string): 'coordonnateur' | 'fondateur' | 'gestionnaire' {
    if (value === 'fondateur') return 'fondateur';
    return value === 'gestionnaire' && this.auth.isDeveloper() ? 'gestionnaire' : 'coordonnateur';
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const territory = String(data.get('territory') ?? '');
    this.error.set('');
    this.fieldErrors.set({});
    this.sentTo.set('');
    this.busy.set(true);
    try {
      const invited = await this.invitations.send({
        email: String(data.get('email') ?? '').trim(),
        first_name: String(data.get('first_name') ?? '').trim(),
        last_name: String(data.get('last_name') ?? '').trim(),
        role: this.roleOf(String(data.get('role'))),
        territory: territory ? Number(territory) : null,
      });
      this.sentTo.set(invited.email);
      form.reset();
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.message);
      this.fieldErrors.set(problem.fields);
    } finally {
      this.busy.set(false);
    }
  }
}
