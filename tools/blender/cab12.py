"""ST12 sürücü kabini, fotoğraftaki yerleşimle: eğik gri konsol, ortada yuvarlak hız göstergesi, renkli tuşlar,
solda beyaz kumanda tablası, sağda dokunmatik ekran, mavi boyalı paneller. Araçta +y ileri, sürücü -y tarafındadır."""
import math
from mathutils import Matrix, Vector

TILT = -.95
CENTRE = Vector((.05, -.62, 1.62))
LEDGE = 1.53  # yan tablaların yüksekliği
KEYS = {"r": "key_red", "g": "key_green", "y": "key_yellow", "w": "key_white", "b": "key_blue"}
# (u, v, renkler): konsol yüzündeki tuş sıraları; u sağa, v ileri
ROWS = [(-.40, .185, "grrw"), (-.40, .145, "wwwb"), (.17, .175, "grr"), (.17, .12, "rgw"), (.17, .065, "gw"), (.17, .01, "yy"), (.17, -.045, "rw"), (.17, -.10, "ryw"), (.17, -.155, "yby"), (-.02, .185, "y")]


def on_console(u, v, h=0.0):
    r = Matrix.Rotation(TILT, 3, "X"); return CENTRE + r @ Vector((u, -h, v))


def disc(M, centre, rot, r, mat, uv, n=32):
    """Yuvarlak gösterge: kanvasın yalnız kadran kısmını alır."""
    ring = [(math.cos(k * math.tau / n), math.sin(k * math.tau / n)) for k in range(n)]
    for k in range(0, n, 2):
        q = [(0, 0), ring[k], ring[(k + 1) % n], ring[(k + 2) % n]]
        M.quad([centre + rot @ Vector((x * r, 0, z * r)) for x, z in q], mat, [uv(x, z) for x, z in q])


def furniture(sp, M):
    """Konsol, tablalar, mavi paneller ve koltuk"""
    f = sp["floor"]; r = Matrix.Rotation(TILT, 3, "X")
    M.box(on_console(0, 0, -.085), (1.0, .17, .46), "cab_grey", r)
    M.box(on_console(-.30, -.045, .004), (.33, .012, .27), "key_white", r)  # tuş takımlı ekran
    for i in range(12): M.box(on_console(-.175 + (i % 3) * .028, .03 - (i // 3) * .035, .012), (.02, .008, .024), "cab_grey", r)
    M.tube(on_console(.03, 0, 0), on_console(.03, 0, .016), .142, "metal", 32)
    for u, v, keys in ROWS:
        for i, k in enumerate(keys):
            c = (u + i * .062, v)
            M.box(on_console(*c, .004), (.054, .012, .044), "black", r); M.box(on_console(*c, .012), (.046, .014, .036), KEYS[k], r)
    # konsolun ayağı ve ön panel
    M.box((.05, -.40, (f + LEDGE) / 2), (.7, .12, LEDGE - f), "cab_blue"); M.box((0, -.30, (f + LEDGE) / 2), (2.1, .05, LEDGE - f), "cab_blue")
    M.box((0, -.24, LEDGE + .02), (2.0, .2, .04), "cab_dark")
    # sol tabla: beyaz üst, mavi gövde ve kapaklar
    M.box((-.79, -.82, LEDGE), (.5, 1.05, .035), "cab_white"); M.box((-.56, -.82, (f + LEDGE) / 2 - .01), (.04, 1.05, LEDGE - f - .03), "cab_blue")
    M.box((-.537, -.95, 1.24), (.012, .4, .3), "cab_dark"); M.box((-.531, -.95, 1.24), (.012, .37, .27), "cab_blue"); M.box((-.525, -.55, 1.2), (.012, .16, .12), "black")
    for y in (-.5, -.62): M.tube((-.72, y, LEDGE + .01), (-.72, y, LEDGE + .05), .022, "metal", 12); M.tube((-.72, y, LEDGE + .05), (-.69, y + .05, LEDGE + .1), .012, "black", 8)
    # sağ tabla: mavi, üstünde dokunmatik ekran
    M.box((.86, -.72, LEDGE - .06), (.42, .8, .04), "cab_blue"); M.box((.66, -.72, (f + LEDGE) / 2 - .05), (.04, .8, LEDGE - f - .1), "cab_blue")
    turn = Matrix.Rotation(-.75, 3, "Z") @ Matrix.Rotation(-.8, 3, "X")
    M.box(Vector((.82, -.72, LEDGE + .06)) + turn @ Vector((0, .045, 0)), (.36, .09, .25), "cab_grey", turn); M.box(Vector((.82, -.72, LEDGE + .06)) + turn @ Vector((0, .0, 0)), (.33, .012, .22), "key_white", turn)
    M.tube((.64, -.36, 1.3), (.64, -.36, 1.3 + .02), .05, "metal", 16)
    # kuğu boynu mikrofon ve güneşlik
    neck = [Vector(p) for p in ((-.5, -.42, 2.72), (-.5, -.40, 2.5), (-.49, -.42, 2.32), (-.49, -.45, 2.2))]
    for a, b in zip(neck, neck[1:]): M.tube(a, b, .011, "black", 8)
    M.tube(neck[-1], neck[-1] + Vector((0, -.01, -.09)), .02, "black", 10)
    M.box((0, -.28, 2.55), (1.7, .015, .2), "cab_blind")
    M.box((0, -(sp["eye"][1] + .12), sp["eye"][2] - .78), (.5, .5, .1), "cab_dark"); M.box((0, -(sp["eye"][1] + .4), sp["eye"][2] - .4), (.48, .1, .75), "cab_dark")


def screens(root, Mesh, plane, material):
    r = Matrix.Rotation(TILT, 3, "X")
    M = Mesh(); material("screen0", ((.01, .01, .012), .4, 0)); c = on_console(.03, 0, .018)
    disc(M, c, r, .13, "screen0", lambda x, z: (.5 + x * .27, .452 + z * .48)); M.build("screen0", root, c)
    plane("screen1", root, on_console(-.355, -.03, .013), .19, .15, r, "screen1")
    turn = Matrix.Rotation(-.75, 3, "Z") @ Matrix.Rotation(-.8, 3, "X")
    plane("screen2", root, Vector((.82, -.72, LEDGE + .06)) + turn @ Vector((0, -.009, 0)), .27, .16, turn, "screen2")
