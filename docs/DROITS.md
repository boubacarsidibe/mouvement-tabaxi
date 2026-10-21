# Droits d'accès

Règle de base : **le serveur décide, l'écran suit**. Un bouton ou un menu caché à l'écran est aussi refusé par l'API, et l'API n'envoie pas ce que l'écran ne doit pas montrer. Le fichier `backend/core/test_permissions.py` appelle chaque route sensible avec chaque profil et en est la référence.

## Les profils

| Profil | Qui |
|---|---|
| Visiteur | personne non connectée |
| Membre | compte `membre` |
| Coordonnateur | compte `coordonnateur`, avec son territoire |
| Fondateur | compte `fondateur` |
| **Gestionnaire des adhésions** | un coordonnateur ou un fondateur marqué `is_manager` par le développeur |
| **Développeur** | un fondateur marqué `is_developer` (commande `compte_developpeur`) |

La marque « gestionnaire » s'ajoute au rôle, elle ne le remplace pas. Un gestionnaire garde son territoire pour les programmes et les localités.

## Qui peut faire quoi

| Action | Visiteur | Membre | Coordonnateur | Fondateur | Gestionnaire | Développeur |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Déposer une demande, finaliser son inscription | oui | oui | oui | oui | oui | oui |
| Voir les demandes d'adhésion | non | non | sa zone | toutes | toutes | toutes |
| **Accepter, refuser, renvoyer le lien** | non | non | non | non | **oui** | **oui** |
| Voir la note interne d'une demande | non | non | non | non | oui | oui |
| Voir les membres | non | non | sa zone | tous | tous | tous |
| Voir courriel, téléphone et adresse d'un membre simple | non | non | sa zone | oui | oui | oui |
| Voir courriel, téléphone et adresse d'un membre du bureau | non | non | non (sauf les siens) | oui | oui | oui |
| **Suspendre, radier, réactiver un compte** | non | non | non | non | **oui** (membres et coordonnateurs) | **oui** (tous) |
| **Supprimer un compte** | non | non | non | non | **oui** (membres et coordonnateurs) | **oui** (tous) |
| **Choisir les gestionnaires** | non | non | non | non | non | **oui** |
| Inviter au bureau | non | non | non | oui | non | oui |
| Voir et annuler les invitations en attente (compte jamais utilisé) | non | non | non | non | non | **oui** |
| Gérer les localités (ajouter, modifier, supprimer) | non | non | non | oui | non | oui |
| Voir les localités | public | public | sa zone | toutes | sa zone | toutes |
| Programmes et activités | non | ceux de son territoire | sa zone | tous | sa zone | tous |
| Tableau de bord | non | non | sa zone | tout | adhésions : tout ; programmes : sa zone | tout |
| Exports Excel | non | non | sa zone | tout | selon la liste | tout |
| **Journal des actions** | non | non | non | non | non | **oui** |
| Modifier son profil et sa photo | non | oui | oui | oui | oui | oui |
| Voir le lien du groupe WhatsApp (`GET /api/community/`) | **oui** | oui | oui | oui | oui | oui |
| **Régler ou retirer le lien du groupe WhatsApp** (`PUT /api/community/whatsapp/`) | non | non | non | non | non | **oui** |

« Sa zone » : son territoire et ceux qui en dépendent. Hors de sa zone, un élément est introuvable (404), pas seulement interdit.

Protections propres au compte d'un fondateur ou d'un gestionnaire : un gestionnaire ne peut ni le suspendre, ni le supprimer ; seul le développeur le peut. Personne n'agit sur son propre compte (statut, suppression).

## Ce que l'écran montre selon le profil, et ce que le serveur applique

| Élément d'écran | Montré à | Appliqué par le serveur |
|---|---|---|
| Menu « Journal des actions » | développeur | `IsDeveloper` : 403 sinon |
| Bouton « Ajouter un gestionnaire » (Comptes d'accès) | développeur | `IsDeveloperAccount` : 403 sinon |
| Boutons Accepter, Refuser, Renvoyer le lien | gestionnaires, développeur | `IsAccountManager` : 403 sinon |
| Boutons Suspendre, Radier, Rendre actif, Supprimer le compte | gestionnaires, développeur (le serveur dit s'ils s'affichent : `can_change_status`, `can_erase`) | `IsAccountManager` et règles de cible |
| Menu « Comptes d'accès » et bouton Inviter | fondateurs, développeur | `IsFounderOrDeveloper` : 403 sinon |
| Encadrés « Gestionnaires des adhésions » et « Invitations en attente » | développeur | `IsDeveloperAccount` : 403 sinon |
| Encadré « Groupe WhatsApp » (régler le lien) | développeur | `IsDeveloperAccount` : 403 sinon ; seuls les liens `https://chat.whatsapp.com/…` sont acceptés |
| Carte « Rejoindre le groupe WhatsApp » (page d'accueil publique et accueil membre), ligne « Groupe WhatsApp » (menu du bureau) | tout le monde, connecté ou non | voulu public : la route est dans `PUBLIC_ROUTES`. Le lien est en base (`SiteSetting`), jamais dans le code ; seul le développeur le règle |
| Qui est gestionnaire (badge, filtre) | développeur | le serveur envoie `is_manager` faux aux autres et ignore le filtre |
| Ajouter, modifier, supprimer une localité | fondateurs | `FounderWrites` : 403 sinon |
| Demandes d'adhésion en lecture | tout le bureau | `IsBureau` et périmètre |
| Courriel d'un membre du bureau | fondateurs, gestionnaires, développeur | le serveur n'envoie pas la valeur aux autres (`null`) |
| Note interne d'une demande | gestionnaires, développeur | le serveur envoie une valeur vide aux autres |

## Garde-fous automatiques

- `DEFAULT_PERMISSION_CLASSES = IsAuthenticated` : une nouvelle route est fermée par défaut.
- Le test d'inventaire liste les routes ouvertes à tous (`PUBLIC_ROUTES`) ; en ajouter une fait échouer le test tant qu'elle n'est pas confirmée.
- Le test d'inventaire appelle aussi chaque route privée sans connexion : elle doit répondre 401.
- L'administration Django est fermée en ligne ; la marque développeur et la marque gestionnaire n'y sont pas modifiables.

## Ajouter une route

1. Choisir sa classe de droit (`IsBureau`, `IsAccountManager`, `IsFounder`, `IsDeveloper`…) et, si elle touche des données par territoire, le périmètre (`territories.scope`, `adhesions=True` pour les demandes et les membres).
2. Ajouter la route à `core/test_permissions.py` avec les profils autorisés.
3. Mettre le même contrôle côté écran (garde de route, menu, bouton), sans jamais s'y fier seul.
