import { Routes } from '@angular/router';
import { authGuard, bureauGuard, developerGuard, founderGuard, guestGuard } from './core/auth.guards';
import { ResetPasswordPage } from './pages/reset-password-page';
import { AuthPage } from './pages/auth-page';
import { FinalizePage } from './pages/finalize-page';
import { InvitationPage } from './pages/invitation-page';
import { JoinPage } from './pages/join-page';
import { PrivacyPage } from './pages/privacy-page';
import { PublicPage } from './pages/public-page';
import { RequestStatusPage } from './pages/request-status-page';
import { SeoData } from './core/seo';

/** Espace membre : toute personne connectée. */
function member(path: string, view: string, title: string) {
  // Chargé à la demande : l'espace membre n'alourdit pas la page d'accueil.
  return {
    path,
    loadComponent: () => import('./pages/member-page').then((module) => module.MemberPage),
    canActivate: [authGuard],
    data: { view },
    title,
  };
}

/**
 * Pages publiques à référencer : titre, description et adresse canonique pour Google et les réseaux sociaux.
 * Toute route sans `seo` est servie avec « noindex » (voir `core/seo.ts`) ; ajouter une page ici = l'indexer,
 * et penser à `public/sitemap.xml` et à `app.routes.server.ts` (pré-rendu).
 */
const SEO: Record<'accueil' | 'adherer' | 'confidentialite', SeoData> = {
  accueil: {
    description:
      'Le Mouvement TABAXI rassemble des citoyens engagés au Sénégal. Découvrez le mouvement, ses programmes par territoire et déposez votre demande d’adhésion.',
    structuredData: true,
  },
  adherer: {
    description:
      'Demandez à rejoindre le Mouvement TABAXI : un formulaire d’environ trois minutes, une réponse du bureau par courriel, puis votre carte de membre.',
  },
  confidentialite: {
    description:
      'Ce que le Mouvement TABAXI conserve sur ses membres, pourquoi, qui peut y accéder, et comment exercer vos droits d’accès, de correction et de suppression.',
  },
};

const ACCESS = { bureau: bureauGuard, founders: founderGuard, developer: developerGuard };

/** Interface du bureau exécutif : coordonnateurs et fondateurs, fondateurs seuls, ou développeur seul. */
function bureau(path: string, view: string, title: string, access: keyof typeof ACCESS = 'bureau') {
  return {
    path,
    // Chargé à la demande : l'interface du bureau n'alourdit pas la page d'accueil.
    loadComponent: () => import('./pages/admin-page').then((module) => module.AdminPage),
    canActivate: [ACCESS[access]],
    data: { view },
    title,
  };
}

export const routes: Routes = [
  {
    path: '',
    component: PublicPage,
    data: { seo: SEO.accueil },
    title: 'Mouvement TABAXI — Mouvement citoyen au Sénégal',
  },
  {
    path: 'adherer',
    component: JoinPage,
    data: { mode: 'request', seo: SEO.adherer },
    title: 'Adhérer au Mouvement TABAXI — Demande d’adhésion',
  },
  { path: 'finaliser', component: FinalizePage, title: 'Finaliser mon adhésion — TABAXI' },
  { path: 'adherer/confirmation', component: RequestStatusPage, title: 'Demande reçue — TABAXI' },
  {
    path: 'connexion',
    component: AuthPage,
    canActivate: [guestGuard],
    data: { mode: 'login' },
    title: 'Connexion — TABAXI',
  },
  {
    path: 'mot-de-passe-oublie',
    component: AuthPage,
    data: { mode: 'forgot' },
    title: 'Mot de passe oublié — TABAXI',
  },
  { path: 'nouveau-mot-de-passe', component: ResetPasswordPage, title: 'Nouveau mot de passe — TABAXI' },
  { path: 'invitation', component: InvitationPage, title: 'Invitation au bureau — TABAXI' },
  {
    path: 'confidentialite',
    component: PrivacyPage,
    data: { seo: SEO.confidentialite },
    title: 'Confidentialité et données personnelles — Mouvement TABAXI',
  },

  member('membre', 'home', 'Mon espace — TABAXI'),
  member('membre/programmes', 'programs', 'Programmes — TABAXI'),
  member('membre/carte', 'card', 'Ma carte — TABAXI'),
  member('membre/profil', 'profile', 'Mon profil — TABAXI'),
  member('membre/securite', 'security', 'Sécurité du compte — TABAXI'),
  member('membre/activites/:id', 'activity', 'Activité — TABAXI'),

  bureau('bureau', 'dashboard', 'Tableau de bord — TABAXI'),
  bureau('bureau/demandes', 'requests', 'Demandes d’adhésion — TABAXI'),
  bureau('bureau/demandes/:id', 'request-detail', 'Demande d’adhésion — TABAXI'),
  bureau('bureau/membres', 'members', 'Base des membres — TABAXI'),
  bureau('bureau/membres/:id', 'member-detail', 'Fiche membre — TABAXI'),
  bureau('bureau/programmes', 'programs', 'Programmes — TABAXI'),
  bureau('bureau/programmes/nouveau', 'program-new', 'Nouveau programme — TABAXI'),
  bureau('bureau/programmes/:id', 'program-detail', 'Fiche du programme — TABAXI'),
  bureau('bureau/programmes/:id/modifier', 'program-edit', 'Modifier le programme — TABAXI'),
  bureau('bureau/programmes/:programId/activites/nouvelle', 'activity-new', 'Planifier une activité — TABAXI'),
  bureau('bureau/activites/:id', 'activity-detail', 'Fiche de l’activité — TABAXI'),
  bureau('bureau/activites/:id/modifier', 'activity-edit', 'Modifier l’activité — TABAXI'),
  bureau('bureau/activites/:id/compte-rendu', 'report', 'Compte rendu — TABAXI'),
  bureau('bureau/activites/:id/presences', 'attendance', 'Présences — TABAXI'),
  bureau('bureau/territoires', 'territories', 'Localités — TABAXI'),
  bureau('bureau/comptes', 'accounts', 'Comptes d’accès — TABAXI', 'founders'),
  bureau('bureau/comptes/inviter', 'invite', 'Inviter un coordonnateur — TABAXI', 'founders'),
  bureau('bureau/coordonnateurs', 'coordinators', 'Coordonnateurs — TABAXI'),
  bureau('bureau/journal', 'audit', 'Journal des actions — TABAXI', 'developer'),
  { path: '**', redirectTo: '' },
];
