/* =========================================================================
   机と筐体を1本のレールでつなぐ(→docs/79)。
   机の画面(HOME・CARDS・SEASON・CLUB・MANAGER)のフッターの線と、筐体の画面(SQUAD・準備)の赤い縁は同じ1本。
   筐体へ: レールがせり上がって芝が現れ、ディスプレイがヘッダーの下から降り、閉じ合わさる隙間に机の紙が吸い込まれる。机へ: 逆の動き
   本物の画面は先に描き終えて隠しておき、上に重ねた写し(.rl)だけを動かす。長さは TUNING.view.rail
   ========================================================================= */
const RL={ id:0, on:false, tk:null, flip:null, deal:null };   // tk … 切り終えたチケット / flip … 裏返る動きの早送り(→js/ticketflip.js)/ deal … カードを置く動きを終わらせる(→js/carddeal.js)
const rlMain=el=>el.querySelector(":scope>.cl-main"), rlCab=m=>m.classList.contains("cabm");
/** 描き直す前に: 机と筐体のあいだを移るなら、いまの画面を取っておく(写しは作らず、外れる要素をそのまま使う)。html … これから描く中身 */
function rlTake(el,html){
  if(RL.flip)RL.flip(); if(RL.deal)RL.deal(); RL.id++; RL.on=false; el.classList.remove("rl-on");
  const m=rlMain(el); if(!m||!el.classList.contains("on")||ITL.on||itlOff())return null;
  const c=/class="(cl-main[^"]*)"/.exec(html), to=!!c&&/\bcabm\b/.test(c[1]); if(!c||to===rlCab(m)||html.includes('class="kmodal'))return null;
  const sc=to?rlScroll(m,m):[];
  const d=m.querySelector(".cab-disp");
  return { to, m, sc, nav:el.querySelector(":scope>.tabbar"), dh:d?d.offsetHeight:0, vh:d?rlSizes(m):null };
}
/** スクロールの位置(外す・写すと消える)。m … 読む画面 / c … 戻す先(m と同じ形) */
function rlScroll(m,c){
  const a=[m,...m.querySelectorAll("*")], b=c===m?a:[c,...c.querySelectorAll("*")], r=[]; a.forEach((e,i)=>{ if(e.scrollLeft||e.scrollTop)r.push([b[i],e.scrollLeft,e.scrollTop]); }); return r;
}
/** 写し。canvas の絵は写らないので描き直す */
function rlCopy(m){
  const c=m.cloneNode(true), b=c.querySelectorAll("canvas"); m.querySelectorAll("canvas").forEach((x,i)=>{ if(x.width&&x.height)b[i].getContext("2d").drawImage(x,0,0); }); return c;
}
/** ディスプレイの段の高さ */
const rlSizes=m=>[...m.querySelector(".cab-disp").children].map(e=>e.offsetHeight);
/** ディスプレイの枠だけの写し。中身を抜いて高さだけ残す。head … 見出し(ヘッダーとタブ)は残す */
function rlShell(d,vh,head){
  const w=d.cloneNode(false); [...d.children].forEach((x,i)=>{ const keep=head&&!x.matches(".cab-view,.cab-info"), e=x.cloneNode(keep); if(!keep)e.style.cssText+=";visibility:hidden;box-sizing:border-box;flex:0 0 "+vh[i]+"px;height:"+vh[i]+"px"; w.appendChild(e); }); return w;
}
/** 描き直したあとに動かす。o … rlTake の戻り */
function rlRun(el,o){
  const m=rlMain(el); if(!m)return; const T=TUNING.view.rail, to=o.to;
  m.classList.remove("sl-l","sl-r");
  const H=el.clientHeight, W=el.clientWidth, realNav=el.querySelector(":scope>.tabbar"), dh=to?m.querySelector(".cab-disp").offsetHeight:o.dh, vh=to?rlSizes(m):o.vh, foot=(o.nav&&to?RL.foot:realNav&&realNav.offsetHeight)||T.foot;
  const desk=to?o.m:rlCopy(m), cab=to?rlCopy(m):o.m, nav=to?o.nav:realNav&&realNav.cloneNode(true), rail=dh-T.lip, up=RL.up=H-foot-rail;
  const ov=document.createElement("div"); ov.className="rl"; ov.setAttribute("aria-hidden","true"); ov.inert=true;
  const ly=(x,c)=>{ const d=document.createElement("div"); d.className="ly "+(c||""); d.appendChild(x); ov.appendChild(d); return d; };
  const chd=cab.querySelector(".chd"), hTop=chd?chd.offsetHeight||T.head:0;   // 準備の段は試合のヘッダーなので、ディスプレイごと降りてくる
  const sc=to?o.sc:rlScroll(m,desk), dp=cab.cloneNode(false), full=cab.querySelector(".cab-disp"), tk=RL.tk&&to; RL.disp=null;
  { const shell=rlShell(full,vh); full.replaceWith(shell); dp.appendChild(tk?rlShell(full,vh,true):full); if(tk)RL.disp=full; }   // レールと芝の側は、ディスプレイの枠だけ。チケットのときの中身は、その裏に描く
  const A=ly(desk), B=ly(dp), C=ly(cab,"dk"); desk.style.bottom=foot+"px";
  let N=null; if(nav)N=ly(nav,"nv");
  const h=desk.querySelector(".chd"); let hd=null; if(h){ hd=desk.cloneNode(false); hd.appendChild(h.cloneNode(true)); hd.style.cssText="background:none;overflow:visible"; const l=ly(hd); if(!chd)ov.insertBefore(l,B); }
  C.style.clipPath="inset("+rail+"px 0 0 0)"; dp.style.clipPath="inset("+hTop+"px 0 "+(H-rail)+"px 0)"; B.style.clipPath="inset("+hTop+"px 0 0 0)";
  el.appendChild(ov); el.classList.add("rl-on"); RL.on=true;
  for(const [e,x,y] of sc){ e.style.scrollBehavior="auto"; e.scrollLeft=x; e.scrollTop=y; }
  // 測るのは動かす前にまとめて
  const R=ov.getBoundingClientRect(), k=R.width/W||1, L=[];
  for(const c of desk.children){ if(c===h)continue; if(c.matches(".dk-desk"))L.push(...c.children); else L.push(c); }
  const see=L.map(e=>[e,e.getBoundingClientRect()]).filter(([e,r])=>r.height>4&&r.top-R.top<(H-foot)*k&&r.bottom>R.top);
  const an=RL.an=[], go=(e,f,ez)=>an.push(e.animate(f,{ duration:T.ms, easing:ez||(to?"cubic-bezier(.3,.05,.15,1)":"cubic-bezier(.85,0,.7,.95)"), fill:"both", direction:to?"normal":"reverse" }));   // 戻りも、動き出しが速く終わりが柔らかい
  go(C,[{ transform:"translateY("+up+"px)" },{ transform:"none" }]);
  go(dp,[{ transform:"translateY("+(hTop-rail)+"px)" },{ transform:"none" }]);
  go(A,[{ clipPath:"inset(0 0 "+foot+"px 0)" },{ clipPath:"inset(0 0 "+(H-rail)+"px 0)" }]);
  if(N){ go(N,[{ transform:"none" },{ transform:"translateY("+-up+"px)" }]); go(nav,[{ opacity:1 },{ opacity:1, offset:.12 },{ opacity:0, offset:.5 },{ opacity:0 }],"linear"); }
  see.forEach(([e,r],i)=>{   // 紙は少しずつ遅れて、閉じる隙間へ
    const y0=(r.top-R.top)/k, cy=(y0+Math.min((r.bottom-R.top)/k,H-foot))/2, cx=(r.left-R.left+r.width/2)/k, at="0px 0px", end={ translate:(W/2-cx)*.8+"px "+(rail-cy)+"px", scale:String(T.paper) };
    e.style.transformOrigin="50% "+(cy-y0)+"px";
    go(e,[{ translate:at, scale:"1" },{ translate:at, scale:"1", offset:Math.min(.18,i*.05) },Object.assign({ offset:.95 },end),end]); });
  if(RL.tk&&to){ tfRun(el,o,RL.tk); dlRun(el); }
  const id=RL.id, fin=()=>{ if(id!==RL.id)return; RL.on=false; RL.an=null; ov.remove(); el.classList.remove("rl-on"); };
  Promise.all(an.map(a=>a.finished)).then(fin,fin); setTimeout(()=>{ if(an.every(a=>a.playState!=="paused"))fin(); },T.ms*2+400);   // 何が起きても操作は戻る
}
/** 動いているあいだはキーを受けない(チケットが裏返るあいだは早送り) */
window.addEventListener("keydown",e=>{ if(RL.on||RL.flip){ e.stopImmediatePropagation(); e.preventDefault(); if(RL.flip&&!e.repeat)RL.flip(); } },true);
