"""Décisions des fondateurs sur les demandes d'adhésion.

Une décision n'est enregistrée que si le courriel qui l'annonce est parti : en cas
d'échec de l'envoi, la transaction est annulée, la demande reste « À examiner » et
``EmailNotSent`` remonte jusqu'au fondateur.
"""

from urllib.parse import urlencode

from django.conf import settings
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone

from accounts.models import User
from audit.models import AuditEntry
from audit.services import record
from core.mail import send_email

from .models import Application, RegistrationLink

DECISION_SUBJECT = "Votre demande d'adhésion au Mouvement TABAXI"


class NotAccepted(Exception):
    """Le lien d'inscription ne se renvoie qu'à une demande « Acceptée » (pas encore inscrite)."""

    def __init__(self, application):
        self.application = application
        super().__init__(
            "Le lien d'inscription ne peut être renvoyé que pour une demande « Acceptée » "
            f'(statut actuel : {application.get_status_display()}).'
        )


class AlreadyDecided(Exception):
    """La demande n'est plus « À examiner » : une décision a déjà été prise."""

    def __init__(self, application):
        self.application = application
        super().__init__(f'Cette demande a déjà été traitée (statut : {application.get_status_display()}).')


class CannotAccept(Exception):
    """Une demande refusée ne peut pas être acceptée : la personne a déjà un compte ou une autre demande."""

    def __init__(self, code, detail):
        self.code = code
        super().__init__(detail)


def _lock_acceptable(application):
    """Verrouille la demande : « À examiner », ou « Rejetée » si un fondateur revient sur son refus.

    Après un refus, la personne a pu recevoir une invitation au bureau ou déposer une nouvelle
    demande : accepter l'ancienne lui enverrait un lien inutilisable ou ferait deux demandes en cours.
    """
    locked = Application.objects.select_for_update().get(pk=application.pk)
    if locked.status not in (Application.Status.A_EXAMINER, Application.Status.REJETEE):
        raise AlreadyDecided(locked)
    account = User.objects.filter(email__iexact=locked.email).first()
    if account is not None:
        raise CannotAccept(
            'account_exists',
            f'Un compte existe déjà pour {locked.email} ({account.get_role_display()}) : '
            "cette personne a déjà accès à la plateforme, il n'y a pas d'inscription à finaliser.",
        )
    other = (
        Application.objects.filter(email__iexact=locked.email, status__in=Application.IN_PROGRESS)
        .exclude(pk=locked.pk)
        .first()
    )
    if other is not None:
        raise CannotAccept(
            'other_application',
            f'Une autre demande est en cours pour ce courriel ({other.reference}, '
            f'{other.get_status_display()}) : examinez-la plutôt.',
        )
    return locked


def _lock_pending(application):
    """Verrouille la demande pour la durée de la décision et vérifie qu'elle attend encore."""
    locked = Application.objects.select_for_update().get(pk=application.pk)
    if locked.status != Application.Status.A_EXAMINER:
        raise AlreadyDecided(locked)
    return locked


def _record_decision(application, status, by, note):
    application.status = status
    application.decided_by = by
    application.decided_at = timezone.now()
    application.internal_note = note
    application.save()


def registration_url(token):
    """Adresse de la page de finalisation du frontend, avec le jeton du lien personnel."""
    return f'{settings.FRONTEND_URL.rstrip("/")}/finaliser?{urlencode({"jeton": token})}'


def _send_registration_link(application, *, resent=False, after_rejection=False):
    link, token = RegistrationLink.issue(application)
    body = render_to_string(
        'applications/emails/acceptance.txt',
        {
            'application': application,
            'link': link,
            'url': registration_url(token),
            'resent': resent,
            'after_rejection': after_rejection,
        },
    )
    send_email(to=application.email, subject=DECISION_SUBJECT, body=body)
    return link


def accept(application, *, by, note=''):
    """Accepte la demande et envoie le lien personnel d'inscription (7 jours, usage unique).

    Une demande refusée peut aussi être acceptée : le fondateur revient sur son refus, dont le
    motif reste dans le journal des actions. Si le courriel ne part pas, tout est annulé : pas de
    lien, et la demande garde son statut.
    """
    with transaction.atomic():
        application = _lock_acceptable(application)
        after_rejection = application.status == Application.Status.REJETEE
        if after_rejection:
            application.rejection_reason = ''
        _record_decision(application, Application.Status.ACCEPTEE, by, note)
        details = {'after_rejection': True} if after_rejection else {}
        record(
            AuditEntry.Action.APPLICATION_ACCEPTED,
            actor=by,
            subject=f'{application.first_name} {application.last_name}',
            reference=application.reference,
            territory=application.territory.name,
            **details,
        )
        _send_registration_link(application, after_rejection=after_rejection)
    return application


def resend_link(application, *, by):
    """Envoie un nouveau lien personnel à une personne acceptée qui n'a pas finalisé son inscription.

    Utile quand le lien a expiré ou que le courriel s'est perdu. Les liens précédents
    cessent de fonctionner : seul le dernier envoyé est valable. Si le courriel ne part
    pas, tout est annulé et les anciens liens restent tels quels.
    """
    with transaction.atomic():
        application = Application.objects.select_for_update().get(pk=application.pk)
        if application.status != Application.Status.ACCEPTEE:
            raise NotAccepted(application)
        now = timezone.now()
        RegistrationLink.objects.filter(application=application, used_at__isnull=True, expires_at__gt=now).update(
            expires_at=now
        )
        record(
            AuditEntry.Action.LINK_RESENT,
            actor=by,
            subject=f'{application.first_name} {application.last_name}',
            reference=application.reference,
            territory=application.territory.name,
        )
        _send_registration_link(application, resent=True)
    return application


def reject(application, *, by, reason, note=''):
    """Refuse la demande et envoie le motif à la personne."""
    with transaction.atomic():
        application = _lock_pending(application)
        application.rejection_reason = reason
        _record_decision(application, Application.Status.REJETEE, by, note)
        record(
            AuditEntry.Action.APPLICATION_REJECTED,
            actor=by,
            subject=f'{application.first_name} {application.last_name}',
            reference=application.reference,
            territory=application.territory.name,
            reason=reason,
        )
        body = render_to_string('applications/emails/rejection.txt', {'application': application})
        send_email(to=application.email, subject=DECISION_SUBJECT, body=body)
    return application
