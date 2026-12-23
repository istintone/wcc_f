/* =========================================================================
   試合のあと(→docs/66)。TIME UP → 幕間 → RESULT → 幕間 → LOCKER ROOM → 幕間 → カード。
   クラブ側の台(ディスプレイと盤面)のまま、ディスプレイは数秒ごとにページが替わり、選手の数字とタグは盤面に浮かぶ。
   状態は CL.am だけ(保存しない。読み直せば HOME から)。クラス名は am- で始める
   ========================================================================= */
const AM={ t:null, raf:0, st:[], still:false };
const AM_PRM={ off:"FW", def:"DF", tec:"MF" };   // 課題(matchIssues の p)に関わる位置
const amBare=x=>x.replace(/^[\p{Extended_Pictographic}️\s]+/u,"");
const amStat=x=>/^(⬆|⬇|🛡|➡) /.test(x)||/ (敗退|突破)$|→ (突破|敗退)$|^2試合合計 |^リーグ \d+位/.test(x);   // 大会の進みと順位は RESULT の下に出す
/** 数え上げる採点。k … 上がりきったら付ける色(→amCls) */
const amRn=(r,k)=>'<b class="am-cu" data-v="'+r+'" data-c="'+(k||"")+'">'+rateTxt(AM.still?r:0)+'</b>';

/** RESULT を始める。next … ロッカールームのあと / cup … 優勝した試合は、ロッカールームの代わりに撮影の場面 */
function amStart(M,L,RT,next,cup){
  const C=muColors(CL.S,{ opp:L.opp }).map(c=>lightColor(c)?"#8b8f98":c), res=resOf(M);
  itlSwap(()=>{
    CL.am={ M, L, RT, C, res, next, cup, ph:"res", i:0, pages:[amResult,amStats].concat(RT.mvp&&CARDS[RT.mvp]?[amMvp]:[]) };
    sndCrowd(false); showClub(); amPaint();
    setTimeout(res==="WIN"?sndFanfare:res==="LOSE"?sndLose:()=>sndUi("ok"),300);
  });
}
/** 次の場所へ: RESULT → ロッカールーム(優勝なら撮影)→ カード。どれも幕間を通る */
function amLeave(){
  const A=CL.am; amStop();
  if(A.ph==="res"&&!A.cup)itlSwap(()=>{
    A.ph="lock"; A.i=0; A.pages=amLocker(A);
    const m=document.querySelector("#club .tab-am"); if(m)m.classList.add("am-lk");
    amPaint(); sndUi("ok");
    if((A.L.gl||[]).some(x=>/覚醒|黄金|★5/.test(x)))setTimeout(()=>sndShimmer(true),700); });
  else itlSwap(()=>{ CL.am=null; (A.ph==="res"?A.cup:A.next)(); });
}
function amStop(){ clearTimeout(AM.t); cancelAnimationFrame(AM.raf); AM.st.forEach(clearTimeout); AM.st=[]; }
function amNext(){ const A=CL.am; if(!A||ITL.on)return; if(A.i<A.pages.length-1){ A.i++; amPaint(); } else amLeave(); }
function amPrev(){ const A=CL.am; if(!A||ITL.on||!A.i)return; A.i--; amPaint(); }
/** 台のボタンと十字(→clubui.js の prepCab) */
const amCab=()=>({ k:k=>{ if(k==="right")amNext(); else if(k==="left")amPrev(); }, ok:amNext, back:amPrev, kp:()=>{} });

/** 台の全体。ページの中身と盤面の数字は amPaint があとから入れる */
function amHtml(){
  const A=CL.am, S=CL.S, me=myTeam(S), t=Object.assign({ id:A.L.opp },TEAMS[A.L.opp]);
  const hud='<header class="cab-hud"><div class="mu"><b>'+compNm(A.L.comp)+'</b>'+(A.L.label?'<i>'+A.L.label+'</i>':'')+'</div>'+
    '<div class="sb"><i class="em">'+emblemSvg(me,22)+'</i><b class="tn">'+me.short+'</b><span class="vs am-hs">'+A.M.home.score+' - '+A.M.away.score+'</span><b class="tn">'+t.short+'</b><i class="em">'+emblemSvg(t,22)+'</i></div>'+
    '<div class="clk"><small>GAME</small><b>'+A.L.no+'</b></div></header>';
  return '<div class="cl-main prep cabm cpaper tab-am'+(A.ph==="lock"?' am-lk':'')+'"><div class="cab-disp">'+hud+'<div class="cab-view am-v" data-act="amnext" style="--a:'+A.C[0]+';--b:'+A.C[1]+'"></div></div>'+
    cabBoardHtml(()=>({ act:"none" }),"mu-pitch")+cabPadHtml(true)+'</div>';
}
/** いまのページを描く。still … 動かさずに描き直す(画面の大きさが変わったとき) */
function amPaint(still){
  const A=CL.am, v=document.querySelector("#club .am-v"); if(!A||!v)return;
  amStop(); AM.still=!!still||itlOff();
  const p=A.pages[A.i](A), last=A.ph==="lock"&&A.i===A.pages.length-1;
  v.innerHTML='<div class="am-p '+p.cls+(AM.still?' still':'')+'">'+p.html+'</div>'+
    '<div class="am-d">'+A.pages.map((x,i)=>'<i'+(i===A.i?' class="on"':'')+'></i>').join("")+(last?'<em></em>':'')+'</div>';
  amBoard(p.board||{});
  amCount();
  if(!last)AM.t=setTimeout(amNext,TUNING.view.am[p.ms||"page"]);   // 最後のページだけは OK を待つ
}
/** 採点の数え上げ: 盤面もディスプレイも 0.0 からそろって上がり、上がりきったら色が付く */
function amCount(){
  const V=TUNING.view.am, L=[...document.querySelectorAll("#club .am-cu")]; if(!L.length)return;
  const fin=()=>{ for(const b of L){ b.textContent=rateTxt(+b.dataset.v); if(b.dataset.c)b.parentNode.classList.add(b.dataset.c); } };
  if(AM.still){ fin(); return; }
  const t0=performance.now()+V.wait;
  const f=t=>{ const k=clamp((t-t0)/V.count,0,1); if(k>=1){ fin(); sndUi("ok"); return; }
    for(const b of L)b.textContent=rateTxt(+b.dataset.v*(1-Math.pow(1-k,2))); AM.raf=requestAnimationFrame(f); };
  AM.raf=requestAnimationFrame(f);
}

/* ---- 盤面 ---- */
/** B.lit … 明るく残す選手(ほかは沈める。空なら全員沈む)/ B.put … 札の上の層に置くもの [{id,html,cls}] / B.stamp … 1枚ずつ貼る */
function amBoard(B){
  const dk=document.querySelector("#club .tab-am .cab-deck"); if(!dk)return;
  let ly=dk.querySelector(".am-ly"); if(!ly){ ly=document.createElement("div"); ly.className="am-ly"; dk.appendChild(ly); }
  const D=dk.getBoundingClientRect(), tk={};
  dk.querySelectorAll(".sqc").forEach(e=>{ const id=e.dataset.id, on=!!B.lit&&B.lit.includes(id); tk[id]=e; e.classList.toggle("am-dm",!!B.lit&&!on); e.classList.toggle("am-on",on); });
  ly.innerHTML=(B.put||[]).map(x=>{ const e=tk[x.id]; if(!e)return ""; const r=e.getBoundingClientRect();
    return '<span class="'+x.cls+'" style="left:'+(r.left-D.left+r.width/2).toFixed(1)+'px;top:'+(r.top-D.top).toFixed(1)+'px">'+x.html+'</span>'; }).join("");
  if(!B.tag)return;
  // タグは、盤面からはみ出さず互いに重ならない所へ少しずらす
  const box=[];
  for(const s of ly.children){ const r=s.getBoundingClientRect(), dx=Math.max(0,D.left+3-r.left)-Math.max(0,r.right-D.right+3); let dy=Math.max(0,D.top+3-r.top);
    for(let n=0;n<8;n++){ const h=box.find(b=>r.left+dx<b.r&&r.right+dx>b.l&&r.top+dy<b.b&&r.bottom+dy>b.t); if(!h)break; dy=h.b+3-r.top; }
    box.push({ l:r.left+dx, r:r.right+dx, t:r.top+dy, b:r.bottom+dy }); s.style.translate=dx.toFixed(1)+"px "+dy.toFixed(1)+"px"; }
  if(AM.still||!B.stamp)return;
  ly.querySelectorAll("b").forEach((b,i)=>{ b.classList.add("pre"); AM.st.push(setTimeout(()=>{ b.classList.replace("pre","hit"); sndUi("pop"); },TUNING.view.am.wait+TUNING.view.am.stamp*i)); });
}

/* ---- RESULT ---- */
/** 得点者を1人1行に(時間は並べる) */
function amGoals(M,side){
  const o=[];
  for(const e of M.events)if(e.type==="shot"&&e.res==="goal"&&e.side===side){ let x=o.find(y=>y.id===e.by); if(!x)o.push(x={ id:e.by, t:[] }); x.t.push(evMin(e)+(e.sp==="pk"?"(PK)":"")); }
  return o;
}
function amResult(A){
  const M=A.M, H=M.home, W=M.away, v=document.querySelector("#club .am-v"), st=(A.L.lines||[]).filter(amStat).map(amBare).slice(0,2), max=Math.max(3,(v&&v.clientHeight<290?5:6)-(M.pso?1:0)-st.length);
  const col=s=>{ const g=amGoals(M,s), cut=g.length>max?g.slice(0,max-1):g;
    return '<ul>'+cut.map(x=>'<li><b>'+(CARDS[x.id]?nameOf(CARDS[x.id]):"")+'</b><i>'+x.t.join(" ")+'</i></li>').join("")+(cut.length<g.length?'<li><b>ほか'+(g.length-cut.length)+'人</b></li>':'')+'</ul>'; };
  // 盤面: 得点のボール(2点からは数字も)、警告・退場、交代の印
  const g=amGoals(M,"H"), ev={}, add=(id,h)=>{ ev[id]=(ev[id]||"")+h; };
  g.forEach(x=>add(x.id,'<b class="glm"><svg viewBox="0 0 24 24">'+ICO.ball+'</svg>'+(x.t.length>1?'<i>'+x.t.length+'</i>':'')+'</b>'));   // 試合中の盤面の印(board.js の goalPin)と同じ形
  for(const e of M.events){ if(e.side!=="H")continue;
    if(e.type==="foul"&&e.card)add(e.by,'<i class="c '+(e.card==="y"?"y":"r")+'"></i>');
    else if(e.type==="sub"){ add(e.in,'<i class="in">▲</i>'); add(e.out,'<i class="out">▼</i>'); } }
  return { cls:"am-rs", board:{ lit:g.length?g.map(x=>x.id):null, put:Object.keys(ev).map(id=>({ id, cls:"am-ev", html:ev[id] })) }, html:
    '<h3>RESULT<em class="'+A.res.toLowerCase()+'">'+A.res+'</em></h3>'+
    '<div class="sc"><span>'+emblemSvg(H,56)+'<small>'+H.short+'</small></span><p><b>'+H.score+'</b><i></i><b>'+W.score+'</b></p><span>'+emblemSvg(W,56)+'<small>'+W.short+'</small></span></div>'+
    (M.pso?'<div class="pk">PK<b>'+M.pso[0]+' - '+M.pso[1]+'</b></div>':'')+
    '<div class="gl">'+col("H")+col("A")+'</div>'+(st.length?'<div class="st">'+st.map(x=>'<p>'+x+'</p>').join("")+'</div>':'') };
}
/** 採点の色: MVP は赤・低い選手は灰・ほかは白(→docs/66 §66.3) */
const amCls=(x,mvp)=>x.id===mvp?"mv":rateCls(x.r)==="lo"?"lo":"";
function amStats(A){
  const ST=matchStats(A.M), rows=[["SHOTS","shots",""],["ON TARGET","onT",""],["POSSESSION","poss","%"],["PASS","pass","%"]];
  return { cls:"am-st", html:'<h3>STATS<span><b>'+A.M.home.short+'</b><b>'+A.M.away.short+'</b></span></h3><div class="rw">'+rows.map(([l,k,u])=>{ const h=ST.H[k], a=ST.A[k], p=h+a?h/(h+a)*100:50, n=(x,o)=>'<b'+(x<o?' class="dm"':'')+'>'+x+(u?'<u>'+u+'</u>':'')+'</b>';
      return '<div>'+n(h,a)+'<span>'+l+'<em style="--p:'+p.toFixed(1)+'%"></em></span>'+n(a,h)+'</div>'; }).join("")+'</div>',
    board:{ put:A.RT.list.filter(x=>x.side==="H").map(x=>({ id:x.id, cls:"am-n", html:amRn(x.r,amCls(x,A.RT.mvp)) })) } };
}
function amMvp(A){
  const x=A.RT.list.find(y=>y.id===A.RT.mvp), c=CARDS[x.id], T=x.side==="H"?A.M.home:A.M.away, art=artSrc(c,"play");
  const sub=[c.pos].concat(x.g?[x.g+" GOAL"+(x.g>1?"S":"")]:[],x.a?[x.a+" ASSIST"+(x.a>1?"S":"")]:[]);
  return { cls:"am-mv", ms:"mvp", html:'<i class="bg">'+emblemSvg(T,230)+'</i>'+(art?'<img class="art" src="'+art+'" alt="">':'')+'<h3>MVP</h3>'+
      '<div class="nm"><small>'+T.short+'</small><b>'+nameOf(c)+'</b><p>'+sub.map(y=>'<i>'+y+'</i>').join("")+'</p></div><div class="rt">'+amRn(x.r)+'</div>',
    board:{ lit:[x.id], put:x.side==="H"?[{ id:x.id, cls:"am-n mv", html:'<b>'+rateTxt(x.r)+'</b>' }]:[] } };   // 相手の選手なら盤面は沈める
}

/* ---- LOCKER ROOM ---- */
/** ロッカールームのページを組む。行の数は、いまのディスプレイの高さに入るだけで分ける */
function amLocker(A){
  const S=CL.S, L=A.L, H=A.M.home, gl0=L.gl||[], gset=new Set(gl0), iss=lockerIssue(S), sps=lockerSpeakers(L,A.RT,L.hand), said=new Set(sps.map(x=>x.line));   // 選手が話した知らせは繰り返さない
  const tm=tagMoves(S,gl0.filter(x=>!said.has(x))), on=new Set(S.sq), room=lockerBgHtml(H), T=amStickers(S,L,tm.who.filter(w=>w.id&&on.has(w.id)));
  const page=(cls,html,board,ms)=>()=>({ cls:"am-rm "+cls, ms:ms||"say", html:room+'<h3>LOCKER ROOM</h3>'+html, board });
  const say=(nm,tx,sub)=>'<div class="bb"><b>'+nm+'</b><p>'+tx+'</p>'+(sub?'<em>'+sub+'</em>':'')+'</div>', se=secOf(S), sa=secArt(se.id,"full"), out=[];
  // 秘書。負けて課題があるときは、両チームの数字と次の練習(盤面は関わる位置の札を残す)
  out.push(page("am-se",(sa?'<img class="who se" src="'+sa+'" alt="">':'')+(iss?'<div class="is"><small>'+iss.lb+'</small><p><b>'+iss.a+(iss.u||"")+'</b><i></i><b>'+iss.b+(iss.u||"")+'</b></p><span>NEXT<b>'+iss.next+'</b></span></div>':'')+
    say(se.name,iss?iss.say+iss.ask:secSay(S,A.res.toLowerCase())),{ lit:iss&&!iss.rest?S.sq.slice(0,11).filter(id=>CARDS[id]&&CARDS[id].pos===AM_PRM[iss.p]):null }));
  for(const sp of sps){ const c=CARDS[sp.id], a=artSrc(c,"play");
    out.push(page("am-pl",(a?'<img class="who" src="'+a+'" alt="">':'')+say(nameOf(c),'「'+(sp.hand?handSay(S,sp.hand):lockerSay(sp,A.res))+'」',sp.hand?sp.hand.min+"' "+(sp.hand.as?"ASSIST":sp.hand.goal?"GOAL":"STOP"):sp.line?amBare(sp.line):""),
      { lit:[sp.id], put:sp.r!=null?[{ id:sp.id, cls:"am-n"+(sp.id===A.RT.mvp?" mv":""), html:'<b>'+rateTxt(sp.r)+'</b>' }]:[] })); }
  // 行: チームのタグ・盤面にいない選手のタグ・育成の知らせ・そのほか・収入
  const mo=lockerMoney((L.lines||[]).filter(x=>!/^カード:/.test(x)&&!gset.has(x)&&!amStat(x)));
  const tg=w=>'<li><b>'+(w.id?nameOf(CARDS[w.id]):'TEAM')+'</b>'+w.tags.map(t=>'<s class="'+(t.off?'off':t.bad?'bad':'')+'">'+t.name+'</s>').join("")+'</li>';
  const rows=tm.who.filter(w=>!w.id||!on.has(w.id)).map(tg)
    .concat(tm.rest.map(x=>'<li'+(/覚醒|黄金|★5/.test(x)?' class="hi"':'')+'>'+amBare(x)+'</li>'),mo.rest.map(x=>'<li>'+amBare(x)+'</li>'));
  if(mo.money)rows.push('<li class="mo">'+mo.money.replace(/<\/?div[^>]*>/g,"")+'</li>');
  if(!rows.length&&T.length)rows.push(...tm.who.map(tg));
  if(rows.length)amChunk(rows).forEach((r,i)=>out.push(page("am-ls",'<ul>'+r.join("")+'</ul>',{ put:T, tag:true, stamp:!i },"page")));
  return out;
}
/** 盤面の札に貼るもの: この試合の覚醒・連携・ケガと、付いた・はがれたタグ */
function amStickers(S,L,who){
  const m={}, put=(id,name,cls)=>{ if(S.sq.includes(id))(m[id]||(m[id]=[])).push([name,cls]); };
  const K={ awake:["覚醒","up"], star5:["★5","up"], gold:["黄金連携","up"], q:["覚醒の兆し","up"], link:["連携UP","up"], inj:["ケガ","bad"] };
  for(const n of L.news||[])if(K[n.kind])n.ids.forEach(id=>put(id,K[n.kind][0],K[n.kind][1]));
  for(const w of who)w.tags.forEach(t=>put(w.id,t.name,t.off?"off":t.bad?"bad":""));
  return Object.keys(m).map(id=>({ id, cls:"am-tg", html:m[id].slice(0,3).map(([n,k])=>'<b class="'+k+([...n].length>9?' ln':'')+'">'+n+'</b>').join("") }));
}
/** 行を、ディスプレイに入る高さで分ける(字は小さくしない) */
function amChunk(rows){
  const v=document.querySelector("#club .am-v"); if(!v)return [rows];
  const p=document.createElement("div"); p.className="am-p am-rm am-ls still"; p.style.visibility="hidden"; p.innerHTML='<ul>'+rows.join("")+'</ul>'; v.appendChild(p);
  const u=p.firstChild, max=u.clientHeight, out=[]; let cur=[], h=0;
  [...u.children].forEach((e,i)=>{ const k=e.offsetHeight; if(cur.length&&h+k>max){ out.push(cur); cur=[]; h=0; } cur.push(rows[i]); h+=k+5; });
  p.remove(); if(cur.length)out.push(cur); return out;
}
window.addEventListener("resize",()=>{ if(CL.am&&!ITL.on)requestAnimationFrame(()=>amPaint(true)); });
