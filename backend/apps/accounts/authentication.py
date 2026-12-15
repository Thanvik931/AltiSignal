"""
Custom JWT authentication supporting both HttpOnly cookies (web) and
Authorization Bearer headers (Android agent / API clients), with CSRF
enforcement for cookie-authenticated state-changing requests.
"""
from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication


ACCESS_COOKIE_NAME = getattr(settings, "JWT_ACCESS_COOKIE", "altisignal_access")
REFRESH_COOKIE_NAME = getattr(settings, "JWT_REFRESH_COOKIE", "altisignal_refresh")


def _enforce_csrf(request) -> None:
    """Enforce Django CSRF validation for cookie-authenticated unsafe methods."""
    if request.method in ("GET", "HEAD", "OPTIONS", "TRACE"):
        return
    check = CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF Failed: {reason}")


class CookieJWTAuthentication(JWTAuthentication):
    """
    Checks Authorization header first; if absent, falls back to the
    HttpOnly `altisignal_access` cookie and enforces CSRF on unsafe methods.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is not None:
                validated = self.get_validated_token(raw_token)
                return self.get_user(validated), validated

        cookie_token = request.COOKIES.get(ACCESS_COOKIE_NAME)
        if not cookie_token:
            return None

        _enforce_csrf(request)
        validated = self.get_validated_token(cookie_token)
        return self.get_user(validated), validated
