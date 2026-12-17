"""
Route-risk prediction view.
FR-9: POST /route-risk — GeoJSON LineString + altitude → risk per segment.
"""
import json
import math
import time
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from drf_spectacular.utils import extend_schema
from django.contrib.gis.geos import GEOSGeometry
from django.utils import timezone

from .serializers import RouteRiskRequestSerializer, RouteRiskResponseSerializer
from .services import compute_route_risk, compute_mission_brief
from .rag import answer_flight_question
from .drone_live import (
    apply_stick_command,
    create_drone_session,
    hash_pair_token,
    serialize_drone_session,
)
from apps.cells.models import DroneSession, RouteQuery


class RouteRiskView(APIView):
    """
    POST /api/v1/predictions/route-risk/

    Accepts a GeoJSON LineString route and altitude band,
    returns link-loss probability per segment, overall risk, and worst segment.
    FR-9
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=RouteRiskRequestSerializer,
        responses={200: RouteRiskResponseSerializer},
        summary="Predict link-loss risk for a planned drone route",
        description="Input a GeoJSON LineString and altitude band. "
                    "Returns risk per segment, overall probability, and the worst segment.",
    )
    def post(self, request):
        serializer = RouteRiskRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        route_geojson = serializer.validated_data["route"]
        altitude_band = serializer.validated_data["altitude_band"]

        t0 = time.monotonic()
        result = compute_route_risk(route_geojson, altitude_band)
        latency_ms = int((time.monotonic() - t0) * 1000)

        # Log the query (non-critical — never raise)
        try:
            geom = GEOSGeometry(json.dumps(route_geojson))
            RouteQuery.objects.create(
                route_geometry=geom,
                altitude_band=altitude_band,
                result=result,
                latency_ms=latency_ms,
            )
        except Exception:
            pass

        response_serializer = RouteRiskResponseSerializer(data=result)
        response_serializer.is_valid(raise_exception=True)
        return Response(response_serializer.validated_data)


class MissionBriefView(APIView):
    """
    POST /api/v1/predictions/mission-brief/
    Combined RF link-loss + AirspaceZone intersection + Safe-Altitude recommendation.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = RouteRiskRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        route_geojson = serializer.validated_data["route"]
        altitude_band = serializer.validated_data["altitude_band"]
        brief = compute_mission_brief(route_geojson, altitude_band)
        return Response(brief, status=status.HTTP_200_OK)


class RagCopilotView(APIView):
    """
    POST /api/v1/predictions/rag-ask/
    Grounded Flight Copilot backed by hybrid TF-IDF RAG over DGCA + 3GPP rules
    and live PostGIS CellStat telemetry.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not isinstance(request.data, dict):
            return Response({"detail": "Invalid request payload."}, status=status.HTTP_400_BAD_REQUEST)
        raw_question = request.data.get("question")
        if not isinstance(raw_question, str):
            return Response({"detail": "question must be a string."}, status=status.HTTP_400_BAD_REQUEST)
        question = raw_question.strip()
        if not question:
            return Response(
                {"detail": "Please enter a question."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(question) > 500:
            return Response(
                {"detail": "Question must be 500 characters or fewer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        altitude_band = str(request.data.get("altitude_band") or "60")
        if altitude_band not in {"0", "30", "60", "90", "120"}:
            altitude_band = "60"

        verdict = request.data.get("verdict")
        if verdict is not None and not isinstance(verdict, str):
            return Response({"detail": "verdict must be a string."}, status=status.HTTP_400_BAD_REQUEST)

        overall_risk = request.data.get("overall_risk")
        if overall_risk is not None:
            if isinstance(overall_risk, bool):
                return Response({"detail": "overall_risk must be a number."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                overall_risk = float(overall_risk)
            except (TypeError, ValueError):
                return Response({"detail": "overall_risk must be a number."}, status=status.HTTP_400_BAD_REQUEST)
            if not math.isfinite(overall_risk):
                return Response({"detail": "overall_risk must be finite."}, status=status.HTTP_400_BAD_REQUEST)

        airspace_hits = request.data.get("airspace_hits")
        if airspace_hits is None:
            airspace_hits = []
        elif not isinstance(airspace_hits, list) or not all(isinstance(h, dict) for h in airspace_hits):
            return Response({"detail": "airspace_hits must be a list of objects."}, status=status.HTTP_400_BAD_REQUEST)

        result = answer_flight_question(
            question=question,
            altitude_band=altitude_band,
            verdict=verdict,
            overall_risk=overall_risk,
            airspace_hits=airspace_hits,
        )
        return Response(result, status=status.HTTP_200_OK)


def _authorize_drone_session(request, session_id: str):
    """Allow either the owning authenticated user OR a valid short-lived X-Pair-Token."""
    session = DroneSession.objects.filter(session_id=session_id).first()
    if not session:
        return None, Response({"detail": "Drone session not found"}, status=status.HTTP_404_NOT_FOUND)
    if session.expires_at < timezone.now():
        return None, Response({"detail": "Pairing link expired"}, status=status.HTTP_401_UNAUTHORIZED)

    pair_token = request.headers.get("X-Pair-Token") or ""
    if pair_token and hash_pair_token(pair_token) == session.pair_token_hash:
        return session, None

    if request.user and request.user.is_authenticated and session.owner_id == request.user.id:
        return session, None

    return None, Response({"detail": "Invalid pairing token"}, status=status.HTTP_401_UNAUTHORIZED)


class DroneSessionCreateView(APIView):
    """POST /api/v1/predictions/drone/session/ — Laptop creates a mobile-paired drone session."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            lat = float(request.data.get("lat", 17.385))
            lng = float(request.data.get("lng", 78.4867))
            alt_m = float(request.data.get("alt_m", 30.0))
        except (TypeError, ValueError):
            return Response({"detail": "Invalid coordinates"}, status=status.HTTP_400_BAD_REQUEST)

        if not (math.isfinite(lat) and math.isfinite(lng) and math.isfinite(alt_m)):
            return Response({"detail": "Invalid coordinates"}, status=status.HTTP_400_BAD_REQUEST)
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0 and 0.0 <= alt_m <= 500.0):
            return Response({"detail": "Coordinates out of range"}, status=status.HTTP_400_BAD_REQUEST)

        session, raw_token = create_drone_session(request.user, lat=lat, lng=lng, alt_m=alt_m)
        data = serialize_drone_session(session)
        data["pair_token"] = raw_token
        return Response(data, status=status.HTTP_201_CREATED)


class DroneControlView(APIView):
    """POST /api/v1/predictions/drone/<session_id>/control/ — Mobile controller sends stick vectors."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "drone"

    def post(self, request, session_id: str):
        session, err = _authorize_drone_session(request, session_id)
        if err:
            return err

        updated = apply_stick_command(
            session,
            fwd=request.data.get("fwd", 0.0),
            right=request.data.get("right", 0.0),
            yaw=request.data.get("yaw", 0.0),
            climb=request.data.get("climb", 0.0),
            action=request.data.get("action"),
        )
        return Response(serialize_drone_session(updated), status=status.HTTP_200_OK)


class DroneLiveView(APIView):
    """GET /api/v1/predictions/drone/<session_id>/live/ — Live telemetry for Laptop & Mobile."""
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "drone"

    def get(self, request, session_id: str):
        session, err = _authorize_drone_session(request, session_id)
        if err:
            return err
        return Response(serialize_drone_session(session), status=status.HTTP_200_OK)

