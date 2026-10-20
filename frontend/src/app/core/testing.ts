import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { LOCALE_ID } from '@angular/core';
import { CurrentUser } from './auth.service';

registerLocaleData(localeFr);

/** Dates en français dans les tests, comme dans l'application. */
export const FRENCH = { provide: LOCALE_ID, useValue: 'fr' };

/** Comptes d'essai pour les tests (aucune donnée réelle). */
export const TEST_MEMBER: CurrentUser = {
  id: 1,
  email: 'membre@example.org',
  first_name: 'Awa',
  last_name: 'Ndiaye',
  role: 'membre',
  role_label: 'Membre simple',
  is_bureau: false,
  is_developer: false,
  is_manager: false,
  territory: {
    id: 10,
    name: 'Podor',
    kind: 'commune',
    kind_label: 'Commune',
    path: 'Sénégal › Saint-Louis › Podor',
  },
};

export const TEST_COORDINATOR: CurrentUser = {
  ...TEST_MEMBER,
  id: 2,
  email: 'coord@example.org',
  role: 'coordonnateur',
  role_label: 'Coordonnateur',
  is_bureau: true,
};

export const TEST_FOUNDER: CurrentUser = {
  ...TEST_MEMBER,
  id: 3,
  email: 'fondateur@example.org',
  first_name: 'Moussa',
  last_name: 'Diop',
  role: 'fondateur',
  role_label: 'Membre fondateur',
  is_bureau: true,
  territory: null,
};

/** Compte du développeur : un fondateur marqué en ligne de commande (``compte_developpeur``). */
export const TEST_DEVELOPER: CurrentUser = {
  ...TEST_FOUNDER,
  id: 4,
  email: 'dev@example.org',
  is_developer: true,
};

export const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

/** Gestionnaire des adhésions : un coordonnateur choisi par le développeur, seul à décider des demandes, des statuts et des suppressions. */
export const TEST_MANAGER: CurrentUser = {
  ...TEST_COORDINATOR,
  id: 5,
  email: 'gestionnaire@example.org',
  first_name: 'Awa',
  last_name: 'Kane',
  is_manager: true,
};
