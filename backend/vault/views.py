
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


def get_available_secret(secret_id, lock=False):
    """
    Retrieve a secret and check whether it is available.

    Deletes secrets that have expired or have no remaining views.

    When lock=True, the database row is locked to protect
    concurrent operations.

    Must be called inside transaction.atomic() when lock=True.
    """

    queryset = Secret.objects.all()

    if lock:
        queryset = queryset.select_for_update()

    secret = queryset.filter(id=secret_id).first()

    if secret is None:
        return None

    now = timezone.now()

    if (
        secret.expires_at <= now
        or secret.remaining_views <= 0
    ):
        secret.delete()
        return None

    return secret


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

    Expired and exhausted secrets are deleted automatically.
    """

    def get(self, request: Request, secret_id) -> Response:

        with transaction.atomic():

            secret = get_available_secret(
                secret_id,
                lock=True,
            )

            if secret is None:
                return Response(
                    {
                        "detail": (
                            "Secret not found or no longer available."
                        )
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            response_data = {
                "requires_password": secret.requires_password,
                "remaining_views": secret.remaining_views,
                "expires_at": secret.expires_at.isoformat(),
            }

        return Response(
            response_data,
            status=status.HTTP_200_OK,
        )


class BurnSecretView(APIView):
    """
    POST /api/secrets/<uuid:secret_id>/burn/

    Verify password, retrieve encrypted browser ciphertext,
    and consume one view.

    Uses database transactions and row-level locking to
    prevent concurrent requests from exceeding view limits.
    """

    def post(self, request: Request, secret_id) -> Response:

        serializer = BurnSecretSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        password = serializer.validated_data.get("password")

        with transaction.atomic():

            secret = get_available_secret(
                secret_id,
                lock=True,
            )

            if secret is None:
                return Response(
                    {
                        "detail": (
                            "Secret not found or no longer available."
                        )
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
