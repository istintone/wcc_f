/* =========================================================================
   wcc_f — カード盤面(下半分)。筐体のフラットパネルにあたる。
   カードを動かすと orderMatch に積まれ、次のステップから試合に効く。
   盤面は筐体と同じ縦向き(下=自陣ゴール / 上=敵陣ゴール。左サイドが左)。映像(モニター)は横向きのまま。
   **長押しでカードの裏(詳細)が盤面の上に開く**。タップは KP を選ぶときだけ使う。
   動かしているカードは指の少し上に出す(指で隠れないように)。
   ========================================================================= */

const BD={ cards:null, bench:null, board:null, map:new Map(), drag:null, pendingIn:new Set(), kp:null, goals:new Map(), sent:[] };
const TAP_PX=7;                              // これ未満の動きはタップとみなす
const LONG_MS=420;                           // これだけ動かさずに押していたら長押し
const LIFT_PX=34;                            // ドラッグ中、カードを指より上に出す量(動いた量に合わせて徐々に)
const DRAG_PX=12;                            // 盤面のカードは、これ以上動かしたらドラッグ(指ブレで位置が変わらないように →docs/14)

// 盤面の % 座標 [左, 上]。横は端のカードが切れないよう内側に寄せる。縦は SQUAD と同じ折れ線(キーパーだけ別の目盛り。clubui.js の SQ_Y / SQ_GK →docs/60 §60.7)
const bdPos=(h,x,gk)=>[SQ_X[0]+x*SQ_X[1], sqT(h,gk)];
function bdInv(cx,cy,gk){
  const r=BD.board.getBoundingClientRect();
  return { x:((cx-r.left)/r.width*100-SQ_X[0])/SQ_X[1], h:sqH((cy-r.top)/r.height*100,gk) };
}
const aptClass=a=>a>=TUNING.apt.own?"a0":a>=TUNING.apt.group?"a1":"a2";

function mkCard(card){
  const el=document.createElement("div");
  el.className="cd "+card.pos.toLowerCase()+" r-"+rarCls(card.rar||"B");   // レアリティは準備の札と同じ地(→docs/62 §62.8)
  el.dataset.id=card.id;
  el.dataset.no=card.no;
  el.innerHTML='<i class="rl">'+card.no+'.'+card.pos+'</i><i class="no">'+Math.round(statTotal(card))+'</i>'+   // ヘッダは「背番号.ポジション」、本体はカードの数値(→docs/14 §14.189)
    '<u class="nm">'+nameOf(card)+'</u><s class="stm"><em style="width:100%"></em></s>'+
    '<span class="rtags"><i class="t cap">CAP</i><i class="t kp">KP</i><i class="t pk">PK</i><i class="t fk">FK</i><i class="t ck">CK</i></span><b class="ycm"></b>'+   // 役割の札は左上に縦に(→docs/14 §14.56)
    // 個人能力の★は試合では出さない(→docs/14 §14.54)
    (card.gm!=null?'<b class="mtm m'+card.gm+'"></b>':'');
  return el;
}

function initBoard(){
  BD.board=document.getElementById("board");
  BD.cards=document.getElementById("cards");
  BD.bench=document.getElementById("bench");
  fitBoard();
  window.addEventListener("resize",fitBoard);
}

/** 盤面と控えの場所・芝の絵。準備・SQUAD(clubui.js の cabFit)と同じ計算・同じ絵(→docs/65 §65.15)。札の大きさも同じで、画面によって変えない */
function fitBoard(){
  const deck=document.getElementById("deck"); if(!BD.board||!deck||!deck.clientHeight||!deck.clientWidth)return;
  const B=deckBox(deck.clientWidth,deck.clientHeight), P=(el,o)=>{ if(el)for(const k in o)el.style.setProperty(k,o[k],"important"); };
  deckTurf(deck,B,"tm");
  P(deck,{ "padding-top":B.y+"px", "justify-content":"flex-start", "align-items":"flex-start" });
  P(BD.board,{ flex:"0 0 "+B.w+"px", width:B.w+"px", height:B.h+"px", "margin-left":B.x+"px" });
  P(BD.bench,{ flex:"0 0 "+B.bw+"px", width:B.bw+"px", height:B.h+"px" });
  benchFit(BD.bench,".cd",document.querySelector("#pad .act"),true);
}
/** 盤面に残す印(→docs/63 C2)。得点は見せ終わったぶんだけ数える(試合の計算は先に進んでいるため) */
function goalMark(id){ BD.goals.set(id,(BD.goals.get(id)||0)+1); }
function sentMark(id){ const el=BD.map.get(id); if(el)BD.sent.push({ id, l:el.style.left, t:el.style.top }); }
function goalPin(el,id){
  const n=BD.goals.get(id)||0; let g=el.querySelector(".glm");
  if(!n){ if(g)g.remove(); return; }
  if(!g){ g=document.createElement("b"); g.className="glm"; el.appendChild(g); }
  if(g.dataset.n!==String(n)){ g.dataset.n=n; g.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICO.ball+'</svg>'+(n>1?'<i>'+n+'</i>':''); }
}
function buildBoard(M){
  buildOpps();
  BD.cards.textContent=""; BD.bench.textContent=""; BD.map.clear(); BD.drag=null;
  for(const p of M.home.players){
    const el=mkCard(p.c);
    bindFieldDrag(el,p.id,p.gk);
    BD.cards.appendChild(el); BD.map.set(p.id,el);
  }
  for(const o of BD.sent){   // 退場した選手のいた場所に、空いた枠と赤い札
    const e=document.createElement("div"); e.className="cd-out"; e.style.left=o.l; e.style.top=o.t;
    e.innerHTML='<i></i><u>'+nameOf(CARDS[o.id])+'</u>'; BD.cards.prepend(e);
  }
  const lbl=document.createElement("span"); lbl.className="lbl"; lbl.textContent="SUB";
  BD.bench.appendChild(lbl);
  for(const card of M.home.bench){
    const el=mkCard(card);
    el.querySelector(".stm").remove();
    if(BD.pendingIn.has(card.id))el.classList.add("used");
    bindBenchDrag(el,card.id);
    BD.bench.appendChild(el);
  }
  // 交代でピッチを出た選手は、SUB の列にグレーで残す(もう出られない。→docs/14 §14.95)。試合の記録の交代から読む
  for(const ev of M.events)if(ev.type==="sub"&&ev.side==="H"&&CARDS[ev.out]){
    const el=mkCard(CARDS[ev.out]); const s=el.querySelector(".stm"); if(s)s.remove();
    el.classList.add("off"); el.title="交代で退いた"; goalPin(el,ev.out); BD.bench.appendChild(el);
  }
  syncBoard(M);
  fitBoard();
}

/** 連携の線を引き直す。段が高いほど太く、金色に近い */
function drawLinks(M){
  const svg=document.getElementById("links"), NS="http://www.w3.org/2000/svg";
  svg.textContent="";
  const at=id=>{ const el=BD.map.get(id); return el?[parseFloat(el.style.left),parseFloat(el.style.top)]:null; };
  for(const l of M.home.links){
    const a=at(l[0]), b=at(l[1]);
    if(!a||!b)continue;
    const ln=document.createElementNS(NS,"line");
    ln.setAttribute("x1",a[0]+"%"); ln.setAttribute("y1",a[1]+"%");
    ln.setAttribute("x2",b[0]+"%"); ln.setAttribute("y2",b[1]+"%");
    ln.setAttribute("class","lk lk"+l[2]);
    svg.appendChild(ln);
  }
}
function setCardLook(el,role,apt){
  const rl=el.firstChild;
  rl.textContent=(el.dataset.no?el.dataset.no+".":"")+role; rl.className="rl "+aptClass(apt);
}
function syncBoard(M){
  const hold=M.ball&&M.ball.side==="H"?M.ball.holder.id:null;
  const kp=BD.kp||M.home.kp;
  for(const p of M.home.players){
    const el=BD.map.get(p.id);
    if(!el)continue;
    if(!(BD.drag&&BD.drag.id===p.id&&!BD.drag.bench)){
      const [l,t]=bdPos(p.h,p.ux!=null?p.ux:p.x,p.gk);   // 盤面は監督が置いた位置(特性で開く・絞るのは試合の中の立ち位置。→docs/32 §32.13)
      el.style.left=l+"%"; el.style.top=t+"%";
      setCardLook(el,p.gk?"GK":posAt(p.h,p.ux!=null?p.ux:p.x),p.apt);   // 表記は SQUAD と同じ細かいポジション(見た目だけ。→docs/17・docs/54 A5)
    }
    const em=el.querySelector(".stm em");
    em.style.width=Math.round(p.stam*100)+"%";
    em.className=p.stam<TUNING.stam.tiredAt?"low":p.stam<0.6?"midv":"";
    el.classList.toggle("tired",p.stam<TUNING.stam.tiredAt);
    el.classList.toggle("hasball",p.id===hold);
    el.classList.toggle("iskp",p.id===kp);
    el.classList.toggle("iscap",!!M.home.roles&&p.id===M.home.roles.cap);
    for(const k of ["pk","fk","ck"])el.classList.toggle("is"+k,!!M.home.roles&&p.id===M.home.roles[k]);
    el.classList.toggle("booked",p.yc>0);
    el.classList.toggle("inj",!!p.inj);
    goalPin(el,p.id);
  }
  syncOpps(M);
  drawLinks(M);
  infoLive();   // 開いている選手の帯の体力(→docs/67)
}

/* ---- 相手チームの札と球(→docs/75 §75.4) ---- */
function buildOpps(){
  if(!BD.opps){
    BD.opps=document.createElement("div"); BD.opps.id="opps"; BD.board.insertBefore(BD.opps,BD.cards);
    BD.ball=document.createElement("i"); BD.ball.id="opBall"; BD.board.appendChild(BD.ball);
  }
  BD.opps.textContent=""; BD.opp=new Map(); BD.bp=null;
}
/** 相手のフィールドの選手を、自分の札と同じ目盛りに置く(両チームの隊列は同じだけ動くので、重ねれば試合の中でもそばに居る)。色は試合の判定の空き具合 */
function syncOpps(M){
  if(!BD.opps)return;
  const V=TUNING.view.opp, on=new Set();
  for(const p of M.away.players){
    if(p.gk)continue;
    on.add(p.id);
    let el=BD.opp.get(p.id);
    if(!el){ el=document.createElement("b"); el.className="op-c"; el.textContent=p.c.no; BD.opps.appendChild(el); BD.opp.set(p.id,el); }
    const [l,t]=bdPos(1-blockH(p,0.5),100-p.x), r=dangerOf(p);
    el.style.left=l+"%"; el.style.top=t+"%";
    el.style.backgroundColor="rgba("+V.calm.map((v,i)=>i<3?Math.round(lerp(v,V.red[i],r)):lerp(v,V.red[i],r).toFixed(3)).join(",")+")";
  }
  for(const [id,el] of BD.opp)if(!on.has(id)){ el.remove(); BD.opp.delete(id); }   // 交代・退場
}
/** 球。蹴っている間は飛んでいる所、そうでなければ持っている選手の札の右下の角(名前と数字を隠さない)。描くだけ */
function drawBoardBall(dt){
  const M=G.M, b=BD.ball;
  if(!b||!M)return;
  const show=!!M.ball&&!G.replay&&!RV.koWait; b.style.display=show?"":"none";
  if(!show){ BD.bp=null; return; }
  const w=BD.board.clientWidth, h=BD.board.clientHeight, V=TUNING.view.opp, ev=G.cur, hp=M.ball.holder;
  let x, y;
  const el=ev&&/^(pass|cross|shot)$/.test(ev.type)?null:BD.map.get(hp.id)||BD.opp.get(hp.id);
  if(el){ x=parseFloat(el.style.left)/100*w+V.dx; y=parseFloat(el.style.top)/100*h+V.dy; }
  else{   // 札は隊列の動きを含まない位置に出ているので、球もそのぶんを引く。ゴールの近くでは引かない
    const u=RV.ball[0], s=(u-0.5)*TUNING.block.shiftK*(1-Math.pow(Math.abs(2*u-1),V.edge)), q=bdPos(clamp(u-s,0,1),RV.ball[1]*100);
    x=q[0]/100*w; y=q[1]/100*h;
  }
  const k=BD.bp?1-Math.exp(-dt*G.speed/V.tau):1, p=BD.bp||[x,y];
  BD.bp=[lerp(p[0],x,k),lerp(p[1],y,k)];
  b.style.transform="translate("+BD.bp[0].toFixed(1)+"px,"+BD.bp[1].toFixed(1)+"px)";
}

/* ---- 盤面のカードを動かす ---- */
function bindFieldDrag(el,id,gk){
  el.addEventListener("pointerdown",e=>{
    if(BD.drag)return;
    e.preventDefault();
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
    const r=el.getBoundingClientRect();
    // 掴んだ点とカードの中心のずれ(カードが指の下へ跳ばないように)
    const d=BD.drag={ id, el, pid:e.pointerId, x0:e.clientX, y0:e.clientY, gx:e.clientX-(r.left+r.width/2), gy:e.clientY-(r.top+r.height/2), moved:false, long:false };
    d.timer=setTimeout(()=>{ if(BD.drag===d&&!d.moved){ d.long=true; el.classList.remove("drag"); showInfo(id); } },LONG_MS);
    el.classList.add("drag");
  });
  el.addEventListener("pointermove",e=>{
    const d=BD.drag;
    if(!d||d.id!==id||d.pid!==e.pointerId||d.bench||d.long)return;
    const dist=Math.hypot(e.clientX-d.x0,e.clientY-d.y0);
    if(!d.moved&&dist<DRAG_PX)return;
    if(!d.moved){ d.moved=true; clearTimeout(d.timer); hideInfo(); bdAptOn(id); }   // 動かし始めたら適性の色(→docs/14 §14.14)
    const lift=Math.min(LIFT_PX,(dist-DRAG_PX)*1.2);
    const raw=bdInv(e.clientX-d.gx,e.clientY-d.gy-lift,gk), q=clampPos(gk,raw.h,raw.x), h=q.h, x=q.x;
    const [l,t]=bdPos(h,x,gk);
    el.style.left=l+"%"; el.style.top=t+"%";
    const role=gk?"GK":posAt(h,x);   // 細かいポジション(→docs/17)
    setCardLook(el,role,aptOf(CARDS[id],role));
    drawLinks(G.M);
    orderMatch(G.M,"H",{ type:"move", id, h, x });
  });
  const end=e=>{
    const d=BD.drag;
    if(!d||d.id!==id||d.pid!==e.pointerId)return;
    clearTimeout(d.timer);
    el.classList.remove("drag"); BD.drag=null; bdAptOff();
    if(!d.moved&&!d.long&&e.type==="pointerup")tapCard(id);
  };
  el.addEventListener("pointerup",end);
  el.addEventListener("pointercancel",end);
}

/** 動かしている選手の適性を、盤面に薄く色で出す / 消す(→docs/14 §14.14) */
function bdAptOn(id){
  bdAptOff();
  const p=G.M.home.players.find(q=>q.id===id), c=(p&&p.c)||G.M.home.bench.find(b=>b.id===id)||CARDS[id];
  if(c)BD.board.querySelector(".pzp").insertAdjacentHTML("afterend",aptOverlaySvg(c,(h,x)=>bdPos(h,x)));
}
function bdAptOff(){ const o=BD.board&&BD.board.querySelector(".apt-ov"); if(o)o.remove(); }
/* ---- 控えを盤面のカードに重ねて交代 ---- */
function fieldCardAt(cx,cy,except){
  for(const n of document.elementsFromPoint(cx,cy)){
    if(n===except)continue;
    const c=n.closest&&n.closest("#cards .cd");
    if(c)return c;
  }
  return null;
}
function bindBenchDrag(el,id){
  const ghostAt=(g,cx,cy)=>{ g.style.left=cx+"px"; g.style.top=(cy-LIFT_PX)+"px"; };
  el.addEventListener("pointerdown",e=>{
    if(BD.drag)return;
    e.preventDefault();
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
    const can=!G.M.over&&!BD.pendingIn.has(id)&&G.M.home.subs+BD.pendingIn.size<TUNING.squad.subMax;
    const d=BD.drag={ id, el, pid:e.pointerId, bench:true, x0:e.clientX, y0:e.clientY, over:null, moved:false, can, long:false, ghost:null };
    d.timer=setTimeout(()=>{ if(BD.drag===d&&!d.moved){ d.long=true; showInfo(id); } },LONG_MS);
  });
  el.addEventListener("pointermove",e=>{
    const d=BD.drag;
    if(!d||d.id!==id||d.pid!==e.pointerId||d.long)return;
    if(!d.moved&&Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<TAP_PX)return;
    if(!d.moved){
      d.moved=true; clearTimeout(d.timer); hideInfo();
      if(!d.can){ say(G.M.home.subs+BD.pendingIn.size>=TUNING.squad.subMax?"交代はもう使い切った":"この選手は交代できない"); return; }
      // 盤面の上を自由に動けるよう、控えの列の外(画面の一番上)に浮かせる
      d.ghost=el.cloneNode(true); d.ghost.className=el.className+" ghost"; d.ghost.removeAttribute("style");   // 縮めた札も、持ち上げたらふつうの大きさ
      document.body.appendChild(d.ghost); bdAptOn(id);
      el.classList.add("lifted");
      document.getElementById("board").classList.add("subbing");
    }
    if(!d.can||!d.ghost)return;
    ghostAt(d.ghost,e.clientX,e.clientY);
    // 重ねる相手は浮いたカードの位置で探す(指ではなく、見えているカードの真下)
    const tgt=fieldCardAt(e.clientX,e.clientY-LIFT_PX,d.ghost);
    if(tgt!==d.over){
      if(d.over)d.over.classList.remove("drop");
      if(tgt){ tgt.classList.add("drop"); say("離すと交代: OUT "+nm(tgt.dataset.id)+" → IN "+nm(id)); }
      d.over=tgt;
    }
  });
  const end=e=>{
    const d=BD.drag;
    if(!d||d.id!==id||d.pid!==e.pointerId)return;
    clearTimeout(d.timer);
    if(d.ghost)d.ghost.remove(); bdAptOff();
    el.classList.remove("lifted");
    document.getElementById("board").classList.remove("subbing");
    BD.drag=null;
    if(d.over){
      d.over.classList.remove("drop");
      if(e.type==="pointerup")askSub(d.over.dataset.id,id);
    }
    if(!d.moved&&!d.long&&e.type==="pointerup")G.info===id?hideInfo():G.info?showInfo(id):say("長押しで選手の情報 ・ 盤面の選手に重ねると交代",false,"hint");
  };
  el.addEventListener("pointerup",end);
  el.addEventListener("pointercancel",end);
}
/** 交代の確認。確認している間は試合を止める(→docs/07 §7.11) */
function askSub(outId,inId){
  const wasPlaying=G.playing;
  if(wasPlaying)setPlaying(false);
  BD.ask={ outId, inId, wasPlaying };
  document.getElementById("subAskText").innerHTML='<small>交代</small><b class="out">OUT '+nm(outId)+'</b><i>→</i><b class="in">IN '+nm(inId)+'</b>';
  document.getElementById("subAsk").classList.add("on");
}
function answerSub(yes){
  const a=BD.ask; BD.ask=null;
  document.getElementById("subAsk").classList.remove("on");
  if(!a)return;
  if(yes&&!G.M.over){
    orderMatch(G.M,"H",{ type:"sub", out:a.outId, in:a.inId });
    BD.pendingIn.add(a.inId);
    const b=[...document.querySelectorAll("#bench .cd")].find(x=>x.dataset.id===a.inId);
    if(b)b.classList.add("used");
    onSubQueued(a.inId,a.outId);
  }else say("交代をやめた",false,"hint");
  if(a.wasPlaying)setPlaying(true);
}
