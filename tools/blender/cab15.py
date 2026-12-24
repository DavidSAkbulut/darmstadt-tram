"""ST15 sürücü kabini: duvardan duvara tek parça konsol. Ekran başlığı ortada yükselir, yanlarda alçalır; ön kenarı
camın kavisini izler, tabla sürücüyü iki yandan sarar."""
from mathutils import Matrix, Vector
import fit

HALF, COLUMNS = 1.08, 54
TILT = -.38          # ekranların eğimi (radyan)
LOW, TALL = -.16, .31  # ekran düzleminin alt kenarı ve ortadaki boyu, metre


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def face(x, v, y, d): return Vector((x, y + .1535 + .371 * v, d + .0885 + .929 * v))


def furniture(sp, M, nose):
    ey, d, f = sp["eye"][1], sp["desk"], sp["floor"]; y = -(ey - .78); top = d - .06
    glass = fit.outline(nose, d - .02)
    rows = []
    for k in range(COLUMNS + 1):
        x = -HALF + 2 * HALF * k / COLUMNS; a = abs(x)
        back = y - .2 - .46 * smooth(.44, .68, a)
        low, high = face(x, LOW, y, d), face(x, LOW + TALL * (1 - smooth(.7, .98, a)), y, d)
        front = Vector((x, max(high.y + .01, fit.limit(glass, x) - fit.GAP), d - .02))
        crest = high + Vector((0, min(.05, (front.y - high.y) / 2), 0))
        rows.append([Vector((x, back + .03, f)), Vector((x, back, top - .05)), Vector((x, back + .012, top)), low, high, crest, front])
    for a, b in zip(rows, rows[1:]):
        for i, mat in enumerate(("cab_dark", "cab_desk", "cab_desk", "cab_dark", "cab_dark", "cab_dark")):
            M.quad([a[i], b[i], b[i + 1], a[i + 1]], mat); M.plain.add(len(M.f) - 1)
    buttons(M, y, d)


def buttons(M, y, d):
    for i, c in enumerate(("red", "pole", "metal", "metal", "white", "blue", "metal", "orange")):
        x = -.4 + i * .075 + (.27 if i > 3 else 0)
        M.tube((x, y - .06, d - .062), (x, y - .06, d - .054), .024, "black", 16); M.tube((x, y - .06, d - .054), (x, y - .06, d - .036), .017, c, 16)
    M.tube((.82, y - .2, d - .062), (.82, y - .2, d - .03), .045, "pole", 18); M.tube((.82, y - .2, d - .03), (.82, y - .2, d + .005), .036, "red", 18)


def screens(root, plane, y, d):
    for i, (x, w) in enumerate(((-.42, .44), (.07, .44), (.47, .26))):
        plane(f"screen{i}", root, face(x, -.01, y, d) + Vector((0, -.006, .002)), w, .24, Matrix.Rotation(TILT, 3, "X"), f"screen{i}")
