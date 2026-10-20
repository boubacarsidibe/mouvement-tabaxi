"""Effectifs de l'écran des localités : les mêmes que les bases, sans compter les invitations jamais acceptées."""

from datetime import date

from django.test import TestCase

from accounts.models import InvitationLink, User
from members.models import Member
from territories.models import Territory

PASSWORD = 'un-mot-de-passe-long'
SUMMARY = '/api/territories/summary/'
MANAGED = '/api/territories/managed/'


class SummaryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.fatick = Territory.objects.get(name='Fatick', kind=Territory.Kind.REGION)

        def person(email, role, territory, **extra):
            user = User.objects.create_user(email, PASSWORD, role=role, territory=territory, **extra)
            Member.objects.create(user=user, joined_on=date(2026, 3, 12))
            return user

        cls.developer = person('dev@example.org', 'fondateur', None, is_developer=True)  # aucun territoire
        cls.founder = person('fondateur@example.org', 'fondateur', cls.fatick)
        cls.coordinator = person('coord@example.org', 'coordonnateur', cls.dakar)
        cls.suspended = person('suspendu@example.org', 'coordonnateur', cls.dakar)
        Member.objects.filter(user=cls.suspended).update(status='suspendu')
        cls.simple = person('membre@example.org', 'membre', cls.dakar)
        # Invitations jamais acceptées : ni mot de passe, ni dossier de membre.
        for email, territory in (('attente@example.org', cls.fatick), ('erreur@gmal.com', cls.dakar)):
            user = User.objects.create_user(email, None, role='coordonnateur', territory=territory)
            InvitationLink.issue(user, cls.founder)

    def get(self, user, url=SUMMARY):
        self.client.force_login(user)
        return self.client.get(url)

    def test_les_invitations_en_attente_ne_comptent_pas_comme_coordonnateurs(self):
        data = self.get(self.developer).json()
        # Bureau actif : développeur (sans localité), fondateur, coordonnateur ; le suspendu et les 2 invitations sont exclus.
        self.assertEqual(data['coordinators'], 3)
        self.assertEqual(data['members'], 1)
        self.assertEqual(data['pending_invitations'], 2)

    def test_le_total_compte_ceux_qui_n_ont_pas_de_localite(self):
        rows = self.get(self.founder, MANAGED).json()
        by_rows = sum(row['coordinators_count'] for row in rows)
        self.assertEqual(by_rows, 2)  # le développeur n'a pas de localité
        self.assertEqual(self.get(self.founder).json()['coordinators'], 3)

    def test_les_lignes_distinguent_les_invitations_en_attente(self):
        rows = {row['id']: row for row in self.get(self.developer, MANAGED).json()}
        fatick, dakar = rows[self.fatick.pk], rows[self.dakar.pk]
        self.assertEqual((fatick['coordinators_count'], fatick['pending_invitations_count']), (1, 1))
        self.assertEqual((dakar['coordinators_count'], dakar['pending_invitations_count']), (1, 1))

    def test_une_localite_avec_une_invitation_en_attente_n_est_pas_supprimable(self):
        commune = Territory.objects.create(name='Attendue', kind='commune', parent=self.fatick)
        user = User.objects.create_user('en-attente@example.org', None, role='coordonnateur', territory=commune)
        InvitationLink.issue(user, self.founder)
        row = {r['id']: r for r in self.get(self.developer, MANAGED).json()}[commune.pk]
        self.assertEqual((row['coordinators_count'], row['pending_invitations_count']), (0, 1))
        self.assertFalse(row['deletable'])
        self.client.force_login(self.founder)
        self.assertEqual(self.client.delete(f'{MANAGED}{commune.pk}/').status_code, 409)

    def test_les_invitations_en_attente_ne_sont_donnees_qu_au_developpeur(self):
        for user in (self.coordinator, self.founder):
            self.assertEqual(self.get(user).json()['pending_invitations'], 0, user.email)
            rows = self.get(user, MANAGED).json()
            self.assertTrue(all(row['pending_invitations_count'] == 0 for row in rows), user.email)
        self.assertEqual(self.get(self.developer).json()['pending_invitations'], 2)

    def test_un_membre_simple_et_un_visiteur_sont_refuses(self):
        self.assertEqual(self.get(self.simple).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get(SUMMARY).status_code, 401)
