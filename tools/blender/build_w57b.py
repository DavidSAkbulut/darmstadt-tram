"""blender -b -P tools/blender/build_w57b.py -- KAYNAK.glb [--render KLASÖR]
İki römorklu Triebwagen 57: models/W57B.glb. Gövde, kapılar ve yürüyen aksam "Tatra t3 tram" modelinden (Randonavt, CC BY 4.0) alınır;
boya, tabela, far, numara, sürücü yeri ve ahşap iç mekân fotoğraflardaki 57'ye göre değiştirilir.
Kaynak metrenin iki katı ölçeğindedir, burnu +y yönünde, rayı z = 3.01'dedir."""
import math, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
import build_w57 as w57
from build_trams import Mesh, material, plane
import build_trams as bt

SOURCE = sys.argv[sys.argv.index("--") + 1]
NAME, TRAILERS, GAP = "W57B", 2, 1.0
FRONT, RAIL, SCALE, LONG = 14.07, 3.01, .5, 14.07
FLOOR, WIRE, ROOF, GAUGE = .94, 5.5, 3.08, .66  # GAUGE: tekerlekler 1 m hat açıklığına daraltılır
SKIRT, LINE, SILL, EAVE = .93, 1.60, 1.635, 2.76
TRUCKS = {1: 6.415, 2: -6.385}
STAND = -.16  # sürücü yeri eğik burnun arkasında başlar
KEEP = ("base_frame", "body_", "cart_", "frontdoor", "reardoor", "interior_Material", "interior_metal", "pantograph_Material", "wheel_pair", "windows_")
DROP = tuple("body_orange body_Material.072 body_Material.079 interior_Material.027 interior_Material.028 interior_Material.055 interior_Material.068 interior_Material.069 interior_Material.071 interior_Material.081 interior_Material.090 pantograph_Material.051".split())
THIN = {"interior_metal": .05, "wheel": .12, "cart": .16, "pantograph": .3, "interior_Material.054": .4, "interior_Material_0": .4, "interior_Material.066": .45, "windows_Material.086": .15, "windows_Material.083": .5, "body_overhead": .4}
# Parçanın adının başı -> malzeme; sıra önemlidir
SKIN = (("body_base", "cream"), ("body_metal_overlay", "cream"), ("body_grid_frame", "green_grey"), ("body_lights_0", "glass"), ("body_lights_frames", "metal"), ("body_Material.078", "lamp_tail"), ("body_overhead", "roof_grey"), ("body_ventelation", "roof_grey"),
        ("body_", "dark"), ("base_frame", "green_grey"), ("cart", "green_grey"), ("wheel_pair_1_Material.003", "metal"), ("wheel", "metal"), ("interior_Material.054", "seat"), ("interior_Material.056", "floor"), ("interior_Material.063", "ceiling_light"),
        ("interior_Material.064", "dark"), ("interior_Material.065", "brass"), ("interior_Material.066", "wood"), ("interior_Material.067", "wood"), ("interior_Material.070", "glass"), ("interior_Material_0", "inner"), ("interior_metal", "brass"), ("pantograph_Material.026", "wood"), ("pantograph", "metal"),
        ("windows_Material.085", "glass"), ("windows_Material.084", "cream"), ("windows", "wood"), ("frontdoor", "door"), ("reardoor", "door"))
DOOR_SKIN = {".091": "cream", ".092": "wood", ".094": "glass", ".096": "cream"}


def skin(name):
    kind = next(m for k, m in SKIN if name.startswith(k))
    return next(m for k, m in DOOR_SKIN.items() if k in name) if kind == "door" else kind


def to_tram(p, narrow=1): return Vector((p.x * SCALE * narrow, (p.y - FRONT) * SCALE, (p.z - RAIL) * SCALE))


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True); material("seat", ((.33, .125, .042), .4, 0)); material("seat_shell", ((.2, .07, .024), .45, 0)); bpy.ops.import_scene.gltf(filepath=SOURCE); bpy.context.view_layer.update()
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
        if name.startswith("body_metal_overlay"): bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) > 1.29], context="FACES")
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
    """57'nin boyası: koyu gri çatı, krem gövde, pencere altında kırmızı şerit, gri-yeşil etek; içi ahşap kaplama"""
    ob = bpy.data.objects["body_base_colour_0"]; bm = bmesh.new(); bm.from_mesh(ob.data)
    for z in (SKIRT, LINE, SILL, EAVE): bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, z), plane_no=(0, 0, 1), dist=.0005)
    bm.to_mesh(ob.data); bm.normal_update()
    M = Mesh()
    for f in bm.faces:  # iç kaplama: dış sacın birkaç santim içeride, içe bakan eşi
        c = f.calc_center_median()
        if FLOOR - .1 < c.z < EAVE and abs(f.normal.z) < .7: M.quad([v.co - f.normal * .045 for v in f.verts][::-1], "wood")
    bm.free(); assign(ob, lambda f: "green_grey" if f.center.z < SKIRT else "red_line" if LINE < f.center.z < SILL else "cream" if f.center.z < EAVE else "roof_grey"); M.build("lining")
    for name in ("windows_Material.085_0", "body_lights_0"):
        ob = bpy.data.objects[name]
        if name.startswith("windows"): assign(ob, lambda f: "glass" if f.center.y < -1.0 else "glass_front" if abs(f.normal.y) > .55 else "glass_wing")
        else: assign(ob, lambda f: "lamp_tail" if f.center.z < 1.6 and abs(f.center.y + LONG / 2) > LONG / 2 - .6 else "glass")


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
    """Motorlu vagonun burnu: tabela, büyük far ve eski usul sürücü yeri"""
    before = set(bpy.data.objects); w57.stand(root)
    for o in set(bpy.data.objects) - before: o.location.y += STAND
    M = Mesh(); z = 1.27; y = nose_at(z)
    M.tube((0, y - .03, z), (0, y + .1, z), .16, "metal", 26); M.tube((0, y + .1, z), (0, y + .115, z), .133, "lamp_head", 26)
    for s in (-1, 1): a = [(s * .1, nose_at(1.56), 1.56), (s * .1, y + .15, 1.54), (s * .14, y + .16, 1.42), (s * .2, y + .1, z)]; [M.tube(p, q, .011, "metal", 8) for p, q in zip(a, a[1:])]
    M.build("front", root)


def nose_at(z): return NOSE.ray_cast(Vector((0, 3, z)), Vector((0, -1, 0)))[0].y


def board(root, mat):
    """Alındaki tabela yuvası: motorlu vagonda yazı, römorkta krem levha"""
    y0, y1, z0, z1 = ((v - r) / 2 for v, r in ((13.36, FRONT), (13.25, FRONT), (8.37, RAIL), (8.71, RAIL)))
    M = Mesh(); material("dest", ((.6, .6, .56), .4, 0)); M.quad([(.52, y0, z0), (-.52, y0, z0), (-.52, y1, z1), (.52, y1, z1)], mat, [(0, 0), (1, 0), (1, 1), (0, 1)]); M.build("dest_front", root)


def main():
    global NOSE
    from mathutils.bvhtree import BVHTree
    load(); places = seats(); shape = bpy.data.objects["body_base_colour_0"].data; NOSE = BVHTree.FromPolygons([v.co.copy() for v in shape.vertices], [tuple(p.vertices) for p in shape.polygons]); coat()
    leaves = doors(); trucks = [gather(f"truck{i}", (f"cart_{i}_Material.019", f"cart_{i}_Material.020", *(f"wheel_pair_{k}_" for k in ((1, 2) if i == 1 else (3, 4)))), (0, (y - FRONT) * SCALE, 0)) for i, y in TRUCKS.items()]
    pole = gather("pantograph", ("pantograph",)); body = gather("body", ("",))
    for o in [o for o in bpy.data.objects]: bpy.data.objects.remove(o)
    whole = LONG * (1 + TRAILERS) + GAP * TRAILERS; layout = dict(modules=[], bogies=[], eye=[0, 2.28, 1.12], length=whole, floor=FLOOR, cabEnd=1.7, sit=4.6, sitX=0, doors=[], seats=[])
    for i in range(1 + TRAILERS):
        front = i * (LONG + GAP); root = bpy.data.objects.new(f"mod{i}", None); bpy.context.collection.objects.link(root); put(f"body{i}", body, root); number = "57" if not i else str(131 + i)
        for pair, y, w in leaves:
            n = len(layout["doors"]); layout["doors"].append(dict(module=i, y=round(front + y, 3), w=round(w, 3)))
            for k, outer, inner in pair: put(f"door{n}_{k}b", inner, put(f"door{n}_{k}", outer, root), inner[1] - outer[1])
        for part in trucks: put(f"bogie{len(layout['bogies'])}", part, root); layout["bogies"].append(round(front - part[1].y, 3))
        board(root, "cream" if i else "dest"); x = -.62; w57.text(root, number, .17, (x, NOSE.ray_cast(Vector((x, 3, 1.36)), Vector((0, -1, 0)))[0].y + .02, 1.3), math.pi + .16)
        for s in (-1, 1): w57.text(root, number, .13, (s * 1.283, -LONG / 2, 1.2), s * math.pi / 2)
        if not i: put("pantograph0", pole, root); driver(root)
        for ch in root.children: ch.location.y += LONG / 2
        layout["modules"].append(dict(front=front, rear=front + LONG, pantograph=not i)); layout["seats"] += [[i, round(x, 3), round(front + d, 3)] for x, d in places]
        if i: M = Mesh(); [M.tube((s * .3, -GAP / 2, .75), (s * .3, GAP / 2, .75), .016, "rubber", 8) for s in (-1, 1)]; M.build(f"bellow{i - 1}")
    out = bt.ROOT / "models" / f"{NAME}.glb"; bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=False, export_animations=False)
    count = lambda me: sum(len(p.vertices) - 2 for p in me.polygons)
    print("YAZILDI", out.stat().st_size // 1024, "KB", sum(count(o.data) for o in bpy.data.objects if o.type == "MESH"), "üçgen; gövde", count(body[0]), "aksam", count(trucks[0][0]), len(places), "koltuk")
    bt.save({NAME: layout})
    if bt.render_dir: bt.preview(NAME, dict(modules=[(m["front"], m["rear"]) for m in layout["modules"]], length=whole, eye=(0, 1.12, 2.28)))


main()
