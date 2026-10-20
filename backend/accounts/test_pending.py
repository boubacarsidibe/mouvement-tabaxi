"""Invitations en attente : liste, annulation d'une invitation jamais acceptée."""

from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from audit.models import AuditEntry
from members.models import Member
from territories.models import Territory

from . import pending
from .models import InvitationLink, User

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'
URL = '/api/auth/invitations/pending/'


class PendingTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.founder = User.objects.create_user('fondateur@example.org', PASSWORD, first_name='Ibrahima', last_name='Sow', role='fondateur')
        cls.developer = User.objects.create_user(
            'dev@example.org', PASSWORD, first_name='Boubacar', last_name='Sidibe', role='fondateur', is_developer=True
        )
        cls.coordinator = User.objects.create_user('coord@example.org', PASSWORD, role='coordonnateur', territory=cls.dakar)
        cls.member = User.objects.create_user('membre@example.org', PASSWORD, role='membre', territory=cls.dakar)
        # Invitation envoyée à une adresse mal saisie, jamais acceptée.
        cls.typo = User.objects.create_user('erreur@gmal.com', None, first_name='Babacar', last_name='Diouf', role='fondateur')
        cls.typo_link, _ = InvitationLink.issue(cls.typo, cls.founder)

    def setUp(self):
        cache.clear()

    def get(self, user):
        self.client.force_login(user)
        return self.client.get(URL)

    def cancel(self, user, ref):
        self.client.force_login(user)
        return self.client.post(f'/api/auth/invitations/{ref}/cancel/', {}, content_type=JSON)


class PendingListTests(PendingTestCase):
    def test_un_fondateur_voit_les_invitations_en_attente(self):
        response = self.get(self.developer)
        self.assertEqual(response.status_code, 200)
        rows = response.json()
        self.assertEqual([row['email'] for row in rows], ['erreur@gmal.com'])
        row = rows[0]
        self.assertEqual((row['role'], row['invited_by'], row['expired']), ('fondateur', 'Ibrahima Sow', False))
        self.assertEqual(row['id'], self.typo_link.token_digest[:24])

    def test_l_identifiant_ne_donne_pas_le_jeton(self):
        row = self.get(self.developer).json()[0]
        self.assertNotIn('token', ' '.join(row))
        self.assertEqual(len(row['id']), 24)

    def test_le_developpeur_seul_voit_les_invitations_en_attente(self):
        self.assertEqual(self.get(self.developer).status_code, 200)
        for user in (self.founder, self.coordinator, self.member):
            self.assertEqual(self.get(user).status_code, 403, user.email)
        self.client.logout()
        self.assertEqual(self.client.get(URL).status_code, 401)

    def test_un_compte_qui_a_servi_n_est_pas_en_attente(self):
        used = User.objects.create_user('utilise@example.org', None, role='coordonnateur', territory=self.dakar)
        InvitationLink.issue(used, self.founder)
        User.objects.filter(pk=used.pk).update(last_login=timezone.now())
        accepted = User.objects.create_user('accepte@example.org', PASSWORD, role='coordonnateur', territory=self.dakar)
        InvitationLink.issue(accepted, self.founder)
        with_member = User.objects.create_user('dossier@example.org', None, role='coordonnateur', territory=self.dakar)
        InvitationLink.issue(with_member, self.founder)
        Member.objects.create(user=with_member)
        emails = [row['email'] for row in self.get(self.developer).json()]
        self.assertEqual(emails, ['erreur@gmal.com'])

    def test_une_invitation_expiree_reste_listee_comme_expiree(self):
        InvitationLink.objects.filter(pk=self.typo_link.pk).update(expires_at=timezone.now() - timedelta(days=1))
        row = self.get(self.developer).json()[0]
        self.assertTrue(row['expired'])

    def test_une_invitation_du_developpeur_n_affiche_pas_son_nom(self):
        other = User.objects.create_user('autre@gmal.com', None, role='coordonnateur', territory=self.dakar)
        InvitationLink.issue(other, self.developer)
        rows = {row['email']: row for row in self.get(self.developer).json()}
        self.assertIsNone(rows['autre@gmal.com']['invited_by'])


class CancelTests(PendingTestCase):
    def test_annuler_supprime_le_compte_vide(self):
        response = self.cancel(self.developer, self.typo_link.token_digest[:24])
        self.assertEqual(response.status_code, 204, response.content)
        self.assertFalse(User.objects.filter(email='erreur@gmal.com').exists())
        self.assertFalse(InvitationLink.objects.filter(pk=self.typo_link.pk).exists())

    def test_l_adresse_est_libre_pour_une_nouvelle_invitation(self):
        self.cancel(self.developer, self.typo_link.token_digest[:24])
        self.client.force_login(self.developer)
        payload = {'email': 'erreur@gmal.com', 'first_name': 'Babacar', 'last_name': 'Diouf', 'role': 'fondateur', 'territory': None}
        response = self.client.post('/api/auth/invitations/', payload, content_type=JSON)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(len(mail.outbox), 1)

    def test_l_ancien_lien_ne_fonctionne_plus(self):
        # Le jeton lui-même n'est pas conservé : on vérifie qu'il n'existe plus aucune invitation pour ce compte.
        self.cancel(self.developer, self.typo_link.token_digest[:24])
        self.assertEqual(InvitationLink.objects.count(), 0)

    def test_l_annulation_est_inscrite_au_journal(self):
        self.cancel(self.developer, self.typo_link.token_digest[:24])
        entry = AuditEntry.objects.get(action=AuditEntry.Action.INVITATION_CANCELLED)
        self.assertEqual((entry.actor, entry.subject), (self.developer, 'Babacar Diouf'))
        self.assertEqual(entry.details['email'], 'erreur@gmal.com')

    def test_seul_le_developpeur_annule(self):
        ref = self.typo_link.token_digest[:24]
        for user in (self.founder, self.coordinator, self.member):
            self.assertEqual(self.cancel(user, ref).status_code, 403, user.email)
        self.client.logout()
        self.assertEqual(
            self.client.post(f'/api/auth/invitations/{ref}/cancel/', {}, content_type=JSON).status_code, 401
        )
        self.assertTrue(User.objects.filter(email='erreur@gmal.com').exists())
        self.assertEqual(self.cancel(self.developer, ref).status_code, 204)

    def test_une_reference_inconnue_est_introuvable(self):
        response = self.cancel(self.developer, 'x' * 24)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()['code'], 'unknown_invitation')

    def test_un_compte_qui_a_servi_ne_s_annule_pas(self):
        used = User.objects.create_user('utilise@example.org', None, role='coordonnateur', territory=self.dakar)
        link, _ = InvitationLink.issue(used, self.founder)
        User.objects.filter(pk=used.pk).update(last_login=timezone.now())
        self.assertEqual(self.cancel(self.developer, link.token_digest[:24]).status_code, 404)
        self.assertTrue(User.objects.filter(email='utilise@example.org').exists())

    def test_on_ne_supprime_pas_un_compte_avec_dossier_de_membre(self):
        with_member = User.objects.create_user('dossier@example.org', None, role='coordonnateur', territory=self.dakar)
        link, _ = InvitationLink.issue(with_member, self.founder)
        Member.objects.create(user=with_member)
        self.assertEqual(self.cancel(self.developer, link.token_digest[:24]).status_code, 404)
        self.assertTrue(User.objects.filter(email='dossier@example.org').exists())

    def test_deux_annulations_de_suite(self):
        ref = self.typo_link.token_digest[:24]
        self.assertEqual(self.cancel(self.developer, ref).status_code, 204)
        self.assertEqual(self.cancel(self.developer, ref).status_code, 404)
        self.assertEqual(AuditEntry.objects.filter(action=AuditEntry.Action.INVITATION_CANCELLED).count(), 1)

    def test_le_module_ne_touche_pas_aux_comptes_du_bureau_marques(self):
        manager = User.objects.create_user('gest@example.org', None, role='coordonnateur', territory=self.dakar, is_manager=True)
        link, _ = InvitationLink.issue(manager, self.founder)
        self.assertEqual(self.cancel(self.developer, link.token_digest[:24]).status_code, 404)
        self.assertEqual(pending.pending_users().filter(pk=manager.pk).count(), 0)
