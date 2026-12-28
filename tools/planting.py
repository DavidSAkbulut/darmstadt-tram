"""Haritada tek tek yazmayan ağaçlar: Christuskirche'nin çevresi uydu ve sokak görüntüsünden, hat boyundaki bahçeler örneklemeyle."""
import math, random
from shapely.geometry import Point, Polygon, box
from shapely import prepare
from shapely.ops import unary_union

# Yol ile kilise arasındaki yüksek karaçamlar
PINES = [(167, 5207), (163, 5212), (159, 5205), (166, 5217), (155, 5214), (160, 5221), (169, 5196), (165, 5188), (170, 5178), (166, 5169), (164, 5230), (158, 5240), (161, 5247),
         (151, 5268), (146, 5273), (140, 5276), (127, 5282)]
# Ekim renkli yapraklılar
AUTUMN = [(150, 5262), (143, 5257), (136, 5263), (128, 5258), (130, 5270), (113, 5259), (109, 5247), (111, 5229), (114, 5213), (129, 5211), (141, 5215), (150, 5222), (153, 5231), (168, 5160), (160, 5178),
          (156, 5196), (170, 5240), (155, 5291), (144, 5296), (118, 5286)]
UNDERGROWTH = box(150, 5165, 171, 5236)  # çamların altındaki çalılık
REACH, KEEP = 72, 9  # bahçe ağaçları: hatta uzaklık sınırı ve en az uzaklık, metre
BELTS = ((500, 2300, 13, .62), (2300, 5300, 9.5, .9), (5300, 7180, 13, .62))  # kuzey, güney, karelaj (m), dolu kare oranı; Landskron- ile Katharinenstraße arası sıktır
WOOD, UNDER = 7.2, 6  # orman ağaçlarının ve altındaki çalıların karelajı, metre
PINE_SHARE = .3
HILL = box(285, 2835, 700, 3480)  # Marienhöhe: Cooperstraße'nin iki yanındaki koru yamaçtır
RISE, SLOPE, GRID = 8, 48, 5  # tepenin yüksekliği, eteğinin genişliği ve yükseklik ağının aralığı, metre
CONIFER = 8  # her sekizinci bahçe ağacı iğne yapraklıdır

spot = lambda x, z: [round(x, 1), round(z, 1)]


def around_church(ring, blocked):
    """(çamlar, güz ağaçları, çalılar)"""
    rnd = random.Random(11); free = lambda x, z, gap: not blocked.intersects(Point(x, z).buffer(gap))
    pines = [spot(*p) for p in PINES if free(*p, .5)]; autumn = [spot(*p) for p in AUTUMN if free(*p, .5)]
    shrubs, wall = [], Polygon(ring)
    for off, gap in ((1.5, 1.5), (3.3, 2.3)):
        edge = wall.buffer(off).exterior
        shrubs += [edge.interpolate(i * gap + rnd.uniform(-.5, .5)) for i in range(int(edge.length / gap)) if rnd.random() < .8]
    x0, y0, x1, y1 = UNDERGROWTH.bounds
    shrubs += [Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1)) for _ in range(75)]
    return pines, autumn, [spot(q.x, q.y) for q in shrubs if free(q.x, q.y, .7)]


def scatter(rnd, zone, cell, share=1):
    """Karelajın her gözüne en çok bir nokta"""
    prepare(zone); x0, y0, x1, y1 = zone.bounds
    for i in range(int(x0 // cell), int(x1 // cell) + 1):
        for j in range(int(y0 // cell), int(y1 // cell) + 1):
            x, z = (i + rnd.random()) * cell, (j + rnd.random()) * cell
            if rnd.random() < share and zone.contains(Point(x, z)): yield x, z


def hill(woods, track, hard):
    """Marienhöhe yamacı: (x, z -> yükseklik, haritaya yazılan ağ). Yol, patika, yapı ve ray düz zeminde kalır."""
    foot = woods.intersection(HILL).difference(unary_union([hard.buffer(1), track.buffer(13)])); prepare(foot); rim = foot.boundary
    def height(x, z):
        q = Point(x, z)
        if not foot.contains(q): return 0
        t = min(1, q.distance(rim) / SLOPE); return RISE * t * t * (3 - 2 * t)
    x0, y0, x1, y1 = (math.floor(v / GRID) * GRID for v in foot.bounds); cols, rows = int((x1 - x0) / GRID) + 2, int((y1 - y0) / GRID) + 2
    return height, dict(x=x0, z=y0, cell=GRID, cols=cols, h=[round(height(x0 + i * GRID, y0 + j * GRID), 2) for j in range(rows) for i in range(cols)])


def forest(woods, track, blocked, height):
    """Haritadaki korular: ([x, z, çam mı, zemin], orman altı çalıları)"""
    rnd = random.Random(31); inside = woods.difference(track.buffer(KEEP)); free = lambda x, z, gap: not blocked.intersects(Point(x, z).buffer(gap))
    trees = [[*spot(x, z), int(rnd.random() < PINE_SHARE), round(height(x, z), 1)] for x, z in scatter(rnd, inside, WOOD) if free(x, z, 1.4)]
    shrubs = [[*spot(x, z), round(height(x, z), 1)] for x, z in scatter(rnd, inside.intersection(track.buffer(42)), UNDER, .5) if free(x, z, .9)]
    return trees, shrubs


def graves(cemetery, track, blocked):
    """Hattan görünen mezar taşları: sıralar hâlinde, aralarında yol bırakarak"""
    rnd = random.Random(41)
    if cemetery.is_empty: return []
    inside = cemetery.buffer(-3).intersection(track.buffer(85)); prepare(inside)
    if inside.is_empty: return []
    x0, y0, x1, y1 = inside.bounds
    return [spot(x0 + i * 3.4, y0 + j * 1.7) for i in range(int((x1 - x0) / 3.4) + 1) for j in range(int((y1 - y0) / 1.7) + 1)
            if j % 12 > 1 and rnd.random() < .7 and inside.contains(Point(x0 + i * 3.4, y0 + j * 1.7)) and not blocked.intersects(Point(x0 + i * 3.4, y0 + j * 1.7).buffer(.8))]


def gardens(ground, track, blocked, trees, more=()):
    """Hat boyundaki bahçe ve çimenlerin ağaçları: (yapraklılar, iğne yapraklılar). more: BELTS'in dışındaki kuşaklar (alan, karelaj, oran)"""
    rnd = random.Random(23); zone = ground.intersection(track.buffer(REACH)).difference(track.buffer(KEEP)).buffer(-1.2); size = 7
    taken = {}; key = lambda x, z: (int(x // size), int(z // size))
    for t in trees: taken.setdefault(key(*t[:2]), []).append(t)
    near = lambda x, z: any(math.dist((x, z), t[:2]) < size for i in (-1, 0, 1) for j in (-1, 0, 1) for t in taken.get((key(x, z)[0] + i, key(x, z)[1] + j), []))
    out = []
    for belt, cell, share in [*((box(-1400, north, 3000, south), cell, share) for north, south, cell, share in BELTS), *more]:
        for x, z in scatter(rnd, zone.intersection(belt), cell, share):
            if near(x, z) or blocked.intersects(Point(x, z).buffer(1.5)): continue
            out.append(spot(x, z)); taken.setdefault(key(x, z), []).append(out[-1])
    return [t for k, t in enumerate(out) if k % CONIFER], out[::CONIFER]
