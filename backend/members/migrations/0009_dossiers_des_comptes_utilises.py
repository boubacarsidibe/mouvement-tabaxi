from django.db import migrations


def create_missing_files(apps, schema_editor):
    """Donne un dossier de membre aux comptes du bureau qui ont servi mais n'en ont pas.

    Des comptes invités ont accepté leur invitation avant que l'acceptation n'ouvre le dossier : ils
    fonctionnent mais n'apparaissaient dans aucune base. Les invitations jamais acceptées (mot de passe
    inutilisable) n'en reçoivent pas : leur dossier s'ouvre à l'acceptation. Aucune donnée chiffrée n'est
    écrite (adresse et téléphone vides).
    """
    User = apps.get_model('accounts', 'User')
    Member = apps.get_model('members', 'Member')
    users = (
        User.objects.filter(role__in=['coordonnateur', 'fondateur'], member__isnull=True)
        .exclude(password='')
        .exclude(password__startswith='!')
    )
    for user in users:
        member = Member.objects.create(user=user, joined_on=user.date_joined.date())
        number = f'TBX-{member.joined_on.year}-{member.pk:05d}'
        Member.objects.filter(pk=member.pk).update(number=number)


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0008_user_is_manager_alter_user_role'),
        ('members', '0008_identifiant_public_unique'),
    ]

    operations = [
        migrations.RunPython(create_missing_files, migrations.RunPython.noop),
    ]
