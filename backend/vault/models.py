
import uuid

from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.utils import timezone


class Secret(models.Model):
    """
    Stores an encrypted secret with optional password protection,
    expiration, and limited views.
    """

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    ciphertext = models.BinaryField()

    password_hash = models.CharField(
        max_length=255,
        null=True,
        blank=True,
    )

    remaining_views = models.PositiveIntegerField(
        default=1,
    )

    expires_at = models.DateTimeField(
        db_index=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        db_table = "vault_secrets"
        ordering = ["-created_at"]

    def set_password(self, raw_password: str | None) -> None:
        """
        Hash and store the optional access password.
        Never store plaintext passwords.
        """

        if raw_password:
            self.password_hash = make_password(raw_password)
        else:
            self.password_hash = None

    def verify_password(self, raw_password: str | None) -> bool:
        """
        Verify the supplied password against its stored hash.
        """

        if not self.password_hash:
            return True

        if not raw_password:
            return False

        return check_password(raw_password, self.password_hash)

    @property
    def is_expired(self) -> bool:
        """
        Check whether the secret has expired.
        """

        return timezone.now() >= self.expires_at

    @property
    def is_burned_or_expired(self) -> bool:
        """
        Check whether the secret has expired or has no views remaining.
        """

        return (
            self.remaining_views <= 0
            or self.is_expired
        )

    @property
    def requires_password(self) -> bool:
        """
        Check whether password protection is enabled.
        """

        return bool(self.password_hash)

    def __str__(self) -> str:
        return f"Secret({self.id})"


def get_active_secrets():
    """
    Return secrets that have not expired and still have views remaining.

    Uses database-level filtering instead of Python properties.
    """

    now = timezone.now()

    return Secret.objects.filter(
        expires_at__gt=now,
        remaining_views__gt=0,
    )
