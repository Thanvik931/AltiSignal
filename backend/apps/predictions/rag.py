"""
Hybrid RAG (Retrieval-Augmented Generation) engine for AltiSignal Flight Copilot.

Combines scikit-learn TF-IDF cosine similarity over PostgreSQL `KnowledgeChunk`
passages with metadata boosting (altitude band, airspace zone type, RF risk)
and live PostGIS viewport telemetry so every answer is grounded and cited.
"""
import logging
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from apps.cells.models import CellStat, KnowledgeChunk

logger = logging.getLogger(__name__)

# Authoritative passages grounded in DGCA Drone Rules 2021 & 3GPP TR 36.777
SEED_KNOWLEDGE_CHUNKS: list[dict[str, Any]] = [
    {
        "doc_id": "dgca-green-zone",
        "title": "DGCA Green Zone — 120 m (400 ft) Ceiling",
        "category": "DGCA_RULE",
        "altitude_tags": ["0", "30", "60", "90", "120"],
        "zone_tags": ["GREEN"],
        "content": (
            "Under India's Drone Rules 2021, a Green Zone is airspace up to 400 feet (120 meters) AGL "
            "that has not been designated as a Red or Yellow Zone on the DigitalSky map. "
            "Between 8 km and 12 km from an operational airport perimeter, the Green Zone ceiling drops to "
            "200 feet (60 meters) AGL. No prior flight permission is required inside a Green Zone."
        ),
        "source_url": "https://digitalsky.dgca.gov.in",
    },
    {
        "doc_id": "dgca-yellow-zone",
        "title": "DGCA Yellow Zone — ATC Permission Required",
        "category": "DGCA_RULE",
        "altitude_tags": ["60", "90", "120"],
        "zone_tags": ["YELLOW_AUTH", "TEMP_NOTICE"],
        "content": (
            "A Yellow Zone is controlled airspace where drone operations require prior Air Traffic Control (ATC) "
            "permission via the DigitalSky portal. Airspace above 120 m (400 ft) in a Green Zone, or above "
            "60 m (200 ft) within 8–12 km of an airport, is classified as a Yellow Zone."
        ),
        "source_url": "https://digitalsky.dgca.gov.in",
    },
    {
        "doc_id": "dgca-red-zone",
        "title": "DGCA Red Zone — Strictly Prohibited",
        "category": "DGCA_RULE",
        "altitude_tags": ["0", "30", "60", "90", "120"],
        "zone_tags": ["RED_NFZ"],
        "content": (
            "Red Zones are strictly no-fly areas covering airport perimeters (within 5 km), international borders, "
            "military installations, and vital government or strategic facilities. Drone flights in a Red Zone "
            "are prohibited unless explicit Central Government authorization is granted."
        ),
        "source_url": "https://digitalsky.dgca.gov.in",
    },
    {
        "doc_id": "dgca-uin-rpc",
        "title": "UIN Registration & Remote Pilot Certificate (RPC)",
        "category": "DGCA_RULE",
        "altitude_tags": ["0", "30", "60", "90", "120"],
        "zone_tags": ["GREEN", "YELLOW_AUTH", "RED_NFZ"],
        "content": (
            "Every unmanned aircraft in India (except Nano drones <= 250 g used non-commercially) must obtain "
            "a Unique Identification Number (UIN) on DigitalSky before flight. Commercial Micro/Small/Medium "
            "operations also require a valid Remote Pilot Certificate (RPC) from a DGCA-authorized RPTO."
        ),
        "source_url": "https://digitalsky.dgca.gov.in",
    },
    {
        "doc_id": "3gpp-downtilt",
        "title": "3GPP TR 36.777 — Base Station Downtilt & Sidelobe Nulls",
        "category": "RF_3GPP",
        "altitude_tags": ["60", "90", "120"],
        "zone_tags": [],
        "content": (
            "Terrestrial LTE and 5G NR base-station antennas are mechanically and electrically downtilted "
            "(typically 6 to 10 degrees) to serve street-level users. Above rooftop height (~25–40 m), a drone "
            "leaves the main antenna lobe and enters upper sidelobe nulls, causing sharp RSRP drops even directly "
            "above areas with full ground bars."
        ),
        "source_url": "https://www.3gpp.org/specifications",
    },
    {
        "doc_id": "3gpp-los-interference",
        "title": "3GPP TR 36.777 — High-Altitude Line-of-Sight SINR Degradation",
        "category": "RF_3GPP",
        "altitude_tags": ["60", "90", "120"],
        "zone_tags": [],
        "content": (
            "At 60 m to 120 m AGL, a UAV gains unobstructed Line-of-Sight (LoS) to dozens of neighbouring "
            "co-channel cell towers simultaneously. While raw RSRP from distant towers may look moderate, "
            "inter-cell interference severely degrades SINR and RSRQ, triggering frequent handovers and command-link drops."
        ),
        "source_url": "https://www.3gpp.org/specifications",
    },
    {
        "doc_id": "altisignal-link-loss-threshold",
        "title": "AltiSignal Link-Loss Threshold (-110 dBm RSRP)",
        "category": "SAFETY_PROTOCOL",
        "altitude_tags": ["0", "30", "60", "90", "120"],
        "zone_tags": [],
        "content": (
            "AltiSignal flags readings below -110 dBm RSRP as link-loss risk. Cells where ground RSRP is strong "
            "but altitude RSRP drops by 10 dB or more are highlighted in Gap View. When route link-loss exceeds 40%, "
            "lower the flight altitude to 30 m or 60 m or switch to dual-link RF + LoS telemetry."
        ),
        "source_url": "",
    },
    {
        "doc_id": "altisignal-gcs-control",
        "title": "Pre-Flight Intelligence vs. Live Flight Control (MAVLink / GCS)",
        "category": "SAFETY_PROTOCOL",
        "altitude_tags": ["0", "30", "60", "90", "120"],
        "zone_tags": [],
        "content": (
            "AltiSignal is a pre-flight RF & airspace decision-support platform plus Android RF collector. "
            "Live drone flight control requires a dedicated Ground Control Station (such as QGroundControl or "
            "ArduPilot/PX4 MAVLink telemetry, or DJI Mobile SDK) with an active RF/RC failsafe configured."
        ),
        "source_url": "",
    },
]


def ensure_knowledge_base() -> None:
    """Idempotently seed the KnowledgeChunk table if empty."""
    if KnowledgeChunk.objects.exists():
        return
    KnowledgeChunk.objects.bulk_create(
        [KnowledgeChunk(**item) for item in SEED_KNOWLEDGE_CHUNKS],
        ignore_conflicts=True,
    )


def retrieve_relevant_chunks(
    question: str,
    altitude_band: str = "60",
    zone_types: list[str] | None = None,
    top_k: int = 3,
) -> list[dict[str, Any]]:
    """Hybrid TF-IDF + metadata retrieval over KnowledgeChunk."""
    ensure_knowledge_base()
    chunks = list(KnowledgeChunk.objects.all())
    if not chunks:
        return []

    corpus = [f"{c.title}. {c.content}" for c in chunks]
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
    matrix = vectorizer.fit_transform(corpus + [question])
    sims = cosine_similarity(matrix[-1], matrix[:-1]).flatten()

    zone_set = set(zone_types or [])
    scored = []
    for idx, chunk in enumerate(chunks):
        score = float(sims[idx])
        if altitude_band in (chunk.altitude_tags or []):
            score += 0.08
        if zone_set and zone_set.intersection(set(chunk.zone_tags or [])):
            score += 0.22
        scored.append((score, chunk))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "doc_id": c.doc_id,
            "title": c.title,
            "category": c.category,
            "score": round(s, 4),
            "snippet": c.content,
            "source_url": c.source_url,
        }
        for s, c in scored[:top_k]
    ]


def answer_flight_question(
    question: str,
    altitude_band: str = "60",
    verdict: str | None = None,
    overall_risk: float | None = None,
    airspace_hits: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Generate a grounded, cited pre-flight copilot response combining retrieved
    DGCA/3GPP knowledge chunks with live PostGIS CellStat & Mission Brief context.
    """
    hits = airspace_hits or []
    zone_types = [h.get("zone_type", "") for h in hits if h.get("zone_type")]

    citations = retrieve_relevant_chunks(
        question=question,
        altitude_band=altitude_band,
        zone_types=zone_types,
        top_k=3,
    )

    # Pull live PostGIS aggregate stats for the selected altitude band
    band_stats = CellStat.objects.filter(altitude_band=altitude_band, mean_rsrp__isnull=False)
    cell_count = band_stats.count()
    avg_rsrp = None
    if cell_count > 0:
        vals = list(band_stats.values_list("mean_rsrp", flat=True)[:500])
        avg_rsrp = round(sum(vals) / len(vals), 1)

    lines: list[str] = []
    if verdict:
        risk_pct = f"{round((overall_risk or 0.0) * 100)}%"
        lines.append(
            f"Mission Brief at {altitude_band}m AGL: **{verdict.replace('_', '-')}** "
            f"(RF link-loss risk: {risk_pct})."
        )
    elif avg_rsrp is not None:
        lines.append(
            f"Live telemetry at {altitude_band}m AGL: **{cell_count} mapped H3 cells**, "
            f"network mean RSRP **{avg_rsrp} dBm**."
        )

    if hits:
        zone_names = ", ".join(h.get("name", "Restricted Zone") for h in hits)
        lines.append(f"Airspace overlap detected: {zone_names}.")

    if citations:
        primary = citations[0]
        lines.append(f"**{primary['title']}:** {primary['snippet']}")
        if len(citations) > 1:
            secondary = citations[1]
            lines.append(f"**Related guidance ({secondary['title']}):** {secondary['snippet']}")

    lines.append(
        "Advisory only — always verify live airspace status on DGCA DigitalSky before takeoff."
    )

    answer_text = "\n\n".join(lines)

    # Optional local Ollama synthesis when USE_OLLAMA=True in .env
    from django.conf import settings
    if getattr(settings, "USE_OLLAMA", False) and citations:
        ollama_answer = _try_ollama_synthesis(question, answer_text, citations, settings)
        if ollama_answer:
            answer_text = ollama_answer

    return {
        "answer": answer_text,
        "citations": citations,
        "live_context": {
            "altitude_band": altitude_band,
            "mapped_cells": cell_count,
            "avg_rsrp_dbm": avg_rsrp,
            "verdict": verdict,
        },
    }


def _try_ollama_synthesis(question: str, context_summary: str, citations: list, settings) -> str | None:
    """Optionally refine grounded answer via local Ollama; falls back silently if offline."""
    import json
    import urllib.request

    ollama_url = getattr(settings, "OLLAMA_URL", "http://host.docker.internal:11434").rstrip("/")
    model = getattr(settings, "OLLAMA_MODEL", "qwen2.5:7b")
    prompt = (
        "You are AltiSignal Flight Copilot. Answer concisely using ONLY the verified facts below. "
        "Do not invent rules or numbers.\n\n"
        f"Verified Context:\n{context_summary}\n\n"
        f"Operator Question: {question}"
    )
    try:
        req = urllib.request.Request(
            f"{ollama_url}/api/generate",
            data=json.dumps({"model": model, "prompt": prompt, "stream": False}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            text = (payload.get("response") or "").strip()
            return text or None
    except Exception:
        return None
