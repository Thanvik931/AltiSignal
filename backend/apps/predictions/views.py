"""
Route-risk prediction view.
FR-9: POST /route-risk — GeoJSON LineString + altitude → risk per segment.
"""
import time
import json
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from drf_spectacular.utils import extend_schema
from django.contrib.gis.geos import GEOSGeometry

from .serializers import RouteRiskRequestSerializer, RouteRiskResponseSerializer
from .services import compute_route_risk, compute_mission_brief
from .rag import answer_flight_question
from apps.cells.models import RouteQuery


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
        question = (request.data.get("question") or "").strip()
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

        result = answer_flight_question(
            question=question,
            altitude_band=altitude_band,
            verdict=request.data.get("verdict"),
            overall_risk=request.data.get("overall_risk"),
            airspace_hits=request.data.get("airspace_hits") or [],
        )
        return Response(result, status=status.HTTP_200_OK)

