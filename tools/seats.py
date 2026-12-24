"""Koltuk yerlerini ve taban yüksekliğini modelleri yeniden üretmeden models/trams.json'a yazar."""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools/blender"))
from tram_specs import SPECS, seat_places  # noqa: E402

path = ROOT / "models/trams.json"
layouts = json.loads(path.read_text(encoding="utf8"))
path.write_text(json.dumps({k: {**v, "floor": SPECS[k]["floor"], "seats": seat_places(SPECS[k])} for k, v in layouts.items()}), encoding="utf8")
print({k: len(seat_places(SPECS[k])) for k in layouts})
