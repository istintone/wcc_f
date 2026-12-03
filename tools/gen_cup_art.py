#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""大会のロゴを絵(PNG)で差し替える(→docs/45 §45.18)。

    python tools/gen_cup_art.py

  元絵  : assets/art/cups/<大会id>_src.png(オーナーが用意した絵。白い地)
  する事: まわりの白い地(縁につながる白)だけを透明にする → 絵のある所で切り詰める → 高さ 240 に縮める
  出力  : src/js/art-cups.js(CUP_ART = { 大会id: "data:image/png;base64,..." }。生成物。手で編集しない)
          cuplogo.js の cupLogoSvg は CUP_ART にある大会だけ絵を使い、ほかは SVG のまま
"""
import base64
import io
import pathlib
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT / "assets" / "art" / "cups"
OUT = ROOT / "src" / "js" / "art-cups.js"
H = 240


def cut(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    # 白に近い所(明るく、色みが少ない)を 255 にした下絵。縁から塗りつぶして、つながった白だけを地とみなす
    px = im.load()
    m = Image.new("L", (w, h), 0)
    mp = m.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if min(r, g, b) >= 228 and max(r, g, b) - min(r, g, b) <= 24:
                mp[x, y] = 255
    for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)] + [(x, 0) for x in range(0, w, 16)] + [(x, h - 1) for x in range(0, w, 16)] + [(0, y) for y in range(0, h, 16)] + [(w - 1, y) for y in range(0, h, 16)]:
        if m.getpixel(p) == 255:
            ImageDraw.floodfill(m, p, 128)
    a = Image.eval(m, lambda v: 0 if v == 128 else 255)
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))   # 縁の白いにじみを1px 削って、なめらかに
    rgba = im.convert("RGBA")
    rgba.putalpha(a)
    box = a.point(lambda v: 255 if v > 8 else 0).getbbox()
    rgba = rgba.crop(box)
    k = H / rgba.height
    rgba = rgba.convert("RGBa").resize((max(1, round(rgba.width * k)), H), Image.LANCZOS).convert("RGBA")
    buf = io.BytesIO()
    rgba.save(buf, "PNG", optimize=True)
    return rgba.size, buf.getvalue()


def main():
    rows = []
    for p in sorted(SRC.glob("*_src.png")):
        cid = p.name[:-len("_src.png")]
        (w, h), data = cut(p)
        rows.append('  %s:{ w:%d, h:%d, src:"data:image/png;base64,%s" }' % (cid, w, h, base64.b64encode(data).decode("ascii")))
        print("%s: %dx%d %dKB" % (cid, w, h, len(data) // 1024))
    OUT.write_text("/* 生成物(tools/gen_cup_art.py)。手で編集しない。大会のロゴを絵で差し替えるもの(→docs/45 §45.18) */\nconst CUP_ART={\n" + ",\n".join(rows) + "\n};\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
