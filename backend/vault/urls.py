
from django.urls import path

from .views import BurnSecretView, CreateSecretView, SecretStatusView


app_name = "vault"


urlpatterns = [
    path("", CreateSecretView.as_view(), name="create-secret"),
    path("<uuid:secret_id>/", SecretStatusView.as_view(), name="secret-status"),
    path("<uuid:secret_id>/burn/", BurnSecretView.as_view(), name="burn-secret"),
]
