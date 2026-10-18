"""Donner ou retirer la marque « développeur » à un compte, hors de la plateforme.

Le compte développeur est le seul à voir le journal des actions, et ses propres actions n'y
figurent pas (ni ailleurs sur la plateforme : décisions, historique des statuts). La plateforme
ne permet à personne de donner cette marque, pas même à un fondateur.
"""

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User


class Command(BaseCommand):
    help = 'Marque un compte comme celui du développeur de la plateforme (ou retire la marque avec --retirer).'

    def add_arguments(self, parser):
        parser.add_argument('email', help='Courriel du compte.')
        parser.add_argument('--retirer', action='store_true', help='Retire la marque « développeur ».')

    def handle(self, *args, email, retirer, **options):
        user = User.objects.filter(email__iexact=email.strip()).first()
        if user is None:
            raise CommandError(f'Aucun compte pour {email}.')
        user.is_developer = not retirer
        user.save(update_fields=['is_developer'])
        state = 'n’est plus' if retirer else 'est désormais'
        self.stdout.write(self.style.SUCCESS(f'{user.email} {state} le compte développeur.'))
