
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from vault.models import Secret


class Command(BaseCommand):
    help = "Delete expired or exhausted secrets."

    def handle(self, *args, **options):

        deleted_count, _ = Secret.objects.filter(
            Q(expires_at__lte=timezone.now())
            | Q(remaining_views__lte=0)
        ).delete()

        self.stdout.write(
            self.style.SUCCESS(
                f"Purged {deleted_count} expired or burned secret(s)."
            )
        )
