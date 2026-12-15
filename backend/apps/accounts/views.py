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

from .authentication import ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME
from .serializers import RegisterSerializer, ContributorProfileSerializer
from apps.measurements.models import Measurement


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
        serializer = ContributorProfileSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ContributorStatsView(APIView):
    """
    GET /api/v1/contributors/me/stats/
    User story 5: contributor sees their total measurements and areas needing data.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Count
        user = request.user
        by_band = (
            Measurement.objects
            .filter(contributor=user, is_flagged=False)
            .values("altitude_band")
            .annotate(count=Count("id"))
            .order_by("altitude_band")
        )
        return Response({
            "total_measurements": user.total_measurements,
            "by_altitude_band": list(by_band),
            "reputation_weight": user.reputation_weight,
        })


class CookieLoginView(APIView):
    """POST /api/v1/auth/cookie/login/ — sets HttpOnly JWT cookies."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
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


class CookieRefreshView(APIView):
    """POST /api/v1/auth/cookie/refresh/ — rotates and blacklists refresh cookie."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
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
