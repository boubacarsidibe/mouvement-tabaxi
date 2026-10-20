"""Gestionnaires des adhésions : les comptes que le développeur charge de décider des demandes, de suspendre,
de radier et de supprimer des comptes.

Un gestionnaire reste coordonnateur ou fondateur : la marque s'ajoute à son rôle, elle ne le remplace pas.
Seuls les coordonnateurs et les fondateurs peuvent la recevoir, et seul le développeur la donne ou la retire.
"""

from django.db import transaction

from accounts.models import User
from audit.models import AuditEntry
from audit.services import person_name, record


class ManagerRefused(Exception):
    def __init__(self, code, detail):
        self.code = code
        self.detail = detail
        super().__init__(detail)


ELIGIBLE = 'Seuls les coordonnateurs et les membres fondateurs peuvent être gestionnaires des adhésions.'
INACTIVE = 'Ce compte est désactivé : rendez-le actif avant d’en faire un gestionnaire.'


def can_set_manager(actor, member):
    """Le développeur peut changer la marque d'un coordonnateur ou d'un fondateur."""
    return actor.is_developer and member.user_id != actor.pk and member.user.role in (
        User.Role.COORDONNATEUR,
        User.Role.FONDATEUR,
    )


def set_manager(member, manager, *, by):
    """Donne (``manager=True``) ou retire la marque ; sans effet, et sans ligne de journal, si elle est déjà ainsi."""
    user = member.user
    if not can_set_manager(by, member):
        raise ManagerRefused('manager_refused', ELIGIBLE)
    if manager and not user.is_active:
        raise ManagerRefused('inactive_account', INACTIVE)
    if user.is_manager == manager:
        return member
    with transaction.atomic():
        user.is_manager = manager
        user.save(update_fields=['is_manager'])
        record(
            AuditEntry.Action.MANAGER_CHANGED,
            actor=by,
            subject=person_name(user),
            role_label=user.get_role_display(),
            change='Devient gestionnaire des adhésions' if manager else 'N’est plus gestionnaire des adhésions',
        )
    return member
