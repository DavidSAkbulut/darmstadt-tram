"""İki ıhlamuru hafifletip tek yaprak dokusuyla models/trees.glb'ye yazar.
blender -b -P tools/blender/build_trees.py -- <trees.glb>
Kaynak: "Trees (low-Poly, 4k Tris / Tree)", Sereib, CC BY 4.0. Doku: tools/leaf_atlas.py (3 x 2 göz)."""
import sys
from pathlib import Path
import bmesh, bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
source = sys.argv[sys.argv.index("--") + 1]
SPLIT_X, HEIGHT, CLEAR = 7.5, 7.6, 2.5
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
parts = sorted((o for o in bpy.context.scene.objects if o.type == "MESH"), key=lambda o: o.name)
mats = {n: bpy.data.materials.new(n) for n in ("bark", "leaves")}


def faces(ob, slot, is_right):
    """Bir ağacın yüzleri: (dünya köşeleri, uv)."""
    me, uv = ob.data, ob.data.uv_layers[0].data
    for p in me.polygons:
        pts = [ob.matrix_world @ me.vertices[i].co for i in p.vertices]
        if (sum(q.x for q in pts) / len(pts) > SPLIT_X) != is_right: continue
        coords = [uv[i].uv.copy() for i in p.loop_indices]
        if slot is not None: coords = [Vector(((slot % 3 + min(.998, max(.002, c.x))) / 3, (1 - slot // 3 + min(.998, max(.002, c.y))) / 2)) for c in coords]
        yield pts, coords


made = []
for n, is_right in enumerate((False, True)):
    bark = list(faces(parts[0], None, is_right)); leaves = [f for k, o in enumerate(parts[1:]) for f in faces(o, k, is_right)]
    low = min(p.z for f, _ in bark for p in f)
    foot = [p for f, _ in bark for p in f if p.z < low + .4]; c = sum(foot, Vector()) / len(foot)
    top = max(p.z for f, _ in leaves for p in f); size = HEIGHT / (top - low)
    crown = Vector((0, 0, HEIGHT * .58))
    leaves = [(f, q) for f, q in leaves if (min(p.z for p in f) - low) * size > CLEAR]
    for kind, data in (("bark", bark), ("leaves", leaves)):
        verts, polys, uvs = [], [], []
        for pts, coords in data:
            polys.append(tuple(range(len(verts), len(verts) + len(pts)))); uvs += coords
            verts += [((p.x - c.x) * size, (p.y - c.y) * size, (p.z - low) * size) for p in pts]
        me = bpy.data.meshes.new(f"{kind}{n}"); me.from_pydata(verts, [], polys); me.materials.append(mats[kind])
        layer = me.uv_layers.new(name="UVMap")
        for i, q in enumerate(uvs): layer.data[i].uv = q
        if kind == "bark":
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bm.to_mesh(me); bm.free()
            for p in me.polygons: p.use_smooth = True
        else:
            for p in me.polygons: p.use_smooth = True
            # Yaprak yönleri taçtan dışarı bakar; ışık yumuşak dağılır
            me.normals_split_custom_set_from_vertices([(Vector(v) - crown).normalized() for v in verts])
        ob = bpy.data.objects.new(f"{kind}{n}", me); bpy.context.collection.objects.link(ob); made.append(ob)
        print("AGAC", kind, n, len(polys), "yüz", [round(max(v[a] for v in verts) - min(v[a] for v in verts), 1) for a in range(3)])


def islands(me):
    """Birbirine bağlı yaprak kartları."""
    root = list(range(len(me.vertices)))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    where = {}
    for v in me.vertices:
        k = tuple(round(c, 3) for c in v.co); j = where.setdefault(k, v.index); root[find(v.index)] = find(j)
    for p in me.polygons:
        for v in p.vertices: root[find(v)] = find(p.vertices[0])
    out = {}
    for p in me.polygons: out.setdefault(find(p.vertices[0]), []).append(p)
    return list(out.values())


# Uzaktaki ağaç: kartların üçte biri büyütülür, gövde seyreltilir
for n in (0, 1):
    leaves, bark = (next(o for o in made if o.name == f"{k}{n}") for k in ("leaves", "bark"))
    cards = islands(leaves.data); verts, polys, uvs, normals = [], [], [], []
    for card in cards[::3]:
        ids = {i for p in card for i in p.vertices}; c = sum((leaves.data.vertices[i].co for i in ids), Vector()) / len(ids)
        for p in card:
            polys.append(tuple(range(len(verts), len(verts) + len(p.vertices))))
            for li, vi in zip(p.loop_indices, p.vertices):
                v = c + (leaves.data.vertices[vi].co - c) * 1.55
                verts.append(v); uvs.append(leaves.data.uv_layers[0].data[li].uv.copy()); normals.append((v - Vector((0, 0, HEIGHT * .58))).normalized())
    me = bpy.data.meshes.new(f"farleaves{n}"); me.from_pydata(verts, [], polys); me.materials.append(mats["leaves"]); layer = me.uv_layers.new(name="UVMap")
    for i, q in enumerate(uvs): layer.data[i].uv = q
    for p in me.polygons: p.use_smooth = True
    me.normals_split_custom_set_from_vertices(normals)
    ob = bpy.data.objects.new(f"farleaves{n}", me); bpy.context.collection.objects.link(ob); made.append(ob)
    thin = bpy.data.objects.new(f"farbark{n}", bark.data.copy()); bpy.context.collection.objects.link(thin)
    m = thin.modifiers.new("d", "DECIMATE"); m.ratio = .16; made.append(thin)
    print("UZAK", n, len(cards), "kart", len(polys), "yüz")
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/trees.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_apply=True)
print("YAZILDI", out.stat().st_size // 1024, "KB")
