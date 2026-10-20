from rest_framework.permissions import BasePermission

from .models import User


class IsFounder(BasePermission):
    """Réservé aux membres fondateurs (examen des demandes, gestion des territoires…)."""

    message = 'Seuls les membres fondateurs ont accès à cette fonction.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == User.Role.FONDATEUR)


class IsDeveloper(BasePermission):
    """Réservé au développeur de la plateforme (journal des actions), pas même aux fondateurs."""

    message = 'Le journal des actions est réservé au développeur de la plateforme.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_developer)


class IsDeveloperAccount(BasePermission):
    """Réservé au développeur : choix des gestionnaires des adhésions, invitations en attente."""

    message = 'Cette fonction est réservée au développeur de la plateforme.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_developer)


class IsAccountManager(BasePermission):
    """Réservé aux gestionnaires des adhésions et au développeur : décisions sur les demandes, statuts, suppressions."""

    message = 'Seuls les gestionnaires des adhésions ont accès à cette fonction.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.can_manage_accounts)


class IsFounderOrDeveloper(BasePermission):
    """Fondateurs et développeur : invitations au bureau."""

    message = 'Seuls les membres fondateurs ont accès à cette fonction.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (user.role == User.Role.FONDATEUR or user.is_developer))


class IsBureau(BasePermission):
    """Réservé au bureau exécutif : coordonnateurs et fondateurs.

    Ce que chacun voit ensuite dépend de son territoire (territories.scope).
    """

    message = 'Cette fonction est réservée au bureau exécutif.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_bureau)
