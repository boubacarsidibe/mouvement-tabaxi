"""Matrice des droits : qui peut faire quoi, vérifié côté serveur pour chaque route de l'API.

Ce que l'écran cache doit aussi être refusé par le serveur. Ce fichier est la référence : chaque route
sensible est appelée avec chaque profil, et un profil qui n'a pas le droit doit être refusé (401, 403 ou 404
quand l'objet est hors de sa portée). Toute nouvelle route doit être classée ici, sinon le test d'inventaire
échoue. Voir aussi docs/DROITS.md.
"""

from datetime import date, timedelta

from django.core.cache import cache
from django.db import transaction
from django.test import TestCase
from django.urls import get_resolver

from accounts.models import InvitationLink, User
from applications.tests.helpers import make_application
from members.models import Member
from programs.models import Program
from territories.models import Territory

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'

ANONYMOUS = 'anonyme'
MEMBER = 'membre'
COORDINATOR = 'coordonnateur'  # région de Dakar
FOUNDER = 'fondateur'
MANAGER = 'gestionnaire'  # coordonnateur de la région de Thiès, marqué gestionnaire
DEVELOPER = 'developpeur'
ALL = (ANONYMOUS, MEMBER, COORDINATOR, FOUNDER, MANAGER, DEVELOPER)

BUREAU = {COORDINATOR, FOUNDER, MANAGER, DEVELOPER}
DECIDERS = {MANAGER, DEVELOPER}
FOUNDERS = {FOUNDER, DEVELOPER}
DENIED = (401, 403, 404)

# Routes ouvertes à tout le monde, une par une : ajouter une route publique est un choix à confirmer ici.
PUBLIC_ROUTES = {
    'api/applications/',  # dépôt d'une demande (POST) ; la liste (GET) est réservée au bureau
    'api/auth/invitation/accept/',
    'api/auth/invitation/check/',
    'api/auth/login/',
    'api/auth/logout/',
    'api/auth/password/forgot/',
    'api/auth/password/reset/',
    'api/auth/password/reset/check/',
    'api/community/',  # lien du groupe WhatsApp, montré à tout le monde ; le réglage (PUT) est réservé au développeur
    'api/health/',
    'api/registration/',
    'api/registration/check/',
    'api/territories/',
}


class RightsTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.thies = Territory.objects.get(name='Thiès', kind=Territory.Kind.REGION)
        cls.pikine = Territory.objects.get(name='Pikine', kind=Territory.Kind.COMMUNE)
        cls.mbour = Territory.objects.get(name='Mbour', kind=Territory.Kind.COMMUNE)

        def person(email, first, role, territory, **extra):
            user = User.objects.create_user(email, PASSWORD, first_name=first, last_name='Test', role=role, territory=territory, **extra)
            member = Member.objects.create(user=user, joined_on=date(2026, 3, 12), address='1, rue du Marché', phone='+221 77 000 00 00')
            return user, member

        cls.users = {}
        cls.members = {}
        for key, args in {
            MEMBER: ('membre@example.org', 'Awa', 'membre', cls.pikine, {}),
            COORDINATOR: ('coord@example.org', 'Mamadou', 'coordonnateur', cls.dakar, {}),
            FOUNDER: ('fondateur@example.org', 'Ibrahima', 'fondateur', None, {}),
            MANAGER: ('gestionnaire@example.org', 'Khady', 'coordonnateur', cls.thies, {'is_manager': True}),
            DEVELOPER: ('dev@example.org', 'Boubacar', 'fondateur', None, {'is_developer': True}),
        }.items():
            email, first, role, territory, extra = args
            cls.users[key], cls.members[key] = person(email, first, role, territory, **extra)
        # Personnes sur lesquelles on agit.
        cls.target_member_user, cls.target_member = person('cible@example.org', 'Cible', 'membre', cls.pikine)
        cls.far_member_user, cls.far_member = person('loin@example.org', 'Loin', 'membre', cls.mbour)
        cls.target_coordinator_user, cls.target_coordinator = person('cible-coord@example.org', 'Cecile', 'coordonnateur', cls.dakar)
        cls.application = make_application(cls.pikine, email='candidat@example.org', internal_note='Note des gestionnaires.')
        cls.far_application = make_application(cls.mbour, email='loin-candidat@example.org')
        # Invitation jamais acceptée.
        cls.pending_user = User.objects.create_user('en-attente@example.org', None, first_name='Sidy', last_name='Ly', role='coordonnateur', territory=cls.dakar)
        cls.pending_link, _ = InvitationLink.issue(cls.pending_user, None)
        today = date(2026, 6, 1)
        cls.program = Program.objects.create(
            name='Programme de Dakar', objective='Objectif.', territory=cls.dakar, start_date=today, end_date=today + timedelta(days=30)
        )
        cls.far_program = Program.objects.create(
            name='Programme de Thiès', objective='Objectif.', territory=cls.thies, start_date=today, end_date=today + timedelta(days=30)
        )

    def setUp(self):
        cache.clear()

    def call(self, persona, method, url, payload=None):
        """Un appel avec ce profil, dans une transaction annulée : chaque profil part du même état."""
        with transaction.atomic():
            if persona == ANONYMOUS:
                self.client.logout()
            else:
                self.client.force_login(self.users[persona])
            response = getattr(self.client, method)(url, payload or {}, content_type=JSON) if method != 'get' else self.client.get(url, payload or {})
            status = response.status_code
            body = response.content
            transaction.set_rollback(True)
        return status, body

    def check(self, method, url, allowed, payload=None):
        """Les profils de ``allowed`` passent le contrôle d'accès ; tous les autres sont refusés."""
        for persona in ALL:
            status, body = self.call(persona, method, url, payload)
            if persona in allowed:
                self.assertNotIn(status, DENIED, f'{method.upper()} {url} : {persona} devrait être autorisé ({status}) {body[:200]!r}')
            else:
                self.assertIn(status, DENIED, f'{method.upper()} {url} : {persona} devrait être refusé ({status}) {body[:200]!r}')


class DecisionRightsTests(RightsTestCase):
    """Demandes d'adhésion, statuts, suppressions : seuls les gestionnaires et le développeur."""

    def test_decider_d_une_demande(self):
        base = f'/api/applications/{self.application.public_id}'
        self.check('post', f'{base}/accept/', DECIDERS)
        self.check('post', f'{base}/reject/', DECIDERS, {'reason': 'Motif.'})
        self.check('post', f'{base}/resend-link/', DECIDERS)

    def test_changer_un_statut(self):
        url = f'/api/members/{self.target_member.public_id}/status/'
        self.check('post', url, DECIDERS, {'status': 'suspendu', 'reason': 'Motif.'})

    def test_changer_le_statut_d_un_coordonnateur(self):
        url = f'/api/members/{self.target_coordinator.public_id}/status/'
        self.check('post', url, DECIDERS, {'status': 'suspendu', 'reason': 'Motif.'})

    def test_supprimer_un_compte(self):
        self.check('post', f'/api/members/{self.target_member.public_id}/erase/', DECIDERS, {'reason': 'Motif.'})

    def test_un_gestionnaire_ne_touche_pas_a_un_fondateur_ni_a_un_autre_gestionnaire(self):
        protected = (self.members[FOUNDER], self.members[DEVELOPER])
        for member in protected:
            for url, payload in (
                (f'/api/members/{member.public_id}/status/', {'status': 'suspendu', 'reason': 'x'}),
                (f'/api/members/{member.public_id}/erase/', {'reason': 'x'}),
            ):
                status, _ = self.call(MANAGER, 'post', url, payload)
                self.assertIn(status, DENIED, url)

    def test_choisir_un_gestionnaire_est_reserve_au_developpeur(self):
        for target in (self.target_coordinator, self.members[COORDINATOR]):
            self.check('post', f'/api/members/{target.public_id}/manager/', {DEVELOPER}, {'manager': True})

    def test_invitations_en_attente(self):
        self.check('get', '/api/auth/invitations/pending/', {DEVELOPER})
        self.check('post', f'/api/auth/invitations/{self.pending_link.token_digest[:24]}/cancel/', {DEVELOPER})

    def test_lien_du_groupe_whatsapp(self):
        # Lecture : tout le monde, même sans connexion ; réglage : le développeur seul.
        self.check('get', '/api/community/', set(ALL))
        self.check('put', '/api/community/whatsapp/', {DEVELOPER}, {'url': 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv'})

    def test_journal_des_actions_reserve_au_developpeur(self):
        for url in ('/api/audit/', '/api/audit/actors/', '/api/audit/export/'):
            self.check('get', url, {DEVELOPER})

    def test_inviter_au_bureau(self):
        payload = {'email': 'nouveau@example.org', 'first_name': 'Sidy', 'last_name': 'Ly', 'role': 'coordonnateur', 'territory': self.dakar.pk}
        self.check('post', '/api/auth/invitations/', FOUNDERS, payload)


class ReadRightsTests(RightsTestCase):
    """Consultation : le bureau, dans son périmètre ; jamais un membre simple."""

    def test_listes_du_bureau(self):
        for url in (
            '/api/applications/', '/api/applications/export/', '/api/members/', '/api/members/export/',
            '/api/dashboard/', '/api/programs/', '/api/programs/export/', '/api/territories/managed/',
            '/api/territories/summary/',
        ):
            self.check('get', url, BUREAU)

    def test_fiches(self):
        self.check('get', f'/api/members/{self.target_member.public_id}/', BUREAU)

    def test_photo_d_un_membre(self):
        # Pas de photo enregistrée : un profil autorisé reçoit 404 comme les autres ; on vérifie seulement les refus.
        for persona in (ANONYMOUS, MEMBER):
            status, _ = self.call(persona, 'get', f'/api/members/{self.target_member.public_id}/photo/')
            self.assertIn(status, (401, 403))

    def test_espace_membre_pour_toute_personne_connectee(self):
        for url in ('/api/auth/me/', '/api/members/me/', '/api/member/programs/'):
            self.check('get', url, set(ALL) - {ANONYMOUS})

    def test_les_routes_du_bureau_sont_fermees_aux_anonymes_et_aux_membres(self):
        for url in ('/api/applications/', '/api/members/', '/api/dashboard/', '/api/programs/', '/api/territories/managed/'):
            for persona in (ANONYMOUS, MEMBER):
                status, _ = self.call(persona, 'get', url)
                self.assertIn(status, (401, 403), f'{persona} {url}')


class EditRightsTests(RightsTestCase):
    """Fiche d'un coordonnateur : modifiable par le bureau, jamais par un membre ni sans connexion."""

    def test_modifier_la_fiche_d_un_coordonnateur(self):
        self.check('patch', f'/api/members/{self.target_coordinator.public_id}/', BUREAU, {'first_name': 'Autre'})

    def test_la_fiche_d_un_fondateur_ou_d_un_membre_simple_ne_se_modifie_pas_ici(self):
        for member in (self.members[FOUNDER], self.members[DEVELOPER], self.target_member):
            for persona in ALL:
                status, _ = self.call(persona, 'patch', f'/api/members/{member.public_id}/', {'first_name': 'Autre'})
                self.assertIn(status, DENIED, f'{persona} {member.user.email}')

    def test_telephone_et_adresse_d_un_coordonnateur_seulement_par_qui_les_voit(self):
        url = f'/api/members/{self.target_coordinator.public_id}/'
        self.check('patch', url, {FOUNDER, MANAGER, DEVELOPER}, {'phone': '+221 77 111 11 11'})


class ScopeRightsTests(RightsTestCase):
    """Périmètre : un coordonnateur ne sort pas de son territoire ; un gestionnaire voit toutes les adhésions mais
    garde son périmètre pour les programmes."""

    def ids(self, persona, url, key='results'):
        self.client.force_login(self.users[persona])
        data = self.client.get(url).json()
        return {row['id'] for row in (data[key] if isinstance(data, dict) else data)}

    def test_membres_et_demandes_par_territoire(self):
        near, far = str(self.target_member.public_id), str(self.far_member.public_id)
        self.assertEqual({near, far} <= self.ids(MANAGER, '/api/members/'), True)
        self.assertEqual({near, far} <= self.ids(FOUNDER, '/api/members/'), True)
        coordinator = self.ids(COORDINATOR, '/api/members/')
        self.assertIn(near, coordinator)
        self.assertNotIn(far, coordinator)
        near_a, far_a = str(self.application.public_id), str(self.far_application.public_id)
        self.assertEqual({near_a, far_a} <= self.ids(MANAGER, '/api/applications/'), True)
        coordinator = self.ids(COORDINATOR, '/api/applications/')
        self.assertIn(near_a, coordinator)
        self.assertNotIn(far_a, coordinator)

    def test_hors_perimetre_une_fiche_est_introuvable(self):
        self.client.force_login(self.users[COORDINATOR])
        self.assertEqual(self.client.get(f'/api/members/{self.far_member.public_id}/').status_code, 404)
        self.assertEqual(self.client.get(f'/api/applications/{self.far_application.public_id}/').status_code, 404)

    def test_un_gestionnaire_ne_gere_pas_les_programmes_des_autres_territoires(self):
        ids = self.ids(MANAGER, '/api/programs/')
        self.assertIn(str(self.far_program.public_id), ids)  # son territoire (Thiès)
        self.assertNotIn(str(self.program.public_id), ids)  # Dakar : pas le sien
        self.client.force_login(self.users[MANAGER])
        self.assertEqual(self.client.get(f'/api/programs/{self.program.public_id}/').status_code, 404)
        payload = {
            'name': 'Intrus', 'objective': 'x', 'territory': self.dakar.pk,
            'start_date': '2026-07-01', 'end_date': '2026-07-02',
        }
        self.assertIn(self.client.post('/api/programs/', payload, content_type=JSON).status_code, DENIED + (400,))
        self.assertFalse(Program.objects.filter(name='Intrus').exists())
        self.assertEqual(
            self.client.patch(f'/api/programs/{self.program.public_id}/', {'name': 'Changé'}, content_type=JSON).status_code, 404
        )

    def test_un_coordonnateur_gere_les_programmes_de_son_territoire(self):
        self.client.force_login(self.users[COORDINATOR])
        self.assertEqual(self.client.get(f'/api/programs/{self.program.public_id}/').status_code, 200)
        self.assertEqual(self.client.get(f'/api/programs/{self.far_program.public_id}/').status_code, 404)

    def test_les_localites_se_modifient_par_les_fondateurs_seulement(self):
        payload = {'name': 'Nouvelle localité', 'kind': 'commune', 'parent': self.dakar.pk, 'is_active': True}
        self.check('post', '/api/territories/managed/', FOUNDERS, payload)
        for persona in (COORDINATOR, MANAGER, MEMBER, ANONYMOUS):
            for method in ('patch', 'delete'):
                status, _ = self.call(persona, method, f'/api/territories/managed/{self.pikine.pk}/', {'name': 'x'})
                self.assertIn(status, DENIED, f'{persona} {method}')


class ConfidentialityTests(RightsTestCase):
    """Ce que le serveur envoie : rien de plus que ce que l'écran peut montrer à ce profil."""

    def test_la_note_interne_est_reservee_aux_gestionnaires(self):
        url = f'/api/applications/{self.application.public_id}/'
        for persona in (COORDINATOR, FOUNDER):
            self.client.force_login(self.users[persona])
            data = self.client.get(url).json()
            self.assertEqual(data['internal_note'], '', persona)
        for persona in DECIDERS:
            self.client.force_login(self.users[persona])
            self.assertEqual(self.client.get(url).json()['internal_note'], 'Note des gestionnaires.', persona)
        for persona in (COORDINATOR, FOUNDER):
            self.client.force_login(self.users[persona])
            rows = self.client.get('/api/applications/').json()['results']
            self.assertTrue(all(row['internal_note'] == '' for row in rows), persona)

    def test_les_coordonnees_des_membres_du_bureau_ne_sont_pas_envoyees_a_un_coordonnateur(self):
        self.client.force_login(self.users[COORDINATOR])
        rows = self.client.get('/api/members/', {'role': 'coordonnateur,fondateur'}).json()['results']
        self.assertTrue(rows)
        for row in rows:
            if row['email'] is not None:  # sa propre fiche
                self.assertEqual(row['email'], self.users[COORDINATOR].email)
        detail = self.client.get(f'/api/members/{self.target_coordinator.public_id}/').json()
        self.assertEqual((detail['email'], detail['phone'], detail['address']), (None, None, None))

    def test_un_coordonnateur_voit_les_coordonnees_des_membres_de_sa_zone(self):
        self.client.force_login(self.users[COORDINATOR])
        detail = self.client.get(f'/api/members/{self.target_member.public_id}/').json()
        self.assertEqual(detail['email'], 'cible@example.org')
        self.assertEqual(detail['phone'], '+221 77 000 00 00')

    def test_fondateurs_et_gestionnaires_voient_les_coordonnees_du_bureau(self):
        for persona in (FOUNDER, MANAGER, DEVELOPER):
            self.client.force_login(self.users[persona])
            detail = self.client.get(f'/api/members/{self.target_coordinator.public_id}/').json()
            self.assertEqual(detail['email'], 'cible-coord@example.org', persona)

    def test_l_export_ne_contient_pas_les_courriels_du_bureau_pour_un_coordonnateur(self):
        import io

        from openpyxl import load_workbook

        self.client.force_login(self.users[COORDINATOR])
        response = self.client.get('/api/members/export/', {'role': 'coordonnateur,fondateur'})
        self.assertEqual(response.status_code, 200)
        sheet = load_workbook(io.BytesIO(response.content)).active
        emails = {row[3] for row in sheet.iter_rows(min_row=2, values_only=True) if row[3]}
        self.assertEqual(emails <= {self.users[COORDINATOR].email}, True, emails)

    def test_qui_est_gestionnaire_ne_se_voit_que_du_developpeur(self):
        row = {'email': self.users[MANAGER].email}
        for persona in (COORDINATOR, FOUNDER, MANAGER):
            self.client.force_login(self.users[persona])
            rows = self.client.get('/api/members/', {'role': 'coordonnateur,fondateur'}).json()['results']
            self.assertTrue(rows)
            self.assertTrue(all(item['is_manager'] is False for item in rows), persona)
        self.client.force_login(self.users[DEVELOPER])
        rows = self.client.get('/api/members/', {'role': 'coordonnateur,fondateur'}).json()['results']
        flagged = {item['email'] for item in rows if item['is_manager']}
        self.assertEqual(flagged, {row['email']})

    def test_le_filtre_gestionnaire_n_est_pas_applique_aux_autres_profils(self):
        params = {'role': 'coordonnateur,fondateur', 'manager': 'true'}
        self.client.force_login(self.users[FOUNDER])
        everyone = self.client.get('/api/members/', {'role': 'coordonnateur,fondateur'}).json()['count']
        self.assertEqual(self.client.get('/api/members/', params).json()['count'], everyone)
        self.client.force_login(self.users[DEVELOPER])
        self.assertEqual(self.client.get('/api/members/', params).json()['count'], 1)

    def test_la_fiche_ne_dit_pas_qui_est_gestionnaire(self):
        url = f'/api/members/{self.members[MANAGER].public_id}/'
        self.client.force_login(self.users[FOUNDER])
        self.assertIs(self.client.get(url).json()['is_manager'], False)
        self.client.force_login(self.users[DEVELOPER])
        self.assertIs(self.client.get(url).json()['is_manager'], True)

    def test_la_marque_de_gestionnaire_et_de_developpeur_ne_se_donne_pas_dans_l_administration(self):
        from django.contrib.admin.sites import site
        from django.test import RequestFactory

        from accounts.admin import TabaxiUserAdmin

        admin = TabaxiUserAdmin(User, site)
        request = RequestFactory().get('/')
        request.user = self.users[DEVELOPER]
        readonly = admin.get_readonly_fields(request, self.users[COORDINATOR])
        self.assertIn('is_developer', readonly)
        self.assertIn('is_manager', readonly)


class InventoryTests(RightsTestCase):
    """Toute route de l'API est classée : fermée aux anonymes, sauf la liste des routes publiques ci-dessus."""

    def api_routes(self):
        def walk(patterns, prefix=''):
            for pattern in patterns:
                if hasattr(pattern, 'url_patterns'):
                    yield from walk(pattern.url_patterns, prefix + str(pattern.pattern))
                else:
                    yield prefix + str(pattern.pattern), pattern.callback

        for route, callback in walk(get_resolver().url_patterns):
            if route.startswith('api/'):
                yield route, callback

    def test_les_routes_publiques_sont_celles_de_la_liste(self):
        public = set()
        for route, callback in self.api_routes():
            cls = getattr(callback, 'cls', None)
            permissions = getattr(cls, 'permission_classes', None) if cls else None
            names = {p.__name__ for p in permissions} if permissions is not None else {'?'}
            is_function = cls is None
            custom = cls is not None and any('get_permissions' in vars(k) for k in cls.__mro__ if not k.__module__.startswith('rest_framework'))
            if 'AllowAny' in names or is_function or custom:
                public.add(route.replace('^', '').replace('$', ''))
        self.assertEqual(public, PUBLIC_ROUTES, 'Une route ouverte à tous a changé : confirmer ou fermer.')

    def test_chaque_route_privee_refuse_un_anonyme(self):
        self.client.logout()
        for route, callback in self.api_routes():
            route = route.replace('^', '').replace('$', '')
            if route in PUBLIC_ROUTES:
                continue
            url = '/' + route
            url = url.replace('<uuid:pk>', '00000000-0000-0000-0000-000000000000').replace('<int:pk>', '1').replace('<str:ref>', 'abc')
            for method in ('get', 'post', 'patch', 'put', 'delete'):
                cls = getattr(callback, 'cls', None)
                if cls is None or not hasattr(cls, method):
                    continue
                response = getattr(self.client, method)(url, {}, content_type=JSON) if method != 'get' else self.client.get(url)
                self.assertEqual(response.status_code, 401, f'{method.upper()} {url} répond {response.status_code} à un anonyme')

    def test_les_vues_ont_toutes_des_permissions_explicites_ou_par_defaut_fermees(self):
        from django.conf import settings

        self.assertEqual(settings.REST_FRAMEWORK['DEFAULT_PERMISSION_CLASSES'], ['rest_framework.permissions.IsAuthenticated'])
