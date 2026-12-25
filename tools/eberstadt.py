"""Eberstadt evleri: hangi binanın dükkânı ya da ahşap karkası var, hattaki yüzü nerede; sokak görüntüsüne göre tek tek renkler."""
import math
from shapely.geometry import LineString, Point

CORE = (5560, 6420)   # güneye uzaklık, metre: Wartehalle ile Modaubrücke'nin ilerisi arasındaki eski merkez
STREET = 17           # metre; hatta bundan yakın ev caddeye bakar
ROAD = "Heidelberger Landstraße"
WHITE, CREAM = "#e9e7e0", "#e4d9bd"
# Kapı numarasına göre: c cephe, rc çatı rengi, rs çatı biçimi, lv kat sayısı
HOUSES = {
    "148": dict(c=WHITE, rc="#2f3135", rs="hipped"), "150": dict(c=CREAM, rc="#6d3b30", rs="hipped"), "152": dict(c=WHITE, rc="#7b4031", rs="hipped"), "154": dict(c=WHITE, rc="#4b3a31", rs="hipped"),
    "163": dict(c="#efece3", rc="#55443a", rs="gabled"), "165": dict(c="#e6dabb", rc="#3f3d3d", rs="hipped"), "167": dict(c=WHITE, rc="#a5523b", rs="gabled", lv=3), "171": dict(c=WHITE, rc="#a5523b", rs="gabled", lv=3),
}


def is_street_house(p, kind, track):
    """Eski merkezde caddeye bakan dükkânlı evler, haritada ticari yapı yazsa da evdir"""
    return CORE[0] + 140 < p.centroid.y < CORE[1] and kind in ("commercial", "retail", "yes", "house", "residential") and 40 < p.area < (1500 if kind in ("yes", "residential") else 700) and p.distance(track) < STREET


def facing(p, track):
    """Hatta bakan duvar: [orta x, orta z, dışa bakan yön x, z, boy]"""
    best = None; near = track.interpolate(track.project(p.centroid)); cx, cy = p.centroid.x, p.centroid.y; c = list(p.exterior.coords)
    for a, b in zip(c, c[1:]):
        n = math.dist(a, b)
        if n < 4: continue
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; nx, ny = -(b[1] - a[1]) / n, (b[0] - a[0]) / n
        if p.buffer(.01).contains(Point(mx + nx * .3, my + ny * .3)): nx, ny = -nx, -ny
        d = math.dist((near.x, near.y), (mx, my)); turn = ((near.x - mx) * nx + (near.y - my) * ny) / max(d, .1)
        if turn > .75 and (best is None or d < best[0]): best = (d, [round(v, 2) for v in (mx, my, nx, ny, n)])
    return best[1] if best else None


def is_shop(front, key):
    """Çarşı Wartehalle ile Modaubrücke arasındadır; güneyde dükkân seyrekleşir. Uzun cepheler evdir"""
    return front[4] < 22 and (key % 5 > 0 if CORE[0] + 60 < front[1] < 6060 else key % 4 == 0)


def dress(e, p, track, is_home):
    """Oyuna giden ek alanlar: k 1 sıvalı, 2 ahşap karkas; shop; f caddeye bakan yüz; look elle seçilmiş renkler"""
    if not is_home: return {}
    tags = e.get("tags", {}); house = HOUSES.get(tags.get("addr:housenumber")) if tags.get("addr:street") == ROAD else None
    is_core = CORE[0] < p.centroid.y < CORE[1] and p.distance(track) < STREET
    out = dict(k=2 if is_core and e["id"] % 5 == 0 else 1)
    front = facing(p, track) if is_core else None
    if front: out |= dict(f=front) | (dict(shop=1) if is_shop(front, e["id"]) else {})
    if house: out |= dict(look={"c": house["c"]}, rc=house["rc"], rs=house["rs"])
    return out


# ---------------------------------------------------------------- Katharinenstraße
STOP = (186.5, 5282)
SHELTERS = {1544322337, 1544322339}                      # gri çerçeveli, noktalı camlı durak evleri
BIKES = [179.0, 5277.2, 0.9995, 0.03, 7.6, 2.5]           # aynı biçimde bisiklet parkı; ölçü sokak görüntüsünden
PAVED = (172, 5262, 181.6, 5291.5)                       # peronun arkasındaki küçük parke
PINES = (120, 5262, 161, 5300)                           # kilisenin önündeki karaçamlar
CHURCH = {47161653: dict(c="#96705c", s=4, h=8.2), 724614870: dict(c="#96705c", s=4, h=27)}  # Christuskirche ve çan kulesi; kulenin beton kafesli başı oyunda çizilir
GRASS_TRACK = 5600                                       # bunun güneyinde ray cadde taşının içindedir
HEIGHT = {"railing": 1.0, "hedge": 1.5, "wall": 1.1, "fence": 1.25}


def setts(rest):
    from shapely.geometry import box
    return rest.intersection(box(*PAVED))


def is_pine(t): return PINES[0] < t[0] < PINES[2] and PINES[1] < t[1] < PINES[3]


def barriers(ways, line, track, avoid, south, reach=48):
    """Hattın yanındaki korkuluk, çit, bahçe duvarı ve taflanlar: {tür: [[yükseklik, [noktalar]]]}"""
    out = {k: [] for k in HEIGHT}; near = track.buffer(reach)
    for w in ways:
        tags = w.get("tags", {}); kind = tags.get("barrier")
        if tags.get("fence_type") == "railing" or kind == "guard_rail" and tags.get("material") == "metal": kind = "railing"
        if kind not in out or len(w["geometry"]) < 2: continue
        g = LineString(line(w))
        if g.centroid.y < south: continue
        g = g.intersection(near).difference(avoid)
        try: h = min(2.6, float(tags.get("height", "").replace("m", "").strip()))
        except ValueError: h = HEIGHT[kind]
        for part in getattr(g, "geoms", [g]):
            if part.geom_type == "LineString" and part.length > 1.2: out[kind].append([h, [[round(x, 2), round(z, 2)] for x, z in part.simplify(.05).coords]])
    return out
