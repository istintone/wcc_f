/* =========================================================================
   新聞を机から取り出して広げる・たたんで机へ戻す(→docs/65 §65.19)。
   机の新聞を画面の左上へ引き抜く → 広げた1枚の紙面が、横からすっと差し込まれる。戻すときは逆。
   見た目だけ。中身は先に描いてあるので、途中で押せば残りを飛ばせる
   ========================================================================= */
const PPO={ el:null, end:null };
/** 机の新聞の場所。cut … 下のチケットに隠れている割合(%) */
function ppoDesk(){
  const n=document.querySelector("#club .dk-news"); if(!n)return null;
  const r=n.getBoundingClientRect(), t=document.querySelector("#club .dk-t.now"), b=t?t.getBoundingClientRect().top:r.bottom;
  return r.width>0&&b-r.top>20?{ n, w:n.offsetWidth, h:n.offsetHeight, x:r.left+r.width/2, y:r.top+r.height/2, cut:Math.max(0,(r.bottom-b)/r.height*100) }:null;
}
/** sheet … いま見ている面 / D … 机の場所 / open … 広げるか、たたむか / fin … 片づけ */
function ppoPlay(sheet,D,open,fin){
  const R=sheet.getBoundingClientRect(), w=R.width, h=R.height, ms=TUNING.view.ppo[open?"open":"close"];
  const el=document.createElement("div"), pg=sheet.querySelector("article").outerHTML;
  el.className="paper-wrap ppo"; el.dataset.act="none";
  el.innerHTML='<i class="ppo-v"></i><div class="ppo-c" style="left:'+R.left+'px;top:'+R.top+'px;width:'+w+'px;height:'+h+'px;transform-origin:50% '+(innerHeight*0.45-R.top)+'px"><div class="pp-sheet">'+pg+'</div></div>'+
    '<div class="ppo-d'+(D.n.closest(".roomy")?' roomy':'')+'" style="left:'+(D.x-D.w/2)+'px;top:'+(D.y-D.h/2)+'px;width:'+D.w+'px;height:'+D.h+'px">'+D.n.outerHTML+'</div>';
  const q=s=>el.querySelector(s), T=(x,y,k,r)=>"translate3d("+x+"px,"+y+"px,0) scale("+k+") rotate("+r+"deg)";
  // 1つの動きを、広げる向きで書く。たたむときは同じ道を逆に走らせる(行き過ぎの揺れ sw だけ省く)
  const run=(e,k)=>e.animate(k.filter(f=>open||!f.sw).map(f=>{ const g=Object.assign({},f); delete g.sw; return g; }),{ duration:ms, fill:"both", direction:open?"normal":"reverse" });
  const an=[
    // 机の新聞: いったん手前に引っかかってから、左上へ一気に抜ける
    run(q(".ppo-d"),[{ offset:0, transform:T(0,0,1,0), easing:"ease-out" },{ offset:0.1, transform:T(7,5,1.02,2), easing:"cubic-bezier(.5,0,.9,.6)" },{ offset:0.36, transform:T(-(D.x+D.w),-(D.y+D.h*0.5),1.35,-24) },{ offset:1, transform:T(-(D.x+D.w),-(D.y+D.h*0.5),1.35,-24) }]),
    run(q(".ppo-d"),[{ offset:0, clipPath:"inset(-20% -20% "+D.cut+"% -20%)" },{ offset:0.1, clipPath:"inset(-20% -20% "+D.cut*0.9+"% -20%)" },{ offset:0.2, clipPath:"inset(-20% -20% -20% -20%)" },{ offset:1, clipPath:"inset(-20% -20% -20% -20%)" }]),
    // 紙面: 左の外から、広げたまま差し込む
    run(q(".ppo-c"),[{ offset:0, transform:T(-w*1.15,-h*0.04,1.04,-11) },{ offset:0.34, transform:T(-w*1.15,-h*0.04,1.04,-11), easing:"cubic-bezier(.15,.65,.3,1)" },{ offset:0.74, transform:T(10,3,1.01,1.6), sw:1, easing:"ease-in-out" },{ offset:0.89, transform:T(-2,0,1,-0.4), sw:1, easing:"ease-out" },{ offset:1, transform:T(0,0,1,0) }]),
    run(q(".ppo-c"),[{ offset:0, opacity:0 },{ offset:0.34, opacity:0 },{ offset:0.52, opacity:1 },{ offset:1, opacity:1 }]),
    run(q(".ppo-v"),[{ offset:0, opacity:0 },{ offset:0.2, opacity:0.15 },{ offset:0.62, opacity:1 },{ offset:1, opacity:1 }]) ];
  D.n.style.visibility="hidden";
  document.getElementById("club").appendChild(el);
  sndPaper(open?ms*0.42/1000:0.04,open?0:ms*0.86/1000);
  let done=false;
  const end=()=>{ if(done)return; done=true; clearTimeout(tm); an.forEach(a=>a.cancel()); el.remove(); D.n.style.visibility=""; if(PPO.el===el){ PPO.el=null; PPO.end=null; } if(fin)fin(); }, tm=setTimeout(end,ms);
  PPO.el=el; PPO.end=end;
  for(const t of ["pointerdown","touchstart"])el.addEventListener(t,e=>e.stopPropagation(),{ passive:true });
  el.addEventListener("click",e=>{ e.stopPropagation(); end(); });
}
/** 机から取り出して広げる。go … 新聞の画面を描く */
function ppoOpen(go){
  if(PPO.end)PPO.end();
  const el=document.getElementById("club"), D=itlOff()?null:ppoDesk(); if(!D){ go(); return; }
  const sc=[...el.querySelectorAll(".cl-main,.nx-row")].map(e=>[e,e.scrollTop,e.scrollLeft]), bg=document.createElement("div");
  bg.className="ppo-bg"; bg.append(...el.childNodes);   // 広げ終わるまで、後ろに机を残す
  go();
  const pw=el.querySelector(".paper-wrap"), sh=pw&&pw.querySelector(".pp-sheet.cur"); if(!sh)return;
  el.prepend(bg); sc.forEach(([e,t,l])=>{ e.style.scrollBehavior="auto"; e.scrollTop=t; e.scrollLeft=l; });
  pw.style.opacity=0;   // visibility で隠すと、写した紙面のエンブレムまで黒くなる(SVG の id が同じため)
  ppoPlay(sh,D,true,()=>{ pw.style.opacity=""; pw.classList.add("ppo-in"); [...bg.children].forEach(e=>e.animate([{ opacity:1 },{ opacity:0 }],{ duration:220, fill:"forwards" })); setTimeout(()=>bg.remove(),220); });
}
/** たたんで机の元の場所へ戻す。go … HOME を描く */
function ppoClose(go){
  if(PPO.end)PPO.end();
  const sh=itlOff()?null:document.querySelector("#club .paper-wrap .pp-sheet.cur"), keep=sh&&sh.cloneNode(true), R=sh&&sh.getBoundingClientRect();
  go(); const D=keep&&ppoDesk(); if(!D)return;
  ppoPlay({ getBoundingClientRect:()=>R, querySelector:s=>keep.querySelector(s) },D,false);
}
