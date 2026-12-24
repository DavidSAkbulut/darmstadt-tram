"""Dört Darmstadt tramvayının ölçüleri (metre, 0 = aracın burnu, geriye doğru artar).
ST15 yerleşimi Stadler veri sayfasındaki yan görünüşten ölçüldü; ST12-14 toplam uzunluk ve modül
sayısı kaynaklı, kapı ve pencere yerleri fotoğraflardan tahmindir."""

CLASSIC = dict(body="white", window="orange", skirt="blue", roof="blue", cove="blue")
ST14_WINDOWS = [(3.0, 4.75), (4.9, 6.35), (6.5, 7.95), (11.1, 12.9), (14.9, 16.8), (20.0, 21.5), (21.65, 23.2), (23.35, 24.9)]

SPECS = {
    "ST12": dict(
        length=27.085, height=3.3, floor=0.88, livery=CLASSIC, seat=(0.035, 0.13, 0.42), seat_shell=(0.013, 0.022, 0.06),
        modules=[(0, 10.05), (10.65, 16.45), (17.05, 27.085)], bogies=[3.9, 10.35, 16.75, 23.2],
        doors=[(2.15, 1.3), (6.95, 1.3), (13.55, 1.3), (20.15, 1.3), (24.95, 1.3)],
        windows=[(3.0, 4.55), (4.65, 6.15), (7.8, 9.6), (10.95, 12.75), (14.35, 16.15), (17.45, 19.3), (21.0, 22.55), (22.65, 24.15)],
        # sol yanda kapı yoktur: kabin camı, dört, üç ve dört eşit pencere
        blind_windows=[(0.85, 2.2), (3.1, 4.7), (4.8, 6.4), (6.5, 8.1), (8.2, 9.75), (11.0, 12.55), (12.65, 14.35), (14.45, 16.1), (17.35, 18.9), (19.0, 20.6), (20.7, 22.3), (22.4, 24.0), (24.7, 26.0)],
        glass=(1.58, 2.52), door_z=(0.42, 2.64), belt=1.5, cove=2.78, band_top=2.61, skirt=0.78, cab_slant=.5, door_glass=1.5, lettering=("BURSA", .02, 1.03),
        lights="square", panto=7.6, eye=(0.0, 1.22, 2.28), desk=1.6, dash="analog"),
    "ST13": dict(
        length=27.831, height=3.5, floor=0.36, livery=CLASSIC, seat=(0.035, 0.13, 0.42), seat_shell=(0.013, 0.022, 0.06),
        modules=[(0, 10.2), (10.75, 17.08), (17.63, 27.831)], bogies=[4.6, 12.0, 15.85, 23.2],
        doors=[(2.3, 0.8), (8.85, 1.3), (13.9, 1.3), (18.98, 1.3), (25.55, 0.8)], windows=ST14_WINDOWS,
        glass=(1.35, 2.45), door_z=(0.3, 2.5), belt=1.2, cove=2.92, skirt=0.6, band_top=2.72, cab_slant=.6, number=("9868", -.62, .9),
        lights="wide", panto=13.9, eye=(0.0, 1.62, 1.98), desk=1.3, dash="mixed"),
    "ST14": dict(
        length=27.831, height=3.5, floor=0.36, livery=CLASSIC, seat=(0.035, 0.13, 0.42), seat_shell=(0.013, 0.022, 0.06),
        modules=[(0, 10.2), (10.75, 17.08), (17.63, 27.831)], bogies=[4.6, 12.0, 15.85, 23.2],
        doors=[(2.3, 0.8), (8.85, 1.3), (13.9, 1.3), (18.98, 1.3), (25.55, 0.8)], windows=ST14_WINDOWS,
        glass=(1.3, 2.45), door_z=(0.3, 2.5), belt=1.2, cove=2.88, skirt=0.52, band_top=2.68, cab_slant=.6,
        lights="round", panto=13.9, eye=(0.0, 1.62, 1.98), desk=1.26, dash="mixed"),
    "ST15": dict(
        length=43.95, height=3.6, floor=0.3, livery=dict(body="yellow", window="yellow", skirt="yellow", roof="yellow", cove="yellow"), seat=(0.5, 0.27, 0.115), seat_shell=(0.44, 0.23, 0.095),
        modules=[(0, 11.95), (12.8, 16.45), (17.25, 26.65), (27.45, 31.05), (31.85, 43.95)], bogies=[4.6, 11.0, 19.5, 25.2, 33.1, 39.6],
        doors=[(2.3, 0.8), (7.4, 1.3), (14.4, 1.3), (22.0, 1.3), (28.9, 1.3), (36.7, 1.3), (41.75, 0.8)],
        windows=[(3.1, 6.45), (8.35, 11.6), (13.0, 13.55), (15.4, 16.2), (17.6, 21.0), (23.0, 26.3), (27.7, 28.0), (29.8, 30.8), (32.2, 35.7), (37.7, 41.1)],
        glass=(1.05, 2.5), door_z=(0.28, 2.6), belt=0.98, cove=2.9, skirt=0.42, cab_slant=.6, sign_z=2.69,
        # siyah kuşaklar: (baş, son, alt, üst); camlar ve kapılar bunların içinde kalır
        bands=[(1.85, 2.78, .68, 2.88), (3.0, 11.7, .88, 2.88), (12.92, 16.28, .88, 2.88), (17.5, 26.4, .88, 2.88), (27.6, 30.9, .88, 2.88), (32.1, 41.2, .88, 2.88), (41.28, 42.38, .68, 2.88)],
        lights="slit", panto=4.4, driver_door=True, eye=(0.0, 1.66, 1.92), desk=1.12, dash="screens"),
}
COLORS = {
    # Triebwagen 57
    "cream": ((0.80, 0.66, 0.38), 0.32, 0), "red_line": ((0.55, 0.02, 0.015), 0.35, 0), "green_grey": ((0.10, 0.125, 0.095), 0.5, 0), "roof_grey": ((0.075, 0.08, 0.085), 0.7, 0),
    "wood": ((0.27, 0.095, 0.032), 0.4, 0), "brass": ((0.62, 0.42, 0.12), 0.28, 0.9), "glass_wing": ((0.03, 0.045, 0.05), 0.04, 0),
    "white": ((0.86, 0.86, 0.83), 0.35, 0), "orange": ((0.78, 0.115, 0.02), 0.35, 0), "blue": ((0.012, 0.04, 0.36), 0.35, 0),
    "yellow": ((0.88, 0.37, 0.012), 0.32, 0), "black": ((0.012, 0.012, 0.014), 0.25, 0), "glass": ((0.03, 0.045, 0.05), 0.05, 0),
    "glass_front": ((0.03, 0.045, 0.05), 0.04, 0), "inner": ((0.62, 0.62, 0.58), 0.75, 0), "floor": ((0.09, 0.09, 0.1), 0.85, 0),
    "pole": ((0.75, 0.52, 0.06), 0.35, 0.3), "metal": ((0.32, 0.33, 0.35), 0.45, 0.8), "dark": ((0.035, 0.036, 0.04), 0.75, 0),
    "rubber": ((0.03, 0.03, 0.032), 0.9, 0), "roofbox": ((0.42, 0.43, 0.45), 0.6, 0.1), "lamp_head": ((1, 0.96, 0.85), 0.2, 0),
    "lamp_tail": ((0.6, 0.01, 0.01), 0.3, 0), "ceiling_light": ((1, 0.97, 0.9), 0.5, 0), "desk": ((0.05, 0.053, 0.06), 0.7, 0),
    "bellow_in": ((0.07, 0.072, 0.078), 0.85, 0), "cab_slate": ((0.088, 0.112, 0.172), 0.6, 0), "paper": ((0.62, 0.62, 0.58), 0.8, 0), "key_amber": ((0.95, 0.62, 0.12), 0.35, 0), "cab_blue": ((0.055, 0.1, 0.21), 0.5, 0), "cab_beige": ((0.5, 0.4, 0.25), 0.6, 0), "cab_grey": ((0.23, 0.26, 0.26), 0.5, 0), "cab_white": ((0.6, 0.62, 0.62), 0.5, 0), "cab_blind": ((0.01, 0.06, 0.25), 0.4, 0),
    "key_red": ((0.6, 0.02, 0.02), 0.35, 0), "key_green": ((0.02, 0.3, 0.2), 0.35, 0), "key_yellow": ((0.75, 0.62, 0.02), 0.35, 0), "key_white": ((0.66, 0.68, 0.68), 0.4, 0), "key_blue": ((0.02, 0.1, 0.5), 0.35, 0),
    "cab_dark": ((0.045, 0.048, 0.054), 0.72, 0), "cab_desk": ((0.075, 0.08, 0.09), 0.6, 0), "cab_floor": ((0.07, 0.068, 0.066), 0.9, 0), "red": ((0.6, 0.02, 0.02), 0.5, 0),
}


def seat_rows(sp, front, rear, first, last):
    """Bir modüldeki koltuk sıraları: (yan, öne uzaklık). Kapı önleri boş kalır."""
    a = front + (sp["doors"][0][0] - 0.55 if first else 0); b = rear - (0.6 if last else 0)
    doors = [d for d in sp["doors"] if front <= d[0] <= rear]
    y = a + 1.0
    while y < b - 0.5:
        for sx in (-1, 1):
            free = all(abs(y - c) > w / 2 + 0.5 for c, w in doors) if sx > 0 else all(abs(y - c) > .75 or w < 1 for c, w in doors)
            if free and not (first and y < 3.4): yield sx, y
        y += 0.82


def seat_places(sp):
    """Koltuklar: [modül, x, öne uzaklık]"""
    n = len(sp["modules"])
    return [[i, round(sx * dx + sx * .02, 3), round(y, 3)] for i, (f, r) in enumerate(sp["modules"]) for sx, y in seat_rows(sp, f, r, i == 0, i == n - 1) for dx in (.38, .86)]
