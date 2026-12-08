from django.urls import path,include

urlpatterns = [
    path("api/secrets/", include("vault.urls", namespace="vault")),
]
