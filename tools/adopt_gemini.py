#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""見て選んだ絵を置き場(assets/art/signature/<クラブ>/<カードid>_gemini.png)に入れる。端まで通った枠線・罫線は白く消す。手元だけ。

    python tools/adopt_gemini.py <保存先> [外すid ...] [--solo id ...]    保存先の絵を全部入れる(外すid は入れない)
    --solo の人は、選手から離れたもの(見出しの文字・番号・ボール)を消してから入れる
"""
import pathlib
import sys

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import gen_gemini_art as G   # noqa: E402


def clean(im):
    """端から端まで(92% 以上)白でない縦・横の線と、その隣 2px を白くする"""
    im = im.convert("RGB")
    w, h = im.size
    px = im.load()
    ink = lambda x, y: sum(px[x, y]) < 720
    cols = [x for x in range(w) if sum(ink(x, y) for y in range(0, h, 4)) >= h / 4 * .92]
    rows = [y for y in range(h) if sum(ink(x, y) for x in range(0, w, 4)) >= w / 4 * .92]
    if len(cols) > w * .05 or len(rows) > h * .05:
        return im, 0
    for x in {a + d for a in cols for d in (-2, -1, 0, 1, 2) if 0 <= a + d < w}:
        for y in range(h):
            px[x, y] = (255, 255, 255)
    for y in {a + d for a in rows for d in (-2, -1, 0, 1, 2) if 0 <= a + d < h}:
        for x in range(w):
            px[x, y] = (255, 255, 255)
    return im, len(cols) + len(rows)


def solo(im):
    """3つに分けて、それぞれいちばん大きなかたまりだけ残す"""
    w, h = im.size
    px = im.load()
    for k in range(3):
        x0, x1 = round(w * k / 3), round(w * (k + 1) / 3)
        # 外の白(縁からたどれる所)。選手の中の影の線は外に面していないので消さない
        out, st = set(), [(x, y) for x in range(x0, x1, 3) for y in (0, (h - 1) // 3 * 3)]
        while st:
            x, y = st.pop()
            if (x, y) in out or not (x0 <= x < x1 and 0 <= y < h) or sum(px[x, y]) < 720:
                continue
            out.add((x, y))
            st += [(x + 3, y), (x - 3, y), (x, y + 3), (x, y - 3)]
        lab, best, comps = {}, set(), []
        for sy in range(0, h, 3):
            for sx in range(x0, x1, 3):
                if (sx, sy) in lab or sum(px[sx, sy]) >= 720:
                    continue
                st, comp = [(sx, sy)], set()
                lab[(sx, sy)] = 1
                while st:
                    x, y = st.pop()
                    comp.add((x, y))
                    for q in ((x + 3, y), (x - 3, y), (x, y + 3), (x, y - 3)):
                        if x0 <= q[0] < x1 and 0 <= q[1] < h and q not in lab and sum(px[q]) < 720:
                            lab[q] = 1
                            st.append(q)
                comps.append(comp)
                if len(comp) > len(best):
                    best = comp
        for comp in comps:
            if comp is best or not any(q in out for x, y in comp for q in ((x + 3, y), (x - 3, y), (x, y + 3), (x, y - 3))):
                continue
            for (x, y) in comp:
                for dx in range(-3, 4):
                    for dy in range(-3, 4):
                        if x0 <= x + dx < x1 and 0 <= y + dy < h:
                            px[x + dx, y + dy] = (255, 255, 255)
    return im


if __name__ == "__main__":
    if sys.argv[1] == "--check":   # 枠線入りなら 3 で終わる(gen_gemini_many.sh が1回だけ頼み直す)
        sys.exit(3 if clean(Image.open(sys.argv[2]))[1] else 0)
    rest = sys.argv[2:]
    only = set(rest[rest.index("--solo") + 1:]) if "--solo" in rest else set()
    skip = set(rest) - only
    n = 0
    for f in sorted(pathlib.Path(sys.argv[1]).glob("*.png")):
        if f.stem in skip:
            continue
        im, k = clean(Image.open(f))
        if f.stem in only:
            im = solo(solo(im))   # 2回: ①の丸を消すと中の数字が外に出る
        out = G.OWN / G.card_info(f.stem)["club_id"] / (f.stem + "_gemini.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        if out.exists():
            out.replace(out.with_suffix(".ng"))
        im.save(out)
        n += 1
        print(f.stem, "線を消した %d" % k if k else "")
    print("入れた", n)
