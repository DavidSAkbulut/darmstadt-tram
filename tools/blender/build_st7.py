"""blender -b -P tools/blender/build_st7.py -- KAYNAK.glb [--render KLASÖR]
ST7 (DWM, 1961): iki gövdeli, körüklü, altı dingilli araç: models/ST7.glb. Gövde sacı, kapılar ve yürüyen aksam "Tatra t3 tram" modelinden
(Randonavt, CC BY 4.0) alınır, ikiye kesilir; boya, farlar, körük, orta kapılar ve numara Wagen 25 ile 31'in fotoğraflarına göredir.
Ölçüler: de.wikipedia.org, HEAG-Baureihe ST7. Kaynak metrenin iki katı ölçeğindedir, burnu +y yönünde, rayı z = 3.01'dedir."""
import math, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
import build_w57 as w57
from build_trams import Mesh, material, plane
import build_trams as bt

SOURCE = sys.argv[sys.argv.index("--") + 1]
NAME, NUMBER, WHOLE, GAP = "ST7", "31", 19.935, .595
FRONT, RAIL, SCALE, LONG = 14.07, 3.01, .5, 14.07
FLOOR, WIRE, ROOF, GAUGE = .94, 5.5, 3.08, .66  # GAUGE: tekerlekler 1 m hat açıklığına daraltılır
SKIRT, SILL, HEAD, EAVE = .84, 1.72, 2.58, 2.82
PART = (WHOLE - GAP) / 2  # bir gövdenin boyu
MIDDLE = ((8.3, 9.55, 7.85, 9.7), (4.52, 5.77, 4.3, 6.24))  # körük yanındaki kapılar: kapı başı ve sonu, boşaltılan yolcu yeri
TRUCKS = {1: 6.415, 2: -6.385}
STAND = -.16  # sürücü yeri eğik burnun arkasında başlar
KEEP = ("base_frame", "body_", "cart_", "frontdoor", "reardoor", "interior_Material", "interior_metal", "pantograph_Material", "wheel_pair", "windows_")
DROP = tuple("body_orange body_Material.072 body_Material.079 interior_Material.027 interior_Material.028 interior_Material.055 interior_Material.068 interior_Material.069 interior_Material.071 interior_Material.081 interior_Material.090 pantograph_Material.051".split())
THIN = {"interior_metal": .05, "wheel": .12, "cart": .16, "pantograph": .3, "interior_Material.054": .4, "interior_Material_0": .4, "interior_Material.066": .45, "windows_Material.086": .15, "windows_Material.083": .5, "body_overhead": .4}
# Parçanın adının başı -> malzeme; sıra önemlidir
SKIN = (("body_base", "white"), ("body_metal_overlay", "white"), ("body_grid_frame", "blue"), ("body_lights_0", "glass"), ("body_lights_frames", "metal"), ("body_Material.078", "lamp_tail"), ("body_overhead", "blue"), ("body_ventelation", "blue"),
        ("body_", "dark"), ("base_frame", "dark"), ("cart", "dark"), ("wheel_pair_1_Material.003", "metal"), ("wheel", "metal"), ("interior_Material.054", "seat"), ("interior_Material.056", "floor"), ("interior_Material.063", "ceiling_light"),
        ("interior_Material.064", "dark"), ("interior_Material.065", "pole"), ("interior_Material.066", "inner"), ("interior_Material.067", "inner"), ("interior_Material.070", "glass"), ("interior_Material_0", "inner"), ("interior_metal", "pole"), ("pantograph_Material.026", "dark"), ("pantograph", "metal"),
        ("windows_Material.085", "glass"), ("windows_Material.084", "orange"), ("windows", "dark"), ("frontdoor", "door"), ("reardoor", "door"))
DOOR_SKIN = {".091": "white", ".092": "dark", ".094": "glass", ".096": "white"}


def paint(z): return "blue" if z < SKIRT else "white" if z < SILL else "orange" if z < HEAD else "white" if z < EAVE else "blue"


def skin(name):
    kind = next(m for k, m in SKIN if name.startswith(k))
    return next(m for k, m in DOOR_SKIN.items() if k in name) if kind == "door" else kind


def is_ear(c): return abs(c.x) > 1.29 or abs(c.x) > .8 and c.z < 2.5 and abs(c.y + LONG / 2) > LONG / 2 - 1  # yana sarkan ayna kolları


def is_old_lamp(c): return c.z < 1.6 and c.y > -.5 and abs(c.x) < 1  # kaynağın iki farı kapanır


def to_tram(p, narrow=1): return Vector((p.x * SCALE * narrow, (p.y - FRONT) * SCALE, (p.z - RAIL) * SCALE))


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True); material("seat", ((.05, .08, .2), .7, 0)); material("seat_shell", ((.1, .1, .11), .5, 0)); bpy.ops.import_scene.gltf(filepath=SOURCE); bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == "MESH"]; place = {o.name: o.matrix_world.copy() for o in obs}
    for ob in obs:
        if not ob.name.startswith(KEEP) or ob.name.startswith(DROP): bpy.data.objects.remove(ob); continue
        world, name = place[ob.name], ob.name; ob.data = ob.data.copy(); ob.parent = None; ob.matrix_world = Matrix()
        is_truck = name.startswith(("wheel", "cart")) and ".021" not in name and ".022" not in name
        for v in ob.data.vertices: v.co = to_tram(world @ v.co, GAUGE if is_truck else 1)
        if name.startswith("pantograph"):
            k = (WIRE - ROOF) / ((13.51 - RAIL) * SCALE - ROOF)
            for v in ob.data.vertices: v.co.z = ROOF + (v.co.z - ROOF) * k
        ob.data.materials.clear(); ob.data.materials.append(material(skin(name)))
        ratio = next((r for k, r in THIN.items() if name.startswith(k)), 1); flip = world.determinant() < 0
        bm = bmesh.new(); bm.from_mesh(ob.data)
        if flip: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        if name.startswith("body_metal_overlay"): bmesh.ops.delete(bm, geom=[f for f in bm.faces if is_ear(f.calc_center_median())], context="FACES")
        if ratio < 1: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0006)
        bm.to_mesh(ob.data); bm.free()
        if ratio < 1: ob.modifiers.new("d", "DECIMATE").ratio = ratio


def assign(ob, choose):
    """choose(yüz) -> malzeme adı"""
    slots = {m.name: i for i, m in enumerate(ob.data.materials)}
    for f in ob.data.polygons:
        name = choose(f)
        if name not in slots: slots[name] = len(ob.data.materials); ob.data.materials.append(material(name))
        f.material_index = slots[name]


def coat():
    """Mavi etek, beyaz gövde, pencere kuşağında turuncu, beyaz saçak, mavi çatı; içi açık renk kaplama"""
    M = Mesh()
    for ob in [o for o in bpy.data.objects if o.type == "MESH" and (o.name.startswith(("body_base", "body_metal_overlay")) or "door" in o.name and (".091" in o.name or ".096" in o.name))]:
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for z in (SKIRT, SILL, HEAD, EAVE): bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, z), plane_no=(0, 0, 1), dist=.0005)
        bm.to_mesh(ob.data); bm.normal_update()
        for f in bm.faces if ob.name.startswith("body_base") else ():  # iç kaplama: dış sacın birkaç santim içeride, içe bakan eşi
            if FLOOR - .1 < f.calc_center_median().z < EAVE and abs(f.normal.z) < .7: M.quad([v.co - f.normal * .045 for v in f.verts][::-1], "inner")
        bm.free(); assign(ob, lambda f: paint(f.center.z))
    M.build("lining"); assign(bpy.data.objects["body_lights_frames_0"], lambda f: "white" if is_old_lamp(f.center) else "metal")
    assign(bpy.data.objects["body_grid_frame_0"], lambda f: "white" if is_old_lamp(f.center) and f.center.z > .95 else "blue")
    for name in ("windows_Material.085_0", "body_lights_0"):
        ob = bpy.data.objects[name]
        if name.startswith("windows"): assign(ob, lambda f: "glass" if f.center.y < -1.0 else "glass_front" if abs(f.normal.y) > .55 else "glass_wing")
        else: assign(ob, lambda f: "lamp_tail" if f.center.z < 1.6 and f.center.y < .6 - LONG else "white" if is_old_lamp(f.center) else "glass")


def gather(name, picks, origin=(0, 0, 0)):
    """Parçaları tek ağda toplar; origin menteşe ya da dönme noktasıdır"""
    obs = [o for o in bpy.data.objects if o.type == "MESH" and not o.get("done") and o.name.startswith(picks)]
    if not obs: raise RuntimeError(f"{name}: parça yok")
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target="MESH")
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; me = ob.data; me.name = name; me.transform(Matrix.Translation(-Vector(origin)))
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    layer = me.uv_layers.new(name="UVMap")  # metre ölçekli kutu izdüşümü, öteki araçlardaki gibi
    for p in me.polygons:
        n = [abs(x) for x in p.normal]; a, b = ((1, 2), (0, 2), (0, 1))[n.index(max(n))]
        for l in p.loop_indices: v = me.vertices[me.loops[l].vertex_index].co; layer.data[l].uv = (v[a] / 3, v[b] / 3)
    bpy.data.objects.remove(ob); return me, Vector(origin)


def ends(prefix):
    pts = [v.co for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(prefix) for v in o.data.vertices]
    a, b = max(pts, key=lambda p: p.y), min(pts, key=lambda p: p.y); return (a.x, a.y), (b.x, b.y)


def doors():
    """Katlanan kapılar: dıştaki kanat kasaya, içteki dıştakine menteşeli"""
    out = []
    for prefix in ("frontdoor_part_", "reardoor_part"):
        order = sorted((f"{prefix}{n}" for n in range(1, 5)), key=lambda n: -ends(n)[0][1]); y0, y1 = ends(order[0])[0][1], ends(order[3])[1][1]; leaves = []
        for k, outer, inner, side in (("f", order[0], order[1], 0), ("r", order[3], order[2], 1)):
            hinge, joint = ends(outer)[side], ends(inner)[side]; leaves.append((k, gather("leaf", (outer,), (*hinge, 0)), gather("leaf_b", (inner,), (*joint, 0))))
        out.append((leaves, -(y0 + y1) / 2, y0 - y1))
    return out


def seats():
    """Minderlerden oturma yerleri; geniş minder iki kişiliktir"""
    bm = bmesh.new(); bm.from_mesh(bpy.data.objects["interior_Material.054_0"].data); seen, out = set(), []
    for v in bm.verts:
        if v in seen: continue
        part, stack = [], [v]
        while stack:
            q = stack.pop()
            if q in seen: continue
            seen.add(q); part.append(q.co.copy()); stack += [e.other_vert(q) for e in q.link_edges]
        lo, hi = (Vector(f(p[i] for p in part) for i in range(3)) for f in (min, max))
        if hi.z > 1.42 or hi.x - lo.x < .3: continue
        c = (lo + hi) / 2; out += [(x, -c.y) for x in ((c.x - .2, c.x + .2) if hi.x - lo.x > .6 else (c.x,))]
    bm.free(); return out


def put(name, part, parent, at=None):
    me, origin = part; ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.parent = parent; ob.location = origin if at is None else at; ob["done"] = True; return ob


def driver(root):
    """Sürücü yeri, ortada tek dikdörtgen far ve çatıdaki hat numarası kutusu"""
    before = set(bpy.data.objects); w57.stand(root)
    for o in set(bpy.data.objects) - before:
        o.location.y += STAND
        for i, m in enumerate(o.data.materials): o.data.materials[i] = material({"wood": "cab_dark", "brass": "metal"}.get(m.name, m.name))
    M = Mesh()
    z = 1.16; y = nose_at(z)
    M.box((0, y, z), (.36, .1, .26), "metal"); M.box((0, y + .045, z), (.29, .03, .19), "lamp_head")
    top = NOSE.ray_cast(Vector((0, -.62, 5)), Vector((0, 0, -1)))[0].z
    M.box((0, -.82, top + .05), (.44, .4, .42), "metal"); M.box((0, -.615, top + .07), (.36, .02, .32), "white"); M.build("front", root)  # hat kutusu ışıksız: gece ikinci far gibi görünmesin


def number(root):
    """Alındaki araç numarası, burnun eğimine yatırılır"""
    at, face, _, _ = NOSE.ray_cast(Vector((.42, 3, 1.16)), Vector((0, -1, 0))); w57.text(root, NUMBER, .2, at + face * .035 - Vector((0, 0, .07)), math.pi - math.atan2(face.x, face.y), "blue")


def nose_at(z): return NOSE.ray_cast(Vector((0, 3, z)), Vector((0, -1, 0)))[0].y


def board(root, mat):
    """Alındaki tabela yuvası: motorlu vagonda yazı, römorkta krem levha"""
    y0, y1, z0, z1 = ((v - r) / 2 for v, r in ((13.36, FRONT), (13.25, FRONT), (8.37, RAIL), (8.71, RAIL)))
    M = Mesh(); material("dest", ((.6, .6, .56), .4, 0)); M.quad([(.52, y0, z0), (-.52, y0, z0), (-.52, y1, z1), (.52, y1, z1)], mat, [(0, 0), (1, 0), (1, 1), (0, 1)]); M.build("dest_front", root)


def clear(bm, lo, hi):
    """Kutunun içinde kalan yüzleri keser atar"""
    for i in range(3):
        for v in (lo[i], hi[i]): bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=[v if k == i else 0 for k in range(3)], plane_no=[float(k == i) for k in range(3)], dist=.0005)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(lo[i] < f.calc_center_median()[i] < hi[i] for i in range(3))], context="FACES")


def section(whole, start, end, door):
    """Gövdenin start-end arası; körük yanına kapı boşluğu açılır"""
    me = whole.copy(); bm = bmesh.new(); bm.from_mesh(me); d0, d1, c0, c1 = door
    for y, n in ((-start, 1), (-end, -1)): bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, y, 0), plane_no=(0, n, 0), clear_outer=True, dist=.0005)
    clear(bm, (.2, -c1, .97), (1.12, -c0, 2.2)); clear(bm, (.99, -d1, .3), (1.6, -d0, HEAD + .02)); clear(bm, (.74, -d1, .3), (1.6, -d0, .96))
    bm.to_mesh(me); bm.free(); return me


def middle_door(root, n, y0, y1):
    """Düz duvardaki dört kanatlı katlanır kapı, basamağı ve çerçevesi"""
    M = Mesh(); mid = -(y0 + y1) / 2; w = y1 - y0
    for y in (-y0 + .02, -y1 - .02): M.box((1.2, y, (HEAD + .4) / 2 + .02), (.13, .05, HEAD - .36), "dark")
    M.box((1.2, mid, HEAD + .02), (.13, w, .05), "dark"); M.box((.95, mid, .42), (.46, w, .05), "floor"); M.box((.9, mid, .68), (.32, w, .04), "floor")
    M.box((.74, mid, .8), (.02, w, .3), "dark"); M.box((1.0, mid, .55), (.02, w, .24), "dark"); M.build(f"step{n}", root)
    size = w / 4
    def leaf(name, parent, at, a, b):
        L = Mesh(); lo, hi = min(a, b) + .006, max(a, b) - .006; q = (lo + hi) / 2
        for z0, z1 in ((.4, SKIRT), (SKIRT, .96), (2.46, HEAD)): L.box((0, q, (z0 + z1) / 2), (.03, hi - lo, z1 - z0), paint((z0 + z1) / 2))
        for y in (lo + .02, hi - .02):
            for z0, z1 in ((.96, SILL), (SILL, 2.46)): L.box((0, y, (z0 + z1) / 2), (.03, .04, z1 - z0), paint((z0 + z1) / 2))
        L.quad([(.002, lo + .04, .96), (.002, hi - .04, .96), (.002, hi - .04, 2.46), (.002, lo + .04, 2.46)], "glass"); ob = L.build(name, parent); ob.location = at; return ob
    for k, y, s in (("f", -y0, -1), ("r", -y1, 1)): leaf(f"door{n}_{k}b", leaf(f"door{n}_{k}", root, (1.21, y, 0), 0, s * size), (0, s * size, 0), 0, s * size)


def joint():
    """Körük: kıvrımlı dış perde ve geçiş sacı"""
    M = Mesh(); folds = 10; rim = lambda w, z: [(-w, .62), (-w, z - .25), (-w + .3, z), (w - .3, z), (w, z - .25), (w, .62)]
    at = lambda i: (GAP / 2 - GAP * i / folds, rim(1.17 if i % 2 else 1.09, 2.98 if i % 2 else 2.9))
    for i in range(folds):
        (a, p), (b, q) = at(i), at(i + 1)
        for j in range(5):
            f = [(p[j][0], a, p[j][1]), (p[j + 1][0], a, p[j + 1][1]), (q[j + 1][0], b, q[j + 1][1]), (q[j][0], b, q[j][1])]; M.quad(f, "rubber"); M.quad([(x * .97, y, z - .03) for x, y, z in f[::-1]], "bellow_in")
    M.box((0, 0, FLOOR - .02), (1.7, GAP + .1, .04), "metal"); M.build("bellow0")


def portal(root, y):
    """Kesilen gövdenin ucundaki çerçeve"""
    M = Mesh()
    for s in (-1, 1): M.box((s * 1.12, y, 1.6), (.26, .06, 2.0), "inner"); M.box((s * .95, y, 2.75), (.5, .06, .34), "inner")
    M.box((0, y, 2.9), (1.7, .06, .3), "inner"); M.box((0, y, .72), (2.2, .06, .4), "dark"); M.build("portal", root)


def main():
    global NOSE
    from mathutils.bvhtree import BVHTree
    load(); places = seats(); shape = bpy.data.objects["body_base_colour_0"].data; NOSE = BVHTree.FromPolygons([v.co.copy() for v in shape.vertices], [tuple(p.vertices) for p in shape.polygons]); coat()
    leaves = doors(); trucks = [gather(f"truck{i}", (f"cart_{i}_Material.019", f"cart_{i}_Material.020", *(f"wheel_pair_{k}_" for k in ((1, 2) if i == 1 else (3, 4)))), (0, (y - FRONT) * SCALE, 0)) for i, y in TRUCKS.items()]
    pole = gather("pantograph", ("pantograph",)); body = gather("body", ("",))[0]
    for o in [o for o in bpy.data.objects]: bpy.data.objects.remove(o)
    layout = dict(modules=[], bogies=[], eye=[0, 2.28, 1.12], length=WHOLE, floor=FLOOR, cabEnd=1.7, sit=4.6, sitX=0, doors=[], seats=[])
    def add_door(i, at, w): layout["doors"].append(dict(module=i, y=round(at, 3), w=round(w, 3))); return len(layout["doors"]) - 1
    for i in range(2):
        start = LONG - PART if i else 0; front = i * (PART + GAP); shift = front - start; end = start + PART; d0, d1, c0, c1 = MIDDLE[i]
        root = bpy.data.objects.new(f"mod{i}", None); bpy.context.collection.objects.link(root); put(f"body{i}", (section(body, start, end, MIDDLE[i]), Vector()), root)
        pair, y, w = leaves[i]; n = add_door(i, y + shift, w)
        for k, outer, inner in pair: put(f"door{n}_{k}b", inner, put(f"door{n}_{k}", outer, root), inner[1] - outer[1])
        n = add_door(i, (d0 + d1) / 2 + shift, d1 - d0); middle_door(root, n, d0, d1); portal(root, -start - .03 if i else -end + .03)
        for part, at in ((trucks[i], trucks[i][1]), *(((trucks[0], Vector((0, -start + GAP / 2, 0))),) if i else ())): put(f"bogie{len(layout['bogies'])}", part, root, at); layout["bogies"].append(round(shift - at.y, 3))
        for s in (-1, 1): w57.text(root, NUMBER, .16, (s * 1.283, -(start + end) / 2, 1.3), s * math.pi / 2, "blue")
        if not i: board(root, "dest"); put("pantograph0", pole, root); driver(root); number(root)
        for ch in root.children: ch.location.y += (start + end) / 2
        layout["modules"].append(dict(front=round(front, 3), rear=round(front + PART, 3), pantograph=not i)); layout["seats"] += [[i, round(x, 3), round(d + shift, 3)] for x, d in places if start + .3 < d < end - .3 and not (x > 0 and c0 < d < c1)]
    joint(); out = bt.ROOT / "models" / f"{NAME}.glb"; bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=False, export_animations=False)
    print("YAZILDI", out.stat().st_size // 1024, "KB", len(layout["seats"]), "koltuk", layout["bogies"], layout["doors"])
    bt.save({NAME: layout})
    if bt.render_dir: bt.preview(NAME, dict(modules=[(m["front"], m["rear"]) for m in layout["modules"]], length=WHOLE, eye=(0, 1.12, 2.28)))


main()
