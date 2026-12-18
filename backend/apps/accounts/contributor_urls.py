"""Contributor-facing URLs."""
from django.urls import path
from .views import ProfileView

urlpatterns = [
    path("me/", ProfileView.as_view(), name="contributor-profile"),
]
