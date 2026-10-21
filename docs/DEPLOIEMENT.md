# Déploiement

Aujourd'hui, tout tourne sur deux projets Vercel, avec une base Neon et un service d'envoi de courriels (Gmail, par SMTP). À terme, le serveur Django passera sur Railway et le site restera sur Vercel : la configuration Railway est prête dans le dépôt (voir [Railway](#railway--serveur-django-préparé)), la bascule attend le choix d'un plan Railway.

| Élément | Où | Détail |
|---|---|---|
| Site Angular | projet `mouvement-tabaxi-app`, dossier racine `frontend`, `https://mouvement-tabaxi-app.vercel.app` | `frontend/vercel.json` renvoie `/api/…` vers `https://mouvement-tabaxi-api.vercel.app/api/$1` et les autres pages vers `index.csr.html` (le site sans contenu écrit : les pages publiques, elles, sont pré-rendues à la construction, voir [REFERENCEMENT.md](REFERENCEMENT.md)) |
| API Django | projet `mouvement-tabaxi-api`, dossier racine `backend`, préréglage Django, `https://mouvement-tabaxi-api.vercel.app` | `backend/vercel.json` applique les migrations à chaque mise en ligne (`python manage.py migrate --noinput`) |
| Base de données | Neon `mouvement-tabaxi-db`, reliée au projet de l'API | fournit `DATABASE_URL` |
| Photos de profil | dans la base, chiffrées | par défaut en production (le disque de Vercel est effacé entre deux appels) |
| Courriels | Gmail du mouvement, par SMTP | obligatoire en production |

Le navigateur reste sur l'adresse du site : les cookies de session et la protection CSRF fonctionnent sans réglage de domaine.

Vérification rapide : `https://mouvement-tabaxi-app.vercel.app/api/health/` répond `{"status": "ready"}` quand l'API et la base répondent.

## Variables de l'API (Production)

| Variable | Valeur |
|---|---|
| `DJANGO_SECRET_KEY` | valeur aléatoire de 50 caractères au moins |
| `FIELD_ENCRYPTION_KEYS` | clé Fernet (voir `backend/.env.example`), **à sauvegarder hors de Vercel** |
| `DATABASE_URL` | fournie par Neon (obligatoire : sans elle, l'API refuse de démarrer) |
| `DJANGO_ALLOWED_HOSTS` | domaine de l'API, par exemple `mouvement-tabaxi-api.vercel.app` |
| `CORS_ALLOWED_ORIGINS` | adresse https du site (sert aussi à la protection CSRF) |
| `CSRF_TRUSTED_ORIGINS` | facultatif ; par défaut les origines CORS, plus l'origine de `FRONTEND_URL` |
| `FRONTEND_URL` | adresse https du site (liens envoyés par courriel) |
| `DJANGO_BEHIND_HTTPS_PROXY` | `1` |
| `LOGIN_TRUSTED_PROXIES` | `1` |
| `EMAIL_HOST` | `smtp.gmail.com` |
| `EMAIL_PORT` | `587` |
| `EMAIL_HOST_USER` | adresse Gmail qui envoie |
| `EMAIL_HOST_PASSWORD` | mot de passe d'application Gmail (type « Secret » sur Vercel) |
| `DEFAULT_FROM_EMAIL` | `Mouvement TABAXI <la même adresse Gmail>` |

### Suspendre ou radier le compte d'un membre fondateur (cas rare)

La plateforme ne le permet à personne, pas même à un autre fondateur. Sur demande écrite du bureau, le développeur le fait depuis un poste, avec les variables de la production, dont la vraie `FIELD_ENCRYPTION_KEYS` (copie de sauvegarde) : sans elle, la commande refuse de démarrer, car le motif et le journal sont chiffrés.

```bash
cd backend
python manage.py statut_compte prenom.nom@exemple.com suspendu --motif "Demande écrite du bureau du 12/11/2026"
python manage.py statut_compte prenom.nom@exemple.com actif      # pour rendre l'accès
```

Statuts : `actif`, `suspendu`, `radie` (motif obligatoire pour les deux derniers). Le compte suspendu ou radié ne peut plus se connecter, ses sessions sont fermées, et le changement figure dans l'historique de sa fiche, sans nom d'auteur ; il n'apparaît pas au journal des actions (voir ci-dessous).

### Compte développeur et journal des actions

Le journal des actions (`/bureau/journal`) n'est visible que par le compte développeur : ni les fondateurs ni les coordonnateurs ne le voient (menu absent, API en 403). Les actions du développeur n'apparaissent nulle part : ni dans le journal (ni ses actions sur la plateforme, ni celles faites en ligne de commande, notées « Système »), ni dans la liste des auteurs du filtre, ni dans l'export, ni sous son nom dans l'historique d'un statut ou la décision sur une demande. Elles restent enregistrées en base, puisque le journal ne s'efface pas.

La marque « développeur » ne se donne pas depuis la plateforme. Après avoir créé son compte (`createsuperuser`, ou invitation comme fondateur), le développeur lance, avec les variables de la production :

```bash
cd backend
python manage.py compte_developpeur prenom.nom@exemple.com             # donne la marque
python manage.py compte_developpeur prenom.nom@exemple.com --retirer   # la retire
```

L'administration Django (`/admin/`) est fermée en ligne. Pour une intervention ponctuelle, ajouter `DJANGO_ADMIN_ENABLED=1`, redéployer, puis retirer la variable et redéployer.

Une variable modifiée ne s'applique qu'au déploiement suivant : relancer `vercel deploy --prod` depuis `backend/`. Si l'adresse du site change (domaine personnalisé), mettre à jour `CORS_ALLOWED_ORIGINS` et `FRONTEND_URL`.

## Courriels

**Aujourd'hui : Gmail.** Les courriels partent du compte Gmail du mouvement, par son propre serveur SMTP
(environ 500 par jour au plus) :

1. Activer la validation en deux étapes du compte Google : https://myaccount.google.com/signinoptions/twosv
2. Créer un mot de passe d'application : https://myaccount.google.com/apppasswords
3. Renseigner les variables `EMAIL_*` et `DEFAULT_FROM_EMAIL` ci-dessus, puis redéployer l'API.
4. Tester vers une **autre** adresse que celle du compte : un courriel envoyé à sa propre adresse Gmail
   n'apparaît que dans « Messages envoyés ».

**Pourquoi pas Brevo pour l'instant.** Brevo accepte les courriels mais refuse de les distribuer quand
l'expéditeur est une adresse `@gmail.com` (journal Brevo : « Envoyé » puis « Erreur ») : Gmail exige que
ses adresses envoient depuis ses propres serveurs. Avec un nom de domaine du mouvement, déclaré dans Brevo
(« Domains », enregistrements DKIM et DMARC), on pourra revenir à Brevo en changeant seulement les
variables `EMAIL_*` (`smtp-relay.brevo.com`, identifiant et clé SMTP Brevo).

## Mettre en ligne

```bash
cd backend && vercel deploy --prod      # API (projet mouvement-tabaxi-api) : migrations comprises
cd .. && vercel deploy --prod           # site (projet mouvement-tabaxi-app), depuis la racine du dépôt
```

Premier compte fondateur : `python manage.py createsuperuser` depuis un poste, avec `DATABASE_URL` de Neon et `DJANGO_DEBUG=1` (le fichier téléchargé par `vercel env pull` contient des valeurs masquées `[SENSITIVE]` à retirer). Les autres membres du bureau s'invitent ensuite depuis la plateforme (« Comptes d'accès »).

## Limites connues

- Les limites d'envoi des formulaires publics (demande d'adhésion, finalisation de l'inscription, mot de passe oublié) sont comptées dans la table `tabaxi_cache` de la base, partagée par toutes les instances ; elle est créée par `python manage.py migrate` (migration `core.0002_table_cache`). Le blocage de connexion après plusieurs échecs est lui aussi enregistré en base.
- La base gratuite Neon se met en veille sans activité : la première requête après une pause est plus lente.

## Railway : serveur Django (préparé)

Rien n'est déployé sur Railway tant que les fondateurs n'ont pas choisi un plan. Le site reste sur Vercel ; seule l'adresse vers laquelle il renvoie `/api` changera.

### Ce que contient le dépôt

| Fichier | Rôle |
|---|---|
| `backend/railway.json` | Construction Railpack ; démarrage `gunicorn config.wsgi --config gunicorn.conf.py` ; `python manage.py migrate --noinput` avant chaque mise en service ; contrôle de santé sur `/api/health/` ; redémarrage en cas de panne. |
| `backend/gunicorn.conf.py` | Écoute sur `0.0.0.0:$PORT` (port fixé par Railway), 2 processus (`WEB_CONCURRENCY`), délai de 60 s (`GUNICORN_TIMEOUT`), une ligne de journal par requête. |
| `backend/.python-version` | Python 3.12, la version utilisée par défaut sur Vercel. |
| `backend/requirements.txt` | `gunicorn` figé à une version précise. |

Ordre d'une mise en service : construction, migrations, démarrage, contrôle de santé. Si les migrations échouent ou si `/api/health/` ne répond pas 200 (il ne le fait que si la base répond), la version précédente reste en ligne.

Le contrôle de santé de Railway appelle `/api/health/` en http, directement sur le port du serveur, avec l'hôte `healthcheck.railway.app`. Django accepte donc cet hôte sur Railway et ne redirige pas cette adresse vers https ; toutes les autres le restent.

### Mise en place (une fois)

1. Railway → New Project → Deploy from GitHub repo → `boubacarsidibe/mouvement-tabaxi`.
2. Réglages du service Django :
   - **Root Directory** : `backend` ;
   - **Config file** : `/backend/railway.json`, en chemin absolu (ce fichier ne suit pas le Root Directory) ;
   - Networking → **Generate Domain** : une adresse `….up.railway.app`.
3. New → Database → **PostgreSQL**, dans le même projet.
4. Variables du service Django (tableau ci-dessous), puis Deploy.
5. Premier compte fondateur, si la base est neuve : `railway ssh` sur le service, puis `python manage.py createsuperuser`. Pour le compte du développeur, ensuite `python manage.py compte_developpeur <courriel>` (voir « Compte développeur et journal des actions »).

### Variables

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` : référence vers la base du projet, jointe par le réseau privé de Railway. |
| `DJANGO_SECRET_KEY` | Longue valeur aléatoire (`python -c "import secrets; print(secrets.token_urlsafe(64))"`). |
| `FIELD_ENCRYPTION_KEYS` | **Les mêmes clés que sur Vercel** si les données sont reprises : sans elles, motivations, adresses et téléphones restent illisibles. |
| `DJANGO_ALLOWED_HOSTS` | Domaine personnalisé éventuel. Le domaine public du service (`RAILWAY_PUBLIC_DOMAIN`) et `healthcheck.railway.app` sont ajoutés d'office. |
| `CORS_ALLOWED_ORIGINS` | Adresse https du site, par exemple `https://mouvement-tabaxi-app.vercel.app`. |
| `CSRF_TRUSTED_ORIGINS` | Facultatif. Par défaut, les origines CORS ; l'origine de `FRONTEND_URL` est toujours ajoutée. |
| `FRONTEND_URL` | Adresse https du site, utilisée dans les liens des courriels. `python manage.py check --deploy` signale une adresse en http ou locale. |
| `DJANGO_BEHIND_HTTPS_PROXY` | `1` : Railway termine le https devant Django. |
| `LOGIN_TRUSTED_PROXIES` | `2` quand les appels passent par la réécriture `/api` du site Vercel puis par Railway, `1` si le site appelle Railway directement. À vérifier au premier essai : l'adresse notée lors d'un échec de connexion doit être celle du visiteur. |
| `DJANGO_FILE_STORAGE` | Facultatif. Par défaut en production, les photos de profil sont gardées en base, chiffrées, et rien n'est à prévoir. Avec `filesystem`, elles vont sur disque : ajouter alors `DJANGO_MEDIA_ROOT=/data/media` et un volume Railway monté sur `/data`, sinon elles disparaissent à chaque déploiement. |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | Service SMTP, comme sur Vercel. |
| `WEB_CONCURRENCY` | Facultatif : nombre de processus gunicorn (2 par défaut). |

Les secrets se saisissent dans l'interface de Railway, jamais dans le dépôt.

### Base PostgreSQL et migrations

- Les migrations s'appliquent seules avant chaque mise en service (`preDeployCommand`). Pour les lancer à la main : `railway ssh`, puis `python manage.py migrate`.
- Reprise des données de Neon, une fois, avant la bascule (les deux adresses se copient depuis Neon et depuis l'onglet Connect de la base Railway, `DATABASE_PUBLIC_URL`) :

  ```bash
  pg_dump --format=custom --no-owner --no-acl "ADRESSE_NEON" --file tabaxi.dump
  pg_restore --no-owner --no-acl --dbname "ADRESSE_PUBLIQUE_RAILWAY" tabaxi.dump
  ```

  Garder les mêmes `FIELD_ENCRYPTION_KEYS` ; supprimer `tabaxi.dump` ensuite, il contient les données des membres.

### Bascule du site vers Railway

1. Vérifier que `https://….up.railway.app/api/health/` répond `{"status": "ready"}`.
2. Dans `frontend/vercel.json`, remplacer la destination de la règle `/api/(.*)` par `https://….up.railway.app/api/$1`, puis redéployer le site.
3. Une fois le site vérifié, arrêter le projet Vercel du serveur. `backend/vercel.json` peut alors être retiré.
