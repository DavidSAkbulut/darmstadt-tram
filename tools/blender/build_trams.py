"""blender -b -P tools/blender/build_trams.py -- [ST12 ...] [--render KLASÖR]
Tramvayları parametrelerden kurar, models/<ad>.glb ve models/trams.json yazar.
Blender ekseni: x sağ, y ileri, z yukarı; glTF'te ileri yön -Z olur."""
import json, math, sys, shutil, subprocess, tempfile
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
from tram_specs import SPECS, COLORS, seat_places, floor_at
import cab12, cab13, cab15, classic, fit, tina

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
render_dir = args[args.index("--render") + 1] if "--render" in args else None
names = [a for a in args if a in SPECS] or list(SPECS)
HALF = 1.2
PASSAGE = .92  # körük geçidinin yarı genişliği
ROOF_CURVE = ((.35, .985), (.7, .94), (.92, .85), (1.0, .7), (1.02, 0.0))  # çatı köşesi: kavis üstünden tepeye oran, genişlik payı


def tip(sp, half, end, rear=False, inset=0.0):
    """Aracın kendi burun yüzeyi"""
    return tina.Nose(half, end, rear, inset) if sp["lights"] == "slit" else classic.Nose(sp["kind"], half, end, rear, inset)


def kit(sp): return tina if sp["lights"] == "slit" else classic


def wall_at(sp, x):
    """Kabin bölmesi çaprazdır: sağda ön kapının önünde biter, solda sürücü koltuğuna yer bırakır."""
    if sp.get("driver_door"): return sp["doors"][0][0] + sp["doors"][0][1] / 2 + .06  # ön kapı kabine açılır
    right = sp["doors"][0][0] - sp["doors"][0][1] / 2 - .05
    return right + (1.12 - x) / 2.24 * sp["cab_slant"]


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
    def __init__(self, worn=False): self.v, self.f, self.m, self.uv, self.worn, self.plain = [], [], [], {}, worn, set()  # plain: kenarı aşınmayan yüzler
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
        if self.worn:
            # Boyanın kenardan dökülmesi için: yüz içindeki yer ve yüzün ölçüsü (metre)
            at, size = me.uv_layers.new(name="At"), me.uv_layers.new(name="Size")
            for p in me.polygons:
                q = [Vector(self.v[me.loops[li].vertex_index]) for li in p.loop_indices]
                if p.index in self.plain:
                    for li in p.loop_indices: at.data[li].uv = (5, 1 - 5); size.data[li].uv = (10, 1 - 10)
                    continue
                if len(q) != 4: continue
                w, h = (q[1] - q[0]).length, (q[2] - q[1]).length
                for li, (u, v) in zip(p.loop_indices, ((0, 0), (w, 0), (w, h), (0, h))): at.data[li].uv = (u, 1 - v); size.data[li].uv = (w, 1 - h)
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
    g0, g1 = sp["glass"]; d0, d1 = sp["door_z"]; blind = sp.get("blind_windows", sp["windows"]); band_top = sp.get("band_top", g1 + 0.03)
    zs = sorted({0.24, sp["skirt"], d0, sp["belt"], g0, g1, d1, band_top, sp["cove"], (sp["belt"] + sp["skirt"]) / 2, (g0 + g1) / 2, sp["skirt"] + 0.12})
    bands = sp.get("bands", [])
    zs = sorted({*zs, *(z for b in bands for z in b[2:])})
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 0.004 or z in (g0, g1)]
    roof = [(sp["cove"] + (H - 0.12 - sp["cove"]) * f, w) for f, w in ROOF_CURVE]
    levels = [(z, 1.0) for z in zs] + roof
    wins = [w for w in sp["windows"] if front - .01 <= w[0] and w[1] <= rear + .01]
    far = wins if blind is sp["windows"] else [w for w in blind if front - .01 <= w[0] and w[1] <= rear + .01]  # kapısız sol yan
    doors = [(c - w / 2, c + w / 2) for c, w in sp["doors"] if front <= c <= rear]
    is_tina = bool(bands); size = tina.NOSE if is_tina else classic.SHAPES[sp["kind"]]["plan"][-1][1]
    back = size * (tina.REAR_SCALE if is_tina else classic.SHAPES[sp["kind"]]["rear"])
    ys0 = front + (size if first else 0); ys1 = rear - (back if last else 0)
    cab = (ys0 + 0.06, sp["doors"][0][0] - sp["doors"][0][1] / 2 - 0.07) if first and size < 1 else None
    brk = {ys0, ys1}
    for a, b in wins + far + doors + [(a, b) for a, b, *_ in bands] + ([cab] if cab and cab[1] - cab[0] > .15 else []): brk |= {a, b}
    brk = sorted(b for b in brk if ys0 - 1e-6 <= b <= ys1 + 1e-6)
    ys = [brk[0]]
    for b in brk[1:]:
        n = max(1, round((b - ys[-1]) / 1.2)); a = ys[-1]; ys += [a + (b - a) * (i + 1) / n for i in range(n)]
    def outline(z, k):
        w = (width(z) - inset) * k
        return [(w, cy(y), ("side", 1, y)) for y in reversed(ys)] + [(-w, cy(y), ("side", -1, y)) for y in ys]
    grids = [[(x, y, z) for x, y, _ in outline(z, k)] for z, k in levels]
    info = [t for *_, t in outline(1, 1)]; N = len(info)
    def paint(z):
        if z > sp["cove"]: return L["roof"]
        if z < sp["skirt"]: return L["skirt"]
        if z < sp["belt"]: return L["body"]
        if z < band_top: return L["window"]
        return L["body"]
    def cell(a, b, z):
        if a[0] != "side" or b[0] != "side" or a[1] != b[1]: return None
        y = (a[2] + b[2]) / 2; side = a[1]
        dr = any(p < y < q for p, q in doors)
        if dr and side > 0:
            if d0 < z < d1: return None
        if g0 < z < g1:
            if cab and cab[0] < y < cab[1]: return "glass"
            if any(p < y < q for p, q in (wins if side > 0 else far)): return "glass"
            if dr and side < 0 and far is wins and not (first and y < 3.0): return "glass"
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
                q = [grids[li][j], grids[li][i], grids[li + 1][i], grids[li + 1][j]]; mt = classic.lining(sp, z) if first and (a[2] + b[2]) / 2 < wall_at(sp, a[1] * 1.12) else "inner"
            else: q = [grids[li][i], grids[li][j], grids[li + 1][j], grids[li + 1][i]]
            if (Vector(q[0]) - Vector(q[1])).length < 1e-4 or (Vector(q[2]) - Vector(q[3])).length < 1e-4 and (Vector(q[0]) - Vector(q[1])).length < 1e-4: continue
            M.quad(q, mt)
    if not inset:
        # Thin rubber glazing seals and upper vent bars follow the same side silhouette.
        for side,panes in ((1,wins),(-1,far)):
            for p,q in panes:
                if not ys0<=p<q<=ys1: continue
                def stripe(y0,y1,z0,z1):
                    pts=[(side*(width(z)+.006),-y,z) for y,z in ((y0,z0),(y1,z0),(y1,z1),(y0,z1))]
                    M.quad(pts[::1 if side>0 else -1],"rubber")
                frame=.022 if is_tina else .032
                stripe(p,p+frame,g0,g1);stripe(q-frame,q,g0,g1)
                stripe(p,q,g0,g0+frame);stripe(p,q,g1-frame,g1)
                if not is_tina: stripe(p+frame,q-frame,g1-.29,g1-.267)
                # Panoramic TINA bays are separated by a narrow black structural mullion.
                if is_tina and q-p>2.65:
                    mid=(p+q)/2;stripe(mid-.018,mid+.018,g0,g1)
    half = lambda z: tina.lerp([(h, width(h) * k) for h, k in levels], z)
    for is_on, end, rear_end in ((first, front, False), (last, rear, True)):
        if is_on: kit(sp).shell(M, tip(sp, half, end, rear_end, inset), levels, inset, *([] if is_tina else [sp]))
    # tavan ucu: iki yakayı ortada birleştir
    if not inset:
        z = H - 0.12 + 0.0
        w = HALF * 0.7
        M.quad([(-w, cy(ys1), z), (w, cy(ys1), z), (w, cy(ys0), z), (-w, cy(ys0), z)], L["roof"])
        M.quad([(-1.1, cy(ys1), .26), (-1.1, cy(ys0), .26), (1.1, cy(ys0), .26), (1.1, cy(ys1), .26)], "dark")
        for is_on, end, rear_end, y in ((first, front, False, ys0), (last, rear, True, ys1)):
            if is_on: roof_cap(M, tip(sp, half, end, rear_end), z, cy(y), L["roof"])
    return M


def roof_cap(M, nose, z, back, mat):
    """Burnun kavisli tepesi ile düz çatı arasındaki boşluğu kapatır"""
    rim = [nose.point(nose_end(nose) * k / 12, z) for k in range(-12, 13)]
    for a, b in zip(rim, rim[1:]):
        q = [(a.x, a.y, z), (b.x, b.y, z), (b.x, back, z), (a.x, back, z)]; M.quad(q if nose.rear else q[::-1], mat)


REAR_CEILING = 1.6  # metre; arka uçta tavan buradan sonra gövdenin yuvarlağını izler


def rear_ceiling(M, sp, rear, top):
    """Arka uçta tavan: burnun iç yüzeyinde biter, camın üst payından bakınca üstü koyu görünür"""
    nose = tip(sp, width, rear, True, .06); back = -(rear - REAR_CEILING); rim = [nose.point(nose_end(nose) * k / 16, top) for k in range(-16, 17)]
    for a, b in zip(rim, rim[1:]):
        for mat, lift in (("inner", 0), ("black", .012)): M.quad([(a.x, min(a.y, back), top + lift), (b.x, min(b.y, back), top + lift), (b.x, back, top + lift), (a.x, back, top + lift)][::1 if lift else -1], mat)


def interior(sp, front, rear, first, last):
    M = Mesh(); f = sp["floor"]; top = sp["glass"][1] + 0.22
    a = front + (wall_at(sp, 1.12) if first else 0); b = rear - (0.6 if last else 0)
    # Real variable-height passenger floors: low entrances and raised bogie bays.
    cuts=sorted({a,b,*[v for pair in sp.get("high_bays", []) for v in pair if a < v < b]})
    for p,q in zip(cuts,cuts[1:]):
        z=floor_at(sp,(p+q)/2)
        M.box((0,-(p+q)/2,z-.025),(2.24,q-p,.05),"floor")
        # Close vertical risers and mark the actual height transition.
        if p>a:
            prev=floor_at(sp,p-.015)
            if abs(prev-z)>.005:
                M.box((0,-p,(prev+z)/2),(2.23,.035,abs(prev-z)),"floor")
                M.box((0,-p,max(prev,z)+.003),(2.23,.035,.012),"metal")
    for center,ww in sp["doors"]:
        if front<=center<=rear:
            M.box((1.145,-center,sp.get("entrance",f)-.02),(.13,ww-.045,.04),"metal")
    c = rear - REAR_CEILING if last else rear
    M.quad([(-1.1, -a, top), (1.1, -a, top), (1.1, -c, top), (-1.1, -c, top)], "inner")
    if last: rear_ceiling(M, sp, rear, top)
    for x in (-0.45, 0.45): M.box((x, -(a + b) / 2, top - 0.02), (0.14, (b - a) * .92, 0.03), "ceiling_light")
    # körüğe açılan uçta alın: tavanın üstü ve geçidin iki yanı kapalıdır
    for y, is_open in ((-front - .02, not first), (-rear + .02, not last)):
        if is_open: end_frame(M, sp, y, 1 if y > -(front + rear) / 2 else -1, f, top)
    doors = [d for d in sp["doors"] if front <= d[0] <= rear]
    module = sp["modules"].index((front,rear))
    for mod,x,y,seatfloor in seat_places(sp):
        if mod!=module: continue
        M.box((x,-y,seatfloor+.42),(.43,.42,.08),"seat")
        M.box((x,-y-.20,seatfloor+.75),(.42,.07,.62),"seat")
        M.box((x,-y-.25,seatfloor+.73),(.45,.03,.70),"seat_shell")
        M.box((x,-y-.01,seatfloor+.365),(.45,.46,.03),"seat_shell")
        M.box((x,-y,seatfloor+.20),(.10,.25,.40),"dark")
    # alçak tabanda tekerlek kutuları, koltukların altında
    for bi,y in enumerate(sp["bogies"]):
        if not front<=y<=rear: continue
        outer = sp["kind"]=="ST15" or bi in (0,len(sp["bogies"])-1)
        radius = .325 if sp["kind"]=="ST15" else .295 if outer else .205
        reach = 1.24 if outer else .92
        p,q=max(a,y-reach),min(b,y+reach)
        z=floor_at(sp,y)
        topbox=2*radius+.055
        if q>p and topbox>z+.018:
            for side in (-1,1):
                M.box((side*.83,-(p+q)/2,(z+topbox)/2),(.56,q-p,topbox-z),"dark")
    rod=sp.get("handrail","pole")
    for x in (-.48,.48):
        M.tube((x,-a-.1,top-.10),(x,-b+.1,top-.10),.017,rod,8)
    for c, w in doors:
        if first and c == sp["doors"][0][0]: continue  # kabin bölmesinin yanındaki kapıda direk yok
        for s in (-1, 1): M.tube((0.95, -(c + s * (w / 2 + 0.1)), f), (0.95, -(c + s * (w / 2 + 0.1)), top), 0.018, rod, 6)
        M.tube((0, -c, floor_at(sp,c)), (0, -c, top), 0.018, rod, 6)
    return M


def roof_half(sp, z):
    """Gövdenin z yüksekliğindeki yarı genişliği; çatı köşesi yuvarlaktır"""
    k = tina.lerp([(sp["cove"], 1.0)] + [(sp["cove"] + (sp["height"] - .12 - sp["cove"]) * f, w) for f, w in ROOF_CURVE], z)
    return width(z) * k


def end_frame(M, sp, y, out, f, top):
    """Körüğe açılan alın: gövdenin dış hattını izler. İçeriden açık renk, körük tarafından siyahtır. out: körüğün yönü"""
    ceil = sp["height"] - .125; zs = [.26, f] + [f + (sp["cove"] - f) * k / 6 for k in range(1, 7)] + [sp["cove"] + (ceil - sp["cove"]) * k / 10 for k in range(1, 11)]
    zs = sorted({*(round(z, 4) for z in zs), round(top, 4)})
    for z0, z1 in zip(zs, zs[1:]):
        for face, mat, gap in ((y, "inner", .055), (y + out * .018, "rubber", .003)):
            w0, w1 = roof_half(sp, z0) - gap, roof_half(sp, z1) - gap
            if z1 <= f + 1e-4 or z0 >= top - 1e-4: spans = [((-w0, w0), (-w1, w1))]
            else: spans = [((-w0, -PASSAGE), (-w1, -PASSAGE)), ((PASSAGE, w0), (PASSAGE, w1))]
            for (a, b), (c, d) in spans:
                q = [(a, face, z0), (b, face, z0), (d, face, z1), (c, face, z1)]; M.quad(q[::-1] if (out > 0) == (mat == "rubber") else q, mat)


def passage(M, sp, g):
    """Körüğün içi: iki modülün arasında kapalı tavan, yanlar ve döşeme"""
    f, top = sp["floor"], sp["glass"][1] + .22; n = 8; e = g / 2 + .06; x = PASSAGE + .03
    for k in range(n):
        y0, y1 = -e + 2 * e * k / n, -e + 2 * e * (k + 1) / n; m = (y0 + y1) / 2
        for a, b, d in ((y0, m, 0), (m, y1, .035)):  # kıvrımlar
            w, t = x + d, top + d
            M.quad([(-w, a, t), (w, a, t), (w, b, t), (-w, b, t)], "bellow_in")
            for s in (-1, 1): M.quad([(s * w, a, f), (s * w, b, f), (s * w, b, t), (s * w, a, t)][::s], "bellow_in")
    M.quad([(-x - .04, -e, f + .012), (x + .04, -e, f + .012), (x + .04, e, f + .012), (-x - .04, e, f + .012)], "floor")


def door_leaf(sp, y0, y1, single, is_driver=False):
    """Kapı kanadı: boya çerçeve + cam. y burundan uzaklık."""
    M = Mesh(); z0, z1 = sp["door_z"]; x = HALF + 0.012; L = sp["livery"]; fr = 0.075
    def slab(a, b, c, d, mat, dx=0): M.box((x - 0.02 + dx, -(a + b) / 2, (c + d) / 2), (0.035, b - a, d - c), mat)
    frame = "black" if sp["lights"] == "slit" else None
    # siyah fitil: kanadı gövdeden ayıran ince çerçeve
    for s in (y0 + .012, y1 - .012): slab(s - .012, s + .012, z0, z1, "rubber", .004)
    split = [(z0, sp["skirt"], frame or L["skirt"]), (sp["skirt"], sp["belt"], frame or L["body"]), (sp["belt"], z1, frame or L["window"])]
    glass0 = 1.25 if is_driver else sp.get("door_glass", z0 + 0.14)
    if is_driver: M.box((x + .02, -(y1 - .14), 1.12), (.03, .13, .03), "metal")  # kapı kolu
    for s in ((y0, y0 + fr), (y1 - fr, y1)):
        for a, b, m in split: slab(*s, a, b, m)
    for a, b, m in split:
        if a < glass0: slab(y0 + fr, y1 - fr, a, min(b, glass0), m)
    slab(y0 + fr, y1 - fr, z1 - 0.08, z1, split[2][2])
    M.quad([(x, -(y1 - fr), glass0), (x, -(y0 + fr), glass0), (x, -(y0 + fr), z1 - .08), (x, -(y1 - fr), z1 - .08)], "glass")
    for a,b in ((y0+fr-.012,y0+fr+.012),(y1-fr-.012,y1-fr+.012)):
        slab(a,b,glass0,z1-.08,"rubber",.008)
    for a,b in ((glass0,glass0+.024),(z1-.104,z1-.08)):
        slab(y0+fr,y1-fr,a,b,"rubber",.008)
    slab(y0+.035,y1-.035,z0+.025,z0+.05,"metal",.008)
    return M


def plane(name, parent, c, w, h, rot, mat):
    """UV'li düz ekran: oyunda kanvas dokusu alır."""
    M = Mesh(); material(mat, ((0.01, 0.01, 0.012), 0.4, 0))
    p = [Vector((x * w / 2, 0, z * h / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    M.quad([Vector(c) + rot @ q for q in p], mat, [(0, 0), (1, 0), (1, 1), (0, 1)])
    return M.build(name, parent, c)


def front_details(sp, root):
    """Farlar, silecek, aynalar, araç numarası ve hedef tabelası."""
    M = Mesh(); nose = tip(sp, width, 0); own = kit(sp)
    own.front_lights(M, nose); own.front_extras(M, nose)
    ob = M.build("details_front", root)
    at, tilt, *size = own.destination(nose)
    plane("dest_front", root, at, *(size or (1.35, .26)), Matrix.Rotation(math.pi, 3, "Z") @ tilt, "dest")
    if sp.get("lettering"): lettering(sp, nose, root)
    if sp.get("number"): lettering({**sp,"lettering":sp["number"]},nose,root,number=True)
    return ob


def lettering(sp, nose, root, number=False):
    """Ön camın altındaki araç adı: eğik, kalın, lacivert"""
    text, x, z = sp["lettering"]
    curve = bpy.data.curves.new("lettering", "FONT"); curve.body, curve.size, curve.align_x = text, .115 if number else .17, "CENTER"
    curve.shear, curve.offset, curve.space_character = (0 if number else .28), .002 if number else .006, 1.08
    curve.resolution_u = 2
    ob = bpy.data.objects.new("lettering", curve); bpy.context.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    mesh.materials.clear(); mesh.materials.append(material("white" if number and sp["kind"]=="ST15" else "blue"))
    lay = mesh.uv_layers.new(name="UVMap") if not mesh.uv_layers else mesh.uv_layers[0]
    for l in lay.data: l.uv = (.1, .1)
    done = bpy.data.objects.new("lettering", mesh); bpy.context.collection.objects.link(done); done.parent = root
    done.location = nose.point(x, z, .012); done.rotation_euler = (math.pi / 2, 0, math.pi)


SOLE = 1.17  # metre: göz ile kabin döşemesi arası


def cab(sp, root):
    """Sürücü yeri: konsol, kumanda kolu, göstergeler, koltuk. eye = (x, burundan uzaklık, z)"""
    ex, ey, ez = sp["eye"]; d = sp["desk"]; M = Mesh(True); R = Matrix.Rotation
    y = -(ey - 0.78)  # konsolun ortası
    slit = sp["lights"] == "slit"; nose = tip(sp, width, 0, False, .06); f = sp["floor"]
    is_classic = sp["dash"] == "analog"
    is_mixed = sp["dash"] == "mixed"
    if is_classic: cab12.furniture(sp, M)
    elif is_mixed: cab13.furniture(sp, M, nose)
    else:
        cab15.furniture(sp, M, nose)
    fit.inside(M, nose)
    # kapalı döşeme: burnun iç yüzeyinden bölmeye kadar; sürücünün ayağı yere bassın diye yolcu bölümünden yüksektir
    f0, f = f, max(f, round(ez - SOLE, 3))
    if f > f0:
        for s in (-1, 1): M.box((s * 1.1, -(ey + wall_at(sp, s * 1.12)) / 2, (f + f0) / 2), (.03, wall_at(sp, s * 1.12) - ey, f - f0), "cab_dark")
    rim = [nose.point(t, max(f, .3)) for t in (0, .3, .6, .85, 1.05, nose_end(nose))]
    side = [Vector((p.x, p.y, f + .005)) for p in rim] + [Vector((1.12, -wall_at(sp, 1.12) - .02, f + .005))]
    M.quad([*[Vector((-p.x, p.y, p.z)) for p in side[:0:-1]], *side][::-1], "cab_floor")
    M.box((0, y + .12, f + .12), (.5, .3, .05), "metal", R(.35, 3, "X"))
    ceiling = "cab_beige" if is_classic or is_mixed else "cab_desk"
    # kabin tavanı: ön camın üstünden bölmeye kadar kapalı
    roof = sp["glass"][1] + .22
    rim = [nose.point(t, roof) for t in (0, .3, .6, .85, 1.05, nose_end(nose))]
    behind = .16 if sp["kind"] == "ST13" else 0  # tavan, camın üst payındaki hedef tabelasını kesmesin
    side = [Vector((p.x, p.y - (behind if p.x < .9 else 0), roof)) for p in rim] + [Vector((1.12, -wall_at(sp, 1.12) - .02, roof)), Vector((1.12, -wall_at(sp, -1.12) - .02, roof))]
    M.quad([*[Vector((-p.x, p.y, p.z)) for p in side[:0:-1]], *side], ceiling)
    M.box((0, -(ey + .15), roof - .015), (.5, .16, .02), "ceiling_light")
    # kabin bölmesi: altı dolu, üstü camlı
    left, right = Vector((-1.12, -wall_at(sp, -1.12), 0)), Vector((1.12, -wall_at(sp, 1.12), 0)); top = sp["glass"][1] + .22
    for z0, z1, mat in ((f0, f0 + 1.05, "cab_dark"), (f0 + 1.05, top - .12, "glass"), (top - .12, top, "cab_dark")):
        p = [left + Vector((0, 0, z0)), right + Vector((0, 0, z0)), right + Vector((0, 0, z1)), left + Vector((0, 0, z1))]
        M.quad(p, mat)
        if mat != "glass": M.quad([q + Vector((0, -.03, 0)) for q in p[::-1]], "inner")
    for k in (0, .5, 1): c = left.lerp(right, k); M.tube(c + Vector((0, 0, f)), c + Vector((0, 0, top)), .022, "metal", 6)
    if not is_classic and not is_mixed: M.box((0, -(ey + .12), ez - .78), (0.5, 0.5, 0.1), "cab_dark"); M.box((0, -(ey + .4), ez - .4), (0.48, 0.1, 0.75), "cab_dark")
    # kolçak ve üstündeki küçük kumanda kolu
    a = ez - .52
    M.box((-.34, -(ey + .1), a - .03), (.09, .44, .05), "black"); M.box((-.34, -(ey + .3), a - .2), (.05, .06, .36), "cab_dark"); M.tube((-.34, -(ey - .15), a - .01), (-.34, -(ey - .16), a + .05), .012, "metal", 8); M.tube((-.34, -(ey - .16), a + .045), (-.34, -(ey - .16), a + .085), .022, "black", 10)
    M.build("desk", root)
    if is_classic: cab12.screens(root, Mesh, plane, material)
    elif is_mixed: cab13.screens(sp, root, Mesh, plane, material)
    else:
        cab15.screens(root, plane, y, d)
    K = Mesh(); K.tube((-0.78, y - 0.3, d - 0.08), (-0.78, y - 0.3, d + 0.09), 0.014, "metal", 8); K.tube((-0.84, y - 0.3, d + 0.1), (-0.72, y - 0.3, d + 0.1), 0.026, "black", 12)
    K.build("lever", root, (-0.78, y - 0.3, d - 0.1))
    M = Mesh(True); M.box((-0.78, y - 0.3, d - 0.065), (0.1, 0.34, 0.02), "black"); M.build("lever_base", root)


def nose_end(nose): return tina.LENGTH if isinstance(nose, tina.Nose) else nose.arc


def bogie(name, y, parent, sp, index):
    M=Mesh(); tina_car=sp["kind"]=="ST15"; powered=tina_car or index in (0,len(sp["bogies"])-1)
    radius=.325 if tina_car else .295 if powered else .205
    half_axle=.90 if powered else .60
    # Distinct large powered wheels and the 410 mm NGT8D running wheels.
    for sign in (-1,1):
        for d in (-half_axle,half_axle):
            M.tube((sign*.445,d,radius),(sign*.555,d,radius),radius,"metal",24)
            M.tube((sign*.555,d,radius),(sign*.572,d,radius),radius*.83,"dark",20)
            M.tube((sign*.572,d,radius),(sign*.59,d,radius),radius*.43,"metal",16)
        M.box((sign*.66,0,radius),(.14,half_axle*2+.45,.15),"dark")
        for d in (-half_axle*.7,half_axle*.7):
            M.tube((sign*.66,d,radius-.07),(sign*.66,d,radius+.12),.085,"metal",12)
    if powered:
        for d in (-half_axle,half_axle): M.tube((-.50,d,radius),(.50,d,radius),.045,"metal",12)
        M.box((0,0,radius-.02),(1.2,.46,.16),"dark")
    else:
        M.box((0,0,.13),(1.18,.44,.10),"dark")
    ob=M.build(name,parent); ob.location=(0,y,0)


def pantograph(sp,y,parent):
    """Single-arm frames: elbow toward the leading cab, contact at the game wire."""
    M=Mesh();h=sp["height"];c=5.52;kind=sp["kind"];base=h-.025
    k=1.10 if kind=="ST15" else 1.02
    knee=(0,k,h+(c-h)*.51)
    for x in (-.38,.38):
        for d in (-.35,.35):
            M.tube((x,d,base-.035),(x,d,base+.14),.055,"rubber",10)
            for z in (base,base+.045,base+.09): M.tube((x,d,z),(x,d,z+.017),.075,"metal",12)
    M.box((0,0,base+.035),(1.02,.92,.07),"metal")
    lower=.038 if kind=="ST13" else .031
    for side in (-1,1):
        M.tube((side*.35,-.28,base+.10),(side*.12,knee[1],knee[2]),lower,"metal",10)
        M.tube((side*.12,knee[1],knee[2]),(side*.27,-.10,c-.11),.027,"metal",10)
        if kind=="ST13": M.tube((side*.27,-.18,base+.13),(side*.10,knee[1]-.06,knee[2]-.10),.013,"dark",8)
    M.tube((-.18,knee[1],knee[2]),(.18,knee[1],knee[2]),.040,"metal",12)
    M.tube((-.30,-.10,c-.11),(.30,-.10,c-.11),.035,"metal",12)
    for d in (-.24,.04):
        M.tube((-.66,d,c-.015),(.66,d,c-.015),.018,"dark",8)
        for side in (-1,1): M.tube((side*.66,d,c-.015),(side*.84,d,c-.16),.018,"dark",8)
    ob=M.build("pantograph",parent);ob.location=(0,y,0)


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sp = {**SPECS[name], "kind": name}; material("seat", (sp["seat"], 0.9, 0)); material("seat_shell", (sp["seat_shell"], 0.6, 0))
    layout = dict(modules=[], bogies=sp["bogies"], eye=[sp["eye"][0], sp["eye"][2], sp["eye"][1]], length=sp["length"], floor=sp["floor"], cabEnd=round(wall_at(sp, -1.12), 2), doors=[], seats=seat_places(sp), floorZones=[[a,b,sp["high_floor"]] for a,b in sp.get("high_bays",[])])
    for i, (f, r) in enumerate(sp["modules"]):
        first, last = i == 0, i == len(sp["modules"]) - 1
        root = bpy.data.objects.new(f"mod{i}", None); bpy.context.collection.objects.link(root); mid = -(f + r) / 2
        body(sp, f, r, first, last).build(f"body{i}", root); body(sp, f, r, first, last, 0.05).build(f"inner{i}", root)
        interior(sp, f, r, first, last).build(f"interior{i}", root)
        X = Mesh(); H = sp["height"]
        for y0, y1, w, h in ([(f + 5.6, r - 1.2, 1.5, .22)] if first and r - f > 6 else [(f + 1.0, r - 3.4, 1.5, .22)] if last else [(f + .7, r - .7, 1.3, .16)]):
            if sp["panto"] > y0 - 1.3 and sp["panto"] < y1 + 1.3 and not first: continue
            h=min(h,.105)
            X.box((0, -(y0 + y1) / 2, H - .12 + h / 2), (w, y1 - y0, h), "dark" if sp["lights"] == "slit" else "roofbox")
            for q in range(int((y1 - y0) / 1.1)): X.box((0, -(y0 + .5 + q * 1.1), H - .12 + h), (w * .8, .5, .025), "dark")
        if name=="ST14" and (first or last):
            c=f+2.65 if first else r-2.65
            X.box((0,-c,H-.065),(1.42,1.30,.11),"roofbox")
            for k in range(7): X.box((0,-c-.51+k*.17,H-.006),(1.20,.025,.014),"dark")
        if last: kit(sp).rear_lights(X, tip(sp, width, r, True))
        if sp["lights"] == "slit": tina.hatches(X, sp["bogies"], f, r, width)
        if X.f: X.build(f"roof{i}", root)
        for di, (c, w) in enumerate(sp["doors"]):
            if not f <= c <= r: continue
            halves = [(c - w / 2, c), (c, c + w / 2)] if w > 1 else [(c - w / 2, c + w / 2)]
            for hi, (a, b) in enumerate(halves):
                door_leaf(sp, a, b, w < 1, di == 0 and sp.get("driver_door", False)).build(f"door{di}_{'f' if hi == 0 else 'r'}", root)
            layout["doors"].append(dict(module=i, y=c, w=w, **({"driver": True} if di == 0 and sp.get("driver_door") else {})))
        for bi, y in enumerate(sp["bogies"]):
            if f - .4 <= y <= r and not (name == "ST12" and f > y): bogie(f"bogie{bi}", -y, root, sp, bi)
        if f <= sp["panto"] <= r: pantograph(sp, -sp["panto"], root)
        if first: front_details(sp, root); cab(sp, root)
        for sx in (-1, 1):
            z = sp.get("sign_z", 2.80 if name in ("ST13","ST14") else sp["glass"][1] - .14)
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
                pr = [(-w, .35), (w, .35), (w, H - .15), (w - .15, H), (-w + .15, H), (-w, H - .15)]
                y1 = y0 + g / n / 2 * 1.02
                for u in range(6):
                    p, q = pr[u], pr[(u + 1) % 6]; M.quad([(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])], "rubber")
                    if yy == 0: M.quad([(p[0], y0, p[1]), (p[0] * .93, y0, p[1]), (q[0] * .93, y0, q[1]), (q[0], y0, q[1])], "rubber")
        passage(M, sp, g); M.build(f"bellow{i}")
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
    shot("front", (4.2, 5.2, 1.9), (0.1, -2.6, 1.7), 30); shot("left", (-26, -sp["length"] / 2, 2.2), (0, -sp["length"] / 2, 1.8), 40); shot("side", (30, -sp["length"] / 2, 2.2), (0, -sp["length"] / 2, 1.9), 24 if sp["length"] > 40 else 36)
    ex, ey, ez = sp["eye"]; c.clip_start = .05; shot("cab", (ex, -ey, ez), (ex, 8, ez - 3.0), 18)


def save(made):
    """Yerleşimleri models/trams.json'a ekler"""
    path = ROOT / "models" / "trams.json"
    data = json.loads(path.read_text("utf8")) if path.exists() else {}
    path.write_text(json.dumps({**data, **made}, indent=1), "utf8")


def build_revised_st12():
    """ST12 yüksek tabanlı, ayrı kaynak modelinden üretilir."""
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder)
        cmd = [bpy.app.binary_path, "-b", "--python", str(Path(__file__).with_name("build_st12_revised.py")), "--", "--output", str(output)]
        if render_dir: cmd.append("--render")
        subprocess.run(cmd, check=True)
        layout = json.loads((output / "ST12_layout.json").read_text("utf8"))
        shutil.copyfile(output / "ST12.glb", ROOT / "models/ST12.glb")
        if render_dir:
            Path(render_dir).mkdir(parents=True, exist_ok=True)
            for image in output.glob("ST12_*.png"): shutil.copyfile(image, Path(render_dir) / image.name)
        return layout


if __name__ == "__main__": save({n: build_revised_st12() if n == "ST12" else build(n) for n in names})
