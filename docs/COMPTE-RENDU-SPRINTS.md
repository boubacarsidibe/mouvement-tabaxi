# Compte rendu des sprints

Bilan au **19 octobre 2026**, dix jours avant le rendu du 29 octobre. Le détail tâche par tâche est dans [BACKLOG.md](BACKLOG.md) et [PLANNING.md](PLANNING.md) ; les issues GitHub font foi.

## En bref

- **Prévu pour le rendu** (sprints 0 à 5) : connexion, demande d'adhésion, examen des demandes par les fondateurs et acceptation avec lien personnel. **Tout est fait.**
- **Prévu après le rendu** : finalisation de l'inscription, espace membre et carte, interface du bureau, programmes et activités, sécurité. **Presque tout est déjà fait.**
- **En ligne** : site et API sur Vercel, base PostgreSQL sur Neon, à l'adresse `https://mouvement-tabaxi-app.vercel.app` (voir [DEPLOIEMENT.md](DEPLOIEMENT.md)).
- **Tâches** : 43 sur 49 sont livrées. 40 issues sont fermées, et 3 travaux livrés ont une issue restée ouverte (#41, #52, #79). Il reste 6 tâches : #9, #10, #11, #24, #50 et #51.
- **Tests** : 565 tests côté serveur et 185 côté écrans, tous passants sur `main` le 19 octobre. Un test rejoue la démonstration de bout en bout (`backend/applications/tests/test_parcours.py`).

## Ce qui est livré

| Famille | Livré | Issues |
|---|---|---|
| Adhésion | Page d'accueil, formulaire de demande, courriels, acceptation avec lien personnel (7 jours, usage unique), renvoi du lien, finalisation de l'inscription avec photo | #16 à #20, #22, #25, #26 |
| Connexion et comptes | Connexion unique avec redirection selon le rôle, mot de passe oublié, invitation d'un coordonnateur ou d'un fondateur, déconnexion du bureau après 30 minutes, accès identifiés à la place des raccourcis de démonstration | #14, #15, #29 à #31, #81 |
| Espace membre | Profil, numéro de membre, carte numérique (téléchargement, impression), programmes du territoire, inscription aux activités, affichage agrandi sur ordinateur | #33 à #35, #45, #47, #79 |
| Bureau exécutif | Territoires, examen des demandes, tableau de bord, bases des membres et des coordonnateurs, suspension et radiation, gestion des territoires, journal des actions, export Excel | #13, #21, #23, #37 à #43 |
| Programmes et activités | Programmes, activités, comptes rendus, présences | #44, #46, #48, #49 |
| Qualité et sécurité | Photos réduites avant l'envoi, page « données personnelles » et consentement, blocage après plusieurs échecs, droits par territoire, Argon2 et https strict, chiffrement des données sensibles | #27, #28, #32, #36, #63, #64 |
| Mise en ligne | Production sur Vercel avec Neon, migrations à chaque mise en ligne, courriels par SMTP | #52 |

## Écarts par rapport au planning

- **Avance** : le planning prévoyait le rendu le 29 octobre et le reste « après le rendu ». Le 19 octobre, le périmètre du rendu et presque tout l'« après le rendu » sont livrés.
- **Mise en ligne avancée** : le site est en production depuis le 16 octobre, pendant le sprint 0, qui ne prévoyait que le choix de l'hébergement.
- **Hébergement** : tout reste sur Vercel. Une préparation pour Railway a été faite (PR #94), puis retirée (PR #108, à fusionner). La comparaison écrite demandée par #9 n'est pas faite.
- **Façon de livrer** : le travail a été regroupé dans `main` le 17 octobre (PR #102). Les anciennes PR empilées restent ouvertes, alors que leur contenu est déjà dans `main`.
- **Tâches ajoutées en cours de route** : #63, #64, #79 et #81, absentes du backlog de départ.

## Reste à faire avant le rendu

| Sujet | Détail |
|---|---|
| Démonstration | Répéter le parcours de [DEMONSTRATION.md](DEMONSTRATION.md) en ligne, avec un vrai compte fondateur et une boîte courriel consultable (#24). |
| Adresse du site | `https://tabaxi.vercel.app`, proposée comme adresse stable par la PR #105, répond « DEPLOYMENT_NOT_FOUND » le 19 octobre. Il faut l'attribuer au projet du site dans Vercel avant de fusionner #105. D'ici là, l'adresse en service est `https://mouvement-tabaxi-app.vercel.app`. |
| PR vers `main` | #103 à #108 attendent une relecture. |
| Issues à fermer | #41, #52 et #79 : le travail est dans `main`. |
| Points ouverts | Valider le cahier des charges avec les fondateurs (#10), démarche auprès de la CDP (#11), comparaison des hébergements (#9). |
| Après le rendu | Sauvegarde hebdomadaire de la base (#50), recette avec le bureau (#51). |
