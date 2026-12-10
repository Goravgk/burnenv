import uuid
from datetime import timedelta
from io import StringIO
from threading import Barrier, Lock, Thread
from unittest import skipUnless

from django.core.management import call_command
from django.db import close_old_connections, connection
from django.test import TransactionTestCase
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from .models import Secret

class SecretAPITests(APITestCase):

    def setUp(self):
        self.create_url = "/api/secrets/"

        self.valid_payload = {
            "ciphertext": "U2FsdGVkX1+vupppZksvRf5pq5g5XjFRlipRkwB0K1Y=",
            "max_views": 1,
            "ttl_minutes": 60,
        }

    def detail_url(self, secret_id):
        return f"/api/secrets/{secret_id}/"

    def burn_url(self, secret_id):
        return f"/api/secrets/{secret_id}/burn/"

    def create_secret(
        self,
        remaining_views=1,
        password=None,
        expires_at=None,
        ciphertext=b"encrypted-test-payload",
    ):
        if expires_at is None:
            expires_at = timezone.now() + timedelta(hours=1)

        secret = Secret(
            ciphertext=ciphertext,
            remaining_views=remaining_views,
            expires_at=expires_at,
        )
        secret.set_password(password)
        secret.save()
        return secret

    def assert_security_headers(self, response):
        self.assertEqual(
            response["Cache-Control"],
            "no-store, no-cache, must-revalidate",
        )
        self.assertEqual(
            response["Referrer-Policy"],
            "no-referrer",
        )


    def test_single_view_secret_burns_once(self):
        create_response = self.client.post(
            self.create_url,
            self.valid_payload,
            format="json",
        )

        self.assertEqual(
            create_response.status_code,
            status.HTTP_201_CREATED,
        )

        secret_id = create_response.data["id"]

        first_response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )

        self.assertEqual(
            first_response.status_code,
            status.HTTP_200_OK,
        )

        self.assertEqual(
            first_response.data["ciphertext"],
            self.valid_payload["ciphertext"],
        )

        self.assertFalse(
            Secret.objects.filter(pk=secret_id).exists()
        )

        second_response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )

        self.assertEqual(
            second_response.status_code,
            status.HTTP_404_NOT_FOUND,
        )


    def test_status_get_does_not_decrement_remaining_views(self):
        secret = self.create_secret(remaining_views=3)

        for _ in range(2):
            response = self.client.get(self.detail_url(secret.pk))

            self.assertEqual(
                response.status_code,
                status.HTTP_200_OK,
            )

            self.assertEqual(
                response.data["remaining_views"],
                3,
            )

        secret.refresh_from_db()
        self.assertEqual(secret.remaining_views, 3)


    def test_wrong_password_preserves_remaining_views(self):
        secret = self.create_secret(
            remaining_views=3,
            password="correct-password",
        )

        response = self.client.post(
            self.burn_url(secret.pk),
            {"password": "wrong-password"},
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        secret.refresh_from_db()
        self.assertEqual(secret.remaining_views, 3)
        self.assertTrue(Secret.objects.filter(pk=secret.pk).exists())


    def test_multi_view_secret_decrements_and_deletes(self):
        create_res = self.client.post(
            self.create_url,
            {**self.valid_payload, "max_views": 2},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        secret_id = create_res.data["id"]

        first_response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )
        self.assertEqual(first_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            first_response.data["ciphertext"],
            self.valid_payload["ciphertext"],
        )

        secret = Secret.objects.get(pk=secret_id)
        self.assertEqual(secret.remaining_views, 1)

        second_response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )
        self.assertEqual(second_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            second_response.data["ciphertext"],
            self.valid_payload["ciphertext"],
        )
        self.assertFalse(Secret.objects.filter(pk=secret_id).exists())

        third_response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )
        self.assertEqual(third_response.status_code, status.HTTP_404_NOT_FOUND)


    def test_expired_secret_returns_404_on_status_and_burn(self):
        secret = self.create_secret(
            remaining_views=3,
            expires_at=timezone.now() - timedelta(minutes=5),
        )

        status_response = self.client.get(self.detail_url(secret.pk))
        self.assertEqual(
            status_response.status_code,
            status.HTTP_404_NOT_FOUND,
        )

        burn_response = self.client.post(
            self.burn_url(secret.pk),
            {},
            format="json",
        )
        self.assertEqual(
            burn_response.status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_create_response_has_security_headers(self):
        response = self.client.post(
            self.create_url,
            self.valid_payload,
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assert_security_headers(response)


    def test_status_response_has_security_headers(self):
        secret = self.create_secret(remaining_views=2)

        response = self.client.get(self.detail_url(secret.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assert_security_headers(response)


    def test_burn_response_has_security_headers(self):
        create_res = self.client.post(
            self.create_url,
            {**self.valid_payload, "max_views": 2},
            format="json",
        )
        secret_id = create_res.data["id"]

        response = self.client.post(
            self.burn_url(secret_id),
            {},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assert_security_headers(response)


    def test_wrong_password_response_has_security_headers(self):
        secret = self.create_secret(
            remaining_views=3,
            password="correct-password",
        )

        response = self.client.post(
            self.burn_url(secret.pk),
            {"password": "wrong-password"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assert_security_headers(response)


    def test_not_found_response_has_security_headers(self):
        response = self.client.get(self.detail_url(uuid.uuid4()))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assert_security_headers(response)



class SecretPurgeCommandTests(APITestCase):

    def test_purge_expired_secrets_and_output_count(self):
        expired_secret = Secret.objects.create(
            ciphertext=b"expired-payload",
            password_hash=None,
            remaining_views=1,
            expires_at=timezone.now() - timedelta(minutes=10),
        )

        valid_secret = Secret.objects.create(
            ciphertext=b"valid-payload",
            password_hash=None,
            remaining_views=2,
            expires_at=timezone.now() + timedelta(hours=1),
        )

        out = StringIO()
        call_command("purge_expired", stdout=out)

        self.assertFalse(Secret.objects.filter(pk=expired_secret.pk).exists())
        self.assertTrue(Secret.objects.filter(pk=valid_secret.pk).exists())
        self.assertIn(
            "Successfully deleted 1 expired database objects.",
            out.getvalue(),
        )


    def test_purge_command_with_no_expired_secrets(self):
        valid_secret = Secret.objects.create(
            ciphertext=b"valid-payload",
            password_hash=None,
            remaining_views=1,
            expires_at=timezone.now() + timedelta(hours=1),
        )

        out = StringIO()
        call_command("purge_expired", stdout=out)

        self.assertTrue(Secret.objects.filter(pk=valid_secret.pk).exists())
        self.assertIn(
            "Successfully deleted 0 expired database objects.",
            out.getvalue(),
        )


    def test_purge_includes_secrets_expiring_at_boundary(self):
        boundary = timezone.now()

        secret = Secret.objects.create(
            ciphertext=b"boundary-payload",
            password_hash=None,
            remaining_views=1,
            expires_at=boundary,
        )

        call_command("purge_expired")
        self.assertFalse(Secret.objects.filter(pk=secret.pk).exists())


@skipUnless(
    connection.features.has_select_for_update,
    "Database does not support SELECT FOR UPDATE.",
)
class SecretConcurrencyTests(TransactionTestCase):

    reset_sequences = True

    def test_concurrent_burn_does_not_consume_final_view_twice(self):
        create_res = self.client.post(
            "/api/secrets/",
            {
                "ciphertext": "concurrent-test-payload",
                "max_views": 1,
                "ttl_minutes": 60,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        secret_id = create_res.data["id"]

        url = f"/api/secrets/{secret_id}/burn/"

        results = []
        errors = []
        results_lock = Lock()
        barrier = Barrier(2)

        def burn_secret():
            close_old_connections()
            try:
                from rest_framework.test import APIClient

                client = APIClient()
                barrier.wait(timeout=10)
                response = client.post(url, {}, format="json")

                with results_lock:
                    results.append(response.status_code)
            except Exception as exc:
                with results_lock:
                    errors.append(exc)
            finally:
                close_old_connections()

        threads = [
            Thread(target=burn_secret),
            Thread(target=burn_secret),
        ]

        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=15)

        self.assertTrue(
            all(not thread.is_alive() for thread in threads),
            "Concurrent requests did not finish in time.",
        )
        self.assertEqual(errors, [])
        self.assertEqual(results.count(status.HTTP_200_OK), 1)
        self.assertEqual(results.count(status.HTTP_404_NOT_FOUND), 1)
        self.assertFalse(Secret.objects.filter(pk=secret_id).exists())
