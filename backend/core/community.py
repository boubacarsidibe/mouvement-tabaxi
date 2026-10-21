"""Lien du groupe WhatsApp du mouvement, réglé par le développeur et montré à tout le monde, connecté ou non.

Le lien n'est pas écrit dans le code mais dans un réglage de la plateforme : le développeur le change sans
redéploiement. Seuls les liens d'invitation de groupe WhatsApp sont acceptés, pour qu'une adresse quelconque ne
puisse pas être présentée au public comme celle du groupe.
"""

import re

from .models import SiteSetting

WHATSAPP_KEY = 'whatsapp_group_url'
WHATSAPP_LINK = re.compile(r'^https://chat\.whatsapp\.com/[A-Za-z0-9_-]{10,64}(\?[A-Za-z0-9=&_%.-]{0,200})?$')
INVALID_LINK = "Saisissez le lien d'invitation du groupe, de la forme https://chat.whatsapp.com/… ."


def whatsapp_url():
    """Lien du groupe, ou None tant qu'aucun n'est réglé."""
    value = SiteSetting.objects.filter(key=WHATSAPP_KEY).values_list('value', flat=True).first()
    return value or None


def set_whatsapp_url(url):
    """Règle le lien (chaîne vide : le retire). Renvoie le lien enregistré ou None."""
    url = (url or '').strip()
    if url == '':
        SiteSetting.objects.filter(key=WHATSAPP_KEY).delete()
        return None
    SiteSetting.objects.update_or_create(key=WHATSAPP_KEY, defaults={'value': url})
    return url
