#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""選手の実名付きの一覧と、絵があるかのチェックリストを書き出す(→docs/42 §42.4)。手元だけ(実名入り。Git管理外)。

    python tools/gen_art_checklist.py

  入力  src/js/realcards.js(カード)・packs/real.local.json(実名)・packs/sig.local.json(取り込んだ絵)・assets/art/signature/(絵の置き場)
  出力  tools/art_checklist.local.html   絵の小さな見本つき。クラブごと・絵なしだけの絞り込み・名前の検索
        tools/art_checklist.local.csv    表計算で開く用

絵を置き場に足したら: python tools/gen_signature_art.py → python tools/gen_art_checklist.py(→ build.py --real)
"""
import csv
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import gen_signature_art as SIG   # noqa: E402

ROOT = pathlib.Path(__file__).parent.parent
OUT_HTML = ROOT / "tools" / "art_checklist.local.html"
OUT_CSV = ROOT / "tools" / "art_checklist.local.csv"
RAR = [("L", 2.8, "LEGENDS"), ("K", 2.2, "WORLD CLASS"), ("B", 1.6, "SPECIAL"), ("W", -9, "REGULAR")]
PERS = {"praise": "褒められて伸びる", "compet": "負けず嫌い", "mypace": "マイペース", "hot": "熱血漢", "cool": "クール",
        "cheer": "陽気なムードメーカー", "craft": "職人肌", "sens": "繊細", "ambit": "野心家", "leader": "リーダー気質"}


def js_array(js, name):
    i = js.index("const %s=[" % name)
    j = js.index("];", i)
    return json.loads(js[i + len("const %s=" % name):j + 1])


def main():
    js = (ROOT / "src" / "js" / "realcards.js").read_text(encoding="utf-8")
    clubs, rows = js_array(js, "REAL_CLUBS"), js_array(js, "REAL_ROWS")
    lclubs, lrows = js_array(js, "LEGEND_CLUBS"), js_array(js, "LEGEND_ROWS")
    rrows = js_array(js, "ROOKIE_ROWS")
    real = json.loads((ROOT / "packs" / "real.local.json").read_text(encoding="utf-8"))
    sigp = ROOT / "packs" / "sig.local.json"
    art = json.loads(sigp.read_text(encoding="utf-8")).get("art", {}) if sigp.exists() else {}
    src = SIG.sources()
    cards = []
    def add(r, club, kind):
        cid, _, no, fake, roles, age, grade = r[:7]
        pers = r[13] if len(r) > 13 else ""
        rar = "A" if kind == "レジェンド" else next(k for k, at, _ in RAR if grade >= at)
        f = src.get(cid)
        cards.append({"id": cid, "club_id": club[0], "club": real["teams"].get(club[0], {}).get("name", club[1]), "kind": kind,
                      "no": no, "real": real["names"].get(cid, ""), "fake": fake, "roles": roles, "age": age, "grade": grade,
                      "rar": rar, "pers": PERS.get(pers, "(計算)"), "art": cid in art,
                      "file": str(f[0].relative_to(ROOT)).replace("\\", "/") if f and f[1] == "wcc_f" else "",
                      "want": "assets/art/signature/%s/%s_<名前>.png" % (club[0], cid)})
    for r in rows:
        add(r, clubs[r[1]], "現役")
    for r in rrows:
        add(r, clubs[r[1]], "ルーキー")
    for r in lrows:
        add(r, lclubs[r[1]], "レジェンド")
    # CSV
    with OUT_CSV.open("w", encoding="utf-8-sig", newline="") as fo:
        w = csv.writer(fo)
        w.writerow(["カードid", "種類", "クラブ", "背番号", "実名", "偽名", "役割", "年齢", "格", "レアリティ", "性格", "絵", "絵のファイル / 置くときの名前"])
        for c in cards:
            w.writerow([c["id"], c["kind"], c["club"], c["no"], c["real"], c["fake"], c["roles"], c["age"], c["grade"], c["rar"], c["pers"],
                        "あり" if c["art"] else "なし", c["file"] or c["want"]])
    # HTML
    n, has = len(cards), sum(1 for c in cards if c["art"])
    groups = {}
    for c in cards:
        groups.setdefault((c["kind"] if c["kind"] != "ルーキー" else "現役", c["club"], c["club_id"]), []).append(c)
    e = html.escape
    def row(c):
        a = art.get(c["id"], {})
        imgs = "".join('<img src="%s" alt="">' % a[k] for k in ("stand", "play", "goal") if a.get(k)) if c["art"] else ""
        return ('<tr class="%s" data-q="%s">' % ("ok" if c["art"] else "ng", e((c["real"] + " " + c["fake"] + " " + c["id"]).lower())) +
                '<td class="pic"%s>%s</td><td><b>%s</b><small>%s ・ %s</small></td><td>%s</td><td>%s<small>%s歳</small></td>'
                '<td><i class="r r-%s">%s</i><small>格 %s</small></td><td>%s</td><td class="st">%s</td></tr>' % (
                    (' data-src="%s" data-nm="%s"' % (e("../" + c["file"]) if c["file"] else "", e(c["real"] + " " + c["id"]))) if c["art"] else "",
                    imgs or '<span class="none">絵なし</span>', e(c["real"]), e(c["id"]), e(c["fake"]) + ("" if c["kind"] != "ルーキー" else " <i class='rc'>RC</i>"),
                    e(str(c["no"])), e(c["roles"]), c["age"], c["rar"], c["rar"], c["grade"], e(c["pers"]),
                    ("✓ " + e(c["file"])) if c["art"] else ("置き場: <code>" + e(c["want"]) + "</code>")))
    sec = []
    for (kind, club, cid), L in groups.items():
        k = sum(1 for c in L if c["art"])
        sec.append('<section><h2>%s <small>%s ・ %s ・ 絵 %d/%d</small></h2><table>%s</table></section>' % (
            e(club), e(cid), e(kind), k, len(L), "".join(row(c) for c in L)))
    page = """<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>選手の絵のチェックリスト</title><style>
:root{--ink:#151515;--mute:#7a7f88;--red:#c8102e;--bg:#f2f0eb;--line:#e4dfd4}
body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 system-ui,"Noto Sans JP",sans-serif}
header{position:sticky;top:0;z-index:2;background:#fff;border-bottom:3px solid var(--red);padding:10px 16px}
header h1{margin:0 0 4px;font-size:17px}
header .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
header button,header input{font:inherit;padding:4px 10px;border:1px solid var(--line);background:#fff;cursor:pointer}
header button.on{background:var(--red);color:#fff;border-color:var(--red)}
.meter{height:6px;background:var(--line);margin-top:6px}.meter i{display:block;height:100%;background:var(--red)}
main{padding:8px 16px 40px;max-width:1100px;margin:0 auto}
h2{font-size:15px;margin:18px 0 6px}h2 small{color:var(--mute);font-weight:400;margin-left:6px}
table{width:100%;border-collapse:collapse;background:#fff}
td{border-bottom:1px solid var(--line);padding:4px 8px;vertical-align:middle}
td small{display:block;color:var(--mute);font-size:11px}
td.pic{width:150px;white-space:nowrap}td.pic img{height:56px;width:auto;margin-right:2px;image-rendering:pixelated}
.none{display:inline-block;width:130px;height:56px;line-height:56px;text-align:center;color:var(--mute);background:repeating-linear-gradient(45deg,#f6f4ef 0 6px,#eee9df 6px 12px)}
tr.ok td.st{color:#1a7a3a}td.st code{font-size:11px;background:#f6f4ef;padding:1px 4px}
.r{font-style:normal;font-weight:700;font-size:11px;padding:0 5px;color:#fff;background:#888}.r-L{background:#b8892c}.r-K{background:#6b4bd6}.r-B{background:#222}.r-A{background:linear-gradient(90deg,#0b0b0b,#d4af37)}
.rc{font-style:normal;font-size:10px;color:#fff;background:var(--red);padding:0 4px}
body.only-ng tr.ok{display:none}tr.hide{display:none}
tr.ok td.pic{cursor:zoom-in}
#zoom{position:fixed;inset:0;z-index:9;background:rgba(20,20,20,.96);display:none;overflow:auto;padding:16px;box-sizing:border-box;cursor:zoom-out}
#zoom.on{display:block}#zoom h3{color:#fff;margin:0 0 10px;font-size:15px}
#zoom .three{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
#zoom .three{flex-wrap:nowrap}#zoom .three img{height:auto;width:calc((100% - 16px) / 3);max-width:240px;background:#2f7a43;image-rendering:pixelated}
#zoom .orig{max-width:100%;height:auto;background:#fff}#zoom small{color:#bbb;display:block;margin:2px 0 6px}
@media (max-width:640px){td.pic img{height:44px}td:nth-child(5),td:nth-child(6){display:none}}
</style></head><body>
<header><h1>選手の絵のチェックリスト <small style="font-weight:400;color:var(--mute)">(手元だけ・実名入り)</small></h1>
<div class="bar"><b>絵あり {HAS} / {N} 人</b><button id="all" class="on">全員</button><button id="ng">絵なしだけ</button><input id="q" placeholder="名前・id で探す"></div>
<div class="meter"><i style="width:{PCT}%"></i></div></header>
<main>{MAIN}</main>
<div id="zoom"></div>
<script>
const b=document.body, A=document.getElementById("all"), N=document.getElementById("ng");
A.onclick=()=>{ b.classList.remove("only-ng"); A.classList.add("on"); N.classList.remove("on"); };
N.onclick=()=>{ b.classList.add("only-ng"); N.classList.add("on"); A.classList.remove("on"); };
const Z=document.getElementById("zoom");
document.querySelectorAll("tr.ok td.pic").forEach(td=>td.onclick=()=>{
  const im=[...td.querySelectorAll("img")].map(i=>'<img src="'+i.src+'" alt="">').join("");
  Z.innerHTML='<h3>'+td.dataset.nm+'</h3><div class="three">'+im+'</div>'+(td.dataset.src?'<small>元の絵(置き場)</small><img class="orig" src="'+td.dataset.src+'" alt="">':'');
  Z.classList.add("on");
});
Z.onclick=()=>Z.classList.remove("on");
document.addEventListener("keydown",e=>{ if(e.key==="Escape")Z.classList.remove("on"); });
document.getElementById("q").oninput=e=>{ const v=e.target.value.trim().toLowerCase(); document.querySelectorAll("tr[data-q]").forEach(t=>t.classList.toggle("hide",!!v&&!t.dataset.q.includes(v))); };
</script></body></html>""".replace("{HAS}", str(has)).replace("{N}", str(n)).replace("{PCT}", "%.1f" % (has * 100 / n)).replace("{MAIN}", "".join(sec))
    OUT_HTML.write_text(page, encoding="utf-8")
    sys.stdout.buffer.write(("選手 %d 人 ・ 絵あり %d 人 → %s と %s\n" % (n, has, OUT_HTML.name, OUT_CSV.name)).encode("utf-8"))


if __name__ == "__main__":
    main()
