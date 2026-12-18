"""
CellStat model — H3-aggregated statistics per altitude band.
ModelRun — ML model metadata.
"""
from django.contrib.gis.db import models


class CellStat(models.Model):
    """
    Aggregated signal statistics for one H3 hexagon at one altitude band.
    Updated by Celery tasks after new measurements arrive.

    FR-7: GET /cells?bbox=&altitude= returns these records.
    FR-8: gap view uses ground_rsrp vs altitude_rsrp difference.
    """
    h3_index = models.CharField(max_length=20, db_index=True)
    altitude_band = models.CharField(max_length=3, db_index=True)

    # Geometry for spatial queries (centroid of H3 hex)
    centroid = models.PointField(srid=4326, null=True)

    # Aggregated metrics
    count = models.PositiveIntegerField(default=0)
    mean_rsrp = models.FloatField(null=True)
    p10_rsrp = models.FloatField(null=True, help_text="10th percentile RSRP")
    p50_rsrp = models.FloatField(null=True, help_text="Median RSRP")
    variance_rsrp = models.FloatField(null=True)
    mean_rsrq = models.FloatField(null=True)
    mean_sinr = models.FloatField(null=True)
    fraction_below_threshold = models.FloatField(
        null=True,
        help_text="Fraction of readings where RSRP < LINK_LOSS_RSRP_THRESHOLD",
    )
    confidence = models.FloatField(
        null=True,
        help_text="Statistical confidence score 0–1 based on sample count",
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "cell_stats"
        unique_together = [("h3_index", "altitude_band")]
        ordering = ["-updated_at"]

    def __str__(self):
        return f"CellStat(h3={self.h3_index}, band={self.altitude_band}, mean_rsrp={self.mean_rsrp})"


class ModelRun(models.Model):
    """Tracks ML model training runs."""
    version = models.CharField(max_length=50, unique=True)
    training_date = models.DateTimeField()
    auc_score = models.FloatField(null=True)
    baseline_auc = models.FloatField(null=True)
    n_training_samples = models.PositiveIntegerField(default=0)
    feature_list = models.JSONField(default=list)
    hyperparameters = models.JSONField(default=dict)
    model_path = models.CharField(max_length=500, blank=True)
    is_active = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "model_runs"
        ordering = ["-training_date"]

    def __str__(self):
        return f"ModelRun(v={self.version}, AUC={self.auc_score})"


class RouteQuery(models.Model):
    """Logs route-risk query requests and results."""
    route_geometry = models.LineStringField(srid=4326)
    altitude_band = models.CharField(max_length=3)
    result = models.JSONField(default=dict)
    model_run = models.ForeignKey(
        ModelRun, null=True, on_delete=models.SET_NULL, related_name="route_queries"
    )
    latency_ms = models.PositiveIntegerField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "route_queries"
        ordering = ["-created_at"]


class AirspaceZone(models.Model):
    """
    Airspace restriction / temporary notice zone for combined Mission Briefs.
    Combines regulatory geometry checks (inspired by SkyClear) with
    AltiSignal's 3D RF coverage predictions.
    """
    ZONE_RED_NFZ = "RED_NFZ"
    ZONE_YELLOW_AUTH = "YELLOW_AUTH"
    ZONE_TEMP_NOTICE = "TEMP_NOTICE"
    ZONE_CHOICES = [
        (ZONE_RED_NFZ, "Prohibited / No-Fly Zone"),
        (ZONE_YELLOW_AUTH, "Permission / Altitude Restricted"),
        (ZONE_TEMP_NOTICE, "Temporary Restriction Notice"),
    ]

    name = models.CharField(max_length=150)
    zone_type = models.CharField(max_length=20, choices=ZONE_CHOICES, db_index=True)
    geometry = models.PolygonField(srid=4326)
    max_altitude_m = models.PositiveIntegerField(
        default=0,
        help_text="Maximum permitted AGL altitude in metres (0 = completely prohibited).",
    )
    rule_citation = models.CharField(max_length=300)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    source = models.CharField(max_length=120, default="AltiSignal Derived (DGCA Drone Rules 2021)")
    source_url = models.CharField(max_length=300, default="https://digitalsky.dgca.gov.in/home")
    data_version = models.CharField(max_length=40, default="2026.1")
    last_verified_at = models.DateTimeField(null=True, blank=True)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_authoritative = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "airspace_zones"
        ordering = ["name"]

    def __str__(self):
        return f"AirspaceZone({self.name}, {self.zone_type})"


class KnowledgeChunk(models.Model):
    """
    Indexed regulatory (DGCA Drone Rules 2021) and RF engineering (3GPP TR 36.777)
    passages for AltiSignal's Retrieval-Augmented Generation (RAG) Flight Copilot.
    """
    doc_id = models.CharField(max_length=64, unique=True)
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=40, db_index=True)
    altitude_tags = models.JSONField(default=list)
    zone_tags = models.JSONField(default=list)
    content = models.TextField()
    source_url = models.CharField(max_length=300, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "knowledge_chunks"
        ordering = ["doc_id"]

    def __str__(self):
        return f"KnowledgeChunk({self.doc_id}: {self.title})"


class DroneSession(models.Model):
    """
    Live drone flight session pairing the Laptop Map (/map) with the
    dedicated Mobile Controller (/controller) via a short-lived signed token.
    """
    session_id = models.CharField(max_length=24, unique=True, db_index=True)
    owner = models.ForeignKey(
        "accounts.Contributor",
        on_delete=models.CASCADE,
        related_name="drone_sessions",
    )
    pair_token_hash = models.CharField(max_length=64)
    lat = models.FloatField()
    lng = models.FloatField()
    home_lat = models.FloatField()
    home_lng = models.FloatField()
    alt_m = models.FloatField(default=30.0)
    speed_mps = models.FloatField(default=0.0)
    heading_deg = models.FloatField(default=0.0)
    battery_pct = models.FloatField(default=98.0)
    rsrp_dbm = models.FloatField(default=-78.0)
    airspace_status = models.CharField(max_length=16, default="ok")
    zone_name = models.CharField(max_length=200, blank=True)
    phase = models.CharField(max_length=16, default="airborne")
    expires_at = models.DateTimeField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "drone_sessions"
        ordering = ["-updated_at"]

    def __str__(self):
        return f"DroneSession({self.session_id}, phase={self.phase})"
