/* =========================================================================
   幕間(→docs/65 §65.16)。ディスプレイが白い画面になり、中央に薄いロゴだけが出る。
   HOME → 準備 / 準備 → マッチアップ / マッチアップ → 試合。幕間のあいだは操作を受けず、ディスプレイを押すと早送り
   ========================================================================= */
const ITL={ on:false, el:null, skip:null };
const itlMark=()=>'<i class="itl-g"><img src="'+LOGO_IMG.black+'" alt=""></i>';
const itlOff=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
/** ms だけ待つ。幕を押すと残りを飛ばす */
const itlWait=ms=>new Promise(r=>{ const t=setTimeout(done,ms); function done(){ clearTimeout(t); ITL.skip=null; r(); } ITL.skip=done; });
/** 幕を、いまのディスプレイ(ヘッダーの下からベゼルの下端まで。準備と試合で同じ場所)に重ねる */
function itlShow(cls){
  const on=document.querySelector("#club.on"), d=on&&on.querySelector(".cab-disp"), h=d&&d.querySelector(".cab-hud"), q=e=>e.getBoundingClientRect(), el=document.createElement("div"); let R;
  if(h){ const D=q(d), H=q(h); R=[D.left+7,H.bottom+6,D.width-14,D.bottom-12-H.bottom-6]; }
  else if(on)return false;
  else{ const V=q(document.getElementById("viewWrap")), K=q(document.getElementById("ticker")); R=[V.left,V.top,V.width,K.bottom-V.top]; }   // 試合の台(→docs/66)
  if(!(R[2]>0&&R[3]>0))return false;
  el.id="itl"; el.className=cls||""; el.style.cssText="left:"+R[0]+"px;top:"+R[1]+"px;width:"+R[2]+"px;height:"+R[3]+"px";
  el.innerHTML='<b class="l">'+itlMark()+'</b><b class="r">'+itlMark()+'</b>';
  el.addEventListener("pointerdown",e=>{ e.stopPropagation(); if(ITL.skip)ITL.skip(); });
  if(ITL.el)ITL.el.remove(); document.body.appendChild(ITL.el=el); return true;
}
function itlEnd(){ if(ITL.el)ITL.el.remove(); ITL.el=null; ITL.on=false; ITL.skip=null; }
/** 途中で何が起きても操作不能にならないように、最後は必ず片づける */
async function itlRun(f){ ITL.on=true; try{ await f(); }finally{ itlEnd(); } }

/** 白くなってから go で中身を替え、幕を薄くして見せる(試合のあと。→docs/66) */
function itlSwap(go){
  if(itlOff()||!itlShow("fin")){ go(); return; }
  const T=TUNING.view.itl; itlRun(async()=>{ await itlWait(T.fade+T.hold); go(); ITL.el.className="fade"; ITL.on=false; await itlWait(T.fade); });
}
/** HOME → 準備。準備の画面は白い幕の下にもう用意してある。go … 準備の画面を描く */
function itlPrep(go){
  CL._vk=null; go(); if(itlOff()||!itlShow("in"))return;
  const T=TUNING.view.itl; itlRun(async()=>{ await itlWait(T.hold); ITL.el.className="fade"; await itlWait(T.fade); });
}
/** 準備 → マッチアップ。白くなってから、両チームの面が左右から入ってくる。go … マッチアップを描く */
function itlMatchup(go){
  if(itlOff()||!itlShow("fin")){ go(); return; }
  const T=TUNING.view.itl; itlRun(async()=>{ await itlWait(T.fade+T.hold); go(); });
}
/** マッチアップ → 試合。両チームの面が左右へはけて幕間が現れ、左右に開くと試合。go … 試合を作る(キックオフの字はここから) */
function itlMatch(go){
  const m=document.querySelector("#club .mq"); if(itlOff()||!m){ go(); return; }
  const hm=document.querySelector("#club .cab-hm"); if(hm)hm.classList.add("bye");   // ここからは戻れない(→docs/65 §65.17)
  const T=TUNING.view.itl; itlRun(async()=>{
    m.parentNode.classList.add("out"); await itlWait(T.out); if(!itlShow()){ go(); return; }
    await itlWait(T.hold); go(); ITL.el.className="open"; ITL.on=false; await itlWait(T.open); });
}
