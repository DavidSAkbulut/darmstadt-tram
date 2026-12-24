"""blender -b -P tools/blender/build_trams.py -- [ST12 ...] [--render KLASÖR]
Tramvayları parametrelerden kurar, models/<ad>.glb ve models/trams.json yazar.
Blender ekseni: x sağ, y ileri, z yukarı; glTF'te ileri yön -Z olur."""
import json, math, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
from tram_specs import SPECS, COLORS
import tina

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
render_dir = args[args.index("--render") + 1] if "--render" in args else None
names = [a for a in args if a in SPECS] or list(SPECS)
HALF = 1.2
NOSE_X = [1, 0.997, 0.985, 0.955, 0.9, 0.82, 0.65, 0.35, 0]


def material(name, extra=None):
    m = bpy.data.materials.get(name)
    if m: return m
    rgb, rough, metal = extra or COLORS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if name.startswith("glass"):
        b.inputs["Alpha"].default_value = 0.32 if name == "glass" else 0.16
    return m


class Mesh:
    """Yüzleri malzeme adıyla toplayan küçük yardımcı."""
    def __init__(self): self.v, self.f, self.m, self.uv = [], [], [], {}
    def quad(self, pts, mat, uv=None):
        i = len(self.v); self.v += [tuple(p) for p in pts]; self.f.append(tuple(range(i, i + len(pts)))); self.m.append(mat)
        if uv: self.uv[len(self.f) - 1] = uv
    def box(self, c, s, mat, rot=None):
        h = [x / 2 for x in s]; c = Vector(c)
        p = [Vector((x * h[0], y * h[1], z * h[2])) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        p = [c + (rot @ q if rot else q) for q in p]
        for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): self.quad([p[i] for i in f], mat)
    def tube(self, a, b, r, mat, n=8, caps=True):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u)
        ring = lambda c: [c + (u * math.cos(t) + w * math.sin(t)) * r for t in (2 * math.pi * i / n for i in range(n))]
        A, B = ring(a), ring(b)
        for i in range(n): self.quad([A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]], mat)
        if caps: self.quad(A[::-1], mat); self.quad(B, mat)
    def build(self, name, parent=None, origin=(0, 0, 0), smooth=35):
        me = bpy.data.meshes.new(name); o = Vector(origin)
        me.from_pydata([Vector(p) - o for p in self.v], [], self.f)
        mats = list(dict.fromkeys(self.m))
        for k in mats: me.materials.append(material(k))
        for p, k in zip(me.polygons, self.m): p.material_index = mats.index(k)
        if True:
            # Adım 3: boyanın üstüne kir gelebilsin diye her yüz metre ölçekli kutu izdüşümü alır (3 m = 1 doku)
            layer = me.uv_layers.new(name="UVMap")
            for p in me.polygons:
                n = [abs(c) for c in p.normal]; ax = n.index(max(n)); i, j = ((1, 2), (0, 2), (0, 1))[ax]
                for li in p.loop_indices:
                    c = self.v[me.loops[li].vertex_index]; layer.data[li].uv = (c[i] / 3, c[j] / 3)
            for fi, uv in self.uv.items():
                for li, c in zip(me.polygons[fi].loop_indices, uv): layer.data[li].uv = c
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
        ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.location = o
        if parent: ob.parent = parent
        return ob


def width(z): return HALF - 0.035 * max(0, (z - 1.6) / 1.6) ** 2 - 0.06 * max(0, (0.7 - z) / 0.5) ** 2


def body(sp, front, rear, first, last, inset=0.0):
    """Modül kabuğu: her yükseklikte dış hat + hücre hücre malzeme."""
    M = Mesh(); L = sp["livery"]; H = sp["height"]; cy = lambda d: -d
    g0, g1 = sp["glass"]; d0, d1 = sp["door_z"]; s0, s1 = sp["screen"]; t0, t1 = sp["dest"]
    zs = sorted({0.24, sp["skirt"], d0, sp["belt"], g0, g1, d1, s0, s1, t0, t1, sp["cove"], (sp["belt"] + sp["skirt"]) / 2, (g0 + g1) / 2, sp["skirt"] + 0.12})
    bands = sp.get("bands", [])
    zs = sorted({*zs, *(z for b in bands for z in b[2:])})
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 0.004 or z in (g0, g1)]
    roof = [(sp["cove"] + (H - 0.12 - sp["cove"]) * f, w) for f, w in ((0.35, 0.985), (0.7, 0.94), (0.92, 0.85), (1.0, 0.7), (1.02, 0.0))]
    levels = [(z, 1.0) for z in zs] + roof
    wins = [w for w in sp["windows"] if front - .01 <= w[0] and w[1] <= rear + .01]
    doors = [(c - w / 2, c + w / 2) for c, w in sp["doors"] if front <= c <= rear]
    is_tina = bool(bands); nose = tina.NOSE if is_tina else sp["nose"]; back = nose * (tina.REAR_SCALE if is_tina else 0.62)
    ys0 = front + (nose if first else 0); ys1 = rear - (back if last else 0)
    cab = (ys0 + 0.06, sp["doors"][0][0] - sp["doors"][0][1] / 2 - 0.07) if first and not is_tina else None
    brk = {ys0, ys1}
    for a, b in wins + doors + [(a, b) for a, b, *_ in bands] + ([cab] if cab and cab[1] - cab[0] > .15 else []): brk |= {a, b}
    brk = sorted(b for b in brk if ys0 - 1e-6 <= b <= ys1 + 1e-6)
    ys = [brk[0]]
    for b in brk[1:]:
        n = max(1, round((b - ys[-1]) / 1.2)); a = ys[-1]; ys += [a + (b - a) * (i + 1) / n for i in range(n)]
    def lean(z, r): return r * max(0, (z - sp["skirt"] - 0.25) / (H - sp["skirt"])) ** 1.25 + 0.1 * max(0, (0.5 - z) / 0.3)
    n = sp["boxy"]
    def outline(z, k):
        w = (width(z) - inset) * k; pts = []
        def nose_pts(y_side, length, sgn, rk):
            tip = max(0.12, length - lean(z, rk) - inset); out = []
            for xf in NOSE_X:
                yy = (1 - xf ** n) ** (1 / n); out.append((w * xf, y_side + sgn * tip * yy, xf))
            return out
        R = [(w, cy(y), ("side", 1, y)) for y in reversed(ys)]
        pts += R
        if first and not is_tina:
            q = nose_pts(cy(ys0), nose, 1, sp["rake"])
            pts += [(x, y, ("nose", 1, xf)) for x, y, xf in q[1:]] + [(-x, y, ("nose", -1, xf)) for x, y, xf in reversed(q[1:-1])]
        pts += [(-w, cy(y), ("side", -1, y)) for y in ys]
        if last and not is_tina:
            q = nose_pts(cy(ys1), back, -1, sp["rake"] * .45)
            pts += [(-x, y, ("tail", -1, xf)) for x, y, xf in q[1:]] + [(x, y, ("tail", 1, xf)) for x, y, xf in reversed(q[1:-1])]
        return pts
    grids = [[(x, y, z) for x, y, _ in outline(z, k)] for z, k in levels]
    info = [t for *_, t in outline(1, 1)]; N = len(info)
    def paint(z):
        if z > sp["cove"]: return L["roof"]
        if z < sp["skirt"]: return L["skirt"]
        if z < sp["belt"]: return L["body"]
        if z < g1 + 0.03: return L["window"]
        return L["body"]
    def cell(a, b, z):
        ends = first and "nose" in (a[0], b[0]), last and "tail" in (a[0], b[0])
        if ends[0] or ends[1]:
            xf = ((a[2] if a[0] != "side" else 1) + (b[2] if b[0] != "side" else 1)) / 2
            if ends[1] and not (s0 < z < min(s1, g1 + .02)): return "black" if sp["lights"] == "slit" and s0 < z < s1 else paint(z) if z > s1 or z < s0 else L["body"]
            if s0 < z < s1 or t0 < z < t1:
                if xf < sp["pillar"]:
                    return "black" if (t0 < z < t1 and sp["lights"] != "slit") else "glass_front"
                return "black" if sp["lights"] == "slit" else L["window"]
            if z > s1 and z < sp["cove"]: return L["body"]
            if sp.get("front_panel") and s0 - .42 < z < s0: return sp["front_panel"]
            return L["body"] if sp["skirt"] < z < s0 else paint(z)
        if a[0] != "side" or b[0] != "side" or a[1] != b[1]: return None
        y = (a[2] + b[2]) / 2; side = a[1]
        dr = any(p < y < q for p, q in doors)
        if dr and side > 0:
            if d0 < z < d1: return None
        if g0 < z < g1:
            if cab and cab[0] < y < cab[1]: return "glass"
            if any(p < y < q for p, q in wins): return "glass"
            if dr and side < 0 and not (first and y < 3.0): return "glass"
        if any(p < y < q and lo < z < hi for p, q, lo, hi in bands): return "black"
        return paint(z)
    for li in range(len(levels) - 1):
        z = (levels[li][0] + levels[li + 1][0]) / 2
        for i in range(N):
            j = (i + 1) % N
            a, b = info[i], info[j]
            if a[0] == b[0] == "side" and a[1] != b[1]: continue
            mt = cell(a, b, z)
            if mt is None: continue
            if inset:
                if mt.startswith("glass") or z > sp["cove"] + 0.3: continue
                q = [grids[li][j], grids[li][i], grids[li + 1][i], grids[li + 1][j]]; mt = "dark" if "nose" in (a[0], b[0]) else "inner"
            else: q = [grids[li][i], grids[li][j], grids[li + 1][j], grids[li + 1][i]]
            if (Vector(q[0]) - Vector(q[1])).length < 1e-4 or (Vector(q[2]) - Vector(q[3])).length < 1e-4 and (Vector(q[0]) - Vector(q[1])).length < 1e-4: continue
            M.quad(q, mt)
    if is_tina and (first or last):
        half = lambda z: tina.lerp([(h, width(h) * k) for h, k in levels], z)
        for is_on, end, rear_end in ((first, front, False), (last, rear, True)):
            if is_on: tina.shell(M, tina.Nose(half, end, rear_end, inset), levels, inset)
    # tavan ucu: iki yakayı ortada birleştir
    if not inset:
        z = H - 0.12 + 0.0
        w = HALF * 0.7
        M.quad([(-w, cy(ys1), z), (w, cy(ys1), z), (w, cy(ys0), z), (-w, cy(ys0), z)], L["roof"])
        M.quad([(-1.1, cy(ys1), .26), (-1.1, cy(ys0), .26), (1.1, cy(ys0), .26), (1.1, cy(ys1), .26)], "dark")
    return M


def interior(sp, front, rear, first, last):
    M = Mesh(); f = sp["floor"]; top = sp["glass"][1] + 0.22
    a = front + (sp["doors"][0][0] - 0.55 if first else 0); b = rear - (0.6 if last else 0)
    M.quad([(-1.12, -b, f), (1.12, -b, f), (1.12, -a, f), (-1.12, -a, f)], "floor")
    M.quad([(-1.1, -a, top), (1.1, -a, top), (1.1, -b, top), (-1.1, -b, top)], "inner")
    for x in (-0.45, 0.45): M.box((x, -(a + b) / 2, top - 0.02), (0.14, (b - a) * .92, 0.03), "ceiling_light")
    doors = [d for d in sp["doors"] if front <= d[0] <= rear]
    y = a + 1.0
    while y < b - 0.5:
        for sx in (-1, 1):
            free = all(abs(y - c) > w / 2 + 0.5 for c, w in doors) if sx > 0 else all(abs(y - c) > .75 or w < 1 for c, w in doors)
            if free and not (first and y < 3.4):
                for dx in (0.38, 0.86):
                    M.box((sx * dx + sx * 0.02, -y, f + 0.42), (0.43, 0.42, 0.08), "seat")
                    M.box((sx * dx + sx * 0.02, -y - 0.2, f + 0.75), (0.42, 0.07, 0.62), "seat")
                    M.box((sx * dx + sx * 0.02, -y, f + 0.2), (0.1, 0.25, 0.4), "dark")
        y += 0.82
    rod = "metal" if sp["lights"] == "slit" else "pole"
    for c, w in doors:
        if c < sp["eye"][1]: continue  # sürücünün önündeki kapıda direk yok
        for s in (-1, 1): M.tube((0.95, -(c + s * (w / 2 + 0.1)), f), (0.95, -(c + s * (w / 2 + 0.1)), top), 0.018, rod, 6)
        M.tube((0, -c, f), (0, -c, top), 0.018, rod, 6)
    return M


def door_leaf(sp, y0, y1, single):
    """Kapı kanadı: boya çerçeve + cam. y burundan uzaklık."""
    M = Mesh(); z0, z1 = sp["door_z"]; x = HALF + 0.012; L = sp["livery"]; fr = 0.075
    def slab(a, b, c, d, mat, dx=0): M.box((x - 0.02 + dx, -(a + b) / 2, (c + d) / 2), (0.035, b - a, d - c), mat)
    frame = "black" if sp["lights"] == "slit" else None
    split = [(z0, sp["skirt"], frame or L["skirt"]), (sp["skirt"], sp["belt"], frame or L["body"]), (sp["belt"], z1, frame or L["window"])]
    glass0 = z0 + 0.14
    for s in ((y0, y0 + fr), (y1 - fr, y1)):
        for a, b, m in split: slab(*s, a, b, m)
    slab(y0 + fr, y1 - fr, z0, glass0, split[0][2]); slab(y0 + fr, y1 - fr, z1 - 0.08, z1, split[2][2])
    M.quad([(x, -(y1 - fr), glass0), (x, -(y0 + fr), glass0), (x, -(y0 + fr), z1 - .08), (x, -(y1 - fr), z1 - .08)], "glass")
    return M


def plane(name, parent, c, w, h, rot, mat):
    """UV'li düz ekran: oyunda kanvas dokusu alır."""
    M = Mesh(); material(mat, ((0.01, 0.01, 0.012), 0.4, 0))
    p = [Vector((x * w / 2, 0, z * h / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    M.quad([Vector(c) + rot @ q for q in p], mat, [(0, 0), (1, 0), (1, 1), (0, 1)])
    return M.build(name, parent, c)


def front_details(sp, root):
    """Farlar, hedef levhası, aynalar, tampon, silecek."""
    M = Mesh(); z = sp["skirt"]; k = sp["lights"]; R = Matrix.Rotation
    if k == "square":
        for s in (-1, 1):
            M.box((s * 0.8, 0.0, 1.17), (0.42, 0.14, 0.3), "black"); M.box((s * 0.8, 0.07, 1.17), (0.3, 0.03, 0.2), "lamp_head")
        for i in range(4): M.box((0, -0.01, 0.38 + i * 0.09), (1.5, 0.12, 0.055), "blue")
    elif k == "wide":
        for s in (-1, 1):
            M.box((s * 0.78, -0.03, 1.2), (0.44, 0.09, 0.2), "dark"); M.tube((s * 0.86, -0.01, 1.2), (s * 0.86, 0.035, 1.2), 0.08, "lamp_head", 14); M.tube((s * 0.66, -0.01, 1.2), (s * 0.66, 0.035, 1.2), 0.07, "lamp_head", 14)
        for i in range(3): M.box((0, 0.0, 0.72 + i * 0.09), (1.9, 0.04, 0.03), "white")
    elif k == "round":
        for s in (-1, 1):
            r = R(-s * 0.42, 3, "Z")
            M.box((s * 0.84, -0.13, 1.1), (0.4, 0.12, 0.22), "black", r); M.tube((s * 0.79, -0.09, 1.1), (s * 0.81, -0.03, 1.1), 0.085, "lamp_head", 16); M.tube((s * 0.95, -0.17, 1.1), (s * 0.98, -0.12, 1.1), 0.065, "lamp_head", 16)
            M.tube((s * 0.86, -0.16, 0.42), (s * 0.89, -0.08, 0.42), 0.05, "lamp_head", 12)
    nose = tina.Nose(width, 0)
    if k == "slit": tina.front_lights(M, nose); tina.front_extras(M, nose)
    zm = sp["screen"][1] - 0.1; ym = -sp["nose"] - 0.05
    for s in ((1, -1) if k != "slit" else ()):
        M.tube((s * 1.15, ym, zm + .2), (s * 1.42, ym + 0.25, zm + .16), 0.018, "black", 6); M.box((s * 1.43, ym + 0.25, zm - 0.12), (0.2, 0.1, 0.46), "black")
    ob = M.build("details_front", root)
    lean = sp["rake"] * ((sum(sp["dest"]) / 2 - sp["skirt"] - .25) / (sp["height"] - sp["skirt"])) ** 1.25
    at, tilt = (0, -lean + 0.02, sum(sp["dest"]) / 2), Matrix.Rotation(-0.12, 3, "X")
    if k == "slit": at, tilt = tina.destination(nose)
    plane("dest_front", root, at, 1.35, 0.26, Matrix.Rotation(math.pi, 3, "Z") @ tilt, "dest")
    return ob


def cab(sp, root):
    """Sürücü yeri: konsol, kumanda kolu, göstergeler, koltuk. eye = (x, burundan uzaklık, z)"""
    ex, ey, ez = sp["eye"]; d = sp["desk"]; M = Mesh(); R = Matrix.Rotation
    y = -(ey - 0.78)  # konsolun ortası
    front = -(sp["rake"] * .35 + .16)
    M.box((0, (y + front) / 2 + .1, d - 0.05), (2.0 if sp["lights"] != "slit" else 1.5, abs(front - y) + .1, 0.05), "dark")
    M.box((0, y, d - 0.08), (1.75, 0.42, 0.06), "desk", R(0.12, 3, "X"))
    for s in (-1, 1): M.box((s * 0.78, y - 0.36, d - 0.1), (0.32, 0.62, 0.06), "desk", R(s * 0.06, 3, "Y"))
    M.box((0, y + 0.1, (d + sp["floor"]) / 2 - .08), (1.7, 0.3, d - sp["floor"] - .1), "dark")
    M.box((0, y + 0.2, d + 0.07), (1.3 if sp["dash"] == "screens" else 1.12, 0.1, 0.27), "dark", R(-0.38, 3, "X"))
    for i, c in enumerate(("red", "pole", "metal", "metal", "white", "blue", "metal", "orange")):
        M.tube((-0.52 + i * 0.075 + (0.42 if i > 3 else 0), y - 0.08, d - 0.055), (-0.52 + i * 0.075 + (0.42 if i > 3 else 0), y - 0.085, d - 0.03), 0.018, c, 12)
    M.tube((0.82, y - 0.2, d - 0.08), (0.82, y - 0.2, d - 0.02), 0.045, "pole", 14); M.tube((0.82, y - 0.2, d - 0.02), (0.82, y - 0.2, d + 0.015), 0.034, "red", 14)
    if sp["lights"] != "slit": M.tube((0.35, -.35, d - .02), (-0.3, -.2, d + .42), 0.01, "black", 6)
    M.box((0, -(ey + 1.0), (sp["floor"] + 2.6) / 2), (2.2, 0.04, 2.6 - sp["floor"]), "inner")
    M.box((0, -(ey + .12), ez - .78), (0.5, 0.5, 0.1), "dark"); M.box((0, -(ey + .4), ez - .4), (0.48, 0.1, 0.75), "dark")
    M.build("cab_desk", root)
    tilt = R(-0.38, 3, "X")
    if sp["dash"] == "screens": layout = [(-0.36, 0.44, 0.24), (0.14, 0.44, 0.24), (0.55, 0.24, 0.24)]
    elif sp["dash"] == "mixed": layout = [(-0.02, 0.36, 0.22), (0.38, 0.3, 0.2), (-0.38, 0.28, 0.2)]
    else: layout = [(0, 0.4, 0.22), (0.38, 0.26, 0.2), (-0.38, 0.28, 0.2)]
    for i, (x, w, h) in enumerate(layout): plane(f"screen{i}", root, (x, y + 0.143, d + 0.08), w, h, tilt, f"screen{i}")
    K = Mesh(); K.tube((-0.78, y - 0.3, d - 0.08), (-0.78, y - 0.3, d + 0.09), 0.014, "metal", 8); K.tube((-0.84, y - 0.3, d + 0.1), (-0.72, y - 0.3, d + 0.1), 0.026, "black", 12)
    K.build("lever", root, (-0.78, y - 0.3, d - 0.1))
    M = Mesh(); M.box((-0.78, y - 0.3, d - 0.065), (0.1, 0.34, 0.02), "black"); M.build("lever_base", root)


def bogie(name, y, parent):
    M = Mesh()
    for s in (-1, 1):
        M.box((s * 0.68, 0, 0.36), (0.12, 2.0, 0.2), "dark")
        for a in (-0.85, 0.85): M.tube((s * 0.45, a, 0.325), (s * 0.57, a, 0.325), 0.325, "metal", 20)
    for a in (-0.85, 0.85): M.tube((-0.5, a, 0.325), (0.5, a, 0.325), 0.06, "metal", 8)
    M.box((0, 0, 0.36), (1.3, 0.5, 0.16), "dark")
    ob = M.build(name, parent); ob.location = (0, y, 0)


def pantograph(sp, y, parent):
    M = Mesh(); h = sp["height"]; c = 5.52
    M.box((0, 0, h + 0.05), (1.0, 0.9, 0.08), "metal")
    knee = (0, -1.15, h + (c - h) * .52)
    for s in (-1, 1): M.tube((s * .38, .35, h + .08), (s * .1, knee[1], knee[2]), 0.028, "metal", 6); M.tube((s * .1, knee[1], knee[2]), (s * .3, .1, c - .08), 0.02, "metal", 6)
    for a in (-0.02, 0.24):
        M.tube((-.62, a, c - .02), (.62, a, c - .02), 0.02, "dark", 6)
        for s in (-1, 1): M.tube((s * .62, a, c - .02), (s * .82, a, c - .2), 0.018, "dark", 6)
    ob = M.build("pantograph", parent); ob.location = (0, y, 0)


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sp = SPECS[name]; material("seat", (sp["seat"], 0.9, 0))
    layout = dict(modules=[], bogies=sp["bogies"], eye=[sp["eye"][0], sp["eye"][2], sp["eye"][1]], length=sp["length"], doors=[])
    for i, (f, r) in enumerate(sp["modules"]):
        first, last = i == 0, i == len(sp["modules"]) - 1
        root = bpy.data.objects.new(f"mod{i}", None); bpy.context.collection.objects.link(root); mid = -(f + r) / 2
        body(sp, f, r, first, last).build(f"body{i}", root); body(sp, f, r, first, last, 0.05).build(f"inner{i}", root)
        interior(sp, f, r, first, last).build(f"interior{i}", root)
        X = Mesh(); H = sp["height"]
        for y0, y1, w, h in ([(f + 5.6, r - 1.2, 1.5, .22)] if first and r - f > 6 else [(f + 1.0, r - 3.4, 1.5, .22)] if last else [(f + .7, r - .7, 1.3, .16)]):
            if sp["panto"] > y0 - 1.3 and sp["panto"] < y1 + 1.3 and not first: continue
            X.box((0, -(y0 + y1) / 2, H - .12 + h / 2), (w, y1 - y0, h), "dark" if sp["lights"] == "slit" else "roofbox")
            for q in range(int((y1 - y0) / 1.1)): X.box((0, -(y0 + .5 + q * 1.1), H - .1 + h), (w * .8, .5, .04), "dark")
        if last and sp["lights"] == "slit": tina.rear_lights(X, tina.Nose(width, r, True))
        elif last:
            for s in (-1, 1): X.box((s * .86, -r + .05, 1.1), (.22, .14, .16), "lamp_tail")
        if sp["lights"] == "slit": tina.hatches(X, sp["bogies"], f, r, width)
        if X.f: X.build(f"roof{i}", root)
        for di, (c, w) in enumerate(sp["doors"]):
            if not f <= c <= r: continue
            halves = [(c - w / 2, c), (c, c + w / 2)] if w > 1 else [(c - w / 2, c + w / 2)]
            for hi, (a, b) in enumerate(halves):
                door_leaf(sp, a, b, w < 1).build(f"door{di}_{'f' if hi == 0 else 'r'}", root)
            layout["doors"].append(dict(module=i, y=c, w=w))
        for bi, y in enumerate(sp["bogies"]):
            if f - .4 <= y <= r and not (name == "ST12" and f > y): bogie(f"bogie{bi}", -y, root)
        if f <= sp["panto"] <= r: pantograph(sp, -sp["panto"], root)
        if first: front_details(sp, root); cab(sp, root)
        for sx in (-1, 1):
            z = sp.get("sign_z", sp["glass"][1] - .14)
            rot = Matrix.Rotation(-math.pi / 2 * -sx, 3, "Z")
            win = [w for w in sp["windows"] if f <= w[0] and w[1] <= r and w[1] - w[0] > 1.2]
            if win and (first or last or len(sp["modules"]) == 5): plane(f"dest_side{i}{'r' if sx > 0 else 'l'}", root, (sx * 1.2, -sum(win[0]) / 2, z), 1.0, .2, rot, "dest_side")
        # modül merkezini kök noktaya taşı
        for ch in root.children: ch.location.y -= mid
        layout["modules"].append(dict(front=f, rear=r, pantograph=f <= sp["panto"] <= r))
    for i in range(len(sp["modules"]) - 1):
        a, b = sp["modules"][i][1], sp["modules"][i + 1][0]; M = Mesh(); n = 7; H = sp["height"] - .2; g = b - a + .1
        for k in range(n):
            for w, yy in ((1.13, 0), (1.05, .5)):
                y0 = -g / 2 + g * (k + yy) / n
                M.box((0, y0 + g / n / 4, (H + .35) / 2), (w * 2, g / n / 2 * 1.02, H - .35), "rubber") if False else None
                pr = [(-w, .35), (w, .35), (w, H - .15), (w - .15, H), (-w + .15, H), (-w, H - .15)]
                y1 = y0 + g / n / 2 * 1.02
                for u in range(6):
                    p, q = pr[u], pr[(u + 1) % 6]; M.quad([(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])], "rubber")
                    if yy == 0: M.quad([(p[0], y0, p[1]), (p[0] * .93, y0, p[1]), (q[0] * .93, y0, q[1]), (q[0], y0, q[1])], "rubber")
        M.build(f"bellow{i}")
    out = ROOT / "models" / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=True)
    print("YAZILDI", out.name, out.stat().st_size // 1024, "KB", sum(len(m.polygons) for m in bpy.data.meshes), "yüz")
    if render_dir: preview(name, sp)
    return layout


def preview(name, sp):
    for i, (f, r) in enumerate(sp["modules"]): bpy.data.objects[f"mod{i}"].location.y = -(f + r) / 2
    for i in range(len(sp["modules"]) - 1): bpy.data.objects[f"bellow{i}"].location.y = -(sp["modules"][i][1] + sp["modules"][i + 1][0]) / 2
    sc = bpy.context.scene; w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.55, .65, .8, 1); bg.inputs[1].default_value = .8
    s = bpy.data.lights.new("s", "SUN"); s.energy = 3; so = bpy.data.objects.new("s", s); so.rotation_euler = (.8, .3, .6); sc.collection.objects.link(so)
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    sc.render.engine = next((e for e in engines if "EEVEE" in e), engines[0])
    c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = 1100, 520
    def shot(tag, pos, at, lens):
        co.location = pos; co.rotation_euler = (Vector(at) - Vector(pos)).to_track_quat("-Z", "Y").to_euler(); c.lens = lens
        sc.render.filepath = str(Path(render_dir) / f"{name}_{tag}.png"); bpy.ops.render.render(write_still=True)
    shot("front", (6.5, 7.5, 2.4), (0.2, -4.5, 1.6), 30); shot("side", (30, -sp["length"] / 2, 2.2), (0, -sp["length"] / 2, 1.9), 24 if sp["length"] > 40 else 36)
    ex, ey, ez = sp["eye"]; c.clip_start = .05; shot("cab", (ex, -ey, ez), (ex, 8, ez - 3.0), 18)


path = ROOT / "models" / "trams.json"
data = json.loads(path.read_text("utf8")) if path.exists() else {}
data = {**data, **{n: build(n) for n in names}}
path.write_text(json.dumps(data, indent=1), "utf8")
