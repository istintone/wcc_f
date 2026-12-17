/* =========================================================================
   戦略方針の選び方(TEAM STYLE / HALF-TIME / RECRUIT。→docs/65 §65.28)。
   ディスプレイの中で、左が選べるもの、右がセットした枠。押すと反対側へ移る。クラス名は tp- で始める
   CL.tc … { c:段の中のカーソル, open, sd:"L"|"R", i:その側の何番目か, shake, mv:いま移したもの, sc:左の一覧の送り }
   ========================================================================= */
const tpPitch=b=>'<rect x="3" y="2" width="26" height="28" rx="2" fill="#2c6b3a" stroke="#fff" stroke-width="1.6"/><path d="M3 16H29M11 2V6H21V2M11 30V26H21V30" fill="none" stroke="#fff" stroke-width="1.2" opacity=".75"/>'+b;
const tpZone=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#ffd21f"/>';
const tpLine=(d,w)=>'<path d="'+d+'" fill="none" stroke="#ffd21f" stroke-width="'+(w||3)+'" stroke-linejoin="round" stroke-linecap="round"/>';
const tpDisc=b=>'<circle cx="16" cy="16" r="14" fill="#23252e" stroke="#fff" stroke-width="1.6"/>'+b;
/** スタイルの絵。黄色い所が効く場所 */
const TP_IC={ center:tpPitch(tpZone(12,5,8,15)), side:tpPitch(tpZone(4.5,4,5,24)+tpZone(22.5,4,5,24)), counter:tpPitch(tpLine("M16 27V8M10 13L16 7L22 13")), post:tpPitch(tpZone(10,3,12,9)),
  duel:tpPitch(tpZone(5,14,22,9)), hotline:tpPitch(tpLine("M8 24L16 15L24 22M16 15V7")), dfc:tpPitch(tpZone(5,20,22,8)), saving:tpPitch(tpZone(10,25,12,4.5)), setpiece:tpPitch('<circle cx="16" cy="13" r="5" fill="#ffd21f"/>'),
  leader:tpDisc('<path d="M16 6l3 6.600 7 .8-5.200 4.800 1.400 7L16 21.600l-6.200 3.600 1.400-7L6 13.400l7-.8z" fill="#ffd21f"/>'), half:tpDisc('<circle cx="16" cy="16" r="8.500" fill="none" stroke="#ffd21f" stroke-width="2.400"/>'+tpLine("M16 10.500V16l4 3",2.4)),
  stamina:tpDisc('<rect x="7" y="12" width="16" height="9" fill="none" stroke="#ffd21f" stroke-width="2"/><rect x="24" y="14.500" width="2.500" height="4" fill="#ffd21f"/><rect x="9" y="14" width="9" height="5" fill="#ffd21f"/>'),
  morale:tpDisc('<path d="M16 5c1 5 7 6 7 13a7 7 0 0 1-14 0c0-3 2-4 2.500-7 2 1 2.500 2 3 3.500 1.500-2 2-6 1.500-9.500z" fill="#ffd21f"/>'), spurt:tpDisc(tpLine("M8 9l7 7-7 7M16 9l7 7-7 7")) };
/** 片側の並び。左 = まだ入れていないもの / 右 = セット中 */
const tpSide=(S,m,sd)=>sd==="R"?tcSet(S,m).slice():tcList(S,m).filter(x=>!tcSet(S,m).includes(x));
/** カーソルを、ある所に収める(空の側にはいられない) */
function tpFix(S,T){
  if(!T.open)return null;
  if(!T.sd)T.sd="L"; if(!tpSide(S,T.open,T.sd).length)T.sd=T.sd==="L"?"R":"L";
  const A=tpSide(S,T.open,T.sd); T.i=Math.max(0,Math.min(A.length-1,T.i||0)); return A.length?A[T.i]:null;
}
const tpCur=()=>CL.flow==="prep"&&CL.strat&&!CL.mu&&CL.tc&&CL.tc.open?tpFix(CL.S,CL.tc):null;
const tpKeep=T=>{ const l=document.querySelector("#club .tp .L"); T.sc=l?l.scrollTop:0; };
/** 反対側へ移す。枠がいっぱいなら、右の枠を揺らす */
function tpMove(id){
  const S=CL.S, T=tcSt(); tpKeep(T); T.shake=!tcToggle(S,T.open,id); T.mv=T.shake?null:id; tpFix(S,T); sndUi(T.shake?"ng":"tap"); showClub(true); T.shake=false; T.mv=null;
}
function tpKey(k){
  const S=CL.S, T=tcSt(); tpKeep(T); tpFix(S,T);
  if(k==="left"||k==="right"){ const sd=k==="left"?"L":"R"; if(T.sd===sd||!tpSide(S,T.open,sd).length)return; T.sd=sd; }
  else{ const n=tpSide(S,T.open,T.sd).length, v=T.i+(k==="up"?-1:1); if(v<0||v>=n)return; T.i=v; }
  sndUi("tap"); showClub(true);
}
function tcPickHtml(){
  const S=CL.S, T=tcSt(), m=T.open; if(!m)return ''; const cur=tpFix(S,T), F=S.frag||{};
  const body=id=>{
    if(m==="style"){ const a=MAB.find(x=>x.id===id); return '<svg class="ic" viewBox="0 0 32 32">'+(TP_IC[id]||TP_IC.leader)+'</svg><span>'+(a.sn||a.name)+'</span><em>'+MAB_RANK[mabRank(S,id)]+'</em>'; }
    if(m==="ht"){ const h=htOf(id); return '<span>'+h.name+hfFx(h)+'</span>'; }
    return '<span>'+fragLabel(id)+'<small>'+FRAG_NAME[fragSplit(id)[0]]+'</small></span><em>×'+F[id]+'</em>'; };
  const btn=(id,c)=>'<button class="'+c+(id===cur?' cur':'')+(id===T.mv?' mv':'')+'" data-act="tpmv" data-v="'+id+'">'+body(id)+'</button>';
  const R=tpSide(S,m,"R"), max=tcMax(S,m);
  return '<div class="tp m-'+m+'"><header><b>'+TC_TABS.find(x=>x[0]===m)[1]+'</b><button data-act="tcclose" aria-label="閉じる">×</button></header><div class="L">'+tpSide(S,m,"L").map(id=>btn(id,"i")).join("")+'</div>'+
    '<div class="R'+(T.shake?' shake':'')+'" style="--n:'+Math.max(1,max)+'">'+Array.from({ length:max },(_,j)=>R[j]?btn(R[j],"s"):'<span class="s e">+</span>').join("")+'</div></div>';
}
/** 描き直したあと: 左の一覧の送りを戻し、カーソルを見える所に */
function tpBind(){
  const l=document.querySelector("#club .tp .L"), T=CL.tc; if(!l||!T)return; l.scrollTop=T.sc||0;
  const c=l.querySelector(".cur"); if(!c)return; const y=c.offsetTop, b=y+c.offsetHeight;
  if(y<l.scrollTop+4)l.scrollTop=y-6; else if(b>l.scrollTop+l.clientHeight-4)l.scrollTop=b-l.clientHeight+10;
}
/** 盤面で、カーソルのスタイルが効く選手だけを明るくするか(効く人が決まっていないものは、そのまま) */
function tpLit(){ const id=tpCur(); return !!id&&CL.tc.open==="style"&&mabWho(CL.S,id).length>0; }
/** INFO の帯に出す説明(チームスタイルだけ。ほかは一覧に効き目が書いてある) */
function tpInfo(){ const id=tpCur(), a=id&&CL.tc.open==="style"?MAB.find(x=>x.id===id):null; return a?'<em class="rd">'+a.name+'</em><span>'+a.desc+'</span>':""; }
