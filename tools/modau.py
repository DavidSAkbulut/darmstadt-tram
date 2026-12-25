"""Modau: Modaubrücke durağının hemen güneyinde caddenin altından geçen dere. Yatağı zemine oyulur; js/world/modau.js çizer."""
import random
from shapely.geometry import LineString, Point

# OpenStreetMap way 132312322 ve 1544100504, haritanın metreleriyle, doğudan batıya
COURSE = [(338, 6191.8), (314, 6184.6), (306, 6174), (297, 6147), (288, 6119), (278, 6111.8), (255.6, 6108.9), (237.1, 6107.3), (231, 6109.5), (209, 6125), (186.3, 6140.9), (168, 6143.7), (157.9, 6146.5), (153.5, 6151.5),
          (143, 6173), (134.3, 6189.5), (115.8, 6201.4), (87.2, 6209.2), (72, 6231), (60.4, 6247.4), (46, 6286)]
HALF = 4.2  # metre; yatağın üst kenarının yarı genişliği
BRIDGE = 1544100501


def trench(shape, smooth):
    """(orta çizgi, zeminden oyulan alan)"""
    line = LineString(smooth(COURSE, 1.6)); return line, line.buffer(HALF, cap_style=2).difference(shape(BRIDGE).buffer(.4))


def banks(line, blocked):
    """Dere boyundaki ağaçlar ve çalılar"""
    rnd = random.Random(5); trees, shrubs = [], []
    for gap, off, out, pad in ((7.5, 7, trees, 1.3), (1.9, 3.9, shrubs, 0), (2.6, 5.6, shrubs, .6)):
        for side in (-1, 1):
            for i in range(int(line.length / gap)):
                a, b = line.interpolate(i * gap), line.interpolate(i * gap + 1); d = side * (off + rnd.uniform(-.5, .9))
                q = Point(a.x - (b.y - a.y) * d, a.y + (b.x - a.x) * d)
                if rnd.random() < .82 and not blocked.intersects(q.buffer(pad or .3)): out.append([round(q.x, 1), round(q.y, 1)] + ([-.5] if off < 4 else []))
    return trees, shrubs


def data(line, shape):
    ring = [[round(x, 2), round(z, 2)] for x, z in list(line.buffer(HALF - .1, cap_style=2).simplify(.15).exterior.coords)[:-1]]
    return dict(line=[[round(x, 2), round(z, 2)] for x, z in line.simplify(.03).coords], half=HALF, hole=ring, bridge=[[round(x, 2), round(z, 2)] for x, z in shape(BRIDGE).exterior.coords[:-1]])
