"""La migration ouvre un dossier aux comptes du bureau qui ont servi sans en avoir (invitation acceptée avant le dossier)."""

from datetime import date

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone


class UsedAccountsFilesMigrationTests(TransactionTestCase):
    serialized_rollback = True  # remet les territoires de départ pour les tests suivants
    before = [('members', '0008_identifiant_public_unique')]
    after = [('members', '0009_dossiers_des_comptes_utilises')]

    def migrate(self, targets):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(targets)
        return executor.loader.project_state(targets).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        self.migrate(executor.loader.graph.leaf_nodes())

    def test_les_comptes_utilises_recoivent_un_dossier_les_invitations_non_acceptees_non(self):
        old_apps = self.migrate(self.before)
        OldUser = old_apps.get_model('accounts', 'User')

        def old_user(email, role, password):
            return OldUser.objects.create(
                email=email, role=role, password=password,
                date_joined=timezone.make_aware(timezone.datetime(2026, 10, 18, 12, 0)),
            )

        accepted = old_user('accepte@example.org', 'fondateur', 'pbkdf2_sha256$1$sel$hash')
        coordinator = old_user('coord@example.org', 'coordonnateur', 'pbkdf2_sha256$1$sel$hash')
        pending = old_user('attente@example.org', 'coordonnateur', '!inutilisable')

        Member = self.migrate(self.after).get_model('members', 'Member')
        file = Member.objects.get(user_id=accepted.pk)
        self.assertEqual(file.joined_on, date(2026, 10, 18))
        self.assertRegex(file.number, r'^TBX-2026-\d{5}$')
        self.assertEqual(file.status, 'actif')
        self.assertEqual((file.address, file.phone), ('', ''))
        self.assertTrue(Member.objects.filter(user_id=coordinator.pk).exists())
        self.assertFalse(Member.objects.filter(user_id=pending.pk).exists())

    def test_un_compte_qui_a_deja_un_dossier_n_en_recoit_pas_un_second(self):
        old_apps = self.migrate(self.before)
        OldUser = old_apps.get_model('accounts', 'User')
        OldMember = old_apps.get_model('members', 'Member')
        user = OldUser.objects.create(email='deja@example.org', role='coordonnateur', password='pbkdf2_sha256$1$sel$hash')
        OldMember.objects.create(user_id=user.pk, joined_on=date(2026, 1, 1))
        Member = self.migrate(self.after).get_model('members', 'Member')
        self.assertEqual(Member.objects.filter(user_id=user.pk).count(), 1)
