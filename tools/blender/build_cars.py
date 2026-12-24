"""Trafik için beş araba: models/cars.glb (paintN boyanır, restN boyanmaz) + tek doku.
blender -b -P tools/blender/build_cars.py -- <pack.glb> <doku çıktısı .png>
Kaynak: "Generic passenger car pack", Comrade1280, CC BY 4.0. Önü +Y (three.js'te -Z)."""
import math, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
source, sheet = sys.argv[sys.argv.index("--") + 1:][:2]
WANTED, CELL, COLS, ROWS, KEEP = ("compact", "hatchback", "sedan", "wagon", "minivan"), 512, 4, 3, .5
ALIAS = {"wagon": ("wagon", "estate", "universal", "station")}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
bpy.context.view_layer.update()
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
print("ADLAR", sorted({o.name for o in meshes if "heel" not in o.name and "heek" not in o.name}))
atlas = np.zeros((CELL * ROWS, CELL * COLS, 4), np.float32); atlas[..., 3] = 1
slots = {}


def pixels(image):
    small = image.copy(); small.scale(CELL, CELL); px = np.empty(CELL * CELL * 4, np.float32); small.pixels.foreach_get(px)
    return px.reshape(CELL, CELL, 4)


def slot(image, is_paint=False):
    """Resmin dokudaki gözü; boya griye çevrilir ki oyunda renklendirilebilsin."""
    if image.name not in slots:
        n = slots[image.name] = len(slots); px = pixels(image)[..., :3]
        if is_paint:
            grey = px.max(axis=2); level = np.percentile(grey[grey > .15], 60)
            grey = np.clip(grey / level * .9, 0, 1); t = np.clip((grey - .13) / .15, 0, 1)  # koyu kapılar gövde tonuna çekilir
            px = np.repeat((grey * (1 - t) + (.7 + .2 * grey) * t)[..., None], 3, axis=2)
        row, col = n // COLS, n % COLS
        atlas[(ROWS - 1 - row) * CELL:(ROWS - row) * CELL, col * CELL:(col + 1) * CELL, :3] = px
    return slots[image.name]


def base_image(ob):
    nodes = ob.data.materials[0].node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED"); links = bsdf.inputs["Base Color"].links
    node = links[0].from_node if links else None
    while node and node.type != "TEX_IMAGE":
        node = next((l.from_node for i in node.inputs for l in i.links), None)
    return node.image if node else None


def centre(ob): return sum((ob.matrix_world @ Vector(c) for c in ob.bound_box), Vector()) / 8


def copy(ob, frame, n):
    """Mesh'i araba eksenine taşır, UV'yi doku gözüne sıkıştırır."""
    me = ob.data.copy(); me.transform(frame @ ob.matrix_world)
    if (frame @ ob.matrix_world).determinant() < 0: me.flip_normals()
    uv = me.uv_layers[0].data
    for p in me.polygons:
        pts = [uv[i].uv.copy() for i in p.loop_indices]
        shift = Vector((math.floor(min(q.x for q in pts) + 1e-4), math.floor(min(q.y for q in pts) + 1e-4)))
        for i, q in zip(p.loop_indices, pts):
            q = q - shift; x, y = min(.997, max(.003, q.x)), min(.997, max(.003, q.y))
            uv[i].uv = (.5 / COLS / CELL, .5 / ROWS / CELL) if n is None else ((n % COLS + x) / COLS, (ROWS - 1 - n // COLS + y) / ROWS)
    me.uv_layers[0].name = "UVMap"; me.materials.clear()
    return me


def join(name, parts, mat, ratio):
    obs = []
    for me in parts:
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); obs.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = obs[0]; ob.name = name; ob.data.materials.clear(); ob.data.materials.append(mat)
    for a in [a.name for a in ob.data.color_attributes]: ob.data.color_attributes.remove(ob.data.color_attributes[a])
    if ratio < 1:
        m = ob.modifiers.new("d", "DECIMATE"); m.ratio = ratio; bpy.ops.object.modifier_apply(modifier="d")
    return ob


def lamps(optics, uv_slot, frame):
    """Ön ve arka lambaların yeri; kırmızı olan uç arkadır."""
    image = pixels(base_image(optics)); uv = optics.data.uv_layers[0].data; ends = {1: [], -1: []}
    m = frame @ optics.matrix_world
    for l in optics.data.loops:
        p = m @ optics.data.vertices[l.vertex_index].co; u = uv[l.index].uv
        c = image[int((u.y % 1) * (CELL - 1)), int((u.x % 1) * (CELL - 1))]
        ends[1 if p.y > 0 else -1].append((p, c[0] - (c[1] + c[2]) / 2))
    red = {k: sum(r for _, r in v) / max(1, len(v)) for k, v in ends.items()}
    return ends, (1 if red[1] < red[-1] else -1), red


mats = {n: bpy.data.materials.new(n) for n in ("paint", "rest")}; made = []
wheels = [o for o in meshes if "heel" in o.name or "heek" in o.name]
for n, want in enumerate(WANTED):
    names = ALIAS.get(want, (want,))
    parts = [o for o in meshes if o not in wheels and any(k in o.name.lower() for k in names)]
    if not parts: print("YOK", want); continue
    body = next(o for o in parts if "_Body" in o.name); c = centre(body)
    own = sorted(wheels, key=lambda o: (centre(o) - c).length)[:4]; hubs = [centre(o) for o in own]
    # Uzun eksen: gövdenin en geniş yatay yönü
    pts = np.array([(body.matrix_world @ v.co)[:2] for v in body.data.vertices]); pts = pts - pts.mean(0)
    axis = np.linalg.eigh(pts.T @ pts)[1][:, 1]; yaw = math.atan2(axis[0], axis[1])
    low = min((o.matrix_world @ Vector(b)).z for o in own for b in o.bound_box); mid = sum(hubs, Vector()) / 4
    frame = Matrix.Rotation(yaw, 4, "Z") @ Matrix.Translation((-mid.x, -mid.y, -low))
    optics = [o for o in parts if "_Optics" in o.name]
    ends, front, red = lamps(optics[0], None, frame)
    if front < 0: frame = Matrix.Rotation(math.pi, 4, "Z") @ frame; ends, front, red = lamps(optics[0], None, frame)
    paint = join(f"paint{n}", [copy(body, frame, slot(base_image(body), True))], mats["paint"], KEEP)
    rest = [copy(o, frame, slot(base_image(o)) if base_image(o) else None) for o in parts if o is not body] + [copy(o, frame, slot(base_image(o))) for o in own]
    rest = join(f"rest{n}", rest, mats["rest"], .6)
    for key, sign in (("front", 1), ("back", -1)):
        far = max(sign * p.y for p, _ in ends[sign]); near = [p for p, _ in ends[sign] if sign * p.y > far - .35 and abs(p.x) > .3]
        x = sum(abs(p.x) for p in near) / len(near); z = sum(p.z for p in near) / len(near)
        paint[key] = [round(x, 3), round(z, 3), round(-sign * (far + .02), 3)]
    size = [round(d, 2) for d in paint.dimensions]
    made += [paint, rest]; print("ARABA", n, want, size, len(paint.data.polygons), len(rest.data.polygons), list(paint["front"]), list(paint["back"]), {k: round(float(v), 2) for k, v in red.items()})
print("GOZ", len(slots), "/", COLS * ROWS)
out_image = bpy.data.images.new("sheet", CELL * COLS, CELL * ROWS); out_image.pixels.foreach_set(atlas.ravel()); out_image.filepath_raw = sheet; out_image.file_format = "PNG"; out_image.save()
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/cars.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_extras=True)
print("YAZILDI", out.stat().st_size // 1024, "KB")
