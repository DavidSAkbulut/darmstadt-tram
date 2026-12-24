"""Durakta bekleyen altı kişi: models/waiting.glb, tek doku (3 x 2 göz).
blender -b -P tools/blender/build_waiting.py -- <people.glb> <doku çıktısı .png>
Kaynak: "WIP - Lowpoly People - 2", Loïc Norgeot, CC BY 4.0."""
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
source, sheet = sys.argv[sys.argv.index("--") + 1:][:2]
CELL, COLS, ROWS, HEIGHTS = 1024, 3, 2, (1.7, 1.72, 1.8, 1.82, 1.66, 1.78)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
people = {}
for ob in bpy.context.scene.objects:
    if ob.type != "MESH" or not ob.data.materials: continue
    images = [n for n in ob.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.outputs["Color"].is_linked]
    base = next((n.image for n in images for l in n.outputs["Color"].links if l.to_node.type == "BSDF_PRINCIPLED" or l.to_socket.name in ("Base Color", "A", "Color1")), None)
    if base and ob.name[:9] not in people: people[ob.name[:9]] = (ob, base)
mat = bpy.data.materials.new("waiting")
atlas = np.zeros((CELL * ROWS, CELL * COLS, 4), np.float32); atlas[..., 3] = 1
made = []
for n, (name, (ob, image)) in enumerate(sorted(people.items())):
    col, row = n % COLS, n // COLS
    small = image.copy(); small.scale(CELL, CELL); px = np.empty(CELL * CELL * 4, np.float32); small.pixels.foreach_get(px)
    atlas[(ROWS - 1 - row) * CELL:(ROWS - row) * CELL, col * CELL:(col + 1) * CELL, :3] = px.reshape(CELL, CELL, 4)[..., :3]
    me = ob.data.copy(); me.transform(ob.matrix_world); me.materials.clear(); me.materials.append(mat)
    pts = [v.co for v in me.vertices]; low, high = min(p.z for p in pts), max(p.z for p in pts)
    size = HEIGHTS[n] / (high - low); c = sum(pts, Vector()) / len(pts)
    for v in me.vertices: v.co = ((v.co.x - c.x) * size, (v.co.y - c.y) * size, (v.co.z - low) * size)
    for d in me.uv_layers[0].data: d.uv = ((col + min(.998, max(.002, d.uv.x % 1.0001))) / COLS, (ROWS - 1 - row + min(.998, max(.002, d.uv.y % 1.0001))) / ROWS)
    new = bpy.data.objects.new(f"waiting{n}", me); bpy.context.collection.objects.link(new); made.append(new)
    print("KISI", n, name, image.name, tuple(image.size), len(me.polygons), "yüz")
out_image = bpy.data.images.new("sheet", CELL * COLS, CELL * ROWS); out_image.pixels.foreach_set(atlas.ravel()); out_image.filepath_raw = sheet; out_image.file_format = "PNG"; out_image.save()
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/waiting.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_tangents=False)
print("YAZILDI", out.stat().st_size // 1024, "KB")
