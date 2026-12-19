"""JWT auth URLs (Bearer + HttpOnly Cookie endpoints)."""
from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    RegisterView,
    CookieLoginView,
    DemoLoginView,
    CookieRefreshView,
    CookieLogoutView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("token/", TokenObtainPairView.as_view(), name="token-obtain-pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("cookie/login/", CookieLoginView.as_view(), name="cookie-login"),
    path("cookie/demo/", DemoLoginView.as_view(), name="cookie-demo-login"),
    path("cookie/refresh/", CookieRefreshView.as_view(), name="cookie-refresh"),
    path("cookie/logout/", CookieLogoutView.as_view(), name="cookie-logout"),
]
