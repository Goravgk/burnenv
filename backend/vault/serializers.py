
from rest_framework import serializers


class CreateSecretSerializer(serializers.Serializer):
    """
    Validates incoming secret creation requests.
    """

    ciphertext = serializers.CharField(
        max_length=100_000,
        required=True,
        allow_blank=False,
        trim_whitespace=False,
    )

    password = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        allow_null=True,
        write_only=True,
        default=None,
        trim_whitespace=False,
    )

    max_views = serializers.IntegerField(
        required=False,
        default=1,
        min_value=1,
        max_value=10,
    )

    ttl_minutes = serializers.IntegerField(
        required=False,
        default=60,
        min_value=1,
        max_value=10_080,
    )

    def validate_ciphertext(self, value: str) -> str:
        """
        Validate encrypted ciphertext without modifying it.
        """

        if not value or not value.strip():
            raise serializers.ValidationError(
                "Ciphertext cannot be empty."
            )

        return value

    def validate_password(self, value: str | None) -> str | None:
        """
        Normalize an empty or missing password to None.
        """

        if not value:
            return None

        return value


class BurnSecretSerializer(serializers.Serializer):
    """
    Validates the password submitted when accessing a protected secret.

    Password enforcement is handled by the view.
    """

    password = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        allow_null=True,
        write_only=True,
        default=None,
        trim_whitespace=False,
    )

    def validate_password(self, value: str | None) -> str | None:
        """
        Normalize an empty or missing password to None.
        """

        if not value:
            return None

        return value
