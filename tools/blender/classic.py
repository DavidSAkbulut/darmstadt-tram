"""ST12, ST13 ve ST14 burunları. Fotoğraflardan: ST12 yuvarlak köşeli dik ön yüz, beyaz alın ve içine gömülü hedef
tabelası; ST13 öne doğru daralan köşeli kabin, turuncu far paneli; ST14 badem farlar, dolgun beyaz tampon.
t = plan eğrisinde ortadan yana yay uzunluğu, z = yükseklik. Boya, hücrenin (t, z) ortasına göre seçilir."""
import math
from mathutils import Matrix, Vector
from tina import lerp, spline

SHAPES = {
    "ST12": dict(
        plan=[(0, 0), (.45, .02), (.8, .07), (1.0, .17), (1.12, .36), (1.18, .58), (1.2, .8)], round=True, rear=.95,
        lean=[(.24, .1), (.3, .0), (.74, .0), (.76, .07), (1.52, .08), (2.6, .27), (2.98, .33), (3.1, .42), (3.16, .56), (3.2, .7)],
        t=[.62, .99, 1.03, 1.08], z=[.78, 1.47, 1.52, 1.58, 2.5, 2.56, 2.61, 2.66, 2.94]),
    "ST13": dict(
        plan=[(0, 0), (.6, .02), (.9, .07), (.98, .14), (1.06, .62), (1.2, 1.6)], round=False, rear=.8,
        lean=[(.24, .12), (.34, .03), (.6, .0), (1.04, .05), (1.07, .1), (1.4, .14), (2.88, .5), (2.93, .46), (3.2, .52), (3.33, .74), (3.4, 1.0)],
        t=[.84, .9, 1.02, 1.1, 1.86, 1.94, 2.1], z=[.6, 1.04, 1.07, 1.2, 1.3, 1.4, 1.45, 2.5, 2.6, 2.72, 2.86, 2.92]),
    "ST14": dict(
        plan=[(0, 0), (.4, .025), (.72, .09), (.92, .21), (1.0, .4), (1.07, .75), (1.14, 1.12), (1.2, 1.6)], round=True, rear=.8,
        lean=[(.24, .14), (.36, .05), (.5, .03), (.56, .0), (.9, .0), (.98, .05), (1.3, .17), (1.36, .2), (2.74, .58), (2.9, .58), (3.2, .7), (3.33, .92), (3.4, 1.15)],
        t=[.84, .89, .95, 1.06, 1.14, 1.8, 1.88, 1.98], z=[.52, .97, 1.2, 1.3, 1.34, 1.4, 2.5, 2.6, 2.68, 2.74, 2.88]),
}


class Nose:
    """Bir aracın ön ya da arka ucu. end: burnun metre cinsinden yeri; rear: aynalı ve daha kısa."""
    def __init__(self, kind, half_width, end, rear=False, inset=0.0):
        s = SHAPES[kind]; self.kind, self.shape = kind, s
        curve = spline(s["plan"]) if s["round"] else [p for a, b in zip(s["plan"], s["plan"][1:]) for p in ((a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4) for k in range(4))] + [s["plan"][-1]]
        arc = [0]
        for a, b in zip(curve, curve[1:]): arc.append(arc[-1] + math.dist(a, b))
        self.arc = arc[-1]; self.xt = [(q, c[0]) for q, c in zip(arc, curve)]; self.yt = [(q, c[1]) for q, c in zip(arc, curve)]
        self.length = s["plan"][-1][1]; self.scale = s["rear"] if rear else 1
        self.half, self.end, self.rear, self.inset = half_width, end, rear, inset

    def point(self, t, z, off=0.0):
        lean = lerp(self.shape["lean"], z); a = min(abs(t), self.arc)
        x = math.copysign(lerp(self.xt, a) / 1.2 * (self.half(z) - self.inset), t) if a else 0.0
        d = lean + lerp(self.yt, a) * (self.length - lean) / self.length + self.inset * (1 - a / self.arc)
        p = Vector((x, -(self.end - d * self.scale) if self.rear else -(self.end + d), z))
        return p + self.normal(t, z) * off if off else p

    def normal(self, t, z):
        e = .01; u = self.point(t + e, z) - self.point(t - e, z); w = self.point(t, z + e) - self.point(t, z - e)
        n = w.cross(u).normalized()
        return -n if (n.y < 0) != self.rear else n

    def patch(self, M, t0, t1, z0, z1, mat, off=.012, n=6):
        for i in range(n):
            a, b = (t0 + (t1 - t0) * k / n for k in (i, i + 1))
            if (a > b) == self.rear: a, b = b, a
            M.quad([self.point(a, z0, off), self.point(b, z0, off), self.point(b, z1, off), self.point(a, z1, off)], mat)


def paint_st12(t, z, glass):
    if z < .78: return "blue"
    if z < 1.47: return "white"
    if t < 1.03 and (z < 1.52 or 2.56 < z < 2.61): return "orange"
    if t < .99 and 1.58 < z < 2.5: return glass
    if t < 1.03 and z < 2.56: return "black"
    if t < 1.08 and z < 2.61: return "orange"
    if t < .62 and 2.66 < z < 2.94: return "black"
    return "orange" if z < 2.61 else "white"


def paint_st13(t, z, glass):
    if z < .6: return "blue"
    if z < 1.04: return "white"
    if t < 1.02:
        if z < 1.4: return "orange"
        if z < 2.92: return glass if t < .84 and 1.45 < z < 2.86 else "black" if t < .9 or z > 1.4 else "orange"
        return "blue"
    if z < 1.2: return "white"
    if z < 2.6: return "glass" if 1.1 < t < 1.86 and 1.3 < z < 2.5 else "black" if 1.1 < t < 1.94 and z > 1.2 else "orange"
    return "orange" if z < 2.72 else "white" if z < 2.92 else "blue"


def paint_st14(t, z, glass):
    if z < .52: return "blue"
    if z < 1.3 and t < 1.14: return "white"
    if t < .89 and 1.34 < z < 2.74: return glass if t < .84 and 1.4 < z < 2.68 else "black"
    if t < 1.06: return "white" if z < 2.88 else "blue"
    if z < 1.2: return "white"
    if z < 2.6: return "glass" if 1.14 < t < 1.8 and 1.3 < z < 2.5 else "black" if 1.14 < t < 1.88 and z > 1.2 else "orange"
    return "orange" if z < 2.68 else "white" if z < 2.88 else "blue"


PAINT = {"ST12": paint_st12, "ST13": paint_st13, "ST14": paint_st14}


def steps(points, gap):
    out = [points[0]]
    for b in points[1:]:
        n = max(1, round((b - out[-1]) / gap)); a = out[-1]; out += [a + (b - a) * (k + 1) / n for k in range(n)]
    return out


def lining(sp, z):
    """Kabinin iç kaplaması: ST12'de altta mavi boya, camların arasında bej direkler."""
    if sp["dash"] == "screens": return "cab_dark"
    return ("cab_blue" if sp["dash"] == "analog" else "cab_slate") if z < sp["belt"] else "cab_beige"


def shell(M, nose, levels, inset=0.0, sp=None):
    """Burun kabuğu; inset > 0 ise içeriden görünen koyu kaplama."""
    glass = "glass" if nose.rear else "glass_front"; s = nose.shape
    keys = sorted({0, nose.arc, *(t for t in s["t"] if t < nose.arc), *(q for q, _ in nose.xt[::4])} if not s["round"] else {0, nose.arc, *(t for t in s["t"] if t < nose.arc)})
    ts = steps(keys, .09)
    top = s["z"][-1]; body = {z for z, _ in levels if z < top}
    zs = sorted({.24, .3, .4, *s["z"], *(z for z, _ in s["lean"] if z < top), *body, *(z for z, _ in levels if z > top + .03)})
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > .012 or z in s["z"]]
    for z0, z1 in zip(zs, zs[1:]):
        z = (z0 + z1) / 2
        if inset and z > top + .1: continue
        for a, b in zip(ts, ts[1:]):
            mat = PAINT[nose.kind]((a + b) / 2, z, glass)
            if inset:
                if mat.startswith("glass"): continue
                mat = "dark" if nose.rear else "cab_dark" if mat == "black" else lining(sp, z)
            for sx in (1, -1):
                q = [nose.point(sx * b, z0), nose.point(sx * a, z0), nose.point(sx * a, z1), nose.point(sx * b, z1)]
                if (sx < 0) != nose.rear: q = q[::-1]
                if inset: q = q[::-1]
                flat = [p for k, p in enumerate(q) if (p - q[k - 1]).length > 1e-4]
                if len(flat) > 2: M.quad(flat, mat)


def lamp(M, nose, t, z, r, mat="lamp_head", ring="metal"):
    c, n = nose.point(t, z), nose.normal(t, z)
    M.tube(c, c + n * .035, r + .018, ring, 18); M.tube(c + n * .03, c + n * .045, r, mat, 18)


def almond(M, nose, sx, mat, grow, off):
    """Badem biçimli far camı: içe doğru sivrilen, köşeyi saran yüzey."""
    n = 14; t0, t1, zc, h = .56 - grow, 1.1 + grow, 1.13, .13 + grow
    edge = lambda u: h * math.sin(math.pi * min(1, .06 + u * .94)) ** .6 * (.55 + .45 * u)
    for i in range(n):
        u, v = i / n, (i + 1) / n; a, b = t0 + (t1 - t0) * u, t0 + (t1 - t0) * v
        tilt = lambda w: zc - .05 + .07 * w
        q = [nose.point(sx * a, tilt(u) - edge(u), off), nose.point(sx * b, tilt(v) - edge(v), off), nose.point(sx * b, tilt(v) + edge(v), off), nose.point(sx * a, tilt(u) + edge(u), off)]
        M.quad(q if sx > 0 else q[::-1], mat)


def front_lights(M, nose):
    for s in (-1, 1):
        if nose.kind == "ST12":
            c, n = nose.point(s * .72, 1.14), nose.normal(s * .72, 1.14); r = Matrix.Rotation(math.atan2(-n.x, n.y), 3, "Z")
            M.box(c, (.42, .1, .3), "black", r); M.box(c + n * .05, (.34, .02, .22), "metal", r); M.box(c + n * .062, (.24, .02, .17), "lamp_head", r)
            for z in (.42, .5, .58, .66): nose.patch(M, 0, s * 1.02, z, z + .035, "blue", .03, 8)
            nose.patch(M, s * .72, s * .86, .3, .37, "orange", .02, 2)
        elif nose.kind == "ST13":
            nose.patch(M, s * .4, s * .82, 1.13, 1.33, "dark", .012, 4)
            lamp(M, nose, s * .7, 1.23, .075); lamp(M, nose, s * .5, 1.23, .055)
            for z in (.66, .73, .8): nose.patch(M, 0, s * .82, z, z + .018, "dark", .01, 5)
        else:
            almond(M, nose, s, "black", .025, .008); almond(M, nose, s, "roofbox", .0, .014)
            lamp(M, nose, s * .9, 1.15, .085); lamp(M, nose, s * .73, 1.11, .058)
            nose.patch(M, 0, s * 1.0, .965, .985, "dark", .006, 8); lamp(M, nose, s * .74, .43, .05)


def rear_lights(M, nose):
    for s in (-1, 1):
        if nose.kind == "ST12": nose.patch(M, s * .62, s * .86, 1.02, 1.28, "lamp_tail", .02, 3)
        elif nose.kind == "ST13": nose.patch(M, s * .5, s * .8, 1.14, 1.3, "lamp_tail", .015, 3)
        else: almond(M, nose, s, "lamp_tail", 0, .012)


def front_extras(M, nose):
    """Silecek ve aynalar."""
    z0 = nose.shape["z"][3 if nose.kind == "ST12" else 6 if nose.kind == "ST13" else 5] + .02
    # park konumunda, camın alt kenarında yatar
    M.tube(nose.point(.42, z0 - .02, .03), nose.point(-.1, z0 + .07, .03), .011, "black", 6); M.tube(nose.point(-.55, z0 + .03, .025), nose.point(.34, z0 + .1, .025), .013, "black", 6)
    for s in (-1, 1):
        if nose.kind == "ST12":
            a = nose.point(s * 1.12, 2.5); b = a + Vector((s * .24, .1, -.06))
            M.tube(a, b, .015, "black", 6); M.box(b + Vector((0, 0, -.18)), (.17, .09, .36), "black"); continue
        # aşağı sarkan "kulak" ayna
        a = nose.point(s * .96, 2.88); b = a + Vector((s * .26, .2, .0)); c = b + Vector((s * .06, .06, -.2))
        M.tube(a, b, .035, "black", 8); M.tube(b, c, .035, "black", 8); M.box(c + Vector((0, 0, -.2)), (.17, .13, .42), "black")


SIGN = {"ST12": (2.8, 1.16, .22), "ST13": (2.69, 1.4, .24), "ST14": (2.54, 1.4, .24)}


def destination(nose):
    """Hedef tabelasının merkezi, camla aynı eğimi ve ölçüsü."""
    z, w, h = SIGN[nose.kind]; lean = nose.shape["lean"]; inside = -.02 if nose.kind == "ST12" else .1
    slope = (lerp(lean, z + .08) - lerp(lean, z - .08)) / .16
    return Vector((0, nose.point(w / 2 - .05, z).y - inside if inside > 0 else nose.point(0, z).y + .02, z)), Matrix.Rotation(-math.atan(slope), 3, "X"), w, h
