"""
API Router — wires all app-level routers into /api/v1/
Supports both namespaced routes and direct PRD paths (e.g. /route-risk and /gap).
"""
from django.db import connection
from django.urls import path, include
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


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

    # Cell statistics & Gap analysis (/cells/, /cells/gap/)
    path("cells/", include("apps.cells.urls")),

    # Predictions (/predictions/route-risk/, /predictions/mission-brief/, etc.)
    path("predictions/", include("apps.predictions.urls")),

    # Contributors & Profiles
    path("contributors/", include("apps.accounts.contributor_urls")),
]
