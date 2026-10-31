import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject, input } from '@angular/core';
import { CommunityService } from '../core/community.service';

/**
 * Lien vers le groupe WhatsApp du mouvement, pour tout le monde, connecté ou non. N'affiche rien tant que le
 * développeur n'a pas réglé le lien. S'ouvre dans un nouvel onglet : la plateforme reste ouverte.
 *
 * - `card` : encadré de la page d'accueil publique et de l'accueil de l'espace membre ;
 * - `nav` : ligne du menu de l'interface du bureau ;
 * - `button` : bouton seul, par exemple à la fin de l'inscription ;
 * - `outline` / `outline-light` : bouton à contour, pour un fond clair / un fond sombre (page d'accueil).
 */
@Component({
  selector: 'app-whatsapp-link',
  template: `
    @if (community.whatsapp(); as url) {
      @switch (variant()) {
        @case ('card') {
          <section class="whatsapp-card" aria-labelledby="whatsapp-title">
            <span class="whatsapp-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
                <path d="M12 3a9 9 0 0 0-7.8 13.4L3 21l4.7-1.2A9 9 0 1 0 12 3z" />
                <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" stroke-width="2.4" />
              </svg>
            </span>
            <div class="whatsapp-text">
              <h2 id="whatsapp-title">Rejoindre le groupe WhatsApp du mouvement</h2>
              <p>Échangez avec les autres membres et suivez les nouvelles du mouvement.</p>
            </div>
            <a class="btn btn-green whatsapp-action" [href]="url" target="_blank" rel="noopener noreferrer">
              Rejoindre le groupe
            </a>
          </section>
        }
        @case ('nav') {
          <a class="whatsapp-nav" [href]="url" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3a9 9 0 0 0-7.8 13.4L3 21l4.7-1.2A9 9 0 1 0 12 3z" />
            </svg>
            Groupe WhatsApp
          </a>
        }
        @case ('outline') {
          <a class="btn btn-outline-dark" [href]="url" target="_blank" rel="noopener noreferrer">Rejoindre le groupe WhatsApp</a>
        }
        @case ('outline-light') {
          <a class="btn btn-outline-light" [href]="url" target="_blank" rel="noopener noreferrer">Rejoindre le groupe WhatsApp</a>
        }
        @default {
          <a class="btn btn-green" [href]="url" target="_blank" rel="noopener noreferrer">Rejoindre le groupe WhatsApp</a>
        }
      }
    }
  `,
})
export class WhatsappLink implements OnInit {
  protected readonly community = inject(CommunityService);
  readonly variant = input<'card' | 'nav' | 'button' | 'outline' | 'outline-light'>('card');
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  ngOnInit(): void {
    // Pas de lecture à la construction du site : le lien n'est pas écrit en dur dans le HTML des pages publiques.
    if (this.browser) void this.community.load();
  }
}
