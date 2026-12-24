"""ST15 (Stadler TINA) burnu: az bombeli ön cam, U biçimli siyah kalkan, sarı köşe direği, yan kabin camı.
Yüzey P(t, z): t = plan eğrisinde ortadan yana doğru yay uzunluğu (sağ artı), z = yükseklik."""
import math
from mathutils import Matrix, Vector

# Plan eğrisi: (yarı genişlik, burundan uzaklık); gövdenin tam genişliğinde biter.
PLAN = [(0, 0), (.25, .022), (.5, .085), (.7, .17), (.84, .28), (.95, .46), (1.05, .76), (1.13, 1.12), (1.18, 1.5), (1.2, 1.85)]
LEAN = [(.24, .13), (.36, .04), (.55, 0), (.9, .03), (3.1, .93), (3.3, 1.08), (3.42, 1.27), (3.48, 1.5), (3.5, 1.6)]
NOSE, REAR_SCALE = 1.85, .85
SHIELD = (.62, 1.1)        # siyah kalkanın alt ucu ve tam genişliğe ulaştığı yer
SCREEN = (1.12, 3.02)      # ön camın görünen bölümü
SCREEN_TOP, SCREEN_T = 3.1, .93
SIDE = (.68, 1.14, 2.74, 2.88)  # yan siyah panel altı, cam altı, cam üstü, panel üstü


def lerp(table, x):
    if x <= table[0][0]: return table[0][1]
    for (a, p), (b, q) in zip(table, table[1:]):
        if x <= b: return p + (q - p) * (x - a) / (b - a)
    return table[-1][1]


def spline(points, steps=14):
    """Catmull-Rom; merkezde ayna simetrisi olduğundan orta nokta düzgün geçer."""
    p = [(-points[1][0], points[1][1])] + points + [(points[-1][0], 2 * points[-1][1] - points[-2][1])]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(steps):
            u = k / steps
            out.append(tuple(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3) for a, b, c, d in zip(p[i - 1], p[i], p[i + 1], p[i + 2])))
    return out + [points[-1]]


CURVE = spline(PLAN)
ARC = [0]
for _a, _b in zip(CURVE, CURVE[1:]): ARC.append(ARC[-1] + math.dist(_a, _b))
LENGTH = ARC[-1]
XT = [(s, c[0]) for s, c in zip(ARC, CURVE)]
YT = [(s, c[1]) for s, c in zip(ARC, CURVE)]


class Nose:
    """end: burnun metre cinsinden yeri; rear: arka uç için aynalanır ve kısalır."""
    def __init__(self, half_width, end, rear=False, inset=0.0):
        self.half, self.end, self.rear, self.inset = half_width, end, rear, inset

    def point(self, t, z, off=0.0):
        lean = lerp(LEAN, z); a = min(abs(t), LENGTH)
        x = math.copysign(lerp(XT, a) / HALF_PLAN * (self.half(z) - self.inset), t) if a else 0.0
        d = lean + lerp(YT, a) * (NOSE - lean) / NOSE + self.inset * (1 - a / LENGTH)
        y = -(self.end - d * REAR_SCALE) if self.rear else -(self.end + d)
        p = Vector((x, y, z))
        return p + self.normal(t, z) * off if off else p

    def normal(self, t, z):
        e = .01; u = self.point(t + e, z) - self.point(t - e, z); w = self.point(t, z + e) - self.point(t, z - e)
        n = w.cross(u).normalized()
        return -n if (n.y < 0) != self.rear else n

    def patch(self, M, t0, t1, z0, z1, mat, off=.012, n=6):
        """Yüzeyi izleyen ince parça (far, stop lambası, çizgi)."""
        for i in range(n):
            a, b = (t0 + (t1 - t0) * k / n for k in (i, i + 1))
            if (a > b) == self.rear: a, b = b, a
            M.quad([self.point(a, z0, off), self.point(b, z0, off), self.point(b, z1, off), self.point(a, z1, off)], mat)


HALF_PLAN = PLAN[-1][0]


def screen_edge(z):
    lo, hi = SHIELD
    if z >= hi: return SCREEN_T - .05 * max(0, (z - 2.9) / .2) ** 2
    return SCREEN_T * math.sqrt(max(0, 1 - ((hi - z) / (hi - lo)) ** 2))


def side_edge(z):
    """Yan panelin ön kenarı: altta geriye doğru çapraz kesilir."""
    return 1.24 + .36 * max(0, (1.06 - z) / (1.06 - SIDE[0])) + .12 * max(0, (z - 2.74) / .14)


def columns(z, is_low):
    keys = [(0, 0), (LENGTH, 22)] if is_low else None
    if keys is None:
        s = screen_edge(z); g = max(side_edge(z), s + .02)
        keys = [(0, 0), (max(0, s - .07), 9), (s, 1), (g, 9), (g + .08, 1), (LENGTH - .07, 7), (LENGTH, 1)]
    out = [(0.0, 0)]
    for band, ((a, _), (b, n)) in enumerate(zip(keys, keys[1:])): out += [(a + (b - a) * (k + 1) / n, band) for k in range(n)]
    return out


def paint(band, z, glass):
    if band == 0 and SCREEN[0] < z < SCREEN[1]: return glass
    if band <= 1 and z < SCREEN_TOP: return "black"
    if band >= 3 and SIDE[0] < z < SIDE[3]: return "glass" if band == 4 and SIDE[1] < z < SIDE[2] else "black"
    return "yellow"


def rows(levels):
    low = [.24, .3, .42, .55, SHIELD[0]]
    high = [SHIELD[0], .635, .66, SIDE[0], .73, .8, .88, .97, SHIELD[1], SCREEN[0], SIDE[1], 1.4, 1.75, 2.1, 2.45, SIDE[2], SIDE[3], 2.95, SCREEN[1], SCREEN_TOP]
    roof = [z for z, _ in levels if z > SCREEN_TOP + .02]
    return low, high + roof


def shell(M, nose, levels, inset=0.0):
    """Burun kabuğunu M'ye ekler. inset > 0 ise içeriden görünen koyu kaplama."""
    glass = "glass" if nose.rear else "glass_front"
    for is_low, zs in zip((True, False), rows(levels)):
        for z0, z1 in zip(zs, zs[1:]):
            z = (z0 + z1) / 2
            if inset and z > SCREEN_TOP + .2: continue
            a, b = columns(z0, is_low), columns(z1, is_low)
            for i in range(len(a) - 1):
                mat = "yellow" if is_low else paint(a[i + 1][1], z, glass)
                if inset:
                    if mat.startswith("glass"): continue
                    mat = "cab_dark" if not nose.rear else "dark"
                for s in (1, -1):
                    q = [nose.point(s * a[i + 1][0], z0), nose.point(s * a[i][0], z0), nose.point(s * b[i][0], z1), nose.point(s * b[i + 1][0], z1)]
                    if (s < 0) != nose.rear: q = q[::-1]
                    if inset: q = q[::-1]
                    flat = [p for k, p in enumerate(q) if (p - q[k - 1]).length > 1e-4]
                    if len(flat) > 2: M.quad(flat, mat)


def front_lights(M, nose):
    for s in (-1, 1):
        nose.patch(M, s * .42, s * .84, .985, 1.02, "lamp_head")
        for t in (.5, .63):
            c, n = nose.point(s * t, .93), nose.normal(s * t, .93)
            M.tube(c, c + n * .02, .034, "lamp_head", 14)
        nose.patch(M, s * .74, s * .84, .91, .95, "pole", n=3)
        c, n = nose.point(s * .72, .4), nose.normal(s * .72, .4)
        M.tube(c, c + n * .012, .032, "orange", 12)


def rear_lights(M, nose):
    for s in (-1, 1):
        nose.patch(M, s * .42, s * .84, .93, 1.02, "lamp_tail")


def front_extras(M, nose):
    """Silecek ve kameralı aynalar."""
    M.tube(nose.point(-.1, 1.13, .03), nose.point(.42, 1.62, .035), .011, "black", 6)
    M.tube(nose.point(.16, 1.42, .03), nose.point(.62, 1.86, .025), .014, "black", 6)
    for s in (-1, 1):
        c = nose.point(s * 1.1, 2.94, .07)
        M.box(c, (.13, .24, .09), "black")


def destination(nose, z=2.86):
    """Hat levhasının merkezi ve camla aynı eğimi."""
    c = nose.point(0, z); slope = (lerp(LEAN, z + .1) - lerp(LEAN, z - .1)) / .2
    return Vector((0, c.y - .12, z)), Matrix.Rotation(-math.atan(slope), 3, "X")


def hatches(M, bogies, front, rear, half):
    """Boji kapaklarının ince derz çizgileri."""
    for y in bogies:
        a, b = max(front + .15, y - 1.45), min(rear - .15, y + 1.45)
        if not front <= y <= rear or b - a < 1: continue
        for s in (-1, 1):
            for z in (.44, .8): M.box((s * (half(z) - .004), -(a + b) / 2, z), (.014, b - a, .012), "dark")
            for c in (a, (a + b) / 2, b): M.box((s * (half(.62) - .004), -c, .62), (.014, .012, .36), "dark")
