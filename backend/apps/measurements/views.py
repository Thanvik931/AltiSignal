"""
Views for the measurements app.
FR-6: POST /measurements — batch accept, validate, store.
"""
import json
import time
from django.http import StreamingHttpResponse
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework_simplejwt.tokens import AccessToken
from drf_spectacular.utils import extend_schema, OpenApiParameter
from django.contrib.gis.geos import Polygon

from .models import Measurement
from .serializers import MeasurementBatchSerializer, MeasurementReadSerializer
from apps.cells.tasks import trigger_aggregation


class MeasurementBatchView(APIView):
    """
    POST /api/v1/measurements/
    Accept a batch of signal measurements from the Android agent.

    FR-3: Buffer & upload in batches.
    FR-5: Contributor ID auto-attached from JWT.
    FR-6: Validate (coordinate ranges, plausible RSRP, timestamp sanity).
    """
    permission_classes = [IsAuthenticated]
    throttle_scope = "uploads"

    @extend_schema(
        request=MeasurementBatchSerializer,
        responses={201: {"type": "object", "properties": {
            "accepted": {"type": "integer"},
            "rejected": {"type": "integer"},
            "errors": {"type": "array"},
        }}},
        summary="Upload a batch of signal measurements",
        description="Accepts up to 1000 readings per request. Each reading is validated "
                    "before storage. Returns count of accepted/rejected readings.",
    )
    def post(self, request):
        serializer = MeasurementBatchSerializer(
            data=request.data, context={"request": request}
        )
        if not serializer.is_valid():
            return Response(
                {"accepted": 0, "rejected": 0, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        created = serializer.save()

        # Trigger background H3 aggregation for affected cells
        h3_indices = list({m.h3_index for m in created if m.h3_index})
        altitude_bands = list({m.altitude_band for m in created})
        try:
            trigger_aggregation.delay(h3_indices, altitude_bands)
        except Exception:
            # Celery/Redis might be offline in development or unit tests; continue safely
            pass

        # Update contributor total_measurements atomically
        from django.db.models import F
        request.user.__class__.objects.filter(pk=request.user.pk).update(
            total_measurements=F("total_measurements") + len(created)
        )

        return Response(
            {
                "accepted": len(created),
                "rejected": 0,
                "message": f"{len(created)} readings stored successfully.",
            },
            status=status.HTTP_201_CREATED,
        )


class MeasurementListView(APIView):
    """
    GET /api/v1/measurements/?bbox=lon1,lat1,lon2,lat2&altitude=60&limit=200
    Returns measurements within a bounding box filtered by altitude band.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[
            OpenApiParameter("bbox", str, description="lon_min,lat_min,lon_max,lat_max"),
            OpenApiParameter("altitude", str, description="Altitude band: 0,30,60,90,120"),
            OpenApiParameter("limit", int, description="Max results (default 200)"),
        ],
        responses={200: MeasurementReadSerializer(many=True)},
        summary="List measurements within a bounding box",
    )
    def get(self, request):
        qs = Measurement.objects.filter(is_flagged=False).select_related("contributor")
        if not getattr(request.user, "is_admin_user", False):
            qs = qs.filter(contributor=request.user)

        bbox_param = request.query_params.get("bbox")
        if bbox_param:
            try:
                parts = [float(p) for p in bbox_param.split(",")]
                if len(parts) != 4:
                    raise ValueError("bbox must contain exactly 4 values")
                bbox = Polygon.from_bbox(parts)
                qs = qs.filter(location__within=bbox)
            except Exception:
                return Response(
                    {"error": "bbox must be lon_min,lat_min,lon_max,lat_max"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        altitude = request.query_params.get("altitude")
        if altitude:
            qs = qs.filter(altitude_band=altitude)

        try:
            limit = min(int(request.query_params.get("limit", 200)), 1000)
        except (ValueError, TypeError):
            limit = 200
        qs = qs[:limit]

        serializer = MeasurementReadSerializer(qs, many=True)
        return Response(serializer.data)


class MeasurementFlagView(APIView):
    """
    PATCH /api/v1/measurements/<pk>/flag/
    Admin: flag a suspicious measurement.
    FR (from user story 6): Admin can flag and remove suspicious contributions.
    """
    permission_classes = [IsAdminUser]

    def patch(self, request, pk):
        try:
            m = Measurement.objects.get(pk=pk)
        except Measurement.DoesNotExist:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)

        reason = request.data.get("reason", "Flagged by admin")
        m.is_flagged = True
        m.flag_reason = reason
        m.save(update_fields=["is_flagged", "flag_reason"])
        return Response({"flagged": True, "reason": reason})


class MeasurementStreamView(APIView):
    """
    GET /api/v1/measurements/stream/
    Server-Sent Events (SSE) stream pushing newly uploaded measurements
    so the web map can refresh live when Android agents upload batches.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        token_str = request.COOKIES.get("altisignal_access", "")
        if not token_str:
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("Bearer "):
                token_str = auth_header.split(" ", 1)[1].strip()

        if not token_str:
            return Response({"detail": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            AccessToken(token_str)
        except Exception:
            return Response({"detail": "Invalid or expired token."}, status=status.HTTP_401_UNAUTHORIZED)

        def event_stream():
            last_id = Measurement.objects.order_by("-id").values_list("id", flat=True).first() or 0
            yield f"event: connected\ndata: {json.dumps({'last_id': last_id})}\n\n"

            # Stream up to 60 cycles (~3 min per connection; EventSource auto-reconnects)
            for _ in range(60):
                time.sleep(3)
                new_rows = list(
                    Measurement.objects.filter(id__gt=last_id, is_flagged=False)
                    .order_by("id")
                    .values("id", "h3_index", "altitude_band", "rsrp", "operator", "timestamp")[:25]
                )
                if new_rows:
                    last_id = new_rows[-1]["id"]
                    payload = {
                        "count": len(new_rows),
                        "latest_band": new_rows[-1]["altitude_band"],
                        "latest_rsrp": new_rows[-1]["rsrp"],
                        "h3_indices": list({r["h3_index"] for r in new_rows if r["h3_index"]}),
                    }
                    yield f"event: measurement\ndata: {json.dumps(payload)}\n\n"
                else:
                    yield ": keepalive\n\n"

        response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response
