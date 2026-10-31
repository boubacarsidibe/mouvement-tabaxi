import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SplitShell } from './split-shell';

@Component({
  template: `
    <app-split-shell [step]="step">
      <div aside>
        <h1>Titre du panneau</h1>
        <p>Une phrase.</p>
      </div>
      <form><button type="submit">Envoyer</button></form>
    </app-split-shell>
  `,
  imports: [SplitShell],
})
class Host {
  step = 0;
}

describe('Cadre des pages publiques', () => {
  function render(step: number) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.step = step;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('range le titre dans le panneau vert et le contenu dans la zone blanche', () => {
    const root = render(0);
    expect(root.querySelector('.split-aside h1')?.textContent).toBe('Titre du panneau');
    expect(root.querySelector('.split-main form button')?.textContent).toBe('Envoyer');
    expect(root.querySelector('.split-aside form')).toBeNull();
  });

  it('ramène à l’accueil par le logo et par le lien de retour', () => {
    const root = render(0);
    expect(root.querySelector('.split-logo')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('.split-back')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('.split-logo img')?.getAttribute('alt')).toBe('Mouvement TABAXI');
  });

  it('n’affiche la frise des étapes que si une étape est donnée', () => {
    expect(render(0).querySelector('.split-steps')).toBeNull();
  });

  it('marque l’étape en cours et celles qui sont faites', () => {
    const root = render(2);
    const items = Array.from(root.querySelectorAll('.split-steps li'));
    const read = (item: Element) => [
      item.querySelector('b')?.textContent,
      item.querySelector('span')?.textContent,
    ];
    expect(items.map(read)).toEqual([
      ['✓', 'Votre demande'],
      ['2', 'Examen par le bureau'],
      ['3', 'Votre espace membre'],
    ]);
    expect(items[0].classList).toContain('done');
    expect(items[1].classList).toContain('current');
    expect(items[2].classList).not.toContain('current');
  });

  it('garde l’illustration décorative hors de portée des lecteurs d’écran', () => {
    const art = render(0).querySelector('.split-art')!;
    expect(art.getAttribute('alt')).toBe('');
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.getAttribute('loading')).toBe('lazy');
  });
});
