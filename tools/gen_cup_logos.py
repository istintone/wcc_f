#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""大会のロゴを Gemini の画像モデルで、描き込んだイラストの紋章にする(→docs/45 §45.18)。

    python tools/gen_cup_logos.py <お手本の画像(4×4のマスに13個)> [モデル]

  お手本: src/js/cuplogo.js の SVG のロゴを 4×4 に並べたもの(形・記号・色の構図だけ使う)。実在の大会のロゴは渡さない
  キー  : 環境変数 GEMINI_API_KEY か ~/.wcc_f_gemini.key(リポジトリに置かない)
  保存  : assets/art/cups/sheet_gemini.png(1枚に13個。切り出しは tools/gen_cup_art.py)
"""
import base64
import json
import os
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).parent.parent
MODEL = "gemini-3-pro-image"

PROMPT = """添付は、架空のサッカーゲームの大会ロゴ13個の下書きです(4×4のマス。左上から右へ、最後の3マスは空き)。
この下書きの「形(四角・盾・円・六角形)」「真ん中の記号」「色」「並び」をそのまま守って、ゲームのアイコンとして完成度の高い、描き込んだイラストの紋章に仕上げてください。

仕上げの方向:
- 太く強い輪郭線と、セルシェーディング気味の塗り。ハイライトと影をはっきり入れる
- 縁は本物の金属(金または銀)の質感。面取りと反射で立体的に。細い暗い線で縁と地を分ける
- 地はエナメルや宝石のような、奥行きのある色。うっすらと模様や放射の光
- 記号は浮き彫り(エンボス)のように立体的に。白い記号は銀や白い陶器の質感、差し色は金
- 上から光が当たる光沢。全体に高級感
- 13個の大きさ・余白・光の向きをそろえる。マスの中央に置き、マスからはみ出さない
- 背景は真っ白。文字は記号の「4」「L」「2」「1」「P」以外は入れない(大会名などの文字は描かない)
- 実在の大会・ブランドのロゴに似せない

1行目: 朝日(橙・四角)/ 積み上がる3本の柱(青緑・四角)/ 王冠(赤・盾)/ 星を切る稲妻(紺・円)
2行目: 4の数字と4つの星(青・盾)/ 地球の経線(緑・盾)/ 輪と2つの星(紫・円)/ 大きな耳の杯(金・円)
3行目: 山の頂と星(赤・円)/ 地球と回る輪と星(濃紺・円)/ L と 2(橙・六角形)/ L と 1(緑・六角形)
4行目: L と P(金・六角形)/ 空き / 空き / 空き
文章での説明は不要です。画像だけを作成してください。"""


def api_key():
    k = os.environ.get("GEMINI_API_KEY")
    if not k:
        p = pathlib.Path.home() / ".wcc_f_gemini.key"
        k = p.read_text(encoding="utf-8").strip() if p.exists() else ""
    if not k:
        sys.exit("キーが無い: 環境変数 GEMINI_API_KEY か ~/.wcc_f_gemini.key")
    return k


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    ref = pathlib.Path(sys.argv[1])
    model = sys.argv[2] if len(sys.argv) > 2 else MODEL
    body = {"contents": [{"parts": [{"text": PROMPT}, {"inline_data": {"mime_type": "image/png", "data": base64.b64encode(ref.read_bytes()).decode("ascii")}}]}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "1:1"}}}
    req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent" % model,
                                 data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json", "x-goog-api-key": api_key()})
    try:
        res = json.loads(urllib.request.urlopen(req, timeout=300).read())
    except urllib.error.HTTPError as e:
        sys.exit("API のエラー: %s %s" % (e.code, e.read().decode("utf-8", "replace")[:300]))
    img = None
    for c in res.get("candidates", []):
        for p in c.get("content", {}).get("parts", []):
            d = p.get("inline_data") or p.get("inlineData")
            if d:
                img = base64.b64decode(d["data"])
    if not img:
        sys.exit("画像が返ってこなかった: " + json.dumps(res, ensure_ascii=False)[:300])
    out = ROOT / "assets" / "art" / "cups" / "sheet_gemini.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(img)
    sys.stdout.buffer.write(("保存: %s\n" % out.relative_to(ROOT)).encode("utf-8"))


if __name__ == "__main__":
    main()
