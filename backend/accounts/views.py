from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from audit.services import person_name
from core.mail import EmailNotSent

from . import invitations, lockout, password_reset, pending
from .models import User
from .permissions import IsDeveloperAccount, IsFounder, IsFounderOrDeveloper
from .serializers import (
    ForgotPasswordSerializer,
    InvitationDetailSerializer,
    InvitationSerializer,
    LoginSerializer,
    PasswordChangeSerializer,
    PasswordResetSerializer,
    TokenSerializer,
    UserSerializer,
)

INVALID_CREDENTIALS = 'Courriel ou mot de passe incorrect.'
INACTIVE_ACCOUNT = (
    'Ce compte est suspendu ou radié : la connexion est impossible. Contactez le bureau du mouvement.'
)
SUSPENDED_ACCOUNT = (
    'Votre compte est suspendu : la connexion est impossible pour le moment. Contactez le bureau du mouvement.'
)
STRUCK_OFF_ACCOUNT = (
    "Vous avez été radié du mouvement : la connexion n'est plus possible. "
    "Contactez le bureau du mouvement si vous pensez qu'il s'agit d'une erreur."
)


def inactive_message(user):
    """Message adapté au statut du membre ; le message général si le compte n'a pas de dossier."""
    member = getattr(user, 'member', None)
    if member is not None and member.status == member.Status.SUSPENDU:
        return SUSPENDED_ACCOUNT
    if member is not None and member.status == member.Status.RADIE:
        return STRUCK_OFF_ACCOUNT
    return INACTIVE_ACCOUNT


class LoginView(APIView):
    """Connexion unique pour tous les rôles, par courriel et mot de passe."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        password = serializer.validated_data['password']
        ip = lockout.client_ip(request)

        # Le blocage est vérifié avant le mot de passe : pendant un blocage, même le bon
        # mot de passe est refusé, sinon les essais pourraient continuer.
        remaining = lockout.remaining_lock(email, ip)
        if remaining is not None:
            return Response(
                {'detail': lockout.lock_message(remaining), 'code': 'too_many_attempts'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={'Retry-After': str(max(1, int(remaining.total_seconds())))},
            )

        user = authenticate(request, email=email, password=password)
        if user is None:
            # Un compte désactivé n'est signalé qu'à la personne qui connaît son mot de passe.
            inactive = User.objects.filter(email__iexact=email, is_active=False).first()
            if inactive is not None and inactive.check_password(password):
                return Response(
                    {'detail': inactive_message(inactive), 'code': 'inactive_account'}, status=status.HTTP_403_FORBIDDEN
                )
            lockout.record_failure(email, ip)
            return Response(
                {'detail': INVALID_CREDENTIALS, 'code': 'invalid_credentials'}, status=status.HTTP_400_BAD_REQUEST
            )

        lockout.clear_failures(email)
        login(request, user)
        if not serializer.validated_data['remember']:
            request.session.set_expiry(0)  # session fermée avec le navigateur
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    """Déconnexion ; sans effet si personne n'est connecté."""

    permission_classes = [AllowAny]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(ensure_csrf_cookie, name='dispatch')
class MeView(APIView):
    """Utilisateur connecté. Dépose aussi le cookie anti-CSRF dont le frontend a besoin."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class ForgotPasswordView(APIView):
    """Demande d'un lien de réinitialisation. Même réponse que le compte existe ou non."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        password_reset.request_reset(serializer.validated_data['email'])
        return Response({'detail': password_reset.REQUEST_ACKNOWLEDGED}, status=status.HTTP_202_ACCEPTED)


class PasswordResetCheckView(APIView):
    """Vérifie un lien de réinitialisation avant d'afficher le formulaire."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = TokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            link = password_reset.check_reset_link(serializer.validated_data['token'])
        except password_reset.LinkProblem as problem:
            return problem.response()
        return Response({'valid': True, 'expires_at': link.expires_at})


class PasswordResetView(APIView):
    """Enregistre le nouveau mot de passe choisi depuis le lien."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        token_serializer = TokenSerializer(data=request.data)
        token_serializer.is_valid(raise_exception=True)
        token = token_serializer.validated_data['token']
        try:
            link = password_reset.check_reset_link(token)
            serializer = PasswordResetSerializer(data=request.data, context={'user': link.user})
            serializer.is_valid(raise_exception=True)
            password_reset.reset_password(token, serializer.validated_data['password'])
        except password_reset.LinkProblem as problem:
            return problem.response()
        return Response({'detail': 'Votre mot de passe a été modifié. Vous pouvez vous connecter.'})


class PasswordChangeView(APIView):
    """Changement du mot de passe par la personne connectée ; sa session reste ouverte."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={'user': request.user})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        update_session_auth_hash(request, request.user)
        return Response({'detail': 'Votre mot de passe a été mis à jour.'})


class InvitationCreateView(APIView):
    """Un fondateur invite une personne au bureau exécutif."""

    permission_classes = [IsFounderOrDeveloper]

    def post(self, request):
        serializer = InvitationSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            errors = dict(serializer.errors)
            if serializer.invitation_pending:
                errors['code'] = 'invitation_pending'
            elif serializer.account_promotable is not None:
                errors['code'] = 'account_promotable'
                errors['account'] = {'name': person_name(serializer.account_promotable)}
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)
        data = {key: value for key, value in serializer.validated_data.items() if key not in ('resend', 'promote')}
        resent = serializer.pending_user is not None or serializer.promoted_user is not None
        try:
            if serializer.promoted_user is not None:
                user = invitations.promote(
                    serializer.promoted_user, role=data['role'], territory=data['territory'], promoted_by=request.user
                )
            else:
                user = invitations.invite(invited_by=request.user, pending_user=serializer.pending_user, **data)
        except EmailNotSent:
            consequence = "rien n'a été modifié" if resent else "aucun compte n'a été créé"
            return Response(
                {
                    'detail': f"Le courriel d'invitation n'a pas pu être envoyé : {consequence}. "
                    'Réessayez dans quelques minutes.',
                    'code': 'email_not_sent',
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(
            InvitationDetailSerializer(user).data, status=status.HTTP_200_OK if resent else status.HTTP_201_CREATED
        )


class PendingInvitationsView(APIView):
    """Invitations au bureau que la personne n'a pas encore acceptées (développeur seul)."""

    permission_classes = [IsDeveloperAccount]

    def get(self, request):
        return Response([pending.describe(user, link) for user, link in pending.pending_invitations()])


class InvitationCancelView(APIView):
    """Annule une invitation en attente : le compte vide est supprimé, la personne peut être invitée de nouveau (développeur seul)."""

    permission_classes = [IsDeveloperAccount]

    def post(self, request, ref):
        try:
            pending.cancel_invitation(ref, by=request.user)
        except pending.CancelRefused as refusal:
            return Response({'detail': refusal.detail, 'code': refusal.code}, status=refusal.status)
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvitationCheckView(APIView):
    """Vérifie le lien d'invitation avant d'afficher le choix du mot de passe."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = TokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            link = invitations.check_invitation(serializer.validated_data['token'])
        except password_reset.LinkProblem as problem:
            return problem.response()
        return Response({**InvitationDetailSerializer(link.user).data, 'expires_at': link.expires_at})


class InvitationAcceptView(APIView):
    """La personne invitée choisit son mot de passe ; sa session s'ouvre sur l'interface du bureau."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        token_serializer = TokenSerializer(data=request.data)
        token_serializer.is_valid(raise_exception=True)
        token = token_serializer.validated_data['token']
        try:
            link = invitations.check_invitation(token)
            serializer = PasswordResetSerializer(data=request.data, context={'user': link.user})
            serializer.is_valid(raise_exception=True)
            user = invitations.accept_invitation(token, serializer.validated_data['password'])
        except password_reset.LinkProblem as problem:
            return problem.response()
        login(request, user)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
