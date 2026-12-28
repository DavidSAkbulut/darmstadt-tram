"""Şeritlerin raya fazla yaklaştığı yerler: rayın dibinde biten şerit kısalır, ortak raydan ayrılırken karşı rayı kesen şeride durma çizgisi konur.
Tek başına da çalışır: python tools/lane_ends.py, hazır data/map.json'u düzeltir."""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
from shapely.ops import unary_union

BESIDE = 3.6      # metre; rayın eksenine bundan yakın biten şeritte otobüs tramvaya değer
SHORT = 30        # bundan uzun yan yanalık ortak raydır, dokunulmaz
APART = 2.7       # karşı rayın eksenine bundan yakın araç tramvayın yolundadır
AHEAD = 3         # durma çizgisinin payı
NARROW = 2        # bu geçidi yalnız kesilen raydaki tramvay kapatır; yandaki ray üç metre ötededir
POST = 5.4        # sinyal direğinin şeride uzaklığı


def _cut(p, end):
    line = LineString(p); return [q for q in p if line.project(Point(q)) <= end]


def _trimmed(lane, rails):
    if lane.get("y"): return lane
    line = LineString(lane["p"]); back = 0
    while back <= SHORT and back < line.length and line.interpolate(line.length - back).distance(rails) < BESIDE: back += 1
    if not 0 < back <= SHORT or any(x[1] > line.length - back for x in lane["x"]): return lane
    return lane | dict(p=_cut(lane["p"], line.length - back))


def _against(line, s, track, t):
    a, b, u, v = line.interpolate(s - 2), line.interpolate(s + 2), track.interpolate(t - 2), track.interpolate(t + 2)
    return (b.x - a.x) * (v.x - u.x) + (b.y - a.y) * (v.y - u.y) < 0


def _crossing(lane, tracks):
    """Işıksız geçilen karşı ray: (şeritteki yer, ray) ya da None"""
    if lane.get("y"): return None
    line = LineString(lane["p"])
    for track in tracks:
        hit = line.intersection(track)
        for q in getattr(hit, "geoms", [hit]):
            if q.is_empty: continue
            q = Point(q.coords[0]); s = line.project(q)
            if s > SHORT and s < line.length - SHORT and not any(x[0] - 1 <= s <= x[1] + 2 for x in lane["x"]) and _against(line, s, track, track.project(q)): return s, track
    return None


def _guarded(lane, s, track, node):
    """Şeride durma çizgisi, haritaya kavşak ekler"""
    line = LineString(lane["p"]); near = lambda at: line.interpolate(at).distance(track) < APART
    a = b = s
    while near(a): a -= .5
    while near(b): b += .5
    stop = a - AHEAD; p, q = line.interpolate(stop), line.interpolate(stop + 1)
    post = (p.x - (q.y - p.y) * POST, p.y + (q.x - p.x) * POST)
    lo, hi = sorted(track.project(line.interpolate(k)) for k in (a, b)); n = max(2, math.ceil((hi - lo) / 3)); c = line.interpolate(s)
    points = [[round(g.x, 1), round(g.y, 1)] for g in (track.interpolate(lo + (hi - lo) * k / n) for k in range(n + 1))]
    x = sorted([*lane["x"], [round(stop, 1), round(b + 4, 1), node, 0, 1, round(post[0], 1), round(post[1], 1)]])
    return lane | dict(x=x), [round(c.x, 1), round(c.y, 1), points, NARROW]


def tidy(lanes, nodes, routes):
    tracks = [LineString(r["pts"]) for r in routes.values()]; rails = unary_union(tracks); nodes = list(nodes); out = []
    for lane in (_trimmed(l, rails) for l in lanes):
        while (hit := _crossing(lane, tracks)): lane, node = _guarded(lane, *hit, len(nodes)); nodes.append(node)
        out.append(lane)
    return out, nodes


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "data/map.json"; data = json.loads(path.read_text("utf8"))
    lanes, nodes = tidy(data["lanes"], data["nodes"], data["routes"])
    print([(i, len(a["p"]), len(b["p"]), b["x"]) for i, (a, b) in enumerate(zip(data["lanes"], lanes)) if a != b], nodes[len(data["nodes"]):])
    path.write_text(json.dumps(data | dict(lanes=lanes, nodes=nodes), ensure_ascii=False, separators=(",", ":")), "utf8")
