"""Arheilgen kolu: şehrin kuzeyindeki koridor (Linie 8, Hauptbahnhof–Arheilgen Dreieichweg).
Nordbahnhof'un kuzeyi banliyödür: eğik çatılı evler, bahçeler, önündeki çimler aynı kurallarla kurulur."""
from shapely.geometry import box

# Koordinatlar metre: x = doğu, z = güney (kuzey negatif). Eksen Willy-Brandt-Platz'tan (z≈-510)
# Dreieichweg balon halkasına (z≈-5450) kadar; Löwenplatz'ta doğuya x≈1110'a kadar şişer.
FRAME = box(430, -5560, 1260, -470)        # haritaya giren kuzey koridoru (BOUNDS'a eklenir)
CORRIDOR = box(430, -5560, 1260, -1980)    # Nordbahnhof'un kuzeyi: Arheilgen köyü, banliyö kuralları
BELT = (CORRIDOR, 12, .5)                   # bahçe ağaçları: alan, karelaj (m), dolu kare oranı
