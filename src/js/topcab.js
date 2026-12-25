/* =========================================================================
   TOP(→docs/85): 照明の落ちた筐体。押すと赤い管を光が走り、芝の照明が点いてディスプレイが白くなり、レールが開いて机へ。
   筐体は本物の部品を #club に描き、暗さと文字は上の場面(#scene の sc-top)に重ねる。長さは TUNING.view.top。クラス名は zt- で始める
   ========================================================================= */
const ZT={ on:false, go:false, an:null };
/** 照明の落ちた筐体を描く。画面の大きさが変わったら描き直す */
function ztMount(){
  const el=document.getElementById("club"), L=LOGO_IMG;
  el.classList.add("on");
  el.innerHTML='<div class="cl-main prep cabm cpaper zt-m"><div class="cab-disp"><header class="cab-hud"></header><div class="cab-view zt-v"><i class="zt-gl"></i><i class="zt-wh"></i>'+
    '<span class="zt-lg"><img class="w" src="'+L.white+'" alt="WCC/F"><img class="k" src="'+L.black+'" alt=""></span><i class="zt-sw"></i></div></div>'+
    '<div class="cab-deck"><div class="sq-3col sq-2col"><div class="sq-pitch cab-bp"><i class="pzp"></i></div><div class="sq-side"><div class="sq-bench"><span class="lbl">SUB</span></div></div></div></div>'+cabPadHtml(true)+'</div>';
  const hm=el.querySelector(".cab-hm"); if(hm)hm.remove(); cabFit();
  const D=el.querySelector(".cab-disp"), dh=D.offsetHeight, hh=D.querySelector(".cab-hud").offsetHeight, C=el.getBoundingClientRect(), p=el.querySelector(".sq-pitch").getBoundingClientRect(), k=C.width/el.clientWidth||1;
  const o=SC.el.querySelector(".zt-o"), px=(n,v)=>o.style.setProperty(n,v+"px");
  px("--hh",hh); px("--dh",dh); px("--px",(p.left+p.width/2-C.left)/k); px("--py",(p.top+p.height/2-C.top)/k);
}
/** TOP を出す。onStart … 押して照明が点いたあと */
function sceneTitle(onStart){
  sceneShow("sc-top",'<div class="zt-o"><i class="zt-d1"></i><i class="zt-d2"></i><i class="zt-tb"></i><i class="zt-tl"></i><i class="zt-rn l"></i><i class="zt-rn r"></i>'+
    '<div class="zt-ve">'+verTagHtml()+'</div><b class="zt-to">TOUCH TO START</b></div>'+
    '<button class="snd" data-sc="snd">'+(SND.on?"🔊 SOUND ON":"🔇 SOUND OFF")+'</button>',
    { next:()=>{ verSeen(); sndUnlock(); sndUi("ok"); bgmPlay("club"); ztGo(onStart); } });
  ZT.on=true; ZT.go=false; ztMount(); setTimeout(T3.warm,700);   // 待っている間にトロフィーの絵を作る(→docs/86)
}
/** 照明を点けてから机へ */
function ztGo(onStart){
  const fin=()=>{ if(!ZT.on)return; ZT.on=ZT.go=false; ZT.an=null; onStart(); showClub(); };
  if(itlOff()){ fin(); return; }
  ZT.go=true; SC.el.classList.add("zt-go");
  const V=TUNING.view.top, W=SC.el.clientWidth, A=ZT.an=[], at=x=>x*V.ms, q=s=>SC.el.querySelector(s)||document.querySelector("#club "+s);
  const g=(s,f,d,dl,ez)=>A.push(q(s).animate(f,{ duration:at(d), delay:at(dl||0), easing:ez||"linear", fill:"both" })), out=[{ opacity:1 },{ opacity:0 }];
  for(const [s,x] of [[".zt-rn.l",-1],[".zt-rn.r",1]])g(s,[{ opacity:0, transform:"translateX(0) scaleX(.1)" },{ opacity:1, offset:.2 },{ opacity:1, offset:.6 },{ opacity:0, transform:"translateX("+x*W*.5+"px) scaleX(1)" }],.46,0,"ease-out");   // 光が管を走る
  g(".zt-d2",[{ opacity:1 },{ opacity:.5, offset:.2 },{ opacity:.72, offset:.32 },{ opacity:.22, offset:.5 },{ opacity:.36, offset:.62 },{ opacity:0 }],.51,.17); g(".zt-d1",out,.37,.17);   // 芝の照明がまたたいて点く
  g(".zt-tb",out,.51,.17); g(".zt-tl",out,.51,.17); g(".zt-to",out,.17); g(".zt-ve",out,.22,.12); g(".snd",out,.22,.12); g(".zt-sw",[{ opacity:0 },{ opacity:0 }],.01);
  g(".zt-wh",[{ opacity:0 },{ opacity:.35, offset:.2 },{ opacity:.12, offset:.34 },{ opacity:1 }],.46,.29); g(".zt-lg .w",out,.27,.46); g(".zt-lg .k",[{ opacity:0 },{ opacity:1 }],.27,.46);   // ディスプレイが白く点く(幕間と同じ白)
  setTimeout(()=>sndTicket("land"),at(.22));
  Promise.all(A.map(a=>a.finished)).then(fin,fin); setTimeout(fin,V.ms*2+400);   // 何が起きても先へ進む
}
window.addEventListener("resize",()=>{ if(ZT.on&&!ZT.go)ztMount(); });
/** TOP のあいだ、キーは後ろの画面に渡さない。Enter とスペースで始める */
window.addEventListener("keydown",e=>{ if(!ZT.on||e.ctrlKey||e.metaKey||e.altKey||/^F\d/.test(e.key))return; e.stopImmediatePropagation();
  if((e.key==="Enter"||e.key===" ")&&!e.target.closest("button")){ e.preventDefault(); if(!e.repeat&&SC.next)SC.el.click(); } },true);
