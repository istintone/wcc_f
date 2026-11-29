#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pftb のシグネチャーの絵(実在選手に似せた3枚組)を、手元だけの実名パックに取り込む(→docs/41)。

    python tools/gen_signature_art.py

  入力  ../pftb/src/assets/art/signature/{leg,wc}/<位置>/<le|wc>_<役割番号>_<名前>.(png|jpg)
        1枚に3つの絵が横に並ぶ(左から 立ち絵 / プレイ絵 / 喜びの絵)。背景は白
  出力  packs/sig.local.json   { "names":{}, "teams":{}, "art":{ カードid:{ "stand", "play", "goal" } } }(Git管理外)

実在選手の顔とクラブのエンブレム・スポンサーの文字が入っているので、公開版(art-players.js)には入れない。
build.py --real(index.local.html)か、設定の「パックを読み込む」で、この端末の中だけで使う。
"""
import base64
import io
import json
import pathlib
import re
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT.parent / "pftb" / "src" / "assets" / "art" / "signature"
OWN = ROOT / "assets" / "art" / "signature"   # wcc_f の置き場(Git管理外)。ファイル名はカード id で始める(→docs/42 §42.4)
OWN_ID = re.compile(r"^(rc[a-z]{3}\d{2}|[a-z]{3}\d{2})(?:_|$)")
OUT = ROOT / "packs" / "sig.local.json"
W = 150                     # 今の選手の絵(art-players.js)と同じ幅
KINDS = ["stand", "play", "goal"]

# ファイル名の名前 → wcc_f のカード id(tools/squads.local.txt の並び)。同じ名前が2人いるものは役割で選んだ
SIG_MAP = {
    "lisandro_martinez": "mcr04", "cubarsi": "cat03", "van_dyck": "msd03", "haland": "mcb10", "bellingham": "mdb08",
    "rodri": "mcb06", "courtois": "mdb01", "cucurella": "ldb05", "gvardiol": "mcb04", "mbappe": "mdb10", "olise": "mur08",
    "mastantuono": "mdb16", "cole_palmer": "ldb09", "yamal": "cat09", "timber": "nld02", "estevao": "ldb08", "wirtz": "msd09",
    # オールタイムレジェンド: ACミラン 2004-05(tools/legends.local.txt。→docs/43)
    "dida": "acm01", "cafu": "acm02", "nesta": "acm03", "stam": "acm04", "maldini": "acm05", "pirlo": "acm06", "gattuso": "acm07",
    "seedorf": "acm08", "kaka": "acm09", "shevchenko": "acm10", "crespo": "acm11", "inzaghi": "acm12", "ambrosini": "acm13",
    "rui_costa": "acm14", "kaladze": "acm15", "costacruta": "acm16",
}


def name_of(stem):
    """le_cb08_puyol → puyol / wc_cb02_van_dyck → van_dyck"""
    p = stem.split("_")
    return "_".join(p[2:]) if len(p) > 2 else ""


def clear_bg(im):
    """縁から白(と白に近い色)をたどって透明にする。ユニフォームの白など、縁につながっていない白は残す"""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    near = lambda c: c[0] > 236 and c[1] > 236 and c[2] > 236
    seen = bytearray(w * h)
    stack = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    while stack:
        x, y = stack.pop()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        c = px[x, y]
        if not near(c):
            continue
        px[x, y] = (255, 255, 255, 0)
        if x > 0: stack.append((x - 1, y))
        if x < w - 1: stack.append((x + 1, y))
        if y > 0: stack.append((x, y - 1))
        if y < h - 1: stack.append((x, y + 1))
    return im


def data_url(im):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=84, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def cut3(f):
    """1枚(左から 立ち絵 / プレイ絵 / 喜びの絵)を3つに切り分け、白い背景を抜いて幅 W に"""
    im = Image.open(f)
    cw = im.width / 3
    out = {}
    for k, kind in enumerate(KINDS):
        cell = clear_bg(im.crop((round(cw * k), 0, round(cw * (k + 1)), im.height)))
        h = round(cell.height * W / cell.width)
        out[kind] = data_url(cell.resize((W, h), Image.LANCZOS))
    return out


def sources():
    """取り込む絵の一覧: { カードid: (ファイル, どこから) }。wcc_f の置き場を pftb より優先する"""
    src = {}
    for f in sorted(list(SRC.glob("*/*/*.png")) + list(SRC.glob("*/*/*.jpg"))):
        cid = SIG_MAP.get(name_of(f.stem))
        if cid:
            src[cid] = (f, "pftb")
    if OWN.exists():
        for f in sorted(OWN.rglob("*")):
            m = OWN_ID.match(f.stem.lower())
            if f.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and m:
                src[m.group(1)] = (f, "wcc_f")
    return src


def main():
    src = sources()
    if not src:
        sys.exit("取り込む絵が見つからない: " + str(SRC) + " / " + str(OWN))
    art = {cid: cut3(f) for cid, (f, _) in src.items()}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"names": {}, "teams": {}, "art": art}, ensure_ascii=False), encoding="utf-8")
    kb = OUT.stat().st_size // 1024
    n_own = sum(1 for v in src.values() if v[1] == "wcc_f")
    print("取り込んだ %d 人(wcc_f の置き場 %d ・ pftb %d)(%d KB)→ %s" % (len(art), n_own, len(art) - n_own, kb, OUT.name))


if __name__ == "__main__":
    main()
