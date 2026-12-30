"""Kedinin modeli: gövde yumuşak birleşen kapsüllerden yontulur, tekir deseni köşe rengidir, iskeletiyle models/cat.glb'ye yazılır.
python tools/cat_model.py   (numpy, scipy, scikit-image). Hazır model kullanılmaz. x = ileri, y = yukarı, z = sağ; birim metre."""
import json, struct, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes

OUT = Path(__file__).resolve().parents[1] / "models" / "cat.glb"
CELL, BLEND = .006, .016
TAIL = [(-.205, .245, 0), (-.262, .232, 0), (-.318, .205, 0), (-.374, .187, 0), (-.428, .192, 0), (-.474, .222, 0), (-.5, .262, 0)]
FRONT = lambda s: [(.118, .195, .036 * s), (.092, .132, .042 * s), (.106, .055, .039 * s), (.114, .017, .039 * s)]
HIND = lambda s: [(-.15, .2, .036 * s), (-.1, .135, .047 * s), (-.183, .078, .043 * s), (-.166, .017, .043 * s)]
# Kemik: ad, üst kemik, eklemin yeri, kemiğin ucu
BONES = [("root", None, (-.15, .225, 0), (-.05, .225, 0)), ("spine", "root", (-.05, .225, 0), (.07, .218, 0)), ("chest", "spine", (.07, .218, 0), (.15, .235, 0)),
         ("neck", "chest", (.15, .235, 0), (.215, .29, 0)), ("head", "neck", (.215, .29, 0), (.3, .312, 0)),
         *[(f"tail{i}", f"tail{i - 1}" if i else "root", TAIL[i], TAIL[i + 1]) for i in range(6)]]
for side, s in (("L", -1), ("R", 1)):
    for name, up, p in (("front", "chest", FRONT(s)), ("hind", "root", HIND(s))):
        BONES += [(f"{name}A{side}", up, p[0], p[1]), (f"{name}B{side}", f"{name}A{side}", p[1], p[2]), (f"{name}C{side}", f"{name}B{side}", p[2], p[3])]
INDEX = {b[0]: i for i, b in enumerate(BONES)}


def capsule(p, a, b, ra, rb, flat=(1, 1, 1)):
    """Uçları farklı kalınlıkta kapsüle uzaklık; flat eksenleri sıkıştırır"""
    f = np.array(flat); a, b, q = np.array(a) / f, np.array(b) / f, p / f; ab = b - a
    t = np.clip(((q - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); return (np.linalg.norm(q - a - t[..., None] * ab, axis=-1) - ra - (rb - ra) * t) * min(flat)


def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def shape(p):
    """Kedinin yüzeyine uzaklık"""
    d = capsule(p, (-.165, .213, 0), (-.06, .215, 0), .058, .056, (1, 1.05, .82))
    add = lambda e, k=BLEND: smin(d, e, k)
    d = add(capsule(p, (-.06, .213, 0), (.06, .205, 0), .056, .064, (1, 1.08, .82)), .03); d = add(capsule(p, (.06, .207, 0), (.135, .213, 0), .064, .055, (1, 1.05, .78)), .03)
    d = add(capsule(p, (.13, .228, 0), (.212, .29, 0), .044, .035), .03)
    for a, b, ra, rb, k in (((.24, .312, 0), (.256, .315, 0), .046, .0455, .02), ((.264, .334, -.012), (.264, .334, .012), .026, .026, .018), ((.282, .303, 0), (.301, .3, 0), .021, .0135, .012), ((.285, .287, 0), (.297, .288, 0), .012, .008, .01)):
        d = add(capsule(p, a, b, ra, rb), k)
    for s in (-1, 1):
        d = add(capsule(p, (.258, .3, .022 * s), (.27, .3, .02 * s), .024, .02), .014); d = add(capsule(p, (.3, .2985, .0075 * s), (.306, .298, .007 * s), .0105, .008), .005)
        ear = capsule(p, (.246, .343, .027 * s), (.243, .384, .037 * s), .0235, .0045, (.55, 1, 1)); hollow = capsule(p, (.262, .349, .029 * s), (.2535, .378, .0368 * s), .0175, .003, (.55, 1, 1))
        d = add(np.maximum(ear, -hollow), .007); d = np.maximum(d, -capsule(p, (.2975, .3225, .0198 * s), (.2985, .3225, .0202 * s), .0072, .0072))
        f, h = FRONT(s), HIND(s)
        d = add(capsule(p, f[0], f[1], .035, .0215, (1, 1, .75)), .022); d = add(capsule(p, f[1], f[2], .0205, .0125), .01); d = add(capsule(p, f[2], f[3], .0125, .0125), .008); d = add(capsule(p, f[3], (.13, .0125, .039 * s), .0145, .0125, (1, .85, 1.1)), .008)
        d = add(capsule(p, h[0], h[1], .05, .029, (1, 1, .62)), .024); d = add(capsule(p, h[1], h[2], .0255, .0125), .012); d = add(capsule(p, h[2], h[3], .013, .0125), .008); d = add(capsule(p, h[3], (-.145, .0125, .043 * s), .0145, .0125, (1, .85, 1.1)), .008)
    for i in range(6): d = add(capsule(p, TAIL[i], TAIL[i + 1], .0165 - i * .0008, .0157 - i * .0008), .01 if i else .02)
    return d


def surface():
    lo, hi = np.array([-.53, -.012, -.092]), np.array([.335, .42, .092]); axes = [np.arange(a, b, CELL) for a, b in zip(lo, hi)]
    grid = shape(np.stack(np.meshgrid(*axes, indexing="ij"), -1)); v, f, _, _ = marching_cubes(grid, 0); v = v * CELL + lo
    e = 1e-3; n = np.stack([shape(v + e * d) - shape(v - e * d) for d in np.eye(3)], -1); return v, f[:, ::-1] if _inward(v, f, n) else f, n / np.linalg.norm(n, axis=1, keepdims=True)


def _inward(v, f, n): a, b, c = (v[f[:, i]] for i in range(3)); return (np.cross(b - a, c - a) * n[f[:, 0]]).sum() < 0


rng = np.random.default_rng(11)
_noise = [gaussian_filter(rng.standard_normal((96, 96, 96)), s, mode="wrap") for s in (1, 2.5)]


def noise(p, scale, k=0): g = _noise[k]; return map_coordinates(g / g.std(), (p * scale % 96).T, order=1, mode="wrap")


ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (np.array(b) - a) * t[:, None]


def fur(v, n):
    """Tekir: koyu çizgiler, sırtta koyu hat, açık renk karın, göğüs, çene ve patiler"""
    x, y, z = v.T; az = np.abs(z); c = np.tile([.36, .275, .19], (len(v), 1)); w = noise(v, 90, 1)
    c = mix(c, [.47, .37, .26], ramp(w, -.3, 1.8)); dark = [.075, .058, .045]; is_head = x > .205; is_tail = x < -.215; is_leg = (y < .15) & ~is_tail
    flank = np.sin((x + .28 * (y - .2) * np.sign(.02 - x) + .006 * w) * 2 * np.pi / .043); c = mix(c, dark, ramp(flank, .1, .62) * ramp(y, .16, .2) * .86 * (~is_head & ~is_tail & (x < .16)))
    c = mix(c, dark, (1 - ramp(az, .006, .016)) * ramp(n[:, 1], .5, .85) * .85 * (~is_head & ~is_tail)); bands = np.sin((y + .003 * w) * 2 * np.pi / .029); c = mix(c, dark, ramp(bands, .25, .75) * .72 * (is_leg & (y > .045)))
    rings = np.sin((x + .002 * w) * 2 * np.pi / .044); c = mix(c, dark, ramp(rings, -.05, .4) * .85 * is_tail); c = mix(c, dark, ramp(-x, .462, .478))
    brow = np.sin(z * 2 * np.pi / .0165 + np.pi / 2); c = mix(c, dark, ramp(brow, .3, .8) * ramp(y, .336, .345) * is_head * .85); cheek = np.sin((y + .5 * (x - .26)) * 2 * np.pi / .02); c = mix(c, dark, ramp(cheek, .45, .9) * ramp(az, .026, .034) * ((x > .235) & (x < .285) & (y > .28) & (y < .33)) * .75)
    cream = [.78, .73, .64]; c = mix(c, cream, ramp(-n[:, 1], .35, .8) * ((y > .12) & ~is_tail) * .85); c = mix(c, cream, ramp(x, .135, .165) * ramp(-y, -.262, -.235) * (y > .12)); c = mix(c, cream, ramp(-y, -.052, -.036) * ~is_tail)
    c = mix(c, cream, ramp(x, .284, .295) * ramp(-y, -.313, -.307)); c = mix(c, cream, ramp(-y, -.293, -.285) * (x > .25))
    for s in (-1, 1):
        e = np.linalg.norm(v - [.297, .3225, .0215 * s], axis=1); c = mix(c, cream, (1 - ramp(e, .0135, .019)) * .7); c = mix(c, [.03, .024, .02], 1 - ramp(e, .0098, .0125))
        inner = np.linalg.norm((v - [.259, .363, .032 * s]) / [1, 1.7, 1], axis=1); c = mix(c, [.62, .4, .35], (1 - ramp(inner, .008, .014)) * (n[:, 0] > .1))
    nose = np.linalg.norm((v - [.3155, .3075, 0]) / [1.3, .8, 1], axis=1); c = mix(c, [.55, .25, .23], 1 - ramp(nose, .006, .0085)); mouth = np.abs(y - .2935 + .18 * az) + 9 * np.clip(.301 - x, 0, 1); c = mix(c, [.1, .06, .05], 1 - ramp(mouth, .0006, .002))
    hair = noise(v * [.35, 1.3, 1.3], 420); return np.clip(c * (1 + .13 * hair + .07 * noise(v, 260))[:, None], 0, 1)


def weights(v):
    """Her köşe en yakın dört kemiğe bağlanır; bacağın kemikleri karşı tarafı tutmaz"""
    d = np.stack([np.maximum(capsule(v, b[2], b[3], 0, 0), 0) for b in BONES], 1); z = v[:, 2]
    for i, b in enumerate(BONES):
        leg = b[0].startswith(("front", "hind"))
        if leg: d[:, i] += np.where(z * (1 if b[0][-1] == "R" else -1) > .012, 0, 1) + np.where(v[:, 1] > .225, 1, 0) - (.012 if b[0][-2] == "A" else .004)
        elif not b[0].startswith("tail"): d[:, i] += np.where(v[:, 1] < .13, 1, 0) + (.35 * np.clip(.16 - v[:, 1], 0, 1))
        else: d[:, i] += np.where(v[:, 0] > -.2, 1, 0)
        if b[0] != "head": d[:, i] += np.where(v[:, 0] > .245, 1, 0)
    w = np.exp(-(d - d.min(1, keepdims=True)) / .0085); order = np.argsort(-w, 1)[:, :4]; near = np.take_along_axis(w, order, 1); return order.astype(np.uint8), (near / near.sum(1, keepdims=True)).astype(np.float32)


def eye(s):
    """Kehribar göz, dikey göz bebeği ve parıltı"""
    u, t = np.meshgrid(np.linspace(0, 2 * np.pi, 29), np.linspace(0, np.pi, 21)); n = np.stack([np.cos(t), np.sin(t) * np.cos(u), np.sin(t) * np.sin(u)], -1).reshape(-1, 3); n[:, 2] *= 1
    look = np.array([.88, .05, .42 * s]); look = look / np.linalg.norm(look); side = np.cross(look, [0, 1, 0]); side /= np.linalg.norm(side); up = np.cross(side, look); m = n @ np.stack([look, up, side]); v = m * .0088 + [.2882, .3225, .0188 * s]
    slit = np.hypot(n[:, 2] / .2, n[:, 1] / .72); c = mix(np.tile([.55, .5, .12], (len(n), 1)), [.3, .36, .08], ramp(np.hypot(n[:, 1], n[:, 2]), .3, .75)); c = mix(c, [.012, .012, .012], 1 - ramp(slit, .9, 1.5)); c[np.linalg.norm(n - [.86, .42, .28], axis=1) < .2] = 1
    q = np.arange(20 * 29).reshape(20, 29)[:, :-1].ravel(); f = np.concatenate([np.stack([q, q + 1, q + 29], 1), np.stack([q + 1, q + 30, q + 29], 1)]); return v, f[:, ::-1] if _inward(v, f, m) else f, m, c


def whiskers():
    v, f, n = [], [], []
    for s in (-1, 1):
        for k in range(5):
            a = np.array([.304, .3 - k * .0016, .012 * s]); b = a + [-.012 - .004 * k, .016 - .0085 * k, .052 * s]; i = len(v); v += [a - [0, .0005, 0], a + [0, .0005, 0], b]; n += [[0, .7, .7 * s]] * 3; f += [[i, i + 1, i + 2], [i, i + 2, i + 1]]
    return np.array(v), np.array(f), np.array(n), np.full((len(v), 3), .85)


def _bytes(w): q = (w * 255).round().astype(np.int32); q[:, 0] += 255 - q.sum(1); return q.astype(np.uint8)  # ağırlıkların toplamı tam 255


def glb(v, f, n, c, joints, w):
    """Tek ağ, tek iskelet: glTF 2.0 ikili dosyası"""
    blob, views, acc = b"", [], []
    def put(a, kind, comp, target=34962, norm=False, **extra):
        nonlocal blob
        raw = a.tobytes(); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(raw), **({"target": target} if target else {}), **({"byteStride": 4} if comp == 5120 else {}))); blob += raw + b"\0" * (-len(raw) % 4)
        acc.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=kind, **({"normalized": True} if norm else {}), **extra)); return len(acc) - 1
    at = np.array([b[2] for b in BONES]); inverse = np.tile(np.eye(4, dtype=np.float32), (len(BONES), 1, 1)); inverse[:, 3, :3] = -at
    v = v.astype(np.float32); rgba = np.concatenate([np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4), np.ones((len(c), 1))], 1)
    attributes = dict(POSITION=put(v, "VEC3", 5126, min=v.min(0).tolist(), max=v.max(0).tolist()), NORMAL=put((np.pad(n, ((0, 0), (0, 1))) * 127).round().astype(np.int8), "VEC3", 5120, norm=True), COLOR_0=put((rgba * 65535).astype(np.uint16), "VEC4", 5123, norm=True), JOINTS_0=put(joints, "VEC4", 5121), WEIGHTS_0=put(_bytes(w), "VEC4", 5121, norm=True))
    index = put(f.astype(np.uint32 if len(v) > 65535 else np.uint16).ravel(), "SCALAR", 5125 if len(v) > 65535 else 5123, 34963); bind = put(inverse.reshape(-1, 16), "MAT4", 5126, None)
    nodes = [dict(name=b[0], translation=[float(q) for q in at[i] - (at[INDEX[b[1]]] if b[1] else 0)], **({"children": kids} if (kids := [k for k, o in enumerate(BONES) if o[1] == b[0]]) else {})) for i, b in enumerate(BONES)] + [dict(name="cat", mesh=0, skin=0)]
    doc = dict(asset=dict(version="2.0", generator="tools/cat_model.py"), extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"], scene=0, scenes=[dict(nodes=[0, len(BONES)])], nodes=nodes, skins=[dict(joints=list(range(len(BONES))), skeleton=0, inverseBindMatrices=bind)],
               meshes=[dict(name="cat", primitives=[dict(attributes=attributes, indices=index, material=0)])], materials=[dict(name="fur", pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.82))], buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=acc)
    text = json.dumps(doc, separators=(",", ":")).encode(); text += b" " * (-len(text) % 4); return struct.pack("<4sIIII", b"glTF", 2, 28 + len(text) + len(blob), len(text), 0x4E4F534A) + text + struct.pack("<II", len(blob), 0x004E4942) + blob


def main():
    sys.stdout.reconfigure(encoding="utf8")
    v, f, n = surface(); body = (v, f, n, fur(v, n)); joints, w = weights(v); parts, size = [body, eye(-1), eye(1), whiskers()], len(v)
    offsets = np.cumsum([0, *(len(p[0]) for p in parts[:-1])]); V, N, C = (np.concatenate([p[i] for p in parts]) for i in (0, 2, 3)); F = np.concatenate([p[1] + o for p, o in zip(parts, offsets)])
    extra = len(V) - size; J = np.concatenate([joints, np.tile(np.uint8([INDEX["head"], 0, 0, 0]), (extra, 1))]); W = np.concatenate([w, np.tile(np.float32([1, 0, 0, 0]), (extra, 1))])
    OUT.write_bytes(glb(V, F, N, C, J, W)); print(len(V), "köşe", len(F), "üçgen", OUT.stat().st_size, "bayt")


if __name__ == "__main__": main()
