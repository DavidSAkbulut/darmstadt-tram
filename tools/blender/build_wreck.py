"""Hurda araç taramasını hafifletir, dokusunu yeni yüzeye pişirir: models/wreck.glb
blender -b -P tools/blender/build_wreck.py -- <scan.glb> <doku çıktısı .png>
Kaynak: "Destroyed Car 07 (Raw Scan)", Renafox, CC BY 4.0."""
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
source, sheet = sys.argv[sys.argv.index("--") + 1:][:2]
FACES, SIZE, LENGTH = 9000, 1024, 3.75
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
scene = bpy.context.scene; parts = [o for o in scene.objects if o.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); high = parts[0]
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM"); bpy.ops.object.transform_apply()
co = np.empty(len(high.data.vertices) * 3, np.float32); high.data.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
mid = co.mean(0); val, vec = np.linalg.eigh(np.cov((co[::20] - mid).T))
forward = Vector(vec[:, 2]); up = max((Vector(vec[:, i]) for i in (0, 1)), key=lambda v: abs(v.z)); up = up if up.z > 0 else -up
side = forward.cross(up).normalized()
turn = Matrix((side, forward, up)).to_4x4()
local = (co - mid) @ np.array(turn.to_3x3()).T; lo, hi = np.percentile(local, .3, axis=0), np.percentile(local, 99.7, axis=0)
size = LENGTH / (hi[1] - lo[1]); c = (lo + hi) / 2
high.data.transform(Matrix.Scale(size, 4) @ Matrix.Translation((-c[0], -c[1], -lo[2])) @ turn @ Matrix.Translation(-Vector(mid)))
print("EKSEN", [round(float(x), 2) for x in val], "ölçü", [round(float(x), 2) for x in (hi - lo) * size], "yüz", len(high.data.polygons))
low = bpy.data.objects.new("wreck", high.data.copy()); scene.collection.objects.link(low)
bpy.ops.object.select_all(action="DESELECT"); low.select_set(True); bpy.context.view_layer.objects.active = low
weld = low.modifiers.new("w", "WELD"); weld.merge_threshold = .002
cut = low.modifiers.new("d", "DECIMATE"); cut.ratio = FACES / len(high.data.polygons)
for m in ("w", "d"): bpy.ops.object.modifier_apply(modifier=m)
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002); bpy.ops.object.mode_set(mode="OBJECT")
low.data.uv_layers[0].name = "UVMap"; bpy.ops.object.shade_smooth()
image = bpy.data.images.new("wreck", SIZE, SIZE); mat = bpy.data.materials.new("wreck"); mat.use_nodes = True
node = mat.node_tree.nodes.new("ShaderNodeTexImage"); node.image = image; mat.node_tree.nodes.active = node
low.data.materials.clear(); low.data.materials.append(mat)
# Taramanın rengi ışıksız yayılır, öylece pişirilir
nodes = high.data.materials[0].node_tree; tex = next(n for n in nodes.nodes if n.type == "TEX_IMAGE")
emit = nodes.nodes.new("ShaderNodeEmission"); nodes.links.new(tex.outputs["Color"], emit.inputs["Color"])
nodes.links.new(emit.outputs[0], next(n for n in nodes.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
scene.render.engine = "CYCLES"; scene.cycles.samples = 1; scene.render.threads_mode = "FIXED"; scene.render.threads = 8
high.select_set(True)
bpy.ops.object.bake(type="EMIT", use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=6)
image.filepath_raw = sheet; image.file_format = "PNG"; image.save()
mat.node_tree.nodes.remove(node); high.select_set(False)
out = ROOT / "models/wreck.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False)
print("YAZILDI", len(low.data.polygons), out.stat().st_size // 1024, "KB")
