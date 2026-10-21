"""Lien du groupe WhatsApp : montré à tout le monde, connecté ou non, réglé par le développeur seul."""

from django.core.cache import cache
from django.test import TestCase

from accounts.models import User
from members.models import Member

from .community import WHATSAPP_KEY
from .models import SiteSetting

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'
LINK = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv?s=sw&p=a&mlu=4&ilr=4'
PLAIN_LINK = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv'


class CommunityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        def person(email, role, **extra):
            user = User.objects.create_user(email, PASSWORD, role=role, **extra)
            Member.objects.create(user=user)
            return user

        cls.member = person('membre@example.org', 'membre')
        cls.coordinator = person('coord@example.org', 'coordonnateur')
        cls.founder = person('fondateur@example.org', 'fondateur')
        cls.manager = person('gest@example.org', 'coordonnateur', is_manager=True)
        cls.developer = person('dev@example.org', 'fondateur', is_developer=True)

    def setUp(self):
        cache.clear()

    def get(self, user=None):
        if user is None:
            self.client.logout()
        else:
            self.client.force_login(user)
        return self.client.get('/api/community/')

    def put(self, user, url):
        self.client.force_login(user)
        return self.client.put('/api/community/whatsapp/', {'url': url}, content_type=JSON)


class ReadTests(CommunityTests):
    def test_sans_lien_regle_la_reponse_est_vide(self):
        response = self.get(self.member)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'whatsapp_url': None})

    def test_toute_personne_connectee_recoit_le_lien(self):
        SiteSetting.objects.create(key=WHATSAPP_KEY, value=LINK)
        for user in (self.member, self.coordinator, self.founder, self.manager, self.developer):
            self.assertEqual(self.get(user).json()['whatsapp_url'], LINK, user.email)

    def test_un_visiteur_non_connecte_recoit_aussi_le_lien(self):
        SiteSetting.objects.create(key=WHATSAPP_KEY, value=LINK)
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'whatsapp_url': LINK})

    def test_un_visiteur_sans_lien_regle_recoit_une_reponse_vide(self):
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'whatsapp_url': None})

    def test_la_reponse_ne_donne_que_le_lien(self):
        SiteSetting.objects.create(key=WHATSAPP_KEY, value=LINK)
        SiteSetting.objects.create(key='autre_reglage', value='à ne pas montrer')
        self.assertEqual(set(self.get().json()), {'whatsapp_url'})
        self.assertNotIn('à ne pas montrer', self.get().content.decode())


class WriteTests(CommunityTests):
    def test_le_developpeur_regle_le_lien(self):
        response = self.put(self.developer, LINK)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json(), {'whatsapp_url': LINK})
        self.assertEqual(self.get(self.member).json()['whatsapp_url'], LINK)

    def test_un_lien_sans_parametre_est_accepte(self):
        self.assertEqual(self.put(self.developer, PLAIN_LINK).status_code, 200)

    def test_les_espaces_autour_sont_retires(self):
        self.assertEqual(self.put(self.developer, f'  {LINK}  ').json()['whatsapp_url'], LINK)

    def test_le_developpeur_remplace_puis_retire_le_lien(self):
        self.put(self.developer, LINK)
        self.assertEqual(self.put(self.developer, PLAIN_LINK).json()['whatsapp_url'], PLAIN_LINK)
        self.assertEqual(SiteSetting.objects.filter(key=WHATSAPP_KEY).count(), 1)
        self.assertEqual(self.put(self.developer, '').json(), {'whatsapp_url': None})
        self.assertFalse(SiteSetting.objects.filter(key=WHATSAPP_KEY).exists())
        self.assertIsNone(self.get(self.member).json()['whatsapp_url'])

    def test_seuls_les_liens_d_invitation_whatsapp_sont_acceptes(self):
        for bad in (
            'http://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
            'https://example.org/AbCdEfGhIjKlMnOpQrStUv',
            'https://chat.whatsapp.com.example.org/AbCdEfGhIjKlMnOpQrStUv',
            'https://chat.whatsapp.com/',
            'https://chat.whatsapp.com/court',
            'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv/extra',
            'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv#haut',
            'javascript:alert(1)',
            'https://wa.me/221770000000',
            'chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
            'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv?x=<script>',
            'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv ou autre',
        ):
            response = self.put(self.developer, bad)
            self.assertEqual(response.status_code, 400, bad)
            self.assertIn('url', response.json())
        self.assertFalse(SiteSetting.objects.filter(key=WHATSAPP_KEY).exists())

    def test_les_autres_profils_ne_changent_pas_le_lien(self):
        SiteSetting.objects.create(key=WHATSAPP_KEY, value=LINK)
        for user in (self.member, self.coordinator, self.founder, self.manager):
            self.assertEqual(self.put(user, PLAIN_LINK).status_code, 403, user.email)
        self.client.logout()
        response = self.client.put('/api/community/whatsapp/', {'url': PLAIN_LINK}, content_type=JSON)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(SiteSetting.objects.get(key=WHATSAPP_KEY).value, LINK)

    def test_l_ecriture_n_est_pas_ouverte_sur_la_route_de_lecture(self):
        self.client.force_login(self.developer)
        for method in ('put', 'post', 'patch', 'delete'):
            response = getattr(self.client, method)('/api/community/', {'whatsapp_url': PLAIN_LINK}, content_type=JSON)
            self.assertEqual(response.status_code, 405, method)
        self.assertIsNone(self.get(self.developer).json()['whatsapp_url'])
