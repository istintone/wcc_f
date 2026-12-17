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
import hashlib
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
LEG_GAP = 0.88              # 囲まれた白を背景と見なすのは、足首より下まで届く塊だけ(0.75 では白いパンツまで抜けた。2026-12-17)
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


def clear_bg(im, inner=True):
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
    if not inner:   # Gemini の絵は地面の影が無いので2段目は要らない(ひざ滑りの白いパンツが抜けた。2026-12-17)
        return im
    # 2段目: 外とつながっていない真っ白の広い塊のうち、絵の下のほう(足元)にあるもの。脚と地面の影に囲まれた背景(2026-11-30。
    # pftb の絵で脚の間の白が残った)。ユニフォームの白は陰影があって真っ白の面が小さいので残る
    pure = lambda c: c[3] and min(c[:3]) >= 248
    ys = [y for y in range(h) for x in range(0, w, 4) if px[x, y][3]]
    top, bot = (min(ys), max(ys)) if ys else (0, h)
    lab = bytearray(w * h)
    for sy in range(h):
        for sx in range(w):
            if lab[sy * w + sx] or not pure(px[sx, sy]):
                continue
            comp, st = [], [(sx, sy)]
            lab[sy * w + sx] = 1
            while st:
                x, y = st.pop(); comp.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not lab[ny * w + nx] and pure(px[nx, ny]):
                        lab[ny * w + nx] = 1; st.append((nx, ny))
            if len(comp) >= w * h * 0.004 and max(y for _, y in comp) > top + (bot - top) * LEG_GAP:
                for x, y in comp:
                    px[x, y] = (255, 255, 255, 0)
    
    return im


def data_url(im):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=84, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


STAND_H = 455   # 立ち絵の背丈(セル 420×500 の物差し)。ゲームの汎用の絵(背丈が枠の 95%)に近づける(2026-11-30。374 では一回り小さかった)
FOOT_Y = 494    # 足元(汎用の絵と同じく下端近く)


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
    scrap = lambda cnt, b: cnt < comps[big][0] * 0.04 and (b[0] <= 1 or b[2] >= sw - 2)   # 左右の縁に付いた小さい切れ端 = 隣のセルの手や足
    keep = {i + 1 for i, (cnt, b) in enumerate(comps) if i == big or (near(b) and not line(b) and not scrap(cnt, b))}
    px = cell.load()
    for y in range(cell.height):
        row = lab[min(sh - 1, y * sh // cell.height)]
        for x in range(cell.width):
            if px[x, y][3] and row[min(sw - 1, x * sw // cell.width)] not in keep:
                px[x, y] = (255, 255, 255, 0)
    return cell


def erase_rules(im):
    """縦に通った細い線(セルの境目の罫線。Gemini が描くことがある)を白く塗る。
    罫線と見なすのは: 上から下まで 97% 以上が白でなく、その色が灰色(色みが無い)で、4px 離れた両隣の列がほぼ白の列。
    選手の体を縦に貫く列(上から下までいっぱいに描いた絵の真ん中)を消さないため(2026-11-30。bar04・bar07 で縦の線が出た)"""
    im = im.convert("RGB")
    w, h = im.size
    px = im.load()
    ys = range(0, h, 2)
    dark = lambda x, y: sum(px[x, y]) < 708
    gray = lambda c: max(c) - min(c) < 24
    for x in range(4, w - 4):
        col = [y for y in ys if dark(x, y)]
        if len(col) < len(ys) * 0.97 or sum(1 for y in col if gray(px[x, y])) < len(col) * 0.95:
            continue
        if any(sum(1 for y in ys if dark(x + d, y)) > len(ys) * 0.3 for d in (-4, 4)):
            continue
        for xx in range(x - 1, x + 2):
            for y in range(h):
                if gray(px[xx, y]):
                    px[xx, y] = (255, 255, 255)
    return im


def cut3(f):
    """1枚(左から 立ち絵 / プレイ絵 / 喜びの絵)を3つに切り分け、白い背景を抜き、大きさをそろえて幅 W に。
    大きさ: 立ち絵の背丈を STAND_H にする倍率を3枚に同じく掛け、足元を FOOT_Y・横は真ん中に置く(はみ出すときだけ、その絵を縮める)。
    描いた側(Gemini など)の大きさが毎回ぶれても、ゲームの中では背丈がそろう(→docs/42 §42.5)"""
    im = erase_rules(Image.open(f))
    cw = im.width / 3
    cells = [keep_main(clear_bg(im.crop((round(cw * k), 0, round(cw * (k + 1)), im.height)), not f.stem.endswith("_gemini"))) for k in range(3)]
    boxes = [c.getbbox() for c in cells]
    s0 = STAND_H / max(1, (boxes[0][3] - boxes[0][1])) if boxes[0] else 1
    out = {}
    for k, kind in enumerate(KINDS):
        b = boxes[k]
        canvas = Image.new("RGBA", (420, 500), (255, 255, 255, 0))
        if b:
            piece = cells[k].crop(b)
            s = min(s0, 416 / piece.width, FOOT_Y / piece.height)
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
    """変わった絵だけ作り直す(前回の結果と、元の絵の大きさ・更新時刻・切り出しの道具の版を覚えておく)。全部やり直すときは --all"""
    src = sources()
    if not src:
        sys.exit("取り込む絵が見つからない: " + str(SRC) + " / " + str(OWN))
    cache_p = OUT.with_name("sig.cache.local.json")
    ver = hashlib.md5(pathlib.Path(__file__).read_bytes()).hexdigest()   # 切り出しの道具を直したら全部やり直す
    cache = {} if "--all" in sys.argv or not cache_p.exists() else json.loads(cache_p.read_text(encoding="utf-8"))
    if cache.get("ver") != ver:
        cache = {"ver": ver, "items": {}}
    items, art, n_new = cache["items"], {}, 0
    for cid, (f, _) in src.items():
        st = f.stat()
        key = "%s|%d|%d" % (f.name, st.st_size, int(st.st_mtime))
        old = items.get(cid)
        if old and old.get("key") == key:
            art[cid] = old["art"]
        else:
            art[cid] = cut3(f); items[cid] = {"key": key, "art": art[cid]}; n_new += 1
    for cid in list(items):
        if cid not in src:
            del items[cid]
    cache_p.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"names": {}, "teams": {}, "art": art}, ensure_ascii=False), encoding="utf-8")
    kb = OUT.stat().st_size // 1024
    n_own = sum(1 for v in src.values() if v[1] == "wcc_f")
    print("取り込んだ %d 人(作り直し %d ・ wcc_f の置き場 %d ・ pftb %d)(%d KB)→ %s" % (len(art), n_new, n_own, len(art) - n_own, kb, OUT.name))


if __name__ == "__main__":
    main()
