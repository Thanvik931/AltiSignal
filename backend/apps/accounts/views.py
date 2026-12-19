"""
Auth views: register, profile, stats.
"""
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from drf_spectacular.utils import extend_schema

from .authentication import ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, _enforce_csrf
from .serializers import RegisterSerializer, ContributorProfileSerializer


def _set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    """Attach HttpOnly, SameSite=Lax JWT cookies for browser sessions."""
    is_secure = not getattr(settings, "DEBUG", False)
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access,
        max_age=60 * 60 * 24,
        httponly=True,
        secure=is_secure,
        samesite="Lax",
        path="/",
    )
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh,
        max_age=60 * 60 * 24 * 30,
        httponly=True,
        secure=is_secure,
        samesite="Lax",
        path="/api/v1/auth/",
    )
    response["Cache-Control"] = "no-store"


class RegisterView(APIView):
    """POST /api/v1/auth/register/"""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "register"

    @extend_schema(
        request=RegisterSerializer,
        responses={201: ContributorProfileSerializer},
        summary="Register a new contributor",
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = serializer.save()
        except IntegrityError:
            return Response(
                {"detail": "Username or email is already registered."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            ContributorProfileSerializer(user).data,
            status=status.HTTP_201_CREATED,
        )


class ProfileView(APIView):
    """GET/PATCH /api/v1/contributors/me/"""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(ContributorProfileSerializer(request.user).data)

    def patch(self, request):
        if getattr(request.user, "is_demo", False):
            return Response(
                {"detail": "Read-only demo account cannot be modified."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = ContributorProfileSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request):
        """DPDP right to erasure: delete user's measurements, drone sessions, and account."""
        if getattr(request.user, "is_demo", False):
            return Response(
                {"detail": "Read-only demo account cannot be deleted."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from apps.measurements.models import Measurement
        from apps.cells.models import DroneSession
        user = request.user
        with transaction.atomic():
            Measurement.objects.filter(contributor=user).delete()
            DroneSession.objects.filter(owner=user).delete()
            user.delete()
        return Response({"deleted": True}, status=status.HTTP_200_OK)


class ConsentView(APIView):
    """POST /api/v1/contributors/me/consent/ — record DPDP consent for existing/Android users."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from django.utils import timezone
        if getattr(request.user, "is_demo", False):
            return Response(
                {"detail": "Read-only demo account cannot modify consent."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not isinstance(request.data, dict):
            return Response({"detail": "Invalid request payload."}, status=status.HTTP_400_BAD_REQUEST)
        accepted = request.data.get("privacy_accepted")
        if accepted is not True:
            return Response(
                {"detail": "privacy_accepted must be boolean true."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        version = str(request.data.get("privacy_policy_version") or "2026-12")[:20]
        request.user.privacy_accepted = True
        request.user.privacy_accepted_at = timezone.now()
        request.user.privacy_policy_version = version
        request.user.save(update_fields=["privacy_accepted", "privacy_accepted_at", "privacy_policy_version"])
        return Response(ContributorProfileSerializer(request.user).data, status=status.HTTP_200_OK)


class CookieLoginView(APIView):
    """GET primes CSRF cookie; POST /api/v1/auth/cookie/login/ sets HttpOnly JWT cookies."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def get(self, request):
        get_token(request)
        return Response({"csrf": "ok"}, status=status.HTTP_200_OK)

    def post(self, request):
        csrf_cookie = getattr(settings, "CSRF_COOKIE_NAME", "altisignal_csrf")
        if csrf_cookie in request.COOKIES:
            _enforce_csrf(request)
        if not isinstance(request.data, dict):
            return Response({"detail": "Invalid request payload"}, status=status.HTTP_400_BAD_REQUEST)
        raw_username = request.data.get("username")
        raw_password = request.data.get("password")
        if not isinstance(raw_username, str) or not isinstance(raw_password, str):
            return Response({"detail": "Username and password must be strings"}, status=status.HTTP_400_BAD_REQUEST)
        username = raw_username.strip()
        password = raw_password
        user = authenticate(request, username=username, password=password)
        if user is None or not user.is_active:
            return Response({"detail": "Invalid credentials"}, status=status.HTTP_401_UNAUTHORIZED)

        refresh = RefreshToken.for_user(user)
        response = Response({"user": ContributorProfileSerializer(user).data}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, str(refresh.access_token), str(refresh))
        get_token(request)
        return response


class DemoLoginView(APIView):
    """POST /api/v1/auth/cookie/demo/ — signs into a passwordless, read-only demo account."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
        if not getattr(settings, "ENABLE_DEMO_LOGIN", True):
            return Response({"detail": "Demo login is disabled."}, status=status.HTTP_403_FORBIDDEN)

        from django.utils import timezone
        from .models import ContributorRole

        UserModel = get_user_model()
        demo_user, created = UserModel.objects.get_or_create(
            username="demo_viewer",
            defaults={
                "email": "",
                "phone_number": "",
                "organisation": "AltiSignal Read-Only Demo",
                "role": ContributorRole.CONTRIBUTOR,
                "reputation_weight": 0.0,
                "is_staff": False,
                "is_superuser": False,
                "is_demo": True,
                "privacy_accepted": True,
                "privacy_accepted_at": timezone.now(),
            },
        )
        if created or demo_user.has_usable_password() or not demo_user.is_demo or not demo_user.privacy_accepted:
            demo_user.set_unusable_password()
            demo_user.is_demo = True
            demo_user.is_staff = False
            demo_user.is_superuser = False
            demo_user.privacy_accepted = True
            demo_user.privacy_accepted_at = demo_user.privacy_accepted_at or timezone.now()
            demo_user.save()

        refresh = RefreshToken.for_user(demo_user)
        response = Response({"user": ContributorProfileSerializer(demo_user).data}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, str(refresh.access_token), str(refresh))
        get_token(request)
        return response


class CookieRefreshView(APIView):
    """POST /api/v1/auth/cookie/refresh/ — rotates and blacklists refresh cookie."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        _enforce_csrf(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if not raw_refresh:
            return Response({"detail": "Session expired"}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get("user_id")
            user = get_user_model().objects.filter(pk=user_id, is_active=True).first()
            if not user:
                return Response({"detail": "Invalid refresh session"}, status=status.HTTP_401_UNAUTHORIZED)
            try:
                old_refresh.blacklist()
            except AttributeError:
                pass
            new_refresh = RefreshToken.for_user(user)
            response = Response({"refreshed": True}, status=status.HTTP_200_OK)
            _set_auth_cookies(response, str(new_refresh.access_token), str(new_refresh))
            get_token(request)
            return response
        except TokenError:
            return Response({"detail": "Invalid refresh session"}, status=status.HTTP_401_UNAUTHORIZED)


class CookieLogoutView(APIView):
    """POST /api/v1/auth/cookie/logout/ — blacklists refresh token and clears cookies."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        _enforce_csrf(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except Exception:
                pass
        response = Response({"logged_out": True}, status=status.HTTP_200_OK)
        response.delete_cookie(ACCESS_COOKIE_NAME, path="/")
        response.delete_cookie(REFRESH_COOKIE_NAME, path="/api/v1/auth/")
        response["Cache-Control"] = "no-store"
        return response
