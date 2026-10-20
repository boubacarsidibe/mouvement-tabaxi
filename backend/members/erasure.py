"""Effacement définitif des données personnelles d'un compte.

Les historiques (statuts, présences, inscriptions aux activités, journal) ne s'effacent pas : ils
restent, mais sans la personne. L'effacement garde donc la ligne du compte et du membre et en retire
tout ce qui permet de reconnaître quelqu'un :

- nom, prénom, courriel (remplacé par une adresse inutilisable propre au compte) et mot de passe ;
- adresse, téléphone et photo (le fichier est supprimé) ;
- la demande d'adhésion d'origine : identité, profession, motivation et notes ;
- les liens personnels en attente et les sessions ouvertes.

Le compte est désactivé et le membre passe à « Radié ». Le numéro de membre n'est jamais réutilisé.
Le journal garde le nom que la personne portait au moment des faits : il est immuable (core/append_only.py).
"""

from django.db import transaction

from accounts.models import User
from accounts.sessions import close_sessions
from audit.models import AuditEntry
from audit.services import person_name, record

from .models import Member

ERASED_FIRST_NAME = 'Compte'
ERASED_LAST_NAME = 'supprimé'


class ErasureRefused(Exception):
    def __init__(self, code, detail):
        self.code = code
        self.detail = detail
        super().__init__(detail)


GESTIONNAIRE_ONLY = 'Seuls les gestionnaires des adhésions suppriment un compte.'
SELF = 'Vous ne pouvez pas supprimer votre propre compte.'
PROTECTED = (
    "Le compte d'un membre fondateur ou d'un gestionnaire ne se supprime pas depuis la plateforme : "
    'le bureau le demande au développeur.'
)
ALREADY = 'Ce compte a déjà été supprimé.'


def is_erased(user):
    return user.email.endswith('@supprime.invalid')


def can_erase(actor, member):
    """Qui peut effacer ce compte (déjà pris dans le périmètre de ``actor``)."""
    if not actor.can_manage_accounts or member.user_id == actor.pk or is_erased(member.user):
        return False
    if member.user.role == User.Role.FONDATEUR or member.user.is_manager:
        return actor.is_developer
    return True


def refusal(actor, member):
    if not actor.can_manage_accounts:
        return GESTIONNAIRE_ONLY
    if member.user_id == actor.pk:
        return SELF
    if is_erased(member.user):
        return ALREADY
    return PROTECTED


def erase_account(member, *, by, reason):
    """Efface les données personnelles du membre et l'inscrit au journal. Renvoie le membre."""
    if not can_erase(by, member):
        raise ErasureRefused('erasure_refused', refusal(by, member))
    user = member.user
    with transaction.atomic():
        record(
            AuditEntry.Action.ACCOUNT_ERASED,
            actor=by,
            subject=person_name(user),
            number=member.number or '',
            role_label=user.get_role_display(),
            reason=reason,
        )
        close_sessions(user)
        user.reset_links.all().delete()
        user.invitations.all().delete()

        application = member.application
        if application is not None:
            application.first_name = ERASED_FIRST_NAME
            application.last_name = ERASED_LAST_NAME
            application.email = f'supprime-demande-{application.public_id}@supprime.invalid'
            application.profession = ''
            application.motivation = ''
            application.rejection_reason = ''
            application.internal_note = ''
            application.save()

        old_photo = member.photo.name if member.photo else None
        member.address = ''
        member.phone = ''
        member.photo = ''
        member.status = Member.Status.RADIE
        member.save()
        if old_photo:
            member.photo.storage.delete(old_photo)

        user.email = f'supprime-{member.public_id}@supprime.invalid'
        user.first_name = ERASED_FIRST_NAME
        user.last_name = ERASED_LAST_NAME
        user.set_unusable_password()
        user.is_active = False
        user.save()
    return member
