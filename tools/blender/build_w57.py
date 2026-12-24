"""blender -b -P tools/blender/build_w57.py -- [--render KLASÖR]
Darmstadt'ın 1925 yapımı Triebwagen 57'si, römorkuyla: models/W57.glb. İki römorklu sürüm build_w57b.py'dedir. Fotoğraflardan kuruldu; ölçüler tahmindir.
Eksenler build_trams.py'deki gibidir: x sağ, y ileri (araçta geriye uzaklık = -y), z yukarı."""
import math, sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
import build_trams as bt
from build_trams import Mesh, material, plane

SETS = {"W57": 1}  # araç: römork sayısı
LONG, GAP, TRAILER = 10.4, .75, 9.4
FLOOR, SOLE, SKIRT, LINE, SILL, HEAD, EAVE, TOP = .86, .60, .86, 1.70, 1.80, 2.62, 2.84, 3.28
DEEP = .055  # duvar kalınlığı
DOOR = (1.02, 1.78)  # kapının baştan uzaklığı
LANDING = 2.1  # sahanlık boyu
SIDE, NARROW = 1.06, .98  # yarı genişlik: yolcu bölümü, sahanlık
BENCH = 1.02  # koltuk aralığı


def outline(length):
    """Sağ yarı, önden arkaya: (x, d) köşeleri"""
    front = [(0, 0), (.44, 0), (.82, .2), (NARROW, .5), (NARROW, LANDING), (SIDE, LANDING + .06)]
    return front + [(x, length - d) for x, d in front[::-1]]


def paint(z): return "green_grey" if z < SKIRT else "red_line" if LINE < z < LINE + .035 else "cream"


def panel(M, a, b, holes, out, mats=None):
    """Düz duvar parçası: a, b = (x, d); holes: (u0, u1, z0, z1, cam ya da None). out: dışa bakan birim yön."""
    a, b = Vector((a[0], -a[1])), Vector((b[0], -b[1])); run = b - a; L = run.length
    if L < .02: return
    def at(u, z, deep=0): p = a + run * (u / L); return Vector((p.x - out.x * deep, p.y - out.y * deep, z))
    def face(u0, u1, z0, z1, mat, deep=0, flip=False):
        q = [at(u0, z0, deep), at(u1, z0, deep), at(u1, z1, deep), at(u0, z1, deep)]; n = (q[1] - q[0]).cross(q[2] - q[0])
        M.quad(q if (n.x * out.x + n.y * out.y > 0) != flip else q[::-1], mat)
    us = sorted({0, L, *(u for h in holes for u in h[:2])}); zs = sorted({SOLE, SKIRT, LINE, LINE + .035, SILL, HEAD, EAVE, *(z for h in holes for z in h[2:4])})
    for u0, u1 in zip(us, us[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            u, z = (u0 + u1) / 2, (z0 + z1) / 2
            if any(h[0] < u < h[1] and h[2] < z < h[3] for h in holes): continue
            face(u0, u1, z0, z1, paint(z))
            if z > FLOOR: face(u0, u1, z0, z1, "wood", DEEP, True)
    for u0, u1, z0, z1, glass in holes:
        for (p, q) in (((u0, z0), (u0, z1)), ((u0, z1), (u1, z1)), ((u1, z1), (u1, z0)), ((u1, z0), (u0, z0))):
            if glass is None and p[1] == q[1] == z0: continue
            for m, d0, d1 in (("cream", 0, .02), ("wood", .02, DEEP)):
                r = [at(*p, d0), at(*q, d0), at(*q, d1), at(*p, d1)]; M.quad(r, m); M.quad(r[::-1], m)
        if glass:
            face(u0, u1, z0, z1, glass, .03)
            for s in (.0, 1.0): u = u0 + (u1 - u0) * s; M.tube(at(u, z0, .022), at(u, z1, .022), .014, "wood", 6)
            if u1 - u0 > .6 and glass == "glass": M.tube(at(u0, z1 - .24, .022), at(u1, z1 - .24, .022), .014, "wood", 6)


def windows(length):
    """Yolcu bölümünün eşit pencereleri: baştan uzaklıklar"""
    a, b = LANDING + .06, length - LANDING - .06; n = 6 if length > 10 else 5; w = (b - a) / n
    return [(a + w * i + .09, a + w * (i + 1) - .09) for i in range(n)]


def leaf(d0, d1, s):
    """Kapı kanadı: altı dolu, üstü camlı. s = +1 sağ, -1 sol yan"""
    M = Mesh(); x = s * (NARROW + .006); fr = .07
    def slab(a, b, z0, z1, mat, dx=0): M.box((x - s * .016 + dx * s, -(a + b) / 2, (z0 + z1) / 2), (.032, b - a, z1 - z0), mat)
    for a, b in ((d0, d0 + fr), (d1 - fr, d1)):
        for z0, z1 in ((SKIRT - .08, LINE), (LINE + .035, HEAD + .06)): slab(a, b, z0, z1, "cream")
    slab(d0, d1, LINE, LINE + .035, "red_line", .001); slab(d0 + fr, d1 - fr, SKIRT - .08, LINE, "cream"); slab(d0 + fr, d1 - fr, LINE + .035, SILL - .02, "cream"); slab(d0 + fr, d1 - fr, HEAD, HEAD + .06, "cream")
    slab(d0 + .13, d1 - .13, SKIRT + .06, LINE - .1, "cream", .006)
    q = [(x - s * .016, -(d0 + fr), SILL - .02), (x - s * .016, -(d1 - fr), SILL - .02), (x - s * .016, -(d1 - fr), HEAD), (x - s * .016, -(d0 + fr), HEAD)]
    M.quad(q, "glass"); M.tube((x + s * .03, -(d1 - .05), 1.25), (x + s * .03, -(d1 - .05), 1.6), .011, "brass", 8)
    return M


def shell(M, length, is_motor):
    pts = outline(length); wins = windows(length); L = length
    for s in (1, -1):
        for (ax, ad), (bx, bd) in zip(pts, pts[1:]):
            if ad == bd:  # alın camı ortadan bölünmez
                if s < 0: continue
                if ax: bx = -ax
                else: ax = -bx
            a, b = Vector((ax, -ad)), Vector((bx, -bd)); run = b - a; size = run.length; n = Vector((-run.y, run.x)).normalized()
            if n.dot(Vector((ax + bx, -(ad + bd) + L)) - Vector((0, 0))) < 0 and abs(n.x) > .3: n = -n
            if abs(n.x) <= .3: n = Vector((n.x, 1 if ad < L / 2 else -1)).normalized() if abs(run.y) < .01 else n
            mid = (ad + bd) / 2; end = min(mid, L - mid); holes = []
            front = is_motor and mid < L / 2
            if end < .01: holes = [(.035, size - .035, SILL, HEAD, "glass_front" if front else "glass")]
            elif end < .15: holes = [(.05, size - .04, SILL, HEAD, "glass_wing" if front else "glass")]
            elif end < .4: holes = [(.04, size - .04, SILL, HEAD, "glass_wing" if front else "glass")]
            elif end < LANDING and size > 1:
                off = lambda d: (d - ad) if ad < L / 2 else d - ad
                d0, d1 = DOOR if ad < L / 2 else (L - DOOR[1], L - DOOR[0])
                holes = [(off(d0), off(d1), SOLE, HEAD + .06, None)]
                e0, e1 = (.5 + .06, DOOR[0] - .07) if ad < L / 2 else (L - DOOR[0] + .07, L - .56)
                holes.append((off(e0), off(e1), SILL, HEAD, "glass_wing" if front else "glass"))
            elif size > 3: holes = [(a_ - ad, b_ - ad, SILL, HEAD, "glass") for a_, b_ in wins]
            flip = lambda p: (p[0] * s, p[1])
            panel(M, flip((ax, ad)), flip((bx, bd)), holes, Vector((n.x * s, n.y)))


def dome(M, length, mat, rise, base, grow, is_inside=False):
    """Kemerli çatı: dış hat yukarı çıktıkça içeri çekilir"""
    half = [(x + (grow if x else 0), d - grow if d < length / 2 else d + grow) for x, d in outline(length)]
    ring = half + [(-x, d) for x, d in half[-2:0:-1]]; c = length / 2; n = 9
    def layer(k):
        f = 1 - math.cos(k / n * math.pi / 2); up = math.sin(k / n * math.pi / 2)
        return [Vector((x * (1 - f), -(c + math.copysign(max(0, abs(d - c) - f * 1.25), d - c)), base + rise * up)) for x, d in ring]
    for k in range(n):
        p, q = layer(k), layer(k + 1)
        for i in range(len(p)):
            j = (i + 1) % len(p); f = [p[i], q[i], q[j], p[j]]
            f = [v for u, v in enumerate(f) if (v - f[u - 1]).length > 1e-4]
            if len(f) > 2: M.quad(f if is_inside else f[::-1], mat)


def slats(M, a, b, z, count, half, mat="wood"):
    """Boyuna döşeme çıtaları"""
    for i in range(count): x = -half + (i + .5) * 2 * half / count; M.box((x, -(a + b) / 2, z), (2 * half / count - .012, b - a, .018), mat)


def bench(M, x, d, facing):
    """İki kişilik çıtalı ahşap sıra; facing +1: öne bakar"""
    w = .74
    for i in range(6): M.box((x, -d + facing * (.05 + i * .068), FLOOR + .43), (w, .06, .022), "seat")
    tilt = Matrix.Rotation(facing * .16, 3, "X")
    for i in range(9): M.box((x, -d - facing * (.03 + i * .0085), FLOOR + .50 + i * .058), (w, .02, .052), "seat", tilt)
    for k in (-1, 1): M.box((x + k * (w / 2 - .02), -d - facing * .05, FLOOR + .52), (.035, .045, 1.02), "seat_shell", tilt); M.box((x + k * (w / 2 - .03), -d + facing * .2, FLOOR + .21), (.03, .36, .42), "seat_shell")
    M.tube((x - math.copysign(w / 2 - .06, x), -d - facing * .1, FLOOR + 1.03), (x - math.copysign(w / 2 - .2, x), -d - facing * .1, FLOOR + 1.09), .012, "brass", 8)


def saloon(M, length):
    a, b = LANDING + .06, length - LANDING - .06
    M.quad([(-NARROW, -.45, FLOOR), (NARROW, -.45, FLOOR), (NARROW, -(length - .45), FLOOR), (-NARROW, -(length - .45), FLOOR)], "floor")
    M.quad([(-.45, -.05, FLOOR), (.45, -.05, FLOOR), (NARROW, -.45, FLOOR), (-NARROW, -.45, FLOOR)], "floor"); e = length
    M.quad([(-NARROW, -(e - .45), FLOOR), (NARROW, -(e - .45), FLOOR), (.45, -(e - .05), FLOOR), (-.45, -(e - .05), FLOOR)], "floor")
    slats(M, a, b, FLOOR + .01, 9, .27, "seat_shell")
    for d in (a, b):  # ahşap ara duvar, ortası açık kapı
        for s in (-1, 1):
            M.box((s * .69, -d, FLOOR + .47), (.66, .05, .94), "wood"); M.box((s * .69, -d, 2.68), (.66, .05, .24), "wood")
            for x in (.37, 1.0): M.box((s * x, -d, 1.8), (.06, .05, 1.9), "wood")
            M.quad([(s * .39, -d, 1.8), (s * .98, -d, 1.8), (s * .98, -d, 2.57), (s * .39, -d, 2.57)], "glass")
        M.box((0, -d, 2.72), (.8, .05, .3), "wood")
    n = int((b - a - .7) / BENCH); start = a + ((b - a) - (n - 1) * BENCH) / 2 + .1; seats = []
    for i in range(n + 0):
        d = start + i * BENCH
        for s in (-1, 1): bench(M, s * .65, d, 1); seats += [(s * .47, d - .12), (s * .83, d - .12)]
    for s in (-1, 1):  # tavan kornişi, bagaj rafı, tutamaklar
        M.box((s * .97, -(a + b) / 2, 2.74), (.1, b - a, .13), "wood")
        for k in range(4): M.tube((s * (.62 + k * .09), -a - .1, 2.71 + k * .008), (s * (.62 + k * .09), -b + .1, 2.71 + k * .008), .009, "brass", 6)
        M.box((s * .6, -(a + b) / 2, 2.72), (.03, b - a - .2, .05), "wood")
        M.tube((s * .42, -a, 2.62), (s * .42, -b, 2.62), .012, "brass", 8)
        for i in range(n): d = start + i * BENCH; M.box((s * .42, -d, 2.52), (.012, .03, .2), "seat_shell"); M.tube((s * .42, -d - .06, 2.42), (s * .42, -d + .06, 2.42), .012, "seat", 8)
    for i in range(4):  # ampuller
        d = a + (b - a) * (i + .5) / 4
        M.tube((0, -d, 3.12), (0, -d, 3.04), .06, "brass", 12); M.tube((0, -d, 3.04), (0, -d, 2.96), .042, "ceiling_light", 12)
    return seats


def roof_gear(M, length, is_motor):
    for s in (-1, 1): M.box((s * .46, -length / 2, TOP + .02), (.05, length - 3.2, .05), "wood")
    for i in range(int((length - 3.2) / .5)):
        d = 1.7 + i * .5
        if is_motor: M.box((0, -d, TOP + .05), (1.0, .09, .03), "roof_grey")
    if not is_motor: M.box((0, -length / 2, TOP + .01), (.7, length - 4, .1), "roof_grey"); return
    M.box((0, -2.3, TOP + .16), (.95, 1.0, .2), "roof_grey"); M.box((0, -(length - 2.4), TOP + .14), (.8, .9, .16), "roof_grey")


def pantograph(root, d):
    """Makaslı akım toplayıcı"""
    M = Mesh(); base, top = TOP + .17, 5.5; mid = (base + top) / 2 + .1
    for y in (-.75, .75): M.box((0, y, base - .04), (1.25, .07, .07), "metal")
    for x in (-.55, .55):
        M.box((x, 0, base - .04), (.06, 1.6, .06), "metal")
        for y in (-.75, .75):
            M.tube((x, y, base - .22), (x, y, base - .05), .045, "wood", 10)
            M.tube((x, y * .4, base), (x * .86, y * 1.45, mid), .02, "metal", 6); M.tube((x * .86, y * 1.45, mid), (x * .75, y * .12, top - .05), .015, "metal", 6)
    for y in (-1.09, 1.09): M.tube((-.47, y, mid), (.47, y, mid), .015, "metal", 6); M.tube((-.47, y, mid), (.41, y * .06, top - .05), .009, "metal", 5)
    for y in (-.13, .13): M.tube((-.55, y, top), (.55, y, top), .02, "dark", 6); M.tube((.55, y, top), (.78, y, top - .16), .017, "dark", 6); M.tube((-.55, y, top), (-.78, y, top - .16), .017, "dark", 6)
    ob = M.build("pantograph", root); ob.location = (0, -d, 0)


def truck(name, root, d, base):
    """İki dingilli yürüyen aksam: tekerlekler, yaprak yaylar, dingil kutuları"""
    M = Mesh(); r = .39
    for y in (-base / 2, base / 2):
        for s in (-1, 1):
            M.tube((s * .46, y, r), (s * .57, y, r), r, "metal", 26); M.tube((s * .43, y, r), (s * .46, y, r), r + .028, "metal", 26)
            M.tube((s * .57, y, r), (s * .60, y, r), r * .74, "green_grey", 22); M.box((s * .78, y, r), (.2, .3, .3), "green_grey"); M.tube((s * .88, y, r), (s * .92, y, r), .1, "dark", 14)
            for k in range(5): M.box((s * .8, y, r + .21 + k * .022), (.08, 1.05 - k * .17, .018), "dark")
        M.tube((-.45, y, r), (.45, y, r), .065, "metal", 10)
    for s in (-1, 1):
        M.box((s * .78, 0, r + .02), (.07, base + 1.1, .13), "green_grey")
        for y in (-.55, .0, .55): M.box((s * .8, y, r + .12), (.09, .1, .3), "green_grey")
    M.box((0, 0, .46), (1.0, base - 1.0, .28), "dark")
    ob = M.build(name, root); ob.location = (0, -d, 0)


def chassis(M, length):
    for s in (-1, 1):
        M.box((s * .9, -length / 2, .66), (.07, length - 4.3, .1), "green_grey")
        for d0, d1 in (DOOR, (length - DOOR[1], length - DOOR[0])):  # basamaklar
            c = -(d0 + d1) / 2; M.box((s * .92, c, .42), (.3, d1 - d0 + .04, .035), "wood")
            for y in (d0, d1): M.box((s * 1.02, -y, .52), (.05, .03, .24), "green_grey")
    for d, k in ((0, 1), (length, -1)):
        M.box((0, -d - k * .42, .66), (1.5, .5, .1), "green_grey")
        M.box((0, -d + k * .0, .62), (1.15, .1, .12), "green_grey"); M.tube((0, -d + k * .02, .55), (0, -d + k * .22, .55), .05, "dark", 12); M.tube((0, -d + k * .2, .55), (0, -d + k * .26, .55), .11, "key_white", 18)


def face(M, d, k, is_motor):
    """Ön ya da arka yüzdeki lambalar ve demirler. k = +1 ön"""
    y = -d + k * .0
    if is_motor:
        c = (0, y, 1.2); M.tube(c, (0, y + k * .1, 1.2), .15, "metal", 24); M.tube((0, y + k * .1, 1.2), (0, y + k * .115, 1.2), .125, "lamp_head" if k > 0 else "glass", 24)
        for s in (-1, 1): pts = [(s * .1, y + k * .02, 1.62), (s * .1, y + k * .16, 1.6), (s * .13, y + k * .17, 1.42), (s * .19, y + k * .1, 1.2)]; [M.tube(a, b, .011, "metal", 8) for a, b in zip(pts, pts[1:])]
    for s in (-1, 1):
        q = Vector((s * .63, -d - k * .1, 1.05)); n = Vector((s * .47, k * .88, 0)).normalized()
        M.tube(q, q + n * .05, .07, "metal", 18); M.tube(q + n * .05, q + n * .062, .055, "lamp_tail", 18)
        M.box(Vector((s * .63, -d - k * .1, 2.74)) + n * .02, (.17, .03, .13), "key_white", Matrix.Rotation(-s * k * .49, 3, "Z"))
    M.box((0, y - k * .005, 2.735), (.84, .06, .2), "cream")


def text(root, body, size, at, turn, mat="dark"):
    curve = bpy.data.curves.new("text", "FONT"); curve.body, curve.size, curve.align_x, curve.offset, curve.resolution_u = body, size, "CENTER", .003, 2
    ob = bpy.data.objects.new("text", curve); bpy.context.collection.objects.link(ob)
    mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    mesh.materials.clear(); mesh.materials.append(material(mat)); lay = mesh.uv_layers[0] if mesh.uv_layers else mesh.uv_layers.new(name="UVMap")
    for l in lay.data: l.uv = (.1, .1)
    done = bpy.data.objects.new("text", mesh); bpy.context.collection.objects.link(done); done.parent = root; done.location = at; done.rotation_euler = (math.pi / 2, 0, turn)


def stand(root):
    """Sürücü yeri: solda kumanda dolabı ve kolu, sağda el freni, ortada göstergeler, tabure"""
    M = Mesh(True); x, y = -.36, -.42
    M.tube((x, y, FLOOR), (x, y, FLOOR + .92), .155, "cab_dark", 24); M.box((x, y + .1, FLOOR + .5), (.3, .16, .84), "cab_dark"); M.tube((x, y, FLOOR + .92), (x, y, FLOOR + .96), .175, "brass", 28)
    for i in range(9): t = -2.2 + i * .36; M.box((x + math.sin(t) * .14, y + math.cos(t) * .14, FLOOR + .965), (.014, .035, .006), "cab_dark", Matrix.Rotation(-t, 3, "Z"))
    x2 = .42; M.tube((x2, y, FLOOR), (x2, y, FLOOR + .9), .045, "cab_dark", 14); M.tube((x2, y, FLOOR + .9), (x2, y, FLOOR + .98), .07, "brass", 18)
    M.tube((x2, y, FLOOR + .97), (x2 - .1, y - .2, FLOOR + 1.0), .016, "metal", 8); M.tube((x2 - .1, y - .2, FLOOR + .99), (x2 - .1, y - .2, FLOOR + 1.14), .021, "wood", 12)
    M.box((0, -.13, SILL - .05), (1.05, .14, .035), "wood")
    M.tube((0, -.17, SILL + .06), (0, -.19, SILL + .06), .108, "brass", 32); M.tube((.23, -.17, SILL + .04), (.23, -.185, SILL + .04), .066, "brass", 24); M.tube((.23, -.185, SILL + .04), (.23, -.188, SILL + .04), .056, "key_white", 24); M.box((.23, -.19, SILL + .055), (.004, .003, .045), "cab_dark", Matrix.Rotation(.5, 3, "Y"))
    M.tube((0, -1.18, FLOOR), (0, -1.18, FLOOR + .62), .03, "cab_dark", 10); M.tube((0, -1.18, FLOOR + .62), (0, -1.18, FLOOR + .66), .17, "wood", 24); M.tube((0, -1.18, FLOOR), (0, -1.18, FLOOR + .02), .16, "cab_dark", 20)
    M.tube((-.55, -.3, 2.66), (.55, -.3, 2.66), .01, "brass", 8); M.tube((.3, -.3, 2.66), (.3, -.3, 2.5), .004, "cab_dark", 5); M.tube((.3, -.3, 2.5), (.3, -.3, 2.44), .016, "wood", 10)  # çan ipi
    M.build("desk", root)
    K = Mesh(); z = FLOOR + 1.0; K.tube((x, y, z - .06), (x, y, z + .02), .03, "brass", 14); K.box((x + .09, y - .08, z), (.25, .035, .022), "brass", Matrix.Rotation(-.73, 3, "Z")); K.tube((x + .18, y - .16, z), (x + .18, y - .16, z + .12), .021, "wood", 12)
    K.build("lever", root, (x, y, z))
    G = Mesh(); material("screen0", ((.01, .01, .012), .4, 0)); c = Vector((0, -.192, SILL + .06)); bt.cab12.disc(G, c, Matrix.Identity(3), .1, "screen0", lambda u, v: (.5 + u * .27, .452 + v * .48)); G.build("screen0", root, c)


def car(index, front, length, is_motor, layout):
    root = bpy.data.objects.new(f"mod{index}", None); bpy.context.collection.objects.link(root); L = length
    M = Mesh(); shell(M, L, is_motor); dome(M, L, "roof_grey", TOP - EAVE, EAVE, .035); M.build(f"body{index}", root, smooth=28)
    M = Mesh(); dome(M, L, "inner", TOP - EAVE - .06, EAVE - .02, -.05, True); seats = saloon(M, L)
    for d in (DOOR, (L - DOOR[1], L - DOOR[0])):
        left = leaf(*d, -1); base = len(M.v); M.v += left.v; M.f += [tuple(i + base for i in f) for f in left.f]; M.m += left.m
    M.build(f"inner{index}", root)
    M = Mesh(); roof_gear(M, L, is_motor); chassis(M, L); face(M, 0, 1, is_motor); face(M, L, -1, is_motor); M.build(f"gear{index}", root)
    for at in (DOOR, (L - DOOR[1], L - DOOR[0])):
        k = len(layout["doors"]); leaf(*at, 1).build(f"door{k}_f", root); layout["doors"].append(dict(module=index, y=round(front + sum(at) / 2, 3), w=round(at[1] - at[0], 3)))
    truck(f"bogie{index}", root, L / 2, 3.0 if is_motor else 2.8); number = "57" if is_motor else str(131 + index)
    text(root, number, .15, (.63, -.1 + .012, 1.36), math.pi + .49, "dark"); text(root, number, .11, (SIDE + .012, -L / 2, 1.0), math.pi / 2); text(root, number, .11, (-SIDE - .012, -L / 2, 1.0), -math.pi / 2)
    if is_motor:
        pantograph(root, L * .52); stand(root); plane("dest_front", root, (0, .034, 2.735), .78, .15, Matrix.Rotation(math.pi, 3, "Z"), "dest")
    for ch in root.children: ch.location.y += L / 2
    layout["modules"].append(dict(front=front, rear=front + L, pantograph=is_motor)); layout["bogies"].append(front + L / 2)
    layout["seats"] += [[index, round(x, 3), round(front + d, 3)] for x, d in seats]


def build(name, trailers):
    """Motorlu vagon ve arkasına bağlanan römorklar"""
    bpy.ops.wm.read_factory_settings(use_empty=True); material("seat", ((.33, .125, .042), .4, 0)); material("seat_shell", ((.2, .07, .024), .45, 0))
    whole = LONG + trailers * (GAP + TRAILER)
    layout = dict(modules=[], bogies=[], eye=[0, 2.28, .98], length=whole, floor=FLOOR, cabEnd=LANDING, sit=3.65, sitX=0, doors=[], seats=[])
    car(0, 0, LONG, True, layout)
    for i in range(trailers):
        car(i + 1, LONG + GAP + i * (TRAILER + GAP), TRAILER, False, layout)
        M = Mesh(); M.tube((0, -GAP / 2 - .1, .55), (0, GAP / 2 + .1, .55), .035, "dark", 10); [M.tube((s * .3, -GAP / 2, .7), (s * .3, GAP / 2, .7), .016, "rubber", 8) for s in (-1, 1)]; M.build(f"bellow{i}")
    out = bt.ROOT / "models" / f"{name}.glb"; bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=True)
    print("YAZILDI", out.name, out.stat().st_size // 1024, "KB", sum(len(m.polygons) for m in bpy.data.meshes), "yüz")
    if bt.render_dir: bt.preview(name, dict(modules=[(m["front"], m["rear"]) for m in layout["modules"]], length=whole, eye=(0, .98, 2.28)))
    return layout


if __name__ == "__main__": bt.save({name: build(name, trailers) for name, trailers in SETS.items()})
