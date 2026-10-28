import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UiIcon } from '../shared/ui-icon';
import { readProblem } from '../core/api-problem';
import { AuthService } from '../core/auth.service';
import {
  ListedMember,
  CoordinatorEdit,
  MemberFilters,
  MemberOrdering,
  MemberPage,
  MemberRecord,
  MemberStatus,
  MembersService,
} from '../core/members.service';
import { TerritoryNode, TerritoryService, territoryChoices } from '../core/territories.service';
import { ExportButton } from '../shared/export-button';
import { formatDate } from '../core/profile.service';
import { MemberCard } from '../shared/member-card';
import { drawMemberCard } from '../shared/member-card-image';

/** Enregistre un fichier sur l'appareil, sous ce nom. */
function saveBlob(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

const STATUSES: { value: MemberStatus | ''; label: string }[] = [
  { value: '', label: 'Tous les statuts' },
  { value: 'actif', label: 'Actif' },
  { value: 'suspendu', label: 'Suspendu' },
  { value: 'radie', label: 'Radié' },
];

function badgeClass(status: MemberStatus) {
  return {
    success: status === 'actif',
    warning: status === 'suspendu',
    danger: status === 'radie',
  };
}

type SortKey = 'name' | 'place' | 'date';

/** Quelle base afficher : tous les membres (simples, coordonnateurs, fondateurs), le bureau exécutif, ou les comptes d'accès (le bureau avec les courriels). */
export type MembersListKind = 'members' | 'bureau' | 'accounts';

const BUREAU_ROLES = 'coordonnateur,fondateur';
const ALL_ROLES = 'membre,coordonnateur,fondateur';
const FUNCTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Toutes les fonctions' },
  { value: 'coordonnateur', label: 'Coordonnateur' },
  { value: 'fondateur', label: 'Membre fondateur' },
];
const MEMBER_FUNCTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Toutes les fonctions' },
  { value: 'membre', label: 'Membre simple' },
  { value: 'coordonnateur', label: 'Coordonnateur' },
  { value: 'fondateur', label: 'Membre fondateur' },
];
const BAD_PERIOD = 'La date de fin doit être égale ou postérieure à la date de début.';

/** Message le plus utile d'une erreur de l'API : celui du premier champ en cause, sinon le message général. */
function messageOf(error: unknown): string {
  const problem = readProblem(error);
  return Object.values(problem.fields)[0] ?? problem.message;
}

/**
 * Base des membres ou du bureau : recherche par nom, filtres par territoire, statut et date
 * d'adhésion, tri, pages de 20. Ce que voit la personne est limité à son territoire par le serveur.
 */
@Component({
  selector: 'app-members-list',
  imports: [FormsModule, RouterLink, DatePipe, ExportButton, UiIcon],
  template: `
    <div class="filter-bar filter-bar-wide">
      <div class="filter-main">
        <label
          ><input
            [attr.aria-label]="kind() === 'members' ? 'Rechercher un membre' : 'Rechercher un coordonnateur'"
            placeholder="Rechercher un nom, un courriel, un numéro…"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keydown.enter)="reload()"
        /></label>
        <button type="button" (click)="reload()" aria-label="Rechercher"><ui-icon name="search" /><span>Rechercher</span></button>
        <button type="button" (click)="reset()" aria-label="Réinitialiser"><ui-icon name="close" /><span>Réinitialiser</span></button>
      </div>
      <div class="filter-fields">
        @if (territoryOptions().length) {
          <select
            aria-label="Filtrer par localité"
            [ngModel]="territory()"
            (ngModelChange)="territory.set($event); reload()"
          >
            <option value="">Toutes les localités</option>
            @for (option of territoryOptions(); track option.id) {
              <option [value]="option.id">{{ option.label }}</option>
            }
          </select>
        }
        <select
          aria-label="Filtrer par fonction"
          [ngModel]="role()"
          (ngModelChange)="role.set($event); reload()"
        >
          @for (item of kind() === 'members' ? memberFunctions : functions; track item.value) {
            <option [value]="item.value">{{ item.label }}</option>
          }
        </select>
        <select
          aria-label="Filtrer par statut"
          [ngModel]="status()"
          (ngModelChange)="status.set($event); reload()"
        >
          @for (item of statuses; track item.value) {
            <option [value]="item.value">{{ item.label }}</option>
          }
        </select>
        <div class="date-range">
          <label class="date-filter"
            ><span><span class="date-word">{{ kind() === 'members' ? 'Adhésion' : 'Entrée' }} </span>du</span
            ><input
              type="date"
              name="joined_from"
              aria-label="Date de début"
              [ngModel]="from()"
              (ngModelChange)="from.set($event); reload()"
          /></label>
          <label class="date-filter"
            ><span>au</span
            ><input
              type="date"
              name="joined_to"
              aria-label="Date de fin"
              [ngModel]="to()"
              (ngModelChange)="to.set($event); reload()"
          /></label>
        </div>
      </div>
    </div>
    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }
    <div class="table-wrap responsive-table">
      <table>
        <thead>
          <tr>
            <th [attr.aria-sort]="ariaSort('name')">
              <button class="th-sort" type="button" (click)="sortBy('name')">
                Nom complet <span aria-hidden="true">{{ sortIndicator('name') }}</span>
              </button>
            </th>
            @if (kind() === 'members') {
              <th>N° d’adhérent</th>
            }
            @if (kind() === 'accounts') {
              <th>Courriel</th>
            }
            <th>Fonction</th>
            <th [attr.aria-sort]="ariaSort('place')">
              <button class="th-sort" type="button" (click)="sortBy('place')">
                Localité <span aria-hidden="true">{{ sortIndicator('place') }}</span>
              </button>
            </th>
            <th [attr.aria-sort]="ariaSort('date')">
              <button class="th-sort" type="button" (click)="sortBy('date')">
                {{ kind() === 'members' ? 'Date d’adhésion' : 'Date d’entrée' }}
                <span aria-hidden="true">{{ sortIndicator('date') }}</span>
              </button>
            </th>
            <th>Statut</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (item of page()?.results ?? []; track item.id) {
            <tr>
              <td>
                <strong>{{ item.first_name }} {{ item.last_name }}</strong>
              </td>
              @if (kind() === 'members') {
                <td data-label="N° d’adhérent">{{ item.number }}</td>
              }
              @if (kind() === 'accounts') {
                <td data-label="Courriel">{{ item.email }}</td>
              }
              <td data-label="Fonction">{{ item.role_label }}@if (item.is_manager) { <span class="badge success">Gestionnaire</span> }</td>
              <td data-label="Localité">{{ item.territory?.name ?? 'Tous les territoires' }}</td>
              <td data-label="Date">{{ item.joined_on | date: 'dd/MM/yyyy' }}</td>
              <td data-label="Statut">
                <span
                  class="badge"
                  [class.success]="cls(item).success"
                  [class.warning]="cls(item).warning"
                  [class.danger]="cls(item).danger"
                  >{{ item.status_label }}</span
                >
              </td>
              <td>
                <a
                  class="row-action"
                  [routerLink]="['/bureau/membres', item.id]"
                  [attr.aria-label]="'Voir la fiche de ' + item.first_name + ' ' + item.last_name"
                  >Voir</a
                >
              </td>
            </tr>
          }
        </tbody>
      </table>
      <footer class="table-footer">
        @if (loading()) {
          <span>Chargement…</span>
        } @else {
          <span>{{ page()?.count ?? 0 }} résultat(s)</span>
        }
        <app-export-button [run]="exportRun" />
        @if (page()?.previous || page()?.next) {
          <span>
            <button type="button" [disabled]="!page()?.previous" (click)="go(-1)">Précédent</button>
            <button type="button" [disabled]="!page()?.next" (click)="go(1)">Suivant</button>
          </span>
        }
      </footer>
    </div>
  `,
})
export class MembersList implements OnInit {
  private readonly members = inject(MembersService);
  private readonly territories = inject(TerritoryService);
  readonly kind = input<MembersListKind>('members');
  protected readonly statuses = STATUSES;
  protected readonly functions = FUNCTIONS;
  protected readonly memberFunctions = MEMBER_FUNCTIONS;
  protected readonly status = signal<MemberStatus | ''>('');
  protected readonly search = signal('');
  protected readonly territory = signal('');
  protected readonly role = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly ordering = signal<MemberOrdering>('-date');
  protected readonly page = signal<MemberPage | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly territoryOptions = signal<{ id: number; label: string }[]>([]);
  private current = 1;
  /** Filtres de la liste affichée : l'export les reprend tels quels, pas ceux d'une saisie pas encore validée. */
  private applied: MemberFilters = {};
  protected readonly exportRun = () => this.members.exportList(this.applied);

  ngOnInit() {
    void this.loadTerritories();
    void this.load();
  }

  protected cls(item: ListedMember) {
    return badgeClass(item.status);
  }

  protected reload() {
    this.current = 1;
    void this.load();
  }

  protected reset() {
    this.status.set('');
    this.search.set('');
    this.territory.set('');
    this.role.set('');
    this.from.set('');
    this.to.set('');
    this.ordering.set('-date');
    this.reload();
  }

  protected go(step: number) {
    this.current += step;
    void this.load();
  }

  /** Un premier clic trie en ordre croissant (les dates : les plus récentes d'abord), un second inverse. */
  protected sortBy(key: SortKey) {
    const current = this.ordering();
    if (current === key || current === `-${key}`) {
      this.ordering.set(current.startsWith('-') ? key : (`-${key}` as MemberOrdering));
    } else {
      this.ordering.set(key === 'date' ? '-date' : key);
    }
    this.reload();
  }

  protected sortIndicator(key: SortKey): string {
    const current = this.ordering();
    if (current !== key && current !== `-${key}`) return '↕';
    return current.startsWith('-') ? '↓' : '↑';
  }

  protected ariaSort(key: SortKey): string | null {
    const current = this.ordering();
    if (current !== key && current !== `-${key}`) return null;
    return current.startsWith('-') ? 'descending' : 'ascending';
  }

  /** Territoires du périmètre, présentés en arbre par un retrait : les communes sous leur région. */
  private async loadTerritories() {
    try {
      this.territoryOptions.set(territoryChoices(await this.territories.managed()));
    } catch {
      this.territoryOptions.set([]); // sans la liste, on filtre quand même par nom, statut et date
    }
  }

  private async load() {
    if (this.from() && this.to() && this.to() < this.from()) {
      this.error.set(BAD_PERIOD);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    const filters: MemberFilters = {
      role: this.role() || (this.kind() === 'members' ? ALL_ROLES : BUREAU_ROLES),
      status: this.status(),
      territory: this.territory() ? Number(this.territory()) : '',
      joined_from: this.from(),
      joined_to: this.to(),
      search: this.search(),
      ordering: this.ordering(),
    };
    try {
      this.page.set(await this.members.list({ ...filters, page: this.current }));
      this.applied = filters;
    } catch (error) {
      this.error.set(messageOf(error));
    } finally {
      this.loading.set(false);
    }
  }
}

const CHANGED: Record<MemberStatus, string> = {
  actif: 'Le compte est de nouveau actif : la personne peut se connecter.',
  suspendu: 'Membre suspendu : le compte ne peut plus se connecter. L’historique est conservé.',
  radie: 'Membre radié : le compte ne peut plus se connecter. L’historique est conservé.',
};

const REASON_REQUIRED: Partial<Record<MemberStatus, string>> = {
  suspendu: 'Indiquez le motif de la suspension.',
  radie: 'Indiquez le motif de la radiation.',
};

/** Territoires de l'arbre public à plat, avec un retrait par niveau. */
function flatten(nodes: TerritoryNode[], depth = 0): { id: number; label: string }[] {
  return nodes.flatMap((node) => [
    { id: node.id, label: `${'\u00a0\u00a0'.repeat(depth)}${node.name} (${node.kind_label.toLowerCase()})` },
    ...flatten(node.children, depth + 1),
  ]);
}

/** Fiche d'un membre : coordonnées, statut du compte et, pour qui en a le droit, le changement de statut. */
@Component({
  selector: 'app-member-detail',
  imports: [FormsModule, DatePipe, MemberCard],
  template: `
    @if (error() && !member()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }
    @if (member(); as person) {
      <section class="review-grid member-detail-grid" [class.single]="!canManage()">
        <article class="panel member-record">
          <div class="identity-row">
            @if (person.photo_url) {
              <img [src]="person.photo_url" [alt]="'Photo de ' + person.first_name + ' ' + person.last_name" />
            } @else {
              <span class="identity-avatar">{{ person.first_name.charAt(0) }}{{ person.last_name.charAt(0) }}</span>
            }
            <div>
              <p class="eyebrow">{{ person.number }}</p>
              <h2>{{ person.first_name }} {{ person.last_name }}</h2>
              <p>{{ person.role_label }}{{ person.is_manager ? ' · Gestionnaire des adhésions' : '' }}{{ person.territory ? ' · ' + person.territory.name : '' }}</p>
            </div>
            <span
              class="badge"
              [class.success]="cls().success"
              [class.warning]="cls().warning"
              [class.danger]="cls().danger"
              >{{ person.status_label }}</span
            >
          </div>
          @if (editing()) {
            <form class="edit-form" (ngSubmit)="save()">
              <label
                >Prénom
                <input name="first_name" [ngModel]="form().first_name" (ngModelChange)="patch('first_name', $event)" required />
              </label>
              <label
                >Nom
                <input name="last_name" [ngModel]="form().last_name" (ngModelChange)="patch('last_name', $event)" required />
              </label>
              <label
                >Territoire
                <select name="territory" [ngModel]="form().territory" (ngModelChange)="patch('territory', +$event)">
                  @for (option of territoryOptions(); track option.id) {
                    <option [ngValue]="option.id">{{ option.label }}</option>
                  }
                </select>
              </label>
              @if (member()?.phone !== null) {
                <label
                  >Téléphone
                  <input name="phone" type="tel" [ngModel]="form().phone" (ngModelChange)="patch('phone', $event)" />
                </label>
                <label
                  >Adresse
                  <input name="address" [ngModel]="form().address" (ngModelChange)="patch('address', $event)" />
                </label>
              }
              @if (error()) {
                <p class="form-error" role="alert">{{ error() }}</p>
              }
              <button class="btn btn-green" type="submit" [disabled]="busy()">Enregistrer</button>
              <button class="btn" type="button" (click)="stopEditing()">Annuler</button>
            </form>
          } @else {
          <dl class="detail-list">
            <div>
              <dt>Courriel</dt>
              <dd>{{ person.email || 'Non communiqué' }}</dd>
            </div>
            <div>
              <dt>Téléphone</dt>
              <dd>{{ person.phone || 'Non renseigné' }}</dd>
            </div>
            <div>
              <dt>Adresse</dt>
              <dd>{{ person.address || 'Non renseignée' }}</dd>
            </div>
            <div>
              <dt>Territoire</dt>
              <dd>{{ person.territory?.path }}</dd>
            </div>
            <div>
              <dt>{{ isBureauFile() ? 'Date d’entrée' : 'Date d’adhésion' }}</dt>
              <dd>{{ person.joined_on | date: 'dd/MM/yyyy' }}</dd>
            </div>
          </dl>
          @if (person.can_edit) {
            <button class="btn btn-outline" type="button" (click)="startEditing()">Modifier la fiche</button>
          }
          @if (done() && !canManage()) {
            <p class="inline-success" role="status">✓ {{ done() }}</p>
          }
          }
          @if (person.status_history; as history) {
            <h3>Historique du statut</h3>
            @for (change of history; track change.id) {
              <div class="history-row">
                <span
                  ><strong>{{ change.from_status_label }} → {{ change.to_status_label }}</strong
                  ><small
                    >{{ change.changed_at | date: 'dd/MM/yyyy à HH:mm' }}
                    <!-- Sans auteur : le développeur, dont les actions ne sont pas montrées. -->
                    @if (change.changed_by; as author) {
                      · par {{ author.first_name }} {{ author.last_name }}
                    }</small
                  >
                  @if (change.reason) {
                    <small>Motif : {{ change.reason }}</small>
                  }
                </span>
              </div>
            } @empty {
              <p class="history-empty">Aucun changement de statut depuis l’adhésion.</p>
            }
          }
          @if (person.role === 'fondateur' && !isSelf()) {
            <p class="info-note founder-note">
              Le compte d’un membre fondateur ne peut être ni suspendu ni radié depuis la plateforme. Si c’est
              vraiment nécessaire, le bureau le demande au développeur.
            </p>
          }
        </article>
        @if (canManage()) {
        <aside class="panel decision-panel">
          <h2>Gérer l’accès</h2>
            <p>
              Une suspension ou une radiation bloque immédiatement la connexion sans effacer
              l’historique.
            </p>
            @if (target(); as next) {
              <label
                >Motif {{ next === 'radie' ? 'de la radiation' : 'de la suspension' }}
                <textarea
                  rows="4"
                  name="reason"
                  [ngModel]="reason()"
                  (ngModelChange)="reason.set($event)"
                ></textarea>
              </label>
              @if (error()) {
                <p class="form-error" role="alert">{{ error() }}</p>
              }
              <button
                class="btn btn-danger-outline btn-wide"
                type="button"
                [disabled]="busy()"
                (click)="apply(next)"
              >
                Confirmer {{ next === 'radie' ? 'la radiation' : 'la suspension' }}
              </button>
              <button class="btn btn-wide" type="button" (click)="cancel()">Annuler</button>
            } @else {
              @if (error()) {
                <p class="form-error" role="alert">{{ error() }}</p>
              }
              @if (person.status !== 'actif') {
                <button
                  class="btn btn-outline btn-wide"
                  type="button"
                  [disabled]="busy()"
                  (click)="apply('actif')"
                >
                  Rendre actif
                </button>
              }
              @if (person.status !== 'suspendu') {
                <button class="btn btn-gold-outline btn-wide" type="button" (click)="ask('suspendu')">
                  Suspendre
                </button>
              }
              @if (person.status !== 'radie') {
                <button class="btn btn-danger-outline btn-wide" type="button" (click)="ask('radie')">
                  Radier
                </button>
              }
            }
          @if (person.can_erase) {
            <h3>Supprimer le compte</h3>
            @if (erasing()) {
              <p>
                Les données personnelles (nom, courriel, adresse, téléphone, photo) sont effacées pour toujours.
                L’historique reste, sans la personne.
              </p>
              <label
                >Motif de la suppression
                <textarea rows="3" name="erase_reason" [ngModel]="eraseReason()" (ngModelChange)="eraseReason.set($event)"></textarea>
              </label>
              <button class="btn btn-danger-outline btn-wide" type="button" [disabled]="busy()" (click)="confirmErase()">
                Supprimer définitivement
              </button>
              <button class="btn btn-wide" type="button" (click)="erasing.set(false)">Annuler</button>
            } @else {
              <button class="btn btn-danger-outline btn-wide" type="button" (click)="startErase()">
                Supprimer le compte
              </button>
            }
          }
          @if (done()) {
            <p class="inline-success" role="status">✓ {{ done() }}</p>
          }
        </aside>
        }
      </section>
      @if (person.developer_file; as file) {
        <section class="panel profile-panel dev-file" aria-labelledby="dossier-complet">
          <header class="panel-title">
            <h2 id="dossier-complet">Dossier complet</h2>
            <span class="chip chip-soft">Visible par le développeur seul</span>
          </header>
          <div class="dev-file-grid">
            <div>
              <h3 class="section-label">Carte de membre</h3>
              <app-member-card
                [name]="person.first_name + ' ' + person.last_name"
                [number]="person.number"
                [locality]="person.territory?.name ?? ''"
                [date]="(person.joined_on | date: 'dd/MM/yyyy') ?? ''"
                [role]="person.role === 'membre' ? '' : person.role_label"
                [photo]="person.photo_url"
              />
              <div class="dev-file-actions">
                <button class="btn btn-green" type="button" [disabled]="downloading()" (click)="downloadCard()">
                  Télécharger la carte
                </button>
                @if (person.photo_url) {
                  <button class="btn btn-outline" type="button" [disabled]="downloading()" (click)="downloadPhoto()">
                    Télécharger la photo
                  </button>
                }
              </div>
              @if (downloadError()) {
                <p class="form-error" role="alert">{{ downloadError() }}</p>
              }
            </div>
            <div>
              <h3 class="section-label">Compte</h3>
              <dl class="profile-fields">
                <div class="profile-field">
                  <dt>Accès</dt>
                  <dd>{{ file.account.is_active ? 'Actif' : 'Désactivé' }}</dd>
                </div>
                <div class="profile-field">
                  <dt>Mot de passe</dt>
                  <dd>{{ file.account.has_password ? 'Défini' : 'Jamais choisi' }}</dd>
                </div>
                <div class="profile-field">
                  <dt>Fonction</dt>
                  <dd>
                    {{ file.account.role_label
                    }}{{ file.account.is_manager ? ' · gestionnaire' : '' }}{{ file.account.is_developer ? ' · développeur' : '' }}
                  </dd>
                </div>
                <div class="profile-field">
                  <dt>Compte créé le</dt>
                  <dd>{{ file.account.date_joined | date: 'dd/MM/yyyy' }}</dd>
                </div>
                <div class="profile-field wide">
                  <dt>Dernière connexion</dt>
                  <dd>{{ file.account.last_login ? (file.account.last_login | date: 'dd/MM/yyyy à HH:mm') : 'Jamais connecté' }}</dd>
                </div>
                @if (file.account.territory_path) {
                  <div class="profile-field wide">
                    <dt>Localité</dt>
                    <dd>{{ file.account.territory_path }}</dd>
                  </div>
                }
                <div class="profile-field wide">
                  <dt>Statuts et règlement acceptés le</dt>
                  <dd>{{ file.rules_accepted_at ? (file.rules_accepted_at | date: 'dd/MM/yyyy à HH:mm') : 'Non enregistré' }}</dd>
                </div>
              </dl>
            </div>
          </div>
          <h3 class="section-label">Demande d’adhésion d’origine</h3>
          @if (file.application; as application) {
            <dl class="profile-fields">
              <div class="profile-field">
                <dt>Référence</dt>
                <dd>{{ application.reference }}</dd>
              </div>
              <div class="profile-field">
                <dt>État</dt>
                <dd>{{ application.status_label }}</dd>
              </div>
              <div class="profile-field">
                <dt>Déposée le</dt>
                <dd>{{ application.created_at | date: 'dd/MM/yyyy' }}</dd>
              </div>
              <div class="profile-field">
                <dt>Profession</dt>
                <dd>{{ application.profession }}</dd>
              </div>
              <div class="profile-field wide">
                <dt>Motivation</dt>
                <dd class="dev-file-text">{{ application.motivation || '—' }}</dd>
              </div>
              @if (application.internal_note) {
                <div class="profile-field wide">
                  <dt>Note interne</dt>
                  <dd class="dev-file-text">{{ application.internal_note }}</dd>
                </div>
              }
              @if (application.rejection_reason) {
                <div class="profile-field wide">
                  <dt>Motif de refus</dt>
                  <dd class="dev-file-text">{{ application.rejection_reason }}</dd>
                </div>
              }
            </dl>
          } @else {
            <p class="history-empty">Aucune demande d’adhésion rattachée (compte créé par invitation).</p>
          }
          <h3 class="section-label">Activités</h3>
          <ul class="dev-file-activities">
            @for (activity of file.activities; track $index) {
              <li>
                <span
                  ><strong>{{ activity.title }}</strong
                  ><small>{{ activity.program }} · {{ activity.starts_at | date: 'dd/MM/yyyy' }}</small></span
                >
                <span class="person-chips">
                  @if (activity.registered_at) {
                    <span class="chip">Inscrit</span>
                  }
                  @if (activity.attended) {
                    <span class="chip chip-ok">Présent</span>
                  }
                </span>
              </li>
            } @empty {
              <li class="history-empty">Aucune activité.</li>
            }
          </ul>
        </section>
      }
    }
  `,
})
export class MemberDetail implements OnInit {
  private readonly members = inject(MembersService);
  private readonly route = inject(ActivatedRoute);
  private readonly territories = inject(TerritoryService);
  protected readonly auth = inject(AuthService);
  protected readonly member = signal<MemberRecord | null>(null);
  protected readonly editing = signal(false);
  protected readonly form = signal<CoordinatorEdit>({
    first_name: '',
    last_name: '',
    territory: 0,
    phone: '',
    address: '',
  });
  /** Tous les territoires actifs : un coordonnateur peut être rattaché à n'importe lequel. */
  protected readonly territoryOptions = signal<{ id: number; label: string }[]>([]);
  /** Statut en cours de saisie du motif (suspension ou radiation), `null` sinon. */
  protected readonly target = signal<MemberStatus | null>(null);
  protected readonly reason = signal('');
  protected readonly erasing = signal(false);
  protected readonly eraseReason = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal('');
  protected readonly downloading = signal(false);
  protected readonly downloadError = signal('');
  protected readonly cls = computed(() => badgeClass(this.member()?.status ?? 'actif'));
  protected readonly isBureauFile = computed(() => {
    const role = this.member()?.role;
    return role === 'coordonnateur' || role === 'fondateur';
  });
  protected readonly isSelf = computed(
    () => !!this.member() && this.member()?.email === this.auth.user()?.email,
  );
  /** « Gérer l'accès » : le serveur dit qui peut agir (fondateur, ou coordonnateur pour un membre simple de sa zone). */
  protected readonly canManage = computed(() => !!this.member()?.can_change_status && !this.isSelf());

  async ngOnInit() {
    try {
      this.member.set(await this.members.get(this.route.snapshot.paramMap.get('id') ?? ''));
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(
        problem.status === 404
          ? 'Ce membre est introuvable ou ne fait pas partie de votre territoire.'
          : problem.message,
      );
    }
  }

  protected async startEditing() {
    const current = this.member();
    if (!current) return;
    this.error.set('');
    this.done.set('');
    this.form.set({
      first_name: current.first_name,
      last_name: current.last_name,
      territory: current.territory?.id ?? 0,
      phone: current.phone ?? undefined,
      address: current.address ?? undefined,
    });
    this.editing.set(true);
    if (!this.territoryOptions().length) {
      try {
        this.territoryOptions.set(flatten(await this.territories.tree()));
      } catch {
        this.territoryOptions.set(
          current.territory ? [{ id: current.territory.id, label: current.territory.name }] : [],
        );
      }
    }
  }

  protected stopEditing() {
    this.error.set('');
    this.editing.set(false);
  }

  protected patch<K extends keyof CoordinatorEdit>(field: K, value: CoordinatorEdit[K]) {
    this.form.update((current) => ({ ...current, [field]: value }));
  }

  protected async save() {
    const current = this.member();
    if (!current) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.member.set(await this.members.updateCoordinator(current.id, this.form()));
      this.editing.set(false);
      this.done.set('La fiche a été mise à jour.');
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(Object.values(problem.fields)[0] ?? problem.message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Carte de membre du compte ouvert, enregistrée en image PNG (développeur). */
  protected async downloadCard() {
    const person = this.member();
    if (!person) return;
    this.downloading.set(true);
    this.downloadError.set('');
    try {
      const blob = await drawMemberCard({
        name: `${person.first_name} ${person.last_name}`.trim(),
        number: person.number,
        locality: person.territory?.name ?? '',
        date: formatDate(person.joined_on),
        photo: person.photo_url,
        role: person.role === 'membre' ? '' : person.role_label,
      });
      saveBlob(blob, `carte-TABAXI-${person.number}.png`);
    } catch {
      this.downloadError.set('La carte n’a pas pu être téléchargée. Réessayez dans un instant.');
    } finally {
      this.downloading.set(false);
    }
  }

  /** Photo du compte ouvert, telle qu'elle est enregistrée (développeur). */
  protected async downloadPhoto() {
    const person = this.member();
    if (!person?.photo_url) return;
    this.downloading.set(true);
    this.downloadError.set('');
    try {
      const response = await fetch(person.photo_url, { credentials: 'same-origin' });
      if (!response.ok) throw new Error('photo indisponible');
      const blob = await response.blob();
      saveBlob(blob, `photo-${person.number}.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
    } catch {
      this.downloadError.set('La photo n’a pas pu être téléchargée. Réessayez dans un instant.');
    } finally {
      this.downloading.set(false);
    }
  }

  protected startErase() {
    this.error.set('');
    this.done.set('');
    this.target.set(null);
    this.eraseReason.set('');
    this.erasing.set(true);
  }

  protected async confirmErase() {
    const current = this.member();
    if (!current) return;
    const reason = this.eraseReason().trim();
    if (!reason) {
      this.error.set('Indiquez le motif de la suppression.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      this.member.set(await this.members.erase(current.id, reason));
      this.erasing.set(false);
      this.done.set('Le compte a été supprimé : les données personnelles sont effacées.');
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.fields['reason'] ?? problem.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected ask(status: MemberStatus) {
    this.error.set('');
    this.done.set('');
    this.reason.set('');
    this.target.set(status);
  }

  protected cancel() {
    this.error.set('');
    this.target.set(null);
  }

  protected async apply(status: MemberStatus) {
    const current = this.member();
    if (!current) return;
    const reason = this.reason().trim();
    const required = REASON_REQUIRED[status];
    if (required && !reason) {
      this.error.set(required);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.done.set('');
    try {
      this.member.set(await this.members.changeStatus(current.id, status, reason));
      this.target.set(null);
      this.reason.set('');
      this.done.set(CHANGED[status]);
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.fields['reason'] ?? problem.fields['status'] ?? problem.message);
    } finally {
      this.busy.set(false);
    }
  }
}
