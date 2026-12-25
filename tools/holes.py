"""Zemin çokgenlerini deliksiz parçalara ayırır.

Tarayıcıdaki üçgenleyici, delikleri kenara ya da birbirine değen çokgenlerde şaşırıp delikleri de doldurur:
asfalt kaldırımın ve çimin üstüne serilir, aynı yükseklikteki iki yüzey titrer. Deliksiz parçada bu olmaz."""
from shapely import set_precision
from shapely.geometry import box

GRID = .01  # metre; haritadaki koordinatların inceliği


def _polygons(g): return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def pieces(p):
    """Çokgeni deliklerinin ortasından, dar olan yönde keserek böler; parçalar birbirine tam oturur."""
    out, queue = [], _polygons(set_precision(p, GRID))
    while queue:
        q = queue.pop()
        if not q.interiors: out.append(q); continue
        x0, y0, x1, y1 = q.bounds; hole = q.interiors[len(q.interiors) // 2]; a, b, c, d = hole.bounds
        if x1 - x0 > y1 - y0: x = round((a + c) / 2, 2); halves = box(x0, y0, x, y1), box(x, y0, x1, y1)
        else: y = round((b + d) / 2, 2); halves = box(x0, y0, x1, y), box(x0, y, x1, y1)
        queue += [r for h in halves for r in _polygons(q.intersection(h, grid_size=GRID))]
    return out
