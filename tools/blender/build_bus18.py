"""blender -b -P tools/blender/build_bus18.py -- KAYNAK.glb [önizleme.png]
Körüklü otobüs: models/bus18.glb (paint7/rest7 ön parça, paint7b/rest7b arka parça, renkler köşelerde).
Kaynak: "A long City Bus (FULL INTERIOR)" Mixmamo.studio, CC BY 4.0. Yalnız dışarıdan görünen yüzler alınır; marka ve yazılar silinir.
Kaynakta burun -y yönünde ve ölçü metredir; çıktıda burun +y, her parçanın merkezi kendi ortasıdır."""
import sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
ARGS = sys.argv[sys.argv.index("--") + 1:]
CENTER_X, JOINT, NOSE, TAIL, GROUND = 2.4, 10.8, .95, 19.12, .02
STEP = .022  # ışın aralığı, metre
GLASS, BODY = (.045, .058, .068), (.86, .86, .86)


def tone(material):
    """Malzemenin rengi; dokuluysa dokunun ortalaması"""
    b = next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if material.name.startswith("Translucent") or b.inputs["Alpha"].default_value < .9: return GLASS
    link = b.inputs["Base Color"].links
    if not link: return tuple(b.inputs["Base Color"].default_value[:3])
    node = link[0].from_node
    while node.type != "TEX_IMAGE": node = next(l.from_node for i in node.inputs for l in i.links)
    im = node.image.copy(); im.scale(8, 8); px = np.array(im.pixels[:]).reshape(-1, 4); return tuple(float(x) ** 2.2 for x in px[:, :3].mean(0))


PANEL = (.212, .209, .231)  # yan sacların rengi; onlar da otobüsün rengini alır
WHEELS, RADIUS = {"7": (2.2, -3.0), "7b": (-.6,)}, .52


def is_paint(c): return min(c) > .3 and max(c) - min(c) < .25 or max(abs(a - b) for a, b in zip(c, PANEL)) < .02


def on_wheel(name, y, z): return any((y - w) ** 2 + (z - .5) ** 2 < RADIUS ** 2 for w in WHEELS[name])  # jant boyanmaz


def gather():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=ARGS[0]); bpy.context.view_layer.update()
    points, faces, colors = [], [], []
    for ob in [o for o in bpy.data.objects if o.type == "MESH"]:
        color, base, m = tone(ob.data.materials[0]), len(points), ob.matrix_world
        points += [m @ v.co for v in ob.data.vertices]
        for p in ob.data.polygons: faces.append(tuple(base + i for i in p.vertices)); colors.append(color)
    return points, faces, colors


def visible(points, faces):
    """Dışarıdan atılan ışınların ilk değdiği yüzler"""
    tree = BVHTree.FromPolygons(points, faces); seen = set(); lo, hi = Vector((.9, .9, 0)), Vector((3.9, 19.2, 3.5))
    for d in ((1, 0, 0), (-1, 0, 0), (0, 0, -1), (0, 1, 0), (0, -1, 0), (.8, .45, -.35), (-.8, .45, -.35), (.8, -.45, -.35), (-.8, -.45, -.35)):
        d = Vector(d).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); mid = (lo + hi) / 2
        corners = [Vector((x, y, z)) - mid for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
        a, b = max(abs(c.dot(u)) for c in corners), max(abs(c.dot(w)) for c in corners); step = STEP if max(map(abs, d)) > .99 else STEP * 1.8
        for i in np.arange(-a, a, step):
            for j in np.arange(-b, b, step):
                hit = tree.ray_cast(mid + u * i + w * j - d * 14, d, 28)
                if hit[2] is not None and lo.x <= hit[0].x <= hi.x: seen.add(hit[2])
    return seen


def piece(name, points, faces, colors, keep, center, extra=()):
    """Seçilen yüzlerden iki ağ: boya ve gerisi"""
    for part, wanted in (("paint", True), ("rest", False)):
        me = bpy.data.meshes.new(part); index, verts, polys, tints = {}, [], [], []
        for f in keep:
            n = len(faces[f]); y, z = -(sum(points[i].y for i in faces[f]) / n - center), sum(points[i].z for i in faces[f]) / n - GROUND
            if (is_paint(colors[f]) and not on_wheel(name, y, z)) != wanted: continue
            polys.append([index.setdefault(i, len(index)) for i in faces[f]]); tints.append(BODY if wanted else colors[f])
        for i in index: p = points[i]; verts.append((-(p.x - CENTER_X), -(p.y - center), p.z - GROUND))
        for quad, is_body in extra:
            if is_body == wanted: polys.append(list(range(len(verts), len(verts) + 4))); verts += [(-(x - CENTER_X), -(y - center), z) for x, y, z in quad]; tints.append(BODY)
        me.from_pydata(verts, [], polys); layer = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER"); me.color_attributes.active_color = layer
        for p, c in zip(me.polygons, tints):
            for l in p.loop_indices: layer.data[l].color = (*c, 1)
        ob = bpy.data.objects.new(f"{part}{name}", me); bpy.context.collection.objects.link(ob); me.materials.append(bpy.data.materials.get(part + "_") or bpy.data.materials.new(part + "_"))
        ob.modifiers.new("d", "DECIMATE").ratio = min(1, 9000 / max(1, len(polys)))
        ob["center"] = center; print("PARÇA", ob.name, len(polys))
    return


def main():
    points, faces, colors = gather(); seen = visible(points, faces); print("GÖRÜNEN", len(seen), "/", len(faces))
    middle = [sum((points[i].y for i in f), 0) / len(f) for f in faces]
    hole = [(((3.665, 16.9, .34), (3.665, 18.98, .34), (3.665, 18.98, 1.45), (3.665, 16.9, 1.45)), True)]  # kaynakta sol arka köşenin sacı eksik
    piece("7", points, faces, colors, [f for f in seen if middle[f] <= JOINT], (NOSE + JOINT) / 2)
    piece("7b", points, faces, colors, [f for f in seen if middle[f] > JOINT], (JOINT + TAIL) / 2, hole)
    for o in list(bpy.data.objects):
        if not o.name.startswith(("paint7", "rest7")): bpy.data.objects.remove(o)
    out = ROOT / "models" / "bus18.glb"; bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=True, export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_materials="PLACEHOLDER")
    print("YAZILDI", out.stat().st_size // 1024, "KB")


main()
