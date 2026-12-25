"""OpenStreetMap'te gidiş ve dönüş rayı yer yer 2 metreye kadar yaklaşır; karşılaşan iki tramvay sürtünmesin diye araları açılır."""
import math
from shapely.geometry import LineString, Point

GAP = 2.85         # metre; iki ray ekseni arası en az bu kadardır
ALONG = (3250, 6250)  # hattın dallanmayan güney kısmı, kuzeyden güneye
PARALLEL = .97     # yön farkının kosinüsü; makaslar paralel sayılmaz
ROUNDS = 6         # iki ray birbirini iter, birkaç turda yerleşir


def _side(track, p):
    """(rayın p'ye en yakın noktasından p'ye giden ok, uzaklık, rayın oradaki yönü)"""
    s = track.project(Point(p)); q = track.interpolate(s); a, b = track.interpolate(max(0, s - 2)), track.interpolate(min(track.length, s + 2)); n = math.dist((a.x, a.y), (b.x, b.y)) or 1
    return (p[0] - q.x, p[1] - q.y), math.dist(p, (q.x, q.y)), ((b.x - a.x) / n, (b.y - a.y) / n)


def _moved(tracks):
    lines = [LineString(t) for t in tracks]; shift = {}
    for i, t in enumerate(tracks):
        for k, p in enumerate(t):
            if not ALONG[0] < p[1] < ALONG[1]: continue
            a, b = t[max(0, k - 1)], t[min(len(t) - 1, k + 1)]; n = math.dist(a, b) or 1; u = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
            for j, other in enumerate(lines):
                if i == j or other.distance(Point(p)) >= GAP: continue
                off, d, v = _side(other, p)
                if d < 1.4 or abs(u[0] * v[0] + u[1] * v[1]) < PARALLEL: continue  # aynı rayın devamı ya da makas
                push = (GAP - d) / 2 / d; new = (off[0] * push, off[1] * push)
                if math.hypot(*new) > math.hypot(*shift.get(p, (0, 0))): shift[p] = new
    return shift


def apart(tracks):
    """tracks: rayların nokta listeleri. {eski nokta: yeni nokta}"""
    place = {p: p for t in tracks for p in t}
    for _ in range(ROUNDS):
        now = [[place[p] for p in t] for t in tracks]; shift = _moved(now)
        place = {p: (q[0] + shift[q][0], q[1] + shift[q][1]) if q in shift else q for p, q in place.items()}
    return {p: q for p, q in place.items() if p != q}
