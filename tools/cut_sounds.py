"""Kapı, seyir ve durağa giriş seslerini uzun kayıtlardan keser.
python tools/cut_sounds.py <iki istasyon arası.mp3> <Jubilee.mp3> <kapı kapanış sinyali.mp3>
Kaynak: Pixabay, freesound_community (18986, 27298, 82984). Ham kayıtlar depoya konmaz."""
import subprocess, sys
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / "sounds"
RATE = 44100
HEAD, TAIL = .1, .3  # döngü kayıtlarındaki pay, js/audio.js LOOP ile aynı
SIGNAL = (2140, 4280, 6200)  # kapı sinyalinin frekansları; açılış sesinden süzülür


def read(path, start, length, filters="anull"):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(length), "-i", path, "-af", filters, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def write(name, x, rms_db, peak=.9):
    x = x * 10 ** (rms_db / 20) / np.sqrt((x ** 2).mean()); x *= min(1, peak / np.abs(x).max())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", str(OUT / f"{name}.mp3")], input=x.astype(np.float32).tobytes(), check=True)
    print(name, round(len(x) / RATE, 2), "sn, en yüksek", round(float(np.abs(x).max()), 2))


def fade(x, a, b):
    x = x.copy(); i, j = int(a * RATE), int(b * RATE)
    x[:i] *= np.linspace(0, 1, i) ** 2; x[-j:] *= np.linspace(1, 0, j) ** 2
    return x


def endless(x, blend=1.5):
    """Sonu başına eşit güçle karışan, dikişsiz döngü"""
    n = int(blend * RATE); t = np.linspace(0, np.pi / 2, n); body = x[:-n].copy()
    body[:n] = body[:n] * np.sin(t) + x[-n:] * np.cos(t)
    return np.concatenate([body[-int(HEAD * RATE):], body, body[:int(TAIL * RATE)]])


def join(a, b, lap):
    n = int(lap * RATE); t = np.linspace(0, np.pi / 2, n)
    return np.concatenate([a[:-n], a[-n:] * np.cos(t) + b[:n] * np.sin(t), b[n:]])


ride, arrival, door = sys.argv[1:4]
write("ride", endless(read(ride, 40, 11.5, "highpass=f=45")), -21)
write("ride_fast", endless(read(ride, 150, 15.5, "highpass=f=45")), -20)
write("arrive", fade(read(arrival, 22.4, 8.8, "highpass=f=60"), 1.2, 1.4), -19)
# Kayıtta hava 6,8'de boşalır, kapı 8,0'da oturur. Oyunda uyarı 1,8 sn, kapının hareketi 2,2 sn sürer
# (js/sim/trip.js); aradaki bölüm uzatılıp kapanış 4. saniyeye alınır.
WARN, MOVE, LAP = 1.8, 2.2, .1
AIR, SHUT, CALM = 6.8, 7.9, 7.25  # hava, oturma anı ve havadan sonraki sakin bölüm
whole = read(door, 0, 9.4, "highpass=f=200"); cut = lambda a, b: whole[int(a * RATE):int(b * RATE)].copy()
closing = cut(AIR - WARN, SHUT)
while len(closing) < (WARN + MOVE) * RATE - 1:
    need = WARN + MOVE - len(closing) / RATE
    closing = join(closing, cut(max(CALM, SHUT - need - LAP), SHUT), LAP)
closing = np.concatenate([closing, cut(SHUT, 8.5)])
write("door_close", fade(closing, .03, .35), -20)
quiet = ",".join(f"bandreject=f={f}:width_type=h:w=260" for f in SIGNAL)
air = fade(read(door, 6.75, .75, "highpass=f=220," + quiet), .02, .4); thud = fade(read(door, 7.96, .4, "highpass=f=90," + quiet), .004, .3)
opened = np.zeros(int(1.5 * RATE), np.float32); opened[:len(air)] += air; k = int(1.0 * RATE); opened[k:k + len(thud)] += thud * .8
write("door_open", opened, -21)
