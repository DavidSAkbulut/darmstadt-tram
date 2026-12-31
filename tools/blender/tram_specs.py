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
        length=27.831, height=3.464, floor=0.35, high_floor=0.587, entrance=0.30,
        livery=CLASSIC, seat=(0.035, 0.13, 0.42), seat_shell=(0.013, 0.022, 0.06),
        modules=[(0, 10.2), (10.75, 17.08), (17.63, 27.831)],
        # NGT8D: 7.625 / 4.550 / 7.625 m bogie-centre spacing.
        bogies=[4.0155, 11.6405, 16.1905, 23.8155], high_bays=[(2.90, 6.05), (21.95, 24.90)],
        doors=[(2.30, 0.87), (8.85, 1.30), (13.90, 1.30), (18.98, 1.30), (25.55, 0.87)],
        windows=ST14_WINDOWS, blind_windows=[(3.0,4.75),(4.9,6.35),(6.5,7.95),(8.10,10.02),(10.95,12.85),(13.0,14.85),(15.0,16.9),(17.82,19.55),(19.70,21.45),(21.6,23.2),(23.35,25.0),(25.15,26.35)],
        glass=(1.34, 2.45), door_z=(0.30, 2.60), belt=1.20, cove=2.92, skirt=0.60, band_top=2.72,
        cab_slant=.60, number=("9866", -.62, .92), seat_count=73, handrail="pink_pole", panto=13.9,
        lights="wide", eye=(0.0, 1.62, 1.98), desk=1.3, dash="mixed"),
    "ST14": dict(
        length=27.831, height=3.485, floor=0.35, high_floor=0.585, entrance=0.30,
        livery=CLASSIC, seat=(0.035, 0.13, 0.42), seat_shell=(0.013, 0.022, 0.06),
        modules=[(0, 10.2), (10.75, 17.08), (17.63, 27.831)],
        bogies=[4.0155, 11.6405, 16.1905, 23.8155], high_bays=[(2.90, 6.05), (21.95, 24.90)],
        doors=[(2.30, 0.87), (8.85, 1.30), (13.90, 1.30), (18.98, 1.30), (25.55, 0.87)],
        windows=ST14_WINDOWS, blind_windows=[(3.0,4.75),(4.9,6.35),(6.5,7.95),(8.10,10.02),(10.95,12.85),(13.0,14.85),(15.0,16.9),(17.82,19.55),(19.70,21.45),(21.6,23.2),(23.35,25.0),(25.15,26.35)],
        glass=(1.30, 2.45), door_z=(0.30, 2.60), belt=1.20, cove=2.88, skirt=0.52, band_top=2.68,
        cab_slant=.60, number=("0777", -.62, .91), seat_count=74, handrail="metal", panto=13.9,
        lights="round", eye=(0.0, 1.62, 1.98), desk=1.26, dash="mixed"),
    "ST15": dict(
        length=43.95, height=3.60, floor=0.28, high_floor=0.45, entrance=0.28,
        livery=dict(body="yellow", window="yellow", skirt="yellow", roof="yellow", cove="yellow"),
        seat=(0.5, 0.27, 0.115), seat_shell=(0.44, 0.23, 0.095),
        # Scaled from Stadler TI_HEAG0324de p.2, front at the right of the drawing.
        modules=[(0, 12.10), (12.93, 16.55), (17.27, 26.73), (27.56, 31.08), (31.90, 43.95)],
        bogies=[4.55, 10.10, 19.20, 24.82, 33.78, 39.38],
        high_bays=[(3.12,5.95),(8.85,11.50),(17.90,20.55),(23.48,26.13),(32.42,35.13),(38.04,40.90)],
        doors=[(2.12, 0.80), (8.00, 1.30), (14.23, 1.30), (22.03, 1.30), (28.90, 1.30), (36.67, 1.30), (41.98, 0.80)],
        windows=[(3.15,6.15),(8.85,11.55),(13.05,13.45),(15.37,16.20),(17.70,20.90),(23.00,26.30),(27.75,28.10),(29.85,30.80),(32.25,35.65),(37.65,41.02)],
        blind_windows=[(3.15,5.85),(5.98,8.65),(8.78,11.56),(13.12,16.15),(17.71,20.60),(20.73,23.45),(23.58,26.28),(27.78,30.78),(32.25,35.15),(35.28,38.05),(38.18,41.05)],
        glass=(1.02, 2.65), door_z=(0.28, 2.70), belt=0.98, cove=2.90, skirt=0.42, cab_slant=.60, sign_z=2.69,
        bands=[(1.85,2.78,.68,2.88),(3.0,11.8,.88,2.88),(13.0,16.3,.88,2.88),(17.5,26.5,.88,2.88),(27.7,30.9,.88,2.88),(32.1,41.2,.88,2.88),(41.28,42.45,.68,2.88)],
        lights="slit", panto=4.4, driver_door=True, number=("22112", -.75, .85),
        seat_count=100, handrail="metal", eye=(0.0, 1.66, 1.92), desk=1.12, dash="screens"),

}
COLORS = {
    # Triebwagen 57
    "cream": ((0.80, 0.66, 0.38), 0.32, 0), "red_line": ((0.55, 0.02, 0.015), 0.35, 0), "green_grey": ((0.10, 0.125, 0.095), 0.5, 0), "roof_grey": ((0.075, 0.08, 0.085), 0.7, 0),
    "wood": ((0.27, 0.095, 0.032), 0.4, 0), "brass": ((0.62, 0.42, 0.12), 0.28, 0.9), "glass_wing": ((0.03, 0.045, 0.05), 0.04, 0),
    "white": ((0.86, 0.86, 0.83), 0.35, 0), "orange": ((0.78, 0.115, 0.02), 0.35, 0), "blue": ((0.012, 0.04, 0.36), 0.35, 0),
    "yellow": ((0.96, 0.57, 0.008), 0.32, 0), "black": ((0.012, 0.012, 0.014), 0.25, 0), "glass": ((0.03, 0.045, 0.05), 0.05, 0),
    "glass_front": ((0.03, 0.045, 0.05), 0.04, 0), "inner": ((0.62, 0.62, 0.58), 0.75, 0), "floor": ((0.09, 0.09, 0.1), 0.85, 0),
    "pole": ((0.75, 0.52, 0.06), 0.35, 0.3), "pink_pole": ((0.66, 0.28, 0.43), 0.40, 0.10), "metal": ((0.32, 0.33, 0.35), 0.45, 0.8), "dark": ((0.035, 0.036, 0.04), 0.75, 0),
    "rubber": ((0.03, 0.03, 0.032), 0.9, 0), "roofbox": ((0.42, 0.43, 0.45), 0.6, 0.1), "lamp_head": ((1, 0.96, 0.85), 0.2, 0),
    "lamp_tail": ((0.6, 0.01, 0.01), 0.3, 0), "ceiling_light": ((1, 0.97, 0.9), 0.5, 0), "desk": ((0.05, 0.053, 0.06), 0.7, 0),
    "bellow_in": ((0.07, 0.072, 0.078), 0.85, 0), "cab_slate": ((0.088, 0.112, 0.172), 0.6, 0), "paper": ((0.62, 0.62, 0.58), 0.8, 0), "key_amber": ((0.95, 0.62, 0.12), 0.35, 0), "cab_blue": ((0.055, 0.1, 0.21), 0.5, 0), "cab_beige": ((0.5, 0.4, 0.25), 0.6, 0), "cab_grey": ((0.23, 0.26, 0.26), 0.5, 0), "cab_white": ((0.6, 0.62, 0.62), 0.5, 0), "cab_blind": ((0.01, 0.06, 0.25), 0.4, 0),
    "key_red": ((0.6, 0.02, 0.02), 0.35, 0), "key_green": ((0.02, 0.3, 0.2), 0.35, 0), "key_yellow": ((0.75, 0.62, 0.02), 0.35, 0), "key_white": ((0.66, 0.68, 0.68), 0.4, 0), "key_blue": ((0.02, 0.1, 0.5), 0.35, 0),
    "cab_dark": ((0.045, 0.048, 0.054), 0.72, 0), "cab_desk": ((0.075, 0.08, 0.09), 0.6, 0), "cab_floor": ((0.07, 0.068, 0.066), 0.9, 0), "red": ((0.6, 0.02, 0.02), 0.5, 0),
}


def floor_at(sp, y):
    return sp.get("high_floor", sp["floor"]) if any(a <= y <= b for a,b in sp.get("high_bays", [])) else sp["floor"]


def seat_rows(sp, front, rear, first, last):
    """Candidates by side; door-side vestibules remain unobstructed."""
    a = front + (max(2.85, sp["doors"][0][0] + .48) if first else .15)
    b = rear - (0.95 if last else .18)
    doors = [d for d in sp["doors"] if front <= d[0] <= rear]
    y = a + .31
    while y < b - .24:
        for sx in (-1, 1):
            # Leave full depth at doors; on the blind side selected opposing seats may remain.
            free = all(abs(y-c) > w/2+.34 for c,w in doors) if sx > 0 else True
            if free and not (first and y < 3.12):
                # Seat cannot straddle a high-platform step.
                if floor_at(sp, y-.24) == floor_at(sp,y+.28): yield sx,y
        y += .79


def seat_places(sp):
    """[module,x,front-distance,local floor]; no extra data for legacy trams."""
    n=len(sp["modules"])
    candidates=[]
    for i,(f,r) in enumerate(sp["modules"]):
        for sx,y in seat_rows(sp,f,r,i==0,i==n-1):
            # Prefer pairs at windows, not the blind-side space directly opposite an entry.
            nearest=min((abs(y-c) for c,w in sp["doors"]),default=999)
            for dx in (.38,.86):
                candidates.append((i,sx*dx+sx*.02,y,nearest,sx))
    target=sp.get("seat_count",len(candidates))
    # Omit some blind-side aisle seats opposite doors to leave wheelchair and standing space.
    ranked=sorted(candidates,key=lambda x:(x[4]<0 and x[3]<.70, x[4]<0 and x[3]<1.05, x[4]<0 and abs(x[1])<.6, -x[3]))
    keep=set((i,x,y) for i,x,y,_,_ in ranked[:target])
    return [[i,round(x,3),round(y,3),round(floor_at(sp,y),3)] for i,x,y,_,_ in candidates if (i,x,y) in keep]
