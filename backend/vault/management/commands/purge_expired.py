
from django.core.management.base import BaseCommand
from django.utils import timezone

from vault.models import Secret


class Command(BaseCommand):
    help = "Delete expired secrets"

    def handle(self, *args, **options):

        deleted_count, _ = Secret.objects.filter(
            expires_at__lte=timezone.now()
        ).delete()

        self.stdout.write(
            self.style.SUCCESS(
                f"Successfully deleted {deleted_count} expired database objects."
            )
        )
