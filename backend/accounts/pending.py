"""Invitations en attente : comptes invités au bureau qui n'ont jamais servi.

Un compte est « en attente » tant que la personne n'a pas accepté son invitation : il n'a pas de mot de
passe utilisable, ne s'est jamais connecté et n'a pas de dossier de membre. Un fondateur peut alors annuler
l'invitation, ce qui supprime ce compte vide (une erreur d'adresse, par exemple) ; la personne peut ensuite
être invitée de nouveau avec la bonne adresse. Un compte qui a servi une fois ne se supprime pas ici : il
passe par la fiche du membre (suspension, suppression avec motif).
"""

from django.db import transaction
from django.db.models import ProtectedError, Q

from audit.models import AuditEntry
from audit.services import person_name, record

from .models import InvitationLink, User, shown_author

REFERENCE_LENGTH = 24
UNKNOWN = "Cette invitation n'existe plus ou a déjà été acceptée."
PROTECTED = "Ce compte est lié à d'autres données : il ne peut pas être supprimé ici."


class CancelRefused(Exception):
    def __init__(self, code, detail, status=409):
        self.code = code
        self.detail = detail
        self.status = status
        super().__init__(detail)


def reference(link):
    """Identifiant non devinable de l'invitation, tiré de l'empreinte du jeton (jamais du jeton lui-même)."""
    return link.token_digest[:REFERENCE_LENGTH]


def pending_users():
    return User.objects.filter(
        last_login__isnull=True,
        member__isnull=True,
        invitations__isnull=False,
        password__startswith='!',  # mot de passe inutilisable : l'invitation n'a pas été acceptée
        role__in=(User.Role.COORDONNATEUR, User.Role.FONDATEUR),
        is_developer=False,
        is_manager=False,
    ).distinct()


def latest_link(user):
    return user.invitations.order_by('-created_at', '-pk').first()


def pending_link(user):
    """Dernière invitation d'un compte encore en attente ; None si le compte a déjà servi."""
    if not pending_users().filter(pk=user.pk).exists():
        return None
    link = latest_link(user)
    return None if link is None or link.is_used else link


def pending_invitations():
    """Une ligne par compte en attente, avec sa dernière invitation, les plus récentes d'abord."""
    rows = []
    for user in pending_users().select_related('territory'):
        link = latest_link(user)
        if link is not None and not link.is_used:
            rows.append((user, link))
    rows.sort(key=lambda row: row[1].created_at, reverse=True)
    return rows


def describe(user, link):
    inviter = shown_author(link.invited_by)
    return {
        'id': reference(link),
        'email': user.email,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'role': user.role,
        'role_label': user.get_role_display(),
        'territory': user.territory.name if user.territory else None,
        'invited_by': person_name(inviter) if inviter else None,
        'created_at': link.created_at,
        'expires_at': link.expires_at,
        'expired': link.is_expired,
    }


def cancel_invitation(ref, *, by):
    """Supprime le compte vide d'une invitation en attente, et l'inscrit au journal."""
    for user, link in pending_invitations():
        if reference(link) != ref:
            continue
        if user.pk == by.pk:
            raise CancelRefused('own_account', 'Vous ne pouvez pas annuler votre propre compte.', 403)
        try:
            with transaction.atomic():
                record(
                    AuditEntry.Action.INVITATION_CANCELLED,
                    actor=by,
                    subject=person_name(user),
                    email=user.email,
                    role_label=user.get_role_display(),
                )
                user.delete()
        except ProtectedError as error:
            raise CancelRefused('protected', PROTECTED) from error
        return
    raise CancelRefused('unknown_invitation', UNKNOWN, 404)
