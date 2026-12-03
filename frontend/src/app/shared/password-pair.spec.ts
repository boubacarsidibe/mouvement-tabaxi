import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PasswordPair } from './password-pair';

@Component({
  imports: [PasswordPair],
  template: `<form><app-password-pair [errors]="errors" /></form>`,
})
class Host {
  errors: Record<string, string> = {};
}

describe('Nouveau mot de passe et confirmation', () => {
  async function render(errors: Record<string, string> = {}) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.errors = errors;
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  function type(root: HTMLElement, name: string, value: string) {
    const input = root.querySelector(`input[name=${name}]`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('affiche puis masque chaque mot de passe sans envoyer le formulaire', async () => {
    const { fixture, root } = await render();
    const toggle = root.querySelector('button[aria-controls=passwordConfirm]') as HTMLButtonElement;
    expect(toggle.type).toBe('button');
    toggle.click();
    fixture.detectChanges();
    expect((root.querySelector('input[name=passwordConfirm]') as HTMLInputElement).type).toBe(
      'text',
    );
    expect((root.querySelector('input[name=password]') as HTMLInputElement).type).toBe('password');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Masquer le mot de passe');
  });

  it('coche les règles au fil de la saisie', async () => {
    const { fixture, root } = await render();
    const rules = () => [...root.querySelectorAll('.access-rules li')];
    expect(rules().map((rule) => rule.classList.contains('is-ok'))).toEqual([false, false]);

    type(root, 'password', 'mot-de-passe-long');
    fixture.detectChanges();
    expect(rules().map((rule) => rule.classList.contains('is-ok'))).toEqual([true, false]);

    type(root, 'passwordConfirm', 'mot-de-passe-long');
    fixture.detectChanges();
    expect(rules().map((rule) => rule.classList.contains('is-ok'))).toEqual([true, true]);
  });

  it('montre sous chaque champ l’erreur renvoyée par le serveur', async () => {
    const { root } = await render({ password_confirm: 'Les deux mots de passe diffèrent.' });
    const confirm = root.querySelector('input[name=passwordConfirm]') as HTMLInputElement;
    expect(confirm.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('.field-error')?.textContent).toContain(
      'Les deux mots de passe diffèrent.',
    );
  });
});
