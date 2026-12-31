"""Tek kayıttaki anonsları sessizliklerden böler: python tools/cut_voice.py <kayıt.mp3> [2|3|17|37|9|10|bar|8|6|11]
Kayıt: elevenlabs.io, ses "Emily E.- Announcements & IVR", Multilingual v2."""
import re, subprocess, sys
from pathlib import Path

LINES = {
    "2": ["welcome_schloss", "welcome_hauptbahnhof", "next_berliner", "next_rhein", "next_luisen", "next_schloss", "last_schloss", "last_hauptbahnhof"],
    "3": ["welcome3_schloss", "welcome3_hauptbahnhof", "next_kirschen", "next_kasino", "next_klinikum", "next_brandt"],
    "17": ["welcome1_eberstadt", "welcome1_hauptbahnhof", "welcome7_eberstadt", "welcome7_schloss", "next_escholl", "next_emil", "next_bessung", "next_landskron", "next_lincoln", "next_marien", "next_ebert",
           "next_ulrich", "next_ketteler", "next_katharinen", "next_wartehalle", "next_modau", "next_kirche", "next_friedhof", "next_frankenstein", "last_frankenstein"],
    "37": ["welcome3_lichtenbergschule", "welcome7_lichtenbergschule", "next_kongress", "next_schul", "next_heinrich", "next_goethe", "next_freiberger", "next_orangerie", "next_knaben", "next_ludwigs", "next_lichtenbergschule", "last_lichtenbergschule"],
    "10": ["welcome10_griesheim", "welcome10_hauptbahnhof", "next_tz", "next_maria", "next_waldfriedhof", "next_otto", "next_flughafen", "next_stephan", "next_kant", "next_wagenhalle", None],
    "9": ["welcome9_griesheim", "welcome9_schloss"],
    "bar": ["next_markt", "next_bar", "last_bar"],
    # Linie 8 (her durak) ve 6 (ekspres), Eberstadt–Arheilgen. Güney koridoru ve şehir durakları "17"/"2"/"bar" ile ortak; yalnız kuzey ucu ve karşılamalar yeni. Linie 6'nın bütün durakları ortak.
    "8": ["welcome8_eberstadt", "welcome8_arheilgen", "next_pallas", "next_rhoenring", "next_nordbahnhof", "next_merck", "next_maulbeer", "next_fiedlersee", "next_fuchs", "next_loewen", "next_messeler", "next_kolping", "last_dreieichweg"],
    "6": ["welcome6_eberstadt", "welcome6_arheilgen"],
    "dw": ["next_dreieichweg"],  # Dreieichweg Sonderfahrt'ta ara durak olabildiğinden ayrıca "next" anonsu gerekir
    "11": ["welcome11_pfungstadt", "welcome11_hauptbahnhof", "next_thueringer", "next_walther", "next_eberstadt", "next_ostend", "next_bahnuebergang", "last_pfungstadt"],
}
LINE = sys.argv[2] if len(sys.argv) > 2 else "2"
NAMES = LINES[LINE]
OUT = Path(__file__).resolve().parents[1] / ("experimental/11/voice" if LINE == "11" else "sounds/voice")  # normal oyun Linie 11 kayıtlarını yüklemez
source = sys.argv[1]


def ffmpeg(*args): return subprocess.run(["ffmpeg", "-hide_banner", "-y", *args], capture_output=True, text=True, encoding="utf8", check=True).stderr


log = ffmpeg("-i", source, "-af", "silencedetect=noise=-42dB:d=1.15", "-f", "null", "-")
h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log).groups(); total = int(h) * 3600 + int(m) * 60 + float(s)
gaps = list(zip([float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)], [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)] + [total]))
print("sessizlik", [(round(a, 1), round(b, 1)) for a, b in gaps])
edges = [0.0, *[t for g in gaps if g[0] > .5 and g[1] < total - .5 for t in g], total]
parts = list(zip(edges[::2], edges[1::2]))
if len(parts) != len(NAMES): raise SystemExit(f"{len(NAMES)} anons bekleniyordu, {len(parts)} bulundu")
OUT.mkdir(parents=True, exist_ok=True)
for name, (a, b) in zip(NAMES, parts):
    if not name: continue  # kayıtta olan ama kullanılmayan anons
    a, b = max(0, a - .06), min(total, b + .2)
    # Araç hoparlörü: dar bant, eşit seviye
    fx = f"highpass=f=180,lowpass=f=7500,loudnorm=I=-17:TP=-2:LRA=7,afade=t=out:st={b - a - .12:.2f}:d=0.12"
    ffmpeg("-ss", f"{a:.2f}", "-t", f"{b - a:.2f}", "-i", source, "-af", fx, "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-q:a", "5", "-map_metadata", "-1", str(OUT / f"{name}.mp3"))
    print(name, round(b - a, 2), (OUT / f"{name}.mp3").stat().st_size)
