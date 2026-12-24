"""Yürüyen insanları tek dosyada toplar. blender -b -P tools/blender/build_people.py -- <low_detail_animated_crowd.glb>
Her kişi: temel biçim ayakta duruş (yürüyüş döngüsünün ortalaması), 6 morph hedefi yürüyüşün kareleri.
Oturanlar: sitN, aynı kişinin oturma pozu; sıfır noktası koltuk yüzeyi. Herkes +Y yönüne bakar (three.js'te -Z).
Kaynak: "Low Detail Animated Crowd", Shahriar Shahrabi, CC BY 4.0."""
import math, sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pose_sit import facing, head, sit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
source = sys.argv[sys.argv.index("--") + 1]
PICK, FRAMES, HEIGHT = (0, 2, 3, 5, 7, 9, 12, 16), 6, 1.74

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
scene = bpy.context.scene
people = sorted((o for o in scene.objects if o.type == "MESH" and o.find_armature()), key=lambda o: o.name)
fps = scene.render.fps / scene.render.fps_base
end = 1.2 * fps


def sample(ob, time):
    """Verilen anda dünya konumları; adımın ilerlemesi çıkarılır."""
    scene.frame_set(int(time), subframe=time % 1)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    points = [ev.matrix_world @ v.co for v in me.vertices]; ev.to_mesh_clear()
    return points


def turn_to_front(arm):
    ahead, _ = facing(arm)
    return Matrix.Rotation(math.atan2(ahead.x, ahead.y), 3, "Z")


def seated(ob, n, size):
    """Oturan kişi: kalça ortası sıfırda, uyluğun altı koltukta."""
    arm = ob.find_armature()
    if arm.animation_data: arm.animation_data.action = None
    sit(arm); turn = turn_to_front(arm); hip = head(arm, "Hips")
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    pts = [turn @ (ev.matrix_world @ v.co - hip) * size for v in me.vertices]; ev.to_mesh_clear()
    low = min(p.z for p in pts if abs(p.x) < .2 and -.12 < p.y < .15)
    new = bpy.data.objects.new(f"sit{n}", ob.data.copy()); scene.collection.objects.link(new)
    for v, p in zip(new.data.vertices, pts): v.co = (p.x, p.y, p.z - low)
    new.modifiers.clear(); print("OTURAN", n, [(round(min(p[a] for p in pts), 2), round(max(p[a] for p in pts), 2)) for a in range(3)], round(low, 2))
    return new


def centred(points):
    low, high = min(p.z for p in points), max(p.z for p in points)
    top = [p for p in points if p.z > low + (high - low) * .8]
    c = sum(top, Vector()) / len(top)
    return [Vector((p.x - c.x, p.y - c.y, p.z)) for p in points]


made = []
for n, index in enumerate(PICK):
    ob = people[index]
    poses = [centred(sample(ob, end * k / FRAMES)) for k in range(FRAMES)]
    turn = turn_to_front(ob.find_armature()); poses = [[turn @ p for p in q] for q in poses]
    floor = min(p.z for pose in poses for p in pose)
    mean = [sum((pose[i] for pose in poses), Vector()) / FRAMES for i in range(len(poses[0]))]
    stand = min(p.z for p in mean)
    size = HEIGHT / (max(p.z for p in mean) - floor)
    me = ob.data.copy(); me.name = f"person{n}"
    if me.shape_keys: raise SystemExit("beklenmeyen biçim anahtarı")
    new = bpy.data.objects.new(f"person{n}", me); scene.collection.objects.link(new)
    for v, p in zip(me.vertices, mean): v.co = (p.x * size, p.y * size, (p.z - stand) * size)
    new.shape_key_add(name="Basis")
    for k, pose in enumerate(poses):
        key = new.shape_key_add(name=f"walk{k}")
        for d, p in zip(key.data, pose): d.co = (p.x * size, p.y * size, (p.z - floor) * size)
    made += [new, seated(ob, n, size)]
    s = [round(max(p[a] for p in mean) - min(p[a] for p in mean), 2) for a in range(3)]
    print("KISI", n, ob.name, len(me.vertices), "ölçü", s, "adım", [round(max(p.y for p in q) - min(p.y for p in q), 2) for q in poses], [round(max(p.x for p in q) - min(p.x for p in q), 2) for q in poses])

bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/people.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_morph=True, export_morph_normal=False, export_image_format="JPEG", export_jpeg_quality=80)
print("YAZILDI", out.stat().st_size // 1024, "KB")
