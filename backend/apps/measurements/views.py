"""
Views for the measurements app.
FR-6: POST /measurements — batch accept, validate, store.
"""
import json
import logging
from django.http import StreamingHttpResponse
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from drf_spectacular.utils import extend_schema, OpenApiParameter
from django.contrib.gis.geos import Polygon

from .models import Measurement
from .serializers import MeasurementBatchSerializer, MeasurementReadSerializer, MeasurementSerializer
from apps.cells.h3_utils import latlng_to_cell
from apps.cells.tasks import trigger_aggregation
from django.conf import settings

logger = logging.getLogger(__name__)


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
        if getattr(request.user, "is_demo", False):
            return Response(
                {"accepted": 0, "rejected": 0, "errors": ["Read-only demo account cannot upload measurements."]},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not getattr(request.user, "privacy_accepted", False):
            return Response(
                {"accepted": 0, "rejected": 0, "errors": ["Privacy policy consent is required before uploading telemetry."]},
                status=status.HTTP_403_FORBIDDEN,
            )
        if getattr(request.user, "is_flagged", False) or getattr(request.user, "reputation_weight", 1.0) <= 0:
            return Response(
                {"accepted": 0, "rejected": 0, "errors": ["Contributor account is flagged or suspended."]},
                status=status.HTTP_403_FORBIDDEN,
            )

        raw_readings = request.data.get("readings") if isinstance(request.data, dict) else None
        if not isinstance(raw_readings, list) or not raw_readings:
            return Response(
                {"accepted": 0, "rejected": 0, "errors": {"readings": ["Batch must be a non-empty list."]}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(raw_readings) > 1000:
            return Response(
                {"accepted": 0, "rejected": 0, "errors": {"readings": ["Maximum 1000 readings per batch."]}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        resolution = getattr(settings, "H3_RESOLUTION", 8)
        valid_items = []
        errors = []
        seen_keys = set()
        nulled_pressure_fields = 0

        for idx, raw_item in enumerate(raw_readings):
            item_ser = MeasurementSerializer(data=raw_item)
            if not item_ser.is_valid():
                nulled_pressure_fields += getattr(item_ser, "_nulled_pressure_count", 0)
                errors.append({"index": idx, "errors": item_ser.errors})
                continue
            nulled_pressure_fields += getattr(item_ser, "_nulled_pressure_count", 0)
            data = item_ser.validated_data
            loc = data.get("location")
            h3_index = latlng_to_cell(loc.y, loc.x, resolution) if loc else ""
            dedup_key = (
                data["timestamp"],
                h3_index,
                data["altitude_band"],
                data["rsrp"],
                data.get("cell_id", ""),
            )
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            valid_items.append((h3_index, data))

        if nulled_pressure_fields:
            logger.info(
                "Nulled %d out-of-range or invalid pressure field(s) in measurement batch.",
                nulled_pressure_fields,
            )

        if not valid_items:
            return Response(
                {"accepted": 0, "rejected": len(errors), "errors": errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Deduplicate against already-stored measurements for this contributor
        timestamps = [d["timestamp"] for _, d in valid_items]
        existing = set(
            Measurement.objects.filter(contributor=request.user, timestamp__in=timestamps)
            .values_list("timestamp", "h3_index", "altitude_band", "rsrp", "cell_id")
        )

        objs = [
            Measurement(contributor=request.user, h3_index=h3_idx, **data)
            for h3_idx, data in valid_items
            if (
                data["timestamp"],
                h3_idx,
                data["altitude_band"],
                data["rsrp"],
                data.get("cell_id", ""),
            ) not in existing
        ]
        created = Measurement.objects.bulk_create(objs, batch_size=200) if objs else []

        # Trigger background H3 aggregation for affected cells
        h3_indices = list({m.h3_index for m in created if m.h3_index})
        altitude_bands = list({m.altitude_band for m in created})
        if h3_indices:
            try:
                trigger_aggregation.delay(h3_indices, altitude_bands)
            except Exception as exc:
                logger.warning("Celery aggregation dispatch failed: %s", exc)

        # Update contributor total_measurements atomically
        if created:
            from django.db.models import F
            request.user.__class__.objects.filter(pk=request.user.pk).update(
                total_measurements=F("total_measurements") + len(created)
            )

        return Response(
            {
                "accepted": len(created),
                "rejected": len(errors),
                "errors": errors,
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
                qs = qs.filter(location__intersects=bbox)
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
        if m.h3_index:
            from apps.cells.models import CellStat
            from apps.cells.tasks import _aggregate_cell
            threshold = getattr(settings, "LINK_LOSS_RSRP_THRESHOLD", -110)
            _aggregate_cell(m.h3_index, m.altitude_band, threshold, Measurement, CellStat)
        return Response({"flagged": True, "reason": reason})


class MeasurementStreamView(APIView):
    """
    GET /api/v1/measurements/stream/
    Non-blocking SSE endpoint using `Last-Event-ID` cursor so 5s EventSource
    reconnects never replay historical measurements.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        qs = Measurement.objects.filter(is_flagged=False)
        if not getattr(user, "is_admin_user", False):
            qs = qs.filter(contributor=user)

        raw_cursor = request.headers.get("Last-Event-ID") or request.query_params.get("last_id")
        if raw_cursor is None:
            latest_id = qs.order_by("-id").values_list("id", flat=True).first() or 0
            new_rows = []
            last_id = latest_id
        else:
            try:
                since_id = max(0, int(raw_cursor))
            except (TypeError, ValueError):
                since_id = 0
            new_rows = list(
                qs.filter(id__gt=since_id)
                .order_by("id")
                .values("id", "h3_index", "altitude_band", "rsrp", "operator", "timestamp")[:25]
            )
            last_id = new_rows[-1]["id"] if new_rows else since_id

        def event_stream():
            yield "retry: 5000\n"
            yield f"id: {last_id}\nevent: connected\ndata: {json.dumps({'last_id': last_id})}\n\n"
            if new_rows:
                payload = {
                    "count": len(new_rows),
                    "latest_band": new_rows[-1]["altitude_band"],
                    "latest_rsrp": new_rows[-1]["rsrp"],
                    "h3_indices": list({r["h3_index"] for r in new_rows if r["h3_index"]}),
                }
                yield f"id: {last_id}\nevent: measurement\ndata: {json.dumps(payload)}\n\n"

        response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response
