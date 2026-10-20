"""Le développeur a accès à tous les comptes : fiche, photo, carte et dossier complet. Personne d'autre n'a le dossier."""

from datetime import date, timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from accounts.models import User
from applications.tests.helpers import make_application
from programs.models import Activity, Attendance, Program, Registration
from territories.models import Territory

from .models import Member

PASSWORD = 'un-mot-de-passe-long'


class DeveloperFileTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.mbour = Territory.objects.get(name='Mbour', kind=Territory.Kind.COMMUNE)

        def person(email, role, territory, **extra):
            user = User.objects.create_user(email, PASSWORD, first_name='Prénom', last_name=email.split('@')[0].title(), role=role, territory=territory, **extra)
            return user, Member.objects.create(user=user, joined_on=date(2026, 3, 12), address='1, rue du Marché', phone='+221 77 000 00 00')

        cls.developer, _ = person('dev@example.org', 'fondateur', None, is_developer=True)
        cls.founder, _ = person('fondateur@example.org', 'fondateur', None)
        cls.coordinator, _ = person('coord@example.org', 'coordonnateur', cls.dakar)
        cls.manager, _ = person('gest@example.org', 'coordonnateur', cls.dakar, is_manager=True)
        # Une personne d'un autre territoire, avec sa demande d'origine et son activité.
        cls.far_user, cls.far = person('loin@example.org', 'membre', cls.mbour)
        application = make_application(
            cls.mbour, email='loin@example.org', status='inscrite', profession='Maçon',
            motivation='Je veux aider ma commune.', internal_note='À suivre.', rejection_reason='',
        )
        Member.objects.filter(pk=cls.far.pk).update(application=application)
        program = Program.objects.create(
            name='Lecture pour tous', objective='Objectif.', territory=cls.mbour,
            start_date=date(2026, 6, 1), end_date=date(2026, 6, 30),
        )
        starts = timezone.now() + timedelta(days=3)
        cls.registered = Activity.objects.create(program=program, title='Atelier', starts_at=starts, place='Mairie', description='x')
        cls.present_only = Activity.objects.create(program=program, title='Réunion', starts_at=starts - timedelta(days=10), place='Salle', description='x')
        Registration.objects.create(activity=cls.registered, member=cls.far)
        Attendance.objects.create(activity=cls.present_only, member=cls.far, recorded_by=cls.founder)

    def setUp(self):
        cache.clear()

    def detail(self, user, member=None):
        self.client.force_login(user)
        return self.client.get(f'/api/members/{(member or self.far).public_id}/')

    def test_le_developpeur_ouvre_le_dossier_complet_d_un_autre_territoire(self):
        response = self.detail(self.developer)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual((data['email'], data['phone'], data['address']), ('loin@example.org', '+221 77 000 00 00', '1, rue du Marché'))
        file = data['developer_file']
        self.assertEqual(file['account']['role'], 'membre')
        self.assertTrue(file['account']['is_active'])
        self.assertTrue(file['account']['has_password'])
        self.assertIn('Mbour', file['account']['territory_path'])

    def test_la_demande_d_origine_est_dans_le_dossier(self):
        application = self.detail(self.developer).json()['developer_file']['application']
        self.assertEqual(application['profession'], 'Maçon')
        self.assertEqual(application['motivation'], 'Je veux aider ma commune.')
        self.assertEqual(application['internal_note'], 'À suivre.')
        self.assertEqual(application['status_label'], 'Inscrite')

    def test_les_activites_inscrites_et_suivies_sont_listees(self):
        rows = self.detail(self.developer).json()['developer_file']['activities']
        by_title = {row['title']: row for row in rows}
        self.assertEqual(set(by_title), {'Atelier', 'Réunion'})
        self.assertEqual((by_title['Atelier']['attended'], by_title['Atelier']['registered_at'] is not None), (False, True))
        self.assertEqual((by_title['Réunion']['attended'], by_title['Réunion']['registered_at']), (True, None))
        self.assertEqual(by_title['Atelier']['program'], 'Lecture pour tous')

    def test_un_compte_sans_demande_a_un_dossier_vide_de_demande(self):
        file = self.detail(self.developer, self.founder.member).json()['developer_file']
        self.assertIsNone(file['application'])
        self.assertEqual(file['activities'], [])

    def test_personne_d_autre_ne_recoit_le_dossier(self):
        for user in (self.founder, self.manager):
            data = self.detail(user).json()
            self.assertIsNone(data['developer_file'], user.email)
        # Un coordonnateur d'un autre territoire ne voit même pas la fiche.
        self.assertEqual(self.detail(self.coordinator).status_code, 404)

    def test_le_dossier_n_est_pas_dans_les_listes(self):
        self.client.force_login(self.developer)
        rows = self.client.get('/api/members/', {'role': 'membre,coordonnateur,fondateur'}).json()['results']
        self.assertTrue(rows)
        self.assertTrue(all('developer_file' not in row for row in rows))

    def test_le_developpeur_ouvre_la_fiche_de_tous_les_comptes(self):
        self.client.force_login(self.developer)
        for member in Member.objects.all():
            response = self.client.get(f'/api/members/{member.public_id}/')
            self.assertEqual(response.status_code, 200, member.user.email)
            self.assertIsNotNone(response.json()['developer_file'])
