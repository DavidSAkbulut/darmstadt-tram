"""Dişbudak: orman sahnesinden bir ağaç, yakın ve uzak hâliyle models/ash.glb.
blender -b -P tools/blender/build_ash.py -- <sahne.glb> <yaprak çıktısı .png>
Kaynak: "Low Poly Tree Scene Free", Nicholas-3D, CC BY 4.0."""
import random, sys
from pathlib import Path
import bmesh, bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
source, sheet = sys.argv[sys.argv.index("--") + 1:][:2]
HEIGHT, CROWN, CLEAR = 8.2, .6, 2.4
NEAR, FAR = ("Object_5340", "Object_5342"), ("Object_5344", "Object_5342")  # (gövde, yaprak)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=source); bpy.context.view_layer.update()
random.seed(4)


def mesh(name, source_name, foot, size, mat, keep=1, grow=1):
    """Seçilen yüzlerden yeni ağ; keep < 1 ise kartlar seyreltilip büyütülür."""
    ob = bpy.data.objects[source_name]; me = ob.data; uv = me.uv_layers[0].data; is_leaf = mat.name == "leaves"
    verts, polys, uvs = [], [], []; quads = {}
    for p in me.polygons: quads.setdefault(p.index // 2 if is_leaf else p.index, []).append(p)
    for faces in quads.values():
        if random.random() > keep: continue
        pts = [[(ob.matrix_world @ me.vertices[i].co - foot) * size for i in p.vertices] for p in faces]
        if is_leaf and min(q.z for f in pts for q in f) < CLEAR: continue
        flat = [q for f in pts for q in f]; c = sum(flat, Vector()) / len(flat)
        for p, f in zip(faces, pts):
            polys.append(tuple(range(len(verts), len(verts) + len(f)))); verts += [c + (q - c) * grow for q in f]; uvs += [uv[i].uv.copy() for i in p.loop_indices]
    out = bpy.data.meshes.new(name); out.from_pydata(verts, [], polys); out.materials.append(mat); layer = out.uv_layers.new(name="UVMap")
    for i, q in enumerate(uvs): layer.data[i].uv = q
    centre = Vector((0, 0, HEIGHT * CROWN))
    for p in out.polygons: p.use_smooth = True
    if is_leaf: out.normals_split_custom_set_from_vertices([(v - centre).normalized() for v in verts])
    else:

        bm = bmesh.new(); bm.from_mesh(out); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.003); bm.to_mesh(out); bm.free()
    ob = bpy.data.objects.new(name, out); bpy.context.collection.objects.link(ob); print("DISBUDAK", name, len(polys)); return ob


def base(name):
    """Gövdenin dibi ve 8 metreye ölçek."""
    ob = bpy.data.objects[name]; pts = [ob.matrix_world @ v.co for v in ob.data.vertices]; low, top = min(p.z for p in pts), max(p.z for p in pts)
    foot = [p for p in pts if p.z < low + .4]; c = sum(foot, Vector()) / len(foot); return Vector((c.x, c.y, low)), HEIGHT * .92 / (top - low)


mats = {n: bpy.data.materials.new(n) for n in ("bark", "leaves")}
foot, size = base(NEAR[0]); thin, thin_size = base(FAR[0])
made = [mesh("bark0", NEAR[0], foot, size, mats["bark"]), mesh("leaves0", NEAR[1], foot, size, mats["leaves"]),
        mesh("farbark0", FAR[0], thin, thin_size, mats["bark"]), mesh("farleaves0", FAR[1], foot, size, mats["leaves"], .36, 1.6)]
image = next(n.image for m in bpy.data.materials if m.name == "Leaves" for n in m.node_tree.nodes if n.type == "TEX_IMAGE")
image.filepath_raw = sheet; image.file_format = "PNG"; image.save()
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/ash.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False)
print("YAZILDI", out.stat().st_size // 1024, "KB")
