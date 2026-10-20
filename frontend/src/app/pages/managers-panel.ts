import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { ListedMember, MembersService } from '../core/members.service';
import { UiIcon } from '../shared/ui-icon';

const BUREAU = 'coordonnateur,fondateur';

/**
 * Gestionnaires des adhésions : réservé au développeur. Il choisit, parmi les coordonnateurs et les
 * fondateurs déjà inscrits, ceux qui décident des demandes, suspendent, radient et suppriment des comptes.
 * La personne garde son rôle : la marque s'ajoute, elle ne le remplace pas.
 */
@Component({
  selector: 'app-managers-panel',
  imports: [FormsModule, UiIcon],
  template: `
    <section class="panel admin-panel" aria-labelledby="managers-title">
      <header class="admin-panel-head">
        <span class="admin-panel-icon" aria-hidden="true"><ui-icon name="key" /></span>
        <div class="admin-panel-text">
          <h2 id="managers-title">Gestionnaires des adhésions</h2>
          <p>
            Seuls les gestionnaires acceptent ou refusent les demandes, suspendent, radient et suppriment des
            comptes. Les autres coordonnateurs et fondateurs consultent seulement.
          </p>
        </div>
        @if (!adding()) {
          <button class="btn btn-green admin-panel-action" type="button" (click)="startAdding()">
            Ajouter un gestionnaire
          </button>
        }
      </header>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      @if (done()) {
        <p class="inline-success" role="status">✓ {{ done() }}</p>
      }

      @if (adding()) {
        <div class="admin-panel-section admin-panel-add">
          <h3 class="section-label">Choisir un gestionnaire</h3>
          <form class="admin-search" (submit)="search($event)">
            <label
              ><span>Chercher un coordonnateur ou un fondateur</span>
              <input
                name="query"
                type="search"
                placeholder="Nom, courriel ou numéro"
                [ngModel]="query()"
                (ngModelChange)="query.set($event)"
              />
            </label>
            <button class="btn btn-outline" type="submit" [disabled]="busy()">Rechercher</button>
            <button class="btn" type="button" (click)="stopAdding()">Fermer</button>
          </form>
          <ul class="people-list">
            @for (candidate of candidates(); track candidate.id) {
              <li class="person-row">
                <span class="person-avatar" aria-hidden="true">{{ initials(candidate) }}</span>
                <div class="person-main">
                  <strong>{{ candidate.first_name }} {{ candidate.last_name }}</strong>
                  <small>{{ candidate.email }}</small>
                  <span class="person-chips"
                    ><span class="chip">{{ candidate.role_label }}</span
                    >@if (candidate.territory) {
                      <span class="chip chip-soft">{{ candidate.territory.name }}</span>
                    }</span
                  >
                </div>
                <button class="btn btn-green" type="button" [disabled]="busy()" (click)="add(candidate)">
                  Choisir
                </button>
              </li>
            } @empty {
              <li class="empty-state">
                Aucun compte trouvé. Seuls les coordonnateurs et fondateurs actifs peuvent être choisis.
              </li>
            }
          </ul>
        </div>
      }

      <div class="admin-panel-section">
        <h3 class="section-label">
          Gestionnaires actuels <span class="count">{{ managers().length }}</span>
        </h3>
        <ul class="people-list">
          @for (manager of managers(); track manager.id) {
            <li class="person-row">
              <span class="person-avatar" aria-hidden="true">{{ initials(manager) }}</span>
              <div class="person-main">
                <strong>{{ manager.first_name }} {{ manager.last_name }}</strong>
                <small>{{ manager.email }}</small>
                <span class="person-chips"
                  ><span class="chip">{{ manager.role_label }}</span
                  >@if (manager.territory) {
                    <span class="chip chip-soft">{{ manager.territory.name }}</span>
                  }</span
                >
              </div>
              <button class="btn btn-danger-outline" type="button" [disabled]="busy()" (click)="remove(manager)">
                Retirer
              </button>
            </li>
          } @empty {
            <li class="empty-state">
              Aucun gestionnaire pour le moment : seul le développeur décide des demandes.
            </li>
          }
        </ul>
      </div>
    </section>
  `,
})
export class ManagersPanel implements OnInit {
  private readonly members = inject(MembersService);
  private readonly auth = inject(AuthService);
  protected readonly managers = signal<ListedMember[]>([]);
  protected readonly candidates = signal<ListedMember[]>([]);
  protected readonly adding = signal(false);
  protected readonly query = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal('');

  async ngOnInit() {
    await this.loadManagers();
  }

  protected initials(person: ListedMember): string {
    return `${person.first_name.charAt(0)}${person.last_name.charAt(0)}`.toUpperCase();
  }

  private async loadManagers() {
    try {
      this.managers.set((await this.members.list({ role: BUREAU, manager: true })).results);
    } catch (error) {
      this.error.set(readProblem(error).message);
    }
  }

  protected async startAdding() {
    this.error.set('');
    this.done.set('');
    this.adding.set(true);
    await this.loadCandidates();
  }

  protected stopAdding() {
    this.adding.set(false);
    this.query.set('');
    this.candidates.set([]);
  }

  protected async search(event: Event) {
    event.preventDefault();
    await this.loadCandidates();
  }

  private async loadCandidates() {
    this.error.set('');
    try {
      const page = await this.members.list({
        role: BUREAU,
        manager: false,
        status: 'actif',
        search: this.query(),
      });
      const me = this.auth.user()?.email;
      this.candidates.set(page.results.filter((item) => item.email !== me));
    } catch (error) {
      this.error.set(readProblem(error).message);
    }
  }

  protected async add(candidate: ListedMember) {
    await this.change(candidate, true, `${candidate.first_name} ${candidate.last_name} est maintenant gestionnaire des adhésions.`);
  }

  protected async remove(manager: ListedMember) {
    await this.change(manager, false, `${manager.first_name} ${manager.last_name} n’est plus gestionnaire.`);
  }

  private async change(person: ListedMember, manager: boolean, success: string) {
    this.busy.set(true);
    this.error.set('');
    this.done.set('');
    try {
      await this.members.setManager(person.id, manager);
      this.done.set(success);
      await this.loadManagers();
      if (this.adding()) await this.loadCandidates();
    } catch (error) {
      this.error.set(readProblem(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
