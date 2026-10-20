import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import { ListedMember, MembersService } from '../core/members.service';

const BUREAU = 'coordonnateur,fondateur';

/**
 * Gestionnaires des adhésions : réservé au développeur. Il choisit, parmi les coordonnateurs et les
 * fondateurs déjà inscrits, ceux qui décident des demandes, suspendent, radient et suppriment des comptes.
 * La personne garde son rôle : la marque s'ajoute, elle ne le remplace pas.
 */
@Component({
  selector: 'app-managers-panel',
  imports: [FormsModule],
  template: `
    <section class="panel managers-panel">
      <header class="panel-title">
        <div>
          <h2>Gestionnaires des adhésions</h2>
          <p>
            Seuls les gestionnaires acceptent ou refusent les demandes, suspendent, radient et suppriment des
            comptes. Les autres coordonnateurs et fondateurs consultent seulement.
          </p>
        </div>
        @if (!adding()) {
          <button class="btn btn-green" type="button" (click)="startAdding()">Ajouter un gestionnaire</button>
        }
      </header>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      @if (done()) {
        <p class="inline-success" role="status">✓ {{ done() }}</p>
      }

      @if (adding()) {
        <form class="manager-search" (submit)="search($event)">
          <label
            >Chercher un coordonnateur ou un fondateur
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
        @for (candidate of candidates(); track candidate.id) {
          <div class="manager-row">
            <span
              ><strong>{{ candidate.first_name }} {{ candidate.last_name }}</strong
              ><small>{{ candidate.email }} · {{ candidate.role_label }}</small></span
            >
            <button class="btn btn-green" type="button" [disabled]="busy()" (click)="add(candidate)">
              Choisir comme gestionnaire
            </button>
          </div>
        } @empty {
          <p class="history-empty">Aucun compte trouvé. Seuls les coordonnateurs et fondateurs actifs peuvent être choisis.</p>
        }
      }

      <h3>Gestionnaires actuels</h3>
      @for (manager of managers(); track manager.id) {
        <div class="manager-row">
          <span
            ><strong>{{ manager.first_name }} {{ manager.last_name }}</strong
            ><small>{{ manager.email }} · {{ manager.role_label }}</small></span
          >
          <button class="btn btn-danger-outline" type="button" [disabled]="busy()" (click)="remove(manager)">
            Retirer
          </button>
        </div>
      } @empty {
        <p class="history-empty">Aucun gestionnaire pour le moment : seul le développeur décide des demandes.</p>
      }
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
