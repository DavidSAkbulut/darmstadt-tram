"""Dört aracın aynı ölçekte yan görünüşü (saydam zemin). blender -b -P tools/blender/side_views.py -- <çıktı klasörü>"""
import json, math, sys
from pathlib import Path
import bpy
ROOT = Path(__file__).resolve().parents[2]; out = Path(sys.argv[sys.argv.index("--") + 1])
SPECS = json.loads((ROOT / "models/trams.json").read_text("utf8")); LENGTH, HEIGHT, PX = 45.0, 6.4, 36
for vid, spec in SPECS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(ROOT / f"models/{vid}.glb")); obs = {o.name.split(".")[0]: o for o in bpy.data.objects}
    mods = spec["modules"]; total = mods[-1]["rear"]
    def put(name, s):
        o = obs.get(name)
        if o: o.rotation_mode = "XYZ"; o.rotation_euler = (0, 0, 0); o.location = (0, -s, 0)
    for i, m in enumerate(mods):
        put(f"mod{i}", (m["front"] + m["rear"]) / 2)
        if i: put(f"bellow{i - 1}", (mods[i - 1]["rear"] + m["front"]) / 2)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = LENGTH; c = bpy.data.objects.new("c", cam); sc.collection.objects.link(c); sc.camera = c
    c.location = (40, -LENGTH / 2 + .5, HEIGHT / 2 - .15); c.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    for rot, e in (((.7, .5, .3), 3.2), ((1.1, 0, 1.3), 1.4)):
        l = bpy.data.lights.new("s", "SUN"); l.energy = e; o = bpy.data.objects.new("s", l); o.rotation_euler = rot; sc.collection.objects.link(o)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.6, .7, .9, 1); bg.inputs[1].default_value = .5
    ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]; sc.render.engine = next(e for e in ids if "EEVEE" in e)
    sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -.35; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = int(LENGTH * PX), int(HEIGHT * PX); sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = str(out / f"side_{vid}.png"); bpy.ops.render.render(write_still=True); print("YAN", vid, round(total, 2), flush=True)
