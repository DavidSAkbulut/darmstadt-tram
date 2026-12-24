"""ST13 ve ST14 sürücü kabini, fotoğraftaki yerleşimle: mavi kaplama, solda yuvarlak hız göstergesi, üstte sekiz
renkli lamba, ortada beyaz tuş takımlı ekran, sağda yuvarlak düğmeli eğik tabla ve kırmızı durdurma düğmesi."""
import math
from mathutils import Matrix, Vector
import fit
from cab12 import disc

PANEL = -.62   # ana panelin eğimi
SIDE = Matrix.Rotation(-.5, 3, "Z") @ Matrix.Rotation(-1.2, 3, "X")  # sağ tabla: içe dönük, hafif eğik
# sağ tabladaki düğmeler: (u, v, renk); v ileri
BUTTONS = [(.17, .19, "key_red"), (-.05, .16, "black"), (.09, .1, "key_white"), (-.13, .06, "key_white"), (-.0, .0, "black"), (.2, .03, "key_amber"),
           (-.2, -.06, "key_amber"), (-.08, -.12, "key_amber"), (.13, -.08, "key_white"), (.04, -.19, "key_white"), (.21, -.17, "key_green"), (.15, -.26, "key_blue")]


def frames(sp):
    r = Matrix.Rotation(PANEL, 3, "X"); y = -(sp["eye"][1] - .8); d = sp["desk"]
    main = lambda u, v, h=0.0: Vector((-.08, y, d + .19)) + r @ Vector((u, -h, v))
    right = lambda u, v, h=0.0: Vector((.75, y - .16, d + .1)) + SIDE @ Vector((u, -h, v))
    return r, main, right, y, d


def furniture(sp, M, nose):
    r, main, right, y, d = frames(sp); f = sp["floor"]
    M.box(main(0, 0, -.06), (1.12, .12, .42), "cab_slate", r)
    M.box(main(0, .225, -.05), (1.16, .16, .05), "cab_slate", r)  # üst kenar siperi
    M.box(main(.13, 0, .003), (.02, .012, .3), "cab_slate", r); M.box(main(0, -.2, .003), (1.1, .012, .02), "cab_slate", r)
    fit.shelf(M, nose, d + .225, y + .15, .94, "cab_slate")
    M.box((-.08, y + .06, (f + d) / 2 + .02), (1.1, .1, d - f + .1), "cab_slate")
    M.box((-.36, y - .02, d - .12), (.3, .18, .34), "cab_slate")  # göstergenin altındaki çıkıntı
    M.tube(main(-.33, -.01, 0), main(-.33, -.01, .018), .125, "metal", 32); M.tube(main(-.33, .165, 0), main(-.33, .165, .004), .034, "black", 20)
    # sekiz lambanın çerçevesi ve beyaz terminal
    M.box(main(.25, .15, .002), (.5, .014, .075), "black", r)
    M.box(main(.25, -.03, .006), (.47, .02, .25), "key_white", r); M.box(main(.25, -.03, .002), (.485, .02, .265), "black", r)
    for i, c in enumerate(("key_green", "key_yellow", "key_yellow", "key_yellow", "key_red")): M.tube(main(.045, .055 - i * .042, .014), main(.045, .055 - i * .042, .019), .015, c, 14)
    for i in range(15): M.box(main(.385 + (i % 3) * .037, .06 - (i // 3) * .042, .017), (.028, .006, .028), "cab_grey", r)
    # bilet ve para gözü
    M.box((.18, y - .07, d - .34), (.26, .12, .4), "metal"); M.box((.18, y - .135, d - .27), (.19, .02, .19), "black"); M.box((.18, y - .135, d - .47), (.08, .02, .1), "black")
    # sağ tabla
    M.box(right(0, 0, -.05), (.62, .1, .72), "cab_slate", SIDE); M.box((.78, y - .16, (f + d) / 2 - .06), (.46, .56, d - f - .16), "cab_slate")
    for u, v, c in BUTTONS:
        M.tube(right(u, v, 0), right(u, v, .008), .031, "black", 20); M.tube(right(u, v, .008), right(u, v, .013), .023, c, 20)
        if c == "black": M.box(right(u, v, .025), (.014, .03, .045), "black", SIDE)
    M.tube(right(-.0, .27, 0), right(-.0, .27, .035), .036, "key_yellow", 20); M.tube(right(-.0, .27, .035), right(-.0, .27, .075), .044, "key_red", 20)
    # sol yan: blok, tarife kâğıdı, ışıklı düğmeler
    M.box((-.86, y - .1, d + .06), (.42, .75, .1), "cab_slate"); M.box((-.86, y - .1, (f + d) / 2), (.4, .73, d - f), "cab_slate")
    M.box((-.78, y + .14, d + .24), (.27, .012, .36), "paper", Matrix.Rotation(-.55, 3, "X")); 
    for i in range(9): M.box(Vector((-.78, y + .14, d + .24)) + Matrix.Rotation(-.55, 3, "X") @ Vector((0, -.0075, .13 - i * .024)), (.23, .002, .004), "black", Matrix.Rotation(-.55, 3, "X"))
    for z in (.13, .03): M.tube(main(-.52, z, 0), main(-.52, z, .012), .022, "key_white", 16)
    # kuğu boynu mikrofon ve koltuk
    neck = [Vector(p) for p in ((-.95, y + .1, d + .1), (-.93, y + .12, d + .42), (-.82, y + .1, d + .56), (-.72, y + .02, d + .56))]
    for a, b in zip(neck, neck[1:]): M.tube(a, b, .011, "black", 8)
    M.tube(neck[-1], neck[-1] + Vector((.05, -.05, -.02)), .02, "black", 10)
    ey, ez = sp["eye"][1:]
    M.box((0, -(ey + .12), ez - .78), (.5, .5, .1), "cab_dark"); M.box((0, -(ey + .4), ez - .4), (.48, .1, .75), "cab_dark")


def screens(sp, root, Mesh, plane, material):
    r, main, _, _, _ = frames(sp)
    material("screen0", ((.01, .01, .012), .4, 0)); c = main(-.33, -.01, .02)
    M = Mesh(); disc(M, c, r, .115, "screen0", lambda x, z: (.5 + x * .27, .452 + z * .48)); M.build("screen0", root, c)
    plane("screen1", root, main(.21, -.015, .018), .25, .18, r, "screen1")
    plane("screen2", root, main(.25, .15, .011), .48, .058, r, "screen2")
