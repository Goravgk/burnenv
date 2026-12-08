
from datetime import timedelta

from cryptography.fernet import Fernet, InvalidToken

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.utils import timezone

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Secret
from .serializers import (
    CreateSecretSerializer,
    BurnSecretSerializer,
)


def get_fernet() -> Fernet:
    """
    Return the configured Fernet encryption instance.

    Raises ImproperlyConfigured if the encryption key
    is missing or invalid.
    """

    key = settings.SECRET_ENCRYPTION_KEY

    if not key:
        raise ImproperlyConfigured(
            "SECRET_ENCRYPTION_KEY is not configured."
        )

    if isinstance(key, str):
        key = key.encode("utf-8")

    try:
        return Fernet(key)

    except (ValueError, TypeError) as exc:
        raise ImproperlyConfigured(
            "SECRET_ENCRYPTION_KEY is invalid. "
            "Provide a valid Fernet key."
        ) from exc



class CreateSecretView(APIView):
    """
    POST /api/secrets/

    Encrypt and store a new secret.
    """

    def post(self, request: Request) -> Response:

        serializer = CreateSecretSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        fernet = get_fernet()

        encrypted_ciphertext = fernet.encrypt(
            data["ciphertext"].encode("utf-8")
        )

        expires_at = timezone.now() + timedelta(
            minutes=data["ttl_minutes"]
        )

        secret = Secret(
            ciphertext=encrypted_ciphertext,
            remaining_views=data["max_views"],
            expires_at=expires_at,
        )

        secret.set_password(data.get("password"))

        secret.save()

        return Response(
            {
                "id": str(secret.id),
                "expires_at": secret.expires_at.isoformat(),
            },
            status=status.HTTP_201_CREATED,
        )



class SecretStatusView(APIView):
    """
    GET /api/secrets/<uuid:secret_id>/

    Return secret availability without consuming a view.

    Never reveals decrypted secret contents.
    """

    def get(self, request: Request, secret_id) -> Response:

        secret = Secret.objects.filter(
            id=secret_id,
            expires_at__gt=timezone.now(),
            remaining_views__gt=0,
        ).first()

        if secret is None:
            return Response(
                {
                    "detail": "Secret not found or no longer available."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "requires_password": secret.requires_password,
                "remaining_views": secret.remaining_views,
                "expires_at": secret.expires_at.isoformat(),
            },
            status=status.HTTP_200_OK,
        )



class BurnSecretView(APIView):
    """
    POST /api/secrets/<uuid:secret_id>/burn/

    Verify password, decrypt secret, and consume one view.

    Uses database transactions and row-level locking
    to prevent concurrent requests from consuming the
    same remaining view.
    """

    def post(self, request: Request, secret_id) -> Response:

        serializer = BurnSecretSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        password = serializer.validated_data.get("password")

        with transaction.atomic():

            secret = (
                Secret.objects
                .select_for_update()
                .filter(id=secret_id)
                .first()
            )

            if secret is None:
                return Response(
                    {
                        "detail": "Secret not found or no longer available."
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            if secret.is_burned_or_expired:

                secret.delete()

                return Response(
                    {
                        "detail": "Secret not found or no longer available."
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            if secret.requires_password and not password:
                return Response(
                    {
                        "detail": "Password is required."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not secret.verify_password(password):
                return Response(
                    {
                        "detail": "Invalid password."
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            fernet = get_fernet()

            try:
                decrypted_ciphertext = fernet.decrypt(
                    bytes(secret.ciphertext)
                ).decode("utf-8")

            except (InvalidToken, UnicodeDecodeError):
                return Response(
                    {
                        "detail": "Failed to decrypt secret payload."
                    },
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

            new_remaining_views = secret.remaining_views - 1

            if new_remaining_views == 0:

                secret.delete()

            else:

                secret.remaining_views = new_remaining_views

                secret.save(
                    update_fields=["remaining_views"]
                )

        return Response(
            {
                "ciphertext": decrypted_ciphertext,
                "remaining_views": new_remaining_views,
            },
            status=status.HTTP_200_OK,
        )
