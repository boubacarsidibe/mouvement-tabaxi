from django.db import DatabaseError, connection
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsDeveloperAccount

from . import community


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    """Point de contrôle : l'API répond et la base de données est joignable."""
    try:
        connection.ensure_connection()
    except DatabaseError:
        return Response({'status': 'unavailable'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({'status': 'ready'})


class CommunityView(APIView):
    """Lien du groupe WhatsApp : public, il se montre aussi aux personnes qui ne sont pas connectées."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({'whatsapp_url': community.whatsapp_url()})


class WhatsAppLinkSerializer(serializers.Serializer):
    url = serializers.CharField(allow_blank=True, trim_whitespace=True, max_length=300)

    def validate_url(self, value):
        if value and not community.WHATSAPP_LINK.match(value):
            raise serializers.ValidationError(community.INVALID_LINK)
        return value


class WhatsAppLinkView(APIView):
    """Le développeur règle (ou retire) le lien du groupe WhatsApp."""

    permission_classes = [IsDeveloperAccount]

    def put(self, request):
        serializer = WhatsAppLinkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({'whatsapp_url': community.set_whatsapp_url(serializer.validated_data['url'])})
