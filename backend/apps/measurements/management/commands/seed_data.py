"""
Management command: seed the database with realistic synthetic data
for the Gachibowli–Kondapur corridor in Hyderabad.

Usage: python manage.py seed_data [--count 500]
"""
import random
from datetime import datetime, timezone, timedelta
from django.core.management.base import BaseCommand
from django.contrib.gis.geos import Point
from django.conf import settings

from apps.accounts.models import Contributor, ContributorRole
from apps.measurements.models import Measurement
from apps.cells.models import CellStat, AirspaceZone
from apps.cells.tasks import _aggregate_cell
from apps.cells.h3_utils import latlng_to_cell


# Gachibowli to Kondapur bounding box
LAT_MIN, LAT_MAX = 17.420, 17.470
LON_MIN, LON_MAX = 78.330, 78.380

ALTITUDE_BANDS = ["0", "30", "60", "90", "120"]
OPERATORS = ["Airtel", "Jio", "BSNL", "Vi"]
DEVICES = ["Pixel 7", "Pixel 6a", "Samsung S23", "OnePlus 11", "Redmi Note 12"]
BANDS = ["B3", "B40", "B41", "n78", "B1"]
NETWORK_TYPES = ["LTE", "LTE", "LTE", "NR"]  # LTE is more common

# Signal gets worse at higher altitudes in some cells (simulating dead patches)
def _rsrp_for_band(altitude_band: str) -> float:
    """Synthetic RSRP: ground is better, 90m has dead patches."""
    base = random.gauss(-85, 12)
    degradation = {
        "0": 0,
        "30": random.gauss(-2, 3),
        "60": random.gauss(-5, 5),
        "90": random.gauss(-12, 8),   # Noticeable degradation
        "120": random.gauss(-15, 10),
    }.get(altitude_band, 0)
    return max(-140.0, min(-40.0, base + degradation))


class Command(BaseCommand):
    help = "Seed the database with synthetic AltiSignal measurements for Hyderabad."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, default=500, help="Number of measurements to create.")
        parser.add_argument("--contributors", type=int, default=5, help="Number of contributor accounts.")

    def handle(self, *args, **options):
        from django.conf import settings
        from django.core.management.base import CommandError
        import os
        import secrets

        if not getattr(settings, "DEBUG", False):
            raise CommandError(
                "seed_data is disabled when DEBUG=False to prevent seeding dev accounts in production."
            )

        n_measurements = options["count"]
        n_contributors = options["contributors"]
        dev_password = os.environ.get("SEED_CONTRIBUTOR_PASSWORD") or secrets.token_urlsafe(12)

        self.stdout.write("Creating contributors...")
        contributors = []
        for i in range(n_contributors):
            username = f"contributor_{i+1}"
            if Contributor.objects.filter(username=username).exists():
                contributors.append(Contributor.objects.get(username=username))
                continue
            c = Contributor.objects.create_user(
                username=username,
                email=f"{username}@altisignal.dev",
                password=dev_password,
                organisation="KL University" if i == 0 else random.choice(["NCC Cadet", "GITAM", "IIIT-H"]),
                role=ContributorRole.CONTRIBUTOR,
            )
            contributors.append(c)
            self.stdout.write(f"  Created: {username}")

        admin_password = os.environ.get("SEED_ADMIN_PASSWORD")
        if admin_password and not Contributor.objects.filter(username="admin").exists():
            Contributor.objects.create_superuser(
                username="admin",
                email="admin@altisignal.dev",
                password=admin_password,
                role=ContributorRole.ADMIN,
            )
            self.stdout.write("  Created: admin (superuser from SEED_ADMIN_PASSWORD)")

        self.stdout.write(f"\nCreating {n_measurements} measurements...")
        base_time = datetime.now(timezone.utc) - timedelta(days=7)
        measurements = []

        for i in range(n_measurements):
            lat = random.uniform(LAT_MIN, LAT_MAX)
            lon = random.uniform(LON_MIN, LON_MAX)
            altitude_band = random.choice(ALTITUDE_BANDS)
            altitude_m = {
                "0": random.uniform(0, 15),
                "30": random.uniform(15, 45),
                "60": random.uniform(45, 75),
                "90": random.uniform(75, 105),
                "120": random.uniform(105, 150),
            }[altitude_band]

            rsrp = _rsrp_for_band(altitude_band)
            rsrq = random.gauss(-10, 3)
            rsrq = max(-20.0, min(0.0, rsrq))
            sinr = random.gauss(5, 8)
            sinr = max(-20.0, min(40.0, sinr))

            resolution = getattr(settings, "H3_RESOLUTION", 8)
            h3_idx = latlng_to_cell(lat, lon, resolution)

            m = Measurement(
                contributor=random.choice(contributors),
                timestamp=base_time + timedelta(seconds=i * 2),
                location=Point(lon, lat, srid=4326),
                altitude=altitude_m,
                altitude_band=altitude_band,
                h3_index=h3_idx,
                rsrp=round(rsrp, 1),
                rsrq=round(rsrq, 1),
                sinr=round(sinr, 1),
                cell_id=str(random.randint(100000, 999999)),
                pci=random.randint(0, 503),
                band=random.choice(BANDS),
                network_type=random.choice(NETWORK_TYPES),
                device_model=random.choice(DEVICES),
                operator=random.choice(OPERATORS),
            )
            measurements.append(m)

        Measurement.objects.bulk_create(measurements, batch_size=200)

        # Aggregate measurements into CellStat
        self.stdout.write("Aggregating measurements into H3 cells...")
        threshold = getattr(settings, "LINK_LOSS_RSRP_THRESHOLD", -110)
        unique_cells = {(m.h3_index, m.altitude_band) for m in measurements if m.h3_index}
        for h3_idx, band in unique_cells:
            _aggregate_cell(h3_idx, band, threshold, Measurement, CellStat)

        self.stdout.write(self.style.SUCCESS(
            f"\n✅ Seeded {n_measurements} measurements ({len(unique_cells)} H3 cell-band pairs) from {n_contributors} contributors."
        ))

        if AirspaceZone.objects.count() == 0:
            # Official DigitalSky-style concentric airport rings across major Indian airports
            airports = [
                ("Begumpet Airport (VOHY)", 78.4675, 17.4531, True),
                ("RGIA Shamshabad (VOHS)", 78.4294, 17.2403, False),
                ("Kempegowda Intl (VOBL)", 77.7066, 13.1986, True),
                ("CSMIA Mumbai (VABB)", 72.8656, 19.0896, False),
                ("IGI Delhi (VIDP)", 77.1000, 28.5562, True),
                ("Chennai Intl (VOMM)", 80.1636, 12.9941, False),
                ("Netaji Subhas Kolkata (VECC)", 88.4467, 22.6547, False),
                ("Vijayawada Airport (VOBZ)", 80.7968, 16.5304, False),
                ("Sardar Vallabhbhai Ahmedabad (VAAH)", 72.6347, 23.0772, False),
                ("Cochin Intl (VOCI)", 76.4019, 10.1520, False),
                ("Chaudhary Charan Singh Lucknow (VILK)", 80.8893, 26.7606, False),
                ("Chandigarh Intl (VICG)", 76.7885, 30.6735, False),
                ("Lokpriya Gopinath Guwahati (VEGT)", 91.5859, 26.1061, False),
                ("Biju Patnaik Bhubaneswar (VEBS)", 85.8178, 20.2444, False),
                ("Dr. Babasaheb Ambedkar Nagpur (VANP)", 79.0472, 21.0922, False),
            ]
            zones = []
            for label, lon, lat, include_outer_rings in airports:
                pt = Point(lon, lat, srid=4326)
                zones.append(
                    AirspaceZone(
                        name=f"{label} 0-5km Red Zone [Derived]",
                        zone_type=AirspaceZone.ZONE_RED_NFZ,
                        geometry=pt.buffer(5.0 / 111.32),
                        max_altitude_m=0,
                        rule_citation=f"DGCA Drone Rules 2021 — Red Zone within 5 km of {label} perimeter (derived)",
                    )
                )
                if include_outer_rings:
                    zones.append(
                        AirspaceZone(
                            name=f"{label} 5-8km Yellow Zone [Derived]",
                            zone_type=AirspaceZone.ZONE_YELLOW_AUTH,
                            geometry=pt.buffer(8.0 / 111.32).difference(pt.buffer(5.0 / 111.32)),
                            max_altitude_m=0,
                            rule_citation=f"DGCA DigitalSky Airport Yellow [5-8] km ({label}) — ATC permission required from 0 m AGL",
                        )
                    )
                    zones.append(
                        AirspaceZone(
                            name=f"{label} 8-12km Yellow >60m [Derived]",
                            zone_type=AirspaceZone.ZONE_YELLOW_AUTH,
                            geometry=pt.buffer(12.0 / 111.32).difference(pt.buffer(8.0 / 111.32)),
                            max_altitude_m=60,
                            rule_citation=f"DGCA DigitalSky Airport Yellow [8-12] km ({label}) — Green up to 60 m (200 ft), ATC required above 60 m",
                        )
                    )
            zones.append(
                AirspaceZone(
                    name="Gachibowli Temporary VIP Notice [Sample · 1.2 km Radius]",
                    zone_type=AirspaceZone.ZONE_TEMP_NOTICE,
                    geometry=Point(78.3410, 17.4290, srid=4326).buffer(1.2 / 111.32),
                    max_altitude_m=30,
                    rule_citation="Sample Temporary Notice (1.2 km radius) — restricted above 30 m AGL during active window",
                    starts_at=datetime.now(timezone.utc) - timedelta(hours=2),
                    ends_at=datetime.now(timezone.utc) + timedelta(hours=12),
                )
            )
            military_zones = [
                ("Hakimpet Air Force Station (Military · 5 km Radius)", 78.5240, 17.5533, 5.0),
                ("Dundigal Air Force Academy (Military · 8 km Radius)", 78.4034, 17.6292, 8.0),
                ("Golconda Military Garrison (Military · 2.5 km Radius)", 78.4011, 17.3833, 2.5),
                ("Yelahanka Air Force Station Bengaluru (Military · 5 km Radius)", 77.6061, 13.1355, 5.0),
                ("Hindon Air Force Station Delhi NCR (Military · 5 km Radius)", 77.3600, 28.7077, 5.0),
                ("Lohegaon Air Force Station Pune (Military · 5 km Radius)", 73.9197, 18.5822, 5.0),
                ("INS Hansa Naval Air Station Goa (Military · 5 km Radius)", 73.8314, 15.3808, 5.0),
            ]
            for label, lon, lat, radius_km in military_zones:
                zones.append(
                    AirspaceZone(
                        name=label,
                        zone_type=AirspaceZone.ZONE_RED_NFZ,
                        geometry=Point(lon, lat, srid=4326).buffer(radius_km / 111.32),
                        max_altitude_m=0,
                        rule_citation=(
                            f"MoD / DGCA Restricted Military Airspace ({radius_km:g} km radius, 0 m max AGL). "
                            "Unauthorized entry triggers immediate breach alert and legal action."
                        ),
                    )
                )
            AirspaceZone.objects.bulk_create(zones)
            self.stdout.write(f"   Seeded {len(zones)} DigitalSky-style AirspaceZone rings.")

        self.stdout.write("   Create a superuser manually via: python manage.py createsuperuser")
