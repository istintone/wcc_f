/* =========================================================================
   半券を切ったチケットが裏返って、準備のディスプレイになる(→docs/79 §79.4)。
   HOME → 準備のレールの動き(rail.js)に重ねる。表 … チケットの写し / 裏 … ディスプレイの写し。枠に収まると、赤い管を光が走って芝の照明が点く。
   長さは TUNING.view.tk の flip・press・lit。押すかキーで早送り
   ========================================================================= */
/** 切り終えたチケットを写しておく。st … 半券 */
function tfHold(t,st){
  const club=document.getElementById("club"), c=club.getBoundingClientRect(), r=t.getBoundingClientRect(), f=st.getBoundingClientRect(), k=c.width/club.clientWidth||1;
  return { t, c:t.cloneNode(true), x:(r.left-c.left)/k, y:(r.top-c.top)/k, w:r.width/k, h:(f.top-r.top)/k };
}
/** o … rlTake の戻り / h … tfHold の戻り。レールの動きを始めたすぐあとに呼ぶ */
function tfRun(el,o,h){
  const m=rlMain(el), V=TUNING.view.tk, ms=TUNING.view.rail.ms, C=el.getBoundingClientRect(), k=C.width/el.clientWidth||1;
  const R=e=>{ const r=e.getBoundingClientRect(); return { x:(r.left-C.left)/k, y:(r.top-C.top)/k, w:r.width/k, h:r.height/k }; };
  const D=m.querySelector(".cab-disp"), view=D.querySelector(".cab-view"), info=D.querySelector(".cab-info"); if(!view)return;
  const now=o.m.querySelector(".dk-t.now")||h.t; now.style.setProperty("filter","opacity(0)","important");   // 机に残る方は消す(opacity は帯の動きが書き換える)
  const dh=D.offsetHeight, rail=dh-TUNING.view.rail.lip, H=el.clientHeight, W=el.clientWidth, hud=R(D.querySelector(".cab-hud,.chd")), v=R(view), b=info?R(info):v, gh=b.y+b.h-v.y, up=RL.up, top=hud.y+hud.h+18;
  const ov=document.createElement("div"); ov.className="tf"; ov.setAttribute("aria-hidden","true");
  const add=(c,s,p)=>{ const d=document.createElement("div"); d.className=c; d.style.cssText=s; (p||ov).appendChild(d); return d; }, px=(x,y,w,q)=>"left:"+x+"px;top:"+y+"px;width:"+w+"px;height:"+q+"px";
  // 消えたままの筐体
  const mv=add("mv","left:0;right:0;top:0;height:"+rail+"px"), fr=add("fr","top:"+top+"px;height:"+(rail-top)+"px",mv), gl=add("gl",px(v.x,v.y,v.w,gh),mv), dk=add("dk0","top:"+rail+"px");
  const L=add("run l","top:"+(dh+7)+"px"), r=add("run r","top:"+(dh+7)+"px"), sh=add("sh",px(v.x+8,v.y+10,v.w-16,gh-10));
  // 大きさはディスプレイに合わせ、始めはチケットの位置に重ねる
  const pv=add("pv","perspective-origin:50% "+(v.y+gh/2)+"px"), fc=add("fc",px(v.x,v.y,v.w,gh),pv), fa=add("a","",fc), fb=add("b","",fc);
  h.c.classList.add("torn"); h.c.style.cssText+=";width:"+h.w+"px!important;transform:scale("+v.w/h.w+","+gh/h.h+")!important"; fa.appendChild(h.c);
  const bk=m.cloneNode(false); bk.appendChild(RL.disp||rlCopy(D)); bk.style.cssText=px(-v.x,-v.y,W,H)+";background:none"; fb.appendChild(bk);
  const sa=add("sd","",fa), sb=add("sd","",fb); el.appendChild(ov);
  const an=[], t2=V.flip+V.press, go=(e,f,d,dl,ez)=>an.push(e.animate(f,{ duration:d, delay:dl||0, easing:ez||"linear", fill:dl?"forwards":"both" })), E="cubic-bezier(.3,.05,.15,1)";
  go(mv,[{ transform:"translateY("+-rail+"px)" },{ transform:"none" }],ms,0,E); go(dk,[{ transform:"translateY("+up+"px)" },{ transform:"none" }],ms,0,E); go(dk,[{ opacity:0 },{ opacity:1, offset:.45 },{ opacity:1 }],ms);
  // ふわっと持ち上がり、ハーフタイムのパネルと同じ横回転で裏返って、枠に収まる
  const sx=h.w/v.w, sy=h.h/gh, dx=h.x+h.w/2-(v.x+v.w/2), dy=h.y+h.h/2-(v.y+gh/2), ps=(x,y,z,a,p,q)=>"translate3d("+x+"px,"+y+"px,"+z+"px) rotateY("+a+"deg) scale("+p+","+q+")";
  go(fc,[{ transform:ps(dx,dy,0,0,sx,sy), easing:"cubic-bezier(.35,0,.6,.7)" },{ transform:ps(dx*.8,dy*.8,20,12,.95*sx,.95*sy), offset:.2, easing:"cubic-bezier(.45,.1,.5,.95)" },{ transform:ps(0,dy*.1,20,170,.95,.95), offset:.8, easing:"ease-out" },{ transform:ps(0,0,0,180,.97,.97) }],V.flip);
  go(fc,[{ transform:ps(0,0,0,180,.97,.97) },{ transform:ps(0,0,0,180,1.008,1.008), offset:.6 },{ transform:ps(0,0,0,180,1,1) }],V.press,V.flip,"ease-in-out");
  go(sa,[{ opacity:0 },{ opacity:.05, offset:.2 },{ opacity:.5, offset:.5 },{ opacity:.5 }],V.flip); go(sb,[{ opacity:.55 },{ opacity:.55, offset:.48 },{ opacity:0, offset:.85 },{ opacity:0 }],V.flip);
  go(sh,[{ opacity:0, transform:"translateY("+dy+"px) scale(.94)" },{ opacity:1, transform:"translateY("+(dy*.8+16)+"px) scale(.98)", offset:.25 },{ opacity:.7, transform:"translateY(18px) scale(.25,.95)", offset:.5 },{ opacity:.9, transform:"translateY(12px)", offset:.85 },{ opacity:0, transform:"none" }],V.flip+V.press);
  // 照明: 光が管を左右へ走り、芝が明るくなる
  for(const [e,s] of [[L,-1],[r,1]])go(e,[{ opacity:0, transform:"translateX(0) scaleX(.1)" },{ opacity:1, offset:.2 },{ opacity:1, offset:.6 },{ opacity:0, transform:"translateX("+s*W*.5+"px) scaleX(1)" }],V.lit*.8,t2,"ease-out");
  go(fr,[{ opacity:1 },{ opacity:0 }],V.lit*.4,t2); go(dk,[{ opacity:1 },{ opacity:.55, offset:.2 },{ opacity:.7, offset:.32 },{ opacity:.25, offset:.5 },{ opacity:.38, offset:.62 },{ opacity:0 }],V.lit*.85,t2+V.lit*.05);
  const T=[setTimeout(()=>sndTicket("turn"),V.flip*.2),setTimeout(()=>sndTicket("land"),V.flip)]; let done=false;
  const fin=()=>{ if(done)return; done=true; T.forEach(clearTimeout); if(RL.flip===skip)RL.flip=null; ov.remove(); if(RL.an)RL.an.forEach(a=>a.finish()); };
  const skip=()=>{ fin(); if(RL.deal)RL.deal(); };   // 早送りは、続くカードの動きもまとめて
  RL.flip=skip; RL.tfAn=an; ov.addEventListener("click",e=>{ e.stopPropagation(); skip(); });
  Promise.all(an.map(a=>a.finished)).then(fin,fin);
}
