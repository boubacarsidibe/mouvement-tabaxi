import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { readProblem } from '../core/api-problem';
import { CommunityService } from '../core/community.service';
import { readOpen, saveOpen } from '../shared/panel-state';
import { UiIcon } from '../shared/ui-icon';

const STATE_KEY = 'groupe-whatsapp';

/**
 * Lien du groupe WhatsApp : réservé au développeur. Le lien saisi est montré à tout le monde, même sans
 * connexion (page d'accueil, accueil de l'espace membre, menu du bureau). Seuls les liens d'invitation de
 * groupe WhatsApp sont acceptés.
 * L'encadré se replie : seul son titre et son état restent visibles.
 */
@Component({
  selector: 'app-whatsapp-panel',
  imports: [FormsModule, UiIcon],
  template: `
    <section class="panel admin-panel" [class.is-collapsed]="!open()" aria-labelledby="whatsapp-panel-title">
      <header class="admin-panel-head">
        <span class="admin-panel-icon" aria-hidden="true"><ui-icon name="phone" /></span>
        <div class="admin-panel-text">
          <h2 id="whatsapp-panel-title">
            <button
              class="admin-panel-toggle"
              type="button"
              [attr.aria-expanded]="open()"
              aria-controls="whatsapp-body"
              (click)="toggle()"
            >
              <span>Groupe WhatsApp</span>
              <span class="count">{{ community.whatsapp() ? 'Actif' : 'Aucun lien' }}</span>
              <span class="chevron" aria-hidden="true"></span>
              <span class="sr-only">{{ open() ? 'Replier' : 'Déplier' }}</span>
            </button>
          </h2>
        </div>
      </header>

      @if (open()) {
        <div id="whatsapp-body" class="admin-panel-section">
          <form class="whatsapp-form" (submit)="save($event)">
            <label
              ><span>Lien d’invitation du groupe</span>
              <input
                name="url"
                type="url"
                inputmode="url"
                autocomplete="off"
                placeholder="https://chat.whatsapp.com/…"
                [ngModel]="url()"
                (ngModelChange)="url.set($event)"
              />
            </label>
            <button class="btn btn-green" type="submit" [disabled]="busy()">Enregistrer</button>
            @if (community.whatsapp()) {
              <button class="btn btn-danger-outline" type="button" [disabled]="busy()" (click)="remove()">
                Retirer le lien
              </button>
            }
          </form>
          @if (error()) {
            <p class="form-error" role="alert">{{ error() }}</p>
          }
          @if (done()) {
            <p class="inline-success" role="status">✓ {{ done() }}</p>
          }
          @if (community.whatsapp(); as current) {
            <p class="whatsapp-current">
              Lien actuel :
              <a [href]="current" target="_blank" rel="noopener noreferrer">tester le lien</a>
            </p>
          }
        </div>
      }
    </section>
  `,
})
export class WhatsappPanel implements OnInit {
  protected readonly community = inject(CommunityService);
  protected readonly open = signal(readOpen(STATE_KEY));
  protected readonly url = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal('');

  async ngOnInit() {
    await this.community.load();
    this.url.set(this.community.whatsapp() ?? '');
  }

  protected toggle() {
    const open = !this.open();
    this.open.set(open);
    saveOpen(STATE_KEY, open);
  }

  protected async save(event: Event) {
    event.preventDefault();
    await this.apply(this.url().trim(), 'Lien enregistré.');
  }

  protected async remove() {
    await this.apply('', 'Lien retiré.');
  }

  private async apply(url: string, success: string) {
    this.busy.set(true);
    this.error.set('');
    this.done.set('');
    try {
      await this.community.saveWhatsapp(url);
      this.url.set(this.community.whatsapp() ?? '');
      this.done.set(success);
    } catch (error) {
      const problem = readProblem(error);
      this.error.set(problem.fields['url'] ?? problem.message);
    } finally {
      this.busy.set(false);
    }
  }
}
