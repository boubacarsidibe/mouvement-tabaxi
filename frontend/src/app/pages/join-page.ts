import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { ApplicationService } from '../core/applications.service';
import { TerritoryNode, TerritoryService, regionsOf } from '../core/territories.service';
import { SplitShell } from '../shared/split-shell';
import { UiIcon } from '../shared/ui-icon';

@Component({
  selector: 'app-join-page',
  imports: [SplitShell, RouterLink, UiIcon],
  template: `
    <app-split-shell [step]="1">
      <div aside>
        <p class="split-lead">
          Quelques minutes suffisent. Le bureau étudie chaque demande et vous répond par courriel.
        </p>
      </div>
      <form class="enrollment-form" (submit)="submit($event)">
        <header class="enrollment-form-header">
          <span><ui-icon name="users" /></span>
          <div>
            <p class="eyebrow">Demande d’adhésion</p>
            <h1>Présentez-vous au mouvement</h1>
            <p>Comptez environ trois minutes. Tous les champs sont obligatoires.</p>
          </div>
        </header>

        @if (error()) {
          <p class="form-alert" role="alert">{{ error() }}</p>
        }

        <div class="field-grid">
          <label
            >Prénom <em>*</em
            ><input
              name="firstName"
              autocomplete="given-name"
              placeholder="Votre prénom"
              required
              [attr.aria-invalid]="fieldErrors()['first_name'] ? 'true' : null"
            />
            @if (fieldErrors()['first_name']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
          <label
            >Nom <em>*</em
            ><input
              name="lastName"
              autocomplete="family-name"
              placeholder="Votre nom"
              required
              [attr.aria-invalid]="fieldErrors()['last_name'] ? 'true' : null"
            />
            @if (fieldErrors()['last_name']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
        </div>

        <label
          >Adresse courriel <em>*</em
          ><input
            type="email"
            name="email"
            autocomplete="email"
            placeholder="prenom.nom@exemple.com"
            required
            [attr.aria-invalid]="fieldErrors()['email'] ? 'true' : null"
          />
          @if (fieldErrors()['email']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
        <div class="field-grid">
          <label
            >Localité souhaitée <em>*</em
            ><select
              name="territory"
              required
              [disabled]="regions().length === 0"
              [attr.aria-invalid]="fieldErrors()['territory'] ? 'true' : null"
            >
              <option value="">
                {{
                  territoryError()
                    ? 'Liste indisponible'
                    : regions().length
                      ? 'Sélectionnez une localité'
                      : 'Chargement…'
                }}
              </option>
              @for (region of regions(); track region.id) {
                <optgroup [label]="region.name">
                  @for (commune of region.children; track commune.id) {
                    <option [value]="commune.id">{{ commune.name }}</option>
                  }
                </optgroup>
              }
            </select>
            @if (territoryError(); as message) {
              <span class="field-error" role="alert"
                >{{ message }}
                <button type="button" class="link-button" (click)="loadTerritories()">
                  Réessayer
                </button></span
              >
            } @else if (fieldErrors()['territory']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
          <label
            >Profession <em>*</em
            ><input
              name="profession"
              maxlength="120"
              placeholder="Votre activité principale"
              required
              [attr.aria-invalid]="fieldErrors()['profession'] ? 'true' : null"
            />
            @if (fieldErrors()['profession']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
        </div>
        <label
          >Pourquoi souhaitez-vous rejoindre TABAXI ? <em>*</em
          ><textarea
            name="motivation"
            rows="4"
            maxlength="2000"
            placeholder="En quelques phrases, dites-nous ce que vous souhaitez apporter…"
            required
            [attr.aria-invalid]="fieldErrors()['motivation'] ? 'true' : null"
          ></textarea>
          @if (fieldErrors()['motivation']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
        <label class="enrollment-consent"
          ><input type="checkbox" name="consent" required /><span
            >J’accepte que mes informations soient utilisées pour examiner ma demande, conformément
            à la <a routerLink="/confidentialite">politique de confidentialité</a>.</span
          >
          @if (fieldErrors()['consent']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>

        <footer class="enrollment-form-footer">
          <button class="btn btn-green" type="submit" [disabled]="busy()">
            {{ busy() ? 'Envoi en cours…' : 'Envoyer ma demande' }}
            <span>→</span>
          </button>
        </footer>
      </form>
    </app-split-shell>
  `,
})
export class JoinPage {
  private readonly router = inject(Router);
  private readonly territoryService = inject(TerritoryService);
  private readonly applications = inject(ApplicationService);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly regions = signal<TerritoryNode[]>([]);
  protected readonly territoryError = signal('');

  constructor() {
    // Pas de lecture à la construction du site : la page écrite en dur n'a pas de liste, le navigateur la charge.
    if (isPlatformBrowser(inject(PLATFORM_ID))) void this.loadTerritories();
  }

  /** Localités de la liste publique : régions, chacune avec ses communes. */
  protected async loadTerritories(): Promise<void> {
    this.territoryError.set('');
    try {
      this.regions.set(regionsOf(await this.territoryService.tree()));
    } catch {
      this.territoryError.set('La liste des localités n’a pas pu être chargée.');
    }
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    this.error.set('');
    this.fieldErrors.set({});
    this.busy.set(true);
    try {
      const sent = await this.applications.submit({
        first_name: text('firstName'),
        last_name: text('lastName'),
        email: text('email'),
        territory: Number(data.get('territory')),
        profession: text('profession'),
        motivation: text('motivation'),
        consent: data.get('consent') === 'on',
      });
      await this.router.navigate(['/adherer/confirmation'], {
        state: { reference: sent.reference, createdAt: sent.created_at },
      });
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.message);
      this.fieldErrors.set(problem.fields);
    } finally {
      this.busy.set(false);
    }
  }
}
