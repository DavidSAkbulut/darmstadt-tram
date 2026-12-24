"""Cam durak, küçük durak ve iki otobüs: models/street.glb + tek doku.
blender -b -P tools/blender/build_street.py -- <cam durak.glb> <küçük durak.glb> <otobüs dokulu.glb> <otobüs düz.glb> <doku çıktısı .png>
Kaynaklar (CC BY 4.0): "Floating Garden Bus Shelter" kruchu, "Abribus, Bus stop, bus station" Configcars/maxipub,
"City Bus - rigged" Yo.Ri, "bus" mamont nikita. Reklam ve zemin alınmaz. Otobüsün önü +Y, durağın önü -Y."""
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
GLASS, SMALL, CITY, PLAIN, SHEET = sys.argv[sys.argv.index("--") + 1:][:5]
W, H, BODY, SWATCH = 1536, 1024, 1024, 64
# Dokudaki gerçek plaka, arma, logo ve filo numaraları silinir (x0, x1, y0, y1; üstten)
MARKS = ((484, 566, 517, 544), (812, 896, 502, 525), (950, 996, 288, 342), (698, 736, 606, 632), (980, 1012, 606, 632), (370, 402, 648, 724), (524, 558, 76, 102), (496, 528, 322, 346), (586, 618, 654, 668), (630, 644, 654, 668))
TURN = Matrix(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))  # durağın boyu X'e döner
bpy.ops.wm.read_factory_settings(use_empty=True)
atlas = np.zeros((H, W, 4), np.float32); atlas[..., 3] = 1
palette = []; made = []; mats = {}


def load(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); bpy.context.view_layer.update()
    return [o for o in bpy.data.objects if o not in before and o.type == "MESH" and o.data.materials]


def kind(ob): return ob.data.materials[0].name.split(".0")[0]


def posed(ob):
    """İskelet uygulanmış ağ; dokulu otobüsün gövdesi kemiklerle yerine oturur."""
    return bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))


def extent(items):
    pts = [ob.matrix_world @ v.co for ob in items for v in posed(ob).vertices]
    return [min(p[a] for p in pts) for a in range(3)], [max(p[a] for p in pts) for a in range(3)]


def join(name, items, frame, ratio=1.0, remap=None):
    """items: [(nesne)], tek ağda birleşir; remap(malzeme adı, uv) -> uv."""
    obs = []
    for ob in items:
        me = posed(ob); m = frame @ ob.matrix_world; me.transform(m)
        if m.determinant() < 0: me.flip_normals()
        while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
        layer = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name="UVMap"); layer.name = "UVMap"
        if remap:
            for l in layer.data: l.uv = remap(kind(ob), l.uv)
        for a in [a.name for a in me.color_attributes]: me.color_attributes.remove(me.color_attributes[a])
        me.materials.clear(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); obs.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = obs[0]; ob.name = name; ob.data.materials.append(mats.setdefault(name, bpy.data.materials.new(name)))
    if ratio < 1: ob.modifiers.new("d", "DECIMATE").ratio = ratio; bpy.ops.object.modifier_apply(modifier="d")
    made.append(ob); print("PARCA", name, len(ob.data.polygons), [round(d, 2) for d in ob.dimensions]); return ob


def pixels(image, size):
    small = image.copy(); small.scale(size, size); px = np.empty(size * size * 4, np.float32); small.pixels.foreach_get(px); return px.reshape(size, size, 4)


def base_image(name):
    nodes = bpy.data.materials[name].node_tree.nodes; node = next(n for n in nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node
    while node.type != "TEX_IMAGE": node = next(l.from_node for i in node.inputs for l in i.links)
    return node.image


def swatch(color):
    if color not in palette:
        palette.append(color); n = len(palette) - 1; x, y = BODY + n % 8 * SWATCH, n // 8 * SWATCH; atlas[y:y + SWATCH, x:x + SWATCH, :3] = color
    n = palette.index(color); return Vector(((BODY + (n % 8 + .5) * SWATCH) / W, (n // 8 + .5) * SWATCH / H))


def groups(items, names):
    return [o for o in items if kind(o) in names]


# Duraklar
parts = load(GLASS); frame = TURN @ Matrix.Translation((-.95, -4.42, .09))
for name, source in (("glassFrame", "Dlc_Coated_sgupdcxc"), ("glassClear", "glass_main"), ("glassNavy", "glass_navy"), ("glassBlue", "glass_blue1"), ("glassGreen", "glass_green"), ("glassWood", "Wooden_Planks_ug4rbdoo")):
    join(name, groups(parts, (source,)), frame)
parts = load(SMALL); frame = TURN @ Matrix.Translation((0, .2, .02))
for name, source, ratio in (("smallFrame", ("Mat.1",), .4), ("smallAccent", ("Mat.6", "Mat.7"), 1), ("smallClear", ("Mat.2",), 1)):
    join(name, groups(parts, source), frame, ratio)

# Dokulu şehir otobüsü: camlar koyu ve opak, boya griye çevrilir (oyunda renklenir)
parts = load(CITY); px = pixels(base_image("RoAZ_5236"), BODY); grey = px[..., :3].max(axis=2); level = np.percentile(grey[(px[..., 3] > .9) & (grey > .15)], 60)
is_red = (px[..., 0] > .45) & (px[..., 0] > 2.2 * px[..., 1]); body = np.repeat(np.clip(grey / level * .82, 0, 1)[..., None], 3, axis=2)
body = np.where(is_red[..., None], px[..., :3], body); glass = np.array((.045, .06, .07)); a = px[..., 3:4]
for x0, x1, y0, y1 in MARKS: body[BODY - y1:BODY - y0, x0:x1] = body[BODY - y1, x0 - 3]
atlas[:BODY, :BODY, :3] = body * a + glass * (1 - a); atlas[BODY - 512:BODY, BODY:, :3] = pixels(base_image("BusWheel"), 512)[..., :3]
(lo, hi), ground = extent(groups(parts, ("RoAZ_5236",))), extent(groups(parts, ("BusWheel",)))[0][2]
mirror = extent(groups(parts, ("Mirrors",)))[0][1]; middle = (lo[1] + hi[1]) / 2; print("OTOBUS", lo, hi, ground, mirror)
frame = Matrix.Rotation(0 if mirror > middle else np.pi, 4, "Z") @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -middle, -ground)); dark = (.03, .035, .04)
join("paint5", groups(parts, ("RoAZ_5236",)), frame, 1, lambda n, q: Vector((q.x % 1.0001 * BODY / W, q.y % 1.0001)))
join("rest5", groups(parts, ("BusWheel", "Mirrors", "Roaz5236_IntDoors")), frame, .7, lambda n, q: Vector(((BODY + q.x % 1.0001 * 512) / W, .5 + q.y % 1.0001 / 2)) if n == "BusWheel" else swatch(dark))

# Düz renkli otobüs
TONES = {"black": dark, "body_blk": (.05, .05, .055), "chrome": (.5, .53, .56), "glass": (.05, .065, .075), "glassblk": (.03, .035, .04), "headlght": (.75, .78, .8), "mirror": (.4, .43, .46), "nplate": (.8, .8, .78),
         "plastic": (.07, .07, .075), "rearlght": (.45, .03, .02), "backlght": (.6, .6, .58), "text": (.04, .04, .045), "turnlght": (.7, .3, .03), "tyre": (.02, .02, .022), "wheel": (.5, .52, .54)}
parts = load(PLAIN); frame = Matrix.Rotation(np.pi, 4, "Z")
join("paint6", groups(parts, ("body",)), frame, .45, lambda n, q: swatch((.86, .86, .86)))
join("rest6", groups(parts, TONES), frame, .3, lambda n, q: swatch(TONES[n]))
for n, front, back in ((5, (.98, .62), (1.05, .95)), (6, (.95, .78), (1.02, 1.1))):
    ob = next(o for o in made if o.name == f"paint{n}"); ys = [v.co.y for v in ob.data.vertices]
    ob["front"] = [*front, -(max(ys) + .02)]; ob["back"] = [*back, -(min(ys) - .02)]
image = bpy.data.images.new("sheet", W, H); image.pixels.foreach_set(atlas.ravel()); image.filepath_raw = SHEET; image.file_format = "PNG"; image.save()
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/street.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_extras=True, export_materials="PLACEHOLDER")
print("YAZILDI", out.stat().st_size // 1024, "KB")
