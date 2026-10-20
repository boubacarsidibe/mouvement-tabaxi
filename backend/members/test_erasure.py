"""Suppression d'un compte (effacement des données personnelles) et ajout d'un gestionnaire."""

import shutil
import tempfile
from datetime import date

from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings

from accounts.models import User
from audit.models import AuditEntry
from members.models import Member, MemberStatusChange
from territories.models import Territory

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'
MEDIA_ROOT = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class ErasureTestCase(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_ROOT, ignore_errors=True)

    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.pikine = Territory.objects.get(name='Pikine', kind=Territory.Kind.COMMUNE)

        def person(email, first, last, role, territory, **extra):
            user = User.objects.create_user(email, PASSWORD, first_name=first, last_name=last, role=role, territory=territory, **extra)
            member = Member.objects.create(user=user, joined_on=date(2026, 3, 12), address='1, rue du Marché', phone='+221 77 000 00 00')
            return user, member

        cls.manager, cls.manager_member = person('gestionnaire@example.org', 'Awa', 'Kane', 'gestionnaire', None)
        cls.other_manager, cls.other_manager_member = person('autre@example.org', 'Omar', 'Fall', 'gestionnaire', None)
        cls.founder, cls.founder_member = person('fondateur@example.org', 'Ibrahima', 'Sow', 'fondateur', None)
        cls.coordinator, cls.coordinator_member = person('coord@example.org', 'Mamadou', 'Diop', 'coordonnateur', cls.dakar)
        cls.aminata, cls.aminata_member = person('aminata@example.org', 'Aminata', 'Ndiaye', 'membre', cls.pikine)
        cls.developer, cls.developer_member = person('dev@example.org', 'Boubacar', 'Sidibe', 'fondateur', None, is_developer=True)

    def setUp(self):
        cache.clear()

    def url(self, member):
        return f'/api/members/{member.public_id}/erase/'

    def erase(self, actor, member, reason='Demande écrite de la personne.'):
        self.client.force_login(actor)
        return self.client.post(self.url(member), {'reason': reason}, content_type=JSON)


class ErasureTests(ErasureTestCase):
    def test_un_gestionnaire_efface_un_membre_simple(self):
        response = self.erase(self.manager, self.aminata_member)
        self.assertEqual(response.status_code, 200, response.content)
        self.aminata.refresh_from_db()
        self.aminata_member.refresh_from_db()
        self.assertEqual((self.aminata.first_name, self.aminata.last_name), ('Compte', 'supprimé'))
        self.assertTrue(self.aminata.email.endswith('@supprime.invalid'))
        self.assertNotIn('aminata', self.aminata.email)
        self.assertFalse(self.aminata.is_active)
        self.assertFalse(self.aminata.has_usable_password())
        self.assertEqual((self.aminata_member.address, self.aminata_member.phone, self.aminata_member.photo.name), ('', '', ''))
        self.assertEqual(self.aminata_member.status, Member.Status.RADIE)

    def test_le_numero_de_membre_est_conserve_et_jamais_reutilise(self):
        number = self.aminata_member.number
        self.erase(self.manager, self.aminata_member)
        self.aminata_member.refresh_from_db()
        self.assertEqual(self.aminata_member.number, number)

    def test_les_donnees_de_la_demande_d_origine_sont_effacees(self):
        from applications.tests.helpers import make_application

        application = make_application(self.pikine, email='aminata@example.org', status='inscrite')
        Member.objects.filter(pk=self.aminata_member.pk).update(application=application)
        self.erase(self.manager, self.aminata_member)
        application.refresh_from_db()
        self.assertEqual((application.first_name, application.last_name, application.profession, application.motivation), ('Compte', 'supprimé', '', ''))
        self.assertNotIn('aminata', application.email)

    def test_la_session_est_fermee_et_la_connexion_impossible(self):
        other = self.client_class()
        other.force_login(self.aminata)
        self.assertEqual(other.get('/api/auth/me/').status_code, 200)
        self.erase(self.manager, self.aminata_member)
        self.assertIn(other.get('/api/auth/me/').status_code, (401, 403))
        response = self.client.post('/api/auth/login/', {'email': 'aminata@example.org', 'password': PASSWORD}, content_type=JSON)
        self.assertEqual(response.status_code, 400)

    def test_la_suppression_est_inscrite_au_journal_avec_son_motif(self):
        self.erase(self.manager, self.aminata_member)
        entry = AuditEntry.objects.get(action=AuditEntry.Action.ACCOUNT_ERASED)
        self.assertEqual(entry.actor, self.manager)
        self.assertEqual(entry.subject, 'Aminata Ndiaye')
        self.assertEqual(entry.details['reason'], 'Demande écrite de la personne.')
        self.assertEqual(entry.details['number'], self.aminata_member.number)

    def test_l_historique_des_statuts_reste(self):
        self.client.force_login(self.manager)
        self.client.post(f'/api/members/{self.aminata_member.public_id}/status/', {'status': 'suspendu', 'reason': 'Motif.'}, content_type=JSON)
        self.erase(self.manager, self.aminata_member)
        self.assertEqual(MemberStatusChange.objects.filter(member=self.aminata_member).count(), 1)

    def test_le_motif_est_obligatoire(self):
        response = self.erase(self.manager, self.aminata_member, reason='  ')
        self.assertEqual(response.status_code, 400)
        self.aminata.refresh_from_db()
        self.assertEqual(self.aminata.email, 'aminata@example.org')
        self.assertFalse(AuditEntry.objects.filter(action=AuditEntry.Action.ACCOUNT_ERASED).exists())

    def test_un_gestionnaire_efface_un_coordonnateur(self):
        self.assertEqual(self.erase(self.manager, self.coordinator_member).status_code, 200)

    def test_pas_de_double_suppression(self):
        self.erase(self.manager, self.aminata_member)
        self.assertEqual(self.erase(self.manager, self.aminata_member).status_code, 403)
        self.assertEqual(AuditEntry.objects.filter(action=AuditEntry.Action.ACCOUNT_ERASED).count(), 1)

    def test_on_ne_supprime_pas_son_propre_compte(self):
        self.assertEqual(self.erase(self.manager, self.manager_member).status_code, 403)

    def test_un_gestionnaire_ne_supprime_ni_un_fondateur_ni_un_autre_gestionnaire(self):
        for member in (self.founder_member, self.other_manager_member):
            self.assertEqual(self.erase(self.manager, member).status_code, 403)
        self.founder.refresh_from_db()
        self.assertEqual(self.founder.email, 'fondateur@example.org')

    def test_le_developpeur_peut_tout_supprimer(self):
        for member in (self.founder_member, self.other_manager_member, self.coordinator_member, self.aminata_member):
            self.assertEqual(self.erase(self.developer, member).status_code, 200, member.user.email)

    def test_fondateurs_et_coordonnateurs_ne_suppriment_rien(self):
        for actor in (self.founder, self.coordinator, self.aminata):
            self.assertEqual(self.erase(actor, self.aminata_member).status_code, 403, actor.email)
        self.aminata.refresh_from_db()
        self.assertEqual(self.aminata.email, 'aminata@example.org')

    def test_la_fiche_dit_qui_peut_supprimer(self):
        self.client.force_login(self.manager)
        self.assertTrue(self.client.get(f'/api/members/{self.aminata_member.public_id}/').json()['can_erase'])
        self.assertFalse(self.client.get(f'/api/members/{self.founder_member.public_id}/').json()['can_erase'])
        self.client.force_login(self.founder)
        self.assertFalse(self.client.get(f'/api/members/{self.aminata_member.public_id}/').json()['can_erase'])

    def test_anonyme(self):
        response = self.client.post(self.url(self.aminata_member), {'reason': 'x'}, content_type=JSON)
        self.assertIn(response.status_code, (401, 403))


class ManagerAccountTests(ErasureTestCase):
    def invite(self, actor, **changes):
        payload = {
            'email': 'nouveau@example.org', 'first_name': 'Sidy', 'last_name': 'Ly', 'role': 'gestionnaire',
            'territory': None, **changes,
        }
        self.client.force_login(actor)
        return self.client.post('/api/auth/invitations/', payload, content_type=JSON)

    def test_le_developpeur_ajoute_un_gestionnaire(self):
        response = self.invite(self.developer)
        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(email='nouveau@example.org')
        self.assertEqual((user.role, user.territory), ('gestionnaire', None))
        self.assertEqual(len(mail.outbox), 1)

    def test_un_territoire_envoye_est_ignore(self):
        self.assertEqual(self.invite(self.developer, territory=self.dakar.pk).status_code, 201)
        self.assertIsNone(User.objects.get(email='nouveau@example.org').territory)

    def test_ni_un_fondateur_ni_un_gestionnaire_n_ajoutent_un_gestionnaire(self):
        for actor in (self.founder, self.manager, self.coordinator):
            response = self.invite(actor)
            self.assertIn(response.status_code, (400, 403), actor.email)
            self.assertFalse(User.objects.filter(email='nouveau@example.org').exists())

    def test_un_fondateur_invite_toujours_un_coordonnateur(self):
        response = self.invite(self.founder, role='coordonnateur', territory=self.dakar.pk)
        self.assertEqual(response.status_code, 201, response.content)

    def test_le_gestionnaire_ouvre_l_interface_du_bureau_et_voit_tout(self):
        self.client.force_login(self.manager)
        me = self.client.get('/api/auth/me/').json()
        self.assertEqual((me['role'], me['is_bureau']), ('gestionnaire', True))
        names = {row['first_name'] for row in self.client.get('/api/members/').json()['results']}
        self.assertEqual(names, {'Aminata'})
        self.assertEqual(self.client.get('/api/applications/').status_code, 200)
