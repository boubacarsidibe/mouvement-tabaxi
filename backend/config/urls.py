"""Routes du projet : administration Django et API REST sous /api/."""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from core.views import CommunityView, WhatsAppLinkView, health

api_patterns = [
    path('health/', health, name='health'),
    path('community/', CommunityView.as_view(), name='community'),
    path('community/whatsapp/', WhatsAppLinkView.as_view(), name='community-whatsapp'),
    path('auth/', include('accounts.urls')),
    path('territories/', include('territories.urls')),
    path('applications/', include('applications.urls')),
    path('audit/', include('audit.urls')),
    path('dashboard/', include('dashboard.urls')),
    path('', include('programs.urls')),
    path('', include('members.urls')),
]

urlpatterns = [
    path('api/', include(api_patterns)),
]

if settings.ADMIN_ENABLED:
    urlpatterns.append(path('admin/', admin.site.urls))
