from django.db import IntegrityError
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import shown_author
from accounts.permissions import IsAccountManager, IsBureau
from territories.scope import scope_queryset
from audit.exports import export_list
from core.mail import EmailNotSent

from . import services
from .filters import describe_filters, filter_applications
from .models import Application
from .serializers import (
    ALREADY_IN_PROGRESS,
    AcceptSerializer,
    ApplicationSerializer,
    ApplicationSubmitSerializer,
    RejectSerializer,
)


class ApplicationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


def founders_queryset():
    return Application.objects.select_related('territory__parent__parent', 'decided_by')


def readable_applications(user):
    """Demandes que la personne connectée peut consulter : toutes pour qui voit tout, sinon celles de sa zone."""
    return scope_queryset(founders_queryset(), user, 'territory', adhesions=True)


class ApplicationListCreateView(generics.ListCreateAPIView):
    """Dépôt public d'une demande (POST) ; liste des demandes pour les fondateurs (GET).

    Filtres de la liste : ``status`` (un des statuts) et ``search`` (nom, prénom,
    courriel ou référence).
    """

    pagination_class = ApplicationPagination
    throttle_scope = 'adhesion'

    def get_permissions(self):
        if self.request.method == 'POST':
            return [AllowAny()]
        return [IsBureau()]

    def get_throttles(self):
        if self.request.method == 'POST':
            return [ScopedRateThrottle()]
        return []

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ApplicationSubmitSerializer
        return ApplicationSerializer

    def get_queryset(self):
        return filter_applications(readable_applications(self.request.user), self.request.query_params)

    def perform_create(self, serializer):
        try:
            serializer.save()
        except IntegrityError:
            # Deux envois simultanés avec le même courriel : la base garde le premier.
            raise ValidationError({'email': [ALREADY_IN_PROGRESS]})


class ApplicationExportView(APIView):
    """Export Excel de la liste des demandes affichée (mêmes filtres), noté dans le journal.

    La motivation et les notes, données sensibles, ne sont pas exportées.
    """

    permission_classes = [IsBureau]

    def get(self, request):
        params = request.query_params
        applications = filter_applications(readable_applications(request.user), params)
        rows = (
            (
                application.reference,
                application.last_name,
                application.first_name,
                application.email,
                application.territory.name,
                application.profession,
                application.get_status_display(),
                application.created_at,
                application.decided_at,
                (application.decided_by.get_full_name().strip() or application.decided_by.email)
                if shown_author(application.decided_by)
                else None,
            )
            for application in applications
        )
        return export_list(
            request,
            base_name='demandes',
            subject="Demandes d'adhésion",
            headers=[
                'Référence', 'Nom', 'Prénom', 'Courriel', 'Localité souhaitée', 'Profession', 'Statut',
                'Date de la demande', 'Date de la décision', 'Décidée par',
            ],
            rows=rows,
            filters=describe_filters(params),
        )


class ApplicationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsBureau]
    lookup_field = 'public_id'
    lookup_url_kwarg = 'pk'
    serializer_class = ApplicationSerializer

    def get_queryset(self):
        return readable_applications(self.request.user)


class DecisionView(APIView):
    """Base des décisions : la demande doit attendre, et le courriel doit partir. Gestionnaires seulement."""

    permission_classes = [IsAccountManager]
    email_not_sent_detail = (
        "Le courriel n'a pas pu être envoyé : la décision n'est pas enregistrée et la demande "
        'reste « À examiner ». Réessayez dans quelques minutes.'
    )

    def get_application(self, pk):
        return generics.get_object_or_404(Application, public_id=pk)

    def respond(self, decide):
        try:
            application = decide()
        except services.AlreadyDecided as error:
            return Response({'detail': str(error), 'code': 'already_decided'}, status=status.HTTP_409_CONFLICT)
        except services.ResendTooSoon as error:
            return Response({'detail': str(error), 'code': 'resend_too_soon'}, status=status.HTTP_409_CONFLICT)
        except services.NotAccepted as error:
            return Response({'detail': str(error), 'code': 'not_accepted'}, status=status.HTTP_409_CONFLICT)
        except EmailNotSent:
            return Response(
                {
                    'detail': self.email_not_sent_detail,
                    'code': 'email_not_sent',
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(
            ApplicationSerializer(founders_queryset().get(pk=application.pk), context={'request': self.request}).data
        )


class AcceptView(DecisionView):
    """Acceptation d'une demande : envoi du lien personnel d'inscription."""

    def post(self, request, pk):
        application = self.get_application(pk)
        serializer = AcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self.respond(
            lambda: services.accept(application, by=request.user, note=serializer.validated_data['internal_note'])
        )


class RejectView(DecisionView):
    """Refus d'une demande, avec un motif écrit envoyé à la personne."""

    def post(self, request, pk):
        application = self.get_application(pk)
        serializer = RejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self.respond(
            lambda: services.reject(
                application,
                by=request.user,
                reason=serializer.validated_data['reason'],
                note=serializer.validated_data['internal_note'],
            )
        )


class ResendLinkView(DecisionView):
    """Nouveau lien personnel d'inscription pour une demande acceptée (lien expiré ou perdu)."""

    email_not_sent_detail = (
        "Le courriel n'a pas pu être envoyé : aucun nouveau lien n'a été créé. Réessayez dans quelques minutes."
    )

    def post(self, request, pk):
        application = self.get_application(pk)
        return self.respond(lambda: services.resend_link(application, by=request.user))
