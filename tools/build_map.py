"""OpenStreetMap ham verisini (tools/raw) oyun haritasına (data/map.json) çevirir.
Koordinatlar metre: x = doğu, z = güney. Zemin katmanları birbirini kesmez, böylece titreme olmaz."""
import json, math, re, sys
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree
from shapely import prepare
sys.path.insert(0, str(Path(__file__).parent))
import streets as st_
import lines as ln
import free_net as fn
import lane_ends as le
import depot as dp
import holes, railway as yard_, spacing as sg, modau as md, shared as sh, fronts as fr, planting as pl, stations as sn, eberstadt as eb, west as wt, north as nt
from shapely.ops import substring
sys.stdout.reconfigure(encoding="utf8")
L11 = None  # python tools/build_map.py --line11: deneysel Linie 11'in ayrı haritası; bu seçenek yoksa hiçbir şey değişmez
if "--line11" in sys.argv:
    import line11 as L11
    L11.configure(ln, wt, sh, eb)
HERE = Path(__file__).parent
RAW = HERE / "raw"
LAT0, LON0 = 49.8720, 8.6420
KX, KY = 111320 * math.cos(math.radians(LAT0)), 111200
import time
_t = [time.time()]
def step_(): print(f"  ({time.time() - _t[0]:.0f} sn)", flush=True)
# Şehir merkezi (area.json) ve Eberstadt koridoru (area_s1..3.json), Lichtenbergschule kolu (area_e1..3.json), Griesheim kolu (area_w1..3.json), Arheilgen kolu (area_n1..3.json); ortak yollar bir kez sayılır
CITY_FILES = ("area.json", "area_s1.json", "area_s2.json", "area_s3.json", "area_e1.json", "area_e2.json", "area_e3.json", "area_w1.json", "area_w2.json", "area_w3.json")
NORTH_FILES = ("area_n1.json", "area_n2.json", "area_n3.json")
area = list({(e["type"], e["id"]): e for f in (*CITY_FILES, *NORTH_FILES, *(L11.FILES if L11 else ())) for e in json.loads((RAW / f).read_text("utf8"))["elements"]}.values())
# Kuzey koridorundaki rayların yönü (railway:preferred_direction) OSM'de tutarsız; orada bu etiket yok sayılır, gerçek tek yönlü (oneway=yes) raylar korunur
EXIST_TRAM = {e["id"] for f in CITY_FILES for e in json.loads((RAW / f).read_text("utf8"))["elements"] if e["type"] == "way" and e.get("tags", {}).get("railway") == "tram"}
if L11:
    L11.remember(lambda p: (LAT0 - p[1] / KY, LON0 + p[0] / KX))
    area = L11.extend(area, lambda g: ((g["lon"] - LON0) * KX, -(g["lat"] - LAT0) * KY), lambda p: (LAT0 - p[1] / KY, LON0 + p[0] / KX))
rels = json.loads((RAW / "routes.json").read_text("utf8"))["elements"]
nodes = {e["id"]: e for e in area if e["type"] == "node"}
ways = {e["id"]: e for e in area if e["type"] == "way"}
P = lambda g: ((g["lon"] - LON0) * KX, -(g["lat"] - LAT0) * KY)
line = lambda w: [P(g) for g in w["geometry"] if g]
tag = lambda e, k, d=None: e.get("tags", {}).get(k, d)

def num(s, d=None):
    m = re.search(r"-?\d+(\.\d+)?", str(s or ""))
    return float(m.group()) if m else d

# ---------------------------------------------------------------- hat ekseni
step_()
def chain(rel_id):
    rel = next(r for r in rels if r["id"] == rel_id)
    pts = []
    for m in rel["members"]:
        if m["type"] != "way" or m["role"] or m["ref"] not in ways: continue
        g = line(ways[m["ref"]])
        if tag(ways[m["ref"]], "railway") != "tram": continue
        if not pts: pts = g; continue
        d = lambda a, b: math.dist(a, b)
        if len(pts) == len(g) == 0: continue
        if d(pts[-1], g[0]) < 1: pts = pts + g[1:]
        elif d(pts[-1], g[-1]) < 1: pts = pts + g[::-1][1:]
        elif d(pts[0], g[0]) < 1: pts = pts[::-1] + g[1:]
        elif d(pts[0], g[-1]) < 1: pts = pts[::-1] + g[::-1][1:]
        else: break
    return pts

def smooth(pts, step=1.0):
    """Eşit aralıklı örnekle, sonra kayan ortalamayla OSM köşelerini yumuşat."""
    ls = LineString(pts); n = int(ls.length / step)
    p = [ls.interpolate(i * ls.length / n).coords[0] for i in range(n + 1)]
    for _ in range(3):
        k = 4; q = []
        for i in range(len(p)):
            r = min(k, i, len(p) - 1 - i)
            s = p[i - r:i + r + 1]; q.append((sum(a[0] for a in s) / len(s), sum(a[1] for a in s) / len(s)))
        p = q
    return p

SOUTH = 500  # metre; bunun güneyi Eberstadt koridorudur
EBERSTADT = box(wt.EDGE, SOUTH, 3000, 9000)
CORRIDORS = unary_union([EBERSTADT, wt.CORRIDOR, nt.CORRIDOR])  # şehir merkezinin dışındaki kollar: evler, bahçeler ve orman aynı kurallarla kurulur
prepare(CORRIDORS)
trams = [w for w in ways.values() if tag(w, "railway") == "tram" and not (tag(w, "service") == "crossover" and line(w)[0][1] > SOUTH)]
moved = sg.apart([line(w) for w in trams if not tag(w, "service") and any(sg.ALONG[0] - 50 < z < sg.ALONG[1] + 50 for _, z in line(w))])
trams = [w | {"geometry": [dict(lon=LON0 + q[0] / KX, lat=LAT0 - q[1] / KY) if (q := moved.get(P(g))) else g for g in w["geometry"] if g]} for w in trams]
ways |= {w["id"]: w for w in trams}
def one_way(w):
    """Çift hatta her rayın yönü bellidir; ters yönde kullanmak tramvayı karşı hatta sokar. Kuzey koridorunda preferred_direction güvenilmez."""
    return w["id"] in wt.RING or tag(w, "oneway") == "yes" or (tag(w, "railway:preferred_direction") == "forward" and w["id"] in EXIST_TRAM)
def walk(start, goal):
    """Tramvay raylarında en kısa yol (Hauptbahnhof dönüş ilmeği için)."""
    import heapq
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    adj = {}
    for w in trams:
        g = line(w)
        for a, b in zip(g, g[1:]):
            adj.setdefault(key(a), []).append(key(b))
            if not one_way(w): adj.setdefault(key(b), []).append(key(a))
    near = lambda p: min(adj, key=lambda q: math.dist(p, q))
    s, t = near(start), near(goal); pq = [(0, s, None)]; prev = {}
    while pq:
        c, u, f = heapq.heappop(pq)
        if u in prev: continue
        prev[u] = f
        if u == t: break
        for v in adj.get(u, []):
            if v not in prev: heapq.heappush(pq, (c + math.dist(u, v), v, u))
    out = [t]
    while prev.get(out[-1]): out.append(prev[out[-1]])
    return out[::-1]

out_raw, back_raw = chain(66880), chain(5390307)
loop = walk(back_raw[-1], out_raw[0])
print("hat", len(out_raw), LineString(out_raw).length, "dönüş", LineString(back_raw).length, "ilmek", LineString(loop).length if len(loop) > 1 else 0, loop[:1], loop[-1:])
print("uçlar", out_raw[0], out_raw[-1], back_raw[0], back_raw[-1])
def turnaround(start, goal, max_turn=0.6):
    """Luisenplatz'dan çıkıp Schloss bloğunu dolanan gerçek ray halkası. Keskin kırılma yasak: araç makastan geri dönemez."""
    import heapq
    key = lambda p: (round(p[0], 1), round(p[1], 1)); adj = {}
    for w in trams:
        g = [key(p) for p in line(w)]
        for a, b in zip(g, g[1:]):
            adj.setdefault(a, []).append(b); adj.setdefault(b, []) 
            if not one_way(w): adj[b].append(a)
    near = lambda p: min(adj, key=lambda q: math.dist(p, q)); s, t = near(start), near(goal); pq = [(0, s, None, None)]; prev = {}
    while pq:
        c, u, f, before = heapq.heappop(pq)
        if (u, f) in prev: continue
        prev[(u, f)] = before
        if u == t and f:
            out, k = [], (u, f)
            while k: out.append(k[0]); k = prev[k]
            return out[::-1]
        for v in adj[u]:
            if v == f: continue
            if f:
                d = math.atan2(v[1] - u[1], v[0] - u[0]) - math.atan2(u[1] - f[1], u[0] - f[0])
                if abs((d + math.pi) % (2 * math.pi) - math.pi) > max_turn: continue
            heapq.heappush(pq, (c + math.dist(u, v), v, u, (u, f)))
    raise RuntimeError("dönüş halkası bulunamadı")
N_ = {"hbf_out": (49.87279, 8.63144), "lp_out": (49.87282, 8.65177), "schloss": (49.87283, 8.65465), "lp_back": (49.87274, 8.65064), "hbf_back": (49.87239, 8.63163)}
X = {k: P({"lat": a, "lon": o}) for k, (a, o) in N_.items()}
full_out, full_back = loop[:-1] + out_raw, back_raw + loop[1:]
idx = lambda pts, p: min(range(len(pts)), key=lambda i: math.dist(pts[i], p))
ring = turnaround(X["lp_out"], X["lp_back"])
arrive = idx(back_raw, X["hbf_back"])
raw_round = full_out[:idx(full_out, X["lp_out"])] + ring + back_raw[idx(back_raw, X["lp_back"]) + 1:arrive]
# Hauptbahnhof ilmeği: varıştan sonra dönüp kalkış peronuna gelinir
raw_round += turnaround(back_raw[arrive], X["hbf_out"], .75) + out_raw[idx(out_raw, X["hbf_out"]) + 1:idx(out_raw, X["hbf_out"]) + 14]
from shapely.ops import substring
LOOP_TAIL = 260  # son peronun aranacağı kısım, metre
def locate(ls, p, turn, is_after, is_end=False):
    """Hat kendi üstüne döndüğü için nokta yalnız Schloss'tan önceki ya da sonraki yarıda aranır."""
    lo, hi = (max(turn, ls.length - LOOP_TAIL), ls.length) if is_end else (turn, ls.length) if is_after else (0, turn)
    return lo + substring(ls, lo, hi).project(Point(p))
def cut(pts, a, b):
    """a durağının `pay` metre gerisinden b durağının `pay` metre ilerisine kadar."""
    ls = LineString(pts); turn = ls.project(Point(X["schloss"])); at = lambda k: turn if k == "schloss" else locate(ls, X["hbf_out"], turn, True, True) if k == "hbf_end" else locate(ls, X[k], turn, k.endswith("back"))
    return list(substring(ls, max(0, at(a[0]) - a[1]), min(ls.length, at(b[0]) + b[1])).coords)
paths = {"round": smooth(cut(raw_round, ("hbf_out", 90), ("hbf_end", 60))), "out": smooth(cut(raw_round, ("hbf_out", 90), ("schloss", 130))), "back": smooth(cut(raw_round, ("schloss", 110), ("hbf_end", 60)))}
OUT = [("Hauptbahnhof", 49.87279, 8.63144), ("Berliner Allee", 49.87078, 8.63646), ("Rhein-/Neckarstraße", 49.87181, 8.64389), ("Luisenplatz", 49.87282, 8.65177)]
TURN = [ln.KONGRESS, ("Schloss", 49.87283, 8.65465)]
BACK = [("Luisenplatz", 49.87274, 8.65064), ("Rhein-/Neckarstraße", 49.87174, 8.64317), ("Berliner Allee", 49.87070, 8.63563), ("Hauptbahnhof", 49.87239, 8.63163), ("Hauptbahnhof", 49.87279, 8.63144)]
# Linie 3 kendi yolundan gelir, iki uçta da Linie 2'nin tersine döner; 5, 6 ve 8 haritanın kenarından girip çıkar
frame = lambda n, w, s, e: box(*P({"lat": n, "lon": w}), *P({"lat": s, "lon": e}))
BOUNDS = unary_union([frame(49.8785, 8.6235, 49.8675, 8.6580), frame(49.8684, 8.6386, 49.8030, 8.6529), frame(49.8718, 8.6570, 49.8672, 8.6620), frame(49.8690, 8.6482, 49.8487, 8.6598), wt.FRAME] + ([L11.bounds()] if L11 else []))
# Linie 4/5/6 kuzeyde haritanın eski kenarından (Pallaswiesenstraße) çıkar: onların kırpımı için BOUNDS değişmez. Linie 8'in Arheilgen koridoru yalnız zemine (zone) eklenir.
ZONE_BOUNDS = unary_union([BOUNDS, nt.FRAME])
# OSM rayının harita dışındaki uçları: giriş ve çıkış
ENTER = dict(south=P({"lat": 49.8022647, "lon": 8.6465469}), north=(631.0, -1004.0), east=P({"lat": 49.869041, "lon": 8.662444}))
LEAVE = dict(south=P({"lat": 49.8023912, "lon": 8.6464672}), north=(635.0, -1003.0), east=P({"lat": 49.86872, "lon": 8.662716}))
net = ln.network([(line(w), one_way(w)) for w in trams])
spot = lambda stops: [P({"lat": a, "lon": o}) for _, a, o in stops]
line3 = ln.LINE3_OUT + ln.LINE3_BACK
lap3 = [ln.HBF] + line3[1:]  # öteki tramvayın kapalı turu: varış peronundan yeniden kalkar
extra = ln.on_schedule(ln.through(net, spot([ln.BA_OUT] + line3 + [ln.BA_IN])), line3, P, smooth)
extra["3lap"] = ln.on_schedule(ln.closed(ln.through(net, spot(lap3)), 120, 100), lap3, P, smooth)["3round"]
across = lambda start, stops, end: (smooth(ln.inside(ln.through(net, [ENTER[start], *spot(stops), LEAVE[end]]), BOUNDS)), stops)
extra |= {k: across(*way) for k, way in ln.PASSING.items()}
extra |= {f"{n}{k}": v for n, out, back, around in ((1, ln.LINE1_OUT, ln.LINE1_BACK, ln.DEPOT), (6, ln.LINE6_OUT, ln.LINE6_BACK, ln.DREIECK), (7, ln.LINE7_OUT, ln.LINE7_BACK, ln.DEPOT), (8, ln.LINE8_OUT, ln.LINE8_BACK, ln.DREIECK), (9, ln.LINE9_OUT, ln.LINE9_BACK, ()), (10, ln.LINE10_OUT, ln.LINE10_BACK, ()), *([L11.schedule(ln, P)] if L11 else [])) for k, v in ln.there_and_back(net, out, back, P, smooth, around, near=ln.DEPOT if n in (6, 8) else ()).items()}
if L11: extra[L11.KEY] = L11.twin(ln, net, P, smooth)
STOPS = {"round": OUT + TURN + BACK, "out": OUT + TURN, "back": TURN[1:] + BACK}
def spread(k, ls):
    """Linie 2'nin durak yerleri"""
    turn, mid = ls.project(Point(X["schloss"])), STOPS[k].index(TURN[1])
    return [(n, turn if i == mid else locate(ls, P({"lat": a, "lon": o}), turn, i > mid, i > mid and i == len(STOPS[k]) - 1)) for i, (n, a, o) in enumerate(STOPS[k])]
placed = {k: spread(k, LineString(pts)) for k, pts in paths.items()} | {k: ln.place(pts, stops, P) for k, (pts, stops) in extra.items()}
paths |= {k: pts for k, (pts, _) in extra.items()}
LINES = {"round": 2, "out": 2, "back": 2} | {k: int(num(k)) for k in extra}
WHOLE = ("round", "3lap", "3round", "1round", "6round", "7round", "8round", "9round", "10round", *([L11.KEY] if L11 else []), *ln.PASSING)  # ötekiler bunların parçasıdır
def crossings_of(ls):
    """Hattın geçtiği yol geçitleri; birbirine yakın olanlar tek geçit sayılır."""
    cross = sorted(ls.project(q) for q in (Point(P(n)) for n in nodes.values() if tag(n, "railway") in ("tram_level_crossing", "level_crossing")) if ls.distance(q) < 1.6); groups = []
    for c in cross:
        if groups and c - groups[-1][1] < 32: groups[-1][1] = c
        else: groups.append([c, c])
    return [[round(a, 1), round(b, 1)] for a, b in groups]
thin = lambda p: p[:-1:2] + p[-1:]  # uzun hatlarda iki metrede bir nokta yeter
routes = {}
for k, pts in paths.items():
    ls = LineString(pts)
    stops = [{"name": n, "s": round(s, 1)} for n, s in placed[k]]
    routes[k] = {"line": LINES[k], "pts": [[round(x, 2), round(z, 2)] for x, z in (thin(pts) if LINES[k] != 2 else pts)], "stops": stops, "crossings": crossings_of(ls)}
    print(k, round(ls.length), stops, routes[k]["crossings"])

# ---------------------------------------------------------------- bölge
step_()
# Ortak ray bir kez sayılır
laid = {k: ln.lap(paths[k], routes[k]["stops"]) if k in ("round", "3lap", "1round", "6round", "7round", "8round", "9round", "10round", "11round") else paths[k] for k in WHOLE}
route_lines = [laid["round"]]
def halves(k):
    """Griesheim'de dönen hat aynı tek raydan iki kez geçer; gidişi ve dönüşü ayrı döşenir"""
    ls = LineString(laid[k]); far = [p for p in laid[k] if p[0] < wt.EDGE]
    if not far or L11 and k == L11.KEY: return [laid[k]]
    turn = ls.project(Point(P({"lat": ln.BAR_OUTER[1], "lon": ln.BAR_OUTER[2]}))); return [list(substring(ls, 0, turn).coords), list(substring(ls, turn, ls.length).coords)]
for k in WHOLE[1:]:
    for part in halves(k): route_lines += ln.fresh(part, route_lines)
REACH = {"round": 300, "1round": 120, "6round": 120, "7round": 120, "8round": 120, "9round": 130, "10round": 130}  # hattın iki yanında kurulan şehir, metre
wide = LineString(paths["3lap"]).intersection(box(-3000, -3000, 3000, SOUTH))
zone = unary_union([LineString(paths[k]).simplify(2).buffer(d, 6) for k, d in REACH.items()] + [wide.simplify(2).buffer(220, 6), Point(305, 7320).buffer(150), Point(800, 2380).buffer(150), *wt.reach_zones(lambda i: Polygon(line(ways[i])))] + ([L11.zone()] if L11 else [])).intersection(ZONE_BOUNDS)
prepare(zone)
# Sonderfahrt: haritanın içinde kalan bütün raylar, makastan makasa (js/sim/free.js)
city = zone.buffer(-5); prepare(city)
first = ln.through(net, spot([ln.BA_OUT, *ln.LINE3_OUT[:2]]))[-2:]
depot_way = LineString(ln.through(net, [*spot([ln.SOUTH_DOWN[-1]]), *ln.DEPOT, *spot([ln.SOUTH_UP[0]])], .9))
yard_ways = [w for w in trams if tag(w, "service") == "yard" and line(w)[0][1] > 7000]
in_yard = lambda w: depot_way.distance(LineString(line(w)).interpolate(.5, normalized=True)) > .5  # depoda yalnız dolaşma rayı açıktır, park rayları değil
ways_to = [LineString(paths[k]) for k in ("1out", "1back", "3out", "3back", "10out", "10back")] + [LineString(part) for part in halves("9round")] + [LineString(ln.through(net, spot(ln.HALL_LOOP), .9))]
def directed(w):
    """Koridorda yönü haritada yazmayan ray, hattın üstünden geçtiği yönde kullanılır; yoksa serbest sürüşte kilometrelerce ters raydan gidilirdi"""
    g = line(w); mid = LineString(g).interpolate(.5, normalized=True)
    if one_way(w) or not CORRIDORS.contains(mid): return g, one_way(w)
    runs = {ls.project(Point(g[-1])) > ls.project(Point(g[0])) for ls in ways_to if ls.distance(mid) < .8 and ls.distance(Point(g[0])) < 1.2 and ls.distance(Point(g[-1])) < 1.2}
    return (g if True in runs else g[::-1], True) if len(runs) == 1 else (g, False)
open_net = ln.network([directed(w) for w in trams if w not in yard_ways or not in_yard(w)])
free = fn.edges(*fn.endless(open_net, lambda p: city.contains(Point(p)), tuple(first), .75))
for i, e in enumerate(free):  # yumuşatma uçlarda eksik kaldığı için önceki ve sonraki parçayla birlikte, ortadan ortaya döşenir
    for before in (b for b in free if i in b["next"]):
        for n in e["next"]:
            whole = LineString(smooth(before["p"] + e["p"][1:] + free[n]["p"][1:])); a, b = (LineString(x["p"]).length / 2 for x in (before, free[n]))
            route_lines += ln.fresh(list(substring(whole, a, whole.length - b).coords), route_lines)
corr = unary_union([LineString(r).simplify(0.03) for r in route_lines])
def poly(e):
    try:
        if e["type"] == "way":
            g = line(e)
            if len(g) < 4 or g[0] != g[-1]: return None
            p = Polygon(g)
        else:
            mem = lambda r: [LineString([P(g) for g in m["geometry"] if g]) for m in e["members"] if m["type"] == "way" and m.get("geometry") and (m["role"] or "outer") == r and len(m["geometry"]) > 1]
            o = unary_union(list(polygonize(unary_union(mem("outer"))))) if mem("outer") else None
            if o is None or o.is_empty: return None
            i = mem("inner")
            p = o.difference(unary_union(list(polygonize(unary_union(i))))) if i else o
        return p if p.is_valid else p.buffer(0)
    except Exception as err:
        print("atlandı", e["id"], err); return None
def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    return [p for p in getattr(g, "geoms", []) if p.geom_type == "Polygon"]
def ser(g, d=1, tol=0.12, mn=1.0):
    r = []
    for p in polys(g.simplify(tol)):
        if p.area < mn: continue
        r.append([[[round(x, d), round(z, d)] for x, z in ring.coords[:-1]] for ring in [p.exterior, *p.interiors]])
    return r

# ---------------------------------------------------------------- zemin
step_()
under = lambda e: tag(e, "tunnel") in ("yes", "building_passage", "covered") and tag(e, "tunnel") != "building_passage" or num(tag(e, "layer"), 0) < 0 or tag(e, "indoor") == "yes"
W = {"motorway_link": 4.4, "motorway": 11, "trunk": 11, "primary": 5.8, "secondary": 5.8, "tertiary": 5.4, "unclassified": 4.8, "residential": 4.6, "living_street": 4, "service": 2.9, "busway": 3.1, "primary_link": 3.4, "secondary_link": 3.4, "tertiary_link": 3.4, "construction": 4.8}
LANE = st_.LANE
track_beds = unary_union([LineString(line(w)).buffer(2.7) for w in trams])
LOW = L11.LOW if L11 else wt.EDGE + 60  # bunun batısındaki caddeler köprü altından geçer
lying = unary_union([track_beds, *[LineString(line(w)).buffer(6.5) for w in ways.values() if tag(w, "highway") == "primary" and line(w)[0][0] < LOW]] + ([L11.homes(ways.values(), line)] if L11 else []))  # üst köprülerin altından geçen ray ve cadde
grades, dug, raised, decks, high_lanes = wt.grades([w for w in ways.values() if w["type"] == "way" and len(w["geometry"]) > 1], line, lambda i: poly(ways[i]), zone, lying, track_beds, unary_union([LineString(line(w)).buffer(9) for w in ways.values() if tag(w, "highway") == "primary" and line(w)[0][0] < wt.EDGE]), smooth)
lifted = unary_union([raised, decks]); prepare(lifted)
road, foot, marks = [], [], []
for w in ways.values():
    h = tag(w, "highway")
    if not h or under(w) or len(w["geometry"]) < 2: continue
    g = LineString(line(w))
    if not g.intersects(zone) or w["id"] in wt.FOOTBRIDGES or any(wt.is_mine(c, w) for c in wt.CROSSINGS) and lifted.contains(g.interpolate(.5, normalized=True)): continue
    if h in W and tag(w, "area") != "yes":
        lanes = num(tag(w, "lanes"), None)
        wd = (lanes * LANE + .3 if lanes and h not in ("residential", "service") else W[h] * (0.62 if tag(w, "oneway") == "yes" and h in ("residential",) else 1))
        road.append(g.buffer(wd / 2, 4, cap_style=1))
        if lanes and lanes >= 2 and h in ("primary", "secondary", "tertiary"):
            for i in range(1, int(lanes)):
                o = g.parallel_offset(abs(i - lanes / 2) * LANE, "left" if i < lanes / 2 else "right") if i != lanes / 2 else g
                for part in ([o] if o.geom_type == "LineString" else list(o.geoms)):
                    if len(part.coords) > 1: marks.append(part)
    elif h in ("footway", "path", "cycleway", "pedestrian", "steps") and tag(w, "area") != "yes":
        foot.append(g.buffer(1.3 if h != "pedestrian" else 2.5, 3))
pick = lambda f: unary_union([p for p in (poly(e) for e in area if e["type"] != "node" and f(e) and not under(e)) if p is not None and p.intersects(zone)])
green = pick(lambda e: tag(e, "landuse") in ("grass", "meadow", "village_green", "flowerbed", "forest", "recreation_ground") or tag(e, "leisure") in ("park", "garden", "pitch") or tag(e, "natural") in ("wood", "scrub", "grassland"))
water = pick(lambda e: tag(e, "natural") == "water" or tag(e, "amenity") == "fountain")
rail = pick(lambda e: tag(e, "landuse") == "railway")
apron = dp.apron([LineString(line(w)) for w in yard_ways]).union(poly(ways[dp.HALL]))
plaza = pick(lambda e: tag(e, "highway") in ("pedestrian", "footway") and (tag(e, "area") == "yes" or e["type"] == "relation" or e["geometry"][0] == e["geometry"][-1]))
R = unary_union(road)
route_pts = paths["round"]
track_raw = [smooth(line(w), 2.0) if LineString(line(w)).length > 6 else line(w) for w in trams if not under(w) and LineString(line(w)).intersects(zone)]
track_all = st_.rails_on_route(track_raw, route_lines)
tb = unary_union([LineString(t).buffer(1.55, 3, cap_style=2) for t in track_all]).buffer(1.2).buffer(-1.2).intersection(zone)  # yan yana iki hattın arası da parkedir
ramps = unary_union(st_.ramp_polygons())
marks = unary_union([unary_union(marks).difference(tb.buffer(1)).difference(ramps.buffer(.5)).intersection(zone), sh.DIVIDER.buffer(.13, cap_style=2)])
stream, bed = md.trench(lambda i: poly(ways[i]), smooth)
heavy = [line(w) for w in ways.values() if tag(w, "railway") == "rail" and not under(w) and LineString(line(w)).intersects(zone)]
bays = [p for p in (poly(w) for w in ways.values() if tag(w, "railway") == "platform" and len(w["geometry"]) > 3) if p is not None and yard_.is_bay(p)]
pit, spans = yard_.outline(lambda i: poly(ways[i]), heavy, bays, R.buffer(.6), unary_union([poly(e) for e in area if tag(e, "building") not in (None, "roof", "train_station") and e["type"] == "way" and yard_.is_near(line(e)) and poly(e) is not None]))
over = unary_union(list(spans.values())); pit_floor = yard_.bottom(pit, spans, heavy, bays); dug = unary_union([dug, pit.difference(over)])
dug = dug.difference(tb.buffer(.3)); layers, used = {}, unary_union([tb, ramps, bed, dug, raised])
# Benzin istasyonunun sahası; yaya ve bisiklet yolu kesilmez
FUEL = dict(canopy=55226823, shop=154749717, wash=154750979, path=150003459)
fuel = {k: poly(ways[FUEL[k]]) for k in ("canopy", "shop", "wash")}; fuel_path = LineString(line(ways[FUEL["path"]]))
R = unary_union([R, fuel["canopy"].buffer(4.5).difference(unary_union([fuel["shop"], fuel["wash"], fuel_path.buffer(3)]))])
R = unary_union([R, sn.forecourt(lambda i: poly(ways[i]))]).difference(ramps.buffer(.4))
if L11: R = unary_union([R, L11.station_road()])
# Rheinstraße'nin kuzey kenarındaki kırmızı bisiklet şeridi, Rhein-/Neckarstraße durağının yanı
bike = LineString([c for k in (30822578, 47085444) for c in line(ways[k])][:-1]).simplify(.2)
bike = next(o for o in (bike.parallel_offset(LANE + .15 + .85, side) for side in ("left", "right")) if o.centroid.y < bike.centroid.y)
R = unary_union([R, bike.buffer(.95, cap_style=2)])
for name, g in (("water", water), ("road", R), ("apron", apron), ("walk", unary_union(foot + [plaza])), ("green", green), ("ballast", rail.difference(over))):
    g = g.intersection(zone).difference(used).buffer(-0.02).buffer(0.02)
    layers[name] = g; used = unary_union([used, g])
centre = box(545, -330, 1075, 140).union(box(-860, -140, -690, 170))
paved = unary_union([layers["road"].buffer(2.6), layers["walk"].buffer(1.2), tb.buffer(1.2), centre, over])
rest = zone.difference(used)
layers["setts"] = eb.setts(unary_union([rest, layers["walk"]])); rest = rest.difference(layers["setts"]); layers["walk"] = layers["walk"].difference(layers["setts"])
layers["pave"], layers["yard"] = rest.intersection(paved), rest.difference(paved)
# Hauptbahnhof meydanı: yelpaze dizili küçük parke
square = unary_union([box(-860, -140, -690, 75), box(597, -152, 752, -24)]).intersection(zone)  # Hauptbahnhof önü ve Luisenplatz
layers["square"] = unary_union([layers["pave"], layers["walk"]]).intersection(square)
for k in ("pave", "walk"): layers[k] = layers[k].difference(square)
kerb = st_.kerbs(polys(layers["road"]), unary_union([tb.buffer(.35), ramps.buffer(.6)]))
# çim yataklı ray: yol ve meydan dışında kalan tramvay yatağı
south = EBERSTADT
def bed_of(*kinds):
    """Koridorda yüzeyi haritada yazan ray yatağı: çim ya da çakıl"""
    return tb.intersection(south).intersection(unary_union([LineString(line(w)).buffer(2.7) for w in trams if tag(w, "surface") in kinds and w not in yard_ways]))
stop_beds = unary_union([p.buffer(6, cap_style=2) for p in (poly(e) for e in area if e["type"] == "way" and tag(e, "railway") == "platform") if p is not None and CORRIDORS.contains(p.centroid)])  # durakta ray taş döşelidir
if L11: stop_beds = unary_union([stop_beds, L11.sq.paved()])
layers["lawn"] = bed_of("grass").buffer(2.4, join_style=2).buffer(-.1).intersection(tb).intersection(box(wt.EDGE, SOUTH, 3000, eb.GRASS_TRACK)).difference(stop_beds); layers["ballast"] = unary_union([layers["ballast"], bed_of("none", "gravel", "ballast").difference(layers["lawn"]), tb.intersection(wt.BALLAST).difference(unary_union([stop_beds, R]))])
# Karlstraße ile Bessunger Straße'de ray caddenin asfaltındadır (OSM: embedded_rails)
embedded = unary_union([sh.ASPHALT, unary_union([R, *[LineString(line(w)).buffer(5) for w in ways.values() if tag(w, "embedded_rails") == "tram"]]).intersection(sh.BRANCH), R.intersection(wt.BALLAST)]).difference(layers["lawn"])
layers["trackbed"] = tb.difference(unary_union([layers["lawn"], layers["ballast"], embedded])); layers["road"] = unary_union([layers["road"], tb.intersection(embedded).difference(layers["ballast"])])
def tiled(g, size=400):
    """Büyük alan karelere bölünür: oyun yalnız görünen kareyi çizer. Önce sadeleştirilir ki komşu karelerin kenarı birbirine otursun."""
    x0, y0, x1, y1 = g.bounds; g = g.simplify(.06); out = []
    for i in range(math.floor(x0 / size), math.floor(x1 / size) + 1):
        for j in range(math.floor(y0 / size), math.floor(y1 / size) + 1): out += [r for p in polys(g.intersection(box(i * size, j * size, (i + 1) * size, (j + 1) * size))) for q in holes.pieces(p) for r in ser(q, 2, 0, .1)]
    return out
ground = {k: tiled(v) if not v.is_empty else [] for k, v in layers.items()}

# ---------------------------------------------------------------- binalar
step_()
HGT = {"apartments": 14.5, "residential": 13, "office": 17, "retail": 13, "commercial": 15, "university": 16, "house": 9, "detached": 8, "garage": 2.8, "garages": 2.8, "shed": 2.6, "carport": 2.6, "kiosk": 3.2, "service": 3.5, "substation": 4, "roof": 4.6, "industrial": 8, "church": 14, "hotel": 19, "hospital": 16, "train_station": 14, "government": 17, "public": 15, "school": 12, "parking": 12}
track_clear = corr.buffer(1.6); track_inner = track_clear.buffer(-.01); prepare(track_clear); prepare(track_inner)
parts, bld = [], []
for e in area:
    if e["type"] == "node" or not (tag(e, "building") or tag(e, "building:part")) or tag(e, "location") == "underground" or num(tag(e, "layer"), 0) < 0: continue
    p = poly(e)
    if e["id"] == 99167309 or p is None or p.area < 7 or not zone.contains(p.centroid): continue
    p = max(polys(p), key=lambda q: q.area)
    (parts if tag(e, "building:part") and not tag(e, "building") else bld).append((e, p))
tree = STRtree([p for _, p in parts]) if parts else None
shelters, roofs = [], []
track_line = corr
is_shelter = lambda e, p: tag(e, "amenity") == "shelter" and p.area < 160
SKIP = {540521202, 33436097, FUEL["canopy"], FUEL["shop"]}  # elle biçimlendirilenler: js/world/landmarks.js, fuel.js
PAVILION, ARCADE, HOMES = 165023750, 196574494, 196574491  # INTeF, sütunlu beyaz bina, balkonlu apartman
SKIP = SKIP | {PAVILION, 170480608, 438264221, 438264224, 438264227, 438443735, 1560481888}  # INTeF, Ludwigsmonument'in parçaları, Luisenplatz'daki geçici banka kabini
castle, station = poly(ways[33436097]), poly(ways[540521202])
SHAPED = [castle, station, fuel["shop"], poly(ways[wt.WAGENHALLE])]  # elle biçimlendirilen yapıların içine ağaç ve yaya konmaz
FLAT_SHELTERS = {1545233880, 1545233881}  # Rhein-/Neckarstraße: düz çatılı uzun saçaklar
# Sokak görüntüsüne göre cepheler: renk, cephe türü (js/world/city.js), yükseklik, sütunların boyu
ROUND_SHELTERS = {165060669, 165060670, 165060671, 439909637}  # Luisenplatz'daki yuvarlak köşkler
PLAZA = {53315512: dict(c="#aeb1b2", s=1, h=17.4), 2257012: dict(c="#b4b7b9", s=6), 169526927: dict(c="#b4b7b9", s=6), 286345441: dict(c="#8b9397", s=6), 169464631: dict(c="#9ba0a2", s=6), 53323934: dict(c="#d6d5cf", s=6), 286738133: dict(c="#93979a", s=0), 162865438: dict(c="#e9e4d6", s=0), 27435835: dict(c="#e4decd", s=3), 162865435: dict(c="#d8cfba", s=0)}
# Willy-Brandt-Platz: kuzeydoğuda beyaz ve boz ofis blokları, batıda bej konutlar, güneyde kırmızı kumtaşı çerçeveli mahkemeler
BRANDT = {1418017427: dict(c="#e6e7e6", s=1, shop=1), 1418017428: dict(c="#b5ada0", s=6, shop=1), 1418017429: dict(c="#e9e8e4", s=0, h=14, shop=1), 163450638: dict(c="#d9c8a4", s=0, shop=1), 186498255: dict(c="#d3c4a5", s=0, h=14, shop=1),
          163462111: dict(c="#e8dfcb", s=0), 163462105: dict(c="#dccfb2", s=0), 163450670: dict(c="#e3d6bd", s=0), 163450645: dict(c="#cdb994", s=0), 186498251: dict(c="#d8cdb6", s=0), 3803566: dict(c="#e4ddcc", s=7, h=18), 3803567: dict(c="#e0dac9", s=8, h=18), 27269516: dict(c="#c6c4bd", s=9)}
PASSAGE, GLASS_BRIDGES = 286738138, (286738135, 286738139)  # mahkemeler arasındaki geçitler: js/world/courts.js
SKIP = SKIP | sn.SKIP | {wt.WAGENHALLE, PASSAGE, *GLASS_BRIDGES, dp.HALL}
RED_PAVING = [590, -480, 62]  # x, z, yarıçap: peronlar kırmızı döşemelidir
LOOKS = PLAZA | BRANDT | eb.CHURCH | sn.LOOKS | {ARCADE: dict(c="#eceae4", s=0, h=14.2, m=3.6), HOMES: dict(c="#d9d3c6", s=0), 33138153: dict(c="#454c54", s=6), 33138166: dict(c="#41474e", s=1), 287199482: dict(c="#c9bfa9", s=1), 1123934465: dict(c="#a3836c", s=0)}
if L11: LOOKS |= L11.gar.LOOKS
biggest = lambda g: max(polys(g), key=lambda q: q.area)
HEIGHTS = {FUEL["wash"]: 4.3}  # haritada yüksekliği yazmayan alçak yapı
buildings, houses = [], []
for src, (e, p) in [("b", b) for b in bld] + [("p", b) for b in parts]:
    if src == "b" and tree is not None:
        idx = [i for i in tree.query(p) if parts[i][1].intersection(p).area > parts[i][1].area * .8]
        cov = sum(parts[i][1].area for i in idx)
        if cov > p.area * 0.7: continue
    if e["id"] in SKIP: continue
    if is_shelter(e, p):
        if track_line.distance(p.centroid) < 60: shelters.append([*st_.shelter(p, track_line), 4 if e["id"] in eb.SHELTERS else 2 if e["id"] in FLAT_SHELTERS else 3 if e["id"] in ROUND_SHELTERS else int(-900 < p.centroid.x < -650)])
        continue
    if tag(e, "building") == "roof" and p.centroid.distance(track_line) < 60: roofs.append([st_.setback(p, [(.5, 0)])[0][:-1], round(num(tag(e, "height"), 4.4), 1)])
    t = tag(e, "building") if src == "b" else tag(e, "building:part")
    lv, rl = num(tag(e, "building:levels")), num(tag(e, "roof:levels"), 0)
    is_far = CORRIDORS.contains(p.centroid); is_home = is_far and t in ("yes", "house", "detached", "residential", "apartments", "semidetached_house", "terrace") and 60 < p.area < 620 or eb.is_street_house(p, t, track_line)  # koridorun evleri: iki ya da üç kat, eğik çatı
    if is_far and (is_home or t in ("yes", "house", "detached", "residential", "apartments", "semidetached_house", "terrace") and 60 < p.area < 1400): houses.append(p)
    if is_home and not lv: lv = eb.HOUSES.get(tag(e, "addr:housenumber"), {}).get("lv") if tag(e, "addr:street") == eb.ROAD else None
    if is_home and not lv: lv = 3 if t == "apartments" else 2
    h = num(tag(e, "height")) or HEIGHTS.get(e["id"]) or (lv * 3.3 + 0.8 if lv else HGT.get(t, 11 if p.area > 90 else 4))
    shape = tag(e, "roof:shape") or ("hipped" if t in ("apartments", "house", "detached", "residential") and p.area < 520 and len(p.exterior.coords) < 14 else ("hipped" if e["id"] % 3 == 0 else "gabled") if is_home else "flat")
    rh = num(tag(e, "roof:height")) or (0 if shape == "flat" else max(2.2, rl * 2.8 or 3.2))
    if not tag(e, "height") and shape != "flat": h += rh
    mh = num(tag(e, "min_height")) or (num(tag(e, "building:min_level"), 0) * 3.3)
    look = LOOKS.get(e["id"], {})
    h, mh, shape = look.get("h", h), look.get("m", mh), look.get("rs", shape)
    if track_clear.intersects(p) and 0 < p.intersection(track_clear).area < p.area * .08: p = biggest(p.difference(track_clear))  # raya az değen bina kaldırılmaz, köşesi kesilir
    if track_inner.intersects(p) and mh < 5: mh = 5.4 if h > 7 else None
    if mh is None: continue
    if t in ("roof", "carport", "bridge") and mh < 1: mh = max(2.8, h - .5)
    rings = ser(p, 1, 0.15)
    if not rings: continue
    buildings.append({k: v for k, v in dict(r=rings[0], h=round(max(h, mh + .4), 1), m=round(mh, 1) or None, rs=None if shape == "flat" else shape, rh=round(min(rh, h * .6), 1) or None, t=t, c=tag(e, "building:colour"), rc=tag(e, "roof:colour"), mat=tag(e, "building:material"), n=tag(e, "name"), look={k: look[k] for k in ("c", "s", "shop", "own") if k in look} if look else None).items() if v is not None} | eb.dress(e, p, corr, is_home))

# Rhein-/Neckarstraße durağının çevresi ve Friedensplatz'daki alçak yapı: js/world/quarter.js, pavilion.js
buildings = yard_.settle(buildings, pit)
ring2 = lambda p: [[round(a, 2), round(b, 2)] for a, b in p.exterior.coords[:-1]]
pavilion = biggest(poly(ways[PAVILION]).difference(corr.buffer(1.8))).simplify(.1)
arcade, homes = poly(ways[ARCADE]), poly(ways[HOMES])
buildings.append(dict(r=ser(biggest(arcade.buffer(-2.6, join_style=2)), 1, .15)[0], h=3.6, t="retail", look=dict(c="#8f9294", s=2)))
fences = [l for k in (1423544932, 1423544933) for l in st_.lines(LineString(line(ways[k])).difference(unary_union([poly(ways[i]).buffer(.5) for i in FLAT_SHELTERS])))]
quarter = dict(arcade=ring2(arcade), homes=ring2(homes), fences=[[[round(a, 2), round(b, 2)] for a, b in l.coords] for l in fences], bike=[[round(a, 2), round(b, 2)] for a, b in bike.coords])
pavilion_ = dict(ring=ring2(pavilion), upper=ring2(biggest(pavilion.buffer(-2.3, join_style=2).intersection(box(853, -300, 900, -200))).simplify(.4)))

# ---------------------------------------------------------------- noktalar
step_()
pt = lambda n: [round(v, 1) for v in P(n)]
sel = lambda f: [pt(n) for n in nodes.values() if f(n) and zone.contains(Point(P(n)))]
clear = unary_union([tb.buffer(0.6), dug.buffer(1), lifted.buffer(1.5)])
clear_wide, road_wide, road_near = clear.buffer(1), R.buffer(1), R.buffer(.5)  # döngülerde yeniden hesaplanmaz
[prepare(g) for g in (clear, zone, clear_wide, road_wide, road_near)]
trees = [t for t in sel(lambda n: tag(n, "natural") == "tree") if not clear.contains(Point(t))]
for w in ways.values():
    if tag(w, "natural") == "tree_row":
        g = LineString(line(w))
        for i in range(int(g.length // 9) + 1):
            q = g.interpolate(i * 9)
            if zone.contains(q) and not clear.contains(q): trees.append([round(q.x, 1), round(q.y, 1)])
# Rheinstraße'nin kuzey kaldırımındaki çınar sırası (haritada yok, sokak görüntüsünde var)
for i in range(int(fuel_path.length // 9)):
    q, r = fuel_path.interpolate(i * 9), fuel_path.interpolate(i * 9 + 1); q = Point(q.x + (r.y - q.y) * 3.6, q.y - (r.x - q.x) * 3.6)
    if q.x < -204 and not road_wide.contains(q) and not clear.contains(q) and all(math.dist((q.x, q.y), t) > 6 for t in trees): trees.append([round(q.x, 1), round(q.y, 1)])
# Willy-Brandt-Platz ve Herrngarten kıyısındaki yaşlı ağaçlar
court_yards = unary_union([p.buffer(14) for e, p in bld if e["id"] in (3803566, 3803567, 27269516)])
for g in polys(green.intersection(Point(600, -480).buffer(115)).difference(court_yards)):
    x0, y0, x1, y1 = g.bounds; inner = g.buffer(-1)
    for i in range(int((x1 - x0) / 10) + 1):
        for j in range(int((y1 - y0) / 10) + 1):
            q = Point(x0 + 4 + i * 10 + (j % 2) * 4, y0 + 4 + j * 10 + (i * 7 % 5) - 2)
            if inner.contains(q) and not clear_wide.contains(q) and all(math.dist((q.x, q.y), t) > 7 for t in trees): trees.append([round(q.x, 1), round(q.y, 1)])
trees += [[x, z] for x, z in ((549, -494), (553, -483), (545, -474), (569, -457), (561, -449), (549, -450)) if not clear_wide.contains(Point(x, z)) and not road_near.contains(Point(x, z))]
B_all = unary_union([Polygon(b["r"][0]).buffer(1) for b in buildings if not b.get("m")] + [g.buffer(1) for g in (pavilion, *SHAPED)])
prepare(B_all)
import random; random.seed(7)
woods = pick(lambda e: tag(e, "natural") == "wood" or tag(e, "landuse") in ("forest", "cemetery")).intersection(zone); cemetery = pick(lambda e: tag(e, "landuse") == "cemetery").intersection(zone); south = CORRIDORS
for g in polys(woods.difference(south)):
    for _ in range(int(g.area / 60)):
        x0, y0, x1, y1 = g.bounds; q = Point(random.uniform(x0, x1), random.uniform(y0, y1))
        if g.contains(q) and not clear.contains(q): trees.append([round(q.x, 1), round(q.y, 1)])
B_all = B_all.union(poly(ways[dp.HALL]).buffer(1)).union(apron.buffer(-3)); prepare(B_all)
railway = yard_.data(pit, spans, pit_floor, heavy, bays, buildings, zone, B_all)
trees = [t for t in trees if not B_all.contains(Point(t))]
pines, trees = [t for t in trees if eb.is_pine(t)], [t for t in trees if not eb.is_pine(t)]
hard = unary_union([layers["road"], layers["walk"], B_all, tb.buffer(2.5), bed, dug, lifted]); prepare(hard)
church = next(b["r"][0] for b in buildings if b.get("n") == "Christuskirche")
more, autumn, shrubs = pl.around_church(church, hard); pines += more
height, hill = pl.hill(woods, corr, hard)
forest, undergrowth = [sum(cols, []) for cols in zip(*(pl.forest(woods.intersection(part), corr, unary_union([hard, clear]), height) for part in (EBERSTADT, wt.CORRIDOR, nt.CORRIDOR)))]; shrubs += undergrowth
dry = unary_union([layers["road"], layers["walk"], B_all, tb.buffer(3)]); shade, reeds = md.banks(stream, dry); trees += shade; shrubs += reeds
graves = [g for part in (EBERSTADT, wt.CORRIDOR, nt.CORRIDOR) for g in pl.graves(cemetery.intersection(part), corr, hard)]
trees = [t for t in trees if not CORRIDORS.contains(Point(t)) or not woods.contains(Point(t))]
leafy, conifers = pl.gardens(unary_union([layers["yard"], layers["green"]]).difference(woods), corr, unary_union([hard, clear]), [*trees, *pines, *autumn, *forest], [wt.BELT, nt.BELT])
trees += leafy; pines += conifers
rails = unary_union([tb.buffer(3), lifted.buffer(3), dug, sn.forecourt(lambda i: poly(ways[i]))]); prepare(rails)  # ağaç tacı raya ve havai hatta girmez
trees, pines, autumn = ([t for t in ts if not rails.contains(Point(t[:2]))] for ts in (trees, pines, autumn))
print("orman", len(forest), sum(t[2] for t in forest), "bahçe", len(leafy), len(conifers), "kilise", len(more), len(autumn), len(shrubs))
print("ağaç", len(trees), sum(t[1] > SOUTH for t in trees))
lamps = [p for p in sel(lambda n: tag(n, "highway") == "street_lamp") if not dug.contains(Point(p))]
tlights = sel(lambda n: tag(n, "highway") == "traffic_signals")
crossings = sel(lambda n: tag(n, "highway") == "crossing")
plats = [p for p in (poly(e) for e in area if e["type"] == "way" and (tag(e, "public_transport") == "platform" or tag(e, "railway") == "platform" or tag(e, "highway") == "platform")) if p is not None]
# Goethestraße: OSM'de peronun yalnız noktası var; rayın sağına kurulur
for way, stop in (("3out", ln.EAST_DOWN[3]), ("3back", ln.EAST_UP[5])):
    ls = LineString(paths[way]); at = next(s for n, s in placed[way] if n == stop[0])
    plats += polys(substring(ls, at - 30, at + 4).buffer(4.1, cap_style=2, single_sided=True).difference(corr.buffer(1.32)).difference(B_all))
plat = unary_union([*plats, *[poly(ways[i]).buffer(1, join_style=2) for i in eb.SHELTERS]]).difference(corr.buffer(1.32)).intersection(corr.buffer(45)) if plats else Polygon()
def kerb_gap(whole, s):
    """Peron rayın hemen yanında değilse (arada araba şeridi varsa) yolcunun beklediği yerin uzaklığı, metre"""
    m, n = whole.interpolate(s), whole.interpolate(s + 1); d = m.distance(n)
    at = lambda off: Point(m.x - (n.y - m.y) / d * off, m.y + (n.x - m.x) / d * off)
    return next((g for g in (0, 1, 2, 3, 4) if plat.contains(at(2.4 + g)) and plat.contains(at(2.9 + g))), 0)
for k, r in routes.items():
    whole = LineString(r["pts"])
    for st in r["stops"]:
        # Hat kendi üstünden geçer; peron yalnız durağın çevresindeki parçada aranır
        base = max(0, st["s"] - 90); ls = substring(whole, base, min(whole.length, st["s"] + 60)); near_ls = ls.buffer(6); close = [p for p in plats if near_ls.intersects(p)]
        best = []
        for p in close:
            for q in polys(p.intersection(near_ls)):
                s0 = [base + ls.project(Point(c)) for c in q.exterior.coords]
                a, b = min(s0), max(s0)
                if b - a < 12 or a > st["s"] + 25 or b < st["s"] - 25: continue
                m = whole.interpolate((a + b) / 2); n = whole.interpolate((a + b) / 2 + 1); c = q.centroid
                side = (n.x - m.x) * (c.y - m.y) - (n.y - m.y) * (c.x - m.x)  # z güneye baktığı için + = sağ
                best.append((b - a, round(a, 1), round(b, 1), "R" if side > 0 else "L"))
        right = [b for b in best if b[3] == "R"] or best
        if right: _, st["a"], st["b"], st["side"] = max(right)
        if right and (gap := kerb_gap(whole, (st["a"] + st["b"]) / 2)): st["gap"] = gap
        print(k, st)
# Serbest ağın durakları: hatların peronları, aynı yöne giden parçaların üstünde
ends = []
for r in routes.values():
    whole = LineString(r["pts"]); ends += [(st, whole.interpolate(st["b"]), whole.interpolate(st["b"] - 3)) for st in r["stops"] if "b" in st]
def lone_stop(ls):
    """Hiçbir hattın geçmediği parçanın sağındaki peron (Luisenplatz'ın iki virajı); adını en yakın duraktan alır"""
    best = []
    for q in (q for p in plats for q in polys(p.intersection(ls.buffer(6)))):
        at = [ls.project(Point(c)) for c in q.exterior.coords]; a, b = min(at), max(at); m, n = ls.interpolate((a + b) / 2), ls.interpolate((a + b) / 2 + 1); c = q.centroid
        name, far = min(((st["name"], c.distance(o)) for st, o, _ in ends), key=lambda x: x[1])
        if b - a >= 18 and far < 90 and (n.x - m.x) * (c.y - m.y) - (n.y - m.y) * (c.x - m.x) > 0: best.append((b - a, dict(name=name, a=round(a, 1), b=round(b, 1), side="R")))
    return [max(best, key=lambda x: x[0])[1]] if best else []
for e in free:
    ls = LineString(e["p"]); found = []
    for st, q, before in ends:
        b = ls.project(q)
        if ls.distance(q) < 1 and b > 3 and ls.project(before) < b and all(abs(b - x["b"]) > 25 for x in found): found.append(dict(name=st["name"], a=round(b - st["b"] + st["a"], 1), b=round(b, 1), side=st["side"], **({"gap": st["gap"]} if "gap" in st else {})))
    e |= dict(stops=sorted(found or lone_stop(ls), key=lambda x: x["b"]), x=crossings_of(ls)); e["p"] = [[round(a, 2), round(b, 2)] for a, b in e["p"]]
    print("serbest", free.index(e), round(ls.length), e["next"], e["stops"], e["x"])
# Sefer Hauptbahnhof'un kalkış peronunda başlar: o parça listenin başına alınır
gate = Point(P({"lat": ln.HBF[1], "lon": ln.HBF[2]})); home = min((i for i, e in enumerate(free) if e["stops"] and e["stops"][0]["name"] == "Hauptbahnhof"), key=lambda i: LineString(free[i]["p"]).distance(gate))
order = [home, *(i for i in range(len(free)) if i != home)]; free = [free[i] | dict(next=[order.index(n) for n in free[i]["next"]]) for i in order]
track_lines = [[[round(a, 2), round(b, 2)] for a, b in LineString(t).simplify(.008).coords] for t in track_all]
mk = [[[round(a, 1), round(b, 1)] for a, b in l.simplify(.1).coords] for l in ([marks] if marks.geom_type == "LineString" else [x for x in marks.geoms if x.geom_type == "LineString"]) if l.length > 5]
streets = [{"n": tag(w, "name"), "p": [[round(a, 1), round(b, 1)] for a, b in line(w)]} for w in ways.values() if tag(w, "highway") in ("primary", "secondary", "tertiary", "residential") and tag(w, "name") and LineString(line(w)).intersects(zone) and not under(w)]
hist = [{"n": tag(n, "name"), "p": pt(n), "k": tag(n, "historic")} for n in nodes.values() if tag(n, "historic") and tag(n, "name") and zone.contains(Point(P(n)))]
# ---------------------------------------------------------------- direkler, trafik, yayalar, anıt
step_()
B_solid = unary_union([Polygon(b["r"][0]) for b in buildings if b["h"] > 3.5] + [pavilion, *SHAPED])
blocked = unary_union([tb.buffer(0.45), lifted.buffer(1), dug, ramps.buffer(.8), layers["road"], B_solid.buffer(0.3)]); prepare(blocked)
prepare(blocked)
poles = []
for k, pts in ((k, paths[k]) for k in WHOLE):
    ls = LineString(pts); last = None
    for i in range(int(ls.length // 34)):
        for ds in (0, 4, -4, 8, -8):
            s0 = i * 34 + 17 + ds; a = ls.interpolate(s0); b = ls.interpolate(s0 + 1); rx, rz = -(b.y - a.y), b.x - a.x
            c = next((Point(a.x + rx * o, a.y + rz * o) for o in (2.5, 2.9, 3.4, 4.2, 5.2, 6.5) if not blocked.contains(Point(a.x + rx * o, a.y + rz * o))), None)
            if c and all(math.dist((c.x, c.y), q[:2]) > (9 if k == "round" else 22) for q in poles):
                poles.append([round(v, 2) for v in (c.x, c.y, a.x, a.y)]); break
is_city_tunnel = lambda w: tag(w, "name") == "Citytunnel"
rw = [w for w in ways.values() if not any(wt.is_mine(c, w) for c in wt.CROSSINGS) and tag(w, "highway") in ("primary", "secondary", "tertiary") and not (L11 and w["id"] in L11.NO_CARS) and (is_city_tunnel(w) or not under(w)) and len(w["geometry"]) > 1]
arcs = []
for w in rw:
    g = line(w); one = tag(w, "oneway") == "yes"; n = int(num(tag(w, "lanes"), 2 if not one else 1)); per = n if one else max(1, n // 2)
    arcs.append(dict(id=w["id"], g=g, n=per, one=one, deep=is_city_tunnel(w)))
    if not one: arcs.append(dict(id=-w["id"], g=g[::-1], n=per, one=False, deep=False))
under_line = unary_union([LineString(line(w)) for w in ways.values() if is_city_tunnel(w)])
route_bed = corr.buffer(1.55)  # başka hatların rayları trafiği etkilemez
lanes = sh.join(st_.build_lanes(arcs, zone, route_bed.difference(L11.OPEN_TO_CARS) if L11 else route_bed, under_line, smooth, bool(L11)), paths["1round"], smooth)
if L11: lanes = L11.cars(lanes, smooth)
nodes_ = st_.traffic_net(lanes, route_bed, unary_union([B_solid, tb]), corr)
if L11: lanes = L11.posts(L11.one_junction(L11.sq.set_phases(lanes), nodes_))
# Rayın yanından sığ açıyla geçip tramvayı bekletmeyen birkaç şeride elle kavşak koyarız: araç/otobüs
# karşıdan gelen tramvayın gövdesine değmesin diye raya girmeden önce durur (bkz. tests/ride_north.test.js, 8back).
# (tohum nokta ~ rayın şeridi kestiği yer, 8back rayından örnek aralığı [a,b], durma çizgisi geriye, çıkış ileri)
for seed, rs, back, ahead in (((169.8, 5516.0), (11628, 11650), 14, 17), ((665.0, -1249.0), (4455, 4515), 22, 44)):
    if "8back" not in routes: break
    rls = LineString(routes["8back"]["pts"]); sp = Point(seed)
    i = min(range(len(lanes)), key=lambda j: LineString(lanes[j]["p"]).distance(sp))
    line = LineString(lanes[i]["p"])
    if line.distance(sp) > 3 or rs[1] > rls.length: continue
    proj = line.project(sp); post = line.interpolate(max(1, proj - back)); k = len(nodes_)
    track = [[round(q.x, 1), round(q.y, 1)] for q in (rls.interpolate(s) for s in range(rs[0], rs[1] + 1, 10))]
    nodes_.append([round(seed[0], 1), round(seed[1], 1), track, 2])  # en 2 m: yalnız bu raydaki tramvay kavşağı ister
    lanes[i]["x"] = sorted(lanes[i]["x"] + [[round(proj - back, 1), round(proj + ahead, 1), k, 0, 1, round(post.x + 3, 1), round(post.y, 1)]])
for l in lanes:
    q, d = l["p"][-1], LineString(l["p"]).length
    print("şerit", round(d), [round(v) for v in l["p"][0]], [round(v) for v in q], "uç hatta", round(track_line.distance(Point(q))), "kot", round(l["y"][-1], 1), len(l["x"]), "ışık")
lanes = [dict(p=[[round(x, 1), round(z, 1)] for x, z in l["p"]], x=l["x"], **(dict(y=[round(v, 2) for v in l["y"]]) if min(l["y"]) < 0 else {})) for l in lanes] + high_lanes
# tünelin içi: iki kolun birleştiği yere kadar görünür
tunnel = dict(depth=st_.TUNNEL_DEPTH, ramps=[dict(p=r["axis"], w=r["width"]) for r in st_.RAMPS], tubes=[[[round(a, 1), round(b, 1)] for a, b in q] for q in ([(585, -72.7), (597.7, -74), (610.2, -72.4), (619.6, -67.7), (629.2, -59.3), (636, -47.3), (640, -28)], [(616, -122.6), (618.1, -117.4), (630.7, -72.2), (636, -47.3)])])
low_walls = []; court = box(860, -150, 1035, -60)
no_wall = unary_union([corr.intersection(court.buffer(9)).buffer(2.4), R.intersection(court), B_solid.intersection(court.buffer(5)).buffer(.4)])
for w in ways.values():
    if tag(w, "barrier") not in ("wall", "retaining_wall"): continue
    for l in st_.lines(LineString(line(w)).intersection(court).difference(no_wall)):
        if l.length > 3: low_walls.append([[round(a, 1), round(b, 1)] for a, b in l.coords])
step_()
marks_ = dict(castle=dict(r=[[round(a, 2), round(b, 2)] for a, b in castle.simplify(.3).exterior.coords[:-1]], roof=st_.setback(castle.simplify(.3), [(0, 0), (1.9, 4.6), (6.4, 7.2)])), station=[[round(a, 2), round(b, 2)] for a, b in station.simplify(.4).exterior.coords[:-1]])
mon = poly(ways[99167309]).centroid
# Luisenplatz: çeşmeler, kafe şemsiyeleri, rayın yanındaki beyaz çizgiler (js/world/luisenplatz.js)
basins = [poly(ways[i]).centroid for i in (99167307, 99167308)]
def rows(p, gap=4.2):
    x0, y0, x1, y1 = p.bounds; free = p.buffer(-1.4).difference(unary_union([tb.buffer(3), *[Point(t).buffer(1.6) for t in trees]]))
    return [[round(x0 + i * gap, 1), round(y0 + j * gap, 1)] for i in range(int((x1 - x0) / gap) + 1) for j in range(int((y1 - y0) / gap) + 1) if free.contains(Point(x0 + i * gap, y0 + j * gap))]
tables = [t for i in (1428997162, 1429473343) for t in rows(poly(ways[i]))]
plaza_box = box(612, -128, 706, -44)
sides = [LineString(route_pts).parallel_offset(2.1, side) for side in ("left", "right")]
plaza_lines = [[[round(a, 2), round(b, 2)] for a, b in l.simplify(.05).coords] for g in sides for l in st_.lines(g.intersection(plaza_box).difference(unary_union([LineString(t).buffer(1.9) for t in track_all] + [plat.buffer(.3)]))) if l.length > 4]
# Yayanın yolunu kesen her şey; peron yüksek olduğu için tur atanlar oraya girmez
spots = [Point(p[:2]).buffer(.9) for p in (*trees, *lamps, *poles, *tlights)] + [Point(t).buffer(2) for t in tables] + [Point(s[:2]).buffer(max(s[4], s[5]) / 2 + .7) for s in shelters] + [b.buffer(6.6) for b in basins]
obstacles = unary_union([*spots, *[p.buffer(.8) for p in plats], poly(ways[99167309]).buffer(1), layers["water"].buffer(.6), bed.buffer(.5)])
near = corr.buffer(55); walkable = unary_union([layers[k].intersection(near).simplify(.1) for k in ("walk", "pave", "square")]).difference(unary_union([tb.buffer(1.8), ramps.buffer(1)])).difference(B_solid.buffer(.6)).difference(obstacles).buffer(-.5)  # turun iki çizgisi arasında 0,9 m var
step_(); prepare(walkable); walkers = []
def stroll(area, count):
    """Alanın içinde kalan düz yürüyüş çizgileri"""
    wp = polys(area); weights = [p.area for p in wp]; found = []; tries = 0
    while len(found) < count and tries < 15000:
        tries += 1; g = random.choices(wp, weights)[0]; x0, y0, x1, y1 = g.bounds; q = (random.uniform(x0, x1), random.uniform(y0, y1)); t = random.uniform(0, 6.28); L = random.uniform(9, 45)
        e = (q[0] + math.cos(t) * L, q[1] + math.sin(t) * L)
        if walkable.contains(LineString([q, e])): found.append([round(v, 1) for v in (*q, *e)])
    return found
walkers = stroll(walkable.difference(CORRIDORS), 320) + stroll(walkable.intersection(EBERSTADT), 260) + stroll(walkable.intersection(wt.CORRIDOR), 150) + stroll(walkable.intersection(nt.CORRIDOR), 150)
ring = lambda p: [[round(a, 2), round(b, 2)] for a, b in p.exterior.coords[:-1]]
def span_of(i):
    """Geçidin ekseni ve eni: en küçük dikdörtgenin uzun ortası."""
    c = list(poly(ways[i]).minimum_rotated_rectangle.exterior.coords); mid = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    if math.dist(c[0], c[1]) < math.dist(c[1], c[2]): c = c[1:4] + c[1:2]
    return [round(v, 2) for v in (*mid(c[1], c[2]), *mid(c[3], c[0]))], round(min(math.dist(c[0], c[1]), math.dist(c[1], c[2])), 2)


yard = LineString([(643.6, -439.3), (625.2, -435.3)]).parallel_offset(3, "left").difference(unary_union([R.buffer(.4), tb.buffer(1)]))
if yard.is_empty or yard.length < 4: print("mahkeme duvarına yer yok")
courts = dict(passage=dict(zip(("line", "depth"), span_of(PASSAGE))), bridges=[dict(zip(("line", "width"), span_of(i))) for i in GLASS_BRIDGES],
              walls=[[round(v, 2) for q in (l.coords[0], l.coords[-1]) for v in q] for l in st_.lines(yard) if l.length > 3])
print("mahkemeler", courts)
depot = dp.plan(poly(ways[dp.HALL]), [LineString(line(w)) for w in yard_ways], depot_way)
print("depo", len(depot["gates"]), "kapı", len(depot["bays"]), "salonda", len(depot["parked"]), "dışarıda")
barriers = eb.barriers([w for w in ways.values() if tag(w, "barrier")], line, corr, unary_union([tb.buffer(.3), layers["road"], dug, lifted]), CORRIDORS)
barriers["railing"] = [r for r in barriers["railing"] if not LineString(r[1]).intersects(poly(ways[md.BRIDGE]).buffer(3))]  # köprünün korkuluğunu js/world/modau.js çizer
street = unary_union([layers["road"], layers["walk"], layers["pave"], tb])
lawn, gates = fr.fronts(houses, track_line, street, unary_union([B_all.buffer(-.8), woods.difference(cemetery), dug.buffer(1), lifted.buffer(1), bed.buffer(.4), plat.buffer(1)]), [l for kind in barriers.values() for _, l in kind])
barriers = {k: v + lawn.get(k, []) for k, v in barriers.items()}
print("bahçe önü", gates, {k: len(v) for k, v in lawn.items()})
print("çit", {k: len(v) for k, v in barriers.items()})
buildings = [b for b in buildings if not b.get("look", {}).get("own")]
lanes, nodes_ = le.tidy(lanes, nodes_, routes)
data = dict(railway=railway, grades=grades, wagenhalle=ring2(poly(ways[wt.WAGENHALLE])), stations=sn.data(lambda i: poly(ways[i])), forest=forest, hill=hill, graves=graves, modau=md.data(stream, lambda i: poly(ways[i])), church=church, autumn=autumn, shrubs=shrubs, depot=depot, pines=pines, barriers=barriers, bikes=eb.BIKES, free=free, courts=courts, redPaving=RED_PAVING, square=dict(fountains=[[round(b.x, 1), round(b.y, 1)] for b in basins], parasols=tables, lines=plaza_lines), quarter=quarter, pavilion=pavilion_, fuel={k: ring(fuel[k]) for k in ("canopy", "shop")}, kerbs=kerb, shelters=shelters, roofs=roofs, tunnel=tunnel, nodes=nodes_, lowWalls=low_walls, landmarks=marks_, poles=poles, lanes=lanes, walkers=walkers, monument=[round(mon.x, 1), round(mon.y, 1)], origin=[LAT0, LON0], routes=routes, ground=ground, buildings=buildings, trees=trees, lamps=lamps, trafficLights=tlights, crossings=crossings, platforms=ser(plat, 2, .05), tracks=track_lines, marks=mk, streets=streets)
out = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else HERE.parent / ("experimental/11/map.json" if L11 else "data/map.json")
out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf8")
print(out.stat().st_size // 1024, "KB", {k: len(v) for k, v in data.items()}, {k: len(v) for k, v in ground.items()})
print([h for h in hist if "udwig" in h["n"]], [(b["n"], b["h"], b["t"]) for b in buildings if b.get("n")][:70])
