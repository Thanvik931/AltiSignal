"""
API Router — wires all app-level routers into /api/v1/
Supports both namespaced routes and direct PRD paths (e.g. /route-risk and /gap).
"""
from django.db import connection
from django.urls import path, include
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.cells.views import GapView
from apps.predictions.views import RouteRiskView


class HealthCheckView(APIView):
    """GET /api/v1/health/ — Uptime & PostGIS connectivity probe."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            connection.ensure_connection()
            return Response({"status": "ok", "database": "connected"})
        except Exception:
            return Response({"status": "degraded", "database": "error"}, status=503)


urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    # Measurements
    path("measurements/", include("apps.measurements.urls")),

    # Cell statistics & Gap analysis (supports /cells/, /cells/gap/, and direct /gap/)
    path("cells/", include("apps.cells.urls")),
    path("gap/", GapView.as_view(), name="gap-direct"),

    # Predictions (supports /predictions/route-risk/ and direct /route-risk/)
    path("predictions/", include("apps.predictions.urls")),
    path("route-risk/", RouteRiskView.as_view(), name="route-risk-direct"),

    # Contributors & Profiles
    path("contributors/", include("apps.accounts.contributor_urls")),
]
