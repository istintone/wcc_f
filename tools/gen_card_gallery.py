"""カードデザインの見本のページ(手元だけ。公開しない)。

  python build.py --real            # 先に手元版を作る
  python tools/gen_card_gallery.py  # -> tools/card_gallery.local.html

index.local.html(実名パック・シグネチャーの絵入り)をそのまま使い、起動したあとに画面を見本に差し替える。
  - レア度の並び(白・黒・ワールドクラス・レジェンド・オールタイムレジェンド・RC)
  - オールタイムレジェンド(ATLE)を伝説のチームごとに 16 枚
  - カードを押すと、大きいカードと裏(能力・スキル)
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "index.local.html"
OUT = ROOT / "tools" / "card_gallery.local.html"

SCRIPT = r"""
<style>
#gal{position:fixed;inset:0;z-index:2147483000;overflow-y:auto;background:#ece8e1;padding:14px 12px 40px;box-sizing:border-box;font-family:inherit}
#gal h1{margin:0 0 4px;font-family:var(--f-num),sans-serif;font-style:italic;font-weight:900;font-size:22px;letter-spacing:.08em;color:#111}
#gal h2{display:flex;align-items:baseline;gap:8px;margin:22px 0 8px;padding:4px 10px;background:#111216;color:#fff;font-family:var(--f-num),sans-serif;font-style:italic;font-weight:800;font-size:15px;letter-spacing:.08em}
#gal h2 small{font-size:11px;color:#f0cf75;letter-spacing:.1em}
#gal h2 i{margin-left:auto;font-size:11px;font-style:normal;color:#aaa}
#gal .row{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}
#gal .row.big{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
#gal .cell{display:flex;flex-direction:column;gap:3px}
#gal .cell small{font-size:10px;color:#555;text-align:center;line-height:1.3}
#gal .tabs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}
#gal .tabs a{padding:4px 10px;background:#fff;color:#111;text-decoration:none;font-weight:800;font-size:12px;box-shadow:inset 0 0 0 1px #ccc}
#galPop{position:fixed;inset:0;z-index:2147483600;background:rgba(10,12,16,.82);display:none;overflow-y:auto;padding:20px 12px;box-sizing:border-box}
#galPop.on{display:block}
#galPop .in{max-width:760px;margin:0 auto;display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:16px;align-items:start}
#galPop .bk{background:#fff;padding:10px;border-radius:4px}
#galPop .x{position:fixed;right:14px;top:10px;color:#fff;font-size:26px;background:none;border:0;cursor:pointer}
@media (max-width:560px){#galPop .in{grid-template-columns:1fr}}
</style>
<script>
(function(){
  function build(){
    if(typeof CARDS==="undefined"||typeof cardHtml!=="function"){ setTimeout(build,300); return; }
    const all=Object.keys(CARDS), pick=f=>all.find(id=>f(CARDS[id]));
    const cell=(id,sz)=>{ const c=CARDS[id]; return '<div class="cell">'+cardHtml(id,sz||"s")+'<small>'+nameOf(c)+'<br>'+c.pos+(c.season?' ・ '+c.season:'')+'</small></div>'; };
    const rows=[["W","白"],["B","黒"],["K","ワールドクラス"],["L","レジェンド"],["A","オールタイムレジェンド"]].map(([r,n])=>{ const id=pick(c=>c.rar===r&&!c.rc); return id?{ id, n }:null; }).filter(Boolean);
    const rc=pick(c=>c.rc);
    const LC=typeof LEGEND_CLUBS!=="undefined"?LEGEND_CLUBS:[];
    let h='<h1>CARD DESIGN</h1><div class="tabs"><a href="#g-rar">レア度</a>'+LC.map(l=>'<a href="#g-'+l[0]+'">'+l[0]+'</a>').join("")+'</div>';
    h+='<h2 id="g-rar">RARITY<small>レア度の並び</small></h2><div class="row big">'+rows.map(x=>'<div class="cell">'+cardHtml(x.id,"m")+'<small>'+x.n+'</small></div>').join("")+(rc?'<div class="cell">'+cardHtml(rc,"m")+'<small>RC(ルーキーカード)</small></div>':'')+'</div>';
    for(const l of LC){
      const ids=all.filter(id=>CARDS[id].rar==="A"&&CARDS[id].team===l[0]).sort((a,b)=>CARDS[a].no-CARDS[b].no);
      const T=typeof TEAMS!=="undefined"&&TEAMS[l[0]], nm=T&&typeof teamNameOf==="function"?teamNameOf(T):l[1];
      h+='<h2 id="g-'+l[0]+'">'+l[0]+'<small>'+nm+' '+(l[6]||"")+'</small><i>'+ids.length+'枚</i></h2><div class="row">'+ids.map(id=>cell(id)).join("")+'</div>';
    }
    const g=document.createElement("div"); g.id="gal"; g.innerHTML=h; document.body.appendChild(g);
    const pop=document.createElement("div"); pop.id="galPop"; document.body.appendChild(pop);
    g.addEventListener("click",e=>{ const k=e.target.closest(".kc"); if(!k)return; e.stopPropagation(); const id=k.dataset.id, c=CARDS[id];
      pop.innerHTML='<button class="x">×</button><div class="in"><div>'+cardHtml(id,"m")+'</div><div class="bk">'+(typeof cardBackHtml==="function"?cardBackHtml(c):"")+'</div></div>';
      pop.classList.add("on"); },true);
    pop.addEventListener("click",e=>{ if(e.target===pop||e.target.classList.contains("x"))pop.classList.remove("on"); });
    const a=document.getElementById("app"); if(a)a.style.visibility="hidden";
  }
  window.addEventListener("load",()=>setTimeout(build,800));
})();
</script>
"""


def main():
    if not SRC.exists():
        raise SystemExit("index.local.html がありません。先に python build.py --real")
    html = SRC.read_text(encoding="utf-8")
    i = html.rfind("</body>")
    out = html[:i] + SCRIPT + html[i:] if i >= 0 else html + SCRIPT
    OUT.write_text(out, encoding="utf-8")
    print("カードの見本 -> " + str(OUT.relative_to(ROOT)) + "(実名入り。公開しない)")


if __name__ == "__main__":
    main()
