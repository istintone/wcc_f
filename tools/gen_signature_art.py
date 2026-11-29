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


STAND_H = 374   # 立ち絵の背丈(セル 420×500 の物差し。docs/41 のサイズ基準)
FOOT_Y = 470    # 足元


def keep_main(cell, gap=24):
    """いちばん大きなかたまり(選手)と、その近く(gap 以内)のもの(ボールなど)だけ残す。隣のセルからはみ出した切れ端を消す"""
    a = cell.split()[3]
    sw, sh = max(1, cell.width // 4), max(1, cell.height // 4)   # 1/4 に縮めて数える
    m = a.resize((sw, sh)).load()
    lab = [[0] * sw for _ in range(sh)]
    comps = []
    for y in range(sh):
        for x in range(sw):
            if m[x, y] > 40 and not lab[y][x]:
                n = len(comps) + 1
                st, box, cnt = [(x, y)], [x, y, x, y], 0
                lab[y][x] = n
                while st:
                    cx, cy = st.pop(); cnt += 1
                    box = [min(box[0], cx), min(box[1], cy), max(box[2], cx), max(box[3], cy)]
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < sw and 0 <= ny < sh and not lab[ny][nx] and m[nx, ny] > 40:
                            lab[ny][nx] = n; st.append((nx, ny))
                comps.append((cnt, box))
    if len(comps) <= 1:
        return cell
    big = max(range(len(comps)), key=lambda i: comps[i][0])
    g = gap // 4
    B = comps[big][1]
    near = lambda b: not (b[2] < B[0] - g or b[0] > B[2] + g or b[3] < B[1] - g or b[1] > B[3] + g)
    line = lambda b: b[2] - b[0] <= 2 and b[3] - b[1] >= sh * 0.6   # セルの境目の線(細くて縦に長い)。Gemini が描くことがある
    keep = {i + 1 for i, (cnt, b) in enumerate(comps) if i == big or (near(b) and not line(b))}
    px = cell.load()
    for y in range(cell.height):
        row = lab[min(sh - 1, y * sh // cell.height)]
        for x in range(cell.width):
            if px[x, y][3] and row[min(sw - 1, x * sw // cell.width)] not in keep:
                px[x, y] = (255, 255, 255, 0)
    return cell


def erase_rules(im):
    """縦に通った細い線(セルの境目の罫線。Gemini が描くことがある)を白く塗る。上から下まで 90% 以上が白でない列"""
    im = im.convert("RGB")
    w, h = im.size
    px = im.load()
    for x in range(w):
        if sum(1 for y in range(0, h, 2) if sum(px[x, y]) < 708) >= h // 2 * 0.9:
            for y in range(h):
                px[x, y] = (255, 255, 255)
    return im


def cut3(f):
    """1枚(左から 立ち絵 / プレイ絵 / 喜びの絵)を3つに切り分け、白い背景を抜き、大きさをそろえて幅 W に。
    大きさ: 立ち絵の背丈を STAND_H にする倍率を3枚に同じく掛け、足元を FOOT_Y・横は真ん中に置く(はみ出すときだけ、その絵を縮める)。
    描いた側(Gemini など)の大きさが毎回ぶれても、ゲームの中では背丈がそろう(→docs/42 §42.5)"""
    im = erase_rules(Image.open(f))
    cw = im.width / 3
    cells = [keep_main(clear_bg(im.crop((round(cw * k), 0, round(cw * (k + 1)), im.height)))) for k in range(3)]
    boxes = [c.getbbox() for c in cells]
    s0 = STAND_H / max(1, (boxes[0][3] - boxes[0][1])) if boxes[0] else 1
    out = {}
    for k, kind in enumerate(KINDS):
        b = boxes[k]
        canvas = Image.new("RGBA", (420, 500), (255, 255, 255, 0))
        if b:
            piece = cells[k].crop(b)
            s = min(s0, 410 / piece.width, FOOT_Y / piece.height)
            piece = piece.resize((max(1, round(piece.width * s)), max(1, round(piece.height * s))), Image.LANCZOS)
            canvas.alpha_composite(piece, (210 - piece.width // 2, FOOT_Y - piece.height))
        out[kind] = data_url(canvas.resize((W, round(500 * W / 420)), Image.LANCZOS))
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
