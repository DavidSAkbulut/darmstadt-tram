"""Deneysel Linie 11 haritası: python tools/build_map.py --line11. Normal haritaya hiçbir şey eklemez.
Kurgusal ray, durak, köprü ve sinyaller OSM öğesi biçiminde ham veriye katılır; böylece üretecin geri kalanı onları gerçek bir hat gibi işler."""
import math
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union
import line11_square as sq
import line11_station as gar
import line11_track as tr

FILES = ("area_p1.json", "area_p2.json", "area_p3.json")
KEY = "11round"
WEST = box(-2700, 5300, 140, 7600)             # kolun bulunduğu bölge
UNDERPASS = box(-1195, 6315, -1030, 6365)      # demiryolu köprüsünün altı: arabalar ile tramvay aynı şeritleri kullanır
CORNER = box(-515, 6175, -445, 6230)          # Walther-Rathenau-Straße'nin Pfungstädter Straße'ye çıktığı kavşak
WEST_POST = (-1181, 6359)
REACH, BRIDGE_REACH = 130, 165                 # hattın ve köprülerin çevresinde kurulan alan, metre
ASPHALT = box(-560, 5290, 177, 6226)           # rayın cadde asfaltında olduğu mahalle
CITY_ROAD = box(-1560, 6195, -500, 6480)       # Pfungstädter Straße: ray dış şeritlerin asfaltındadır
CROSSOVER = box(-1515, 6380, -1420, 6430)      # rayların caddenin güney kenarına geçtiği yer
OPEN_TO_CARS = UNDERPASS.union(CROSSOVER)      # raya uzun süre değdiği hâlde araba şeridinin kesilmediği yerler
DOWN_TRACK, UP_TRACK = 61339701, 178581821     # Linie 1'in güneye ve kuzeye giden rayı
SWITCH_DOWN, SWITCH_UP = (185.6, 5280.6), (188, 5289.8)
KATHARINA = "Katharinenstraße"
ROADS = ("motorway_link", "primary", "secondary", "tertiary")  # arabaların gittiği yollar: tramvayın geçtiği yerde sinyal olur
MOTORWAY_DECK, RAIL_DECK, RAIL_AXIS = 752465454, 9911300, 9911301
RAIL_WEST, RAIL_EAST = (140649298, 156569233, 1209210334, 156569299), (508356441, 180689908, 156569284)  # köprüden geçen iki dış ray
STATION = box(-2492, 7294, -2350, 7352)        # otobüsle tramvayın ortak kullandığı gar: ray asfalttadır
PLATFORM = dict(near=1.32, wide=2.8, long=50)  # ray eksenine uzaklık, en ve boy, metre
# Durak: ad, gidiş peronunun ve dönüş peronunun ortası (x, z). Adlar gerçek otobüs duraklarınındır; karşı peronlar kurgudur.
STOPS = [("Thüringer Straße", (-133, 5722), (-133, 5722)), ("Walther-Rathenau-Straße", (-478, 6071), (-478, 6071)), ("Eberstadt Bahnhof", (-1221, 6368), (-1221, 6368)),
         ("Ostendstraße", (-1718, 6641), (-1718, 6641)), ("Bahnübergang", (-2100, 7062), (-2100, 7062))]  # son durak: line11_station.py
LOW = -640                                     # bu x'in batısındaki ana caddeler köprülerin altından geçer
OLD_STATION = {140647052, 377922322, 1480680357, 201322815, 377919108}  # kaldırılan tren istasyonunun barınakları, duvarı ve çatıları
NO_CARS = {9911502, 1077577409}                # Reuterallee'nin başı: arabalar orada kavşakta dönen ayrı şeritlerden gider (line11_square.turning)
_state = {}


def _polys(g): return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def configure(ln, wt, sh, eb):
    """Üretecin hat, köprü ve yüzey tablolarına bu haritanın girdilerini ekler"""
    _state["lines"] = ln
    sh.BRANCH = unary_union([sh.BRANCH, ASPHALT, CITY_ROAD])
    wt.CROSSINGS = [*wt.CROSSINGS, dict(name="A 5 Süd", deck=MOTORWAY_DECK, y=wt.OVER, reach=BRIDGE_REACH, fast=1, picks=lambda t: t.get("ref") == "A 5 Süd"), dict(name="Bahn", deck=RAIL_DECK, y=wt.OVER, reach=BRIDGE_REACH, fast=0, ids={RAIL_AXIS})]
    lanes_of = wt.lanes_of; wt.lanes_of = lambda c, *rest: [] if c["name"] == "Bahn" else lanes_of(c, *rest)  # demiryolu köprüsünden araba geçmez
    dress, is_street_house = eb.dress, eb.is_street_house  # Eberstadt'ın eski çarşısı yalnız Heidelberger Landstraße'dedir
    eb.BIKES = sq.BIKES; eb.PAVED = (0, 0, 1, 1)  # peronun arkasını meydanın taşı kaplar
    eb.dress = lambda e, p, track, is_home: {"k": 1} if is_home and WEST.contains(p.centroid) else dress(e, p, track, is_home)
    eb.is_street_house = lambda p, kind, track: not WEST.contains(p.centroid) and is_street_house(p, kind, track)


def _on(line, p): s = line.project(Point(p)); q = line.interpolate(s); return s, (q.x, q.y)


def _with_point(g, p):
    """Çizgiye, üstündeki p noktasını ekler"""
    line = LineString(g); s, q = _on(line, p); k = next(i for i in range(1, len(g)) if line.project(Point(g[i])) > s); return [*g[:k], q, *g[k:]], q


def _track(centre, *tracks): return min(tracks, key=lambda t: LineString(t).distance(Point(centre)))


def _move_halts(ln, down, up):
    """Bütün hatların durak listesinde Katharinenstraße'nin iki durma noktasını değiştirir"""
    old = lambda stops: next(x for x in stops if x[0] == KATHARINA); new = {old(ln.SOUTH_DOWN): (KATHARINA, *down), old(ln.SOUTH_UP): (KATHARINA, *up)}; swap = lambda stops: [new.get(x, x) for x in stops]
    for name in ("SOUTH_DOWN", "SOUTH_UP", "LINE1_OUT", "LINE1_BACK", "LINE7_OUT", "LINE7_BACK", "LINE8_SOUTH", "LINE8_NORTH"): setattr(ln, name, swap(getattr(ln, name)))
    ln.PASSING = {k: (a, swap(stops), b) for k, (a, stops, b) in ln.PASSING.items()}


def _platform(track, centre, long=None, wide=None):
    """Rayın sağındaki peron; çizgi tramvayın gittiği yöndedir"""
    line = LineString(track); s, _ = _on(line, centre); half = (long or PLATFORM["long"]) / 2; part = list(substring(line, s - half, s + half).coords)
    inner, outer = tr.beside(part, PLATFORM["near"]), tr.beside(part, PLATFORM["near"] + (wide or PLATFORM["wide"])); return [*inner, *outer[::-1], inner[0]]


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
    axis = [((x_at(west, z) + x_at(east, z)) / 2, z) for z in range(6140, 6540, 10)]; deck = [(-1141, 6339.1), (-1113, 6333.5), (-1117, 6347.7), (-1145.5, 6353.4)]  # OSM'deki köprünün açıklığı: iki şerit ve iki kaldırım
    return axis, [*deck, deck[0]]


def extend(area, project, unproject):
    """Ham öğelere Linie 11'in raylarını, peronlarını, köprülerini ve geçitlerini ekler"""
    geo = lambda pts: [dict(zip(("lat", "lon"), unproject(p))) for p in pts]
    flat = {e["id"]: [project(g) for g in e["geometry"] if g] for e in area if e["type"] == "way"}
    ends = {}
    for i, p in ((DOWN_TRACK, SWITCH_DOWN), (UP_TRACK, SWITCH_UP)): flat[i], ends[i] = _with_point(flat[i], p)
    ln_, halts = _state["lines"], sq.halts(flat, DOWN_TRACK, UP_TRACK)
    for i, p in zip((DOWN_TRACK, UP_TRACK), halts): flat[i], _ = _with_point(flat[i], p)
    _move_halts(ln_, *(unproject(p) for p in halts))
    t = tr.tracks(flat, ends[DOWN_TRACK], ends[UP_TRACK]); out, ring, back = t["out"], t["ring"], t["back"]; other = gar.second(out)
    for p in (other[0], other[-1]): out, _ = _with_point(out, p)
    ends_ = gar.centres(out, other); print("gar", [tuple(round(c, 1) for c in p) for p in ends_], "ikinci ray", round(LineString(other).length), "en dar", round(tr.tightest(other)[0], 1))
    axis, deck = _railway_bridge(flat); embankment = LineString(axis).buffer(9.5)
    _state.update(branch=[out, ring, back], other=other, ends=ends_, stops=[(n, a, b) for n, a, b in STOPS])
    lines1 = dict(down=flat[DOWN_TRACK], up=flat[UP_TRACK]); extra = sq.additions(flat, geo, DOWN_TRACK, UP_TRACK)
    link = tr.southward(back, flat[DOWN_TRACK]); flat[DOWN_TRACK], _ = _with_point(flat[DOWN_TRACK], link[-1]); print("güneye bağlantı", round(LineString(link).length), "en dar", round(tr.tightest(link)[0], 1), link[0], link[-1])
    north = tr.northward(out, flat[UP_TRACK]); flat[UP_TRACK], _ = _with_point(flat[UP_TRACK], north[0]); print("Eberstadt'tan bağlantı", round(LineString(north).length), "en dar", round(tr.tightest(north)[0], 1), north[0], north[-1])
    kept = [_adapted(e, flat, geo, embankment) for e in area if e["type"] != "node" or sq.keeps(e, project)]; kept = [sq.adapted(e, flat, geo, _platform, lines1) for e in kept if e]; kept = [e for e in kept if e] + extra
    way = lambda i, pts, **tags: dict(type="way", id=i, geometry=geo(pts), nodes=[], tags={k.replace("__", ":"): v for k, v in tags.items()})
    rails = [way(9911001 + k, pts, railway="tram", oneway="yes", service="line11", name="Linie 11") for k, pts in enumerate((out, ring, back, link, other, north))]
    plats = [way(9911100 + 2 * k + j, _platform(out if j == 0 else _track(b, ring, back), (a, b)[j]), railway="platform", public_transport="platform", name=n) for k, (n, a, b) in enumerate(STOPS) for j in (0, 1)]
    plats += [way(9911120 + k, _platform(line, p, gar.LONG, w), railway="platform", public_transport="platform", name=gar.NAME) for k, (line, p, w) in enumerate(((out, ends_[0], None), (other, ends_[1], gar.ISLAND)))]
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
    if e["id"] in OLD_STATION | gar.OWN | gar.FOUNTAIN: return None
    if e["id"] in (DOWN_TRACK, UP_TRACK): return e | dict(geometry=geo(g))
    if not WEST.contains(mid): return e if tags.get("ref") != "A 5" or mid.y < 3000 else e | dict(tags=tags | dict(ref="A 5 Süd"))
    if tags.get("ref") == "A 5" and tags.get("highway") == "motorway": return e | dict(tags=tags | dict(ref="A 5 Süd"))
    if tags.get("railway") == "platform" or tags.get("public_transport") == "platform": return e if len(g) > 4 and mid.distance(Point(-2445, 7320)) < 25 else None  # gardaki otobüs adaları kalır, tren peronları kalkar
    if tags.get("railway") == "rail": return None  # Pfungstadtbahn bu haritada yoktur; ana hat köprünün üstündedir, experimental/11 çizer
    if e["id"] in {*gar.SHOPS, gar.FUEL_HOUSE}: return e | dict(tags={k: v for k, v in tags.items() if k not in ("name", "brand")})
    if tags.get("building") and len(g) > 3 and Polygon(g).buffer(0).intersects(embankment): return None
    if e["id"] == MOTORWAY_DECK: return e | dict(geometry=geo([(-976, 6288), (-937, 6280), (-937, 6322), (-976, 6331), (-976, 6288)]))
    return e


def schedule(ln, project, k=0):
    """(numara, gidiş durakları, dönüş durakları, halkanın ara noktaları); duraklar (ad, enlem, boylam). k: son durakta girilen ray"""
    out, ring, back = _state["branch"]; unproject = _state["unproject"]
    stop = lambda n, track, p: (n, *unproject(_on(LineString(track), p)[1])); last = [x[0] for x in ln.SOUTH_DOWN].index(KATHARINA); first = [x[0] for x in ln.SOUTH_UP].index(KATHARINA)
    there = [stop(n, out, a) for n, a, _ in STOPS]; home = [stop(n, _track(b, ring, back), b) for n, _, b in STOPS[::-1]]
    end = (gar.NAME, *unproject(_state["ends"][k])); there, home = [*there, end], [end, *home]
    return 11, [*ln.LINE1_OUT[:4], *ln.SOUTH_DOWN[:last + 1], *there], [*home, *ln.SOUTH_UP[first:], *ln.LINE1_BACK[len(ln.SOUTH_UP):]], ()


def twin(ln, net, project, smooth):
    """Tur atan tramvay son durakta ikinci raya girer: ilk raydaki tramvayı beklemez"""
    _, out, back, around = schedule(ln, project, 1); return ln.there_and_back(net, out, back, project, smooth, around)["round"]


def cars(lanes, smooth):
    """Meydanda dönen araba şeritleri de eklenmiş liste"""
    mark = lambda l: {**l, "shares": True} if LineString(l["p"]).intersects(UNDERPASS) else l
    return sq.turning([mark(l) for l in lanes], smooth)


def one_junction(lanes, nodes):
    """Pfungstädter Straße ile Walther-Rathenau-Straße'nin köşesi tek ışıklı kavşaktır: üretecin ikiye böldüğü durma çizgileri birleşir"""
    near = [k for k, n in enumerate(nodes) if CORNER.contains(Point(n[0], n[1]))]
    if len(near) < 2: return lanes
    first, others = near[0], near[1:]; nodes[first][2].extend(q for k in others for q in nodes[k][2])
    def merged(xs):
        mine = [x for x in xs if x[2] in near]
        return xs if not mine else sorted([*(x for x in xs if x[2] not in near), [mine[0][0], mine[-1][1], first, mine[0][3], max(x[4] for x in mine), *mine[0][5:]]])
    return [{**l, "x": merged(l["x"])} for l in lanes]


def posts(lanes):
    """Köprünün batısındaki ışık direği: cadde ile ray arasında yer olmadığı için rayın dışındaki kaldırımda durur"""
    is_west = lambda x: UNDERPASS.contains(Point(x[5], x[6])) and x[5] < -1160; return [{**l, "x": [[*x[:5], *WEST_POST] if is_west(x) else x for x in l["x"]]} for l in lanes]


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
