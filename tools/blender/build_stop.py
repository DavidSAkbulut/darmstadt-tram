"""Durak direği ve bayrak tabela: models/stop.glb. Dokular ham olarak <klasör>'e yazılır, tools/stop_sheet.py temizler.
blender -b -P tools/blender/build_stop.py -- <hnv_haltestellenschild.glb> <klasör>
Kaynak (CC BY 4.0): "HNV Haltestellenschild" iStanley. Ön yüz -Y'dir (oyunda +Z)."""
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
SOURCE, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
# ad: (nesneler, doku, atlasın yatay başlangıcı, direğin x konumu); atlas yan yana iki kare
PIECES = {"stele": (("Object_11",), "Image_2", 0, 2.0), "flag": (("Object_5", "Object_6"), "Image_4", .5, 0)}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE); bpy.context.view_layer.update()
made = []; material = bpy.data.materials.new("stop")
for name, (sources, image, offset, x) in PIECES.items():
    img = bpy.data.images[image]; img.scale(2048, 2048); img.filepath_raw = str(Path(OUT) / f"{name}.png"); img.file_format = "PNG"; img.save()
    parts = []
    for source in sources:
        ob = bpy.data.objects[source]; me = ob.data.copy(); me.transform(Matrix.Translation(Vector((-x, 0, 0))) @ ob.matrix_world)
        layer = me.uv_layers[0]; layer.name = "UVMap"
        for l in layer.data: l.uv = (offset + min(max(l.uv.x, 0), 1) / 2, l.uv.y)
        for a in [a.name for a in me.color_attributes]: me.color_attributes.remove(me.color_attributes[a])
        me.materials.clear(); part = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(part); parts.append(part)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    parts[0].name = name; parts[0].data.materials.append(material); made.append(parts[0])
    print("PARCA", name, len(parts[0].data.polygons), [round(d, 2) for d in parts[0].dimensions])
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
out = ROOT / "models/stop.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_materials="PLACEHOLDER")
print("YAZILDI", out.stat().st_size // 1024, "KB")
