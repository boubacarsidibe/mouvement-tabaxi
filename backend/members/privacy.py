"""Qui voit les coordonnées d'un membre.

Un coordonnateur contacte les membres simples de sa zone : leur courriel, téléphone et adresse lui sont
montrés. Ceux des autres coordonnateurs et des fondateurs ne le sont qu'aux fondateurs, aux gestionnaires et
au développeur, et à la personne elle-même. L'écran ne les affiche pas non plus : le serveur ne les envoie pas.
"""

from accounts.models import User


def can_see_contact(viewer, member):
    if member.user.role == User.Role.MEMBRE:
        return True
    return viewer.sees_all_adhesions or viewer.pk == member.user_id
