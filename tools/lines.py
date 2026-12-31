"""Hatların gerçek raylardan bulunması: yönlü, makastan geri dönmeyen en kısa yol; duraklar yol boyunca sırayla aranır."""
import heapq, math
from shapely.geometry import LineString, Point
from shapely.ops import substring, unary_union
from streets import along, lines

KEY = lambda p: (round(p[0], 1), round(p[1], 1))
# Durakların OSM konumları: ad, enlem, boylam
HBF, HBF_IN = ("Hauptbahnhof", 49.872787, 8.6314419), ("Hauptbahnhof", 49.8723859, 8.6316268)
BA_IN, BA_OUT = ("Berliner Allee", 49.8707807, 8.6364571), ("Berliner Allee", 49.8707021, 8.6356343)
RN_IN, RN_OUT = ("Rhein-/Neckarstraße", 49.871807, 8.6438893), ("Rhein-/Neckarstraße", 49.8717361, 8.6431674)
RN_SOUTH, RN_NORTH = ("Rhein-/Neckarstraße", 49.8711916, 8.6448637), ("Rhein-/Neckarstraße", 49.8715546, 8.6446848)
LP_2, LP_6 = ("Luisenplatz", 49.8728216, 8.6517732), ("Luisenplatz", 49.872743, 8.6506364)
KONGRESS = ("Kongresszentrum", 49.8737707, 8.6561595)  # Schloss'un kuzeyindeki dönüş halkasında
SCHLOSS_W, SCHLOSS_E = ("Schloss", 49.8728254, 8.6546518), ("Schloss", 49.8728101, 8.6551375)
# Lichtenbergschule kolu: OSM'deki Linie 3 seferlerinin (66844, 5394735) durak noktaları
EAST_DOWN = [SCHLOSS_E, ("Schulstraße", 49.870044, 8.656628), ("Heinrichstraße", 49.866698, 8.655891), ("Goethestraße", 49.863336, 8.654127), ("Freiberger Platz", 49.860633, 8.652858), ("Orangerie", 49.85845, 8.651943),
             ("Knabenschule", 49.856277, 8.651265), ("Ludwigshöhstraße", 49.853628, 8.651837), ("Lichtenbergschule", 49.8507864, 8.6536781)]
EAST_UP = [("Lichtenbergschule", 49.8502737, 8.6534643), ("Ludwigshöhstraße", 49.853188, 8.652031), ("Knabenschule", 49.856198, 8.651292), ("Orangerie", 49.858788, 8.651921), ("Freiberger Platz", 49.860896, 8.653128),
           ("Goethestraße", 49.863161, 8.654089), ("Heinrichstraße", 49.866344, 8.6559), ("Schulstraße", 49.870414, 8.656677), SCHLOSS_W]
LINE3_OUT = [HBF_IN, ("Kirschenallee", 49.874799, 8.6357307), ("Kasinostraße", 49.8749859, 8.6430482), ("Klinikum", 49.8756039, 8.6474576), ("Willy-Brandt-Platz", 49.8760399, 8.6503556), ("Luisenplatz", 49.8729095, 8.6517153), *EAST_DOWN]
LINE3_BACK = [*EAST_UP, ("Luisenplatz", 49.8731327, 8.6514248), ("Willy-Brandt-Platz", 49.8760425, 8.6500388), ("Klinikum", 49.8755487, 8.6468343), ("Kasinostraße", 49.87512, 8.6437984), ("Kirschenallee", 49.8748657, 8.6351094), HBF]
# Eberstadt kolu: OSM'deki Linie 1 seferlerinin (68606, 5394882) durak noktaları
SOUTH_DOWN = [("Eschollbrücker Straße", 49.8656488, 8.6468026), ("Prinz-Emil-Garten", 49.8619137, 8.6472116), ("Bessunger Straße", 49.858562, 8.6469063), ("Landskronstraße", 49.8526737, 8.6466583),
              ("Lincoln-Siedlung", 49.8480713, 8.646342), ("Marienhöhe", 49.8436802, 8.6460481), ("Friedrich-Ebert-Straße", 49.8380583, 8.6456088), ("Carl-Ulrich-Straße", 49.8327567, 8.6451789),
              ("Von-Ketteler-Straße", 49.828671, 8.6448784), ("Katharinenstraße", 49.8243084, 8.6445728), ("Wartehalle", 49.8204432, 8.6441755), ("Modaubrücke", 49.8169217, 8.6442014),
              ("Kirche", 49.8139911, 8.6462324), ("Friedhof", 49.8110247, 8.6461193), ("Frankenstein", 49.8076231, 8.6457539)]
SOUTH_UP = [("Frankenstein", 49.8080619, 8.6457014), ("Friedhof", 49.8114837, 8.6462222), ("Kirche", 49.8143231, 8.6460253), ("Modaubrücke", 49.8168303, 8.6442825), ("Wartehalle", 49.8211494, 8.6442763),
            ("Katharinenstraße", 49.8247029, 8.6446382), ("Von-Ketteler-Straße", 49.8289982, 8.644935), ("Carl-Ulrich-Straße", 49.8331067, 8.6452447), ("Friedrich-Ebert-Straße", 49.838386, 8.6456712),
            ("Marienhöhe", 49.8433287, 8.6460644), ("Lincoln-Siedlung", 49.8484256, 8.6464072), ("Landskronstraße", 49.8530581, 8.6467147), ("Bessunger Straße", 49.8575189, 8.6468904),
            ("Prinz-Emil-Garten", 49.8613924, 8.6471455), ("Eschollbrücker Straße", 49.8651131, 8.6470178)]
# Griesheim kolu: OSM'deki Linie 9 (66882, 5394636) ve Linie 10 (14092936, 14092937) seferlerinin durak noktaları; Linie 10 aradaki üç durakta durmaz. Son durakta iki ray vardır: Linie 10 dıştakini, 4 ve 9 içtekini kullanır (oyun varsayımı)
BAR_OUTER, BAR_INNER = ("Platz Bar-le-Duc", 49.8600199, 8.5561363), ("Platz Bar-le-Duc", 49.8600375, 8.5563294)
WEST_OUT = [("Maria-Goeppert-Straße", 49.8687611, 8.6201251), ("Waldfriedhof", 49.8679294, 8.6140745), ("Otto-Hesse-Straße", 49.8663902, 8.6036553), ("Flughafenstraße", 49.8642861, 8.5884539), ("Sankt Stephan", 49.8630674, 8.5796409), ("Kantstraße", 49.8622518, 8.573761), ("Wagenhalle", 49.8611463, 8.5657736), ("Hans-Karl-Platz/Am Markt", 49.8603695, 8.5600795)]
WEST_IN = [("Hans-Karl-Platz/Am Markt", 49.8604539, 8.5606635), ("Wagenhalle", 49.861207, 8.5664159), ("Kantstraße", 49.862143, 8.5732279), ("Sankt Stephan", 49.8629559, 8.5790747), ("Flughafenstraße", 49.8642031, 8.5881091), ("Otto-Hesse-Straße", 49.8663036, 8.603276), ("Waldfriedhof", 49.8679377, 8.6143462), ("Maria-Goeppert-Straße", 49.8687025, 8.6199239)]
HALL_LOOP = [WEST_OUT[5], ("Wagenhalle", 49.8614440, 8.5658352), *WEST_IN[1:3]]  # salonun arkasından dolaşan ray; yalnız Sonderfahrt kullanır
DEPOT = [(266.7, 7266.9), (338.9, 7229.4)]  # dönüş: Frankenstein deposunun salonunu batıdan ve doğudan dolaşan dış raylar, metre
LINE1_OUT, LINE1_BACK = [HBF, BA_IN, RN_IN, RN_SOUTH, *SOUTH_DOWN], [*SOUTH_UP, RN_NORTH, RN_OUT, BA_OUT, HBF_IN, HBF]
LINE7_OUT, LINE7_BACK = [*EAST_UP, LP_6, RN_SOUTH, *SOUTH_DOWN], [*SOUTH_UP, RN_NORTH, LP_2, *EAST_DOWN, EAST_UP[0]]
# Linie 8 kuzey ucundaki Luisenplatz peronları (gerçek seferin durak noktaları); sürülebilir hat aşağıda.
# Frankenstein uçları Linie 1/7 ile aynı peronlar: depo halkası (DEPOT) yalnız bu düğümlerden bağlanır
LP_8N, LP_8S = ("Luisenplatz", 49.8730416, 8.6512278), ("Luisenplatz", 49.8728645, 8.6507601)
LINE8_NORTH = [*SOUTH_UP, RN_NORTH, LP_8N, ("Willy-Brandt-Platz", 49.8766358, 8.6503215)]
LINE8_SOUTH = [("Willy-Brandt-Platz", 49.8761018, 8.6504553), LP_8S, RN_SOUTH, *SOUTH_DOWN]
# Sürülebilir Linie 8 (her durak) ve Linie 6 (ekspres): Eberstadt (Frankenstein) ↔ Arheilgen (Dreieichweg); güney koridoru Linie 1/7 ile ortak, kuzey ucu yeni (duraklar OSM seferlerinden)
NORTH_UP = [("Pallaswiesenstraße", 49.8808533, 8.6508075), ("Rhönring", 49.8847018, 8.6516944), ("Nordbahnhof", 49.8912342, 8.6531895),
            ("Merck", 49.8960567, 8.6543736), ("Maulbeerallee", 49.8984194, 8.6549061), ("Im Fiedlersee", 49.901911, 8.6555413),
            ("Fuchsstraße", 49.9060232, 8.6564434), ("Löwenplatz", 49.9108224, 8.6574878), ("Messeler Straße", 49.9135507, 8.6551399),
            ("Kolpingweg", 49.9178062, 8.6546325)]
DREIEICHWEG = ("Dreieichweg", 49.9206417, 8.6544023)
NORTH_DOWN = [("Kolpingweg", 49.917484, 8.6545884), ("Messeler Straße", 49.9131906, 8.6552905), ("Löwenplatz", 49.910538, 8.6573799),
              ("Fuchsstraße", 49.906387, 8.6564665), ("Im Fiedlersee", 49.9015788, 8.6554266), ("Maulbeerallee", 49.8980896, 8.6547882),
              ("Merck", 49.8956723, 8.6542407), ("Nordbahnhof", 49.8908999, 8.6530861), ("Rhönring", 49.8842647, 8.6515304),
              ("Pallaswiesenstraße", 49.8811731, 8.650834)]
LINE8_OUT = [*LINE8_NORTH, *NORTH_UP, DREIEICHWEG]       # Frankenstein → Dreieichweg, her durak
LINE8_BACK = [DREIEICHWEG, *NORTH_DOWN, *LINE8_SOUTH]    # Dreieichweg → Frankenstein, her durak
DREIECK = [(894.3, -5413.2)]  # Dreieichweg balon halkasının kuzey ucu (metre); tramvay burada döner
# Linie 4 ve 5 yalnız geçer: 4 Griesheim–Kranichstein, 5 Böllenfalltor'a
TZ_IN, TZ_OUT = ("TZ Rhein Main", 49.8698236, 8.6280484), ("TZ Rhein Main", 49.8697637, 8.6274144)
WB_N, WB_S = LINE8_NORTH[-1], LINE8_SOUTH[0]
# Linie 6 Schnelllinie = Linie 8'in ekspresi (orijinal OSM seferleri 68637/11186217): güney koridorunda seyrek durur, Arheilgen'de her durakta
EXPRESS = ("Frankenstein", "Friedhof", "Modaubrücke", "Wartehalle", "Marienhöhe", "Landskronstraße", "Bessunger Straße", "Rhein-/Neckarstraße", "Luisenplatz", "Willy-Brandt-Platz", *(n for n, _, _ in NORTH_UP), "Dreieichweg")
express = lambda stops: [x for x in stops if x[0] in EXPRESS]
LINE6_OUT, LINE6_BACK = express(LINE8_OUT), express(LINE8_BACK)
LINE10_OUT, LINE10_BACK = [HBF, TZ_OUT, *WEST_OUT[3:], BAR_OUTER], [BAR_OUTER, *WEST_IN[:5], TZ_IN, HBF_IN, HBF]
TO_BAR = [RN_OUT, BA_OUT, TZ_OUT, *WEST_OUT, BAR_INNER, *WEST_IN, TZ_IN, BA_IN, RN_IN]  # Linie 4 Griesheim'daki halkada döner
# Linie 9 oyunda Schloss'un çevresindeki halkada döner; gerçekte Böllenfalltor'a sürer
LINE9_OUT, LINE9_BACK = [SCHLOSS_W, LP_6, *TO_BAR[:TO_BAR.index(BAR_INNER) + 1]], [*TO_BAR[TO_BAR.index(BAR_INNER):], LP_2, KONGRESS, SCHLOSS_W]
PASSING = {"4": ("north", [WB_S, LP_8S, *TO_BAR, LP_8N, WB_N], "north"),
           "5": ("north", [WB_S, LINE3_OUT[5], *EAST_DOWN[:2]], "east"), "5back": ("east", [*EAST_UP[-2:], LINE3_BACK[len(EAST_UP)], WB_N], "north")}


def network(ways):
    """ways: (noktalar, tek yön mü)"""
    adj = {}
    for pts, is_one in ways:
        g = [KEY(p) for p in pts]
        for a, b in zip(g, g[1:]):
            adj.setdefault(a, []).append(b); adj.setdefault(b, [])
            if not is_one: adj[b].append(a)
    return adj


def leg(adj, state, goal, max_turn):
    """state = (düğüm, önceki düğüm); hedefe ilk varışa kadar gidilir."""
    pq = [(0, state, None)]; prev = {}
    while pq:
        c, (u, f), before = heapq.heappop(pq)
        if (u, f) in prev: continue
        prev[(u, f)] = before
        if u == goal and before is not None:
            out, k = [], (u, f)
            while k: out.append(k); k = prev[k]
            return out[::-1]
        for v in adj.get(u, []):
            if v == f: continue
            if f:
                d = math.atan2(v[1] - u[1], v[0] - u[0]) - math.atan2(u[1] - f[1], u[0] - f[0])
                if abs((d + math.pi) % (2 * math.pi) - math.pi) > max_turn: continue
            heapq.heappush(pq, (c + math.dist(u, v), (v, u), (u, f)))
    raise RuntimeError(f"yol yok: {state[0]} -> {goal}")


def through(adj, points, max_turn=.75):
    """Verilen noktalardan sırayla geçen yol; yön bir bacaktan ötekine korunur."""
    node = lambda p: min(adj, key=lambda q: math.dist(p, q)); at = (node(points[0]), None); out = [at[0]]
    for p in points[1:]:
        path = leg(adj, at, node(p), max_turn); out += [q for q, _ in path[1:]]; at = path[-1]
    return out


def inside(pts, frame):
    """Yolun, çerçeveye ilk girdiği yerden son çıktığı yere kadarki kısmı"""
    ls = LineString(pts); hits = [ls.project(Point(c)) for g in getattr(ls.intersection(frame.exterior), "geoms", [ls.intersection(frame.exterior)]) for c in g.coords]
    return list(substring(ls, min(hits), max(hits)).coords)


def closed(ring, before, after):
    """Başladığı durakta biten halka: durağın gerisi ve ilerisi halkanın öteki ucundan tamamlanır."""
    ls = LineString(ring); return list(substring(ls, ls.length - before, ls.length).coords)[:-1] + ring + list(substring(ls, 0, after).coords)[1:]


def place(pts, stops, project):
    """Durakların yol üstündeki yeri; hat kendi üstünden geçtiği için her durak bir öncekinden sonra aranır."""
    ls, s, out = LineString(pts), 0.0, []
    for name, lat, lon in stops:
        q = Point(project({"lat": lat, "lon": lon}))
        while s < ls.length and ls.interpolate(s).distance(q) > 6: s += 2
        if s >= ls.length: raise RuntimeError(f"durak yolun üstünde değil: {name}")
        s = s + substring(ls, s, min(ls.length, s + 24)).project(q); out.append((name, s)); s += 40
    return out


def on_schedule(whole, stops, project, smooth, pays=(90, 60, 60, 60)):
    """Linie 3'ün üç seferi: gidiş, dönüş ve tur. Kalkış batıya bakan perondan, varış karşısındaki perona."""
    at = [s for _, s in place(whole, stops, project)]; ls = LineString(whole); k = len(LINE3_OUT); a, b, c, d = pays
    cut = lambda lo, hi: smooth(list(substring(ls, max(0, lo), min(ls.length, hi)).coords))
    return {"3out": (cut(at[0] - a, at[k] + c), stops[:k + 1]), "3back": (cut(at[k] - d, at[-1] + b), stops[k:]), "3round": (cut(at[0] - a, at[-1] + b), stops)}


def there_and_back(net, out, back, project, smooth, around=(), near=(), before=60, after=60):
    """Uçta depoyu dolaşıp dönen hattın gidiş, dönüş ve tur seferleri; gidiş kalkış peronunda biter.
    around: uzak uçtaki (varış→kalkış) halkanın geçtiği noktalar. near: iki ucu da halkalı hatlarda
    yakın uçtaki (dönüşün sonu→gidişin başı) halkayı yönlendiren noktalar; verilmezse closed() diker."""
    spot = lambda stops: [project({"lat": a, "lon": o}) for _, a, o in stops]; turn = len(out)
    if out[-1] == back[0]: turn, back = turn - 1, back[1:]  # varış ve kalkış aynı perondan
    ring = through(net, [*spot(out), *around, *spot(back), *near, *(spot(out)[:1] if near else [])], .9)
    whole = closed(ring, before, after); ls = LineString(whole); stops = out + back; at = [s for _, s in place(whole, stops, project)]
    cut = lambda lo, hi: smooth(list(substring(ls, max(0, lo), min(ls.length, hi)).coords))
    return {"round": (smooth(whole), stops), "out": (cut(0, at[turn] + after), stops[:turn + 1]), "back": (cut(at[turn] - before, ls.length), stops[turn:])}


def lap(pts, stops, lead=20):
    """Tam turun bir kez döşenecek kısmı; turun başı ile sonu aynı raydır."""
    first, last = stops[0]["s"], stops[-1]["s"]; return list(substring(LineString(pts), lead, lead + last - first).coords)


def fresh(path, others, gap=.08):
    """Başka hatla ortak olmayan ray parçaları; ortak ray iki kez döşenmez, kesişen ray kesilmez."""
    line = LineString(path); wide = unary_union([LineString(o).buffer(gap) for o in others])
    return [list(g.coords) for g in lines(line.difference(along(line, wide, 4).buffer(.01))) if g.length > 8]  # daha kısası, ortak rayda iki yumuşatmanın farkıdır
