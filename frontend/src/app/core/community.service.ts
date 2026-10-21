import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

interface CommunityResponse {
  whatsapp_url: string | null;
}

/**
 * Lien du groupe WhatsApp du mouvement. Le serveur le donne à tout le monde, connecté ou non ; seul le
 * développeur le règle. Le lien n'est pas dans le code de l'écran : il est lu une fois par session.
 */
@Injectable({ providedIn: 'root' })
export class CommunityService {
  private readonly http = inject(HttpClient);
  private loading?: Promise<void>;

  /** Lien du groupe, ou `null` tant qu'aucun n'est réglé (ou avant la lecture). */
  readonly whatsapp = signal<string | null>(null);

  /** Lit le lien auprès du serveur, une seule fois ; sans lien lisible, l'écran n'affiche simplement rien. */
  load(): Promise<void> {
    this.loading ??= firstValueFrom(this.http.get<CommunityResponse>('/api/community/')).then(
      (response) => this.whatsapp.set(response.whatsapp_url),
      () => undefined,
    );
    return this.loading;
  }

  /** Règle le lien (chaîne vide : le retire) ; réservé au développeur. */
  async saveWhatsapp(url: string): Promise<void> {
    const response = await firstValueFrom(this.http.put<CommunityResponse>('/api/community/whatsapp/', { url }));
    this.whatsapp.set(response.whatsapp_url);
    this.loading = Promise.resolve();
  }
}
