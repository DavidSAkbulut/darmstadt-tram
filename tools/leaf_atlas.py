"""Altı yaprak resmini 3 x 2 gözlü tek dokuda toplar, kabuğu küçültür: python tools/leaf_atlas.py <resim klasörü>"""
import sys
from pathlib import Path
from PIL import Image, ImageFilter

SRC, OUT, CELL = Path(sys.argv[1]), Path(__file__).resolve().parents[1] / "textures", 384
atlas = Image.new("RGBA", (CELL * 3, CELL * 2))
for i in range(6):
    leaf = Image.open(SRC / f"img{i + 1}.png").convert("RGBA").resize((CELL, CELL), Image.LANCZOS)
    # Saydam bölgeye yaprak rengi yayılır; uzakta koyu kenar oluşmaz
    fill = Image.new("RGBA", leaf.size, (74, 104, 34, 255)); fill.alpha_composite(leaf)
    for radius in (6, 2):
        soft = fill.filter(ImageFilter.GaussianBlur(radius)); soft.paste(leaf, (0, 0), leaf); fill = soft
    fill.putalpha(leaf.getchannel("A")); atlas.paste(fill, (i % 3 * CELL, i // 3 * CELL))
atlas.save(OUT / "leaves.webp", quality=82, method=6, exact=True)
Image.open(SRC / "img0.jpeg").convert("RGB").resize((512, 512), Image.LANCZOS).save(OUT / "bark.webp", quality=78, method=6)
