#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""選手の実名付きの一覧と、絵があるかのチェックリストを書き出す(→docs/42 §42.4)。手元だけ(実名入り。Git管理外)。

    python tools/gen_art_checklist.py

  入力  src/js/realcards.js(カード)・packs/real.local.json(実名)・packs/sig.local.json(取り込んだ絵)・assets/art/signature/(絵の置き場)
  出力  tools/art_checklist.local.html   絵の小さな見本つき。能力・型・タグ(固有・コンビ)も並べる。クラブごと・絵なしだけ・固有ありだけの絞り込み・名前やタグの検索
        (能力・型・タグは node tools/card_facts.js から。node が無ければ省く)
        tools/art_checklist.local.csv    表計算で開く用

絵を置き場に足したら: python tools/gen_signature_art.py → python tools/gen_art_checklist.py(→ build.py --real)
"""
import csv
import html
import json
import pathlib
import re
import shutil
import subprocess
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
    facts = {}
    node = shutil.which("node")
    if node:   # 能力・型・タグ(→docs/23 §23.14)
        r = subprocess.run([node, str(ROOT / "tools" / "card_facts.js")], capture_output=True)
        if r.returncode == 0:
            facts = json.loads(r.stdout.decode("utf-8"))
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
        w.writerow(["カードid", "種類", "クラブ", "背番号", "実名", "偽名", "役割", "年齢", "格", "レアリティ", "性格", "絵", "絵のファイル / 置くときの名前",
                    "OFE", "DEF", "TEC", "POW", "SPE", "STA", "カードの型", "KP の型", "スキル", "型の特性", "固有", "固有の効き目", "特別なコンビ"])
        for c in cards:
            f = facts.get(c["id"], {})
            w.writerow([c["id"], c["kind"], c["club"], c["no"], c["real"], c["fake"], c["roles"], c["age"], c["grade"], c["rar"], c["pers"],
                        "あり" if c["art"] else "なし", c["file"] or c["want"]] + (f.get("st") or [""] * 6) +
                       [f.get("pt", ""), f.get("kp", ""), f.get("skill", ""), f.get("trait", ""), (f.get("uq") or {}).get("name", ""),
                        (f.get("uq") or {}).get("desc", ""), "・".join(m["name"] for m in f.get("mates", []))])
    # HTML
    n, has = len(cards), sum(1 for c in cards if c["art"])
    groups = {}
    for c in cards:
        groups.setdefault((c["kind"] if c["kind"] != "ルーキー" else "現役", c["club"], c["club_id"]), []).append(c)
    e = html.escape
    AX = ("OFE", "DEF", "TEC", "POW", "SPE", "STA")
    POW = {"xl": "特大", "l": "大", "m": "中", "s": "小"}
    def facts_td(c):
        f = facts.get(c["id"])
        if not f:
            return '<td></td><td></td><td></td>'
        st = f.get("st") or []
        top = max(st) if st else 0
        sts = "".join('<span class="%s"><i>%s</i>%s</span>' % ("hi" if v == top else "", a, v) for a, v in zip(AX, st))
        typ = "<b>%s</b><small>%s</small>" % (e(f.get("pt", "")), e(" ・ ".join(x for x in ("KP " + f["kp"] if f.get("kp") else "", f.get("skill", ""), "特性 " + f["trait"] if f.get("trait") else "") if x)))
        u = f.get("uq")
        tags = ('<span class="tg u" title="%s">%s<i>%s</i></span>' % (e(u["desc"]), e(u["name"]), POW.get(u.get("k"), "")) if u else "")
        tags += "".join('<span class="tg m" title="%s">%s</span>' % (e(m["desc"]), e(m["name"])) for m in f.get("mates", []))
        desc = '<small class="ud">%s</small>' % e(u["desc"].replace("固有(このカードだけ): ", "")) if u else ""
        return '<td class="sts">%s</td><td class="ty">%s</td><td class="tags">%s%s</td>' % (sts, typ, tags, desc)
    def row(c):
        a = art.get(c["id"], {})
        f = facts.get(c["id"], {})
        tagq = " ".join([(f.get("uq") or {}).get("name", "")] + [m["name"] for m in f.get("mates", [])])
        imgs = "".join('<img src="%s" alt="">' % a[k] for k in ("stand", "play", "goal") if a.get(k)) if c["art"] else ""
        return ('<tr class="%s%s" data-q="%s">' % ("ok" if c["art"] else "ng", " uq" if f.get("uq") or f.get("mates") else "", e((c["real"] + " " + c["fake"] + " " + c["id"] + " " + tagq).lower())) +
                '<td class="pic"%s>%s</td><td><b>%s</b><small>%s ・ %s</small></td><td>%s</td><td>%s<small>%s歳</small></td>'
                '<td><i class="r r-%s">%s</i><small>格 %s</small></td><td>%s</td>%s<td class="st">%s</td></tr>' % (
                    (' data-src="%s" data-nm="%s"' % (e("../" + c["file"]) if c["file"] else "", e(c["real"] + " " + c["id"]))) if c["art"] else "",
                    imgs or '<span class="none">絵なし</span>', e(c["real"]), e(c["id"]), e(c["fake"]) + ("" if c["kind"] != "ルーキー" else " <i class='rc'>RC</i>"),
                    e(str(c["no"])), e(c["roles"]), c["age"], c["rar"], c["rar"], c["grade"], e(c["pers"]), facts_td(c),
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
main{padding:8px 16px 40px;max-width:1500px;margin:0 auto}
td.sts{white-space:nowrap;font-family:ui-monospace,Consolas,monospace;font-size:11px}td.sts span{display:inline-block;width:42px}td.sts i{font-style:normal;color:var(--mute);margin-right:3px;font-size:10px}td.sts span.hi{font-weight:700;color:var(--red)}
td.sts span:nth-child(4){margin-left:0}td.sts span:nth-child(3)::after{content:"";display:block}
td.ty{min-width:120px}td.tags{min-width:220px;max-width:340px}
.tg{display:inline-block;font-weight:700;font-size:12px;padding:1px 7px;margin:0 4px 2px 0;border:1px solid #ccc}
.tg.u{border-color:#b8892c;color:#5a3d00;background:#fff4d6}.tg.u i{font-style:normal;font-size:10px;font-weight:400;margin-left:5px;color:#8a6414}
.tg.m{border-color:#7d8794;color:#2b3036;background:#eef1f4}
td small.ud{font-size:10.5px;line-height:1.4}
body.only-uq tr:not(.uq){display:none}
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
@media (max-width:640px){td.pic img{height:44px}td:nth-child(5),td:nth-child(6),td.ty{display:none}}
</style></head><body>
<header><h1>選手の絵のチェックリスト <small style="font-weight:400;color:var(--mute)">(手元だけ・実名入り)</small></h1>
<div class="bar"><b>絵あり {HAS} / {N} 人</b><button id="all" class="on">全員</button><button id="ng">絵なしだけ</button><button id="uq">タグありだけ</button><input id="q" placeholder="名前・id・タグで探す"></div>
<div class="meter"><i style="width:{PCT}%"></i></div></header>
<main>{MAIN}</main>
<div id="zoom"></div>
<script>
const b=document.body, A=document.getElementById("all"), N=document.getElementById("ng");
A.onclick=()=>{ b.classList.remove("only-ng"); A.classList.add("on"); N.classList.remove("on"); };
N.onclick=()=>{ b.classList.add("only-ng"); N.classList.add("on"); A.classList.remove("on"); };
document.getElementById("uq").onclick=e=>{ b.classList.toggle("only-uq"); e.target.classList.toggle("on"); };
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
