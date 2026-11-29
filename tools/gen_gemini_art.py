#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Gemini の画像モデルで、選手の3枚組の絵(立ち絵・プレイ絵・喜びの絵)を作る(→docs/42 §42.5)。手元だけ。

    python tools/gen_gemini_art.py <カードid> "<②の動詞>" "<③の型>" [モデル]
    例: python tools/gen_gemini_art.py mcb01 "セービング" "拳を握って引き寄せる"

  キー   環境変数 GEMINI_API_KEY か、ホームの ~/.wcc_f_gemini.key(リポジトリに置かない)
  送る   docs/41 のプロンプト + お手本の絵2枚(置き場 assets/art/signature から。画風を合わせるため。スキルは画像を見られないので毎回添える)
         + 選手の指定(実名・クラブ・ポジション・②・③)
  保存   assets/art/signature/<クラブid>/<カードid>_gemini.png(Git管理外)。3つのセルの足元と背丈を測って出す
"""
import base64
import json
import os
import pathlib
import sys
import urllib.request

from PIL import Image

ROOT = pathlib.Path(__file__).parent.parent
OWN = ROOT / "assets" / "art" / "signature"
MODEL = "gemini-3-pro-image"
# お手本(画風だけ合わせる)。頼むポーズと同じ絵を持たないものを選ぶ(お手本のポーズを真似されないように)
REFS_GK = ["MCB/mcb10_haland.png", "MSD/msd03_van_dyck.png"]      # GK のポーズを頼むとき(セービングなど)はフィールドの選手だけ
REFS = ["MDB/mdb01_courtois.png", "MSD/msd03_van_dyck.png"]
GK_POSES = ("パワーポジション", "セービング", "パンチング", "スローイング")


def api_key():
    k = os.environ.get("GEMINI_API_KEY")
    if not k:
        p = pathlib.Path.home() / ".wcc_f_gemini.key"
        k = p.read_text(encoding="utf-8").strip() if p.exists() else ""
    if not k:
        sys.exit("キーが無い: 環境変数 GEMINI_API_KEY か ~/.wcc_f_gemini.key")
    return k


def base_prompt():
    """docs/41 のプロンプト(同じ文が2回入っているので前半だけ。進め方の段は API では使わない)"""
    t = (ROOT / "docs" / "41-signature-prompt.md").read_text(encoding="utf-8")
    t = t[:t.index("### 進め方")]
    return "\n".join(x for x in t.splitlines() if x.strip())


def card_info(cid):
    real = json.loads((ROOT / "packs" / "real.local.json").read_text(encoding="utf-8"))
    js = (ROOT / "src" / "js" / "realcards.js").read_text(encoding="utf-8")
    for name in ("REAL_ROWS", "ROOKIE_ROWS", "LEGEND_ROWS"):
        i = js.index("const %s=[" % name)
        rows = json.loads(js[i + len("const %s=" % name):js.index("];", i) + 1])
        for r in rows:
            if r[0] == cid:
                clubs = json.loads(js[js.index("const %s=[" % ("LEGEND_CLUBS" if name == "LEGEND_ROWS" else "REAL_CLUBS")) +
                                      len("const LEGEND_CLUBS=" if name == "LEGEND_ROWS" else "const REAL_CLUBS="):
                                      js.index("];", js.index("const %s=[" % ("LEGEND_CLUBS" if name == "LEGEND_ROWS" else "REAL_CLUBS"))) + 1])
                club = clubs[r[1]]
                return {"id": cid, "no": r[2], "real": real["names"].get(cid, r[3]), "club_id": club[0],
                        "club": real["teams"].get(club[0], {}).get("name", club[1]), "roles": r[4], "age": r[5],
                        "season": club[6] if len(club) > 6 else "2025-26"}
    sys.exit("カードが無い: " + cid)


def avoid_sheet():
    """今あるシグネチャーの ②プレイ絵・③喜び を1枚に並べた一覧(この中の構えと同じにしない、と添える)。packs/sig.local.json から"""
    import io
    sp = ROOT / "packs" / "sig.local.json"
    if not sp.exists():
        return None
    art = json.loads(sp.read_text(encoding="utf-8")).get("art", {})
    ids = sorted(art)
    cols, cw, ch = 8, 110, 130
    sheet = Image.new("RGB", (cols * cw * 2, ((len(ids) + cols - 1) // cols) * ch), "white")
    for n, cid in enumerate(ids):
        for k, kind in enumerate(("play", "goal")):
            u = art[cid].get(kind)
            if not u:
                continue
            im = Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGBA")
            im.thumbnail((cw - 6, ch - 6))
            bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
            sheet.paste(bg.convert("RGB"), ((n % cols) * cw * 2 + k * cw, (n // cols) * ch))
    buf = io.BytesIO(); sheet.save(buf, "PNG")
    return buf.getvalue()


def measure(path):
    """3つのセルごとに、白以外の範囲(上・下の y)を測る。下 = 足元(470 に近いほどよい)"""
    im = Image.open(path).convert("RGB")
    w, h = im.size
    out = []
    for k in range(3):
        cell = im.crop((round(w * k / 3), 0, round(w * (k + 1) / 3), h))
        px = cell.load()
        ys = [y for y in range(h) if any(sum(px[x, y]) < 700 for x in range(0, cell.width, 3))]
        out.append((round(min(ys) * 500 / h), round(max(ys) * 500 / h)) if ys else None)   # 高さ 500 に換算
    return out


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    cid, pose2, pose3 = sys.argv[1], sys.argv[2], sys.argv[3]
    model = sys.argv[4] if len(sys.argv) > 4 else MODEL
    c = card_info(cid)
    ask = (base_prompt() + "\n\n### 今回の選手\n"
           "選手: %s(%s %s シーズン、%s歳)。ポジション: %s。背番号: %s\n"
           "ユニフォーム: %s\n"
           "② プレイ絵の動詞: %s\n③ ゴールモーションの型: %s\n"
           "**サッカーボールは描かないでください(3枚とも)。**ボールが無くても動きが伝わる構えにする\n"
           "添付の1枚目・2枚目は画風の参考です(ポーズは真似しない)。3枚目は、すでに作った選手たちのプレイ絵と喜びの絵の一覧です。"
           "**この一覧の中のどの構えとも違うポーズ**にしてください。文章での説明は不要です。画像だけを作成してください。") % (
        c["real"], c["club"], c["season"], c["age"], c["roles"], c["no"],
        "そのクラブのそのシーズンの**ゴールキーパーのユニフォーム**(フィールドの選手とは違う色。グローブを付ける)" if c["roles"].split("/")[0] == "GK"
        else "そのクラブのそのシーズンのユニフォーム", pose2, pose3)
    parts = [{"text": ask}]
    for r in (REFS_GK if pose2 in GK_POSES else REFS):
        p = OWN / r
        mime = "image/png" if p.suffix == ".png" else "image/jpeg"
        parts.append({"inline_data": {"mime_type": mime, "data": base64.b64encode(p.read_bytes()).decode("ascii")}})
    av = avoid_sheet()
    if av:
        parts.append({"inline_data": {"mime_type": "image/png", "data": base64.b64encode(av).decode("ascii")}})
    body = {"contents": [{"parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "21:9"}}}
    req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent" % model,
                                 data=json.dumps(body).encode("utf-8"),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": api_key()})
    try:
        res = json.loads(urllib.request.urlopen(req, timeout=300).read())
    except urllib.error.HTTPError as e:
        sys.exit("API のエラー: %s %s" % (e.code, e.read().decode("utf-8", "replace")[:400]))
    img = None
    for cand in res.get("candidates", []):
        for p in cand.get("content", {}).get("parts", []):
            d = p.get("inline_data") or p.get("inlineData")
            if d:
                img = base64.b64decode(d["data"])
    if not img:
        sys.exit("画像が返ってこなかった: " + json.dumps(res, ensure_ascii=False)[:400])
    out = OWN / c["club_id"] / ("%s_gemini.png" % cid)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".raw")
    tmp.write_bytes(img)
    Image.open(tmp).convert("RGB").save(out)
    w, h = Image.open(out).size
    tmp.unlink()
    m = measure(out)
    sys.stdout.buffer.write(("保存: %s(%d×%d)\n" % (out.relative_to(ROOT), w, h)).encode("utf-8"))
    for k, nm in enumerate(["①立ち絵", "②プレイ絵", "③喜び"]):
        sys.stdout.buffer.write(("  %s: %s\n" % (nm, "上 %d ・ 足元 %d(目標 470)" % m[k] if m[k] else "何も無い")).encode("utf-8"))


if __name__ == "__main__":
    main()
