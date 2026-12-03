import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentUser } from './auth.service';

export interface InvitationDraft {
  email: string;
  first_name: string;
  last_name: string;
  role: 'coordonnateur' | 'fondateur';
  territory: number | null;
  /** Renvoie l'invitation d'un compte resté en attente (le serveur l'a signalé par `invitation_pending`). */
  resend?: true;
  /** Nomme au bureau un membre qui a déjà un compte, sans invitation (signalé par `account_promotable`). */
  promote?: true;
}

/** Ce que le serveur renvoie sur la personne invitée. */
export interface InvitationInfo {
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  role_label: string;
  territory: number | null;
  territory_name: string | null;
}

/** Invitation envoyée et pas encore acceptée. L'identifiant ne permet pas d'utiliser le lien. */
export interface PendingInvitation {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  role_label: string;
  territory: string | null;
  /** Absent pour une invitation envoyée par le développeur. */
  invited_by: string | null;
  created_at: string;
  expires_at: string;
  expired: boolean;
}

/** Invitation au bureau : envoi par un fondateur, puis acceptation par la personne invitée. */
@Injectable({ providedIn: 'root' })
export class InvitationService {
  private readonly http = inject(HttpClient);

  send(draft: InvitationDraft): Promise<InvitationInfo> {
    return firstValueFrom(this.http.post<InvitationInfo>('/api/auth/invitations/', draft));
  }

  pending(): Promise<PendingInvitation[]> {
    return firstValueFrom(this.http.get<PendingInvitation[]>('/api/auth/invitations/pending/'));
  }

  /** Annule une invitation jamais acceptée : le compte vide est supprimé. */
  async cancel(id: string): Promise<void> {
    await firstValueFrom(this.http.post<void>(`/api/auth/invitations/${id}/cancel/`, {}));
  }

  /** Le jeton voyage dans le corps de la requête, jamais dans l'adresse. */
  check(token: string): Promise<InvitationInfo & { expires_at: string }> {
    return firstValueFrom(
      this.http.post<InvitationInfo & { expires_at: string }>('/api/auth/invitation/check/', { token }),
    );
  }

  accept(token: string, password: string, passwordConfirm: string): Promise<CurrentUser> {
    return firstValueFrom(
      this.http.post<CurrentUser>('/api/auth/invitation/accept/', {
        token,
        password,
        password_confirm: passwordConfirm,
      }),
    );
  }
}
