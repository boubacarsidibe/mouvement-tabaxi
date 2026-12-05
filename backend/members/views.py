from django.contrib.auth import login
from django.db import transaction
from django.http import FileResponse, Http404
from rest_framework import generics, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsBureau
from accounts.permissions import IsAccountManager, IsDeveloperAccount
from accounts.serializers import UserSerializer
from audit.exports import export_list
from audit.models import AuditEntry
from audit.services import person_name, record

from .filters import describe_filters, filter_members, order_members, read_roles, scoped_members, visible_params
from .erasure import ErasureRefused, erase_account
from .managers import ManagerRefused, set_manager
from .privacy import can_see_contact
from .registration import LinkProblem, check_link, complete_registration
from .serializers import (
    CoordinatorEditSerializer,
    ErasureSerializer,
    ManagerSerializer,
    MemberDetailSerializer,
    MemberListSerializer,
    MemberProfileSerializer,
    RegistrationLinkSerializer,
    RegistrationSerializer,
    StatusChangeSerializer,
)
from .status import (
    EDIT_REFUSED,
    StatusChangeRefused,
    can_change_status,
    can_edit_coordinator,
    change_status,
    refusal_detail,
)


def link_problem_response(problem):
    return Response({'detail': problem.detail, 'code': problem.code}, status=problem.status)


class RegistrationCheckView(APIView):
    """Vérifie le lien personnel avant d'afficher le formulaire de finalisation.

    Le jeton voyage dans le corps de la requête, jamais dans l'adresse, pour ne pas
    apparaître dans les journaux des serveurs.
    """

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'registration'

    def post(self, request):
        try:
            link = check_link(str(request.data.get('token', '')))
        except LinkProblem as problem:
            return link_problem_response(problem)
        return Response(RegistrationLinkSerializer(link).data)


class RegistrationView(APIView):
    """Finalise l'inscription : crée le compte membre et ouvre sa session."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'registration'

    def post(self, request):
        token = str(request.data.get('token', ''))
        try:
            link = check_link(token)
        except LinkProblem as problem:
            return link_problem_response(problem)
        serializer = RegistrationSerializer(data=request.data, context={'application': link.application})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user = complete_registration(
                token,
                password=data['password'],
                address=data['address'],
                phone=data['phone'],
                photo=data['photo'],
                rules_accepted=data['accept_rules'],
            )
        except LinkProblem as problem:
            return link_problem_response(problem)
        login(request, user)
        return Response(
            {'user': UserSerializer(user).data, 'member_number': user.member.number},
            status=status.HTTP_201_CREATED,
        )


class MyPhotoView(APIView):
    """Photo de profil de la personne connectée : affichage (GET) et retrait (DELETE)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        member = getattr(request.user, 'member', None)
        if member is None or not member.photo:
            raise Http404
        response = FileResponse(member.photo.open('rb'), content_type='image/jpeg')
        response['Cache-Control'] = 'private, max-age=300'
        return response

    def delete(self, request):
        """Retire la photo de profil : le fichier est effacé, la carte s'affiche sans photo."""
        member = getattr(request.user, 'member', None)
        if member is None:
            raise Http404
        if member.photo:
            name = member.photo.name
            member.photo = ''
            member.save(update_fields=['photo'])
            member.photo.storage.delete(name)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyProfileView(generics.RetrieveUpdateAPIView):
    """Profil et données de carte du membre connecté (GET), modification de ses coordonnées (PATCH)."""

    permission_classes = [IsAuthenticated]
    serializer_class = MemberProfileSerializer
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_object(self):
        member = getattr(self.request.user, 'member', None)
        if member is None:
            raise Http404
        return member


class MemberPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class MemberListView(generics.ListAPIView):
    """Base des membres (ou des coordonnateurs) pour le bureau, limitée au territoire de la personne connectée.

    Filtres, voir ``members.filters`` : ``role``, ``status``, ``territory``, ``joined_from``,
    ``joined_to``, ``search`` et ``ordering`` (``name``, ``place`` ou ``date``, précédé de ``-``
    pour l'ordre inverse ; les plus récents d'abord par défaut).
    """

    permission_classes = [IsBureau]
    serializer_class = MemberListSerializer
    pagination_class = MemberPagination

    def get_queryset(self):
        params = visible_params(self.request)
        queryset = filter_members(scoped_members(self.request.user), params)
        return order_members(queryset, params)


class MemberExportView(APIView):
    """Export Excel de la liste affichée : mêmes filtres, même périmètre, même ordre ; noté dans le journal.

    Le fichier reprend les colonnes de la liste et le courriel. L'adresse et le téléphone ne sont pas exportés.
    """

    permission_classes = [IsBureau]

    def get(self, request):
        params = visible_params(request)
        members = order_members(filter_members(scoped_members(request.user), params), params)
        is_members_base = User.Role.MEMBRE in read_roles(params)
        date_header = "Date d'adhésion" if is_members_base else "Date d'entrée"
        rows = (
            (
                member.number,
                member.user.last_name,
                member.user.first_name,
                member.user.email if can_see_contact(request.user, member) else '',
                member.user.get_role_display(),
                member.user.territory.name if member.user.territory else 'Tous les territoires',
                member.joined_on,
                member.get_status_display(),
            )
            for member in members
        )
        return export_list(
            request,
            base_name='membres' if is_members_base else 'coordonnateurs',
            subject='Base des membres' if is_members_base else 'Base des coordonnateurs',
            headers=["N° d'adhérent", 'Nom', 'Prénom', 'Courriel', 'Fonction', 'Localité', date_header, 'Statut'],
            rows=rows,
            filters=describe_filters(params),
        )


class MemberDetailView(generics.RetrieveAPIView):
    """Fiche d'un membre (GET) ; modification de la fiche d'un coordonnateur par le bureau (PATCH).

    Hors du périmètre de la personne connectée : 404. Les coordonnateurs et fondateurs sont visibles de
    tout le bureau, où qu'ils soient. La modification change le nom, le territoire, le téléphone et l'adresse
    d'un coordonnateur, jamais sa propre fiche (profil) ni son rôle, son courriel ou son statut.
    """

    permission_classes = [IsBureau]
    lookup_field = 'public_id'
    lookup_url_kwarg = 'pk'
    serializer_class = MemberDetailSerializer

    def get_queryset(self):
        return scoped_members(self.request.user)

    def patch(self, request, pk):
        member = self.get_object()
        if not can_edit_coordinator(request.user, member):
            return Response({'detail': EDIT_REFUSED}, status=status.HTTP_403_FORBIDDEN)
        # Un coordonnateur ne lit pas le téléphone ni l'adresse d'un autre membre du bureau : il ne les modifie pas non plus.
        hidden = [name for name in ('phone', 'address') if name in request.data and not can_see_contact(request.user, member)]
        if hidden:
            return Response(
                {name: ['Seuls les fondateurs et les gestionnaires modifient cette information.'] for name in hidden},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = CoordinatorEditSerializer(member, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            changes = serializer.changed_fields()
            serializer.save()
            if changes:
                record(
                    AuditEntry.Action.MEMBER_UPDATED,
                    actor=request.user,
                    subject=person_name(member.user),
                    number=member.number,
                    role_label=member.user.get_role_display(),
                    changes=changes,
                )
        member = scoped_members(request.user).get(pk=member.pk)
        return Response(MemberDetailSerializer(member, context={'request': request}).data)


class MemberEraseView(APIView):
    """Suppression définitive des données personnelles d'un compte, avec motif. Gestionnaires seulement.

    L'historique reste, mais sans la personne (voir ``members.erasure``). Hors du périmètre : 404.
    """

    permission_classes = [IsAccountManager]

    def post(self, request, pk):
        member = generics.get_object_or_404(scoped_members(request.user), public_id=pk)
        serializer = ErasureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            erase_account(member, by=request.user, reason=serializer.validated_data['reason'])
        except ErasureRefused as refusal:
            return Response({'detail': refusal.detail, 'code': refusal.code}, status=status.HTTP_403_FORBIDDEN)
        member = scoped_members(request.user).get(pk=member.pk)
        return Response(MemberDetailSerializer(member, context={'request': request}).data)


class MemberManagerView(APIView):
    """Le développeur donne ou retire la marque « gestionnaire des adhésions » à un coordonnateur ou un fondateur."""

    permission_classes = [IsDeveloperAccount]

    def post(self, request, pk):
        member = generics.get_object_or_404(scoped_members(request.user), public_id=pk)
        serializer = ManagerSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            set_manager(member, serializer.validated_data['manager'], by=request.user)
        except ManagerRefused as refusal:
            return Response({'detail': refusal.detail, 'code': refusal.code}, status=status.HTTP_400_BAD_REQUEST)
        member = scoped_members(request.user).get(pk=member.pk)
        return Response(MemberDetailSerializer(member, context={'request': request}).data)


class MemberPhotoView(APIView):
    """Photo d'un membre du périmètre, pour sa fiche."""

    permission_classes = [IsBureau]

    def get(self, request, pk):
        member = generics.get_object_or_404(scoped_members(request.user), public_id=pk)
        if not member.photo:
            raise Http404
        response = FileResponse(member.photo.open('rb'), content_type='image/jpeg')
        response['Cache-Control'] = 'private, max-age=300'
        return response


class MemberStatusView(APIView):
    """Rendre actif, suspendre ou radier un membre ; le compte suit, l'historique est conservé.

    Un fondateur le fait pour les membres simples et les coordonnateurs ; un coordonnateur,
    pour les membres simples de sa zone. Le compte d'un fondateur est refusé à tous (403).
    Hors de la zone : 404, comme pour la fiche.
    """

    permission_classes = [IsBureau]

    def post(self, request, pk):
        member = generics.get_object_or_404(scoped_members(request.user), public_id=pk)
        if member.user_id != request.user.pk and not can_change_status(request.user, member):
            return Response({'detail': refusal_detail(member)}, status=status.HTTP_403_FORBIDDEN)
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            member = change_status(
                member,
                serializer.validated_data['status'],
                by=request.user,
                reason=serializer.validated_data['reason'],
            )
        except StatusChangeRefused as refusal:
            return Response({'detail': refusal.detail, 'code': refusal.code}, status=status.HTTP_409_CONFLICT)
        member = scoped_members(request.user).get(pk=member.pk)
        return Response(MemberDetailSerializer(member, context={'request': request}).data)
