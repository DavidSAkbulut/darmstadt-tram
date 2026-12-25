"""Hagenstraße ile Wartehalle arasında arabalar rayın üstünden gider. Kuzeye giden şerit Georgenstraße'den gelir, güneye giden oraya sapar."""
import math
from shapely.geometry import LineString, box

ASPHALT = box(140, 5512, 200, 5645)  # çimin bittiği kıvrımdan parke taşının başladığı yere kadar ray asfalttadır
BRANCH = box(700, 260, 1100, 1640).union(box(640, 1950, 1100, 2450))  # Lichtenbergschule kolunda asfalt; aradaki Knabenschule çevresi parke taşıdır
# Güneye giden şeridi raydan ayıran çizgi; parke başlayana kadar arabanın kendi yeri vardır
DIVIDER = LineString([(164.7, 5541), (162.9, 5580), (161.1, 5622)])
NORTH_IN = [(272, 5735.2), (230, 5738.6), (198.2, 5741.1), (180, 5742.4), (168, 5742.6)]  # Georgenstraße'nin doğu kolu
SOUTH_OUT = [(153.9, 5735), (150.6, 5743), (143, 5745.3), (117.2, 5745.3), (80, 5750.2), (56.2, 5753.8), (42, 5755.6)]  # tek yönlü batı kolu


STEP = 1.5  # metre; sık örnek köşeyi kaldırıma taşırmaz


def _rail(route, a, b):
    """Güzergâhın a kuzeyinden b kuzeyine doğru giden parçası"""
    down = b > a; pts = [p for p, q in zip(route, route[1:]) if (q[1] > p[1]) == down and min(a, b) <= p[1] <= max(a, b) and 140 < p[0] < 200]
    ls = LineString(pts); return [ls.interpolate(s).coords[0] for s in range(0, int(ls.length), 6)]


def join(lanes, route, smooth):
    """build_lanes çıktısındaki iki şeridi raya bağlar"""
    near = lambda p, q, d: math.dist(p, q) < d
    north = max((l for l in lanes if near(l["p"][0], (169.9, 5489), 6)), key=lambda l: l["l"])
    south = next(l for l in lanes if any(near(p, (158.4, 5630), 6) for p in l["p"]))
    assert min(*north["y"], *south["y"]) == 0, "ortak şerit tünele inmez"
    up = [*NORTH_IN, *_rail(route, 5733, 5532), (169.8, 5512)]
    down = [p for p in south["p"] if p[1] < 5632] + _rail(route, 5662, 5722) + SOUTH_OUT
    out = []
    for l in lanes:
        if l is not north and l is not south: out.append(l); continue
        p = smooth([*up, *l["p"]] if l is north else down, STEP); out.append({**l, "p": p, "y": [0.0] * len(p), "l": LineString(p).length, "shares": True})
    return out
