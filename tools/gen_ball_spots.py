#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""選手のプレイ絵に描き込まれたボールの場所を探す(→docs/80 §80.2)。試合の画面だけ、そこを消して描く。

    python tools/gen_ball_spots.py          # 絵が変わった選手だけ探す
    python tools/gen_ball_spots.py --all    # 全員やり直す

  入力  src/js/art-players.js(汎用)・packs/sig.local.json(実在選手に似せた絵。あれば)
  出力  src/js/art-ball.js(汎用の分とボールの絵。公開される)
        packs/ball.local.json(実在選手の分。Git管理外。公開しない)
選手の絵を作り直したら、これも走らせてから build.py。
"""
import base64
import hashlib
import io
import json
import pathlib
import re
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = pathlib.Path(__file__).parent.parent
ANY = ROOT / "src" / "js" / "art-players.js"
SIG = ROOT / "packs" / "sig.local.json"
OUT = ROOT / "src" / "js" / "art-ball.js"
OUTL = ROOT / "packs" / "ball.local.json"
CACHE = ROOT / "tools" / "out" / "ball_cache.json"
PARTS = 4


def main():
    art = dict(re.findall(r'"(any-[^"]+_play)":"([^"]+)"', ANY.read_text(encoding="utf-8")))
    if SIG.exists():
        art.update({k: v["play"] for k, v in json.loads(SIG.read_text(encoding="utf-8"))["art"].items() if "play" in v})
    sha = {k: hashlib.sha1(v.encode()).hexdigest()[:12] for k, v in art.items()}
    old = {} if "--all" in sys.argv or not CACHE.exists() else json.loads(CACHE.read_text(encoding="utf-8"))
    todo = {k for k in art if old.get(k, [None])[0] != sha[k]}
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d)
        idx, off, ims = [], 0, {}
        with open(d / "raw.bin", "wb") as f:
            for k, v in art.items():
                im = ims[k] = Image.open(io.BytesIO(base64.b64decode(v.split(",")[1]))).convert("RGBA")
                f.write(im.tobytes())
                idx.append([k, im.width, im.height, off, k in todo])
                off += im.width * im.height * 4
        (d / "idx.json").write_text(json.dumps(idx), encoding="utf-8")
        ps = [subprocess.Popen(["node", str(ROOT / "tools" / "ball_spot.js"), str(d), str(i), str(PARTS)]) for i in range(PARTS)]
        if any([p.wait() for p in ps]):
            sys.exit("ERROR: ball_spot.js が失敗した")
        outs = [json.loads((d / ("out%d.json" % i)).read_text(encoding="utf-8")) for i in range(PARTS)]
    got = {k: v[1] for k, v in old.items() if k in art}
    for o in outs:
        got.update(o["res"])
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps({k: [sha[k], got[k]] for k in art}), encoding="utf-8")
    k, x, y, w, h = next(a for a in outs[0]["lone"] if a[0].startswith("any-"))   # ボールの絵は、汎用の絵で体から離れているもの
    b = io.BytesIO()
    ims[k].crop((x - 1, y - 1, x + w + 1, y + h + 1)).resize((64, 64), Image.LANCZOS).save(b, "WEBP", quality=90, method=6)
    pub = {k: v for k, v in sorted(got.items()) if v and k.startswith("any-")}
    OUT.write_text("/* 生成物。手で編集しない。 python tools/gen_ball_spots.py(→docs/80 §80.2)\n"
                   "   PLAYER_BALL … 汎用の絵に描き込まれたボールの円 [x, y, 半径] / BALL_IMG … 試合のボールの絵 */\n"
                   "const PLAYER_BALL=%s;\nconst BALL_IMG=\"data:image/webp;base64,%s\";\n" % (
                       json.dumps(pub, separators=(",", ":")), base64.b64encode(b.getvalue()).decode("ascii")), encoding="utf-8", newline="\n")
    loc = {k: v for k, v in sorted(got.items()) if v and not k.startswith("any-")}
    if SIG.exists():
        OUTL.write_text(json.dumps({"names": {}, "teams": {}, "art": {k: {"ball": v} for k, v in loc.items()}}), encoding="utf-8")
    sys.stdout.buffer.write(("%d 枚(新しく探した %d 枚)のうちボールあり: 汎用 %d・実在選手 %d\n" % (len(art), len(todo), len(pub), len(loc))).encode("utf-8"))


if __name__ == "__main__":
    main()
