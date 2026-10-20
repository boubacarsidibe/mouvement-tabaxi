import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TerritorySummary } from './auth.service';
import { Download, fetchFile } from './download';

export type MemberStatus = 'actif' | 'suspendu' | 'radie';
export type MemberOrdering = 'name' | '-name' | 'place' | '-place' | 'date' | '-date';

/** Une ligne de la base des membres. */
export interface ListedMember {
  /** Identifiant public (aléatoire) : c'est lui qui figure dans les adresses. */
  id: string;
  number: string;
  first_name: string;
  last_name: string;
  /** Courriel : le serveur ne l'envoie pas pour un membre du bureau à qui n'a pas à le voir (`null`). */
  email: string | null;
  role: string;
  role_label: string;
  territory: TerritorySummary | null;
  /** Date d'adhésion au format AAAA-MM-JJ. */
  joined_on: string;
  status: MemberStatus;
  status_label: string;
  /** Gestionnaire des adhésions : coordonnateur ou fondateur chargé des adhésions, suspensions et suppressions. */
  is_manager: boolean;
}

export interface StatusChange {
  id: number;
  from_status: MemberStatus;
  from_status_label: string;
  to_status: MemberStatus;
  to_status_label: string;
  reason: string;
  changed_by: { id: number; first_name: string; last_name: string } | null;
  changed_at: string;
}

/** Fiche d'un membre. L'historique des statuts n'est envoyé qu'à qui peut changer ce statut (`null` sinon). */
export interface MemberRecord extends ListedMember {
  phone: string | null;
  address: string | null;
  photo_url: string | null;
  status_history: StatusChange[] | null;
  /** Fondateur : tout compte ; coordonnateur : les membres simples de sa zone ; jamais son propre compte. */
  can_change_status: boolean;
  /** Gestionnaires : effacer les données personnelles d'un compte (jamais le sien, ni un fondateur). */
  can_erase: boolean;
  /** Le développeur seul donne ou retire la marque « gestionnaire », à un coordonnateur ou un fondateur. */
  can_set_manager: boolean;
  /** Tout le bureau modifie la fiche d'un autre coordonnateur ; jamais celle d'un fondateur ni la sienne. */
  can_edit: boolean;
  /** Dossier complet du compte : le développeur seul le reçoit (`null` sinon). */
  developer_file: DeveloperFile | null;
}

/** Ce que le développeur voit en plus : état du compte, demande d'origine, activités. */
export interface DeveloperFile {
  account: {
    is_active: boolean;
    role: string;
    role_label: string;
    is_manager: boolean;
    is_developer: boolean;
    territory_path: string | null;
    date_joined: string;
    last_login: string | null;
    has_password: boolean;
  };
  rules_accepted_at: string | null;
  file_created_at: string;
  application: {
    reference: string | null;
    status_label: string;
    profession: string;
    motivation: string;
    created_at: string;
    consent_at: string;
    decided_at: string | null;
    rejection_reason: string;
    internal_note: string;
  } | null;
  activities: {
    title: string;
    program: string;
    starts_at: string;
    registered_at: string | null;
    attended: boolean;
  }[];
}

/** Ce que le bureau peut changer sur la fiche d'un coordonnateur. */
export interface CoordinatorEdit {
  first_name: string;
  last_name: string;
  territory: number;
  phone?: string;
  address?: string;
}

export interface MemberPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: ListedMember[];
}

export interface MemberFilters {
  /** Rôles recherchés, séparés par des virgules ; les membres simples si absent. */
  role?: string;
  status?: MemberStatus | '';
  /** Seulement les gestionnaires (`true`) ou seulement ceux qui ne le sont pas (`false`). */
  manager?: boolean;
  /** Territoire et tous ceux qui en dépendent. */
  territory?: number | '';
  /** Date d'adhésion de, au format AAAA-MM-JJ (bornes comprises). */
  joined_from?: string;
  joined_to?: string;
  search?: string;
  ordering?: MemberOrdering;
  page?: number;
}

/** Base des membres du bureau exécutif et changement de statut par les fondateurs. */
@Injectable({ providedIn: 'root' })
export class MembersService {
  private readonly http = inject(HttpClient);

  list(filters: MemberFilters = {}): Promise<MemberPage> {
    let params = this.params(filters);
    if (filters.page && filters.page > 1) params = params.set('page', filters.page);
    return firstValueFrom(this.http.get<MemberPage>('/api/members/', { params }));
  }

  /** Fichier Excel de la liste affichée : les mêmes filtres, sans les pages. */
  exportList(filters: MemberFilters = {}): Promise<Download> {
    return fetchFile(this.http, '/api/members/export/', this.params(filters));
  }

  private params(filters: MemberFilters): HttpParams {
    let params = new HttpParams();
    if (filters.role) params = params.set('role', filters.role);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.manager !== undefined) params = params.set('manager', filters.manager ? 'true' : 'false');
    if (filters.territory) params = params.set('territory', filters.territory);
    if (filters.joined_from) params = params.set('joined_from', filters.joined_from);
    if (filters.joined_to) params = params.set('joined_to', filters.joined_to);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.ordering && filters.ordering !== '-date')
      params = params.set('ordering', filters.ordering);
    return params;
  }

  get(id: string): Promise<MemberRecord> {
    return firstValueFrom(this.http.get<MemberRecord>(`/api/members/${id}/`));
  }

  setManager(id: string, manager: boolean): Promise<MemberRecord> {
    return firstValueFrom(this.http.post<MemberRecord>(`/api/members/${id}/manager/`, { manager }));
  }

  erase(id: string, reason: string): Promise<MemberRecord> {
    return firstValueFrom(this.http.post<MemberRecord>(`/api/members/${id}/erase/`, { reason }));
  }

  updateCoordinator(id: string, changes: CoordinatorEdit): Promise<MemberRecord> {
    return firstValueFrom(this.http.patch<MemberRecord>(`/api/members/${id}/`, changes));
  }

  changeStatus(id: string, status: MemberStatus, reason: string): Promise<MemberRecord> {
    return firstValueFrom(
      this.http.post<MemberRecord>(`/api/members/${id}/status/`, { status, reason }),
    );
  }
}
