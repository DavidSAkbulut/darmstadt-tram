"""Modern elektro-pnömatik kapının sesleri: kısa hava tıslaması, yumuşak kayma, lastik contanın kapanışı.
python tools/door_sounds.py  → sounds/door_open.mp3, sounds/door_close.mp3 (numpy ve ffmpeg gerekir)"""
import subprocess
from pathlib import Path
import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "sounds"
PEAK = 10 ** (-9 / 20)
rng = np.random.default_rng(12)


def noise(seconds, low, high):
    """low–high Hz arasında, kenarları yumuşak gürültü"""
    n = int(seconds * RATE); f = np.fft.rfftfreq(n, 1 / RATE)
    shape = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    x = np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * shape, n)
    return x / np.abs(x).max()


def envelope(seconds, *points):
    """(saniye, düzey) noktaları arasında yumuşak geçiş"""
    t = np.arange(int(seconds * RATE)) / RATE; at, level = zip(*points)
    return np.interp(t, at, level) ** 2


def hiss(seconds): return noise(seconds, 1800, 6500) * envelope(seconds, (0, 0), (.02, 1), (.09, .55), (seconds, 0))


def slide(seconds):
    """Rayda kayan kanat: alçak hışırtı ve sakin motor uğultusu"""
    t = np.arange(int(seconds * RATE)) / RATE; move = envelope(seconds, (0, 0), (.25, .8), (seconds * .7, .8), (seconds, 0))
    pitch = 2 * np.pi * np.cumsum(120 + 50 * np.sin(np.pi * t / seconds)) / RATE
    return (noise(seconds, 180, 900) * .5 + np.sin(pitch) * .16 + np.sin(2 * pitch) * .07) * move


def seal(strength):
    """Lastik contanın tok, kısa oturuşu"""
    seconds = .22; t = np.arange(int(seconds * RATE)) / RATE
    return (np.sin(2 * np.pi * (95 - 90 * t) * t) * np.exp(-t * 32) + noise(seconds, 120, 700) * np.exp(-t * 45) * .5) * np.minimum(1, t / .004) * strength


def mix(seconds, *layers):
    out = np.zeros(int(seconds * RATE))
    for start, level, x in layers:
        a = int(start * RATE); n = min(len(x), len(out) - a); out[a:a + n] += x[:n] * level
    return out / np.abs(out).max() * PEAK


def write(name, x):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", str(OUT / name)], input=x.astype("<f4").tobytes(), check=True)


write("door_open.mp3", mix(2.6, (0, .5, hiss(.32)), (.14, .55, slide(1.95)), (2.08, .35, seal(1)), (2.1, .12, hiss(.25))))
write("door_close.mp3", mix(2.75, (0, .2, hiss(.2)), (.05, .55, slide(2.05)), (2.08, .7, seal(1)), (2.16, .4, hiss(.38))))
