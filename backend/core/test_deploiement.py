"""Hébergement du serveur sur Vercel : fichiers et réglages de production lus dans l'environnement."""

import json
import re
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase

from config.env import env_list, origin_of, origins_from_env
from core.test_security import run_production

BACKEND_DIR = Path(settings.BASE_DIR)
SITE = 'https://mouvement-tabaxi-app.vercel.app'
SHOW_ORIGINS = (
    'import json; from django.conf import settings as s; print(json.dumps({'
    '"hosts": s.ALLOWED_HOSTS, "cors": s.CORS_ALLOWED_ORIGINS, '
    '"csrf": s.CSRF_TRUSTED_ORIGINS, "frontend": s.FRONTEND_URL}))'
)
HEALTH_OVER_HTTP = (
    'from django.test import Client; '
    'r = Client().get("/api/health/", HTTP_HOST="tabaxi.example.org"); print(r.status_code, r["Location"])'
)


def last_json(result):
    return json.loads(result.stdout.strip().splitlines()[-1])


class HostingFilesTests(SimpleTestCase):
    def test_python_3_12(self):
        self.assertEqual((BACKEND_DIR / '.python-version').read_text(encoding='utf-8').strip(), '3.12')

    def test_vercel_garde_ses_migrations(self):
        config = json.loads((BACKEND_DIR / 'vercel.json').read_text(encoding='utf-8'))
        self.assertEqual(config['buildCommand'], 'python manage.py migrate --noinput')

    def test_plus_de_configuration_railway(self):
        # L'API reste sur Vercel : la préparation Railway est retirée.
        for name in ('railway.json', 'gunicorn.conf.py'):
            self.assertFalse((BACKEND_DIR / name).exists(), name)
        requirements = (BACKEND_DIR / 'requirements.txt').read_text(encoding='utf-8')
        self.assertNotIn('gunicorn', requirements)


class OriginsTests(SimpleTestCase):
    def test_liste(self):
        self.assertEqual(env_list(' a.example.org, ,b.example.org,'), ['a.example.org', 'b.example.org'])
        self.assertEqual(env_list(''), [])

    def test_origine_sans_chemin_ni_barre_finale(self):
        self.assertEqual(origin_of(f'{SITE}/'), SITE)
        self.assertEqual(origin_of(f'{SITE}/finaliser?jeton=x'), SITE)
        self.assertEqual(origin_of('http://localhost:4200'), 'http://localhost:4200')

    def test_origines_sans_doublon(self):
        self.assertEqual(origins_from_env(f'{SITE}/, {SITE},http://localhost:4200'), [SITE, 'http://localhost:4200'])


class ProductionOriginsTests(SimpleTestCase):
    def test_hotes_lus_dans_l_environnement(self):
        result = run_production('shell', '-c', SHOW_ORIGINS)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(last_json(result)['hosts'], ['tabaxi.example.org'])

    def test_controle_de_sante_aussi_redirige_vers_https(self):
        # Plus d'exception pour le contrôle de santé de Railway : tout passe en https.
        result = run_production('shell', '-c', HEALTH_OVER_HTTP)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip().splitlines()[-1], '301 https://tabaxi.example.org/api/health/')

    def test_origines_lues_dans_l_environnement(self):
        result = run_production(
            'shell', '-c', SHOW_ORIGINS, CORS_ALLOWED_ORIGINS=f'{SITE}/', FRONTEND_URL=f'{SITE}/', CSRF_TRUSTED_ORIGINS=''
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        values = last_json(result)
        # Une barre finale dans l'adresse ne doit pas empêcher le démarrage.
        self.assertEqual(values['cors'], [SITE])
        self.assertEqual(values['csrf'], [SITE])
        self.assertEqual(values['frontend'], f'{SITE}/')

    def test_origines_csrf_propres_et_site_toujours_accepte(self):
        result = run_production(
            'shell', '-c', SHOW_ORIGINS,
            CORS_ALLOWED_ORIGINS='', CSRF_TRUSTED_ORIGINS='https://bureau.example.org', FRONTEND_URL=SITE,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        values = last_json(result)
        self.assertEqual(values['cors'], [])
        self.assertEqual(values['csrf'], ['https://bureau.example.org', SITE])

    def test_alerte_si_les_liens_des_courriels_menent_en_local(self):
        result = run_production('check', '--deploy', FRONTEND_URL='http://localhost:4200')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('deploiement.W001', result.stdout + result.stderr)

    def test_controle_de_deploiement_vercel_sans_alerte(self):
        result = run_production(
            'check', '--deploy', FRONTEND_URL=SITE, CORS_ALLOWED_ORIGINS=f'{SITE}/',
            DJANGO_ALLOWED_HOSTS='mouvement-tabaxi-api.vercel.app',
        )
        output = result.stdout + result.stderr
        self.assertEqual(result.returncode, 0, output)
        warnings = [line for line in output.splitlines() if re.search(r'\((security|mail|deploiement|corsheaders)\.', line)]
        self.assertEqual([w for w in warnings if 'security.W021' not in w], [], output)
