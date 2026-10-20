"""Dossier complet d'un compte, pour le développeur seul.

Le développeur a accès à tous les comptes : en plus de la fiche (coordonnées, photo, statut, historique), il voit
l'état du compte, la demande d'adhésion d'origine (profession, motivation, notes) et les activités auxquelles la
personne s'est inscrite ou a été présente. Personne d'autre ne reçoit ce bloc : le serveur l'envoie vide.
"""

from territories.serializers import territory_path


def developer_file(member):
    user = member.user
    application = member.application
    registrations = list(member.registrations.select_related('activity__program').order_by('-activity__starts_at'))
    attendances = list(member.attendances.select_related('activity__program'))
    present = {attendance.activity_id for attendance in attendances}

    activities = {}
    for registration in registrations:
        activity = registration.activity
        activities[activity.pk] = {
            'title': activity.title,
            'program': activity.program.name,
            'starts_at': activity.starts_at,
            'registered_at': registration.created_at,
            'attended': activity.pk in present,
        }
    for attendance in attendances:
        activity = attendance.activity
        activities.setdefault(
            activity.pk,
            {
                'title': activity.title,
                'program': activity.program.name,
                'starts_at': activity.starts_at,
                'registered_at': None,
                'attended': True,
            },
        )

    return {
        'account': {
            'is_active': user.is_active,
            'role': user.role,
            'role_label': user.get_role_display(),
            'is_manager': user.is_manager,
            'is_developer': user.is_developer,
            'territory_path': territory_path(user.territory) if user.territory else None,
            'date_joined': user.date_joined,
            'last_login': user.last_login,
            'has_password': user.has_usable_password(),
        },
        'rules_accepted_at': member.rules_accepted_at,
        'file_created_at': member.created_at,
        'application': None
        if application is None
        else {
            'reference': application.reference,
            'status_label': application.get_status_display(),
            'profession': application.profession,
            'motivation': application.motivation,
            'created_at': application.created_at,
            'consent_at': application.consent_at,
            'decided_at': application.decided_at,
            'rejection_reason': application.rejection_reason,
            'internal_note': application.internal_note,
        },
        'activities': sorted(activities.values(), key=lambda row: row['starts_at'], reverse=True),
    }
