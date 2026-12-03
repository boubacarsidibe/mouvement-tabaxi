"""Invitation au bureau exécutif : un fondateur invite un coordonnateur ou un fondateur.

Le compte est créé aussitôt, sans mot de passe utilisable ; la personne reçoit un lien
personnel (7 jours, une fois) pour choisir son mot de passe, puis arrive sur l'interface
du bureau. Si le courriel ne part pas, aucun compte n'est créé.

Un membre qui a déjà un compte n'est pas invité : il est nommé au bureau (promote) et
garde son mot de passe.
"""

from urllib.parse import urlencode

from django.conf import settings
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone

from audit.models import AuditEntry
from audit.services import person_name, record
from core.mail import send_email
from members.models import Member

from .models import InvitationLink, User
from .password_reset import LinkProblem

INVITATION_SUBJECT = 'Invitation au bureau exécutif du Mouvement TABAXI'
USED = 'Cette invitation a déjà servi. Connectez-vous avec votre courriel et votre mot de passe.'


def invitation_url(token):
    return f'{settings.FRONTEND_URL.rstrip("/")}/invitation?{urlencode({"jeton": token})}'


def invite(*, email, first_name, last_name, role, territory, invited_by, pending_user=None):
    """Crée le compte et envoie l'invitation (EmailNotSent si le courriel ne part pas : rien n'est créé).

    Avec pending_user (compte resté en attente), renvoie l'invitation : le compte reprend les informations
    du formulaire et les liens précédents cessent de marcher. Si le courriel ne part pas, rien ne change.
    """
    with transaction.atomic():
        if pending_user is None:
            user = User.objects.create_user(
                email,
                None,  # mot de passe inutilisable tant que l'invitation n'est pas acceptée
                first_name=first_name,
                last_name=last_name,
                role=role,
                territory=territory,
            )
        else:
            user = pending_user
            user.first_name, user.last_name, user.role, user.territory = first_name, last_name, role, territory
            user.save(update_fields=['first_name', 'last_name', 'role', 'territory'])
            now = timezone.now()
            user.invitations.filter(used_at__isnull=True, expires_at__gt=now).update(expires_at=now)
        link, token = InvitationLink.issue(user, invited_by)
        resent = {'resent': True} if pending_user is not None else {}
        record(
            AuditEntry.Action.INVITATION_SENT,
            actor=invited_by,
            subject=person_name(user),
            email=user.email,
            role=user.role,
            role_label=user.get_role_display(),
            territory=territory.name if territory else '',
            **resent,
        )
        body = render_to_string(
            'accounts/emails/invitation.txt',
            {'user': user, 'link': link, 'url': invitation_url(token), 'invited_by': invited_by},
        )
        send_email(to=user.email, subject=INVITATION_SUBJECT, body=body)
    return user


PROMOTION_SUBJECT = 'Vous rejoignez le bureau exécutif du Mouvement TABAXI'


def promote(user, *, role, territory, promoted_by):
    """Nomme au bureau un membre qui a déjà un compte : il garde son mot de passe, son numéro et son dossier.

    La personne en est informée par courriel (EmailNotSent si le courriel ne part pas : rien ne change).
    """
    with transaction.atomic():
        before_role, before_territory = user.get_role_display(), user.territory
        user.role, user.territory = role, territory
        user.save(update_fields=['role', 'territory'])
        member, _ = Member.objects.get_or_create(user=user)
        changes = [f'fonction ({before_role} → {user.get_role_display()})']
        if before_territory != territory:
            changes.append(f'territoire ({territory_name(before_territory)} → {territory_name(territory)})')
        record(
            AuditEntry.Action.MEMBER_UPDATED,
            actor=promoted_by,
            subject=person_name(user),
            number=member.number,
            role_label=user.get_role_display(),
            changes=changes,
        )
        body = render_to_string(
            'accounts/emails/promotion.txt',
            {'user': user, 'promoted_by': promoted_by, 'url': f'{settings.FRONTEND_URL.rstrip("/")}/connexion'},
        )
        send_email(to=user.email, subject=PROMOTION_SUBJECT, body=body)
    return user


def territory_name(territory):
    return territory.name if territory is not None else 'aucun'


def check_invitation(token):
    link = InvitationLink.find(token)
    if link is None or not link.user.is_active:
        raise LinkProblem('invalid_link', "Cette invitation n'est pas valide. Vérifiez que le lien est complet.", 404)
    if link.is_used or link.user.has_usable_password():
        raise LinkProblem('link_used', USED, 410)
    if link.is_expired:
        raise LinkProblem(
            'link_expired',
            'Cette invitation a expiré : elle était valable 7 jours. Demandez à un fondateur de vous inviter à nouveau.',
            410,
        )
    return link


def accept_invitation(token, password):
    """Enregistre le mot de passe choisi, consomme le lien et ouvre le dossier de membre (numéro, statut)."""
    with transaction.atomic():
        link = check_invitation(token)
        if not link.mark_used():
            raise LinkProblem('link_used', USED, 410)
        user = link.user
        user.set_password(password)
        user.save(update_fields=['password'])
        Member.objects.get_or_create(user=user)
    return user
