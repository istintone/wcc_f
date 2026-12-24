/* =========================================================================
   チケットの半券(→docs/65 §65.22)。
   次の試合のチケットの下の半券を切ると、準備へ向かう。大会に出るか・空いた枠を休むかは、秘書の端末で答える。
   答えると、机のチケットが差し替わる。クラス名は tk- で始める
   ========================================================================= */
const TK={ on:false };
/** 大会の1戦目の前で、まだ返事をしていない */
const tkAsk=()=>{ const fx=CL.fx; return !!(fx&&fx.ask&&CL.S.g.step==="train"); };
/** 空いた枠のフレンドリー: 休みにできる(→docs/22) */
const tkRest=()=>{ const fx=CL.fx; return !!(fx&&fx.kind==="friendly"&&fx.missed&&CL.S.g.step==="train"); };
const tkKey=S=>S.seed+":"+S.term+":"+S.cyc+":"+S.slot;
const tkSay=k=>"「"+secSay(CL.S,k,tkVars(CL.fx))+"」";
function tkVars(fx){ return { c:compNm(fx.comp), o:fx.opp&&TEAMS[fx.opp]?teamNameOf(TEAMS[fx.opp]):"" }; }
/** 半券。返事を待っているあいだは灰で、切れない */
function tkStubHtml(){
  const ask=tkAsk();
  return '<button class="tk-st'+(ask?' wait':'')+'"><small>'+(ask?'ENTRY':'MATCH DAY')+'</small><b>'+(ask?'秘書が返事を待っています':CL.S.g.step==="train"?'準備をはじめる':'準備のつづき')+'</b><i>'+(ask?'':'›')+'</i></button>';
}

/* ---- 秘書の問いと返事 ---- */
const tkCh=L=>'<div class="sec-ch">'+L.map(([a,t])=>'<button class="btn ch" data-act="tkans" data-v="'+a+'">'+t+'</button>').join("")+'</div>';
const TK_A={ enter:"出よう", out:"今回は見送ろう", rest:"今週は休みにしよう" };
/** 返事をするまで、端末にはこの問いだけを出す */
function tkAskHtml(){
  const S=CL.S;
  return '<section class="sec sec-ev tk-ask">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">ENTRY</em></b><p>'+tkSay("cupAsk")+'</p>'+tkCh([["enter",TK_A.enter],["out",TK_A.out]])+'</div></section>';
}
/** 返事のあとの会話。端末のいちばん上に、次の試合に入るまで残す */
const tkHasDone=S=>!!(CL.tkDone&&CL.tkDone.key===tkKey(S));
const tkRestCh=()=>tkCh([["rest",TK_A.rest]]);
function tkDoneNow(S){ return tkHasDone(S)?talkDoneHtml(CL.tkDone,secAv(S),secOf(S).name,"MATCH").replace(/<\/div><\/section>$/,()=>(tkRest()?tkRestCh():"")+"</div></section>"):""; }
/** 空いた枠は休みにもできる、のひとこと。端末のいちばん下 */
function tkRestHtml(S){
  if(!tkRest()||tkHasDone(S))return "";
  // 同じ大会の空き枠で話すのは最初の1回と、疲れた先発が多いとき。ほかは返事だけを置く(→docs/69 B6)
  const T=S.term+":"+S.cyc, R=S.restSay&&S.restSay.t===T?S.restSay:(S.restSay={ t:T, m:{} }), c=CL.fx.missed, me=tkKey(S); if(!R.m[c])R.m[c]=me;
  if(R.m[c]!==me&&tiredStarters(S)<TUNING.voice.manyTired)return '<section class="sec sec-ev tk-rs"><div>'+tkRestCh()+'</div></section>';
  return '<section class="sec sec-ev">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">MATCH</em></b><p>'+tkSay("restAsk")+'</p>'+tkRestCh()+'</div></section>';
}

/* ---- 動き ---- */
const tkNow=()=>document.querySelector("#club .dk-t.now");
/** いまのチケットを写して、画面の上に重ねる */
function tkClone(t,h){
  const r=t.getBoundingClientRect(), el=document.createElement("div");
  el.className="tk-fly"; el.style.cssText="left:"+r.left+"px;top:"+r.top+"px;width:"+r.width+"px;height:"+(h||r.height)+"px;--pw:"+r.width+"px";
  el.innerHTML=t.outerHTML; const c=el.firstChild; c.style.transform="none"; c.style.opacity="";
  document.getElementById("club").appendChild(el); return el;
}
const tkAnim=(el,k,ms,o)=>el.animate(k,Object.assign({ duration:ms, fill:"both" },o||{})).finished.catch(()=>{});
/** 途中で何が起きても操作不能にならないように、最後は必ず片づける */
async function tkRun(f){
  if(TK.on)return; TK.on=true;
  try{ await f(); }finally{ TK.on=false; document.querySelectorAll("#club .tk-fly").forEach(e=>e.remove()); const t=tkNow(); if(t)t.style.opacity=""; }
}
/** 次の試合のチケットが真ん中に無ければ、そこまで回すだけ */
function tkFront(){
  const row=document.querySelector("#club .nx-row"), t=tkNow(); if(!row||!t)return true;
  if(Math.abs(t.offsetLeft+t.offsetWidth/2-row.clientWidth/2-row.scrollLeft)<8)return true;
  if(CL.nxSpin)CL.nxSpin(()=>{}); return false;
}
/** チケットを押した: 半券を切って go。残ったチケットは裏返ってディスプレイになる(→js/ticketflip.js) */
function tkGo(go){
  if(TK.on||!tkFront())return;
  if(tkAsk()){ tkNudge(); return; }
  const t=tkNow(), st=t&&t.querySelector(".tk-st"); if(itlOff()||!st){ go(); return; }
  const el=tkPeelEl(st); document.getElementById("club").appendChild(el); t.classList.add("torn");
  tkRun(async()=>{ const p=tkPeel(el); await new Promise(r=>setTimeout(r,TUNING.view.tk.tear+60));   // 落ちる半券は、移る動きに重ねて最後まで落とす
    RL.tk=tfHold(t,st); try{ go(); }finally{ RL.tk=null; } document.getElementById("club").appendChild(el); await p; });
}
/** 半券の写しを縦の細い帯に切って、左の端から入れ子につなぐ。つなぎ目を少しずつ曲げると、紙がめくれて見える */
function tkPeelEl(st){
  const r=st.getBoundingClientRect(), n=TUNING.view.tk.strips, w=r.width/n, el=document.createElement("div"), face=st.outerHTML;
  el.className="tk-fly tk-peel"; el.style.cssText="left:"+r.left+"px;top:"+r.top+"px;width:"+r.width+"px;height:"+r.height+"px";
  let at=el; el._s=[];
  for(let i=0;i<n;i++){ const s=document.createElement("div"); s.className="sp"; s.style.cssText="left:"+(i?w:0)+"px;width:"+(i<n-1?w+2.5:w)+"px";
    s.innerHTML='<div class="tkf"><div class="dk-t" style="left:'+(-w*i)+'px;width:'+r.width+'px">'+face+'</div><u></u></div><div class="tkb"><u></u></div>';
    at.appendChild(s); el._s.push({ s, u:s.querySelectorAll("u") }); at=s; }
  return el;
}
/** 右の端からミシン目に沿ってピリピリと裂け、めくれながら左へ進む。離れたら落ちる */
function tkPeel(el){
  const V=TUNING.view.tk, n=el._s.length, turn=V.turn, m=V.bend, jit=[]; for(let i=0;i<V.ticks;i++)jit.push(0.5+Math.random());
  const sum=jit.reduce((a,b)=>a+b,0); let acc=0; const T=jit.map(x=>(acc+=x/sum)); sndPeel(T.map(x=>x*V.tear));
  const pose=f=>{ let a=0;   // f … まだ付いている帯の数。そこから先を m 本かけて turn 度まで丸める
    el._s.forEach((x,i)=>{ const d=i-f, k=d<=0?0:d<1?d:1, th=i&&a<turn?Math.min(turn-a,k*turn/m):0; a+=th; x.s.style.transform=th?"rotate3d(.3,.95,0,"+(-th).toFixed(2)+"deg)":"none";
      const q=a*Math.PI/180; x.u[0].style.opacity=(Math.sin(Math.min(q,1.5))*0.45).toFixed(2); x.u[1].style.opacity=(Math.max(0,-Math.cos(q+0.35))*0.1).toFixed(2); }); };
  return new Promise(ok=>{ const t0=performance.now();
    const step=now=>{ if(!el.isConnected){ ok(); return; } const p=Math.min(1,(now-t0)/V.tear);
      // ミシン目を1つずつ: 引っかかって、はじける
      let i=T.findIndex(x=>x>=p); if(i<0)i=T.length-1; const a=i?T[i-1]:0, q=(p-a)/(T[i]-a||1), g=(i+Math.pow(q,3))/T.length;
      pose(n*(1-g)); if(p<1){ requestAnimationFrame(step); return; }
      el.animate([{ transform:"none", opacity:1 },{ opacity:1, offset:0.5 },{ transform:"translate(-26px,"+Math.round(innerHeight*0.22)+"px) rotate(-9deg)", opacity:0 }],{ duration:V.drop, easing:"cubic-bezier(.45,0,.9,.55)", fill:"both" }).finished.then(ok,ok); };
    pose(n); requestAnimationFrame(step); });
}
/** まだ返事をしていない: 端末の問いへ目を向ける */
function tkNudge(){
  const a=document.querySelector("#club .tk-ask"), st=document.querySelector("#club .tk-st"); sndUi("tap"); if(!a)return;
  a.scrollIntoView({ block:"nearest", behavior:itlOff()?"auto":"smooth" }); if(itlOff())return;
  st.animate([0,-4,4,-2,0].map(x=>({ transform:"translateX("+x+"px)" })),{ duration:260 });
  a.querySelectorAll(".btn").forEach((b,i)=>b.animate([{ transform:"none" },{ transform:"translateX(6px)" },{ transform:"none" }],{ duration:320, delay:180+i*90, easing:"ease-out" }));
}
/** 返事をした。enter … 大会に出る / out … 見送る / rest … 空いた枠を休む */
function tkAnswer(v){
  const S=CL.S; if(TK.on||!(v==="rest"?tkRest():tkAsk()))return;
  const q=tkSay(v==="rest"?"restAsk":"cupAsk"), act=()=>{
    let msg=null;
    if(v==="enter")enterCup(S,CL.fx.comp); else if(v==="out")declineCup(S,CL.fx.comp); else if(!(msg=skipSlot(S,CL.W)))return;
    const fx=S.termOver?null:nextFixture(S,CL.W);
    CL.tkDone=fx&&{ key:tkKey(S), q, a:TK_A[v], rx:secSay(S,v==="enter"?"cupIn":v==="out"?"cupOut":fx.ask||fx.missed?"restCup":"restOk",tkVars(fx)), who:secOf(S).name };
    persist(S); showClub(true); if(msg&&msg.length>1)infoBar(msg.slice(1));   // 周の変わり目の知らせ(昇格など)だけ帯に出す
  };
  const run=()=>{ if(itlOff()||!tkNow()){ act(); return; } tkRun(()=>tkSwap(v,act)); };
  if(CL.nxSpin)CL.nxSpin(run); else run();
}
/** 机のチケットを差し替える: 古い1枚を引き抜いて、新しい1枚を差し込む */
async function tkSwap(v,act){
  const T=TUNING.view.tk, old=tkClone(tkNow()); tkNow().style.opacity=0;
  if(v==="enter"){   // 受付の印を押してから渡す
    const s=document.createElement("b"); s.className="tk-stamp"; s.textContent="ENTRY"; old.appendChild(s); sndStamp();
    await tkAnim(s,[{ transform:"rotate(-11deg) scale(1.9)", opacity:0, easing:"cubic-bezier(.6,0,.9,.4)" },{ offset:0.4, transform:"rotate(-11deg) scale(.96)", opacity:1 },{ offset:0.55, transform:"rotate(-11deg) scale(1)", opacity:1 },{ transform:"rotate(-11deg) scale(1)", opacity:1 }],T.stamp);
  }
  act(); const t=tkNow(); if(!t)return;
  document.getElementById("club").appendChild(old); t.style.opacity=0; sndPaper(T.swap*0.45/1000,0);
  const nw=tkClone(t), W=innerWidth; nw.after(old);
  await Promise.all([
    tkAnim(old,[{ offset:0, transform:"none", easing:"ease-out" },{ offset:0.12, transform:"translate(6px,4px) rotate(1deg)", easing:"cubic-bezier(.5,0,.9,.6)" },{ offset:0.55, transform:"translate("+-W*1.2+"px,-190px) rotate(-18deg)" },{ offset:1, transform:"translate("+-W*1.2+"px,-190px) rotate(-18deg)" }],T.swap),
    tkAnim(nw,[{ offset:0, transform:"translate("+W*1.15+"px,-30px) rotate(9deg)" },{ offset:0.32, transform:"translate("+W*1.15+"px,-30px) rotate(9deg)", easing:"cubic-bezier(.15,.65,.3,1)" },{ offset:0.82, transform:"translate(-5px,1px) rotate(-.8deg)", easing:"ease-out" },{ offset:1, transform:"none" }],T.swap) ]);
}
