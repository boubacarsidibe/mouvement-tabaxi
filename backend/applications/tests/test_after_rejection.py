"""Un fondateur revient sur un refus : la personne refusée peut quand même devenir membre.

Avant, une demande « Rejetée » ne pouvait plus être acceptée ; l'invitation, réservée au
bureau, ne donnait qu'un compte de coordonnateur ou de fondateur. Une personne refusée par
erreur n'avait donc aucun moyen de devenir membre.
"""

import re
from io import BytesIO
from urllib.parse import parse_qs, urlparse

from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings
from PIL import Image

from accounts.models import User
from applications.models import Application, RegistrationLink
from audit.models import AuditEntry
from territories.models import Territory

from .helpers import make_application

PASSWORD = 'un-mot-de-passe-long'
MEMBER_PASSWORD = 'Baobab-solide-2026'
FAILING_MAILER = {'default': {'BACKEND': 'core.tests.FailingBackend'}}


def photo():
    buffer = BytesIO()
    Image.new('RGB', (600, 600), (14, 90, 60)).save(buffer, format='JPEG')
    return SimpleUploadedFile('photo.jpg', buffer.getvalue(), content_type='image/jpeg')


@override_settings(FRONTEND_URL='https://tabaxi.example.org')
class AcceptAfterRejectionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.fondateur = User.objects.create_user('fondateur@example.org', PASSWORD, role=User.Role.FONDATEUR)
        cls.podor = Territory.objects.get(name='Podor')

    def setUp(self):
        cache.clear()
        self.client.force_login(self.fondateur)
        self.awa = make_application(self.podor)
        response = self.client.post(
            f'/api/applications/{self.awa.public_id}/reject/', {'reason': 'Localité non couverte.'}, content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        mail.outbox.clear()

    def accept(self, application=None):
        application = application or self.awa
        return self.client.post(f'/api/applications/{application.public_id}/accept/', {}, content_type='application/json')

    def test_la_personne_refusee_devient_membre(self):
        # Le fondateur revient sur son refus : la demande passe à « Acceptée » et le lien part.
        response = self.accept()
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['status_label'], 'Acceptée')
        self.assertEqual(response.json()['rejection_reason'], '')
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        self.assertIn('finalement été acceptée', body)
        self.assertIn('le refus qui vous avait été annoncé est annulé', body)
        url = re.search(r'https://tabaxi\.example\.org/finaliser\?\S+', body).group(0)
        token = parse_qs(urlparse(url).query)['jeton'][0]

        # La personne finalise son inscription et arrive dans son espace membre.
        person = Client()
        response = person.post('/api/registration/', {
            'token': token, 'address': '12, rue Blaise-Diagne, Podor', 'phone': '+221 77 123 45 67', 'photo': photo(),
            'password': MEMBER_PASSWORD, 'password_confirm': MEMBER_PASSWORD, 'accept_rules': 'true',
        })
        self.assertEqual(response.status_code, 201, response.content)
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.status, Application.Status.INSCRITE)
        me = person.get('/api/members/me/')
        self.assertEqual(me.status_code, 200)
        self.assertRegex(me.json()['number'], r'^TBX-\d{4}-\d{5}$')
        self.assertEqual(me.json()['role'], 'membre')
        self.assertEqual(person.get('/api/auth/me/').json()['is_bureau'], False)

    def test_le_journal_garde_le_refus_puis_l_acceptation(self):
        self.accept()
        # Les détails sont chiffrés en base : la sélection se fait après lecture.
        entries = [e for e in AuditEntry.objects.order_by('created_at', 'pk') if e.details.get('reference') == self.awa.reference]
        self.assertEqual(
            [entry.action for entry in entries],
            [AuditEntry.Action.APPLICATION_REJECTED, AuditEntry.Action.APPLICATION_ACCEPTED],
        )
        self.assertEqual(entries[0].details['reason'], 'Localité non couverte.')
        self.assertTrue(entries[1].details['after_rejection'])
        journal = self.client.get('/api/audit/').json()['results']
        accepted = next(row for row in journal if row['action'] == AuditEntry.Action.APPLICATION_ACCEPTED)
        self.assertIn('Après un refus', accepted['detail'])

    def test_refuse_si_la_personne_a_deja_un_compte(self):
        # Après le refus, la personne a été invitée au bureau : elle a déjà accès à la plateforme.
        User.objects.create_user(self.awa.email, PASSWORD, role=User.Role.COORDONNATEUR, territory=self.podor)
        response = self.accept()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()['code'], 'account_exists')
        self.assertIn('Coordonnateur', response.json()['detail'])
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.status, Application.Status.REJETEE)
        self.assertEqual(mail.outbox, [])
        self.assertFalse(RegistrationLink.objects.filter(application=self.awa).exists())

    def test_refuse_si_une_autre_demande_est_en_cours(self):
        newer = make_application(self.podor)
        response = self.accept()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()['code'], 'other_application')
        self.assertIn(newer.reference, response.json()['detail'])
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.status, Application.Status.REJETEE)
        self.assertEqual(mail.outbox, [])

    @override_settings(MAILERS=FAILING_MAILER)
    def test_echec_du_courriel_la_demande_reste_rejetee(self):
        with self.assertLogs('core.mail', level='ERROR'):
            response = self.accept()
        self.assertEqual(response.status_code, 503)
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.status, Application.Status.REJETEE)
        self.assertEqual(self.awa.rejection_reason, 'Localité non couverte.')
        self.assertFalse(RegistrationLink.objects.filter(application=self.awa).exists())

    def test_une_demande_inscrite_ne_se_reaccepte_pas(self):
        Application.objects.filter(pk=self.awa.pk).update(status=Application.Status.INSCRITE)
        response = self.accept()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()['code'], 'already_decided')

    def test_reserve_aux_fondateurs(self):
        coordonnateur = User.objects.create_user('coord@example.org', PASSWORD, role=User.Role.COORDONNATEUR, territory=self.podor)
        self.client.force_login(coordonnateur)
        self.assertEqual(self.accept().status_code, 403)
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.status, Application.Status.REJETEE)
