import { Component, Input, computed, signal } from '@angular/core';
import { UiIcon } from './ui-icon';

/**
 * Nouveau mot de passe et sa confirmation, chacun avec son bouton d'affichage, et les deux règles
 * vérifiées pendant la saisie. Les champs restent dans le formulaire parent (noms password et
 * passwordConfirm) ; les erreurs du serveur arrivent par errors (password, password_confirm).
 */
@Component({
  selector: 'app-password-pair',
  imports: [UiIcon],
  template: `
    <div [class.access-grid]="sideBySide">
      @for (field of fields; track field.name) {
        <label class="login-label">
          {{ field.name === 'password' ? label : 'Confirmer le mot de passe' }}
          <span class="login-field"
            ><ui-icon name="lock" /><input
              [id]="field.name"
              [type]="shown()[field.name] ? 'text' : 'password'"
              [name]="field.name"
              autocomplete="new-password"
              [placeholder]="field.placeholder"
              minlength="10"
              required
              [attr.aria-invalid]="errors[field.error] ? 'true' : null"
              (input)="typed(field.name, $event)" /><button
              class="login-eye"
              type="button"
              [attr.aria-controls]="field.name"
              [attr.aria-pressed]="shown()[field.name]"
              [attr.aria-label]="
                shown()[field.name] ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
              "
              (click)="toggle(field.name)"
            >
              <ui-icon [name]="shown()[field.name] ? 'eye-off' : 'eye'" /></button
          ></span>
          @if (errors[field.error]; as message) {
            <span class="field-error" role="alert">{{ message }}</span>
          }
        </label>
      }
    </div>
    <ul class="access-rules" aria-label="Règles du mot de passe">
      <li [class.is-ok]="longEnough()">
        <ui-icon [name]="longEnough() ? 'check' : 'clock'" />10 caractères minimum
      </li>
      <li [class.is-ok]="same()">
        <ui-icon [name]="same() ? 'check' : 'clock'" />Les deux mots de passe sont identiques
      </li>
    </ul>
  `,
})
export class PasswordPair {
  /** Libellé du premier champ. */
  @Input() label = 'Nouveau mot de passe';
  /** Les deux champs côte à côte (ordinateur). */
  @Input() sideBySide = false;
  @Input() errors: Record<string, string> = {};

  protected readonly fields = [
    { name: 'password', error: 'password', placeholder: '10 caractères minimum' },
    { name: 'passwordConfirm', error: 'password_confirm', placeholder: 'Répétez le mot de passe' },
  ] as const;
  private readonly values = signal<Record<string, string>>({ password: '', passwordConfirm: '' });
  protected readonly shown = signal<Record<string, boolean>>({});
  protected readonly longEnough = computed(() => this.values()['password'].length >= 10);
  protected readonly same = computed(
    () =>
      this.values()['passwordConfirm'] !== '' &&
      this.values()['password'] === this.values()['passwordConfirm'],
  );

  protected typed(name: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.values.update((values) => ({ ...values, [name]: value }));
  }

  protected toggle(name: string): void {
    this.shown.update((shown) => ({ ...shown, [name]: !shown[name] }));
  }
}
