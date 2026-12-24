"""Kabin eşyasını burnun iç yüzeyine sığdırır: düz kutular yuvarlak burundan dışarı taşmasın."""
from mathutils import Vector

GAP = .04  # eşya ile gövde arası


def outline(nose, z, steps=48):
    """Bir yükseklikte burnun sağ yarısı: (x, y) noktaları, ortadan yana"""
    end = nose.arc if hasattr(nose, "arc") else 4.0
    return [(p.x, p.y) for p in (nose.point(end * k / steps, z) for k in range(steps + 1))]


def limit(rim, x):
    """Yana uzaklığı x olan bir noktanın en öndeki y değeri"""
    x = abs(x)
    for (a, p), (b, q) in zip(rim, rim[1:]):
        if x <= b: return p + (q - p) * (x - a) / max(b - a, 1e-6)
    return rim[-1][1]


def shelf(M, nose, z, back, half, mat, thick=.05):
    """Ön camın dibine kadar uzanan ve onun kavisini izleyen tabla"""
    rim = outline(nose, z); xs = [half * (k / 12) for k in range(-12, 13)]
    front = [Vector((x, max(back + .02, limit(rim, x) - GAP), z)) for x in xs]
    for a, b in zip(front, front[1:]):
        M.quad([(a.x, back, z), (b.x, back, z), b, a], mat)
        M.quad([(a.x, a.y, z - thick), (b.x, b.y, z - thick), (b.x, back, z - thick), (a.x, back, z - thick)], mat)
    M.quad([(-half, back, z - thick), (half, back, z - thick), (half, back, z), (-half, back, z)], mat)


def inside(M, nose):
    """Gövdenin dışına taşan köşeleri iç yüzeye çeker"""
    def fit(v):
        x, y, z = v; rim = outline(nose, z); side = rim[-1][0] - GAP
        x = max(-side, min(side, x))
        return (x, min(y, limit(rim, x) - GAP), z)
    M.v = [fit(v) for v in M.v]
