"""Contributor-facing URLs."""
from django.urls import path
from .views import ConsentView, ProfileView

urlpatterns = [
    path("me/", ProfileView.as_view(), name="contributor-profile"),
    path("me/consent/", ConsentView.as_view(), name="contributor-consent"),
]
