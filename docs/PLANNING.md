# Planning des sprints

Sprints de 2 jours ouvrés, du jeudi 15 au jeudi 29 octobre 2026 (rendu). Les hypothèses de calendrier sont détaillées dans [HYPOTHESES.md](HYPOTHESES.md). Les tâches sont suivies dans les [sprints GitHub](https://github.com/boubacarsidibe/mouvement-tabaxi/milestones).

Tailles : S ≈ ½ jour, M ≈ 1 jour, L ≈ 2 jours.

| Sprint | Dates | Charge prévue |
|---|---|---|
| Sprint 0 – Cadrage et mise en place | jeudi 15 et vendredi 16 octobre 2026 | 2.5 j |
| Sprint 1 – Socle et connexion | lundi 19 et mardi 20 octobre 2026 | 2 j |
| Sprint 2 – Connexion et demandes d'adhésion | mercredi 21 et jeudi 22 octobre 2026 | 2.5 j |
| Sprint 3 – Formulaire d'adhésion et courriels | vendredi 23 et lundi 26 octobre 2026 | 2 j |
| Sprint 4 – Examen des demandes | mardi 27 et mercredi 28 octobre 2026 | 2 j |
| Sprint 5 – Stabilisation et rendu | jeudi 29 octobre 2026 (rendu) | 1.5 j |
| Après le rendu | après le rendu, à planifier | 23 j (hors rendu) |

## Avancement au 19 octobre 2026

Le travail a pris de l'avance sur ce calendrier : tout le périmètre du rendu est livré, ainsi que presque tout « Après le rendu ». Le site est en ligne depuis le 16 octobre. L'état de chaque tâche est indiqué ci-dessous (**Fait**, **Livré, issue à fermer**, **En cours**, **À faire**). Le bilan, avec les écarts et ce qui reste, est dans [COMPTE-RENDU-SPRINTS.md](COMPTE-RENDU-SPRINTS.md).

| Sprint | Tâches | Livrées | Reste |
|---|---|---|---|
| Sprint 0 | 4 | 1 | #9, #10, #11 |
| Sprints 1 à 4 | 11 | 11 | - |
| Sprint 5 | 2 | 1 | #24 (en cours) |
| Après le rendu | 32 | 30 | #50, #51 |

## Sprint 0 – Cadrage et mise en place

**Dates :** jeudi 15 et vendredi 16 octobre 2026

**Objectif :** Cadrer le projet, documenter le dépôt et décider de l'hébergement.

- [#8](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/8) Mettre en place la documentation et l'organisation du dépôt (S) : **Fait**
- [#9](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/9) Comparer des solutions d'hébergement pour Django et Angular (M) : **À faire**
- [#10](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/10) Valider les points ouverts du cahier des charges avec les fondateurs (S) : **À faire**
- [#11](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/11) Préparer la démarche auprès de la CDP (S) : **À faire**

## Sprint 1 – Socle et connexion

**Dates :** lundi 19 et mardi 20 octobre 2026

**Objectif :** Poser le socle du backend, les territoires et l'API de connexion.

- [#12](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/12) Structurer le backend : applications, API REST et point de contrôle de santé (S) : **Fait**
- [#13](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/13) Créer le modèle des territoires hiérarchiques (pays, région, commune) (M) : **Fait**
- [#14](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/14) Créer l'API de connexion et de déconnexion par courriel (S) : **Fait**

## Sprint 2 – Connexion et demandes d'adhésion

**Dates :** mercredi 21 et jeudi 22 octobre 2026

**Objectif :** Écran de connexion avec redirection par rôle, et dépôt de demandes côté serveur.

- [#15](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/15) Créer la page de connexion et la redirection selon le rôle (M) : **Fait**
- [#16](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/16) Créer le modèle de demande d'adhésion et l'API de dépôt (M) : **Fait**
- [#17](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/17) Exposer la liste publique des territoires pour le formulaire (S) : **Fait**

## Sprint 3 – Formulaire d'adhésion et courriels

**Dates :** vendredi 23 et lundi 26 octobre 2026

**Objectif :** Page d'accueil, formulaire d'adhésion et envoi de courriels.

- [#18](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/18) Créer le formulaire de demande d'adhésion (M) : **Fait**
- [#19](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/19) Créer la page d'accueil publique (S) : **Fait**
- [#20](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/20) Mettre en place l'envoi de courriels (S) : **Fait**

## Sprint 4 – Examen des demandes

**Dates :** mardi 27 et mercredi 28 octobre 2026

**Objectif :** Examen des demandes par les fondateurs et acceptation avec lien personnel.

- [#21](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/21) Créer l'API d'examen des demandes réservée aux fondateurs (M) : **Fait**
- [#22](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/22) Accepter une demande : lien personnel à usage unique et courriel (M) : **Fait**

## Sprint 5 – Stabilisation et rendu

**Dates :** jeudi 29 octobre 2026 (rendu)

**Objectif :** Écran d'examen, stabilisation, documentation finale et présentation du rendu.

- [#23](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/23) Créer l'écran d'examen des demandes (M) : **Fait**
- [#24](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/24) Stabiliser, mettre à jour la documentation et préparer la présentation du rendu (S) : **En cours**

## Après le rendu

**Dates :** après le rendu, à planifier

**Objectif :** Fonctionnalités restantes du cahier des charges, par ordre de priorité.

- [#25](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/25) Finaliser l'inscription : API du lien personnel (M) : **Fait**
- [#26](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/26) Créer la page de finalisation de l'inscription (M) : **Fait**
- [#27](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/27) Réduire automatiquement les photos avant envoi (S) : **Fait**
- [#28](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/28) Ajouter la page « données personnelles » et la case de consentement (S) : **Fait**
- [#29](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/29) Créer le mot de passe oublié par courriel (M) : **Fait**
- [#30](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/30) Inviter un coordonnateur ou un fondateur par courriel (M) : **Fait**
- [#31](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/31) Déconnecter automatiquement après inactivité (S) : **Fait**
- [#32](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/32) Bloquer temporairement la connexion après plusieurs échecs (S) : **Fait**
- [#33](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/33) Créer la page de profil du membre (M) : **Fait**
- [#34](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/34) Générer automatiquement le numéro de membre (S) : **Fait**
- [#35](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/35) Créer la carte numérique (affichage, téléchargement, impression) (M) : **Fait**
- [#36](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/36) Appliquer les droits d'accès par territoire (M) : **Fait**
- [#37](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/37) Créer le tableau de bord du bureau exécutif (M) : **Fait**
- [#38](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/38) Créer la base des membres simples avec filtres (M) : **Fait**
- [#39](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/39) Créer la base des coordonnateurs (S) : **Fait**
- [#40](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/40) Suspendre ou radier un membre (S) : **Fait**
- [#41](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/41) Créer l'écran de gestion des territoires (M) : **Livré, issue à fermer**
- [#42](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/42) Créer le journal des actions (M) : **Fait**
- [#43](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/43) Exporter la liste affichée en fichier Excel (M) : **Fait**
- [#44](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/44) Créer et modifier un programme (M) : **Fait**
- [#45](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/45) Afficher les programmes du territoire au membre (M) : **Fait**
- [#46](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/46) Planifier des activités dans un programme (M) : **Fait**
- [#47](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/47) Permettre au membre de s'inscrire à une activité (M) : **Fait**
- [#48](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/48) Rédiger le compte rendu d'une activité (S) : **Fait**
- [#49](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/49) Noter les présences à une activité (S) : **Fait**
- [#50](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/50) Mettre en place la sauvegarde hebdomadaire de la base (S) : **À faire**
- [#51](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/51) Préparer et exécuter la recette avec le bureau (M) : **À faire**
- [#52](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/52) Mettre en ligne la plateforme sur l'hébergement choisi (M) : **Livré, issue à fermer**
- [#63](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/63) Renforcer la sécurité : Argon2, HTTPS strict et en-têtes de sécurité (S) : **Fait**
- [#64](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/64) Chiffrer en base les données personnelles sensibles (M) : **Fait**
- [#79](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/79) Afficher le site à 150 % par défaut sur ordinateur (S) : **Livré, issue à fermer**
- [#81](https://github.com/boubacarsidibe/mouvement-tabaxi/issues/81) Remplacer les accès de démonstration de l'accueil par une connexion identifiée (S) : **Fait**
