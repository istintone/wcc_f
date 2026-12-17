/* =========================================================================
   ハーフタイムのパネル(→docs/65 §65.24)。表 = 前半のスタッツ / 裏 = TACTICS(指示の3つのボタン)。
   少しすると1度だけ自分でくるっと回って裏を見せる。そのあとは、ハーフタイムの間いつでも表と裏を返せる。
   選ぶと効き目が盤面に光る(htDraw)。終わりは右上の「後半へ」か時間切れ。クラス名は hf- で始める
   ========================================================================= */
const HF={ rot:0 };
/** 前半の得点とカード。同じ選手の得点は1行にまとめ、3つまで(多いときは警告から省く) */
function hfEvents(L){
  const R=[]; for(const x of L){ const q=!x.c&&R.find(r=>!r.c&&r.n===x.n); if(q)q.m+="' "+x.m; else R.push(Object.assign({},x)); }
  const g=R.length>3?R.filter(x=>!x.y):R; return g.slice(0,3);
}
const hfAx=t=>t.length>=5?"ALL":htAbbr(t);
const hfFx=h=>'<span class="hf-fx">'+(h.up?'<i class="u">'+(h.pos?h.pos.join("/")+" ":"")+hfAx(h.up)+' <em>▲</em></i>':'')+(h.down?'<i class="d">'+hfAx(h.down)+' <em>▼</em></i>':'')+(h.stam?'<i class="d">EXHAUST <em>▲</em></i>':'')+'</span>';
/** 表と裏。front … スタッツの中身 / set … 選べる指示 */
function hfHtml(front,set){
  return '<div class="ht-st wide"><div class="hf" id="hf"><div class="hf-in">'+
    '<div class="ht-stbox hf-s hf-f" data-hf="flip">'+front+'<button class="hf-tb" data-hf="flip"><b>TACTICS</b><i>⇄</i></button></div>'+
    '<div class="ht-stbox hf-s hf-b"><h5>TACTICS</h5><button class="hf-tb" data-hf="flip"><b>STATS</b><i>⇄</i></button><div class="hf-g">'+
      set.map((x,i)=>'<button class="hf-c" data-hf="'+i+'"><b>'+x.name+'</b>'+hfFx(x)+'</button>').join("")+'</div></div>'+
    '</div></div></div>';
}
/** 返す。いつも同じ向きに回る */
function hfFlip(){
  const el=$("hf"); if(!el)return;
  HF.rot+=180; el.classList.toggle("back",HF.rot%360===180); el.style.setProperty("--rot",HF.rot+"deg"); sndFlip();
  clearTimeout(HF.t);
}
/** パネルを出したあと(→main.js の halftime) */
function hfOpen(set){
  htBoardClear(); HTB.set=set; HTB.sel=null; HF.rot=0;
  $("board").classList.add("ht-open"); document.body.classList.add("ht-board");   // ハーフタイムの間は下半分を沈める
  const go=document.createElement("button"); go.id="hfGo"; go.innerHTML="後半へ<i>›</i>"; HTB.lay=go;
  go.addEventListener("click",()=>{ sndUi("ok"); closeOverlay(); });
  document.querySelector("#hud .clk").appendChild(go);
  $("hf").addEventListener("click",e=>{
    const b=e.target.closest("[data-hf]"); if(!b||!capOn())return;
    if(b.dataset.hf==="flip"){ hfFlip(); return; }
    HTB.sel=+b.dataset.hf; sndUi("tap"); clearTimeout(HF.t);
    $("hf").querySelectorAll(".hf-c").forEach(n=>n.classList.toggle("on",n===b));
    htDraw(HTB.set[HTB.sel]);
  });
  htDraw(null);
  HF.t=setTimeout(()=>{ if(HF.rot===0&&capOn())hfFlip(); },TUNING.ht.flip); HTB.t.push(HF.t);
}
