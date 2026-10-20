"""Modification de la fiche d'un coordonnateur par un autre membre du bureau."""

from datetime import date

from django.core.cache import cache
from django.test import TestCase

from accounts.models import User
from audit.models import AuditEntry
from territories.models import Territory

from .models import Member

PASSWORD = 'un-mot-de-passe-long'
JSON = 'application/json'


class CoordinatorEditTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dakar = Territory.objects.get(name='Dakar', kind=Territory.Kind.REGION)
        cls.thies = Territory.objects.get(name='Thiès', kind=Territory.Kind.REGION)
        cls.pikine = Territory.objects.get(name='Pikine', kind=Territory.Kind.COMMUNE)

        def person(email, first, last, role, territory):
            user = User.objects.create_user(
                email, PASSWORD, first_name=first, last_name=last, role=role, territory=territory
            )
            Member.objects.create(user=user, joined_on=date(2026, 3, 12), address='1, rue du Marché')
            return user

        cls.founder = person('fondateur@example.org', 'Ibrahima', 'Sow', 'fondateur', None)
        cls.coord_dakar = person('dakar@example.org', 'Mamadou', 'Diop', 'coordonnateur', cls.dakar)
        cls.coord_thies = person('thies@example.org', 'Khady', 'Ba', 'coordonnateur', cls.thies)
        cls.awa = person('awa@example.org', 'Awa', 'Ndiaye', 'membre', cls.pikine)

    def setUp(self):
        cache.clear()

    def url(self, user):
        return f'/api/members/{user.member.public_id}/'

    def patch(self, actor, target, **data):
        self.client.force_login(actor)
        return self.client.patch(self.url(target), data, content_type=JSON)

    def test_un_coordonnateur_modifie_le_nom_d_un_autre_coordonnateur(self):
        response = self.patch(self.coord_dakar, self.coord_thies, first_name='Khadidja')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['first_name'], 'Khadidja')
        self.coord_thies.refresh_from_db()
        self.assertEqual(self.coord_thies.first_name, 'Khadidja')

    def test_un_coordonnateur_ne_modifie_pas_le_telephone_ni_l_adresse_qu_il_ne_peut_pas_lire(self):
        response = self.patch(self.coord_dakar, self.coord_thies, phone='+221 77 000 00 01', address='2, avenue Pompidou')
        self.assertEqual(response.status_code, 403)
        self.assertEqual(set(response.json()), {'phone', 'address'})
        self.coord_thies.member.refresh_from_db()
        self.assertEqual(self.coord_thies.member.phone, '')

    def test_un_fondateur_modifie_aussi_le_telephone_et_l_adresse(self):
        response = self.patch(self.founder, self.coord_thies, phone='+221 77 000 00 01', address='2, avenue Pompidou')
        self.assertEqual(response.status_code, 200, response.content)
        self.coord_thies.member.refresh_from_db()
        self.assertEqual(self.coord_thies.member.phone, '+221 77 000 00 01')
        self.assertEqual(self.coord_thies.member.address, '2, avenue Pompidou')

    def test_le_territoire_change_meme_hors_de_la_zone_du_coordonnateur(self):
        response = self.patch(self.coord_dakar, self.coord_thies, territory=self.dakar.pk)
        self.assertEqual(response.status_code, 200, response.content)
        self.coord_thies.refresh_from_db()
        self.assertEqual(self.coord_thies.territory_id, self.dakar.pk)

    def test_un_fondateur_modifie_un_coordonnateur(self):
        self.assertEqual(self.patch(self.founder, self.coord_dakar, last_name='Diouf').status_code, 200)

    def test_la_fiche_dit_qui_peut_la_modifier(self):
        self.client.force_login(self.coord_dakar)
        self.assertTrue(self.client.get(self.url(self.coord_thies)).json()['can_edit'])
        self.assertFalse(self.client.get(self.url(self.coord_dakar)).json()['can_edit'])
        self.assertFalse(self.client.get(self.url(self.founder)).json()['can_edit'])

    def test_on_ne_modifie_pas_sa_propre_fiche_ici(self):
        self.assertEqual(self.patch(self.coord_dakar, self.coord_dakar, first_name='Autre').status_code, 403)

    def test_la_fiche_d_un_fondateur_ne_se_modifie_pas(self):
        response = self.patch(self.coord_dakar, self.founder, first_name='Autre')
        self.assertEqual(response.status_code, 403)
        self.founder.refresh_from_db()
        self.assertEqual(self.founder.first_name, 'Ibrahima')

    def test_la_fiche_d_un_membre_simple_hors_zone_reste_introuvable(self):
        self.assertEqual(self.patch(self.coord_thies, self.awa, first_name='Autre').status_code, 404)

    def test_la_fiche_d_un_membre_simple_de_la_zone_ne_se_modifie_pas_ici(self):
        self.assertEqual(self.patch(self.coord_dakar, self.awa, first_name='Autre').status_code, 403)

    def test_un_membre_simple_ne_modifie_rien(self):
        self.assertEqual(self.patch(self.awa, self.coord_thies, first_name='Autre').status_code, 403)

    def test_ni_le_role_ni_le_courriel_ne_changent(self):
        response = self.patch(self.coord_dakar, self.coord_thies, role='fondateur', email='autre@example.org')
        self.assertEqual(response.status_code, 200)
        self.coord_thies.refresh_from_db()
        self.assertEqual((self.coord_thies.role, self.coord_thies.email), ('coordonnateur', 'thies@example.org'))

    def test_les_valeurs_invalides_sont_refusees(self):
        self.assertEqual(self.patch(self.coord_dakar, self.coord_thies, first_name='  ').status_code, 400)
        self.assertEqual(self.patch(self.founder, self.coord_thies, phone='abc').status_code, 400)
        self.assertEqual(self.patch(self.coord_dakar, self.coord_thies, territory=999999).status_code, 400)

    def test_un_territoire_inactif_est_refuse(self):
        Territory.objects.filter(pk=self.pikine.pk).update(is_active=False)
        self.assertEqual(self.patch(self.coord_dakar, self.coord_thies, territory=self.pikine.pk).status_code, 400)

    def test_la_modification_est_inscrite_au_journal(self):
        self.patch(self.coord_dakar, self.coord_thies, first_name='Khadidja', territory=self.dakar.pk)
        entry = AuditEntry.objects.get(action=AuditEntry.Action.MEMBER_UPDATED)
        self.assertEqual(entry.actor, self.coord_dakar)
        self.assertEqual(entry.subject, 'Khadidja Ba')
        self.assertEqual(entry.details['changes'], ['prénom', 'territoire'])

    def test_rien_n_est_journalise_sans_changement(self):
        self.patch(self.coord_dakar, self.coord_thies, first_name='Khady')
        self.assertFalse(AuditEntry.objects.filter(action=AuditEntry.Action.MEMBER_UPDATED).exists())

    def test_une_modification_refusee_n_est_pas_journalisee(self):
        self.patch(self.coord_dakar, self.founder, first_name='Autre')
        self.assertFalse(AuditEntry.objects.filter(action=AuditEntry.Action.MEMBER_UPDATED).exists())

    def test_anonyme(self):
        response = self.client.patch(self.url(self.coord_thies), {'first_name': 'X'}, content_type=JSON)
        self.assertIn(response.status_code, (401, 403))
