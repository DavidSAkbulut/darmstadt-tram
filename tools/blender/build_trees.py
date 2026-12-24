"""Üretilen ağaçları oyun için hafifletip models/trees.glb'ye, yaprak ve kabuk dokularını textures/ altına yazar.
blender -b --factory-startup -P tools/blender/build_trees.py -- <ez.json> <ez-tree assets klasörü> <ara çıktı klasörü>
Kaynak: tools/tree_shapes.mjs (EZ-Tree, MIT). Ara çıktılar leaves.png ve bark.png, webp'ye çevrilir.
Her tür için yakın (barkN, leavesN), uzak (far…) ve çok uzak (dot…) model; doku gözü sırası: meşe, dişbudak, ıhlamur."""
import json, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
source, assets, out = (Path(p) for p in sys.argv[sys.argv.index("--") + 1:][:3])
HEIGHT, CLEAR, CELL = 9.6, 2.7, 1024  # metre: ağacın boyu, taç altı boşluğu; doku gözü
SLOTS = {"oak": 0, "ash": 1, "limeA": 2, "limeB": 2}
# Uzak modeller: kaç karttan biri kalır, kart kaç kat büyür, gövdenin kalan payı
LEVELS = dict(far=(4, 1.8, .07), dot=(16, 3.2, .012))
bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {n: bpy.data.materials.new(n) for n in ("bark", "leaves")}


def mesh(name, kind, points, faces, uvs, normals=None):
    me = bpy.data.meshes.new(name); me.from_pydata(points.tolist(), [], faces.tolist()); me.materials.append(mats[kind])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", uvs[faces.ravel()].astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if normals is not None: me.normals_split_custom_set_from_vertices(normals.tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def thin(ob, ratio):
    bpy.context.view_layer.objects.active = ob; mod = ob.modifiers.new("less", "DECIMATE"); mod.ratio = ratio; bpy.ops.object.modifier_apply(modifier="less")


def arrays(part, scale):
    p, uv = np.array(part["p"]).reshape(-1, 3) * scale, np.array(part["uv"], np.float64).reshape(-1, 2)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1), uv, np.array(part["i"]).reshape(-1, 3)


def crown(n, name, cards, uv, slot, middle):
    """cards: (k, 4, 3). Yaprak yönleri taçtan dışarı bakar; ışık yumuşak dağılır."""
    points = cards.reshape(-1, 3); quads = np.arange(len(points)).reshape(-1, 4)[:, [0, 1, 2, 3]]
    out = points - middle; out /= np.linalg.norm(out, axis=1, keepdims=True); out[:, 2] += 1.1; out /= np.linalg.norm(out, axis=1, keepdims=True)  # göğe doğru yatık: arka yüz kararmaz
    flat = uv.reshape(-1, 2).copy(); flat[:, 0] = (slot + np.clip(flat[:, 0], .004, .996)) / 3
    return mesh(name, "leaves", points, quads, flat, out)


def leaf_atlas():
    """Üç dalı yan yana koyar; kavak yaprağı yeşile döner, saydam yerlere komşu renk yayılır."""
    sheet = np.zeros((CELL, CELL * 3, 4), np.float32)
    for k, name in enumerate(("oak", "ash", "aspen")):
        image = bpy.data.images.load(str(assets / f"leaves/{name}_color.png")); image.alpha_mode = "CHANNEL_PACKED"; image.scale(CELL, CELL)
        px = np.empty(CELL * CELL * 4, np.float32); image.pixels.foreach_get(px); px = px.reshape(CELL, CELL, 4)
        if name == "aspen":
            light = px[..., :3] @ np.array([.45, .5, .05], np.float32)
            px[..., :3] = light[..., None] * np.array([.56, .78, .27], np.float32)
        solid = px[..., 3] > .5; px[~solid, :3] = px[solid, :3].mean(0); sheet[:, k * CELL:(k + 1) * CELL] = px
    save("leaves", sheet)


def save(name, px):
    h, w = px.shape[:2]; image = bpy.data.images.new(name, w, h, alpha=True); image.alpha_mode = "CHANNEL_PACKED"
    image.pixels.foreach_set(px.ravel()); image.filepath_raw = str(out / f"{name}.png"); image.file_format = "PNG"; image.save()


made = []
for n, tree in enumerate(json.loads(source.read_text())):
    scale = HEIGHT / tree["h"]; slot = SLOTS[tree["name"]]
    p, uv, faces = arrays(tree["branches"], scale); near = mesh(f"bark{n}", "bark", p, faces, uv); thin(near, .42)
    trunks = [mesh(f"{name}bark{n}", "bark", p, faces, uv) for name in LEVELS]
    for trunk, (_, _, ratio) in zip(trunks, LEVELS.values()): thin(trunk, ratio)
    p, uv, _ = arrays(tree["leaves"], scale); cards, uv = p.reshape(-1, 4, 3), uv.reshape(-1, 4, 2)
    keep = cards[..., 2].min(1) > CLEAR; cards, uv = cards[keep], uv[keep]
    middle = np.array([0, 0, HEIGHT * .5])
    made += [near, *trunks, crown(n, f"leaves{n}", cards, uv, slot, middle)]
    for name, (step, grow, _) in LEVELS.items():
        some = cards[::step]; c = some.mean(1, keepdims=True); made.append(crown(n, f"{name}leaves{n}", c + (some - c) * grow, uv[::step], slot, middle))
    print("AGAC", tree["name"], [len(o.data.polygons) for o in made[-6:]], "taç", [round(float(np.ptp(cards[..., a])), 1) for a in range(3)])
leaf_atlas()
for o in made: o.select_set(True)
path = ROOT / "models/trees.glb"
bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_tangents=False)
print("YAZILDI", path.stat().st_size // 1024, "KB")
