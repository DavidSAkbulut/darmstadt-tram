"""Deneysel Linie 11 haritası: python tools/build_map.py --line11. Normal haritaya hiçbir şey eklemez.
Kurgusal ray, durak, köprü ve sinyaller OSM öğesi biçiminde ham veriye katılır; böylece üretecin geri kalanı onları gerçek bir hat gibi işler."""
import math
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union
import line11_track as tr

FILES = ("area_p1.json", "area_p2.json", "area_p3.json")
KEY = "11round"
WEST = box(-2700, 5300, 140, 7600)             # kolun bulunduğu bölge
REACH, BRIDGE_REACH = 130, 165                 # hattın ve köprülerin çevresinde kurulan alan, metre
ASPHALT = box(-560, 5290, 182, 6226)           # rayın cadde asfaltında olduğu mahalle
BALLAST = box(-1330, 6200, -506, 6450)         # Pfungstädter Straße'nin kenarındaki çakıllı yatak
DOWN_TRACK, UP_TRACK = 61339701, 178581821     # Linie 1'in güneye ve kuzeye giden rayı
SWITCH_DOWN, SWITCH_UP = (183.6, 5299.5), (188.0, 5302.0)
KATHARINA = "Katharinenstraße"
KATHARINA_WEST, SHIFT = (180.5, 5282), -8.0    # güneye giden peron makasa yer açmak için kuzeye kayar
ROADS = ("motorway_link", "primary", "secondary", "tertiary")  # arabaların gittiği yollar: tramvayın geçtiği yerde sinyal olur
MOTORWAY_DECK, RAIL_DECK, RAIL_AXIS = 752465454, 9911300, 9911301
RAIL_WEST, RAIL_EAST = (140649298, 156569233, 1209210334, 156569299), (508356441, 180689908, 156569284)  # köprüden geçen iki dış ray
STATION = box(-2492, 7294, -2350, 7352)        # otobüsle tramvayın ortak kullandığı gar: ray asfalttadır
CLOSED = Point(-2408, 7322)                    # peronun kapattığı gar çıkışı; otobüs peronun önünden çıkar
PLATFORM = dict(near=1.32, wide=2.8, long=50)  # ray eksenine uzaklık, en ve boy, metre
# Durak: ad, gidiş peronunun ve dönüş peronunun ortası (x, z). Adlar gerçek otobüs duraklarınındır; karşı peronlar kurgudur.
STOPS = [("Thüringer Straße", (-133, 5722), (-133, 5722)), ("Walther-Rathenau-Straße", (-478, 6071), (-478, 6071)), ("Eberstadt Bahnhof", (-1221, 6368), (-1221, 6368)),
         ("Ostendstraße", (-1718, 6641), (-1718, 6641)), ("Bahnübergang", (-2100, 7062), (-2100, 7062)), ("Pfungstadt Bahnhof", (-2441, 7288), (-2424, 7327))]
LOW = -640                                     # bu x'in batısındaki ana caddeler köprülerin altından geçer
OLD_STATION = {140647052, 377922322, 1480680357, 201322815, 377919108}  # kaldırılan tren istasyonunun barınakları, duvarı ve çatıları
NO_CARS = {337256408, 1136738647, 28267916, 359444115, 377754726, 1077577409, 359444116}  # kavşağın batısındaki dönüş cebi ve Reuterallee'nin başı: orada yalnız tramvay gider
_state = {}


def _polys(g): return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def configure(ln, wt, sh, eb):
    """Üretecin hat, köprü ve yüzey tablolarına bu haritanın girdilerini ekler"""
    _state["lines"] = ln
    sh.BRANCH = sh.BRANCH.union(ASPHALT); wt.BALLAST = wt.BALLAST.union(BALLAST)
    wt.CROSSINGS = [*wt.CROSSINGS, dict(name="A 5 Süd", deck=MOTORWAY_DECK, y=wt.OVER, reach=BRIDGE_REACH, fast=1, picks=lambda t: t.get("ref") == "A 5 Süd"), dict(name="Bahn", deck=RAIL_DECK, y=wt.OVER, reach=BRIDGE_REACH, fast=0, ids={RAIL_AXIS})]
    lanes_of = wt.lanes_of; wt.lanes_of = lambda c, *rest: [] if c["name"] == "Bahn" else lanes_of(c, *rest)  # demiryolu köprüsünden araba geçmez
    dress, is_street_house = eb.dress, eb.is_street_house  # Eberstadt'ın eski çarşısı yalnız Heidelberger Landstraße'dedir
    eb.dress = lambda e, p, track, is_home: {"k": 1} if is_home and WEST.contains(p.centroid) else dress(e, p, track, is_home)
    eb.is_street_house = lambda p, kind, track: not WEST.contains(p.centroid) and is_street_house(p, kind, track)


def _on(line, p): s = line.project(Point(p)); q = line.interpolate(s); return s, (q.x, q.y)


def _with_point(g, p):
    """Çizgiye, üstündeki p noktasını ekler"""
    line = LineString(g); s, q = _on(line, p); k = next(i for i in range(1, len(g)) if line.project(Point(g[i])) > s); return [*g[:k], q, *g[k:]], q


def _track(centre, *tracks): return min(tracks, key=lambda t: LineString(t).distance(Point(centre)))


def _halt(project):
    """Güneye giden trenin Katharinenstraße'deki yeni durma noktası, makastan önce"""
    _, lat, lon = next(x for x in _state["lines"].SOUTH_DOWN if x[0] == KATHARINA); x, z = project(dict(lat=lat, lon=lon)); return x, z + SHIFT


def _move_halt(ln, halt):
    """Bütün hatların durak listesinde güneye giden peronun noktasını değiştirir"""
    old = next(x for x in ln.SOUTH_DOWN if x[0] == KATHARINA); swap = lambda stops: [halt if x == old else x for x in stops]
    for name in ("SOUTH_DOWN", "LINE1_OUT", "LINE7_OUT", "LINE8_SOUTH"): setattr(ln, name, swap(getattr(ln, name)))
    ln.PASSING = {k: (a, swap(stops), b) for k, (a, stops, b) in ln.PASSING.items()}


def _platform(track, centre):
    """Rayın sağındaki peron; çizgi tramvayın gittiği yöndedir"""
    line = LineString(track); s, _ = _on(line, centre); half = PLATFORM["long"] / 2; part = list(substring(line, s - half, s + half).coords)
    inner, outer = tr.beside(part, PLATFORM["near"]), tr.beside(part, PLATFORM["near"] + PLATFORM["wide"]); return [*inner, *outer[::-1], inner[0]]


def _crossings(tracks, ways):
    """Rayların araba yollarını kestiği noktalar; rayla aynı yolda giden caddeler sayılmaz"""
    out = []
    for line in map(LineString, tracks):
        for w, g in ways:
            if w["tags"].get("highway") not in ROADS or w["tags"].get("ref") == "A 5 Süd": continue
            road = LineString(g)
            if road.intersection(line.buffer(2)).length > 24: continue
            hit = road.intersection(line); out += [(q.x, q.y) for q in getattr(hit, "geoms", [hit]) if q.geom_type == "Point"]
    return out


def _railway_bridge(ways):
    """İki dış rayın ortasından geçen eksen ve caddeyle tramvayı aşan tabla"""
    def rail(ids): pts = sorted((p for i in ids for p in ways[i]), key=lambda p: p[1]); return LineString(pts)
    west, east = rail(RAIL_WEST), rail(RAIL_EAST); x_at = lambda g, z: g.intersection(LineString([(-1400, z), (-900, z)])).centroid.x
    axis = [((x_at(west, z) + x_at(east, z)) / 2, z) for z in range(6140, 6540, 10)]; deck = [(-1141, 6335), (-1113, 6331), (-1118, 6362), (-1147, 6366)]
    return axis, [*deck, deck[0]]


def extend(area, project, unproject):
    """Ham öğelere Linie 11'in raylarını, peronlarını, köprülerini ve geçitlerini ekler"""
    geo = lambda pts: [dict(zip(("lat", "lon"), unproject(p))) for p in pts]
    flat = {e["id"]: [project(g) for g in e["geometry"] if g] for e in area if e["type"] == "way"}
    ends = {}
    for i, p in ((DOWN_TRACK, SWITCH_DOWN), (UP_TRACK, SWITCH_UP)): flat[i], ends[i] = _with_point(flat[i], p)
    flat[DOWN_TRACK], halt = _with_point(flat[DOWN_TRACK], _halt(project)); _move_halt(_state["lines"], (KATHARINA, *unproject(halt)))
    t = tr.tracks(flat, ends[DOWN_TRACK], ends[UP_TRACK]); out, ring, back = t["out"], t["ring"], t["back"]
    axis, deck = _railway_bridge(flat); embankment = LineString(axis).buffer(9.5)
    _state.update(branch=[out, ring, back], stops=[(n, a, b) for n, a, b in STOPS])
    kept = [_adapted(e, flat, geo, embankment) for e in area]; kept = [e for e in kept if e]
    way = lambda i, pts, **tags: dict(type="way", id=i, geometry=geo(pts), nodes=[], tags={k.replace("__", ":"): v for k, v in tags.items()})
    rails = [way(9911001 + k, pts, railway="tram", oneway="yes", service="line11", name="Linie 11") for k, pts in enumerate((out, ring, back))]
    plats = [way(9911100 + 2 * k + j, _platform(out if j == 0 else _track(b, ring, back), (a, b)[j]), railway="platform", public_transport="platform", name=n) for k, (n, a, b) in enumerate(STOPS) for j in (0, 1)]
    bridges = [way(RAIL_DECK, deck, man_made="bridge"), way(RAIL_AXIS, axis, highway="railbed", lanes="4")]
    roads = [(e, [project(g) for g in e["geometry"] if g]) for e in kept if e["type"] == "way" and e.get("tags", {}).get("highway") and len(e["geometry"]) > 1]
    spots = [*_crossings((out, ring, back), [r for r in roads if WEST.union(box(140, 5290, 182, 5340)).intersects(LineString(r[1]))])]
    signals = [dict(type="node", id=9911400 + k, **geo([p])[0], tags=dict(railway="tram_level_crossing")) for k, p in enumerate(spots)]
    print("Linie 11", {k: round(LineString(v).length) for k, v in t.items()}, "en dar", {k: round(tr.tightest(v)[0], 1) for k, v in t.items()}, "geçit", [(round(x), round(z)) for x, z in spots])
    return kept + rails + plats + bridges + signals


def _adapted(e, flat, geo, embankment):
    """Bu haritada değişen OSM öğesi; None ise öğe alınmaz"""
    tags = e.get("tags", {})
    if e["type"] != "way": return e
    g = flat[e["id"]]; mid = LineString(g).centroid if len(g) > 1 else Point(g[0])
    if e["id"] in OLD_STATION: return None
    if e["id"] in (DOWN_TRACK, UP_TRACK): return e | dict(geometry=geo(g))
    if tags.get("railway") == "platform" and mid.distance(Point(KATHARINA_WEST)) < 4: return e | dict(geometry=geo([(x, z + SHIFT) for x, z in g]))
    if not WEST.contains(mid): return e if tags.get("ref") != "A 5" or mid.y < 3000 else e | dict(tags=tags | dict(ref="A 5 Süd"))
    if tags.get("ref") == "A 5" and tags.get("highway") == "motorway": return e | dict(tags=tags | dict(ref="A 5 Süd"))
    if tags.get("railway") == "platform" or tags.get("public_transport") == "platform": return e if len(g) > 4 and mid.distance(Point(-2445, 7320)) < 25 else None  # gardaki otobüs adaları kalır, tren peronları kalkar
    if tags.get("railway") == "rail": return None  # Pfungstadtbahn bu haritada yoktur; ana hat köprünün üstündedir, experimental/11 çizer
    if tags.get("highway") == "service" and mid.distance(CLOSED) < 7: return None
    if tags.get("building") and len(g) > 3 and Polygon(g).buffer(0).intersects(embankment): return None
    if e["id"] == MOTORWAY_DECK: return e | dict(geometry=geo([(-976, 6291), (-937, 6283), (-937, 6322), (-976, 6331), (-976, 6291)]))
    return e


def schedule(ln, project):
    """(numara, gidiş durakları, dönüş durakları, halkanın ara noktaları); duraklar (ad, enlem, boylam)"""
    out, ring, back = _state["branch"]; unproject = _state["unproject"]
    stop = lambda n, track, p: (n, *unproject(_on(LineString(track), p)[1])); last = [x[0] for x in ln.SOUTH_DOWN].index(KATHARINA); first = [x[0] for x in ln.SOUTH_UP].index(KATHARINA)
    there = [stop(n, out, a) for n, a, _ in STOPS]; home = [stop(n, _track(b, ring, back), b) for n, _, b in STOPS[::-1]]
    return 11, [*ln.LINE1_OUT[:4], *ln.SOUTH_DOWN[:last + 1], *there], [*home, *ln.SOUTH_UP[first:], *ln.LINE1_BACK[len(ln.SOUTH_UP):]], ()


def remember(unproject): _state["unproject"] = unproject


def bounds(): return unary_union([LineString(p).simplify(2).buffer(REACH + 10, 6) for p in _state["branch"]] + [Point(-957, 6300).buffer(BRIDGE_REACH + 10), Point(-1130, 6347).buffer(BRIDGE_REACH + 10)])


def zone(): return unary_union([LineString(p).simplify(2).buffer(REACH, 6) for p in _state["branch"]])


def station_road():
    """Garda otobüsün de gittiği ray yatağı"""
    return LineString(_state["branch"][1]).buffer(3.1).intersection(STATION)


def homes(ways, line):
    """Köprülerin çevresindeki binalar: şevin eteği bunlardan önce biter"""
    near = box(-1330, 6130, -760, 6530); rings = (line(w) for w in ways if w.get("tags", {}).get("building") and len(w["geometry"]) > 3)
    return unary_union([Polygon(g).buffer(.6) for g in rings if near.contains(Point(g[0]))])
