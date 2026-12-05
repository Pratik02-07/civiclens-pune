DEPARTMENTS = dict(zip(
    ["Road Department", "Electrical Department", "Drainage / Stormwater Department", "Solid Waste Management (SWM)", "Water Supply Department", "Encroachment / Public Works"],
    ["पथ विभाग", "विद्युत विभाग", "मलनिस्सारण विभाग", "घनकचरा व्यवस्थापन विभाग", "पाणीपुरवठा विभाग", "अतिक्रमण / सार्वजनिक बांधकाम विभाग"],
))
AREAS = {"Hinjewadi Phase 1": (18.586,73.738), "Baner": (18.56,73.786), "Wakad": (18.599,73.763), "Shivajinagar": (18.53,73.847), "Kothrud": (18.507,73.807), "Swargate": (18.501,73.863), "Viman Nagar": (18.567,73.914), "Aundh": (18.559,73.807)}
CONTACT = {"helpline":"1800-1030-222","whatsapp":"+91 88882 51001"}

# Pune administrative ward offices, 2025. OpenCity / Parisar via Bharatlas.
# Source and licensing are documented in HACKATHON.md.
from functools import lru_cache
from pathlib import Path
import json

@lru_cache(maxsize=1)
def ward_features():
    return json.loads(Path(__file__).with_name("wards.geojson").read_text(encoding="utf-8-sig"))["features"]

def ring_contains(ring, x, y):
    inside = False
    previous = ring[-1]
    for point in ring:
        ax, ay = previous[:2]
        bx, by = point[:2]
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            inside = not inside
        previous = point
    return inside

def ward_office(lat, lng):
    if lat is None or lng is None:
        return None
    for feature in ward_features():
        props = feature["properties"]
        if not (props["xmin"] <= lng <= props["xmax"] and props["ymin"] <= lat <= props["ymax"]):
            continue
        geom = feature["geometry"]
        polygons = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for exterior, *holes in polygons:
            if ring_contains(exterior, lng, lat) and not any(ring_contains(h, lng, lat) for h in holes):
                return " ".join(props["Field"].split())
    return None

