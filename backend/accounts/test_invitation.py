import re
from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlparse

from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from django.utils.formats import date_format

from applications.tests.helpers import make_application
from audit.models import AuditEntry
from audit.serializers import describe
from members.models import Member
from territories.models import Territory

from .models import InvitationLink, PasswordResetLink, User

PASSWORD = 'un-mot-de-passe-long'
CHOSEN = 'Bureau-executif-2026'
FAILING_MAILER = {'default': {'BACKEND': 'core.tests.FailingBackend'}}


def token_from(message):
    url = re.search(r'https?://\S+', message.body).group(0)
    return url, parse_qs(urlparse(url).query)['jeton'][0]


class InvitationTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.region_dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.fondateur = User.objects.create_user(
            'fondateur@example.org', PASSWORD, role=User.Role.FONDATEUR, first_name='Moussa', last_name='Diop'
        )
        cls.coordonnateur = User.objects.create_user(
            'coord@example.org', PASSWORD, role=User.Role.COORDONNATEUR, territory=cls.region_dakar
        )
        cls.membre = User.objects.create_user('membre@example.org', PASSWORD)

    def setUp(self):
        cache.clear()
        self.client.force_login(self.fondateur)

    def invite(self, **changes):
        data = {
            'email': 'mamadou.diop@example.org', 'first_name': 'Mamadou', 'last_name': 'Diop',
            'role': 'coordonnateur', 'territory': self.region_dakar.pk,
        }
        data.update(changes)
        data = {k: v for k, v in data.items() if v is not None}
        return self.client.post('/api/auth/invitations/', data, content_type='application/json')

    def invited_token(self, **changes):
        self.assertEqual(self.invite(**changes).status_code, 201)
        self.client.logout()
        return token_from(mail.outbox[-1])[1]

    def accept(self, token, password=CHOSEN):
        return self.client.post(
            '/api/auth/invitation/accept/', {'token': token, 'password': password, 'password_confirm': password},
            content_type='application/json',
        )


class InviteTests(InvitationTestCase):
    def test_invitation_d_un_coordonnateur(self):
        response = self.invite()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['role'], 'coordonnateur')
        user = User.objects.get(email='mamadou.diop@example.org')
        self.assertEqual((user.role, user.territory), (User.Role.COORDONNATEUR, self.region_dakar))
        self.assertFalse(user.has_usable_password())
        message = mail.outbox[0]
        self.assertEqual(message.to, ['mamadou.diop@example.org'])
        self.assertIn('Moussa Diop vous invite', message.body)
        self.assertIn('coordonnateur (Dakar)', message.body)
        self.assertTrue(token_from(message)[0].startswith('http://localhost:4200/invitation?jeton='))

    def test_seul_un_fondateur_peut_inviter(self):
        for user in (self.coordonnateur, self.membre):
            self.client.force_login(user)
            self.assertEqual(self.invite().status_code, 403)
        self.client.logout()
        self.assertEqual(self.invite().status_code, 401)
        self.assertFalse(User.objects.filter(email='mamadou.diop@example.org').exists())

    def test_coordonnateur_sans_territoire_refuse(self):
        response = self.invite(territory=None)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['territory'], ['Un coordonnateur doit être rattaché à un territoire.'])

    def test_fondateur_sans_territoire(self):
        response = self.invite(role='fondateur', territory=None)
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email='mamadou.diop@example.org')
        self.assertEqual(user.role, User.Role.FONDATEUR)
        self.assertIsNone(user.territory)

    def test_fonction_limitee_au_bureau(self):
        self.assertEqual(self.invite(role='membre').status_code, 400)

    def test_compte_existant_nomme_dans_le_message(self):
        User.objects.filter(pk=self.coordonnateur.pk).update(first_name='Awa', last_name='Ndiaye')
        response = self.invite(email='Coord@example.org')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json()['email'],
            [
                "Cette adresse est celle d'un compte existant : Awa Ndiaye, Coordonnateur (Dakar). "
                "L'invitation sert aux personnes qui n'ont pas encore de compte."
            ],
        )
        self.assertNotIn('code', response.json())

    def test_compte_suspendu_nomme_dans_le_message(self):
        User.objects.filter(pk=self.membre.pk).update(is_active=False)
        response = self.invite(email='membre@example.org')
        self.assertEqual(response.status_code, 400)
        self.assertTrue(
            response.json()['email'][0].startswith("Cette adresse est celle d'un compte suspendu : membre@example.org, Membre simple.")
        )

    def test_courriel_et_territoire_signales_ensemble(self):
        response = self.invite(email='coord@example.org', territory=None)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()), {'email', 'territory'})
        self.assertEqual(response.json()['territory'], ['Un coordonnateur doit être rattaché à un territoire.'])

    def test_invitation_en_attente_avec_ses_dates(self):
        self.assertEqual(self.invite().status_code, 201)
        response = self.invite()
        self.assertEqual(response.status_code, 400)
        data = response.json()
        self.assertEqual(data['code'], 'invitation_pending')
        sent = date_format(timezone.localdate(), 'j F')
        until = date_format(timezone.localdate() + timedelta(days=7), 'j F')
        self.assertEqual(
            data['email'],
            [f"Mamadou Diop a reçu une invitation le {sent} (valable jusqu'au {until}) et ne l'a pas encore acceptée."],
        )

    def test_invitation_en_attente_expiree(self):
        self.invite()
        InvitationLink.objects.update(expires_at=timezone.now() - timedelta(days=1))
        response = self.invite()
        self.assertEqual(response.json()['code'], 'invitation_pending')
        self.assertIn('(expirée le ', response.json()['email'][0])

    def test_renvoi_d_une_invitation_en_attente(self):
        self.invite()
        first_token = token_from(mail.outbox[-1])[1]
        response = self.invite(resend=True, last_name='Diallo', role='fondateur', territory=None)
        self.assertEqual(response.status_code, 200)
        user = User.objects.get(email='mamadou.diop@example.org')
        self.assertEqual((user.last_name, user.role, user.territory), ('Diallo', User.Role.FONDATEUR, None))
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(mail.outbox[-1].to, ['mamadou.diop@example.org'])
        entry = AuditEntry.objects.filter(action=AuditEntry.Action.INVITATION_SENT).order_by('-created_at', '-pk')[0]
        self.assertTrue(describe(entry).startswith('Renvoi · Membre fondateur'))
        new_token = token_from(mail.outbox[-1])[1]
        self.client.logout()
        self.assertEqual(self.accept(first_token).status_code, 410)
        self.assertEqual(self.accept(new_token).status_code, 201)

    def test_renvoi_qui_echoue_ne_change_rien(self):
        self.invite()
        token = token_from(mail.outbox[-1])[1]
        with override_settings(MAILERS=FAILING_MAILER), self.assertLogs('core.mail', level='ERROR'):
            response = self.invite(resend=True, last_name='Diallo')
        self.assertEqual(response.status_code, 503)
        self.assertIn("rien n'a été modifié", response.json()['detail'])
        self.assertEqual(User.objects.get(email='mamadou.diop@example.org').last_name, 'Diop')
        self.client.logout()
        self.assertEqual(self.accept(token).status_code, 201)

    def test_renvoi_refuse_pour_un_compte_existant(self):
        response = self.invite(email='coord@example.org', resend=True)
        self.assertEqual(response.status_code, 400)
        self.assertIn("compte existant", response.json()['email'][0])
        self.assertEqual(len(mail.outbox), 0)

    def test_compte_existant_sans_nomination_possible(self):
        # Coordonnateur, fondateur : déjà au bureau, le formulaire ne propose rien.
        for email in ('coord@example.org', 'fondateur@example.org'):
            with self.subTest(email=email):
                response = self.invite(email=email)
                self.assertNotIn('code', response.json())

    def test_demande_d_adhesion_en_cours(self):
        make_application(self.region_dakar, email='mamadou.diop@example.org')
        response = self.invite()
        self.assertEqual(response.status_code, 400)
        self.assertIn("demande d'adhésion est en cours", response.json()['email'][0])

    @override_settings(MAILERS=FAILING_MAILER)
    def test_echec_d_envoi_aucun_compte_cree(self):
        with self.assertLogs('core.mail', level='ERROR'):
            response = self.invite()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['code'], 'email_not_sent')
        self.assertFalse(User.objects.filter(email='mamadou.diop@example.org').exists())


class PromoteMemberTests(InvitationTestCase):
    """Un membre qui a déjà un compte est nommé au bureau sans nouvelle invitation."""

    def setUp(self):
        super().setUp()
        self.commune = Territory.objects.filter(kind=Territory.Kind.COMMUNE, parent=self.region_dakar).first()
        self.awa = User.objects.create_user(
            'awa.ndiaye@example.org', PASSWORD, first_name='Awa', last_name='Ndiaye', territory=self.commune
        )
        self.dossier = Member.objects.create(user=self.awa)

    def promote(self, **changes):
        data = {'email': 'Awa.Ndiaye@example.org', 'first_name': 'Autre', 'last_name': 'Nom', 'promote': True}
        data.update(changes)
        return self.invite(**data)

    def test_le_formulaire_propose_de_nommer_un_membre_actif(self):
        response = self.invite(email='awa.ndiaye@example.org')
        self.assertEqual(response.status_code, 400)
        data = response.json()
        self.assertEqual(data['code'], 'account_promotable')
        self.assertEqual(data['account'], {'name': 'Awa Ndiaye'})
        self.assertIn("compte existant : Awa Ndiaye, Membre simple", data['email'][0])
        self.assertEqual(len(mail.outbox), 0)

    def test_nomination_d_un_membre_coordonnateur(self):
        password = self.awa.password
        response = self.promote()
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(
            (data['first_name'], data['last_name'], data['role_label'], data['territory_name']),
            ('Awa', 'Ndiaye', 'Coordonnateur', 'Dakar'),
        )
        self.awa.refresh_from_db()
        self.assertEqual((self.awa.role, self.awa.territory), (User.Role.COORDONNATEUR, self.region_dakar))
        self.assertEqual(self.awa.password, password)
        self.assertEqual(Member.objects.get(user=self.awa).pk, self.dossier.pk)
        self.assertFalse(InvitationLink.objects.filter(user=self.awa).exists())
        message = mail.outbox[-1]
        self.assertEqual(message.to, ['awa.ndiaye@example.org'])
        self.assertIn('coordonnateur (Dakar)', message.body)
        self.assertIn('http://localhost:4200/connexion', message.body)
        entry = AuditEntry.objects.get(action=AuditEntry.Action.MEMBER_UPDATED)
        self.assertEqual(entry.subject, 'Awa Ndiaye')
        self.assertIn('fonction (Membre simple → Coordonnateur)', describe(entry))
        # Mot de passe habituel, et l'interface du bureau à la connexion.
        self.client.logout()
        login = self.client.post(
            '/api/auth/login/', {'email': 'awa.ndiaye@example.org', 'password': PASSWORD}, content_type='application/json'
        )
        self.assertEqual(login.status_code, 200)
        self.assertTrue(login.json()['is_bureau'])

    def test_nomination_membre_fondateur(self):
        response = self.promote(role='fondateur', territory=None)
        self.assertEqual(response.status_code, 200)
        self.awa.refresh_from_db()
        self.assertEqual((self.awa.role, self.awa.territory), (User.Role.FONDATEUR, None))
        self.assertIn('membre fondateur', mail.outbox[-1].body)

    def test_coordonnateur_sans_territoire_refuse(self):
        response = self.promote(territory=None)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['code'], 'account_promotable')
        self.assertEqual(response.json()['territory'], ['Un coordonnateur doit être rattaché à un territoire.'])
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.role, User.Role.MEMBRE)

    def test_nomination_qui_echoue_ne_change_rien(self):
        with override_settings(MAILERS=FAILING_MAILER), self.assertLogs('core.mail', level='ERROR'):
            response = self.promote()
        self.assertEqual(response.status_code, 503)
        self.assertIn("rien n'a été modifié", response.json()['detail'])
        self.awa.refresh_from_db()
        self.assertEqual((self.awa.role, self.awa.territory), (User.Role.MEMBRE, self.commune))

    def test_pas_de_nomination_pour_un_compte_suspendu(self):
        User.objects.filter(pk=self.awa.pk).update(is_active=False)
        response = self.promote()
        self.assertEqual(response.status_code, 400)
        self.assertNotIn('code', response.json())
        self.assertIn('compte suspendu', response.json()['email'][0])
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.role, User.Role.MEMBRE)
        self.assertEqual(len(mail.outbox), 0)

    def test_pas_de_nomination_pour_le_bureau(self):
        response = self.promote(email='coord@example.org', role='fondateur', territory=None)
        self.assertEqual(response.status_code, 400)
        self.coordonnateur.refresh_from_db()
        self.assertEqual(self.coordonnateur.role, User.Role.COORDONNATEUR)

    def test_seul_un_fondateur_peut_nommer(self):
        for user in (self.coordonnateur, self.awa):
            self.client.force_login(user)
            self.assertEqual(self.promote().status_code, 403)
        self.awa.refresh_from_db()
        self.assertEqual(self.awa.role, User.Role.MEMBRE)


class AcceptInvitationTests(InvitationTestCase):
    def test_verification_du_lien(self):
        token = self.invited_token()
        response = self.client.post('/api/auth/invitation/check/', {'token': token}, content_type='application/json')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual((data['email'], data['role_label'], data['territory_name']), ('mamadou.diop@example.org', 'Coordonnateur', 'Dakar'))

    def test_la_personne_invitee_arrive_sur_l_interface_du_bureau(self):
        token = self.invited_token()
        response = self.accept(token)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()['is_bureau'])
        self.assertEqual(self.client.get('/api/auth/me/').json()['role'], 'coordonnateur')
        self.client.logout()
        login = self.client.post(
            '/api/auth/login/', {'email': 'mamadou.diop@example.org', 'password': CHOSEN}, content_type='application/json'
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()['role'], 'coordonnateur')

    def test_coordonnateur_d_une_localite_qui_vient_d_etre_ajoutee(self):
        def add(name, kind, parent=None):
            response = self.client.post(
                '/api/territories/managed/', {'name': name, 'kind': kind, 'parent': parent, 'is_active': True},
                content_type='application/json',
            )
            self.assertEqual(response.status_code, 201)
            return response.json()['id']

        pays = add('Mali', 'pays')
        region = add('Kayes', 'region', pays)
        commune = add('Nioro', 'commune', region)
        for index, (territory, zone) in enumerate(
            ((pays, ['Mali', 'Kayes', 'Nioro']), (region, ['Kayes', 'Nioro']), (commune, ['Nioro']))
        ):
            with self.subTest(territory=zone[0]):
                self.client.force_login(self.fondateur)
                email = f'coord{index}@example.org'
                self.assertEqual(self.accept(self.invited_token(email=email, territory=territory)).status_code, 201)
                user = User.objects.get(email=email)
                self.assertEqual(user.territory_id, territory)
                managed = self.client.get('/api/territories/managed/')
                self.assertEqual([item['name'] for item in managed.json()], zone)
                self.client.logout()

    def test_la_personne_invitee_recoit_son_dossier_de_membre(self):
        token = self.invited_token()
        self.accept(token)
        member = Member.objects.get(user__email='mamadou.diop@example.org')
        self.assertRegex(member.number, r'^TBX-\d{4}-\d{5}$')
        self.assertEqual(member.status, Member.Status.ACTIF)

    def test_le_lien_ne_sert_qu_une_fois(self):
        token = self.invited_token()
        self.assertEqual(self.accept(token).status_code, 201)
        self.client.logout()
        response = self.accept(token, 'Encore-un-autre-2026')
        self.assertEqual(response.status_code, 410)
        self.assertEqual(response.json()['code'], 'link_used')

    def test_le_lien_expire_apres_7_jours(self):
        token = self.invited_token()
        with mock.patch('django.utils.timezone.now', return_value=timezone.now() + timedelta(days=7, seconds=1)):
            response = self.accept(token)
        self.assertEqual(response.status_code, 410)
        self.assertIn('Demandez à un fondateur', response.json()['detail'])

    def test_regles_du_mot_de_passe(self):
        token = self.invited_token()
        response = self.accept(token, 'mamadou.diop')
        self.assertEqual(response.status_code, 400)
        self.assertTrue(response.json()['password'])

    def test_un_lien_de_reinitialisation_ne_sert_pas_d_invitation(self):
        _, token = PasswordResetLink.issue(self.membre)
        self.assertEqual(self.accept(token).status_code, 404)

    def test_invitation_perdue_remplacee_par_mot_de_passe_oublie(self):
        # Courriel d'invitation perdu : « mot de passe oublié » fonctionne aussi, puisqu'il passe
        # par la même boîte aux lettres.
        self.invited_token()
        self.client.post('/api/auth/password/forgot/', {'email': 'mamadou.diop@example.org'}, content_type='application/json')
        self.assertIn('nouveau-mot-de-passe', mail.outbox[-1].body)
