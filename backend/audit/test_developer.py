"""Le journal des actions est réservé au développeur, et ses actions n'apparaissent nulle part."""

from io import StringIO

from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import TestCase

from accounts.models import User
from applications.models import Application
from applications.tests.helpers import make_application
from members.models import Member
from territories.models import Territory

from .models import AuditEntry
from .services import record

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'


class DeveloperTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.podor = Territory.objects.get(name='Podor')
        cls.founder = User.objects.create_user(
            'fondateur@example.org', PASSWORD, first_name='Ibrahima', last_name='Sow', role=User.Role.FONDATEUR
        )
        cls.manager = User.objects.create_user(
            'gestionnaire@example.org', PASSWORD, first_name='Awa', last_name='Kane', role=User.Role.COORDONNATEUR, is_manager=True
        )
        cls.developer = User.objects.create_user(
            'dev@example.org', PASSWORD, first_name='Boubacar', last_name='Sidibe',
            role=User.Role.FONDATEUR, is_developer=True,
        )
        cls.member_user = User.objects.create_user(
            'aminata@example.org', PASSWORD, first_name='Aminata', last_name='Ndiaye', territory=cls.podor
        )
        cls.member = Member.objects.create(user=cls.member_user)

    def setUp(self):
        cache.clear()


class JournalVisibilityTests(DeveloperTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        record(AuditEntry.Action.APPLICATION_ACCEPTED, actor=cls.founder, subject='Awa Ndiaye', reference='TAB-1')
        record(AuditEntry.Action.LIST_EXPORTED, actor=cls.developer, subject='Base des membres', rows=3)
        # « Système » : le développeur en ligne de commande (manage.py statut_compte).
        record(AuditEntry.Action.STATUS_CHANGED, actor=None, subject='Ibrahima Sow', from_label='Actif', to_label='Suspendu')

    def test_un_fondateur_ne_voit_pas_le_journal(self):
        self.client.force_login(self.founder)
        for url in ('/api/audit/', '/api/audit/actors/', '/api/audit/export/'):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 403, url)
            self.assertIn('développeur', response.json()['detail'])

    def test_le_developpeur_voit_le_journal_sans_ses_propres_actions(self):
        self.client.force_login(self.developer)
        data = self.client.get('/api/audit/').json()
        self.assertEqual([row['subject'] for row in data['results']], ['Awa Ndiaye'])
        self.assertEqual(self.client.get('/api/audit/', {'actor': self.developer.pk}).json()['count'], 0)
        self.assertEqual(self.client.get('/api/audit/', {'search': 'sidibe'}).json()['count'], 0)

    def test_le_developpeur_n_est_pas_propose_comme_auteur(self):
        self.client.force_login(self.developer)
        names = [row['name'] for row in self.client.get('/api/audit/actors/').json()]
        self.assertEqual(names, ['Ibrahima Sow'])

    def test_l_export_du_journal_ne_contient_pas_ses_actions(self):
        from .test_exports import table

        self.client.force_login(self.developer)
        _, rows = table(self.client.get('/api/audit/export/'))
        self.assertEqual([row[2] for row in rows], ['Awa Ndiaye'])

    def test_ses_actions_restent_enregistrees(self):
        # Le journal ne s'efface pas : ses lignes existent, elles ne sont simplement pas affichées.
        self.assertEqual(AuditEntry.objects.count(), 3)
        self.assertEqual(AuditEntry.objects.shown().count(), 1)


class HiddenAuthorTests(DeveloperTestCase):
    def test_historique_des_statuts_sans_le_nom_du_developpeur(self):
        self.client.force_login(self.developer)
        response = self.client.post(
            f'/api/members/{self.member.public_id}/status/', {'status': 'suspendu', 'reason': 'Motif.'}, content_type=JSON
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.client.force_login(self.founder)
        history = self.client.get(f'/api/members/{self.member.public_id}/').json()['status_history']
        self.assertEqual([(h['to_status'], h['changed_by']) for h in history], [('suspendu', None)])

    def test_decision_sur_une_demande_sans_le_nom_du_developpeur(self):
        application = make_application(self.podor)
        self.client.force_login(self.developer)
        response = self.client.post(f'/api/applications/{application.public_id}/reject/', {'reason': 'Motif'}, content_type=JSON)
        self.assertEqual(response.status_code, 200, response.content)
        application.refresh_from_db()
        self.assertEqual((application.status, application.decided_by), (Application.Status.REJETEE, self.developer))
        self.client.force_login(self.founder)
        self.assertIsNone(self.client.get(f'/api/applications/{application.public_id}/').json()['decided_by'])

    def test_decision_d_un_gestionnaire_toujours_signee(self):
        application = make_application(self.podor)
        self.client.force_login(self.manager)
        self.client.post(f'/api/applications/{application.public_id}/reject/', {'reason': 'Motif'}, content_type=JSON)
        data = self.client.get(f'/api/applications/{application.public_id}/').json()
        self.assertEqual(data['decided_by']['email'], 'gestionnaire@example.org')


class DeveloperAccountTests(DeveloperTestCase):
    def test_le_compte_connecte_dit_s_il_est_developpeur(self):
        self.client.force_login(self.developer)
        self.assertIs(self.client.get('/api/auth/me/').json()['is_developer'], True)
        self.client.force_login(self.founder)
        self.assertIs(self.client.get('/api/auth/me/').json()['is_developer'], False)

    def test_un_nouveau_compte_n_est_pas_developpeur(self):
        self.assertFalse(User.objects.create_user('nouveau@example.org', PASSWORD).is_developer)
        self.assertFalse(User.objects.create_superuser('root@example.org', PASSWORD).is_developer)

    def test_la_commande_donne_puis_retire_la_marque(self):
        out = StringIO()
        call_command('compte_developpeur', 'FONDATEUR@example.org', stdout=out)
        self.founder.refresh_from_db()
        self.assertTrue(self.founder.is_developer)
        self.assertIn('est désormais le compte développeur', out.getvalue())
        call_command('compte_developpeur', 'fondateur@example.org', '--retirer', stdout=StringIO())
        self.founder.refresh_from_db()
        self.assertFalse(self.founder.is_developer)

    def test_la_commande_refuse_un_courriel_inconnu(self):
        with self.assertRaisesMessage(CommandError, 'Aucun compte'):
            call_command('compte_developpeur', 'inconnu@example.org')
