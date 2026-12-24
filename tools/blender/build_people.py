"""Yürüyen ve oturan insanları tek dosyada toplar.
blender -b -P tools/blender/build_people.py -- <Rocketbox dosyalarının klasörü> <doku çıktısı .png>
Kişi: temel biçim ayakta duruş, 16 morph hedefi yürüyüşün kareleri.
Oturanlar: sitN, aynı kişinin oturma pozu; DRIVER sırasındaki kişi sürücüdür (driver); sıfır noktası koltuk yüzeyi. Herkes +Y yönüne bakar (three.js'te -Z).
Kaynak: Microsoft Rocketbox Avatar Library, MIT."""
import math, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pose_sit import copy_pose, drive, facing, head, sit, stand  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
folder, sheet = sys.argv[sys.argv.index("--") + 1:][:2]
PEOPLE = ("Female_Adult_02", "Male_Adult_08", "Female_Adult_04", "Male_Adult_12", "Female_Adult_06", "Male_Adult_03", "Female_Adult_14", "Male_Adult_05")
FRAMES, DRIVER = 16, 1
WIDTH, HEIGHT = 3072, 2560
KEEP = {"head": .42, "body": .34, "opacity": 1}  # kalan üçgen payı

atlas = np.zeros((HEIGHT, WIDTH, 4), np.float32); atlas[..., 3] = 1


def cell(part, n):
    """Dokudaki yer: x, üstten y, genişlik, yükseklik"""
    if part == "head": return (n % 4 * 768, n // 4 * 768, 768, 768)
    if part == "body": return (n % 6 * 512, 1536 + n // 6 * 512, 512, 512)
    return (1024 + n * 256, 2048, 256, 512)


def paint(part, n, path):
    x, y, w, h = cell(part, n)
    image = bpy.data.images.load(str(path)); image.alpha_mode = "CHANNEL_PACKED"; image.scale(w, h)
    px = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(px); px = px.reshape(h, w, 4)
    if part != "opacity": px[..., 3] = 1
    atlas[HEIGHT - y - h:HEIGHT - y, x:x + w] = px


def lay_uv(me, n):
    """Her parçanın UV'sini kendi gözüne taşır"""
    parts = [m.name.split("_")[1].split(".")[0] for m in me.materials]; uv = me.uv_layers[0].data
    for poly in me.polygons:
        x, y, w, h = cell(parts[poly.material_index], n)
        us = [uv[i].uv.copy() for i in poly.loop_indices]; base = [math.floor(sum(u[a] for u in us) / len(us)) for a in (0, 1)]
        for i, u in zip(poly.loop_indices, us):
            a, b = (min(1 - 1 / 256, max(1 / 256, u[k] - base[k])) for k in (0, 1))
            uv[i].uv = ((x + a * w) / WIDTH, (HEIGHT - y - h + b * h) / HEIGHT)


def reduce(ob):
    """Parçaları ayrı oranlarla sadeleştirir; yüz en ayrıntılı kalır"""
    me = ob.data; parts = [m.name.split("_")[1].split(".")[0] for m in me.materials]
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.separate(type="MATERIAL"); bpy.ops.object.mode_set(mode="OBJECT")
    pieces = [o for o in bpy.context.selected_objects if o.type == "MESH"]
    for o in pieces:
        part = o.data.materials[o.data.polygons[0].material_index].name.split("_")[1].split(".")[0]
        if KEEP[part] == 1: continue
        mod = o.modifiers.new("less", "DECIMATE"); mod.ratio = KEEP[part]
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_move_to_index(modifier="less", index=0); bpy.ops.object.modifier_apply(modifier="less")
    bpy.context.view_layer.objects.active = pieces[0]; bpy.ops.object.join()
    return pieces[0]


def points_of(ob):
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    points = [ev.matrix_world @ v.co for v in me.vertices]; ev.to_mesh_clear()
    return points


def turn_to_front(arm):
    ahead, _ = facing(arm)
    return Matrix.Rotation(math.atan2(ahead.x, ahead.y), 3, "Z")


def copy_of(ob, name, points):
    me = ob.data.copy(); me.name = name; me.materials.clear(); me.materials.append(skin)
    for poly in me.polygons: poly.material_index = 0
    new = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(new)
    for v, p in zip(me.vertices, points): v.co = p
    return new


def reset(arm):
    for b in arm.pose.bones: b.matrix_basis = Matrix()
    bpy.context.view_layer.update()


def walking(ob, arm, n, walker):
    """Yürüyüş düz hızla ilerler: ortalama yol çıkarılınca basan ayak yerde kaymaz."""
    first, last = (int(f) for f in walker.animation_data.action.frame_range); root = lambda: head(walker, "Pelvis").copy()
    bpy.context.scene.frame_set(last); end = root(); bpy.context.scene.frame_set(first); start = root(); path = end - start; path.z = 0
    turn = Matrix.Rotation(math.atan2(path.x, path.y), 3, "Z"); poses = []
    for k in range(FRAMES):
        t = first + (last - first) * k / FRAMES; bpy.context.scene.frame_set(int(t), subframe=t % 1)
        copy_pose(walker, arm, Vector((-start.x, -start.y, 0)) - path * k / FRAMES); poses.append([turn @ p for p in points_of(ob)])
    reset(arm); stand(arm); front = turn_to_front(arm); still = [front @ p for p in points_of(ob)]; low = min(p.z for p in still)
    hip = front @ head(arm, "Pelvis"); still = [p - Vector((hip.x, hip.y, low)) for p in still]
    middle = sum((sum(q, Vector()) / len(q) for q in poses), Vector()) / FRAMES - sum(still, Vector()) / len(still); floor = min(p.z for q in poses for p in q)
    new = copy_of(ob, f"person{n}", still); new.shape_key_add(name="Basis")
    for k, q in enumerate(poses):
        key = new.shape_key_add(name=f"walk{k}")
        for d, p in zip(key.data, q): d.co = p - Vector((middle.x, middle.y, floor))
    print("KISI", n, len(ob.data.vertices), "nokta", len(ob.data.polygons), "yüz, boy", round(max(p.z for p in still), 2), "döngü", round(path.length, 2), "m, ayak yüksekliği", [round(min(p.z for p in q) - floor, 3) for q in poses])
    return new


def seated(ob, arm, n):
    """Oturan kişi: kalça ortası sıfırda, uyluğun altı koltukta."""
    reset(arm); (drive if n == DRIVER else sit)(arm); turn = turn_to_front(arm); hip = head(arm, "Pelvis")
    pts = [turn @ (p - hip) for p in points_of(ob)]
    low = min(p.z for p in pts if abs(p.x) < .2 and -.12 < p.y < .15)
    print("OTURAN", n, [(round(min(p[a] for p in pts), 2), round(max(p[a] for p in pts), 2)) for a in range(3)], round(low, 2))
    return copy_of(ob, "driver" if n == DRIVER else f"sit{n}", [p - Vector((0, 0, low)) for p in pts])


def load(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=str(path)); return [o for o in bpy.data.objects if o not in before]


bpy.ops.wm.read_factory_settings(use_empty=True)
skin = bpy.data.materials.new("people"); made, walks = [], {}
for key in ("Female", "Male"):
    walks[key] = next(o for o in load(Path(folder) / f"{key[0].lower()}_walk.fbx") if o.type == "ARMATURE")
for n, name in enumerate(PEOPLE):
    bpy.ops.object.select_all(action="DESELECT")
    objects = load(Path(folder) / f"{name}__{name}.fbx"); arm = next(o for o in objects if o.type == "ARMATURE"); ob = next(o for o in objects if o.type == "MESH")
    for part in KEEP:
        for path in Path(folder).glob(f"{name}__*_{part}_color.tga"): paint(part, n, path)
    if arm.animation_data: arm.animation_data_clear()
    lay_uv(ob.data, n); bpy.ops.object.select_all(action="DESELECT"); ob = reduce(ob)
    made += [walking(ob, arm, n, walks[name.split("_")[0]]), seated(ob, arm, n)]
image = bpy.data.images.new("sheet", WIDTH, HEIGHT, alpha=True); image.alpha_mode = "CHANNEL_PACKED"; image.pixels.foreach_set(atlas.ravel()); image.filepath_raw = sheet; image.file_format = "PNG"; image.save()
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/people.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_morph=True, export_morph_normal=False, export_tangents=False)
print("YAZILDI", out.stat().st_size // 1024, "KB")
