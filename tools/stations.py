"""Hat boyundaki iki benzin istasyonu: Neckarstraße 19 ve Heidelberger Straße 55. Kütleleri js/world/stations.js elle kurar."""
from shapely.geometry import Polygon
from shapely.ops import unary_union

WAYS = {"neckar": dict(canopy=54818918, shop=170446966), "prinz": dict(canopy=272690628, shop=176714072)}
SKIP = {i for s in WAYS.values() for i in s.values()}
HOUSE = 54818920  # Neckarstraße'deki apartman: zemin kat açıktır, istasyona altından girilir
LOOKS = {HOUSE: dict(c="#e6d3a3", s=0, h=17.4, m=4.3, rs="flat")}
YARD = Polygon([(331.5, 1156.5), (357, 1157.6), (355.2, 1197.6), (330.5, 1196.8)])  # Heidelberger Straße 55'in sahası


def forecourt(shape):
    """İstasyonların asfalt sahası; shape: way numarasından alan"""
    under = unary_union([shape(WAYS["neckar"]["canopy"]), shape(HOUSE)]).buffer(2.4, join_style=2)
    return unary_union([under, YARD]).difference(unary_union([shape(s["shop"]) for s in WAYS.values()]))


def data(shape):
    ring = lambda i: [[round(x, 2), round(z, 2)] for x, z in list(shape(i).exterior.coords)[:-1]]
    return {name: {part: ring(i) for part, i in s.items()} for name, s in WAYS.items()}
