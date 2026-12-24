"""Aynı sahneyi sekiz adımda kurar: 1 model, 2 düz renk, 3 doku, 4 yüzey, 5 ışık, 6 sis, 7 yağmur, 8 son işleme.
blender -b -P tools/blender/scene_steps.py -- <çıktı klasörü> [adımlar, ör. 1,5,8] [genişlik]"""
import json, math, random, sys
from pathlib import Path
import bpy, numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1:]
out = Path(args[0]); steps = [int(x) for x in args[1].split(",")] if len(args) > 1 else list(range(1, 9)); W = int(args[2]) if len(args) > 2 else 1600
M = json.loads((ROOT / "data/map.json").read_text("utf8")); L = json.loads((ROOT / "models/trams.json").read_text("utf8"))["ST15"]
random.seed(4)
# oyun (x, z) -> Blender (x, -z)
pts = [Vector((x, -z)) for x, z in M["routes"]["out"]["pts"]]
dist = [0.0]
for a, b in zip(pts, pts[1:]): dist.append(dist[-1] + (b - a).length)
def at(s):
    i = max(0, min(len(pts) - 2, next((k for k, d in enumerate(dist) if d > s), len(pts)) - 1)); a, b = pts[i], pts[i + 1]; l = (b - a).length
    d = (b - a) / l; return a + d * (s - dist[i]), d
TRAM_S = 1752.0; C, D = at(TRAM_S); R = Vector((D.y, -D.x))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; col = sc.collection
mats, steps_data = {}, {}

def mat(name, rgb, rough=.8, metal=0.0, tex=None, scale=5.0, emit=None, power=0.0, alpha=1.0, flat=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Alpha"].default_value = alpha
    b.inputs["Base Color"].default_value = (*rgb, 1)
    mats[name] = dict(m=m, b=b, rgb=rgb, rough=rough, tex=tex, scale=scale, emit=emit, power=power, alpha=alpha, flat=flat or rgb); return m

def img(nt, name, vec, data=True):
    n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(str(ROOT / f"textures/{name}.webp"), check_existing=True)
    if data: n.image.colorspace_settings.name = "Non-Color"
    nt.links.new(vec, n.inputs[0]); return n.outputs[0]

def mix(nt, kind, a, b, fac):
    n = nt.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = kind
    f, x, y = n.inputs[0], n.inputs[6], n.inputs[7]
    for sock, v in ((f, fac), (x, a), (y, b)):
        if hasattr(v, "links"): nt.links.new(v, sock)
        else: sock.default_value = v if sock is f else (*v, 1)
    return n.outputs[2]

def ramp(nt, v, a, b, lo=0.0, hi=1.0):
    n = nt.nodes.new("ShaderNodeMapRange"); nt.links.new(v, n.inputs[0]); n.interpolation_type = "SMOOTHSTEP"
    for i, x in zip((1, 2, 3, 4), (a, b, lo, hi)): n.inputs[i].default_value = x
    return n.outputs[0]

def apply_step(step):
    """Her adım bir öncekinin üstüne eklenir."""
    for name, d in mats.items():
        nt, b = d["m"].node_tree, d["b"]
        for l in list(b.inputs["Base Color"].links) + list(b.inputs["Roughness"].links) + list(b.inputs["Normal"].links): nt.links.remove(l)
        b.inputs["Base Color"].default_value = (*((.62, .61, .59) if step == 1 else d.get("flat", d["rgb"])), 1)
        b.inputs["Roughness"].default_value = .85 if step < 4 else d["rough"]
        b.inputs["Metallic"].default_value = d.get("metal", 0) if step >= 4 else 0
        b.inputs["Alpha"].default_value = 1.0 if step < 4 else d["alpha"]
        b.inputs["Emission Strength"].default_value = d["power"] if step >= 5 and d["emit"] else 0
        if d["emit"]: b.inputs["Emission Color"].default_value = (*d["emit"], 1)
        if step >= 3 and d["tex"]:
            tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / d["scale"],) * 3
            src = tc.outputs["Object"] if d["tex"] != "wall" else tc.outputs["UV"]; nt.links.new(src, mp.inputs[0]); v = mp.outputs[0]
            if d["tex"] == "wall" or d["tex"] == "paint":
                g = nt.nodes.new("ShaderNodeSeparateColor")
                if d["tex"] == "paint": nt.links.new(tc.outputs["UV"], mp.inputs[0])
                nt.links.new(img(nt, "grime", v), g.inputs[0])
                k = .75 if d["tex"] == "wall" else .4
                c = mix(nt, "MIX", d["rgb"], [x * .32 for x in d["rgb"]], ramp(nt, g.outputs[0], .15, 1, 0, k)); c = mix(nt, "MULTIPLY", c, (.35, .32, .3), ramp(nt, g.outputs[1], .62, .32, 0, k)); c = mix(nt, "MIX", c, (.03, .03, .03), ramp(nt, g.outputs[2], .3, .9, 0, k))
                nt.links.new(c, b.inputs["Base Color"])
            else:
                c = mix(nt, "MULTIPLY", img(nt, d["tex"], v), d["rgb"], 1.0)
                nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs[0].default_value = 1.0; nt.links.new(img(nt, d["tex"] + "_n", v), nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
                if step >= 4:
                    mp2 = nt.nodes.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (1 / 13,) * 3; nt.links.new(tc.outputs["Object"], mp2.inputs[0]); s = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(img(nt, "puddle", mp2.outputs[0]), s.inputs[0])
                    w = ramp(nt, s.outputs[0], .12, .6); nt.links.new(ramp(nt, s.outputs[0], .12, .6, .36, .03), b.inputs["Roughness"]); c = mix(nt, "MULTIPLY", c, (.38, .4, .44), ramp(nt, s.outputs[0], .0, .5, .7, 1)); nt.links.new(ramp(nt, s.outputs[0], .12, .6, .9, .06), nm.inputs[0])
                nt.links.new(c, b.inputs["Base Color"])

def mesh(name, verts, faces, m, uvs=None, idx=None, all_mats=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    for x in (all_mats or [m]): me.materials.append(x)
    if idx: me.polygons.foreach_set("material_index", idx)
    if uvs: me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for uv in uvs for c in uv])
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); return ob

# ---------------------------------------------------------------- zemin ve ray
mat("ground", (.72, .7, .68), tex="paving", scale=5.6, flat=(.36, .34, .31)); mat("bed", (.7, .68, .66), tex="cobble", scale=3.4, flat=(.2, .19, .18)); mat("road", (.62, .63, .65), tex="asphalt", scale=8, flat=(.1, .1, .11))
mat("rail", (.5, .52, .54), .18, 1.0); mats["rail"]["metal"] = 1.0; mat("platform", (.85, .83, .8), tex="paving", scale=3, flat=(.5, .48, .44))
o = C; S = 220
mesh("ground", [(o.x - S, o.y - S, -.004), (o.x + S, o.y - S, -.004), (o.x + S, o.y + S, -.004), (o.x - S, o.y + S, -.004)], [(0, 1, 2, 3)], mats["ground"]["m"])
from mathutils.geometry import tessellate_polygon
def flat(rings, z, m, name):
    v = [Vector((x, -y, z)) for r in rings for x, y in r]; tri = tessellate_polygon([[Vector((x, -y, 0)) for x, y in r] for r in rings])
    ob = mesh(name, v, tri, m)
    if ob.data.polygons and sum(p.normal.z * p.area for p in ob.data.polygons) < 0: ob.data.flip_normals()
near = lambda p, r: math.hypot(p[0] - o.x, -p[1] - o.y) < r
for rings in M["ground"]["road"]:
    if any(near(p, 150) for p in rings[0]): flat(rings, .002, mats["road"]["m"], "road")
def strip(line, off, w, z, m):
    v, f = [], []
    for i, p in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]; d = (b - a).normalized(); r = Vector((d.y, -d.x))
        for k in (off - w / 2, off + w / 2): v.append((p.x + r.x * k, p.y + r.y * k, z))
        if i: f.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
    ob = mesh("strip", v, f, m); 
    if ob.data.polygons and ob.data.polygons[0].normal.z < 0: ob.data.flip_normals()
for t in M["tracks"]:
    ln = [Vector((x, -z)) for x, z in t]
    if len(ln) > 1 and any((p - o).length < 170 for p in ln):
        strip(ln, 0, 3.0, .004, mats["bed"]["m"])
        for s in (-.53, .53): strip(ln, s, .07, .012, mats["rail"]["m"])
for rings in M["platforms"]:
    if not any(near(p, 120) for p in rings[0]): continue
    flat(rings, .25, mats["platform"]["m"], "platform"); r = rings[0]; v, f = [], []
    for i, (x, y) in enumerate(r): v += [(x, -y, 0), (x, -y, .25)]; j = (i + 1) % len(r); f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    mesh("edge", v, f, mats["platform"]["m"])

# ---------------------------------------------------------------- binalar: duvar + pencere
PLASTER = [(.62, .55, .43), (.68, .64, .55), (.55, .42, .29), (.5, .47, .42), (.6, .49, .34)]
for i, c in enumerate(PLASTER): mat(f"wall{i}", c, .9, tex="wall", scale=9)
mat("roof", (.16, .085, .06), .7); mat("roof_flat", (.12, .125, .13), .8); mat("frame", (.7, .69, .66), .6); mat("dark_glass", (.02, .03, .045), .04)
LIT = [(1, .52, .18), (1, .68, .36), (1, .84, .62), (.75, .88, 1)]
for i, c in enumerate(LIT): mat(f"lit{i}", (.1, .13, .16), .08, emit=c, power=5.5)
for bi, b in enumerate(M["buildings"]):
    r = b["r"][0]
    if b.get("m") or b["h"] < 4 or not any(near(p, 185) for p in r): continue
    ring = [Vector((x, -y)) for x, y in r]
    if sum(a.x * c.y - c.x * a.y for a, c in zip(ring, ring[1:] + ring[:1])) < 0: ring.reverse()
    pitched = b.get("rs") not in (None, "flat"); eave = b["h"] - (b.get("rh") or 0) if pitched else b["h"]
    V, F, U, I = [], [], [], []; names = [f"wall{bi % 5}", "frame", "dark_glass", "lit0", "lit1", "lit2", "lit3", "roof", "roof_flat"]
    def quad(p, m, uv=((0, 0),) * 4): n = len(V); V.extend(p); F.append((n, n + 1, n + 2, n + 3)); U.extend(uv); I.append(m)
    shop = any(near(p, 120) for p in r) and bi % 3
    for a, c in zip(ring, ring[1:] + ring[:1]):
        l = (c - a).length
        if l < .3: continue
        d = (c - a) / l; nrm = Vector((d.y, -d.x)); P = lambda u, z, k=0: (a.x + d.x * u + nrm.x * k, a.y + d.y * u + nrm.y * k, z)
        quad([P(0, 0), P(l, 0), P(l, eave), P(0, eave)], 0, [(0, 0), (l, 0), (l, eave), (0, eave)])
        nb = int((l - .6) // 2.75)
        for k in range(nb):
            w = (l - .6) / nb; z = 0.0; fl = 0
            while z + 3.0 < eave:
                g = fl == 0; fh = 4.0 if g else 3.2; m = (.12 if g and shop else .3) * w; z0, z1 = (.45, 3.2) if g and shop else (1.0, 2.6)
                u0, u1 = .3 + k * w + m, .3 + (k + 1) * w - m; q = random.random(); lit = q < (.8 if g and shop else .34); mi = 3 + random.choice([0, 1, 1, 2, 3 if bi % 4 == 0 else 1]) if lit else 2
                quad([P(u0 - .09, z + z0 - .09, .03), P(u1 + .09, z + z0 - .09, .03), P(u1 + .09, z + z1 + .09, .03), P(u0 - .09, z + z1 + .09, .03)], 1)
                quad([P(u0, z + z0, .05), P(u1, z + z0, .05), P(u1, z + z1, .05), P(u0, z + z1, .05)], mi)
                uc = (u0 + u1) / 2; quad([P(uc - .03, z + z0, .07), P(uc + .03, z + z0, .07), P(uc + .03, z + z1, .07), P(uc - .03, z + z1, .07)], 1)
                z += fh; fl += 1
    cen = sum(ring, Vector((0, 0))) / len(ring)
    if pitched and len(ring) < 14:
        ax = max(zip(ring, ring[1:] + ring[:1]), key=lambda e: (e[1] - e[0]).length); d = (ax[1] - ax[0]).normalized(); us = [(p - cen).dot(d) for p in ring]; vs = [(p - cen).dot(Vector((-d.y, d.x))) for p in ring]; hw = (max(vs) - min(vs)) / 2; lo, hi = min(us) + hw, max(us) - hw
        if lo > hi: lo = hi = (lo + hi) / 2
        rid = lambda p: cen + d * max(lo, min(hi, (p - cen).dot(d)))
        for a, c in zip(ring, ring[1:] + ring[:1]): x, y = rid(c), rid(a); quad([(a.x, a.y, eave), (c.x, c.y, eave), (x.x, x.y, b["h"]), (y.x, y.y, b["h"])], 7)
    else:
        n = len(V); V.extend((p.x, p.y, eave) for p in ring); U.extend([(0, 0)] * 0)
        for t in tessellate_polygon([[Vector((p.x, p.y, 0)) for p in ring]]): F.append(tuple(n + k for k in t)); U.extend([(0, 0)] * 3); I.append(8)
    mesh("building", V, F, None, U, I, [mats[n]["m"] for n in names])

# ---------------------------------------------------------------- Langer Ludwig
mat("stone", (.42, .19, .12), .85, tex="wall", scale=6); mat("bronze", (.08, .2, .16), .45); mx, my = M["monument"][0], -M["monument"][1]
def prim(kind, m, loc, **k):
    getattr(bpy.ops.mesh, f"primitive_{kind}_add")(location=loc, **k); ob = bpy.context.object; ob.data.materials.append(mats[m]["m"])
    if kind != "cube":
        for p in ob.data.polygons: p.use_smooth = True
        ob.data.set_sharp_from_angle(angle=.7)
    return ob
for s, z, h in ((9, .25, .5), (7.6, .75, .5), (5.4, 3.4, 5), (6, 6.1, .5), (4.6, 31.5, .45)): prim("cube", "stone", (mx, my, z), size=1).scale = (s, s, h)
prim("cone", "stone", (mx, my, 18.8), radius1=1.75, radius2=1.42, depth=25, vertices=32); prim("cylinder", "stone", (mx, my, 32.6), radius=1.2, depth=1.9); prim("cone", "bronze", (mx, my, 35.6), radius1=1, radius2=.55, depth=4.2); prim("uv_sphere", "bronze", (mx, my, 38.3), radius=.55)

# ---------------------------------------------------------------- direkler, lambalar, tel
mat("pole", (.05, .07, .065), .5); mat("bulb", (.8, .75, .6), .4, emit=(1, .62, .28), power=60); lamps = []
wires = []
for i, (x, z, tx, tz) in enumerate(M["poles"]):
    p, t = Vector((x, -z)), Vector((tx, -tz))
    if (p - o).length > 200: continue
    prim("cylinder", "pole", (*p, 3.6), radius=.09, depth=7.2, vertices=12); d = (t - p).normalized(); h = p + d * 1.4; wires += [((*p, 6.6), (*t, 6.45)), ((*p, 5.9), (*t, 5.6)), ((*p, 7), (*h, 7.02))]
    if True:
        a = prim("cube", "pole", (*h, 7.03), size=1); a.scale = (.65, .26, .1); a.rotation_euler.z = math.atan2(d.y, d.x); a = prim("cube", "bulb", (*h, 6.96), size=1); a.scale = (.52, .19, .04); a.rotation_euler.z = math.atan2(d.y, d.x)
        l = bpy.data.lights.new("lamp", "SPOT"); l.energy = 0; l.color = (1, .6, .27); l.spot_size = 2.1; l.spot_blend = .7; l.shadow_soft_size = .15; l.use_shadow = (p - o).length < 60; ob = bpy.data.objects.new("lamp", l); ob.location = (*h, 6.9); col.objects.link(ob); lamps.append((l, 1500))
for t in M["tracks"]:
    ln = [Vector((x, -z)) for x, z in t]; wires += [((*a, 5.55), (*b, 5.55)) for a, b in zip(ln, ln[1:]) if (a - o).length < 170]
cu = bpy.data.curves.new("wires", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = .014
for a, b in wires: s = cu.splines.new("POLY"); s.points.add(1); s.points[0].co = (*a, 1); s.points[1].co = (*b, 1)
cu.materials.append(mats["pole"]["m"]); col.objects.link(bpy.data.objects.new("wires", cu))

# ---------------------------------------------------------------- ağaçlar ve ST15
mat("leaf", (.055, .1, .03), .8); mat("bark", (.07, .05, .035), .9); tex = bpy.data.textures.new("leaf", "CLOUDS"); tex.noise_scale = .55
for x, z in M["trees"]:
    p = Vector((x, -z))
    if not 9 < (p - o).length < 130 or abs((p - o).dot(R)) < 4 and (p - o).dot(D) > 0: continue
    prim("cone", "bark", (*p, 2), radius1=.2, radius2=.1, depth=4, vertices=8)
    for k in range(3):
        t = prim("ico_sphere", "leaf", (p.x + random.uniform(-1, 1), p.y + random.uniform(-1, 1), 4.8 + k * .9), subdivisions=4, radius=random.uniform(1.4, 2)); md = t.modifiers.new("d", "DISPLACE"); md.texture = tex; md.strength = 1.5
before = set(bpy.data.objects); mb = set(bpy.data.materials); bpy.ops.import_scene.gltf(filepath=str(ROOT / "models/ST15.glb")); new = {x.name.split(".")[0]: x for x in set(bpy.data.objects) - before}
angle = lambda a, b: math.atan2((a - b).y, (a - b).x) - math.pi / 2
for i, m in enumerate(L["modules"]):
    a, b = at(TRAM_S - m["front"])[0], at(TRAM_S - m["rear"])[0]; n = new[f"mod{i}"]; n.rotation_mode = "XYZ"; n.location = (*((a + b) / 2), 0); n.rotation_euler = (0, 0, angle(a, b))
for i in range(4):
    c, d = at(TRAM_S - (L["modules"][i]["rear"] + L["modules"][i + 1]["front"]) / 2); n = new[f"bellow{i}"]; n.rotation_mode = "XYZ"; n.location = (*c, 0); n.rotation_euler = (0, 0, math.atan2(d.y, d.x) - math.pi / 2)
EMIT = {"lamp_head": ((1, .92, .78), 40), "lamp_tail": ((1, .05, .03), 6), "ceiling_light": ((1, .92, .78), 9), "inner": ((1, .88, .68), .55), "seat": ((.4, .45, .55), .1), "pole": ((1, .7, .2), .25)}
for m in set(bpy.data.materials) - mb:
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b: continue
    n = m.name.split(".")[0]; glass = n.startswith("glass"); e = EMIT.get(n)
    for l in list(b.inputs["Alpha"].links): m.node_tree.links.remove(l)
    mats["tram_" + n] = dict(m=m, b=b, rgb=tuple(b.inputs["Base Color"].default_value)[:3], rough=.04 if glass else .2 if n in ("yellow", "black") else b.inputs["Roughness"].default_value, tex="paint" if n in ("yellow", "black") else None, scale=.9, emit=e and e[0], power=e[1] if e else 0, alpha=.35 if glass else 1.0)
text = bpy.data.curves.new("dest", "FONT"); text.body = "2  Schloss"; text.size = .21; text.align_x = "CENTER"; text.align_y = "CENTER"; mat("led", (.05, .05, .05), .5, emit=(1, .9, .7), power=7); text.materials.append(mats["led"]["m"]); new["mod0"]
tob = bpy.data.objects.new("dest", text); col.objects.link(tob); dst = new["dest_front"]; bpy.context.view_layer.update(); q = dst.matrix_world
vs = [q @ v.co for v in dst.data.vertices]; ce = sum(vs, Vector()) / len(vs); nr = Vector((D.x, D.y, .35)).normalized(); rt = Vector((-D.y, D.x, 0)); up = nr.cross(rt).normalized()
tob.matrix_world = Matrix.Translation(ce + nr * .05) @ Matrix((rt, up, nr)).transposed().to_4x4()
F, FD = at(TRAM_S); heads = []
for s in (-.75, .75):
    l = bpy.data.lights.new("head", "SPOT"); l.energy = 0; l.color = (1, .9, .74); l.volume_factor = .12; l.spot_size = .75; l.spot_blend = .8; l.shadow_soft_size = .05; ob = bpy.data.objects.new("head", l); p = F + FD * .45 + R * s; ob.location = (*p, .9); t = Vector((FD.x, FD.y, -.07)); ob.rotation_euler = t.to_track_quat("-Z", "Y").to_euler(); col.objects.link(ob); heads.append((l, 4200))

# ---------------------------------------------------------------- kamera, dünya, sis, yağmur
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); col.objects.link(co); sc.camera = co; cam.lens = 30
cp = F + FD * 10.5 + R * 4.3; co.location = (*cp, 1.35); look = Vector((*(F - FD * 9 - R * .6), 3.0)); co.rotation_euler = (look - co.location).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
sun = bpy.data.lights.new("sun", "SUN"); so = bpy.data.objects.new("sun", sun); so.rotation_euler = (.85, .15, 2.4 + math.atan2(D.y, D.x)); sun.angle = .05; col.objects.link(so)
fog = prim("cube", "pole", (o.x, o.y, 30), size=1); fog.scale = (420, 420, 62); fog.data.materials.clear(); fm = bpy.data.materials.new("fog"); fm.use_nodes = True; nt = fm.node_tree; nt.nodes.clear(); vo = nt.nodes.new("ShaderNodeVolumeScatter"); vo.inputs["Color"].default_value = (.72, .82, 1, 1); vo.inputs["Density"].default_value = .011; vo.inputs["Anisotropy"].default_value = .45; oo = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(vo.outputs[0], oo.inputs["Volume"]); fog.data.materials.append(fm)
mat("drop", (.75, .85, 1), .2, emit=(.55, .7, 1), power=.32, alpha=.3); V, FF = [], []
inv = co.matrix_basis.copy()
for _ in range(2600):
    dep = random.uniform(1.6, 26); p = inv @ Vector((random.uniform(-.75, .75) * dep, random.uniform(-.45, .45) * dep, -dep))
    if p.z < .2: continue
    ln = random.uniform(.18, .42); wd = .0017 + dep * .00022; r3 = inv.to_3x3() @ Vector((wd, 0, 0)); a = Vector((.09, .03, -1)) * ln; n = len(V); V += [p - r3, p + r3, p + r3 + a, p - r3 + a]; FF.append((n, n + 1, n + 2, n + 3))
rain = mesh("rain", V, FF, mats["drop"]["m"])
V, FF = [], []
for _ in range(420):
    p = cp - FD * random.uniform(1.2, 20) + R * random.uniform(-9, 5); r = random.uniform(.025, .12); n = len(V); k = 20
    for i in range(k):
        for q in (r, r * .86): V.append((p.x + math.cos(i / k * 6.283) * q, p.y + math.sin(i / k * 6.283) * q, .016))
    FF += [(n + 2 * i, n + 2 * i + 1, n + (2 * i + 3) % (2 * k), n + (2 * i + 2) % (2 * k)) for i in range(k)]
rings = mesh("rings", V, FF, mats["drop"]["m"])

ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]; sc.render.engine = next(e for e in ids if "EEVEE" in e)
ev = sc.eevee; ev.taa_render_samples = 48
for k, v in dict(use_raytracing=True, use_shadows=True, volumetric_tile_size="4", volumetric_samples=96, volumetric_end=260.0, use_volumetric_shadows=True).items():
    if hasattr(ev, k): setattr(ev, k, v)
sc.render.resolution_x, sc.render.resolution_y = W, W * 9 // 16; sc.view_settings.view_transform = "AgX"; sc.render.image_settings.file_format = "PNG"

def post(src, dst):
    """Adım 8: ışıma, kontrast, soğuk gölge, film greni, köşe karartma."""
    im = bpy.data.images.load(str(src)); w_, h_ = im.size; a = np.empty(w_ * h_ * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h_, w_, 4)[..., :3]
    lum = a @ np.array([.2126, .7152, .0722]); hot = a * np.clip((lum - .62) / .3, 0, 1)[..., None]
    fy = np.fft.fftfreq(h_)[:, None]; fx = np.fft.rfftfreq(w_)[None]; glow = 0
    for s, k in ((w_ / 260, .35), (w_ / 80, .3), (w_ / 26, .28)): glow = glow + k * np.fft.irfft2(np.fft.rfft2(hot, axes=(0, 1)) * np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2))[..., None], s=(h_, w_), axes=(0, 1))
    c = 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(glow, 0, 1)); l = (c @ np.array([.2126, .7152, .0722]))[..., None]; c = c * (1 - (1 - np.clip(l / .5, 0, 1)) * np.array([.1, .02, -.12])); c = (c - .3) * 1.16 + .3
    y, x = np.mgrid[0:h_, 0:w_]; c = c * (1 - ((x / w_ - .5) ** 2 + (y / h_ - .5) ** 2) * .55)[..., None] + np.random.default_rng(1).normal(0, .022, (h_, w_, 1)) * (1 - .6 * l)
    o4 = np.ones((h_, w_, 4), np.float32); o4[..., :3] = np.clip(c, 0, 1); r = bpy.data.images.new("post", w_, h_); r.colorspace_settings.name = im.colorspace_settings.name; r.pixels.foreach_set(o4.ravel()); r.filepath_raw = str(dst); r.file_format = "PNG"; r.save()

for step in steps:
    apply_step(min(step, 7)); night = step >= 5
    bg.inputs[0].default_value = (.03, .07, .2, 1) if night else (.62, .7, .8, 1); bg.inputs[1].default_value = .62 if night else .75; sun.energy = .12 if night else 3.0; sun.color = (.5, .65, 1) if night else (1, .95, .88)
    for l, e in lamps + heads: l.energy = e if night else 0
    fog.hide_render = step < 6; rain.hide_render = rings.hide_render = step < 7; sc.view_settings.exposure = .55 if night else -.2
    path = out / f"step{step}.png"; sc.render.filepath = str(path); bpy.ops.render.render(write_still=True)
    if step == 8: post(path, path)
    print("ADIM", step, flush=True)
