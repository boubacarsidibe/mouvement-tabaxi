"""Changement de statut d'un membre : actif, suspendu ou radié.

Un seul point d'entrée, ``change_status``, pour que le statut, l'accès au compte et
l'historique ne se contredisent jamais :

- suspendu ou radié : le compte est désactivé (plus de connexion) et ses sessions sont fermées ;
- actif : le compte est réactivé ;
- chaque changement ajoute une ligne à l'historique, qui n'est jamais modifié ni effacé ;
- rien n'est supprimé : le dossier, le numéro et les données restent.
"""

from django.db import transaction

from accounts.models import User
from accounts.sessions import close_sessions
from audit.models import AuditEntry
from audit.services import person_name, record

from .models import Member, MemberStatusChange


class StatusChangeRefused(Exception):
    """Le changement est refusé ; le message dit pourquoi, en français."""

    def __init__(self, code, detail):
        self.code = code
        self.detail = detail
        super().__init__(detail)


FOUNDER_PROTECTED = (
    "Le compte d'un membre fondateur ne peut être ni suspendu ni radié depuis la plateforme. "
    "Si c'est vraiment nécessaire, le bureau le demande au développeur."
)
MANAGERS_ONLY = 'Seuls les gestionnaires des adhésions changent le statut d’un compte.'
COORDINATOR_LIMIT = MANAGERS_ONLY  # ancien nom, gardé pour les importations existantes


def can_change_status(actor, member):
    """Qui peut changer le statut de ce membre, déjà pris dans le périmètre de ``actor``.

    Seuls les gestionnaires des adhésions (et le développeur) le font : pour les membres simples et les
    coordonnateurs. Les fondateurs, coordonnateurs et autres membres du bureau consultent seulement.
    Le compte d'un fondateur ou d'un autre gestionnaire ne se suspend ni ne se radie par un gestionnaire : seul le
    développeur le fait. Personne ne change son propre statut.
    """
    if member.user_id == actor.pk or not actor.can_manage_accounts:
        return False
    if member.user.role == User.Role.FONDATEUR or member.user.is_manager:
        return actor.is_developer
    return True


EDIT_REFUSED = (
    "Seules les fiches des coordonnateurs se modifient ici. Un membre simple ou un fondateur modifie "
    "ses informations depuis son profil."
)


def can_edit_coordinator(actor, member):
    """Qui peut modifier la fiche de ce coordonnateur, déjà pris dans le périmètre de ``actor``.

    Tout membre du bureau (coordonnateur ou fondateur) modifie la fiche d'un autre coordonnateur :
    nom, territoire, téléphone et adresse. Le rôle, le courriel et le statut ne changent pas par là.
    Chacun modifie sa propre fiche depuis son profil.
    """
    return actor.is_bureau and member.user_id != actor.pk and member.user.role == User.Role.COORDONNATEUR


def refusal_detail(member):
    """Message du refus (403) quand ``can_change_status`` répond non pour le compte d'un autre."""
    return FOUNDER_PROTECTED if member.user.role == User.Role.FONDATEUR else MANAGERS_ONLY


def change_status(member, new_status, *, by, reason=''):
    """Passe le membre au statut demandé. Lève ``StatusChangeRefused`` si c'est impossible.

    ``by`` est la personne qui agit ; ``None`` pour le développeur (``manage.py statut_compte``),
    noté « Système » au journal.
    """
    with transaction.atomic():
        member = Member.objects.select_for_update().select_related('user').get(pk=member.pk)
        if by is not None and member.user_id == by.pk:
            raise StatusChangeRefused('own_status', 'Vous ne pouvez pas changer votre propre statut.')
        if member.status == new_status:
            raise StatusChangeRefused(
                'same_status', f'Ce membre est déjà « {member.get_status_display()} » : rien à changer.'
            )
        previous = member.status
        MemberStatusChange.objects.create(
            member=member, from_status=previous, to_status=new_status, reason=reason.strip(), changed_by=by
        )
        member.status = new_status
        member.save(update_fields=['status', 'updated_at'])
        record(
            AuditEntry.Action.STATUS_CHANGED,
            actor=by,
            subject=person_name(member.user),
            number=member.number,
            from_status=previous,
            to_status=new_status,
            from_label=Member.Status(previous).label,
            to_label=Member.Status(new_status).label,
            reason=reason.strip(),
        )
        user = member.user
        user.is_active = new_status == Member.Status.ACTIF
        user.save(update_fields=['is_active'])
        if not user.is_active:
            close_sessions(user)
    return member
