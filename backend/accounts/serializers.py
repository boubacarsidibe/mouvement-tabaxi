from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from django.utils.formats import date_format
from rest_framework import serializers

from applications.models import Application
from audit.services import person_name
from territories.models import Territory
from territories.serializers import TerritorySummarySerializer

from .models import User
from .pending import pending_link


class UserSerializer(serializers.ModelSerializer):
    """Utilisateur connecté, tel que le frontend en a besoin pour choisir l'interface."""

    role_label = serializers.CharField(source='get_role_display', read_only=True)
    is_bureau = serializers.BooleanField(read_only=True)
    territory = TerritorySummarySerializer(read_only=True)

    class Meta:
        model = User
        fields = ('id', 'email', 'first_name', 'last_name', 'role', 'role_label', 'is_bureau', 'is_developer', 'is_manager', 'territory')
        read_only_fields = fields


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(label='courriel')
    password = serializers.CharField(label='mot de passe', trim_whitespace=False, style={'input_type': 'password'})
    remember = serializers.BooleanField(
        label='rester connecté',
        default=False,
        help_text='Sans cette case, la session se ferme à la fermeture du navigateur.',
    )


PASSWORDS_DIFFER = 'Les deux mots de passe ne correspondent pas.'


def check_new_password(password, confirmation, user, field='password', confirm_field='password_confirm'):
    """Règles d'un nouveau mot de passe : confirmation identique et règles de sécurité de Django."""
    if password != confirmation:
        raise serializers.ValidationError({confirm_field: [PASSWORDS_DIFFER]})
    try:
        validate_password(password, user=user)
    except DjangoValidationError as error:
        raise serializers.ValidationError({field: error.messages})


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(label='courriel')


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField(label='jeton')


class PasswordResetSerializer(TokenSerializer):
    password = serializers.CharField(label='nouveau mot de passe', trim_whitespace=False)
    password_confirm = serializers.CharField(label='confirmation', trim_whitespace=False)

    def validate(self, data):
        check_new_password(data['password'], data['password_confirm'], self.context['user'])
        return data


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(label='mot de passe actuel', trim_whitespace=False)
    new_password = serializers.CharField(label='nouveau mot de passe', trim_whitespace=False)
    new_password_confirm = serializers.CharField(label='confirmation', trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context['user'].check_password(value):
            raise serializers.ValidationError('Le mot de passe actuel est incorrect.')
        return value

    def validate(self, data):
        check_new_password(
            data['new_password'], data['new_password_confirm'], self.context['user'],
            field='new_password', confirm_field='new_password_confirm',
        )
        return data


class InvitationSerializer(serializers.Serializer):
    """Invitation au bureau : courriel, nom, fonction et territoire."""

    BUREAU_ROLES = [(User.Role.COORDONNATEUR, 'Coordonnateur'), (User.Role.FONDATEUR, 'Membre fondateur')]

    email = serializers.EmailField(label='courriel')
    first_name = serializers.CharField(label='prénom', max_length=150)
    last_name = serializers.CharField(label='nom', max_length=150)
    role = serializers.ChoiceField(label='fonction', choices=BUREAU_ROLES)
    territory = serializers.PrimaryKeyRelatedField(
        label='territoire',
        queryset=Territory.objects.filter(is_active=True),
        required=False,
        allow_null=True,
        default=None,
        error_messages={
            'does_not_exist': 'Choisissez un territoire dans la liste.',
            'incorrect_type': 'Choisissez un territoire dans la liste.',
        },
    )

    # Renvoyer l'invitation d'un compte resté en attente, avec les informations du formulaire.
    resend = serializers.BooleanField(required=False, default=False)
    # Nommer au bureau un membre qui a déjà un compte, sans nouvelle invitation.
    promote = serializers.BooleanField(required=False, default=False)

    #: Compte en attente dont l'invitation est renvoyée (resend), une fois validé.
    pending_user = None
    #: Membre nommé au bureau (promote), une fois validé.
    promoted_user = None
    #: Le courriel est refusé parce qu'une invitation attend déjà une réponse : le formulaire propose le renvoi.
    invitation_pending = False
    #: Le courriel est celui d'un membre actif : le formulaire propose de le nommer.
    account_promotable = None

    def validate_email(self, value):
        return value.strip()

    def validate(self, data):
        # Tous les problèmes à la fois : le courriel et le territoire ne se découvrent pas l'un après l'autre.
        errors = {}
        problem = self.email_problem(data['email'], data['resend'], data['promote'])
        if problem:
            errors['email'] = [problem]
        if data['role'] == User.Role.COORDONNATEUR and data.get('territory') is None:
            errors['territory'] = ['Un coordonnateur doit être rattaché à un territoire.']
        if errors:
            raise serializers.ValidationError(errors)
        return data

    def email_problem(self, email, resend, promote):
        user = User.objects.select_related('territory').filter(email__iexact=email).first()
        if user is not None:
            link = pending_link(user)
            if link is None:
                if not can_be_promoted(user):
                    return existing_account_message(user)
                # Gardé même pendant la nomination : si le territoire manque, le bouton reste proposé.
                self.account_promotable = user
                if promote:
                    self.promoted_user = user
                    return None
                return existing_account_message(user)
            if resend:
                self.pending_user = user
                return None
            self.invitation_pending = True
            return pending_invitation_message(user, link)
        if Application.objects.filter(email__iexact=email, status__in=Application.IN_PROGRESS).exists():
            return "Une demande d'adhésion est en cours pour ce courriel : examinez-la avant d'inviter cette personne."
        return None


def day(moment):
    """« 12 novembre », à l'heure de Dakar."""
    return date_format(timezone.localtime(moment), 'j F')


def pending_invitation_message(user, link):
    validity = f'expirée le {day(link.expires_at)}' if link.is_expired else f"valable jusqu'au {day(link.expires_at)}"
    return (
        f'{person_name(user)} a reçu une invitation le {day(link.created_at)} ({validity}) '
        "et ne l'a pas encore acceptée."
    )


def can_be_promoted(user):
    """Seul un membre simple actif est nommé au bureau depuis le formulaire d'invitation."""
    return user.is_active and user.role == User.Role.MEMBRE and not user.is_developer and not user.is_manager


def existing_account_message(user):
    who = f'{person_name(user)}, {user.get_role_display()}'
    if user.territory is not None:
        who += f' ({user.territory.name})'
    if can_be_promoted(user):
        return f"Cette adresse est celle d'un compte existant : {who}. Cette personne peut être nommée au bureau sans nouvelle invitation."
    kind = 'compte existant' if user.is_active else 'compte suspendu'
    return f"Cette adresse est celle d'un {kind} : {who}. L'invitation sert aux personnes qui n'ont pas encore de compte."


class InvitationDetailSerializer(serializers.ModelSerializer):
    """Ce que la page d'invitation affiche avant que la personne choisisse son mot de passe."""

    role_label = serializers.CharField(source='get_role_display', read_only=True)
    territory_name = serializers.CharField(source='territory.name', read_only=True, default=None)

    class Meta:
        model = User
        fields = ('email', 'first_name', 'last_name', 'role', 'role_label', 'territory', 'territory_name')
        read_only_fields = fields
