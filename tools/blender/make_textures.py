"""Adım 3 ve 4'ün dokuları: kir, çatlak, leke, su birikintisi. Hepsi döşenebilir (kenarlar birleşir).
blender -b -P tools/blender/make_textures.py   (Blender'ın kendi numpy'ı yeter)"""
from pathlib import Path
import numpy as np, bpy
OUT = Path(__file__).resolve().parents[2] / "textures"; OUT.mkdir(exist_ok=True)
N = 1024; rng = np.random.default_rng(12)
Y, X = np.mgrid[0:N, 0:N] / N

def fbm(beta, seed, lo=1, hi=512, sx=1, sy=1):
    """Fourier gürültüsü: periyodik olduğu için dikişsiz."""
    r = np.random.default_rng(seed); f = np.fft.fftfreq(N) * N; fy, fx = np.meshgrid(f * sy, f * sx, indexing="ij"); k = np.hypot(fx, fy)
    a = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1) ** beta, 0)
    z = np.fft.ifft2(a * np.exp(2j * np.pi * r.random((N, N)))).real
    z = (z - z.mean()) / z.std(); return np.clip(z * 0.18 + 0.5, 0, 1)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def voronoi(n, seed, warp=0.0):
    r = np.random.default_rng(seed); p = r.random((n, 2))
    wx = (fbm(1.6, seed + 1) - .5) * warp; wy = (fbm(1.6, seed + 2) - .5) * warp
    d1 = np.full((N, N), 9.0); d2 = d1.copy(); ident = np.zeros((N, N))
    for i, (a, b) in enumerate(p):
        dx = np.abs((X + wx - a + .5) % 1 - .5); dy = np.abs((Y + wy - b + .5) % 1 - .5); d = np.hypot(dx, dy)
        near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); ident = np.where(near, i, ident); d1 = np.where(near, d, d1)
    return d1, d2 - d1, ident

def save(name, rgb, q=88):
    a = np.ones((N, N, 4), np.float32); a[..., :3] = rgb if rgb.ndim == 3 else rgb[..., None]
    im = bpy.data.images.new(name, N, N); im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(np.clip(a[::-1], 0, 1).ravel())
    im.filepath_raw = str(OUT / f"{name}.webp"); im.file_format = "WEBP"; im.save(quality=q)
    print("doku", name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")

def normal(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
tint = lambda g, c: np.dstack([g * x for x in c])

# asfalt: taş taneleri, çatlaklar, yağ lekeleri, yamalar
grain, stain = fbm(.25, 3, 60), fbm(1.7, 4, 1, 40)
_, edge, _ = voronoi(11, 5, .22); crack = (1 - ss(.0015, .006, edge)) * ss(.5, .62, fbm(1.4, 6, 1, 20))
_, edge2, _ = voronoi(70, 8, .1); crack = np.maximum(crack, (1 - ss(.0008, .003, edge2)) * ss(.62, .7, fbm(1.4, 9, 1, 12)) * .8)
patch = ((X > .62) & (X < .86) & (Y > .2) & (Y < .55)).astype(float)
asphalt = (.44 + (grain - .5) * .38 + (stain - .5) * .34 - patch * .07) * (1 - crack * .75) * (1 - ss(.66, .8, fbm(1.9, 10, 2, 30)) * .35)
save("asphalt", tint(asphalt, (1, .995, .985))); save("asphalt_n", normal(grain * .5 - crack * 1.4, 1.6))
# levha kaplama: 8x8, şaşırtmalı derzler, kırık köşeler
row = np.floor(Y * 8); u = X * 8 + (row % 2) * .5; fu, fv = u % 1, Y * 8 % 1; e = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv))
joint = 1 - ss(.012, .035, e + (grain - .5) * .02); sid = (np.floor(u) % 8 * 31 + row * 17).astype(int) % 97; tone = rng.random(97)[sid]
paving = (.56 + (tone - .5) * .14 + (grain - .5) * .22 + (stain - .5) * .3) * (1 - joint * .5) * (1 - crack * .5)
save("paving", tint(paving, (1, .975, .94))); save("paving_n", normal(grain * .25 - joint * 1.3 + tone * .3, 1.5))
# parke taşı
row = np.floor(Y * 20); u = X * 20 + (row % 2) * .5; fu, fv = u % 1 - .5, Y * 20 % 1 - .5; bump = np.clip(1 - (np.abs(fu * 2) ** 5 + np.abs(fv * 2) ** 5), 0, 1) ** .4
tone = np.random.default_rng(2).random(997)[((np.floor(u) % 20) * 53 + row * 101).astype(int) % 997]
cob = (.2 + bump * (.32 + (tone - .5) * .2)) * (.8 + (grain - .5) * .4 + (stain - .5) * .5)
save("cobble", tint(cob, (1, .98, .96))); save("cobble_n", normal(bump * 1.6 + grain * .2, 2.0))
# çim
g = fbm(.5, 20, 20); save("grass", np.dstack([.2 + g * .24 + stain * .1, .3 + g * .3 + stain * .06, .1 + g * .13]))
# kir haritası: R akıntı izi, G genel leke, B çatlak
streak = fbm(1.1, 30, 2, 300, 1, 9); save("grime", np.dstack([ss(.5, .85, streak), stain * .6 + fbm(1, 31, 3) * .4, crack]))
# su birikintisi: R su, G ince gürültü
save("puddle", np.dstack([ss(.5, .66, fbm(2.0, 40, 1, 24)), fbm(1, 41, 4), grain]))
