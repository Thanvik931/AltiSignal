"""
Serializers for the measurements app.
FR-6: POST /measurements — batch accept + validate.
"""
from datetime import timedelta
import math
from django.utils import timezone
from rest_framework import serializers
from rest_framework_gis.serializers import GeoFeatureModelSerializer
from django.contrib.gis.geos import Point
from django.conf import settings
from apps.cells.h3_utils import latlng_to_cell
from .models import ALTITUDE_BANDS, Measurement, classify_altitude_band


VALID_ALTITUDE_BANDS = {band for band, _ in ALTITUDE_BANDS}


class MeasurementSerializer(serializers.ModelSerializer):
    longitude = serializers.FloatField(write_only=True)
    latitude = serializers.FloatField(write_only=True)
    altitude_band = serializers.ChoiceField(
        choices=[band for band, _ in ALTITUDE_BANDS],
        required=False,
        allow_blank=True,
    )

    class Meta:
        model = Measurement
        fields = [
            "id", "timestamp", "longitude", "latitude", "altitude", "altitude_band",
            "raw_pressure_hpa", "reference_pressure_hpa",
            "rsrp", "rsrq", "sinr", "cell_id", "pci", "band", "network_type",
            "device_model", "operator",
            "cell_info_timestamp", "was_refreshed", "is_registered",
            "nr_rsrp", "nr_rsrq", "nr_sinr", "nr_pci", "nr_band", "connection_mode",
            "h3_index", "created_at",
        ]
        read_only_fields = ["id", "h3_index", "created_at"]

    def to_internal_value(self, data):
        if isinstance(data, dict):
            cleaned = dict(data)
            nulled = 0
            for field_name in ("raw_pressure_hpa", "reference_pressure_hpa"):
                if field_name in cleaned and cleaned[field_name] is not None:
                    raw_val = cleaned[field_name]
                    try:
                        if isinstance(raw_val, bool):
                            raise ValueError("bool is not a valid pressure")
                        num = float(raw_val)
                        if not math.isfinite(num) or not (300.0 <= num <= 1100.0):
                            raise ValueError("pressure out of [300, 1100] hPa")
                    except (TypeError, ValueError):
                        cleaned[field_name] = None
                        nulled += 1
            self._nulled_pressure_count = nulled

            nr_ranges = {
                "nr_rsrp": (-140.0, -40.0),
                "nr_rsrq": (-40.0, 0.0),
                "nr_sinr": (-30.0, 50.0),
            }
            for field_name, (lo, hi) in nr_ranges.items():
                if field_name in cleaned and cleaned[field_name] is not None:
                    raw_val = cleaned[field_name]
                    try:
                        if isinstance(raw_val, bool):
                            raise ValueError("bool is not a valid RF value")
                        num = float(raw_val)
                        if not math.isfinite(num) or not (lo <= num <= hi):
                            raise ValueError(f"{field_name} out of [{lo}, {hi}]")
                    except (TypeError, ValueError):
                        cleaned[field_name] = None

            if "connection_mode" in cleaned and cleaned["connection_mode"] is not None:
                mode = cleaned["connection_mode"]
                if not isinstance(mode, str) or mode not in {"LTE", "NSA", "SA", "unknown"}:
                    cleaned["connection_mode"] = None

            return super().to_internal_value(cleaned)
        self._nulled_pressure_count = 0
        return super().to_internal_value(data)

    def validate_rsrp(self, value):
        if not math.isfinite(value) or not (-140.0 <= value <= -40.0):
            raise serializers.ValidationError(
                f"RSRP {value} dBm is outside plausible range [-140, -40]."
            )
        return value

    def validate_altitude(self, value):
        if not math.isfinite(value) or not (0.0 <= value <= 1000.0):
            raise serializers.ValidationError(
                f"Altitude {value} m must be a finite number between 0 and 1000."
            )
        return value

    def validate_rsrq(self, value):
        if value is not None and (not math.isfinite(value) or not (-40.0 <= value <= 0.0)):
            raise serializers.ValidationError(
                f"RSRQ {value} dB must be a finite number between -40 and 0."
            )
        return value

    def validate_sinr(self, value):
        if value is not None and (not math.isfinite(value) or not (-30.0 <= value <= 50.0)):
            raise serializers.ValidationError(
                f"SINR {value} dB must be a finite number between -30 and 50."
            )
        return value

    def validate_longitude(self, value):
        if not math.isfinite(value) or not (-180.0 <= value <= 180.0):
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value

    def validate_latitude(self, value):
        if not math.isfinite(value) or not (-90.0 <= value <= 90.0):
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_timestamp(self, value):
        now = timezone.now()
        if value > now + timedelta(minutes=5):
            raise serializers.ValidationError("Timestamp cannot be in the future.")
        if value < now - timedelta(days=90):
            raise serializers.ValidationError("Timestamp cannot be older than 90 days.")
        return value

    def validate(self, attrs):
        lon = attrs.pop("longitude")
        lat = attrs.pop("latitude")
        attrs["location"] = Point(lon, lat, srid=4326)
        # FR-2: Always derive canonical altitude_band from raw altitude
        if "altitude" in attrs:
            attrs["altitude_band"] = classify_altitude_band(attrs["altitude"])
        return attrs


class MeasurementBatchSerializer(serializers.Serializer):
    """FR-3: Accept readings in batches."""
    readings = MeasurementSerializer(many=True)

    def validate_readings(self, value):
        if not value:
            raise serializers.ValidationError("Batch must contain at least one reading.")
        if len(value) > 1000:
            raise serializers.ValidationError("Maximum 1000 readings per batch.")
        request = self.context.get("request")
        if request and getattr(request.user, "is_authenticated", False):
            if getattr(request.user, "is_flagged", False) or getattr(request.user, "reputation_weight", 1.0) <= 0:
                raise serializers.ValidationError("Contributor account is flagged or suspended.")
        return value

    def create(self, validated_data):
        contributor = self.context["request"].user
        readings = validated_data["readings"]
        resolution = getattr(settings, "H3_RESOLUTION", 8)

        objs = []
        for reading in readings:
            loc = reading.get("location")
            h3_index = ""
            if loc:
                h3_index = latlng_to_cell(loc.y, loc.x, resolution)
            if not reading.get("altitude_band") and "altitude" in reading:
                reading["altitude_band"] = classify_altitude_band(reading["altitude"])
            objs.append(Measurement(contributor=contributor, h3_index=h3_index, **reading))

        return Measurement.objects.bulk_create(objs, batch_size=200)


class MeasurementReadSerializer(GeoFeatureModelSerializer):
    """GeoJSON output for measurement reads."""
    class Meta:
        model = Measurement
        geo_field = "location"
        fields = [
            "id", "timestamp", "altitude", "altitude_band",
            "raw_pressure_hpa", "reference_pressure_hpa",
            "rsrp", "rsrq", "sinr", "h3_index",
        ]


