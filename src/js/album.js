/* =========================================================================
   CARDS のアルバム(→docs/65 §65.11)。1ページ = 1クラブ、16枚のポケット。
   見出しの札で CLUB / POSITION / RARITY / COMBO。カードの絵柄(cardHtml)は変えない。クラス名は alb- で始める
   ========================================================================= */

const ALB_TABS=[
  ["club","CLUB",'<path d="M12 3l7.5 3v6c0 4.4-3.2 7.8-7.5 9.4C7.7 19.8 4.5 16.4 4.5 12V6z"/>'],
  ["pos","POSITION",'<rect x="3.5" y="4" width="17" height="16"/><path d="M12 4v16"/><circle cx="12" cy="12" r="2.8"/>'],
  ["rar","RARITY",'<path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9L6.7 20l1.1-6-4.4-4.2 6-.8z"/>'],
  ["cmb","COMBO",'<circle cx="7.5" cy="12" r="4"/><circle cx="16.5" cy="12" r="4"/>']];

/** カードが入るページ。自分のクラブ = azr / ルーキーカード = rc / ほかはクラブの id。相手だけの選手は null */
const albKey=c=>c.rc?"rc":c.id[0]==="h"?"azr":c.team||null;
/** ページの一覧 [{ k, ids }]。歴代の名選手とルーキーは、1枚持つまでページごと見せない */
function albPages(S){
  const by={ azr:[] };
  for(const id in CARDS){ const k=albKey(CARDS[id]); if(k)(by[k]||(by[k]=[])).push(id); }
  return Object.keys(by).sort((a,b)=>(a==="rc")-(b==="rc")||(CARDS[by[a][0]].rar==="A")-(CARDS[by[b][0]].rar==="A"))
    .filter(k=>(k!=="rc"&&CARDS[by[k][0]].rar!=="A")||by[k].some(id=>S.coll[id])).map(k=>({ k, ids:by[k].sort(cnoCmp) }));
}
/** ページの名前(自分のクラブは契約で付けた名前) */
const albName=k=>k==="rc"?"ROOKIES":embEsc(k==="azr"?myTeam(CL.S).name:teamNameOf(TEAMS[k]));
const albCard=id=>cardHtml(id,"s",(CL.sel===id?" on":"")+(CL.S.sq.includes(id)?" insq":""));
const albEmb=(k,n)=>k==="rc"?'<b class="alb-rc">RC</b>':emblemSvg(TEAMS[k],n);
/** まだ持っていないカード: 影と番号だけ(名前は出さない) */
function albPocket(id){
  const c=CARDS[id], src=artSrc(c,"play");
  return '<div class="alb-pk">'+(src?'<img src="'+src+'" alt="">':'')+'<b>'+cardNoOf(c)+'</b></div>';
}
const albCount=(n,of)=>'<b class="alb-ct">'+n+(of!=null?'<i>/'+of+'</i>':'')+'</b>';
const albGrid=h=>'<div class="alb-g">'+h+'</div>';

function albClubHtml(S){
  const P=albPages(S), last=S.last&&S.last.card&&CARDS[S.last.card];   // 初めて開くときは、最後に引いたカードのページから
  if(!P.some(p=>p.k===CL.albK))CL.albK=last&&P.some(p=>p.k===albKey(last))?albKey(last):"azr";
  const p=P.find(x=>x.k===CL.albK), own=p.ids.filter(id=>S.coll[id]), t=TEAMS[p.k], full=own.length===p.ids.length;
  CL.kList=own;
  return { page:'<div class="alb-bd" style="--c:'+(t?t.color:"#b8860b")+'"><span class="alb-em">'+albEmb(p.k,40)+'</span><div class="alb-nm"><b>'+albName(p.k)+'</b><small>'+(CARDS[p.ids[0]].season||CARD_SEASON)+'</small></div>'+albCount(own.length,p.ids.length)+'</div>'+
      '<i class="alb-wm">'+albEmb(p.k,240)+'</i>'+albGrid(p.ids.map(id=>S.coll[id]?albCard(id):albPocket(id)).join("")),
    foot:'<nav class="alb-st">'+P.map(x=>{ const n=x.ids.filter(id=>S.coll[id]).length, r=n/x.ids.length;
      return '<button class="'+(x.k===p.k?'on':'')+(r===1?' full':'')+'" data-act="albk" data-v="'+x.k+'" aria-label="'+albName(x.k)+' '+n+'/'+x.ids.length+'">'+albEmb(x.k,30)+'<u><i style="width:'+Math.round(r*100)+'%"></i></u></button>'; }).join("")+'</nav>', full };
}
function albPosHtml(S){
  const ord=r=>RAR_ORDER.indexOf(r), po={ GK:0, DF:1, MF:2, FW:3 };
  const by={ rar:(a,b)=>ord(CARDS[b].rar)-ord(CARDS[a].rar)||po[CARDS[a].pos]-po[CARDS[b].pos]||cnoCmp(a,b),
    no:cnoCmp, tot:(a,b)=>statTotal(CARDS[b])-statTotal(CARDS[a])||cnoCmp(a,b) };
  const list=Object.keys(S.coll).filter(id=>CL.cf==="ALL"||CARDS[id].pos===CL.cf).sort(by[CL.cs]||by.rar);
  CL.kList=list;
  return '<div class="alb-sb"><div class="alb-ps">'+["ALL","GK","DF","MF","FW"].map(k=>'<button class="'+k.toLowerCase()+(CL.cf===k?' on':'')+'" data-act="cf" data-v="'+k+'">'+k+'</button>').join("")+'</div>'+
    '<button class="alb-so" data-act="cs" data-v="next">↕ '+({ rar:"RARITY", no:"No.", tot:"TOTAL" })[CL.cs||"rar"]+'</button></div>'+
    (list.length?albGrid(list.map(albCard).join("")):'<p class="dim alb-no">このポジションのカードはまだ無い</p>');
}
function albRarHtml(S){
  const all=Object.keys(S.coll).sort((a,b)=>statTotal(CARDS[b])-statTotal(CARDS[a])||cnoCmp(a,b)), of={};
  for(const id in CARDS)if(albKey(CARDS[id])){ const r=CARDS[id].rar||"B"; of[r]=(of[r]||0)+1; }
  CL.kList=[];
  return RAR_ORDER.slice().reverse().map(r=>{ const L=all.filter(id=>(CARDS[id].rar||"B")===r); if(!L.length&&r==="A")return "";
    CL.kList.push(...L);
    return '<div class="alb-rw r-'+r+'"><header><span>'+RAR_TAG[r]+'</span>'+albCount(L.length,of[r]||0)+'</header>'+
      '<div class="alb-ln" data-r="'+r+'">'+(L.map(albCard).join("")||'<div class="alb-pk"><b>?</b></div>')+'</div></div>'; }).join("");
}
/** コレクション(下の CARDS タブ) */
function collectionHtml(){
  const S=CL.S, k=CL.alb||(CL.alb="club"), C=k==="club"?albClubHtml(S):null;
  const dup=Object.keys(S.coll).reduce((s,id)=>s+Math.max(0,S.coll[id]-1),0);
  return '<section class="alb alb-'+k+'"><nav class="alb-ix">'+ALB_TABS.map(([v,l,ic])=>'<button class="'+(k===v?'on':'')+'" data-act="alb" data-v="'+v+'"><svg viewBox="0 0 24 24">'+ic+'</svg><span>'+l+'</span></button>').join("")+
      // 重なりをまとめてフラグメントに(→docs/48)。印だけなので、押すと確かめる
      '<button class="alb-tr" data-act="fragask"'+(dup?'':' disabled')+' aria-label="重なりをまとめてフラグメントに '+dup+'枚"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1.2 13h9.6L18 7M10 11v5.5M14 11v5.5"/></svg>'+(dup?'<em>'+(dup>99?"99+":dup)+'</em>':'')+'</button></nav>'+
    '<div class="alb-pg'+(C&&C.full?' full':'')+'">'+(C?C.page:k==="pos"?albPosHtml(S):k==="rar"?albRarHtml(S):comboViewHtml(S))+'</div>'+
    (C?C.foot:'')+'</section>';
}
/** ページをめくる(dir … 1 次 / -1 前) */
function albTurn(dir){
  const P=albPages(CL.S), i=P.findIndex(p=>p.k===CL.albK); CL.albK=P[(i+dir+P.length)%P.length].k; CL.albDir=dir; CL.sel=null; showClub(true);
}
/** 描き直したあと: 横に送った位置を戻し、選んだ印を見える所へ。左右にはじくとめくる */
function albBind(el){
  const st=el.querySelector(".alb-st"), pg=el.querySelector(".alb-pg"); if(!pg)return;
  if(st){ const on=st.querySelector(".on"), max=st.scrollWidth-st.clientWidth;
    const to=on?Math.max(0,Math.min(max,on.offsetLeft-(st.clientWidth-on.offsetWidth)/2)):0;
    if(CL.albX==null)st.scrollLeft=to; else{ st.scrollLeft=CL.albX; if(CL.albX!==to)st.scrollTo({ left:to, behavior:"smooth" }); }
    st.addEventListener("scroll",()=>{ CL.albX=st.scrollLeft; },{ passive:true }); }
  const X=CL.albRX||(CL.albRX={});
  el.querySelectorAll(".alb-ln").forEach(l=>{ l.scrollLeft=X[l.dataset.r]||0; l.addEventListener("scroll",()=>{ X[l.dataset.r]=l.scrollLeft; },{ passive:true }); });
  if(CL.albDir){ pg.classList.add(CL.albDir>0?"alb-nx":"alb-pv"); CL.albDir=0; }
  if(CL.alb==="club"){ let a=null;
    pg.addEventListener("touchstart",e=>{ a=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null; },{ passive:true });
    pg.addEventListener("touchend",e=>{ if(!a)return; const t=e.changedTouches[0], dx=t.clientX-a[0], dy=t.clientY-a[1]; a=null;
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.8)albTurn(dx<0?1:-1); },{ passive:true }); }
}
