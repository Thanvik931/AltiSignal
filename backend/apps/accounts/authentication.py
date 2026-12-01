"""
Custom JWT authentication supporting both HttpOnly cookies (web) and
Authorization Bearer headers (Android agent / API clients).
"""
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.conf import settings


ACCESS_COOKIE_NAME = getattr(settings, "JWT_ACCESS_COOKIE", "altisignal_access")
REFRESH_COOKIE_NAME = getattr(settings, "JWT_REFRESH_COOKIE", "altisignal_refresh")


class CookieJWTAuthentication(JWTAuthentication):
    """
    Checks Authorization header first; if absent, falls back to the
    HttpOnly `altisignal_access` cookie so browser clients never expose
    JWTs to JavaScript / localStorage.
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

        validated = self.get_validated_token(cookie_token)
        return self.get_user(validated), validated
