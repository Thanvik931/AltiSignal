"""
Management command: load DigitalSky-style AirspaceZone rings using true geodesic
metre buffers (PostGIS geography) so east-west and north-south radii are accurate
at any latitude. Safe to run in production (DEBUG=False).

Usage: python manage.py load_airspace_zones [--reset] [--include-sample]
"""
from datetime import datetime, timedelta, timezone
from django.conf import settings
from django.contrib.gis.geos import GEOSGeometry
from django.core.management.base import BaseCommand
from django.db import connection

from apps.cells.models import AirspaceZone


def geodesic_buffer_geom(lon: float, lat: float, radius_m: float) -> GEOSGeometry:
    """Return an SRID 4326 polygon buffered by `radius_m` true metres via PostGIS geography."""
    with connection.cursor() as cur:
        cur.execute(
            "SELECT ST_AsEWKT(ST_Buffer(ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, %s)::geometry)",
            [lon, lat, radius_m],
        )
        ewkt = cur.fetchone()[0]
    return GEOSGeometry(ewkt, srid=4326)


AIRPORTS = [
    ("Shamshabad RGIA (VOHS)", 78.4294, 17.2403, True),
    ("Begumpet Airport (VOHY)", 78.4675, 17.4531, True),
    ("Indira Gandhi Intl Delhi (VIDP)", 77.1025, 28.5562, True),
    ("Chhatrapati Shivaji Mumbai (VABB)", 72.8679, 19.0896, True),
    ("Kempegowda Intl Bengaluru (VOBL)", 77.7066, 13.1986, True),
    ("Chennai Intl (VOMM)", 80.1693, 12.9941, True),
    ("Netaji Subhas Chandra Bose Kolkata (VECC)", 88.4467, 22.6547, True),
    ("Pune Airport (VAPO)", 73.9197, 18.5822, False),
    ("Goa Dabolim (VOGO)", 73.8314, 15.3808, False),
    ("Jaipur Intl (VIJP)", 75.8122, 26.8242, False),
    ("Visakhapatnam Airport (VOVZ)", 83.2245, 17.7212, False),
    ("Tirupati Airport (VOTP)", 79.5433, 13.6325, False),
    ("Vijayawada Airport (VOBZ)", 80.7968, 16.5304, False),
    ("Sardar Vallabhbhai Ahmedabad (VAAH)", 72.6347, 23.0772, False),
    ("Cochin Intl (VOCI)", 76.4019, 10.1520, False),
    ("Chaudhary Charan Singh Lucknow (VILK)", 80.8893, 26.7606, False),
    ("Chandigarh Intl (VICG)", 76.7885, 30.6735, False),
    ("Lokpriya Gopinath Guwahati (VEGT)", 91.5859, 26.1061, False),
    ("Biju Patnaik Bhubaneswar (VEBS)", 85.8178, 20.2444, False),
    ("Dr. Babasaheb Ambedkar Nagpur (VANP)", 79.0472, 21.0922, False),
]

MILITARY_ZONES = [
    ("Hakimpet Air Force Station (Military · 5 km Radius)", 78.5240, 17.5533, 5000.0),
    ("Dundigal Air Force Academy (Military · 8 km Radius)", 78.4034, 17.6292, 8000.0),
    ("Golconda Military Garrison (Military · 2.5 km Radius)", 78.4011, 17.3833, 2500.0),
    ("Yelahanka Air Force Station Bengaluru (Military · 5 km Radius)", 77.6061, 13.1355, 5000.0),
    ("Hindon Air Force Station Delhi NCR (Military · 5 km Radius)", 77.3600, 28.7077, 5000.0),
    ("Lohegaon Air Force Station Pune (Military · 5 km Radius)", 73.9197, 18.5822, 5000.0),
    ("INS Hansa Naval Air Station Goa (Military · 5 km Radius)", 73.8314, 15.3808, 5000.0),
]


class Command(BaseCommand):
    help = "Load geodesic-metre AirspaceZone rings (safe for production DEBUG=False)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing AirspaceZones before loading.")
        parser.add_argument("--include-sample", action="store_true", help="Include sample temporary VIP notice.")

    def handle(self, *args, **options):
        if options["reset"]:
            deleted, _ = AirspaceZone.objects.all().delete()
            self.stdout.write(f"Deleted {deleted} existing AirspaceZone rows.")
        elif AirspaceZone.objects.exists():
            self.stdout.write("AirspaceZones already present (pass --reset to rebuild).")
            return

        zones = []
        for label, lon, lat, include_outer_rings in AIRPORTS:
            buf5 = geodesic_buffer_geom(lon, lat, 5000.0)
            zones.append(
                AirspaceZone(
                    name=f"{label} 0-5km Red Zone [Derived]",
                    zone_type=AirspaceZone.ZONE_RED_NFZ,
                    geometry=buf5,
                    max_altitude_m=0,
                    rule_citation=f"DGCA Drone Rules 2021 — Red Zone within 5 km of {label} perimeter (derived)",
                )
            )
            if include_outer_rings:
                buf8 = geodesic_buffer_geom(lon, lat, 8000.0)
                buf12 = geodesic_buffer_geom(lon, lat, 12000.0)
                zones.append(
                    AirspaceZone(
                        name=f"{label} 5-8km Yellow Zone [Derived]",
                        zone_type=AirspaceZone.ZONE_YELLOW_AUTH,
                        geometry=buf8.difference(buf5),
                        max_altitude_m=0,
                        rule_citation=f"DGCA DigitalSky Airport Yellow [5-8] km ({label}) — ATC permission required from 0 m AGL",
                    )
                )
                zones.append(
                    AirspaceZone(
                        name=f"{label} 8-12km Yellow >60m [Derived]",
                        zone_type=AirspaceZone.ZONE_YELLOW_AUTH,
                        geometry=buf12.difference(buf8),
                        max_altitude_m=60,
                        rule_citation=f"DGCA DigitalSky Airport Yellow [8-12] km ({label}) — Green up to 60 m (200 ft), ATC required above 60 m",
                    )
                )

        for label, lon, lat, radius_m in MILITARY_ZONES:
            zones.append(
                AirspaceZone(
                    name=label,
                    zone_type=AirspaceZone.ZONE_RED_NFZ,
                    geometry=geodesic_buffer_geom(lon, lat, radius_m),
                    max_altitude_m=0,
                    rule_citation=(
                        f"MoD / DGCA Restricted Military Airspace ({radius_m / 1000.0:g} km radius, 0 m max AGL). "
                        "Unauthorized entry triggers immediate breach alert and legal action."
                    ),
                )
            )

        if options["include_sample"] or getattr(settings, "DEBUG", False):
            zones.append(
                AirspaceZone(
                    name="Gachibowli Temporary VIP Notice [Sample · 1.2 km Radius]",
                    zone_type=AirspaceZone.ZONE_TEMP_NOTICE,
                    geometry=geodesic_buffer_geom(78.3410, 17.4290, 1200.0),
                    max_altitude_m=30,
                    rule_citation="Sample Temporary Notice (1.2 km radius) — restricted above 30 m AGL during active window",
                    starts_at=datetime.now(timezone.utc) - timedelta(hours=2),
                    ends_at=datetime.now(timezone.utc) + timedelta(hours=12),
                )
            )

        now = datetime.now(timezone.utc)
        for z in zones:
            z.source = "AltiSignal Derived (DGCA Drone Rules 2021)"
            z.source_url = "https://digitalsky.dgca.gov.in/home"
            z.data_version = "2026.1"
            z.last_verified_at = now
            z.is_authoritative = False

        AirspaceZone.objects.bulk_create(zones)
        self.stdout.write(f"Loaded {len(zones)} geodesic AirspaceZone rings.")
