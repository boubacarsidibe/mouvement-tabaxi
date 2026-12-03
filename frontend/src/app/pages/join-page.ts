import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { readProblem } from '../core/api-problem';
import { ApplicationService } from '../core/applications.service';
import { TerritoryNode, TerritoryService, regionsOf } from '../core/territories.service';
import { AccessFrame } from '../shared/access-frame';
import { UiIcon } from '../shared/ui-icon';

@Component({
  selector: 'app-join-page',
  imports: [AccessFrame, RouterLink, UiIcon],
  template: `
    <app-access-frame
      [wide]="true"
      [solid]="true"
      [step]="1"
      outline="Rejoindre"
      gold="le Mouvement TABAXI"
    >
      <form class="access-form" (submit)="submit($event)">
        <p class="login-eyebrow">Demande d’adhésion</p>
        <h1>Présentez-vous au mouvement.</h1>
        <p class="access-intro">
          Comptez environ trois minutes. Tous les champs sont obligatoires.
        </p>

        @if (error()) {
          <p class="form-alert" role="alert">
            <ui-icon name="alert" /><span>{{ error() }}</span>
          </p>
        }

        <div class="access-grid">
          <label class="login-label">
            Prénom
            <span class="login-field"
              ><ui-icon name="user" /><input
                name="firstName"
                autocomplete="given-name"
                placeholder="Votre prénom"
                required
                [attr.aria-invalid]="fieldErrors()['first_name'] ? 'true' : null"
            /></span>
            @if (fieldErrors()['first_name']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
          <label class="login-label">
            Nom
            <span class="login-field"
              ><ui-icon name="user" /><input
                name="lastName"
                autocomplete="family-name"
                placeholder="Votre nom"
                required
                [attr.aria-invalid]="fieldErrors()['last_name'] ? 'true' : null"
            /></span>
            @if (fieldErrors()['last_name']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
        </div>

        <label class="login-label">
          Adresse courriel
          <span class="login-field"
            ><ui-icon name="mail" /><input
              type="email"
              name="email"
              autocomplete="email"
              placeholder="prenom.nom@exemple.com"
              required
              [attr.aria-invalid]="fieldErrors()['email'] ? 'true' : null"
          /></span>
          @if (fieldErrors()['email']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>

        <div class="access-grid">
          <label class="login-label">
            Localité souhaitée
            <span class="login-field"
              ><ui-icon name="location" /><select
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
              <ui-icon class="access-chevron" name="chevron-down"
            /></span>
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
          <label class="login-label">
            Profession
            <span class="login-field"
              ><ui-icon name="briefcase" /><input
                name="profession"
                maxlength="120"
                placeholder="Votre activité principale"
                required
                [attr.aria-invalid]="fieldErrors()['profession'] ? 'true' : null"
            /></span>
            @if (fieldErrors()['profession']; as message) {
              <span class="field-error" role="alert">{{ message }}</span>
            }
          </label>
        </div>

        <label class="login-label">
          <span class="access-label-row"
            >Pourquoi souhaitez-vous rejoindre TABAXI ?
            <span class="access-count" aria-hidden="true"
              >{{ motivationLength() }} / 2000</span
            ></span
          >
          <span class="login-field is-area">
            <textarea
              name="motivation"
              rows="2"
              maxlength="2000"
              placeholder="En quelques phrases, dites-nous ce que vous souhaitez apporter…"
              required
              [attr.aria-invalid]="fieldErrors()['motivation'] ? 'true' : null"
              (input)="motivationLength.set($any($event.target).value.length)"
            ></textarea>
          </span>
          @if (fieldErrors()['motivation']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>

        <label class="access-check"
          ><input type="checkbox" name="consent" required /><span
            >J’accepte que mes informations soient utilisées pour examiner ma demande, conformément
            à la <a routerLink="/confidentialite">politique de confidentialité</a>.</span
          >
          @if (fieldErrors()['consent']; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>

        <div class="access-submit">
          <button class="login-primary" type="submit" [disabled]="busy()">
            {{ busy() ? 'Envoi en cours…' : 'Envoyer ma demande' }}
            @if (!busy()) {
              <ui-icon name="arrow-right" />
            }
          </button>
          <p class="access-alt">Déjà membre ? <a routerLink="/connexion">Se connecter</a></p>
        </div>
      </form>
    </app-access-frame>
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
  protected readonly motivationLength = signal(0);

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
