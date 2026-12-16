/* =========================================================================
   wcc_f — クラブハウス(試合の外の画面)。中身の計算は club.js / grow.js、ここは見せるだけ。
   流れ: チーム練習 → コミュニケーション(最大3回)→ 試合 → 結果を反映して保存 → …
   ========================================================================= */

/**
 * 監督室の状態(→docs/07 §7.9)
 *   tab  … 下のタブ(home / squad / cards / season / club)
 *   flow … 準備の手順を開いているか(null / "prep")。開いている間はタブを出さない
 *   msg=育成で起きたこと / comm=開いている場所 / pick=指名中の選手 / int=練習の強度(0 軽め / 1 普通 / 2 ハード)
 *   cf=コレクションの絞り込み / sel=選んだカード / sqSel=並べ替えで選んだ登録選手 / set=設定を開いている
 */
const CL={ alert:"", S:null, W:null, fx:null, store:null, armReset:false, sub:{ club:"club", mgr:"pro" },   // sub … CLUB と MANAGER の中のタブ(→docs/60 U2)
  tab:"home", flow:null,
  msg:[], comm:null, pick:[], int:1,
  cf:"ALL", sel:null, sqSel:null,
  set:false, setMsg:"", copyText:"" };          // set=設定・データを開いている(→settings.js)            // cf=コレクションの絞り込み / sel=選んだカード / sqSel=並べ替えで選んだ登録選手                // msg=育成で起きたこと / comm=開いている場所 / pick=指名中の選手

/** localStorage が使えない環境(プライベートブラウズなど)では、その場かぎりの入れ物で動かす */
function careerStore(){
  try{
    localStorage.setItem("wcc_f.probe","1"); localStorage.removeItem("wcc_f.probe");
    return localStorage;
  }catch(e){
    CL.alert="この端末では保存できません(プライベートブラウズなど)。閉じると進み具合が消えます";
    return memStore();
  }
}
function initCareer(seed){
  CL.store=careerStore();
  let S=loadCareer(CL.store);
  if(S&&S.fromPrev){
    // 最新のセーブが読めず、1つ前の世代から戻した。読めなかった方は退避しておく
    delete S.fromPrev; const raw=rawSave(CL.store); if(raw)backupSave(CL.store,raw);
    CL.alert="最新のセーブを読めなかったので、1試合前のセーブから戻しました(読めなかった方は退避してあります)";
  }
  if(!S){
    // 読めないセーブ(壊れた・新しい版で作られた)は上書きしない。退避してから新しく始める
    const raw=rawSave(CL.store);
    if(raw){
      if(backupSave(CL.store,raw))CL.alert="前のセーブを読めなかったので、消さずに退避しました。MANAGER の「設定・データ」から書き出せます";
      else{ CL.store=memStore(); CL.alert="前のセーブを読めず、退避もできませんでした。前のセーブを守るため、この任期は保存しません"; }
    }
    S=newCareer(seed);
  }
  CL.S=S; CL.W=worldOf(S);
  persist(S);
  // iPhone はしばらく開かないとサイトのデータを消すことがある。消さないよう頼む(断られても動く)
  try{ if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{}); }catch(e){}
  rvHashCheck();
  showClub();
}
/* ---- RIVALS(→docs/49 §49.1): 画面の側 ---- */
/** URL の #rival= で開かれたら、MANAGER の RIVALS に相手を読んでおく */
function rvHashCheck(){
  try{ const h=location.hash||""; if(!/rival=/.test(h))return;
    const R=rvDecode(h); history.replaceState(null,"",location.pathname+location.search);
    if(!CL.S||!CL.S.mgr)return;
    CL.tab="mgr"; CL.sub.mgr="rv"; CL.flow=null; CL.rvIn=R.err?null:R; CL.rvErr=R.err||null; CL.rvTo=true;
  }catch(e){}
}
const rvUrl=code=>location.origin+location.pathname+"#rival="+code;
const rvToday=()=>{ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
function rvQr(url){
  try{ const q=qrcode(0,"M"); q.addData(url); q.make(); return '<img class="rv-qr" src="'+q.createDataURL(4,2)+'" alt="QR">'; }catch(e){ return ''; }
}
const RV_ERR={ ver:"版が違うコードです。送る側と受ける側で、同じ最新版を開いてください", card:"知らないカードが入っています。同じ最新版を開いてください", bad:"コードを読めませんでした", empty:"コードを入れてください" };
function rvHtml(){
  const S=CL.S, Z=S.rv||{ rec:{} }, R=CL.rvIn;
  let h='<section class="card rivals"><h3>RIVALS</h3>';
  h+=CL.rvCode?'<div class="rv-mine">'+rvQr(rvUrl(CL.rvCode))+'<div class="rv-share"><b>'+embEsc(myTeam(S).name)+'</b>'+
      '<button class="btn btn-main" data-act="rvcopy">URL をコピー</button>'+(navigator.share?'<button class="btn btn-sub" data-act="rvshare">送る</button>':'')+
      '<button class="btn btn-sub" data-act="rvmake">作り直す</button></div></div>'
    :'<button class="btn btn-main rv-make" data-act="rvmake">自分のチームコードを作る</button>';
  h+='<div class="rv-in"><input data-f="rvcode" value="'+embEsc((CL.draft&&CL.draft.rvcode)||"")+'" placeholder="相手のコード・URL" autocomplete="off"><button class="btn btn-sub" data-act="rvload">読む</button></div>';
  if(CL.rvErr)h+='<p class="rv-err">'+RV_ERR[CL.rvErr]+'</p>';
  if(R){ const kp=R.kp&&CARDS[R.kp], x=Z.rec[rvKey(R)], tt=R.title&&titleOf(R.title);
    h+='<div class="rv-opp">'+embSvg("rv",R.name,52,{ color:R.color, design:R.emblem, text:R.short })+
      '<div class="rv-o"><b>'+embEsc(R.name)+'</b><small>'+(R.mgr?embEsc(R.mgr)+' 監督':'')+(tt?' ・ '+tt.name:'')+'</small>'+
      '<p><span class="rv-ovr">OVR <i>'+rvOvr(R).toFixed(1)+'</i></span>'+(kp?'<span class="rv-kp">KP '+nameOf(kp)+'</span>':'')+'</p>'+
      (R.past?(()=>{ const y=(Z.past||{})[R.past]; return y?'<p class="rv-rec">'+y.w+'勝 '+y.d+'分 '+y.l+'敗</p>':''; })():x?'<p class="rv-rec">'+x.w+'勝 '+x.d+'分 '+x.l+'敗</p>':'')+'</div></div>'+
      '<div class="rv-go"><button class="btn btn-sub" data-act="rvx">やめる</button><button class="btn btn-main" data-act="rvgo">KICK OFF</button></div>'; }
  // 歴代の自分(→docs/59 §59.5)
  const PS=pastSelves(S);
  if(PS.length)h+='<p class="rv-k">PAST SELVES</p><div class="rv-past">'+PS.map(p=>{ const t=p.c.title&&titleOf(p.c.title), r=p.rec;
    return '<button class="rv-ps'+(r&&r.beat?' beat':'')+(R&&R.past===p.term?' on':'')+'" data-act="rvpast" data-i="'+p.term+'"><i style="background:'+p.R.color+'"></i>'+
      '<b>TERM '+p.term+'</b><span>'+embEsc(p.c.rv.name)+'<small>'+p.c.w+'勝'+p.c.d+'分'+p.c.l+'敗'+(t?' ・ '+t.name:'')+'</small></span>'+
      '<em>'+(r?r.w+'-'+r.d+'-'+r.l:'')+(r&&r.beat?'<u>超えた</u>':'')+'</em></button>'; }).join("")+'</div>';
  const L=Object.values(Z.rec).sort((a,b)=>String(b.last||"").localeCompare(String(a.last||""))).slice(0,8);
  if(L.length)h+='<table class="tbl rv-tbl">'+L.map(x=>'<tr><td><i style="background:'+x.color+'"></i>'+embEsc(x.name)+'</td><td>'+x.w+'-'+x.d+'-'+x.l+'</td></tr>').join("")+'</table>';
  return h+'</section>';
}
/* ---- レジェンドの軌跡(→docs/50): 画面の側 ---- */
const storyDots=(id,S)=>'<span class="st-dots">'+STORY_STEPS.map((_,i)=>'<i class="'+(i<storyStep(S,id)?'on':'')+'"></i>').join("")+'</span>';
const storyCond=i=>STORY_STEPS[i].comps.map(c=>compNm(c)).join(" か ")+" で優勝";
/** 招待(秘書から)。受ける・断る */
function storyInvHtml(){
  const S=CL.S, Z=S.story; if(!Z||!Z.inv||Z.inv.term!==S.term||S.termOver)return "";
  // 主役が自分で話しかける(選手のチャットと同じ形。→docs/50 §50.3)
  const c=CARDS[Z.inv.id], a=artSrc(c,"stand"), i=storyStep(S,c.id);
  return '<section class="sec sec-ev pvoice story-inv"><i class="sec-av pl-av">'+(a?'<img src="'+a+'" alt="">':'')+'</i>'+
    '<div><b class="sec-nm">'+nameOf(c)+'<em class="sec-tag lm">LEGEND</em></b><p>「'+storyInvText(c.id,i>0)+'」</p>'+
    '<div class="sec-ch"><button class="btn ch" data-act="storyyes">迎え入れる</button><button class="btn ch" data-act="storyno">今回は見送る</button></div></div></section>';
}
/** HOME の札: 主役・STEP の印・いまの条件(挑めるときは課題と「挑む」) */
function storyTileHtml(){
  const S=CL.S, id=typeof storyHero==="function"?storyHero(S):null; if(!id||S.termOver)return "";
  const c=CARDS[id], a=artSrc(c,"play")||artSrc(c,"stand"), i=storyStep(S,id), Z=S.story;   // 試合中の絵(棒立ちにしない)
  if(i>=STORY_STEPS.length)return "";
  return '<section class="story-tile'+(Z.ready?' ready':'')+'">'+(a?'<i class="st-pl play"><img src="'+a+'" alt=""></i>':'')+
    '<div class="st-b"><div class="st-top"><i class="st-tag">LEGEND STORY</i>'+storyDots(id,S)+'</div>'+
    '<b>'+nameOf(c)+' <small>STEP '+(i+1)+' ・ '+storyText(id,"label",i)+'</small></b>'+
    '<p class="st-pre">'+storyText(id,"pre",i)+'</p>'+
    (Z.ready?'<p class="st-mis"><em>MISSION</em>'+storyMisText(id,i)+'</p><button class="btn btn-main" data-act="storygo">挑む</button>'
      :'<p class="st-cond"><em>NEXT</em>'+storyCond(i)+'</p>')+'</div></section>';
}
/** MANAGER: 主役の一覧(会っていない選手は伏せる) */
function storyMgrHtml(){
  const S=CL.S, Z=S.story||{ step:{}, done:{} };
  // 会った主役は行で、会っていない主役は小さな升目にまとめる(→docs/51 A1)
  const hs=STORY_HEROES.filter(h=>CARDS[h.id]), met=h=>(Z.step[h.id]||0)>0||Z.hero===h.id||Z.done[h.id];
  const rows=hs.filter(met).map(h=>{ const c=CARDS[h.id], a=artSrc(c,"play")||artSrc(c,"stand");
    return '<div class="st-row'+(Z.done[h.id]?' done':'')+'">'+(a?'<i class="st-pl sm play"><img src="'+a+'" alt=""></i>':'<i class="st-pl sm unk">?</i>')+
      '<div><b>'+nameOf(c)+'</b></div>'+storyDots(h.id,S)+'</div>'; }).join("");
  // 会っていない主役のタイルには、その選手を呼べる監督の称号(→docs/53 §53.9)。もう取った称号は赤
  const got=(S.career||[]).map(c=>c.title), tn=id=>{ const t=TITLES.find(z=>z.id===id); return t?t.name:"?"; };
  const unk=hs.filter(h=>!met(h)).map(h=>{ const c=CARDS[h.id]; return '<div class="st-unk'+(got.includes(h.title)?' got':'')+'"><i class="ttl">'+tn(h.title)+'</i></div>'; }).join("");
  if(!rows&&!got.length)return "";   // 主役に会うか、称号を1つ取るまで出さない(→docs/54 B15)
  return '<section class="card story-mgr"><h3>LEGACY</h3>'+(rows?'<div class="st-list">'+rows+'</div>':'')+(unk?'<p class="st-flv">まだ見ぬ伝説たちは、こんな監督を探している</p><div class="st-grid">'+unk+'</div>':'')+'</section>';
}
/** HOME: 師匠からの申し出(秘書の札。→docs/53 §53.9) */
function mentorInvHtml(){
  const S=CL.S, Z=typeof mtOf==="function"?mtOf(S):null; if(!Z||!Z.inv||S.termOver)return "";
  const M=MENTORS[Z.inv.t], tn=TITLES.find(z=>z.id===Z.inv.t).name, f=mgrArt(M.face,"face");
  return '<section class="sec sec-ev mt-inv">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag mt">MENTOR</em></b>'+
    '<p>監督、「'+tn+'」と呼ばれた方から、お話があるそうです。「君の戦いぶりを見ていた。この任期、わたしの下で学ばないか」とのことです。</p>'+
    '<p class="mt-who">'+(f?'<i class="mt-face"><img src="'+f+'" alt=""></i>':'')+'<span><b>'+M.name+'</b><small>'+tn+'</small></span></p>'+
    '<div class="sec-ch"><button class="btn ch" data-act="mtyes">弟子になる</button><button class="btn ch" data-act="mtno">今はいい</button></div></div></section>';
}
/** HOME: 師匠の札(LESSON の進み) */
function mentorTileHtml(){
  const S=CL.S, t=typeof mtActive==="function"?mtActive(S):null; if(!t||S.termOver)return "";
  const Z=mtOf(S), M=MENTORS[t], tn=TITLES.find(z=>z.id===t).name, f=mgrArt(M.face,"face"), i=Math.min(2,Z.step), L=M.ls[i], x=mentorFacts(S);
  const dots='<span class="st-dots">'+M.ls.map((_,j)=>'<i class="'+(j<Z.step?'on':j===Z.step?'cur':'')+'"></i>').join("")+'</span>';
  const now={ fighter:i===0?'いま '+x.w+'勝':'いま '+Math.round(x.money)+'億', native:'いま '+x.n+'試合・'+x.used+'人', magic:'いま '+x.kpCh+'回・'+Math.round(x.wr*100)+'%',
    tactician:'いま '+x.koWins+'回', factory:'いま '+x.dual+'人', master:'いま '+x.titles+'つ・'+Math.round(x.wr*100)+'%' }[t];
  return '<section class="story-tile mt-tile'+(Z.step>=3?' done':'')+'">'+(f?'<i class="st-pl mt-face"><img src="'+f+'" alt=""></i>':'')+
    '<div class="st-b"><div class="st-top"><i class="st-tag mt">MENTOR ・ '+tn+'</i>'+dots+'</div>'+
    '<b>'+M.name+' <small>LESSON '+(i+1)+' ・ '+L[0]+'</small></b>'+
    '<p class="st-pre">'+(Z.step>=3?'「もう教えることはない。あとは、君の手で掴め」':L[1])+'</p>'+
    (Z.step>=3?'':'<p class="st-cond"><em>NEXT</em>'+L[2]+'('+now+')</p>')+'</div></section>';
}
function storyMatchStart(){
  const S=CL.S, st=storySetup(S); if(!st)return;
  CL.storyNow=st; sceneHide(); hideClub();
  newMatch(Object.assign(st.home,{ cpu:false }),st.away,st.seed,{},{ title:"LEGEND STORY", en:{ name:"LEGEND STORY", round:"STEP "+(st.step+1)+" ・ "+storyText(st.id,"label",st.step) }, story:true, career:false });
  setTimeout(()=>infoBar(["📜 MISSION: "+storyMisText(st.id,st.step)]),600);
}
/** イベントマッチが終わった(main.js の FULL TIME から) */
function storyMatchEnd(M){
  const S=CL.S, st=CL.storyNow; CL.storyNow=null;
  const r=st?storyResult(S,M):null; if(r&&r.ok)storyArticle(S,r,st,M);   // STEP を越えた号の1面(→docs/50 §50.8)
  persist(S); CL.tab="home"; CL.flow=null; showClub();
  if(!r)return;
  const nm=nameOf(CARDS[r.id]);
  setTimeout(()=>infoBar(r.ok?["📜 STEP "+(r.step+1)+" クリア: "+storyText(r.id,"post",r.step)].concat(r.frag?["🧩 固有フラグメント「選手 "+nm+"」を手に入れた"]:[])
    :["📜 MISSION 失敗。もう一度 "+storyCond(r.step)+" で、また挑める"]),300);
}
function rvMatchStart(){
  const S=CL.S, R=CL.rvIn; if(!R)return;
  const home=playerDef(S,{ kind:"friendly", opp:null }), away=rvDef(R), seed=(S.seed^hashStr("rv:"+R.code+":"+Date.now()))>>>0;
  CL.rvNow=R; sceneHide(); hideClub();
  newMatch(home,away,seed,{},{ title:"RIVALS", en:{ name:"RIVALS", round:R.name }, rv:true, career:false });
}
/** 試合が終わった(main.js の FULL TIME から)。戦績を残し、勝てば1日1回フラグメント */
function rvMatchEnd(M){
  const S=CL.S, R=CL.rvNow; CL.rvNow=null; if(!R){ showClub(); return; }
  if(R.past){ const r=pastResult(S,R.past,M.home.score,M.away.score,M.pso); persist(S); CL.rvIn=null;   // 歴代の自分(→docs/59 §59.5)
    CL.tab="mgr"; CL.sub.mgr="rv"; CL.flow=null; CL.rvTo=true; showClub();
    setTimeout(()=>infoBar([r.first?"🏆 TERM "+R.past+" の自分を超えた":r.win?"TERM "+R.past+" の自分に勝利":r.lose?"TERM "+R.past+" の自分に敗戦":"TERM "+R.past+" の自分と引き分け"]),300); return; }
  const r=rvResult(S,R,M.home.score,M.away.score,M.pso,rvToday()); persist(S);
  CL.tab="mgr"; CL.sub.mgr="rv"; CL.flow=null; CL.rvTo=true; showClub();
  setTimeout(()=>infoBar([(r.win?"🏆 RIVALS で "+R.name+" に勝利":r.lose?"RIVALS で "+R.name+" に敗戦":"RIVALS で "+R.name+" と引き分け")]
    .concat(r.frag?["🧩 フラグメント「"+FRAG_NAME[r.frag.slice(0,r.frag.indexOf(":"))]+" "+fragLabel(r.frag)+"」を手に入れた"]:[])),300);
}
/** 保存する。失敗したら秘書が知らせる */
function persist(S){
  const ok=saveCareer(CL.store,S||CL.S);
  if(!ok)CL.alert="保存できませんでした(空き容量やブラウザの設定を確認してください)。MANAGER の「設定・データ」から書き出しておくと安全です";
  return ok;
}
function showClub(keepScroll){
  if(typeof eeBindDrag==="function")eeBindDrag();
  if(typeof bgmPlay==="function")bgmPlay("club");   // 監督室の BGM(→docs/14 第4弾)
  const el=document.getElementById("club"), old=el.querySelector(".cl-main"), y=old?old.scrollTop:0;
  const kb=el.querySelector(".kmod-box"), ky=kb?kb.scrollTop:0, oldM=kb?kb.closest(".kmodal"):null;
  CL.fx=nextFixture(CL.S,CL.W);
  if(CL.S&&CL.S.htNotice){ delete CL.S.htNotice; setTimeout(()=>infoBar(["💬 "+secOf(CL.S).name+"「ハーフタイムの指示は、これからは任期ごとにチーム練習で身につけるそうです。前に覚えた指示はいったんリセットですね。」"]),0); }   // →docs/26 §26.5
  const mo=cabMoveOld(el);
  el.innerHTML=clubHtml();
  el.classList.add("on");
  const cabMv=cabMove(el,mo);
  const main=el.querySelector(".cl-main");
  if(main)main.scrollTop=keepScroll?y:0;
  const kb2=el.querySelector(".kmod-box");
  if(CL.rvTo){ CL.rvTo=false; const t=el.querySelector(".rivals"); if(t)setTimeout(()=>t.scrollIntoView({ block:"start" }),30); }   // RIVALS へ(→docs/49)
  if(kb2){ kb2.scrollTop=keepScroll?ky:0; if(CL.kTo){ const t=kb2.querySelector(CL.kTo); if(t)kb2.scrollTop=t.offsetTop-8; CL.kTo=null; } }
  const pitch=document.getElementById("sqPitch");
  if(pitch)sqBind(pitch);
  k3dBind();                                   // 大きなカード(→docs/14 §14.114)
  holdBind();                                  // 長押しのボタン(→docs/14 §14.124)
  if(el.querySelector(".paper-wrap"))ppBind(el.querySelector(".paper-wrap"));
  // 画面の切り替えに向き(→docs/33 §33.10 GC2): タブは並びの右へ行くと右から、準備の段は進むと右から・戻ると左から入る
  const vk=CL.flow==="prep"&&!CL.S.termOver?["p",CL.S.g.step==="train"?1:CL.strat?4:CL.scout?3:2]:["t",TABS.findIndex(t=>t[0]===CL.tab)+(SUB_KEYS[CL.tab]?SUB_KEYS[CL.tab].indexOf(CL.sub[CL.tab])*0.1:0)];   // 小さなタブも並びの向きに(→docs/60 U6)
  if(main&&!cabMv&&CL._vk&&(CL._vk[0]!==vk[0]?1:CL._vk[1]!==vk[1]))main.classList.add(CL._vk[0]!==vk[0]?(vk[0]==="p"?"sl-r":"sl-l"):vk[1]>CL._vk[1]?"sl-r":"sl-l");   /* タブ → 準備は右から、準備 → タブは左から(→docs/33 §33.15) */
  CL._vk=vk;
  // モーダルは開いたときだけ下から出る(中を操作して描き直すたびには動かさない)
  if(kb2&&!CL._modal)kb2.closest(".kmodal").classList.add("enter");
  CL._modal=!!kb2;
  // 閉じるときは下へ抜ける(開くときの逆。→docs/14 §14.225)。描き直しで消えた古いフロートを一瞬だけ残して動かす
  if(oldM&&!kb2&&document.body.classList.contains("th-wl")&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
    oldM.classList.remove("enter"); oldM.classList.add("leave"); el.appendChild(oldM);
    const done=()=>oldM.remove(); oldM.querySelector(".kmod-box").addEventListener("animationend",done,{ once:true }); setTimeout(done,320);
  }
  if(typeof tutCheck==="function")tutCheck();   // 初めての場面なら秘書が案内する(→docs/36)
  briefCheck();   // 準備の段に入ったら秘書のブリーフィング(→docs/46)
  msBind();       // HOME の試合の帯(→docs/45 §45.16)
  fitMid(); cabFit(); cabWheelBind();
  cuRun(el);      // 数字の数え上げ(→docs/60 U6)
  swipeBind();    // 指でめくる(→docs/60 U8)
}
/* ---- ディスプレイの入れ替わり(→docs/62 §62.13): 斜めの帯は右へ、情報の窓は左へはけて、次の中身が両側から入る ---- */
/** いまの中身の名前: [段, 段の中の場所, 選んでいる帯]。ディスプレイの無い画面は null */
function cabMoveKey(el){
  const m=el.querySelector(".cl-main.cabm"), v=m&&m.querySelector(".cab-disp>.cab-view"); if(!v)return null;
  const r=v.querySelector(".cab-r"), L=r?[...r.querySelectorAll(".tr-opts .to,.tc-pl")]:[];
  const tab=(m.className.match(/tab-(\w+)/)||[])[1];
  return { v, tab, sub:v.classList.contains("talk")?"talk":r?(r.querySelector(".trw")?"trw":r.className):"mu", cur:L.findIndex(b=>b.classList.contains("cur")), n:L.length };
}
const cabMoveOld=el=>{ const k=cabMoveKey(el); if(k){ k.top=k.v.offsetTop; k.h=k.v.offsetHeight; } return k; };
/** 描き直したあとに動きを付ける。段か場所が変わったら true */
function cabMove(el,o){
  const k=cabMoveKey(el); if(!k||!o||matchMedia("(prefers-reduced-motion:reduce)").matches)return false;
  const step=o.tab!==k.tab, sub=o.sub!==k.sub;
  if(!step&&!sub){   // 同じ場所: 選ぶ帯が替わったら、前の帯は戻り、次の帯が飛び出す
    if(o.n===k.n&&o.cur!==k.cur){ const L=k.v.querySelectorAll(".tr-opts .to,.tc-pl"); if(L[k.cur])L[k.cur].classList.add("popi"); if(L[o.cur])L[o.cur].classList.add("popo"); }
    return false; }
  const all=step||o.sub==="talk"||k.sub==="talk"||o.sub==="mu"||k.sub==="mu", g=o.v, c=all?" mva":"";
  if(!o.v.querySelector(".cab-foot")||!k.v.querySelector(".cab-foot")){ g.classList.add("mvf"); k.v.classList.add("mvf"); }
  k.v.className+=" mvi"+c; g.className=g.className.replace(/ mv[ia]\b/g,"")+" mvo"+c;
  g.setAttribute("aria-hidden","true"); g.inert=true; g.style.top=k.v.offsetTop+"px"; g.style.height=o.h+"px";
  g.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));
  k.v.parentNode.appendChild(g); setTimeout(()=>g.remove(),TUNING.view.cabOut); setTimeout(()=>k.v.classList.remove("mvi","mva","mvf"),TUNING.view.cabIn);
  return true;
}
/** CLUB と MANAGER の小さなタブの並び(→docs/60 U2)。めくる順もこれ */
const SUB_KEYS={ club:["club","fac","sp","tro"], mgr:["pro","rec","rv","note","set"] };
/** 下のタブへ移る(押したときと同じ) */
function goTab(v){ CL.cab=null; CL.tab=v; CL.sel=null; CL.sqSel=null; CL.secOpen=false; CL.oppView=null; CL.oppSel=null; CL.brView=null; showClub(); }
/** 左右のはらいで、小さなタブ → 下のタブの順にめくる(→docs/60 U8)。盤面・カード・新聞・試合のパネルなど、はらう操作が決まっている所と横に流せる所は除く */
const swHScroll=t=>{ for(let n=t;n&&n.id!=="club";n=n.parentElement){ if(n.scrollWidth>n.clientWidth+2){ const o=getComputedStyle(n).overflowX; if(o==="auto"||o==="scroll")return true; } } return false; };
function swipeBind(){
  const el=document.getElementById("club"); if(!el||el._sw)return; el._sw=1;
  const W=TUNING.view.swipe; let s=null;
  el.addEventListener("touchstart",e=>{ s=null; const t=e.target;
    if(e.touches.length!==1||CL.flow||el.querySelector(".kmodal")||document.querySelector("#tut.on"))return;
    if(t.closest(".sq-pitch,.sq-bench,.paper-wrap,.nx-row,.cm-board,.cabm,.kmodal,input,textarea,select,.subtabs,.tabbar")||swHScroll(t))return;
    s={ x:e.touches[0].clientX, y:e.touches[0].clientY, t:Date.now() }; },{ passive:true });
  el.addEventListener("touchend",e=>{ if(!s)return; const c=e.changedTouches[0], dx=c.clientX-s.x, dy=c.clientY-s.y, dt=Date.now()-s.t; s=null;
    if(dt>W.ms||Math.abs(dx)<W.dx||Math.abs(dx)<Math.abs(dy)*W.ratio)return;
    swipeTab(dx<0?1:-1); },{ passive:true });
}
function swipeTab(d){
  const sub=SUB_KEYS[CL.tab];
  if(sub){ const i=sub.indexOf(CL.sub[CL.tab])+d; if(i>=0&&i<sub.length){ CL.sub[CL.tab]=sub[i]; CL.set=sub[i]==="set"; showClub(); return; } }
  const j=TABS.findIndex(t=>t[0]===CL.tab)+d; if(j<0||j>=TABS.length)return;
  const v=TABS[j][0]; if(SUB_KEYS[v])CL.sub[v]=SUB_KEYS[v][d>0?0:SUB_KEYS[v].length-1];
  CL.set=CL.sub.mgr==="set"&&v==="mgr"; goTab(v);
}
/** 盤面の画面の中段(→docs/14 §14.223)。上段と盤面のあいだが空くほど、レーダーを大きく(mb1)・タグを中段に並べる(mb2)。はみ出す段はつけない */
function fitMid(){
  const m=document.querySelector("#club .cl-main.tab-squad:not(.cabm),#club .cl-main.prep:not(.cabm)"); if(!m)return;
  const p=m.querySelector(".sq-pitch"); if(p){ p.style.height=""; p.style.aspectRatio=""; }   // のばした盤面は測り直す前に戻す
  m.classList.remove("mb1","mb2"); const over=()=>m.scrollHeight>m.clientHeight+1;
  if(over())return;
  for(const c of ["mb1","mb2"]){ m.classList.add(c); if(over()){ m.classList.remove(c); break; } }
  // まだ空いていれば、盤面を縦にのばして埋める(→docs/60 U5)。のびるのは元の高さの TUNING.view.fitPitch まで
  if(!p)return;
  const box=[...m.children].find(c=>c.contains(p))||p;   // 下の端にそろえる余白(margin-top:auto)をいったん外し、上へ寄る分を空きとして測る
  const t0=box.getBoundingClientRect().top; box.style.setProperty("margin-top","0px","important");
  const gap=t0-box.getBoundingClientRect().top; box.style.removeProperty("margin-top");
  if(gap<8)return;
  const h=p.offsetHeight, add=Math.min(gap-4,h*TUNING.view.fitPitch);
  if(add>4){ p.style.aspectRatio="auto"; p.style.height=(h+add).toFixed(0)+"px"; if(over()){ p.style.height=""; p.style.aspectRatio=""; } }
}
window.addEventListener("resize",()=>fitMid());
function hideClub(){ document.getElementById("club").classList.remove("on"); CL._vk=null; }   // 試合から戻ったときは向きの動きを付けない

const clubName=id=>id==="me"?myTeam(CL.S).name:teamNameOf(TEAMS[id]);
const clubShort=id=>id==="me"?myTeam(CL.S).short:TEAMS[id].short;
const stars=n=>"★".repeat(n)+"☆".repeat(5-n);
/** ★の並び。兆し(sign)のときは5つめの★がその色で点滅する(個人 = 黄・特殊 = 青。→docs/14 §14.202) */
const starsSg=(n,sign,kind)=>n>=5?'<i class="aw5 '+kind+'">★★★★★</i>':sign&&n===4?"★★★★"+'<i class="sg5 '+kind+'">★</i>':stars(n);   // ★5 は5つとも光る(§14.203)
const gradeTag=g=>g==="-"?"":'<b class="gr gr'+g+'">'+g+'</b>';
const cname=id=>nameOf(CARDS[id]);
/** 国籍と動物(→docs/08 §8.6)。例: イタリア ・ 🦈鮫(海) */
const natTxt=c=>NAT_NAME[c.nat]||c.nat||"";
const aniTxt=c=>{ const a=ANIMALS[c.ani]; return a?ANI_ICON[c.ani]+a.name+"("+ANI_GROUP[a.g]+")":""; };
const BONUS_LABEL={ nat:"同じ国籍", club:"同じクラブ", ani:"同じ動物" };

/* ---- 育成の札 ---- */

/** 疲労の電池(3目盛り・横向き)。満タン緑 → 1つ減って黄 → 2つ減って赤 → 空で灰(→docs/14 §14.81) */
const batteryHtml=(g,to)=>{
  // to … 見通しのあとの残り。休憩でふえる目盛りは点滅(色はあとの段)、練習で減る目盛りは赤く点滅(→docs/14 §14.84・§14.87)
  const n=batteryOf(g), m=to!=null?to:n;
  if(m<n)return '<i class="bat b'+m+' bdrop" title="疲労">'+[0,1,2].map(k=>'<u class="'+(k<m?'on':k<n?'dn':'')+'"></u>').join("")+'</i>';
  return '<i class="bat b'+m+(m>n?' brec':'')+'" title="疲労">'+[0,1,2].map(k=>'<u class="'+(k<n?'on':k<m?'on up':'')+'"></u>').join("")+'</i>'; };
/** 開く ▽ / 閉じる ▲(字で説明しない。→docs/14 §14.107)。open … いま開いているか */
const foldBtn=(act,open,label)=>'<button class="fold'+(open?' up':'')+'" data-act="'+act+'" aria-label="'+(label||(open?'閉じる':'開く'))+'"></button>';
/** 閉じる □×(浮いている窓・カードの右上。→docs/14 §14.107) */
const xBtn=act=>'<button class="xb" data-act="'+act+'" aria-label="閉じる">×</button>';
/** 話がある印(前は「！」。分かりにくいので吹き出しの形に。→docs/14 §14.78) */
const BUB='<svg class="bub" viewBox="0 0 16 16" aria-label="話がある"><path d="M2.5 2.5h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H7.2l-3.2 3v-3H2.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1z"/><g class="dt" fill="#fff" stroke="none"><circle cx="5" cy="6.75" r="1.05"/><circle cx="8" cy="6.75" r="1.05"/><circle cx="11" cy="6.75" r="1.05"/></g></svg>';   // 中に「…」
/**
 * ラウンジの1人目と、盤面のほかの選手との連携の線。線なしは淡い点線、薄線・太線・黄金線は SQUAD と同じ線、
 * 黄金線の兆しは金の点線を重ね、強くなる前兆がある相手は線を光らせる
 */
function loungeLinksSvg(a,ids,L){
  const S=CL.S, P=id=>sqPos(L[id][0],L[id][1],id===S.sq[0]), A=P(a);
  let h='<svg class="sq-links cm-links" viewBox="0 0 100 100" preserveAspectRatio="none">';
  for(const b of ids){
    if(b===a||!L[b])continue;
    const l=linkOf(S,a,b), B=P(b);
    const ln=cls=>'<line class="'+cls+'" x1="'+A.l.toFixed(2)+'" y1="'+A.t.toFixed(2)+'" x2="'+B.l.toFixed(2)+'" y2="'+B.t.toFixed(2)+'" vector-effect="non-scaling-stroke"/>';
    h+=(linkSign(S,a,b)?ln("lk sgl"):"")+ln("lk l"+l.lv)+(l.gold&&l.lv===2?ln("lk omen"):"");
  }
  return h+'</svg>';
}
/** コミュニケーションの種類ごとの、札の見せ方と問いかけ */
const COMM_UI={
  // 育成度(次の★までの %)は裏の数字なので出さない。フィーリングで感じる程度に(→docs/14 §14.78)。覚醒の兆しだけは見せる
  ind:   { sub:"個人能力", n:1, hint:"1人を選ぶ(吹き出し = ★突破の話がある)" },   // 兆しは5つめの★の点滅で(→docs/14 §14.202)
  meet:  { sub:"特殊能力", n:1, hint:"1人を選ぶ(吹き出し = ★突破の話がある)" },
  // 相性の組は見せない(→docs/08)。1人目を選んだら、その人との今の連携を出す
  lounge:{ sub:"2人の連携", n:2, hint:"2人を選ぶ(気の合う2人ほど連携が深まる)", info:(g,id)=>{ const a=CL.pick[0];
    if(!a||a===id)return ""; const l=linkOf(CL.S,a,id);
    // 動物の印と連携の進み(%)は出さない(→docs/14 §14.78)。いまの線の段だけ
    // 線の名前ではなく、2人の関係の言い方で(→docs/14 §14.88)。信頼(黄金線)は金の文字、黄金線の兆しは「信頼の兆し」
    return l.lv>=3?'<b class="rel-gd">信頼</b>':l.lv===2&&l.gold?'<b class="rel-sg">信頼の兆し</b>':REL_LABEL[l.lv]; } },
  talk:  { sub:"やる気・ケガ", n:1, hint:"1人を選ぶ(落ちている選手ほど大きく戻る。ケガの選手は手当てで治る)" }   // 調子は札の右下のタグで(→docs/14 §14.200)
};
/** 育成で起きたことの帯(手順の上に出す) */
/**
 * インフォバー(→docs/14 §14.41)。画面の右から滑り込み、少し置いて消える。めったに出ない大事な知らせ用
 * (成長グラフの限界突破・黄金期の到来・ハーフタイムの指示を覚えた)。複数あれば少しずつずらして重ねる
 */
const INFO_BAR_RE=/^(🌟|👑|📋|🏷)/;
function infoBar(lines){
  if(!lines||!lines.length)return;
  let box=document.getElementById("infoBars");
  if(!box){ box=document.createElement("div"); box.id="infoBars"; document.body.appendChild(box); }
  lines.forEach((t,i)=>{
    const el=document.createElement("div");
    const kind=/個人能力 ★/.test(t)?["is","★ UP"]:/特殊能力 ★/.test(t)?["ss","★ UP"]:/覚醒/.test(t)?["aw","AWAKEN"]:/^🏷/.test(t)?["tag","TAG"]:/^(👑|🏆)|称号/.test(t)?["title",/^🏆/.test(t)?"TROPHY":"TITLE"]:/ミッション達成/.test(t)&&CL.S&&CL.S.biz&&CL.S.biz.sp?["sp","MISSION"]:["info","INFO"];   /* 報酬の帯(→docs/33 §33.12) */ el.className="ibar band "+kind[0];
    const m=/^(\p{Extended_Pictographic}\uFE0F?)\s*/u.exec(t);
    el.innerHTML='<i>'+kind[1]+'</i><span>'+(m?t.slice(m[0].length):t)+'</span>';
    if(kind[0]==="sp")el.style.setProperty("--spc",spColors(CL.S.biz.sp)[0]);   // ミッション達成の帯は会社の色(→docs/35)
    el.style.animationDelay=(i*0.45)+"s";
    box.appendChild(el);
    setTimeout(()=>el.remove(),4200+i*450);
  });
  if(typeof sndUi==="function")sndUi("ok");
}
function msgHtml(only){
  const m=only?CL.msg.filter(x=>only.test(x)):CL.msg;   // only … この型の行だけ出す(コミュニケーションの上は大事な知らせだけ。→docs/14 §14.40)
  return m.length?'<div class="msgs">'+m.map(x=>'<span>'+x+'</span>').join("")+'</div>':"";
}
/**
 * 練習の効果の見通し(→docs/14 §14.30)。セーブの写しで練習を1回行い、今との差を返す(本物は変えない)。
 * 返り値 { graph:練習後の成長グラフ, gold, pl:{ id:{ ind:個人の進みの増え(0〜1), sp:特殊の進みの増え } } }
 */
function trainPreview(S,i,lv){
  const T=JSON.parse(JSON.stringify(S)), out={ graph:null, gold:null, pl:{} };
  doTraining(T,i,lv);
  out.graph=T.g.graph; out.gold=T.g.gold;
  for(const id in S.g.pl){ const a=S.g.pl[id], b=T.g.pl[id]; if(!b)continue;
    const di=(b.is>a.is?1:0)+indProgress(b)-indProgress(a), ds=(b.ss>a.ss?1:0)+spProgress(b)-spProgress(a);
    out.pl[id]={ ind:Math.max(0,di), sp:Math.max(0,ds) }; }
  return out;
}
/* ---- 秘書のブリーフィング(準備の4段。→docs/46) ----
   段に入ると、上の帯のすぐ下に秘書の顔と1〜2行の吹き出しが下りてきて、4秒ほどで消える。勧めたものはボタンに金の三角の印 */
const BR_AX={ O:"攻撃", D:"守備", R:"技術", C:"スタミナ", S:"スピード", P:"パワー" };
const BR_MAB={ O:"duel", D:"setpiece", S:"dfc", R:"counter", P:"saving", C:"spurt" };   // 相手のいちばんの強み → 合うチームスタイル
const briefStep=S=>S.g.step==="train"?1:CL.strat?4:CL.scout?3:2;
/** いまの段の言葉と印。{ t:言葉, rec:{ rest | train:候補の番号 | comm:種類 | mab:スタイル } } */
function briefOf(S){
  if(!S||!S.g||CL.flow!=="prep")return null;
  const st=briefStep(S), nm=id=>CARDS[id]?nameOf(CARDS[id]):"", xi=S.sq.slice(0,11).filter(id=>S.g.pl[id]);
  if(st===1){
    const tired=xi.filter(id=>(S.g.pl[id].fat||0)>=TUNING.grow.int.tiredSign).length;
    if(tired>=4)return { t:"疲れがたまっている選手が "+tired+" 人います。今回は休養も考えてみてください。", rec:{ rest:true } };
    // 前の試合の課題から、いま候補にある練習だけを勧める(候補にない練習は言わない)
    const r=S.mrep, opts=trainOptions(S), has=p=>opts.findIndex(o=>o.sp<0&&!o.ev&&o.param===p);
    const SAY={ off:"前の試合は、シュートが枠に飛びませんでした。攻撃練習がよさそうです。", def:"前の試合は、相手にシュートを多く打たれました。守備練習で備えましょう。", tec:"前の試合は、ボールを持てる時間が短かったです。パス練習がよさそうです。" };
    for(const { p } of matchIssues(r))if(has(p)>=0)return { t:SAY[p], rec:{ train:has(p) } };
    return { t:r?"前の試合の流れはよかったです。伸ばしたい軸を選びましょう。":"まずは、伸ばしたい軸の練習を選びましょう。", rec:{} };
  }
  if(st===2){
    const hurt=xi.find(id=>S.g.pl[id].mot===0);
    if(hurt)return { t:nm(hurt)+"さんがケガをしています。メディカルで手当てをしてあげてください。", rec:{ comm:"talk" } };
    for(const k of ["ind","meet","lounge","talk"]){ const id=Object.keys(S.g.pl).find(x=>commSign(S,x,k)); if(id)return { t:nm(id)+"さんの様子が気になります。"+COMM_LABEL[k]+"で声をかけてみては。", rec:{ comm:k } }; }
    return { t:"今日はラウンジで、選手同士の連携を深めるのはどうでしょう。", rec:{ comm:"lounge" } };
  }
  const T=CL.fx&&TEAMS[CL.fx.opp]; if(!T)return null;
  const ax=vsAxes(T,false), top=RADAR_AX.slice().sort((a,b)=>ax[b]-ax[a])[0];
  if(st===3){ const kp=T.kp&&CARDS[T.kp], ks=kp?styleOfCard(kp):null, pers=(TUNING.coach.pers[persOfClub(T.id)]||{}).name;
    return { t:(kp?"要注意は KP の "+nameOf(kp)+(ks?"("+ks.name+")":"")+"。":"")+"相手の強みは"+BR_AX[top]+"です。"+(pers?"相手監督は"+pers+"型です。":""), rec:{} }; }
  const m=MAB.find(x=>x.id===BR_MAB[top]);
  return { t:"相手の強みは"+BR_AX[top]+"です。チームスタイルは「"+m.name+"」が合いそうです。", rec:{ mab:m.id } };
}
/** 準備の段に入ったとき(描き終わりから)。同じ試合の準備の中では、1つの段で自動に出すのは1回。練習の段は先に結果の行を知らせの帯で流す */
function briefCheck(){
  const S=CL.S;
  if(CL.flow!=="prep"||!S||S.termOver)return;
  const st=briefStep(S);
  if(st===1&&CL.msg&&CL.msg.length){ const L=CL.msg.slice(); CL.msg=[]; infoBar(L); }   // 練習の段は前の試合の結果の行を知らせの帯で流す(アドバイスは段の上に常にある)
}
/** ② コミュニケーション */
/* ---- コミュニケーションのチャット(→docs/07 §7.14)。画面の下に重なる層で、選手(左)・秘書(紫)・監督(右・赤)が LINE 風の吹き出しで話す(→docs/58 §58.11) ---- */
const chatFace=id=>{ const c=CARDS[id], src=c&&typeof artSrc==="function"?artSrc(c,"stand"):null;
  return '<i class="cf pl">'+(src?'<img src="'+src+'" alt="">':'<b>'+(c?c.no:"")+'</b>')+'</i>'; };
const chatPl=(id,t,first)=>'<div class="cm pl'+(first?' first':'')+'">'+(first?chatFace(id):'<i class="cf sp"></i>')+'<div>'+(first?'<small>'+cname(id)+'</small>':'')+'<p>'+t+'</p></div></div>';
const chatSec=(t,first)=>'<div class="cm csec'+(first?' first':'')+'">'+(first?'<i class="cf pl se">'+(secArt(secOf(CL.S).id,"full")?'<img src="'+secArt(secOf(CL.S).id,"full")+'" alt="">':'')+'</i>':'<i class="cf sp"></i>')+'<div>'+(first?'<small>'+secOf(CL.S).name+'</small>':'')+'<p>'+t+'</p></div></div>';
const chatMe=t=>{ const f=CL.S&&CL.S.mgr?mgrArt(CL.S.mgr.av,"full"):null; return '<div class="cm me"><p>'+t+'</p>'+(f?'<i class="cf pl mg"><img src="'+f+'" alt=""></i>':'')+'</div>'; };
/** 結果の行をチャットに: 出すのは話した言葉だけ(秘書のフォロー)。★・経験・調子の報告は出さない(→docs/58 §58.11)。cont … 直前も秘書なら顔を続けて出さない */
const chatLines=(ls,cont)=>ls.map(t=>(/^💬 秘書のフォロー: [^「]*「(.+)」/.exec(t)||[])[1]).filter(Boolean).map((t,i)=>chatSec(t,i===0&&!cont)).join("");
/** 聞いていた人数に合わせて、監督が返し、3人そろうと(失敗のあとは2人から)秘書も添える(→docs/58 §58.11) */
function nearReply(S,K){
  const n=(K.near||[]).length; if(!n)return "";
  const L=K.fail?MGR_NEAR.fail:MGR_NEAR[Math.min(n,3)], j=hashStr("nr:"+K.who[0]+":"+S.played)%L.length;
  const t=L[j].replace("{a}",cname(K.near[0][0])).replace("{b}",n>1?cname(K.near[1][0]):"");
  const sec=K.fail?(n>=2?secSay(S,"nearCare"):""):(n>=3?secSay(S,"nearMany"):"");
  return chatMe(t)+(sec?chatSec(sec,true):"");
}
/** ミーティングを周りで聞いていた選手のひと言 [[id, 言葉]] */
function nearSays(id,r){
  if(!r||!r.near||!r.near.length)return [];
  const used={};
  return r.near.map((x,i)=>{ const k=(r.down||[]).includes(x)?"lo":(r.up||[]).includes(x)?"hi":r.res===2?"care":"ok", L=NEAR_SAY[k];
    let j=hashStr("ns:"+id+":"+x+":"+(CL.S?CL.S.played:0))%L.length; while(used[k+j]&&Object.keys(used).length<L.length)j=(j+1)%L.length; used[k+j]=1;
    return [x,"「"+L[j]+"」"]; });
}
/** いま開いているやりとり(選手を選んだら)と、答えたあとの結果 */
function commChatHtml(){
  const S=CL.S, U=COMM_UI[CL.comm];
  if(CL.chat){
    const K=CL.chat;
    const PR=S.g.prop&&S.g.prop.id===K.who[0]?S.g.prop:null;   // 選手からの提案(→docs/23 §23.2 の 5)
    return '<div class="chat-sheet"><div class="ch-head"><b>'+K.title+'</b>'+(PR||commLeft(S)?'':'<button class="ch-x" data-act="chatok" aria-label="閉じる">×</button>')+'</div><div class="ch-log">'+
      K.who.map((x,i)=>chatPl(x,"「"+voiceOf(S,x)+"」",true)).join("")+chatMe(K.said)+
      (K.react?chatPl(K.who[0],K.react,true):"")+(K.near||[]).map(n=>chatPl(n[0],n[1],true)).join("")+(nr=>nr+chatLines(K.lines,/cm csec/.test(nr)))(nearReply(S,K))+
      (!PR&&!commLeft(S)?chatSec(secSay(S,"toScout",{ o:CL.fx?teamNameOf(TEAMS[CL.fx.opp]):"相手" }),true):'')+   // 回数を使い切ったら秘書が視察へ誘う
      (PR?chatPl(PR.id,"「監督、自分はこんな選手になりたいんです。どの道がいいと思いますか？」",true)+
        chatSec(secSay(S,"chProp",{ n:cname(PR.id) }),true):'')+
      '</div><div class="ch-acts">'+(PR?PR.opts.map((k,i)=>'<button class="cr prop" data-act="propick" data-i="'+i+'"><b>'+(i===0?'◎ ':'')+TAGS[k].name+'</b><small>'+TAGS[k].desc.replace(/^特性/,"")+'</small></button>').join("")+
          '<button class="cr" data-act="propick" data-i="-1">付けない</button>'
      :commLeft(S)?'<button class="cr ok" data-act="chatok">OK</button>'
        :'<button class="cr ko" data-act="chatgo">視察へ向かおう</button>')+'</div></div>';
  }
  if(!U||CL.pick.length!==U.n)return "";
  const id=CL.pick[0], who=CL.pick.slice();
  // 信頼度は注記で見せず、選手の言葉の距離感で伝える(→docs/14 §14.109)
  let log=who.map(x=>chatPl(x,"「"+voiceOf(S,x,CL.comm)+trustSay(S,x)+"」",true)).join(""), acts="";
  if(CL.comm==="lounge"){
    const f=loungeInfo(S,who[0],who[1]), bo=linkBonusOf(who[0],who[1]);
    log+=chatSec(secSay(S,"chLink",{ a:cname(who[0]), b:cname(who[1]), l:REL_LABEL[f.lv]+(f.gold?"(信頼の兆し)":"") }),true)+
      chatSec(f.hint+"。",false);   // 動物・国籍・相性の手がかりは出さない(→docs/14 §14.78)
    acts=f.choices.map((t,i)=>'<button class="cr" data-act="lounge" data-i="'+i+'">'+t+'</button>').join("");
  }else if(CL.comm==="meet"){
    const f=meetInfo(S,id);
    // 育成の様子を秘書の言葉で(★の数・性格の名前は出さない。性格は選手の話し方から。→docs/14 §14.108)
    log+=chatSec(growLine(S,id,"meet"),true);
    if(f.ready)acts=meetOpts(S,id).map(o=>'<button class="cr" data-act="meet" data-i="'+o.i+'">'+o.t+'</button>').join("");
    else acts='<button class="cr" data-act="meet" data-i="0">戦術の話をする</button>';
  }else if(CL.comm==="ind"){
    const p=S.g.pl[id];
    log+=chatSec(growLine(S,id,"ind"),true);   // 育成の様子を秘書の言葉で(→docs/14 §14.108)
    // ★突破の3択は練習メニュー(→docs/14 §14.201)
    acts=indReady(S,id)?indOpts(S,id).map(o=>'<button class="cr" data-act="ind" data-k="'+o.k+'">'+o.t+'</button>').join("")
      :'<button class="cr" data-act="ind">個別に指導する</button>';
  }else{
    const p=S.g.pl[id];
    log+=chatSec(growLine(S,id,"talk"),true);   // 調子と疲れを秘書の言葉で(→docs/14 §14.108)
    // 悩みのある選手は、打ち明けてくれる。言い方を3つから選ぶ(→docs/39 C)
    const co=consultOpts(S,id);
    if(co.length){ log+=chatMe(mgrSay(S,"talk",0,id))+chatPl(id,"「"+consultConfess(S,id)+"」",true);
      acts=co.map(o=>'<button class="cr" data-act="consult" data-i="'+o.i+'">'+o.t+'</button>').join(""); }
    else acts='<button class="cr" data-act="talk">'+(p.mot===0?'ケガを手当てする':'ケアする')+'</button>';
  }
  return '<div class="chat-sheet"><div class="ch-head"><b>'+COMM_LABEL[CL.comm]+'</b><small>'+who.map(cname).join(" ・ ")+'</small>'+
    '<button class="ch-x" data-act="chatx">×</button></div><div class="ch-log">'+log+'</div><div class="ch-acts">'+acts+'</div></div>';
}
/** 答えたあと: 結果をチャットに残す(OK で閉じる)。react は選手の返事(reactOf の「」の中) */
function chatResult(kind,who,said,r,react){
  CL.chat={ title:COMM_LABEL[kind], who, said, lines:r.lines||[], react:react?react.replace(/^[^「]*/,""):"", near:nearSays(who[0],r), fail:r.res===2 };
  CL.pick=[];
}
/** 個別指導の種類ごとの施設(→docs/14 §14.92)。見出しに施設のレベルを出す */
const COMM_FAC={ ind:"train", meet:"tact", lounge:"lounge", talk:"med" };
const commFacHtml=(S,k)=>{ const f=COMM_FAC[k], lv=S.biz&&f?S.biz.fac[f]||0:null;
  return lv==null?'':'<i class="flv'+(lv>0?' up':'')+'" title="'+FAC_INFO[f].name+'">Lv'+lv+'</i>'; };
/**
 * 準備の手順(全画面)。上に「×」と手順の印、下に次へ進むボタン。
 * 筐体の1クレジットと同じく、練習 → コミュニケーション → 試合 の順にしか進まない
 */
function prepHtml(){
  const S=CL.S, fx=CL.fx, st=S.g.step, comp=COMPS[fx.comp];
  // 準備は4段: チーム練習 → コミュニケーション → 視察(相手の SQUAD。→docs/18)→ 戦略方針 → キックオフ(→docs/14)
  const no=st==="train"?1:CL.strat?4:CL.scout?3:2;
  // 段が変わった最初の描画だけ、ディスプレイの中身を横から送る(進むなら右から、戻るなら左から)
  const sw=CL.cabStep&&CL.cabStep!==no?(no>CL.cabStep?' stepin':' stepback'):''; CL.cabStep=no;
  if(st==="train")return '<div class="cl-main prep cabm cpaper tab-train'+sw+'">'+trainCabHtml()+'</div>';   // 筐体の画面(→docs/61 §61.4)
  if(!CL.scout&&!CL.strat)return '<div class="cl-main prep cabm cpaper tab-comm'+sw+'">'+commCabHtml()+'</div>';   // 筐体の画面(→docs/61 §61.5)
  if(CL.scout){ const h=scoutCabHtml(), at=h.indexOf('<div id="cpad">');
    const rep=CL.scoutRep?'<div class="cab-rep"><header><b>SCOUTING REPORT</b><button class="km-x" data-act="screpclose" aria-label="閉じる">×</button></header><div class="cr-body">'+scoutRepModalHtml(true)+'</div></div>':'';
    return '<div class="cl-main prep cabm cpaper tab-scout'+sw+(CL.scoutRep?' rep-open':'')+'">'+h.slice(0,at)+rep+h.slice(at)+'</div>'+(CL.oppSel?oppCardModalHtml():''); }   // →docs/61 §61.6。レポートは盤面も覆って画面いっぱいに
  if(CL.mu)return '<div class="cl-main prep cabm cpaper tab-mu">'+muCabHtml()+'</div>';
  { const h=tacticsCabHtml(), at=h.indexOf('<div id="cpad">'), fl=tcFloatHtml();
    return '<div class="cl-main prep cabm cpaper tab-strat'+sw+(fl?' rep-open':'')+'">'+h.slice(0,at)+fl+h.slice(at)+'</div>'; }   // →docs/61 §61.7
}
/* ---- SQUAD: 既定の陣形(→docs/07 §7.10) ----
 * 縦のピッチ(自陣が下)に先発11人を置く。ここでの並びと KP が毎試合の初期配置になる。
 * ドラッグで動かす / 2枚タップで入れ替え(控えとも)/ 陣形の選択で一括で並べ直す */
const SQ_FORMS=Object.keys(FORMS);
/** 盤面の座標 h(0=自ゴール…1)・x(0…100) ⇔ ピッチ上の % */
// 縦は折れ線(→docs/60 §60.7。前は docs/14 §14.59 の2本の直線)。キーパーだけ別の目盛り:
//  GK  … 動ける 0.03〜0.15 を盤面の下 10%(ペナルティエリアの線まで)に詰める
//  ほか … いちばん下(0.14)がキーパーの札のすぐ上。縦に3段ある MF を広く。配分は DF 18.5% ・ MF 33%(DMF・CMF・OMF 各 11%)・ FW 18%
const SQ_Y=[[0,96],[0.14,79.5],[0.36,61],[0.68,28],[1,6]], SQ_GK=[[0,97],[0.15,86]];
const sqSeg=(Y,v,k)=>{ for(let i=1;i<Y.length;i++){ const p=Y[i-1], q=Y[i]; if(k===0?v<=q[0]:v>=q[1])return [p,q]; } return Y.slice(-2); };
const sqT=(h,gk)=>{ const [p,q]=sqSeg(gk?SQ_GK:SQ_Y,h,0); return p[1]+(h-p[0])*(q[1]-p[1])/(q[0]-p[0]); };
const sqH=(t,gk)=>{ const [p,q]=sqSeg(gk?SQ_GK:SQ_Y,t,1); return p[0]+(t-p[1])*(q[0]-p[0])/(q[1]-p[1]); };
const sqPos=(h,x,gk)=>({ l:7+x*0.86, t:sqT(h,gk) });
/**
 * 読み取り面の絵: 芝の縞・白線・FW/MF/DF/GK の字(準備・SQUAD・試合で同じ1枚。→docs/62 §62.11)。単位は盤面の高さ = 100。
 * 帯の境目はポジションの判定、ペナルティエリアは反則の判定と同じ値。縞は帯の境目で必ず切り替える
 */
function pitchPrintHtml(){
  const Z=TUNING.zone, O=TUNING.rule, W=TUNING.play.boardAspect*100, cx=W/2, m=1.8, n=v=>v.toFixed(2);
  const e=[0,sqT(Z.fwH),sqT(Z.dfH),SQ_GK[1][1],100], cut=[3,3,3,1];   // 帯ごとの縞の数
  let k=0, g=''; cut.forEach((c,i)=>{ const h=(e[i+1]-e[i])/c; for(let q=0;q<c;q++)g+='<rect class="g'+(k++%2)+(i%2?'':' dk')+'" x="0" y="'+n(e[i]+h*q)+'" width="'+n(W)+'" height="'+n(h+0.05)+'"/>'; });
  // 実寸の比: ゴールエリアはペナルティエリアの 0.455 の幅・1/3 の奥行き、円の半径は 9.15m
  const hw=(50-bdPos(0,50-O.boxX)[0])/100*W, top=bdPos(O.boxH,0)[1], bot=e[3], r=hw*9.15/20.16, ga=hw*0.455;
  const sp=m+(top-m)*11/16.5, dx=Math.sqrt(Math.max(0,r*r-(top-sp)*(top-sp)));
  const l='<rect x="'+m+'" y="'+m+'" width="'+n(W-2*m)+'" height="'+n(100-2*m)+'"/><path d="M'+m+' 50H'+n(W-m)+
    'M'+n(cx-hw)+' '+m+'V'+n(top)+'H'+n(cx+hw)+'V'+m+'M'+n(cx-ga)+' '+m+'V'+n(m+(top-m)/3)+'H'+n(cx+ga)+'V'+m+
    'M'+n(cx-dx)+' '+n(top)+'A'+n(r)+' '+n(r)+' 0 0 0 '+n(cx+dx)+' '+n(top)+
    'M'+n(cx-hw)+' '+n(100-m)+'V'+n(bot)+'H'+n(cx+hw)+'V'+n(100-m)+'"/><circle cx="'+n(cx)+'" cy="50" r="'+n(r)+'"/>';
  return '<div class="pzp" aria-hidden="true"><svg viewBox="0 0 '+n(W)+' 100" preserveAspectRatio="none">'+g+'<g class="ln">'+l+'</g></svg>'+
    ["FW","MF","DF"].map((t,i)=>'<b style="top:'+n(e[i])+'%">'+t+'</b>').join("")+'<i style="top:'+n(bot-3.5)+'%"><b>GK</b></i></div>';
}
const sqInv=(l,t,gk)=>({ x:(l-7)/0.86, h:sqH(t,gk) });
const APT_MARK=a=>a>=TUNING.apt.own?"◎":a>=TUNING.apt.group?"○":a>=TUNING.apt.near?"△":"×";
/** 位置での役割と適性 */
function sqRole(id,i,h,x){
  const role=i===0?"GK":posAt(h,x), a=aptOf(CARDS[id],role);   // 細かいポジション(→docs/17)
  return { role, a, cls:aptClass(a), mark:APT_MARK(a) };
}
/** カード左上の役割の札(→docs/14 §14.56)。CAP・KP・PK・FK・CK の順に下へ積む。KP は盤面にいるときだけ。キッカーは指名したときだけ */
const ROLE_TAG_ORDER=[["cap","CAP"],["kp","KP"],["pk","PK"],["fk","FK"],["ck","CK"]];
function roleTagsHtml(S,id,on){
  const r=S.roles||{}, t=ROLE_TAG_ORDER.filter(([k])=>k==="kp"?S.kp===id&&on:r[k]===id);
  return t.length?'<span class="rtags">'+t.map(([k,l])=>'<i class="t '+k+'">'+l+'</i>').join("")+'</span>':'';
}
/** 札の下の★の列(→docs/14 §14.50)。kind … "is"(個人・黄)/ "ss"(特殊・青)。★5 は全部をピンク寄りの赤で光らせる */
const starRow=(n,kind,sign)=>'<span class="srow '+kind+(n>=5?' aw':'')+'">'+[0,1,2,3,4].map(k=>'<i'+(k<n?' class="on"':k===4&&sign&&n===4?' class="sg5"':'')+'>★</i>').join("")+'</span>';
/**
 * 盤面の札(SQUAD の作り)。o を渡すとコミュニケーション・チーム練習の盤面用(→docs/14 §14.38):
 *   o = { act:押したときの動き, info:下の段の小さな情報(HTML), hi:光らせる, sign:「！」を付ける, stars:"both"|"is"|"ss"|null }。引っ張りはしない。
 *   ★の列は SQUAD(o なし)では個人と特殊の両方
 */
/** 札の調子の札は英字(小さくても読めるように。→docs/62 §62.8)。並びは MOT_LABEL と同じ(ケガ・絶不調・不調・好調・絶好調) */
const MOT_EN=["HURT","WORST","BAD","GOOD","BEST"];
/** 札の体力のゲージ(試合の札の .stm と同じ。試合の体力は 1 − 疲れ から始まる)。to … 見通しの疲れ(点滅で増減を見せる) */
function stmGaugeHtml(g,to){
  const st=1-(g.fat||0), pc=v=>(Math.max(0,Math.min(1,v))*100).toFixed(1)+"%", cls=v=>v<TUNING.stam.tiredAt?"low":v<0.6?"midv":"";
  let pv=''; if(to!=null&&Math.abs(to-(g.fat||0))>0.0005){ const a=1-to;
    pv=a>st?'<b class="up" style="left:'+pc(st)+';width:'+pc(a-st)+'"></b>':'<b class="dn" style="left:'+pc(a)+';width:'+pc(st-a)+'"></b>'; }
  return '<s class="stm"><em class="'+cls(st)+'" style="width:'+pc(st)+'"></em>'+pv+'</s>';
}
function sqTokenHtml(id,i,on,o){
  const S=CL.S, c=CARDS[id], g=S.g.pl[id], col=cardColor(c);
  let pos="", rl=null;
  if(on){ const l=S.layout[id], p=sqPos(l[0],l[1],i===0); rl=sqRole(id,i,l[0],l[1]);
    pos=' style="left:'+p.l.toFixed(2)+'%;top:'+p.t.toFixed(2)+'%;--cc:'+col+'"'; }
  else pos=' style="--cc:'+col+'"';
  return (o?'<button':'<div')+' class="sqc '+c.pos.toLowerCase()+' r-'+rarCls(c.rar||"B")+(!o&&CL.sqSel===id?' sel':'')+(on?'':' bn')+(S.kp===id&&on?' kp':'')+
    // 疲れているほど暗く(3段。→docs/14 §14.57)
    (g&&g.fat>=TUNING.grow.int.tiredSign?' tired t'+(3-batteryOf(g)):'')+(o?' cmx'+(o.hi?' on':'')+(o.cls?' '+o.cls:'')+(o.sign?' hsg':'')+(g&&g.mot===0?' inj':''):'')+'"'+(o?' data-act="'+(o.act||"pick")+'"':'')+' data-id="'+id+'" data-i="'+i+'"'+pos+'>'+
    // ヘッダは「背番号.ポジション」、本体はカードの数値と選手名(盤面はどの画面も同じ並び。→docs/14 §14.189)
    (rl?'<b class="rl '+rl.cls+'">'+c.no+'.'+rl.role+'</b>':'<b class="rl">'+c.no+'.'+c.pos+'</b>')+
    '<span class="bd"><i class="no">'+Math.round(statTotal(c))+'</i><span class="nm">'+nameOf(c)+'</span></span>'+
    // 調子のタグ(札の右下、電池の右。ケガは赤十字。→docs/14 §14.200)。休養の見通しで調子が上がる選手は、今の色とあとの色で光る(→docs/14 §14.86)
    (g?(()=>{ const to=CL.motTo&&CL.motTo[id], up=to!=null&&to>g.mot;
      return '<em class="mtg m'+g.mot+(up?' mup" style="--m0:var(--mot'+g.mot+');--m1:var(--mot'+to+')':'')+'">'+(g.mot===0?'<u>✚</u>':'')+MOT_EN[g.mot]+'</em>'; })():'')+
    // 星: SQUAD は札の右下に「★1 ★4」と数字で(個人 = 黄・特殊 = 青・★5 はピンク。→docs/14 §14.82)。ほかの盤面は今までどおり札の下に並べる
    (()=>{ if(!g)return '';
      if(!o)return '';   // SQUAD の札には★を出さない(育成は選手の詳細で。覚醒の兆しはタグに。→docs/14 §14.189)
      const m=o.stars; return m?'<span class="stars">'+(m!=="ss"?starRow(g.is,"is",g.q):'')+(m!=="is"?starRow(g.ss,"ss",g.sq):'')+'</span>':''; })()+
    roleTagsHtml(S,id,on)+   // KP・CAP・キッカーは左上に縦に積む(→docs/14 §14.56)
    (g?stmGaugeHtml(g,CL.fatTo&&CL.fatTo[id]):'')+   // 体力は試合の札と同じゲージ(試合はこの長さから始まる。→docs/62 §62.8)。練習・休養の見通しでは、増える・減るぶんが点滅
    // 選手のタグの印(→docs/23 §23.6): CAP・KP の札と同じ形で、反対の右上に(→docs/14 §14.83)
    // 数だけ: 良いタグは種類ごとの色で「+n」、悪いタグは黒で「−n」(→docs/45 §45.2)
    (()=>{ const v=g?playerTagsView(S,id):[];
      // 個人(黄)・特殊(青)の★の数を、タグと同じ斜めの札で「+n」(1〜5)。「覚醒」のトグルで出し入れ(→docs/45 §45.2)
      const aw=!o&&g&&!CL.noStars&&(g.is>0||g.ss>0)?'<span class="aws">'+(g.is>0?'<i class="t aw is">+'+g.is+'</i>':'')+(g.ss>0?'<i class="t aw ss">+'+g.ss+'</i>':'')+'</span>':'';
      if(!v.length&&!aw)return '';
      const fm=v.filter(t=>t.fame), w=v.filter(t=>!t.fame), up=w.filter(t=>t.pol>0).length, dn=w.length-up;
      // 話題のタグ(白。→docs/23 §23.11)も数で: スターなど良いものは「+n」、問題児など悪いものは「−n」(同じ種類のタグが増えても並ぶように。→docs/14 §14.185)
      const fu=fm.filter(t=>!t.bad).length, fd=fm.length-fu;
      // 良いタグは種類ごとに分けて数える(称号 = 金・固有 = 黒に金・コンビ = 銀・ふつう = 赤。→docs/45 §45.2)
      const good=w.filter(t=>t.pol>0), nT=good.filter(t=>t.title).length, nU=good.filter(t=>!t.title&&t.unique).length, nC=good.filter(t=>!t.title&&!t.unique&&t.combo).length, nN=up-nT-nU-nC;
      return '<span class="ptags">'+(nT?'<i class="t ttl">+'+nT+'</i>':'')+(nU?'<i class="t unq">+'+nU+'</i>':'')+(nC?'<i class="t cmb">+'+nC+'</i>':'')+(nN>0?'<i class="t">+'+nN+'</i>':'')+(dn?'<i class="t dn">−'+dn+'</i>':'')+
        (fu?'<i class="t fm">+'+fu+'</i>':'')+(fd?'<i class="t fm bad">−'+fd+'</i>':'')+aw+'</span>'; })()+
    (o?(o.sign?'<em class="sg">'+BUB+'</em>':'')+'<small class="if">'+(o.info||'')+'</small></button>':'</div>');
}
/** 連携の線(薄線・太線・黄金線。黄金線の兆しは点線を重ねる) */
function sqLinksSvg(){
  const S=CL.S, on=S.sq.slice(0,11);
  let h='<svg class="sq-links'+(CL.sqSel?' fx':'')+'" viewBox="0 0 100 100" preserveAspectRatio="none">';
  for(const k of Object.keys(S.g.links)){
    const l=S.g.links[k], p=k.split("|");
    if(l.lv<1||!on.includes(p[0])||!on.includes(p[1]))continue;
    const a=S.layout[p[0]], b=S.layout[p[1]], A=sqPos(a[0],a[1],p[0]===S.sq[0]), B=sqPos(b[0],b[1],p[1]===S.sq[0]);
    const ln=cls=>'<line class="'+cls+'" data-a="'+p[0]+'" data-b="'+p[1]+'" x1="'+A.l.toFixed(2)+'" y1="'+A.t.toFixed(2)+
      '" x2="'+B.l.toFixed(2)+'" y2="'+B.t.toFixed(2)+'" vector-effect="non-scaling-stroke"/>';
    const hi=CL.sqSel===p[0]||CL.sqSel===p[1]?" hi":"";   // 選んだ選手の線だけ濃く(→docs/60 SQUAD)
    h+=ln("lk l"+l.lv+hi)+(l.gold&&l.lv===2?ln("lk omen"+hi):"");
  }
  // 選んだ選手について、次の段が近い相手(線なし・薄線で、経験が soon を超えたもの)を細い点線で(→docs/05 §5.3 見える化)
  for(let i=0;i<on.length;i++)for(let j=i+1;j<on.length;j++){
    const a=on[i], b=on[j], l=linkOf(S,a,b);
    if(CL.sqSel!==a&&CL.sqSel!==b)continue;
    if(l.lv>=2||linkProgress(S,a,b)<TUNING.grow.soon)continue;
    const A=sqPos(S.layout[a][0],S.layout[a][1],a===S.sq[0]), B=sqPos(S.layout[b][0],S.layout[b][1],b===S.sq[0]);
    h+='<line class="lk soon" data-a="'+a+'" data-b="'+b+'" x1="'+A.l.toFixed(2)+'" y1="'+A.t.toFixed(2)+'" x2="'+B.l.toFixed(2)+
      '" y2="'+B.t.toFixed(2)+'" vector-effect="non-scaling-stroke"/>';
  }
  return h+'</svg>';
}
/** 選んでいる選手の板(役割と適性・育成・KP にする) */
/** SQUAD で選んだ選手の詳細(→docs/14 §14.48)。CARDS と同じく画面の中央にフロート。‹ › で登録16人の前後へ */
function sqModalHtml(){
  const S=CL.S, id=CL.sqSel; if(!id||!CARDS[id])return "";
  const i=S.sq.indexOf(id), c=CARDS[id];
  const nav=(d,t)=>{ const j=S.sq[i+d]; return '<button class="km-nav" data-act="sqnav" data-id="'+(j||"")+'"'+(j?'':' disabled')+'>'+t+'</button>'; };
  return '<div class="kmodal" data-act="sqclose"><div class="kmod-box sq-mbox srep-box pr-box" data-act="none">'+
    '<header class="km-head">'+nav(-1,"‹")+'<b>'+c.no+' '+nameOf(c)+'</b><small class="ct">'+(i+1)+' / '+S.sq.length+'</small>'+nav(1,"›")+
      '<button class="km-x" data-act="sqclose" aria-label="閉じる">×</button></header>'+sqDetailHtml()+'</div></div>';
}
/**
 * 選手の詳細を報告書の書式で(→docs/14 §14.186。視察レポートと同じ紙)。
 * 01 カードの基本データ = 元のカードのまま(絵・適性・能力・スキル・KP・キッカー)/ 02 チームでの所見 = 自分のチームにして分かったこと・育ったこと
 * (★・覚醒の兆し・信頼度・調子・疲労・判明した性格と動物・タグ・重なり)。能力の育った分は 01 の数字の横に赤い + で
 */
function sqDetailHtml(){
  const S=CL.S, id=CL.sqSel;
  if(!id)return '';
  const c=CARDS[id], g=S.g.pl[id], i=S.sq.indexOf(id), on=i<11, cc=growCard(S,c);
  const sk=c.skill?SKILLS[c.skill]:null, st=styleOfCard(c), RK=rareOfCard(c), kg=kickGrades(c), se=secOf(S);
  const rl=on?sqRole(id,i,S.layout[id][0],S.layout[id][1]):null;
  const no=n=>'<h4><i>'+n[0]+'</i>'+n[1]+'</h4>';
  // 能力の行(→docs/14 §14.206): 土台はカードの値、伸びは育成と覚醒で上がった分(g.up)。知らせの「+2」とそろう
  const upOf=k=>g?Math.min(g.up[k]||0,STAT_MAX-c[k]):0;
  const stRow=k=>{ const b=c[k], d=upOf(k);
    return '<tr><th>'+STAT_LABEL[k]+'</th><td class="bar"><u style="width:'+(b/STAT_MAX*100).toFixed(0)+'%"></u>'+(d>0.05?'<u class="upb" style="left:'+(b/STAT_MAX*100).toFixed(1)+'%;width:'+(d/STAT_MAX*100).toFixed(1)+'%"></u>':'')+'</td>'+
      '<td class="v">'+b.toFixed(1)+(d>0.05?'<em>+'+d.toFixed(1)+'</em>':'')+'</td></tr>'; };
  const ps=S.persSeen&&S.persSeen[id], an=S.aniSeen&&S.aniSeen[id]&&aniTxt(c);
  return '<article class="srep pr">'+
    '<header class="sr-top"><small>WCC F ・ SQUAD REPORT</small><h2>PLAYER REPORT</h2>'+
      (on?'<i class="sr-stamp pr-role '+c.pos.toLowerCase()+' '+rl.cls+'">'+rl.role+' '+rl.mark+'</i>':'<i class="sr-stamp pr-role">SUB</i>')+'</header>'+
    '<dl class="sr-meta"><dt>選手</dt><dd><b class="pr-no">'+c.no+'</b><b>'+nameOf(c)+'</b></dd>'+
      '<dt>所属・年齢</dt><dd>'+(c.id[0]==="h"&&CL.S&&CL.S.club&&CL.S.club.name?embEsc(CL.S.club.name):clubOfCard(c))+' ・ '+c.age+'歳 ・ '+natTxt(c)+'</dd>'+
      '<dt>カード</dt><dd>'+RAR_TAG[c.rar||"B"]+' '+(c.season||CARD_SEASON)+' ・ '+cardNoOf(c)+' ・ 持っている枚数 '+(S.coll[id]||0)+'</dd></dl>'+
    no(["SPEC","INFORMATION"])+
    '<div class="pr-card"><div class="pr-front">'+cardHtml(id,"s")+'</div><div class="pr-map">'+aptMapSvg(cc)+'<small>'+c.roles.join(" / ")+'</small></div>'+
    '<table class="pr-st">'+STATS.map(stRow).join("")+'<tr class="tot"><th>合計</th><td></td><td class="v">'+Math.round(STATS.reduce((a,k)=>a+c[k],0))+
      (STATS.reduce((a,k)=>a+upOf(k),0)>0.05?'<em>+'+STATS.reduce((a,k)=>a+upOf(k),0).toFixed(1)+'</em>':'')+'</td></tr></table></div>'+
    '<ul class="sr-key pr-key">'+(sk?'<li><i>SKILL</i><b>'+sk.label+'</b><span>'+sk.desc+'</span></li>':'')+
      (st?'<li><i class="kp">KP</i>'+rankChip(myStyleRank(S,st,id))+'<b>'+st.name+'</b><span>'+(st.scope==="team"?"全体":"個人")+'・'+AXIS_ABBR[st.axis]+'</span></li>':'')+   // ランクは KP のすぐ横(→docs/14 §14.187)
      (RK?'<li><i class="rk2">R</i><b>'+(g.ss>=5?RK.name:'？？？')+'</b><span>レア KP</span></li>':'')+
      '<li><i>ROLE</i><b>CAP '+CAP_MARK[capApt(c)]+' ・ PK '+kg.pk+' ・ FK '+kg.fk+' ・ CK '+kg.ck+'</b><span>キャプテン・キッカー</span></li></ul>'+
    no(["STATS","PERFORMANCE"])+
    '<dl class="sr-meta pr-team"><dt>個人</dt><dd><b class="st5">'+starsSg(g.is,g.q,"is")+'</b></dd>'+
      '<dt>特殊</dt><dd><b class="st5">'+starsSg(g.ss,g.sq,"ss")+'</b></dd>'+
      '<dt>信頼度</dt><dd>'+TRUST_LABEL[trustLv(g)]+'</dd>'+
      '<dt>調子・疲労</dt><dd><span class="mot m'+g.mot+'">'+MOT_LABEL[g.mot]+'</span> <span class="fat">'+batteryHtml(g)+'</span></dd>'+
      (ps?'<dt>性格</dt><dd>'+PERS_LABEL[persOf(id)]+'</dd>':'')+(an?'<dt>動物</dt><dd>'+an+'</dd>':'')+
      (dupOf(S,id)?'<dt>重なり</dt><dd>×'+dupOf(S,id)+' ・ 個人練習の経験 +'+Math.round(TUNING.grow.dup.indK*dupOf(S,id)*100)+'%</dd>':'')+'</dl>'+
    playerTagsHtml(id)+
    dossierHtml(S,id,c,no)+
    '<footer class="sr-sign"><div><span>報告者</span><b>'+se.name+'</b><i class="sr-hanko">'+se.name.slice(0,2)+'</i></div></footer>'+
    '<div class="sd-act pr-act">'+(on?(S.kp===id?'<span class="kpnow">KP</span>':'<button data-act="sqkp" data-id="'+id+'">キープレイヤーに指名</button>'):'')+'</div>'+
    '</article>';
}
/** 選手の調書(→docs/34 §34.4): SCOUT'S NOTE(型・強み・スキルから作る人物評)・THIS TERM・HISTORY・PARTNERS */
function dossierHtml(S,id,c,no){
  const g=S.g.pl[id]; if(!g)return '';
  const ty=c.ptype&&PTYPE_NOTE[c.ptype], cc=growCard(S,c), top=STATS.slice().sort((a,b)=>cc[b]-cc[a])[0], sk=c.skill?SKILLS[c.skill]:null;
  const note=(ty||'')+(STRONG_NOTE[top]||'')+(sk?'「'+sk.label+'」の持ち主で、'+sk.desc.replace(/。$/,'')+'。':'');
  const t=(S.tstat||{})[id]||{ ap:0, gl:0, as:0, mvp:0, rs:0, rn:0 };
  const term='<div class="pr-nums"><div><b>'+t.ap+'</b><span>出場</span></div><div><b>'+t.gl+'</b><span>得点</span></div><div><b>'+t.as+'</b><span>アシスト</span></div><div><b>'+(t.rn?(t.rs/t.rn).toFixed(1):'—')+'</b><span>平均の採点</span></div></div>';
  const hist=(g.hist||[]).length?'<ul class="pr-tl">'+g.hist.slice().reverse().map(h=>'<li><b>#'+h[0]+'</b>'+h[1]+'</li>').join("")+'</ul>':'<p class="dim">まだ記録はない</p>';
  const part=Object.keys(S.g.links).map(k=>{ const p=k.split("|"), l=S.g.links[k]; return p.includes(id)&&l.lv>=2?{ o:p[0]===id?p[1]:p[0], lv:l.lv }:null; }).filter(x=>x&&CARDS[x.o]).sort((a,b)=>b.lv-a.lv).slice(0,3);
  const partners=part.length?'<div class="pr-part">'+part.map(x=>'<div class="'+(x.lv>=3?'gold':'')+'">'+cardHtml(x.o,"s")+'<b>'+nameOf(CARDS[x.o])+'</b><small>'+REL_LABEL[x.lv]+'</small></div>').join("")+'</div>':'<p class="dim">まだいない</p>';
  // 通算(→docs/51 §51.12): 出場・得点・アシスト・MVP
  const cr=carOf(S,id)||{ ap:0, gl:0, as:0, mvp:0 };
  const career='<div class="pr-nums"><div><b>'+cr.ap+'</b><span>出場</span></div><div><b>'+cr.gl+'</b><span>得点</span></div><div><b>'+cr.as+'</b><span>アシスト</span></div><div><b>'+(cr.mvp||0)+'</b><span>MVP</span></div></div>';
  return no(["SCOUT","NOTE"])+'<p class="pr-note">'+note+'</p>'+no(["THIS","TERM"])+term+no(["CAREER","RECORD"])+career+no(["GROWTH","HISTORY"])+hist+no(["LINK","PARTNERS"])+partners;
}
/** 型ごとの人物評の書き出し(→docs/34 §34.4) */
const PTYPE_NOTE={ gk_stop:"ゴール前で両手を広げる守護神。シュートへの反応は確かだ。", gk_sweep:"前に出て裏のボールを処理する、守備範囲の広いキーパー。", gk_feed:"足元の技術とキックで攻撃の起点になるキーパー。",
  cb_stop:"前に出て相手を潰す、闘志むき出しのストッパー。", cb_build:"最終ラインから縦パスと持ち上がりで攻撃を組み立てる。", cb_air:"高さと強さで空中戦を制する、ゴール前の番人。", cb_cover:"スピードを生かして最終ラインの裏をカバーする。",
  sb_atk:"サイドを駆け上がり、何度も攻撃に厚みを加える。", sb_def:"持ち場を離れず、相手のウイングを封じる堅実なサイドバック。", sb_in:"中へ入って中盤の数を増やす、頭脳派のサイドバック。",
  dm_anchor:"中盤の底に構え、奪ったボールをすぐに味方へ預ける。", dm_destroy:"ボールへ激しく寄せて奪い取る、中盤の掃除屋。", dm_regista:"低い位置から長短のパスで試合を操る司令塔。",
  cm_b2b:"両方のゴール前を往復する、疲れを知らない心臓。", cm_maker:"散らしと展開で試合のリズムを作る。", cm_runner:"後ろから一気にゴール前へ飛び込む。",
  om_10:"ライン間で受けて前を向く、背番号10の申し子。", om_shadow:"FW の背後から裏とゴール前へ走り込む。", om_creator:"ラストパスで決定機を生み出す。",
  w_drib:"大外に張り、縦への突破で相手を置き去りにする。", w_cutin:"逆サイドから中へ切れ込み、自ら撃つ。", w_cross:"大外から正確なクロスを送り込む。", w_play:"サイドから中へ入り、チャンスを作る。",
  cf_poach:"ゴール前で受けることにこだわる生粋の点取り屋。", cf_target:"前線で体を張ってボールを収め、味方へ落とす。", cf_false9:"中盤まで降りて受け、攻撃をつなぐ。", cf_speed:"スピードで最終ラインの裏を突く。", cf_all:"どこからでも点を取れる万能型のストライカー。" };
const STRONG_NOTE={ off:"ゴール前の決定力は群を抜く。", def:"守備の読みと対人の強さは折り紙つき。", tec:"足元の技術は一級品。", pow:"競り合いでまず負けない。", spd:"スピードは一級品。", sta:"最後まで走り切るスタミナがある。" };
function sqDetailHtmlOld(){
  const S=CL.S, id=CL.sqSel;
  if(!id)return '';
  const c=CARDS[id], g=S.g.pl[id], i=S.sq.indexOf(id), on=i<11, G0=TUNING.grow;
  const sk=c.skill?SKILLS[c.skill]:null, st=styleOfCard(c);
  const rl=on?sqRole(id,i,S.layout[id][0],S.layout[id][1]):null;
  const need=g.is<4?G0.ind.need[g.is]:G0.ind.awake;
  return '<div class="sq-det"><div class="sd-top"><i class="no">'+c.no+'</i><b>'+nameOf(c)+'</b><small>'+c.pos+' ・ '+c.age+'歳</small>'+
      (on?'<span class="rlx '+c.pos.toLowerCase()+' '+rl.cls+'">'+rl.role+' '+rl.mark+'</span>':'<span class="rlx '+c.pos.toLowerCase()+'">SUB</span>')+'</div>'+
    '<div class="sd-row"><span>個人 <b class="st5">'+starsSg(g.is,g.q,"is")+'</b></span>'+   // ★の進み(バー)は裏の数字にした(→docs/14 §14.79)
      '<span>特殊 <b class="st5">'+starsSg(g.ss,g.sq,"ss")+'</b></span>'+
      (g.q||g.sq?'<span class="sgn">覚醒の兆し</span>':'')+
      '<span>信頼度 '+TRUST_LABEL[trustLv(g)]+'</span>'+
      '<span class="mot m'+g.mot+'">'+MOT_LABEL[g.mot]+'</span><span class="fat">'+batteryHtml(g)+'</span></div>'+
    playerTagsHtml(id)+
    cardBackOf(id)+                    // 能力・適性のマップ・スキルはカードの裏で(CARDS のフロートと同じ。→docs/14 §14.14)
    '<div class="sd-act">'+(st?'<span class="sd-rk">'+st.name+' '+rankChip(myStyleRank(S,st,id))+'</span>':'')+(on?(S.kp===id?'<span class="kpnow">KP</span>':'<button data-act="sqkp" data-id="'+id+'">キープレイヤーに指名</button>'):'')+
      '</div>'+
    '</div>';   // 選手のコメントは HOME の選手の声へ(→docs/14 §14.81)
}
/** ハーフタイムの指示の登録(→docs/10 §10.8)。使える指示から3つまで。同じ特殊練習を2回すると覚える */
/* ---- フラグメント(→docs/48) ---- */
const FRAG_NAME={ NAME:"選手", POS:"POS", AGE:"AGE", KP:"KP", SEASON:"SEASON", NAT:"国籍", CLUB:"所属", ERA:"年代", RARE:"レア" };
const fragRange=(v,u)=>/^-/.test(v)?"〜"+v.slice(1)+u:/-$/.test(v)?v.slice(0,-1)+u+"〜":v+u;
function fragLabel(key){
  const [a,v]=fragSplit(key);
  return a==="NAME"?(CARDS[v]?nameOf(CARDS[v]):v):a==="AGE"?fragRange(v,"歳"):a==="ERA"?fragRange(v,"年"):a==="KP"?(STYLES[v]?STYLES[v].name:v):a==="NAT"?(NAT_NAME[v]||v):
    a==="CLUB"?(TEAMS[v]?teamNameOf(TEAMS[v]):v):a==="RARE"?(RARITY[v]?RARITY[v].name:v):v;
}
const fragChip=(key,n,on,act)=>{ const [a,,g]=fragSplit(key);   // グレードは札の色(→docs/51 §51.8)
  return '<button class="frg a-'+a.toLowerCase()+(a!=="RARE"&&a!=="NAME"&&g!=="W"?' g-'+g:'')+(on?' on':'')+'" data-act="'+(act||"frag")+'" data-v="'+key+'"><i>'+FRAG_NAME[a]+'</i><b>'+fragLabel(key)+'</b>'+(n!=null?'<em>×'+n+'</em>':'')+'</button>'; };
/** 持っているフラグメントを属性ごとに並べる */
function fragListHtml(S,act){
  const F=S.frag||{}, set=S.fragSet||[];
  return FRAG_ATTRS.map(a=>{ const ks=Object.keys(F).filter(k=>k.startsWith(a+":")).sort((x,y)=>F[y]-F[x]); return ks.length?'<div class="frg-row">'+ks.map(k=>fragChip(k,F[k],set.includes(k),act)).join("")+'</div>':''; }).join("");
}
/** 重なりをまとめて交換するボタン(重なりがあるときだけ。→docs/48・docs/51 A2) */
function fragAllBtn(S){
  const d=Object.keys(S.coll||{}).reduce((s,id)=>s+Math.max(0,S.coll[id]-1),0);
  return d?'<button class="btn btn-lite frg-all" data-act="fragall">重なりをまとめてフラグメントに<small>'+d+'枚</small></button>':'';
}
/** MANAGER: 持っているフラグメント(任期をまたいで残る) */
function fragMgrHtml(){
  const S=CL.S, F=S.frag||{}, tot=Object.values(F).reduce((a,b)=>a+b,0);
  if(!tot&&!fragAllBtn(S))return "";   // 持つまで出さない(→docs/54 B15)
  return '<section class="card frgmgr"><h3>FRAGMENTS</h3>'+(tot?'<p class="frg-tot"><b>'+tot+'</b>個</p>'+fragListHtml(S,"none"):(fragAllBtn(S)||'<p class="dim">—</p>'))+'</section>';
}
/**
 * チームの情報(グラフの右。SQUAD・視察・相手の SQUAD で共通。→docs/14 §14.140)
 * o = { team, name, sub, ovr, kc:KP のカード, st:スタイル, rk:ランク, tags:[{ name, cls, title }] }
 * 1段目 エンブレム・名前 / 小さな説明、2段目 OVR と KP(右)、3段目 タグを1行(はみ出す分は横にスクロール)
 */
function teamInfoHtml(o){
  const kp=o.kc&&o.st?'<div class="ti-kp"><i>KP</i><b>'+nameOf(o.kc)+'</b><span>'+o.st.name+' '+rankChip(o.rk)+'</span></div>':'<div class="ti-kp none"><i>KP</i><span>なし</span></div>';
  return '<div class="tinfo">'+(o.noHead?'':'<div class="ti-head">'+emblemSvg(o.team,30)+'<div><b>'+o.name+'</b><small>'+o.sub+'</small></div></div>')+   // SQUAD は上の帯と重なるので出さない(→docs/45 §45.12)
    '<div class="ti-mid"><div class="ti-ovr"><small>OVR</small><b>'+o.ovr.toFixed(1)+'</b></div>'+kp+'</div>'+
    (o.tags&&o.tags.length?'<div class="ti-tags">'+o.tags.map(tagChip).join("")+'</div>':'')+(o.act||'')+'</div>';
}
/** タグの札(HOME・SQUAD・視察・選手で共通。押すと通知バーで効き目。→docs/14 §14.141)。t = { name, cls, desc, left } */
const tagEsc=s=>String(s||"").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const tagChip=t=>'<button class="tg '+(t.cls||'up')+'" data-act="tagtip" data-n="'+tagEsc(t.name)+'" data-d="'+tagEsc(t.desc)+'" data-l="'+tagEsc(t.left)+'"><b>'+t.name+'</b>'+(t.left?'<i>'+t.left+'</i>':'')+'</button>';
/** 監督称号のタグ(ヘッダの監督名の右。→docs/14 §14.143)。任期の始めにセットした称号(この任期に効く)。セットしていなければ前の任期の称号(効き目なし) */
function mgrTitleChip(S){
  const set=S.tset&&titleOf(S.tset)&&TITLE_FX[S.tset], last=S.career&&S.career.length?S.career[S.career.length-1].title:null;
  const id=set?S.tset:last; if(!id||!titleOf(id))return "";
  return tagChip({ name:titleOf(id).name, cls:'up ttl mgr'+(set?'':' off'), desc:set?'監督称号(この任期に効く): '+TITLE_FX[id].desc:'前の任期の監督称号(効き目は任期の始めにセットしたときだけ)' });
}
/** タグの札(押せない形。SQUAD のタグの行・一覧の中) */
const tagSpan=t=>'<span class="tg '+(t.cls||'up')+'"><b>'+t.name+'</b>'+(t.left?'<i>'+t.left+'</i>':'')+'</span>';
/** SQUAD のタグ: 監督称号・チームの称号・いま効いているコンビ(→docs/23 §23.15)。チームの状態は HOME で見る */
function sqTagList(S){
  const v=[], m=S.tset&&titleOf(S.tset)&&TITLE_FX[S.tset];
  if(m)v.push({ name:titleOf(S.tset).name, cls:'up ttl', desc:TITLE_FX[S.tset].desc, who:'監督称号' });
  for(const t of teamTagsView(S))if(t.title)v.push({ name:t.name, cls:'up ttl', desc:t.desc, who:t.left });
  for(const c of activeCombos(S)){ const C=COMBOS[c.id]; if(C)v.push({ name:C.name, cls:'up cmb', desc:comboDesc(C).replace(/^[^:]*: /,""), who:c.ids.map(x=>nameOf(CARDS[x])).join("・") }); }
  return v;
}
/** SQUAD の盤面の上の1行: 左に TAGS、札、右に ›。押すとタグの一覧(中央のフロート) */
function sqTagLineHtml(S){
  const v=sqTagList(S), xi=S.sq.slice(0,11);
  if(!v.length&&!nearCombos(S).length&&!xi.some(id=>TAGS["u_"+id]))return "";
  // 札は一覧(tagsModalHtml)と同じ顔ぶれ: 称号・コンビ・先発の固有・あと1人のコンビ(行だけ出て中身が空にならないように)
  const unq=xi.filter(id=>TAGS["u_"+id]).map(id=>({ name:TAGS["u_"+id].name, cls:'up unq' }));
  const near=nearCombos(S).map(n=>({ name:COMBOS[n.id].name, cls:'up cmb near', left:'あと1人' }));
  return '<button class="sq-tagln" data-act="tagsopen"><small>TAGS</small><span class="tl-c">'+v.concat(unq,near).map(tagSpan).join("")+'</span><b class="tl-go">›</b></button>';
}
/** タグの一覧(SQUAD)。称号・コンビ(あと1人の組も)・先発の固有。持っていない・見たことのない相手は「?」 */
function tagsModalHtml(){
  return '<div class="kmodal mid" data-act="tagsclose"><div class="kmod-box tgm-box" data-act="none">'+
    '<header class="km-head"><span></span><b>TAGS</b><small></small><span></span><button class="km-x" data-act="tagsclose" aria-label="閉じる">×</button></header>'+
    '<div class="tgm">'+tagsBodyHtml()+'</div></div></div>';
}
/** タグの一覧の中身(フロートと SQUAD の筐体の TAGS で共通) */
function tagsBodyHtml(){
  const S=CL.S, v=sqTagList(S), xi=S.sq.slice(0,11);
  const row=(t,d,w)=>'<div class="tgm-row">'+tagSpan(t)+'<div><p>'+d+'</p>'+(w?'<small>'+w+'</small>':'')+'</div></div>';
  const ttl=v.filter(t=>/ttl/.test(t.cls)), cmb=v.filter(t=>/cmb/.test(t.cls));
  const near=nearCombos(S).map(n=>{ const C=COMBOS[n.id], known=S.coll[n.miss]||comboSeen(S,n.id);
    const w=C.ids.map(id=>id!==n.miss?nameOf(CARDS[id]):known?nameOf(CARDS[id])+(S.sq.includes(id)?'(控え)':''):'?').join("・");
    return row({ name:C.name, cls:'up cmb near', left:'あと1人' },comboDesc(C).replace(/^[^:]*: /,""),w); });
  const unq=xi.filter(id=>TAGS["u_"+id]).map(id=>row({ name:TAGS["u_"+id].name, cls:'up unq' },TAGS["u_"+id].desc.replace(/^[^:]*: /,""),CARDS[id].no+' '+nameOf(CARDS[id])));
  let h='';
  if(ttl.length)h+='<h4>TITLE</h4>'+ttl.map(t=>row(t,t.desc,t.who)).join("");
  if(cmb.length||near.length)h+='<h4>COMBO</h4>'+cmb.map(t=>row(t,t.desc,t.who)).join("")+near.join("");
  if(unq.length)h+='<h4>UNIQUE</h4>'+unq.join("");
  return h;
}
function squadHtml(){
  const S=CL.S, G0=TUNING.grow;
  fillLayout(S);
  const on=S.sq.slice(0,11), bench=S.sq.slice(11);
  // いちばん上に HOME と同じ見出し(クラブ名・エンブレム。チームの画面を撮るとき用 →docs/14 §14.45)
  // 上部はチーム練習と同じ形(→docs/14 §14.42): 左に成長グラフのレーダー、右に OVR・KP・フォーメーションと最適配置
  const G=S.g.graph, R=TUNING.grow.graph, gv={}; for(const a in G)gv[a]=G[a]/R.max;
  const allG=graphGoldN(S)>=3, kc=S.kp&&CARDS[S.kp], kst=kc?styleOfCard(kc):null, krk=kst?myStyleRank(S,kst,S.kp):null;
  const pw=teamAxisPower(S), pv={}; for(const a in pw)pv[a]=pw[a]/STAT_MAX;
  let h=homeHeadHtml()+'<section class="sq-top"><button class="tf-g sq-gbtn" data-act="ggopen" aria-label="OVR の内訳を開く">'+
      radarSvg([{ v:pv, color:"#cfd3da", fill:"#cfd3da", op:0.25 },{ v:gv, color:allG?'#e8b11c':teamColor(myTeam(S)), op:allG?0.55:0.35 }],{ gold:S.g.gold, cls:"tf-radar"+(allG?' gold':'') })+
      '</button>'+   // 育成・選手の見方は出さない(→docs/45 §45.13)
    teamInfoHtml({ team:myTeam(S), name:myTeam(S).name, sub:formName(S.form)+' ・ 監督 '+(S.mgr?S.mgr.name:''), ovr:teamOvr(S), kc, st:kst, rk:krk, tags:[], noHead:true,   // タグは盤面の上の1行へ(→docs/23 §23.15)
      // KP の設定と最適配置は上段のチームの情報の下に(盤面の下の端を準備の画面とそろえるため、控えの列の下から移した。→docs/45 §45.12)
      act:'<div class="ti-act"><select class="sq-formsel ti-form" data-chg="sqform" aria-label="FORMATION">'+SQ_FORMS.map(f=>'<option value="'+f+'"'+(S.form===f?' selected':'')+'>'+formName(f)+'</option>').join("")+'</select><button class="sq-mb" data-act="kpopen">KP 設定</button><button class="sq-mb" data-act="sqauto">最適配置</button></div>' })+'</section>';
  // 2列: 左にピッチ、右に控え(SUB)とその下に任命(ORDER)。ピッチはチーム練習・個別指導の盤面と同じ大きさ(→docs/14 §14.89)
  h+=sqTagLineHtml(S)+'<div class="sq-3col sq-2col">'+
    '<div class="sq-pitch" id="sqPitch">'+
    // 陣形の選択は上段の「KP 設定・最適配置」と同じ段へ(→docs/45 §45.12)
    '<i class="pm half"></i><i class="pm circ"></i><i class="pm pa top"></i><i class="pm pa bot"></i>'+
    '<i class="pm ga top"></i><i class="pm ga bot"></i>'+(CL.noLinks?'':sqLinksSvg())+
    on.map((id,i)=>sqTokenHtml(id,i,true)).join("")+
    // 連携線の見方とトグルは、ピッチの緑の部分の下に重ねる(→docs/14 §14.47)
    '<div class="sq-lkrow">'+   // 連携線の見方(薄・太・黄金・兆し)は出さない(→docs/45 §45.12)

      '<span class="tgs"><span><small>覚醒</small><button class="lk-tg'+(CL.noStars?' off':'')+'" data-act="sttoggle" aria-label="覚醒の★の表示"><i></i></button></span>'+
      '<span><small>連携</small><button class="lk-tg'+(CL.noLinks?' off':'')+'" data-act="lktoggle" aria-label="連携線の表示"><i></i></button></span></span></div>'+'</div>'+
    '<div class="sq-side"><div class="sq-bench"><span class="lbl">SUB</span>'+bench.map((id,j)=>sqTokenHtml(id,11+j,false)).join("")+'</div>'+sqRolesHtml()+'</div></div>';
  // 選手の詳細はフロート(sqModalHtml)、任命の案内と結果はインフォバー(→docs/14 §14.48)
  // ハーフタイムの指示は戦略方針へ移した(→docs/14 §14.31)
  return h;
}
/** 自分のチームでの、そのスタイルのランク(成長グラフから。→docs/15 §15.5) */
/** 自分のチームの KP のランク。id の選手の特殊能力の★で上限がかかる(→docs/14 §14.184) */
const myStyleRank=(S,st,id)=>styleRank({ graph:Object.assign({},S.g.graph,{ gold:S.g.gold }) },st,id&&S.g.pl[id]?S.g.pl[id].ss||0:null);
const rankChip=r=>'<b class="rk rk'+r+'">'+r+'</b>';
/**
 * チームの成長グラフ(→docs/15)。六角形は向かい合う軸が対角。横に対ごとの値(MAX・金色)、下に KP のランク。
 * 金色が3つそろうとグラフ全体が金色
 */
/** KP を選ぶフロート(→docs/14 §14.44)。先発でスタイルを持つ選手と、いまのランク。押すと KP にして閉じる */
function kpModalHtml(){
  const S=CL.S, xi=S.sq.slice(0,11).filter(id=>styleOfCard(CARDS[id]));
  const rows=xi.map(id=>{ const c=CARDS[id], st=styleOfCard(c), rk=myStyleRank(S,st,id), g=S.g.pl[id];
    return '<button class="kp-row'+(S.kp===id?' on':'')+'" data-act="kppick" data-id="'+id+'"><i class="no">'+c.no+'</i><span><b>'+nameOf(c)+'</b><small>'+c.pos+' ・ 特★'+(g?g.ss:0)+(rareOn(S,id)?' ・ <em>RARE</em>':'')+'</small></span>'+
      '<span class="st"><b>'+st.name+'</b><small>'+(st.scope==="team"?"全体":"個人")+' ・ '+styleAxes(st).map(a=>AXIS_ABBR[a]).join("・")+'</small></span>'+rankChip(rk)+'</button>'; }).join("");
  return '<div class="kmodal mid" data-act="kpclose"><div class="kmod-box kp-box" data-act="none">'+
    '<header class="km-head"><span></span><b>KP NOMINATION</b><small>KP を選ぶ ・ 先発 '+xi.length+'人</small><span></span><button class="km-x" data-act="kpclose" aria-label="閉じる">×</button></header>'+
    '<div class="kp-list">'+(rows||'<p class="dim">スタイルを持つ先発の選手がいない</p>')+'</div></div></div>';
}
/** 戦力(盤面の11人の能力の平均。軸ごと)。6つを足すと OVR(teamPower)になる */
function teamAxisPower(S){
  const xi=S.sq.slice(0,11), out={ O:0, D:0, R:0, C:0, S:0, P:0 };
  for(const id of xi){ const c=growCard(S,CARDS[id]); for(const k of STATS)out[PARAM_AXIS[k]]+=c[k]/xi.length; }
  return out;
}
/**
 * 成長グラフのフロート(→docs/14 §14.43)。SQUAD の上部のレーダーを押すと出る。
 * 大きなレーダー(成長 + 戦力)と、軸ごとの 成長(0〜100・MAX・GOLD)/ 戦力(能力の平均。足すと OVR)
 */
function ggModalHtml(){
  // OVR = 選手 + 成長(→docs/14 §14.129)。グレー = 選手(6能力・項目の下に数値)、チーム色 = グラフ(成長)。右下に OVR と内訳をグラフの色で
  const S=CL.S, pw=teamAxisPower(S), pl=teamPower(S), gr=graphOvr(S.g.graph,S.g.gold), ovr=pl+gr, G=S.g.graph, R=TUNING.grow.graph;
  const cur={}, gv={}; for(const a in pw){ cur[a]=(pw[a]-8)/9; gv[a]=(G[a]||0)/R.max; }
  const col=teamColor(myTeam(S)), gry="#9aa1ad";
  return '<div class="kmodal gg mid" data-act="ggclose"><div class="kmod-box gg-box" data-act="none">'+
    '<header class="km-head"><span></span><b>TEAM POWER</b><small>OVR ・ 選手 + 育成</small><span></span><button class="km-x" data-act="ggclose" aria-label="閉じる">×</button></header>'+
    '<div class="gg-radar gg-ovrw">'+radarSvg([{ v:cur, color:gry, fill:gry, op:0.25 },{ v:gv, color:col, fill:col, op:0.2 }],{ vals:pw, cls:"gg-vals", gold:S.g.gold })+
      '<div class="gg-ovr"><small>OVR</small><b>'+ovr.toFixed(1)+'</b><span>(<i style="color:'+gry+'">'+pl.toFixed(1)+'</i> + <i style="color:'+col+'">'+gr.toFixed(1)+'</i>)</span></div>'+
      '<small class="gg-leg"><i class="p" style="background:'+gry+'"></i>選手 <i class="g" style="background:'+col+'"></i>育成</small></div>'+
    '</div></div>';
}
function growGraphHtml(S){
  const G=S.g.graph, gold=S.g.gold, R=TUNING.grow.graph, all=graphGoldN(S)>=3, v={};
  for(const a in G)v[a]=G[a]/R.max;
  const ax=a=>'<span class="'+(gold[a]?'gd':G[a]>=R.max-1e-9?'mx':'')+'"><i>'+AXIS_ABBR[a]+'</i><b>'+Math.round(G[a])+'</b>'+
    (gold[a]?'<em>GOLD</em>':G[a]>=R.max-1e-9?'<em>MAX</em>':'')+'</span>';
  const kc=S.kp&&CARDS[S.kp], st=kc?styleOfCard(kc):null, rk=st?myStyleRank(S,st,S.kp):null;
  return '<section class="card graph-r'+(all?' gold':'')+'"><h3>GROWTH GRAPH</h3>'+
    goldenLineHtml(S)+
    '<div class="gr-wrap nor">'+   // レーダーは SQUAD の上部に出すので、ここは対ごとの値だけ(→docs/14 §14.42)
    '<ul class="gr-list">'+[["O","D"],["S","P"],["R","C"]].map(p=>'<li>'+ax(p[0])+'<i class="pr">⇄</i>'+ax(p[1])+'</li>').join("")+'</ul></div>'+
    (false&&st?'<p class="gr-kp">KP '+nameOf(kc)+' ・ '+st.name+' '+rankChip(rk)+' <small>'+styleAxes(st).map(a=>AXIS_ABBR[a]).join("・")+
      (rk==="G"?'':' が '+(rk==="B"?TUNING.rank.th[0]+' で A':rk==="A"?TUNING.rank.th[1]+' で S':'金色で G'))+'</small></p>':'')+
    '<p class="dim gr-note">向かい合う2軸で器 '+graphCap(S)+' を分け合う(片方が伸びると対角が下がる)。MAX の軸をさらに伸ばす練習で、限界突破して金色に</p></section>';
}
/* ---- 任命(キャプテン・キッカー。→docs/12) ---- */
const ROLE_KINDS=["cap","pk","fk","ck"], ROLE_LABEL={ cap:"CAP", pk:"PK", fk:"FK", ck:"CK" };
const ROLE_SUB={ cap:"キャプテン", pk:"PKキッカー", fk:"FKキッカー", ck:"CKキッカー" };
/** キッカーの向き不向き: 先発の中の順位(1位 S・2〜3位 A・4〜6位 B・ほか C)。式はエンジンの spKicker と同じ */
function kickMark(S,id,kind){
  const on=S.sq.slice(1,11);
  if(!on.includes(id))return "-";
  const sc=x=>{ const c=growCard(S,CARDS[x]), b=(c.skill&&SKILLS[c.skill].buff)||{}, k=1+((b[kind==="pk"?"pkK":kind]||1)-1)*(c.buffK||1);
    return (kind==="pk"?c.off*1.2+c.tec:kind==="fk"?c.tec*1.2+c.off*0.8:c.tec+c.pow*0.6)*k; };
  const r=on.slice().sort((a,b)=>sc(b)-sc(a)).indexOf(id);
  return r===0?"S":r<=2?"A":r<=5?"B":"C";
}
function sqRolesHtml(){
  const S=CL.S, R=S.roles||{};
  return '<div class="sq-roles"><span class="lbl">ORDER</span>'+ROLE_KINDS.map(k=>{
    const id=R[k], c=id&&CARDS[id], on=id&&S.sq.slice(0,11).includes(id);
    const mk=!c?"":k==="cap"?CAP_MARK[capApt(c)]:kickMark(S,id,k);
    return '<button class="rs'+(CL.roleSel===k?' sel':'')+(c?' set':'')+(c&&!on?' off':'')+'" data-act="sqrole" data-v="'+k+'">'+
      // 白い枠は1行: 左端にランク(B〜S)、その右に選手名(入るだけ。背番号は出さない。→docs/45 §45.12)
      '<b>'+ROLE_LABEL[k]+'</b><span class="r1">'+(c?'<em class="mk m'+mk+'">'+mk+'</em><span class="nm">'+nameOf(c)+'</span>'
        :'<span class="nm auto">'+(k==="cap"?'未任命':'自動')+'</span>')+'</span>'+
      (c&&!on?'<small>SUB</small>':'')+'</button>'; }).join("")+'</div>';
}
/* ---- SQUAD の筐体(上にディスプレイ、下に盤面と試合と同じ操作の台。→docs/61) ----
 * 十字 = カーソル(中央は使わない)・赤 = 決定・青 = 戻る(ふだんの表示では HOME へ)・黄 = KP。ディスプレイの項目は指でも押せる */
const CAB_MENU=[["home","SQUAD"],["form","FORMATION"],["set","ORDER"],["tags","TAGS"]];
/** ORDER のホイールの役。KP もここで選ぶ(→docs/61 §61.3) */
const CAB_ROWS=["kp","cap","pk","fk","ck"], CAB_LABEL=Object.assign({ kp:"KP" },ROLE_LABEL);
const cabCur=(S,k)=>k==="kp"?S.kp||null:(S.roles||{})[k]||null;
/** 陣形を変えたら、その陣形で最適配置に並べ直す(→docs/61 §61.3) */
function formAuto(S,f){ if(!setForm(S,f))return false; autoSquad(S); return true; }
const cabOn=()=>CL.tab==="squad"&&!CL.flow&&CL.paperI==null;
const cabSt=()=>CL.cab||(CL.cab={ m:"home", i:0 });
/** その役に選べる人(CAP は先発11人、キッカーは GK を除く10人)。先頭の null = 任命なし(キッカーは自動) */
const cabRoleOpts=(S,k)=>k==="kp"?cabKpOpts(S):[null].concat(S.sq.slice(k==="cap"?0:1,11));
/** KP にできる先発(スタイルを持つ人) */
const cabKpOpts=S=>S.sq.slice(0,11).filter(id=>styleOfCard(CARDS[id]));
/** 陣形 f にしたときの見込み(写しで回す)。入る人・出る人 */
function cabFormPreview(S,f){
  const T=Object.assign({},S,{ sq:S.sq.slice(), layout:{} }); formAuto(T,f);
  const a=S.sq.slice(0,11), b=T.sq.slice(0,11);
  return { inn:b.filter(id=>!a.includes(id)), out:a.filter(id=>!b.includes(id)), moved:b.filter((id,i)=>a.includes(id)&&a.indexOf(id)!==i).length, ovr:teamOvr(T) };
}
function cabEnter(m){
  const S=CL.S, C=cabSt(); if(m==="kp"||m==="cap"){ C.r=CAB_ROWS.indexOf(m); C.wd=0; m="set"; }   // KP とキャプテンは ORDER のホイールのその行へ
  C.m=m; const j=CAB_MENU.findIndex(x=>x[0]===m); if(j>=0)C.i=j;
  if(m==="form"){ C.f=Math.max(0,SQ_FORMS.indexOf(S.form)); C.auto=null; }
  if(m==="set"){ C.r=C.r||0; C.set=Object.assign({ cap:null, pk:null, fk:null, ck:null },S.roles||{},{ kp:S.kp||null }); }
}
/** FORMATION の点(見本の図の白い点・盤面の行き先の輪)の今の場所(親に対する%)。動いている途中ならその途中の場所 */
const FORM_DOTS=[".cab-fmini>i",".sq-pitch .cab-gh"];
function formDots(){ return FORM_DOTS.map(q=>[...document.querySelectorAll("#club "+q)].map(e=>{ const c=getComputedStyle(e), p=e.offsetParent; return p&&p.clientWidth?[parseFloat(c.left)/p.clientWidth*100,parseFloat(c.top)/p.clientHeight*100]:null; })); }
/** 前の点から新しい点へ滑らせる。動く距離の合計が短くなる組み合わせにして、点どうしの交差を減らす(→docs/62 §62.16) */
function formMove(old){
  if(!old||matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  FORM_DOTS.forEach((q,g)=>{
    const els=[...document.querySelectorAll("#club "+q)], a=old[g]; if(!els.length||a.length!==els.length||a.some(p=>!p))return;
    const to=els.map(e=>[parseFloat(e.style.left),parseFloat(e.style.top)]), m=els.map((_,i)=>i), D=(i,j)=>Math.pow(a[i][0]-to[j][0],2)+Math.pow(a[i][1]-to[j][1],2);
    for(let go=true,n=0;go&&n<20;n++){ go=false; for(let i=0;i<m.length;i++)for(let j=i+1;j<m.length;j++)if(D(m[i],j)+D(m[j],i)<D(m[i],i)+D(m[j],j)-1e-6){ const t=m[i]; m[i]=m[j]; m[j]=t; go=true; } }
    els.forEach((e,i)=>{ const p=a[m[i]]; e.animate([{ left:p[0]+"%", top:p[1]+"%" },{ left:to[i][0]+"%", top:to[i][1]+"%" }],{ duration:TUNING.view.formMs, easing:"cubic-bezier(.25,.9,.3,1)" }); });
  });
}
/** 十字 */
function cabKey(k){
  const S=CL.S, C=cabSt(), dots=C.m==="form"?formDots():null, d=k==="left"||k==="up"?-1:1, cyc=(n,v)=>(v+n)%n;
  if(C.m==="home")C.i=cyc(CAB_MENU.length,C.i+d);
  else if(C.m==="form"){ if(k==="left"||k==="right"){ C.f=cyc(SQ_FORMS.length,C.f+d); C.auto=SQ_FORMS[C.f]===S.form?null:cabFormPreview(S,SQ_FORMS[C.f]); } else return; }
  else if(C.m==="tags"){ const n=cabTagItems(S).length; if(!n||!(k==="up"||k==="down"))return; const v=wStep(n,C.t||0,d); if(v===(C.t||0))return; C.t=v; C.wd=n>1?d:0; }
  else if(C.m==="set"){
    if(k==="up"||k==="down"){ const v=wStep(CAB_ROWS.length,C.r,d); if(v===C.r)return; C.r=v; C.wd=d; }
    else { const kd=CAB_ROWS[C.r], o=cabRoleOpts(S,kd), cur=o.indexOf(C.set[kd]); C.set[kd]=o[cyc(o.length,(cur<0?0:cur)+d)]; }
  } else return;
  sndUi("tap"); showClub(true); formMove(dots);
}
/** 赤(決定) */
function cabOk(){
  const S=CL.S, C=cabSt();
  if(C.m==="home"){ if(CAB_MENU[C.i][0]!=="home"){ cabEnter(CAB_MENU[C.i][0]); sndUi("tap"); showClub(true); } return; }
  if(C.m==="form"){ const f=SQ_FORMS[C.f]; if(f!==S.form){ formAuto(S,f); CL.sqSel=null; persist(S); } C.auto=null; }
  else if(C.m==="tags"){ C.m="home"; sndUi("tap"); showClub(true); return; }
  else if(C.m==="set"){ const out=[]; for(const k of ROLE_KINDS)if((S.roles||{})[k]!==C.set[k])out.push(...setRole(S,k,C.set[k]));
    const kpNew=C.set.kp&&C.set.kp!==S.kp; if(kpNew)S.kp=C.set.kp;
    persist(S); if(out.length)setTimeout(()=>infoBar(out),0);
    if(kpNew&&rareOn(S,S.kp)){ C.m="home"; sndUi("ok"); showClub(true); cutIn(CARDS[S.kp],"H"); return; } }
  C.m="home"; sndUi("ok"); showClub(true);
}
/** 青(戻る) */
function cabBack(){ const C=cabSt(); if(C.m!=="home"){ C.m="home"; sndUi("tap"); showClub(true); } else goTab("home"); }
/** 黄(KP)。KP の選び直しへ。もう一度で戻る */
function cabKp(){ const C=cabSt(); if(C.m==="set"&&C.r===0)C.m="home"; else if(C.m==="set"){ C.wd=wDir(CAB_ROWS.length,C.r,0); C.r=0; } else cabEnter("kp"); sndUi("tap"); showClub(true); }
/** 盤面の選手を押したとき(KP・ORDER の間は候補にする)。扱ったら true */
function cabPickCard(id){
  if(!cabOn())return false; const S=CL.S, C=cabSt(), on=S.sq.indexOf(id)<11;
  if(C.m==="set"){ const kd=CAB_ROWS[C.r]; if(cabRoleOpts(S,kd).includes(id)){ C.set[kd]=id; sndUi("tap"); } showClub(true); return true; }
  return false;
}
function cabRadar(S){
  const G=S.g.graph, R=TUNING.grow.graph, gv={}; for(const a in G)gv[a]=G[a]/R.max;
  const allG=graphGoldN(S)>=3, pw=teamAxisPower(S), pv={}; for(const a in pw)pv[a]=pw[a]/STAT_MAX;
  return radarSvg([{ v:pv, color:"#cfd3da", fill:"#cfd3da", op:0.25 },cabGraphLayer(S,gv)],{ gold:S.g.gold, noGl:true, cls:"cab-radar"+(allG?' gold':'') });
}
/** 筐体のレーダーの成長グラフの層。3つの軸が GOLD なら黄金のグラフ(軸は光らせない。→docs/61 §61.3b) */
const cabGraphLayer=(S,v)=>graphGoldN(S)>=3?{ v, color:'#e8b11c', op:0.55 }:{ v, color:teamColor(myTeam(S)), op:0.35 };
const cabGoldCls=S=>graphGoldN(S)>=3?' gold':'';
const cabMk=(S,k,id)=>{ const c=id&&CARDS[id]; if(!c)return ''; if(k==="kp"){ const st=styleOfCard(c); return st?rankChip(myStyleRank(S,st,id)):''; } const mk=k==="cap"?CAP_MARK[capApt(c)]:kickMark(S,id,k); return '<em class="mk m'+mk+'">'+mk+'</em>'; };
/** 縦に回るホイール(ORDER・TAGS)。n 個のうち cur が真ん中。d … 前の描画から回った向き(回る動きに使う)。cell(j,o) で中身 */
/** ホイールの送り。項目が少ない(TUNING.view.cabWrap 以下)ときは端で止め、多いときは回る */
const cabWrapOk=n=>n>TUNING.view.cabWrap;
const wStep=(n,c,d)=>cabWrapOk(n)?(c+d+n)%n:Math.max(0,Math.min(n-1,c+d));
/** 押した行へ回るときの向き(隣なら ±1。動きに使う) */
const wDir=(n,c,v)=>{ if(!cabWrapOk(n))return Math.abs(v-c)===1?v-c:0; const o=((v-c)%n+n)%n; return n>2&&o===1?1:n>2&&o===n-1?-1:0; };
function cabWheel(n,cur,d,cell,cls,rowCls){
// 斜めに段をつけた帯を送る(→docs/62 §62.12)
  const tf=o=>'translate('+(-o*10)+'px,calc('+o+'*var(--wp,39px)))', op=o=>[1,1,0.8,0][Math.min(3,Math.abs(o))];
  let h='';
  const wrap=cabWrapOk(n);
  for(let j=0;j<n;j++){ let o=j-cur; if(wrap){ o=((j-cur)%n+n)%n; if(o>n/2)o-=n; } const p=n>2||!wrap?o+d:o;
    h+='<div class="wi'+(o===0?' cur':'')+(rowCls?rowCls(j):'')+'" style="--tf:'+tf(o)+';--op:'+op(o)+';--ptf:'+tf(p)+';--pop:'+op(p)+';z-index:'+(3-Math.min(3,Math.abs(o)))+';--pr:'+Math.max(6,30-o*10)+'px'+'">'+cell(j,o)+'</div>'; }
  return '<div class="cab-wheel fl'+(cls||'')+(d&&(n>2||!wrap)?' pre':'')+(wrap?'':' nowrap')+(!wrap&&cur===0?' at0':'')+(!wrap&&cur===n-1?' atn':'')+'">'+h+'</div>';
}
const CAB_WHEN={ start:"先発のとき", sub:"途中から出たとき", final:"決勝", hot:"絶好調のとき", cold:"不調以下のとき" };
/**
 * SQUAD の TAGS の中身(→docs/61 §61.3)。{ name, cls, cat, who, desc, left, g:[{ who, when, add:{能力:量} }], mul:[{ lb, v:{能力:倍率} | txt }] }
 * 能力の上乗せは試合と同じ量(TUNING.tag.stat。1つの能力の合計は statCap まで)
 */
function cabTagItems(S){
  const T=TUNING.tag, xi=S.sq.slice(0,11), out=[];
  const grp=(L,whoOf)=>{ const g=[]; for(const x of L||[]){ const w=whoOf(x), wh=x.when||"", o=g.find(y=>y.who===w&&y.when===wh)||(g.push({ who:w, when:wh, add:{} }),g[g.length-1]);
    for(const k of x.st)o.add[k]=(o.add[k]||0)+(x.neg?-1:1)*T.stat[x.k]; } return g; };
  if(S.tset&&titleOf(S.tset)&&TITLE_FX[S.tset])out.push({ name:titleOf(S.tset).name, cls:'up ttl mgr', cat:'監督称号', desc:TITLE_FX[S.tset].desc, g:[], mul:[] });
  for(const t of teamTagsView(S)){
    if(t.combo){ const id=t.id.slice(3), C=COMBOS[id], c=activeCombos(S).find(x=>x.id===id); if(!C)continue;
      out.push({ name:C.name, cls:'up cmb', cat:C.special?'特別なコンビ':'コンビ', who:c?c.ids.map(x=>nameOf(CARDS[x])).join("・"):'', desc:'メンバーがそろってピッチにいるあいだ', g:[], mul:[{ lb:COMBO_FX[C.eff][0], txt:'×'+(1+comboK(C)).toFixed(1) }] }); continue; }
    const D=TAGS[t.id]; if(!D)continue;
    out.push({ name:D.name, cls:(D.pol<0?'dn':'up')+(t.title?' ttl':''), cat:t.title?(D.sub==="nation"?'国の称号':'クラブの称号'):'チーム', left:t.left, desc:t.desc||D.desc,
      g:grp(D.stat,x=>TAG_WHO[x.who||"all"]), mul:[] });
  }
  for(const id of xi){ const U=TAGS["u_"+id]; if(!U)continue; const nm=nameOf(CARDS[id]), mv={};
    if(U.ufx)for(const x of U.ufx)for(const k of x.st)mv[k]=(mv[k]||1)+T.stat[x.k]*T.uniqK;
    out.push({ name:U.name, cls:'up unq', cat:'固有', who:CARDS[id].no+' '+nm, desc:(U.desc||"").replace(/^[^:]*: /,""), g:grp(U.ustat,()=>nm), mul:Object.keys(mv).length?[{ lb:'試合の中の効き', v:mv }]:[] }); }
  for(const n of nearCombos(S)){ const C=COMBOS[n.id], known=S.coll[n.miss]||comboSeen(S,n.id);
    out.push({ name:C.name, cls:'up cmb near', cat:'あと1人', who:C.ids.map(id=>id!==n.miss?nameOf(CARDS[id]):known?nameOf(CARDS[id])+(S.sq.includes(id)?'(控え)':''):'?').join("・"),
      desc:'そろうと: '+COMBO_FX[C.eff][0], g:[], mul:[{ lb:COMBO_FX[C.eff][0], txt:'×'+(1+comboK(C)).toFixed(1) }] }); }
  return out;
}
/** TAGS の効き目の札: 誰に・いつ、6つの能力の上乗せ(赤 = 上がる・グレー = 下がる)、試合の中の倍率 */
function cabTagInfo(x){
  const cell=(k,v,f)=>'<span class="'+(v>0&&f!=="x"||f==="x"&&v>1?'u':v<0?'d':'z')+'"><small>'+STAT_LABEL[k]+'</small>'+(f==="x"?(v?'×'+v.toFixed(2):'–'):v?(v>0?'+':'')+v:'–')+'</span>';
  const T=TUNING.tag;
  return '<div class="cab-ti"><i class="plt">DESCRIPTION'+(x.left?'<em>'+x.left+'</em>':'')+'</i><div class="ti-in">'+(x.who?'<p class="tw">'+x.who+'</p>':'')+
    (x.desc?'<p class="td">'+x.desc+'</p>':'')+
    x.g.map(g=>'<div class="tg6"><b>'+g.who+(g.when?' ・ '+CAB_WHEN[g.when]:'')+'</b><div class="ps">'+STATS.map(k=>cell(k,g.add[k]?Math.max(-T.statCap,Math.min(T.statCap,g.add[k])):0)).join("")+'</div></div>').join("")+
    x.mul.map(m=>m.v?'<div class="tg6"><b>'+m.lb+'</b><div class="ps">'+STATS.map(k=>cell(k,m.v[k]||0,"x")).join("")+'</div></div>':'<p class="tm"><b>'+m.lb+'</b><em>'+m.txt+'</em></p>').join("")+'</div></div>';
}
/** ORDER の選手の簡易情報: 名前・向き不向き・OVR(カードの数値)と6つの能力。base を渡すと差を色で */
function cabPlInfo(S,k,id,base,cls,lbl){
  const c=id&&growCard(S,CARDS[id]), b=base&&growCard(S,CARDS[base]);
  const pl=lbl?'<i class="plt">'+lbl+'</i>':'';
  if(!c)return '<div class="cab-pi '+cls+' none">'+pl+'<b class="pn">'+(k==="cap"?'未任命':'自動')+'</b></div>';
  const cmp=(v,w)=>b&&id!==base?(v>w+0.05?' u':v<w-0.05?' d':''):'', tot=statTotal(c);
  return '<div class="cab-pi '+cls+'">'+hartHtml(CARDS[id])+pl+'<div class="ph"><b class="pn">'+cabMk(S,k,id)+nameOf(CARDS[id])+(k==="kp"&&styleOfCard(CARDS[id])?'<small class="pst">'+styleOfCard(CARDS[id]).name+'</small>':'')+'</b><span class="po'+cmp(tot,b?statTotal(b):0)+'"><small>OVR</small>'+Math.round(tot)+'</span></div>'+
    '<div class="ps">'+STATS.map(s=>'<span class="'+cmp(c[s],b?b[s]:0)+'"><small>'+STAT_LABEL[s]+'</small>'+Math.round(c[s])+'</span>').join("")+'</div></div>';
}
/** 絵の上の透明な余白を詰める(低い姿勢の絵でも頭の高さがそろう)。値は幅に対する%、絵ごとに1度だけ測る */
const ART_TOP={};
function artLift(im){
  const k=im.getAttribute("src"); if(ART_TOP[k]==null){
    const w=50, h=Math.max(1,Math.round(w*im.naturalHeight/im.naturalWidth)), cv=document.createElement("canvas"); cv.width=w; cv.height=h;
    let y=0; try{ const g=cv.getContext("2d"); g.drawImage(im,0,0,w,h); const d=g.getImageData(0,0,w,h).data;
      const row=j=>{ let n=0; for(let i=0;i<w;i++)if(d[(j*w+i)*4+3]>128)n++; return n; }; while(y<h&&row(y)<3)y++; if(y>=h)y=0; }catch(e){ y=0; }
    ART_TOP[k]=Math.round(y/w*100); }
  im.style.marginTop="-"+ART_TOP[k]+"%";
}
const hartHtml=c=>{ const a=c&&artSrc(c,"play"); return a?'<u class="hart"><img src="'+a+'" alt="" onload="artLift(this)"'+(ART_TOP[a]!=null?' style="margin-top:-'+ART_TOP[a]+'%"':'')+'></u>':''; };
function cabViewHtml(S,C){
  let r='';
  if(C.m==="home"){
    // チームシート: 陣形・KP・セットプレイ。札を押すとその設定へ
    const R=S.roles||{}, kc=S.kp&&CARDS[S.kp], kst=kc?styleOfCard(kc):null;
    // KEY PLAYER とキャプテンは、カードと同じプレイの絵を帯から飛び出させる(→docs/62 §62.14)
    const cc=R.cap&&CARDS[R.cap], hero=(cls,v,lb,c,none,sub,mk)=>{ 
      return '<button class="cab-pl pl-kp pl-hero '+cls+'" data-act="cabgo" data-v="'+v+'">'+hartHtml(c)+'<i class="plt">'+lb+'</i><b>'+(mk||'')+(c?nameOf(c):none)+'</b>'+(sub?'<span>'+sub+'</span>':'')+'</button>'; };
    r=hero('h-kp','kp','KEY PLAYER',kc,'—',kst?kst.name+' '+rankChip(myStyleRank(S,kst,S.kp)):'')+
      hero('h-cap','cap','CAPTAIN',cc,'未任命','',cc?cabMk(S,"cap",R.cap):'')+
      '<button class="cab-pl pl-set" data-act="cabgo" data-v="set"><div class="g4">'+ROLE_KINDS.filter(k=>k!=="cap").map(k=>{ const c=R[k]&&CARDS[R[k]]; return '<span><small>'+ROLE_LABEL[k]+'</small><em>'+(c?nameOf(c):'—')+'</em></span>'; }).join("")+'</div></button>'+
      // チームの称号(クラブ・国)。押すと TAGS のその札へ
      (()=>{ const L=cabTagItems(S), ttl=L.map((x,j)=>[x,j]).filter(([x])=>/の称号$/.test(x.cat)); if(!ttl.length)return '';
        return '<button class="cab-pl pl-ttl" data-act="cabttl" data-v="'+ttl[0][1]+'"><i class="plt">TITLE</i><span>'+ttl.map(([x])=>tagSpan(x)).join("")+'</span></button>'; })();
  } else if(C.m==="form"){
    const f=SQ_FORMS[C.f], F=FORMS[f];
    // 見本の図の左右の中段に ◀ ▶、名前は図の下(→docs/61 §61.3)
    r='<div class="cab-fbox"><button class="ar" data-act="cabk" data-k="left" aria-label="前の陣形"></button>'+
      '<div class="cab-fmini" data-act="cabok" role="button" aria-label="この陣形にする" style="aspect-ratio:'+TUNING.play.boardAspect+'"><u class="fm fr"></u><u class="fm hl"></u><u class="fm pa t"></u><u class="fm pa b"></u><u class="fm ga t"></u><u class="fm ga b"></u><u class="fm cc"></u>'+F.map((p,i)=>{ const q=sqPos(p[0],p[1],i===0); return '<i style="left:'+q.l.toFixed(1)+'%;top:'+q.t.toFixed(1)+'%"></i>'; }).join("")+
      // 入れ替わる選手は図の上に浮かせる(図の大きさを変えない)
      (C.auto&&C.auto.inn.length?'<div class="cab-auto"><i class="plt">CHANGE</i>'+C.auto.inn.map((x,j)=>'<p><i class="in">IN</i>'+nameOf(CARDS[x])+'<i class="out">OUT</i>'+nameOf(CARDS[C.auto.out[j]])+'</p>').join("")+'</div>':'')+'</div>'+
      '<button class="ar r" data-act="cabk" data-k="right" aria-label="次の陣形"></button></div>';
  } else if(C.m==="set"){
    // 縦に回るホイール(→docs/61 §61.3)。真ん中が選んでいる役。上下の十字・縦のはらい・ホイールで回す
    const d=C.wd||0; C.wd=0;
    r=cabWheel(CAB_ROWS.length,C.r,d,(j,o)=>{ const k=CAB_ROWS[j], id=C.set[k], c=id&&CARDS[id];
      const nm=cabMk(S,k,id)+'<span>'+(c?nameOf(c):k==="cap"?'未任命':'自動')+'</span>';
      return o===0?'<b class="lb">'+CAB_LABEL[k]+'</b><button class="ar" data-act="cabsr" data-v="'+j+'" data-k="left" aria-label="前の選手"></button><span class="nm">'+nm+'</span><button class="ar r" data-act="cabsr" data-v="'+j+'" data-k="right" aria-label="次の選手"></button>'
        :'<button class="row" data-act="cabrow" data-v="'+j+'"><b class="lb">'+CAB_LABEL[k]+'</b><span class="nm">'+nm+'</span></button>'; },'',
      j=>(CAB_ROWS[j]==="kp"?' kp':'')+(C.set[CAB_ROWS[j]]!==cabCur(S,CAB_ROWS[j])?' chg':''));
    // 上に今の選手、下に切り替え先の選手(6つの能力と OVR。切り替え先は今より上なら赤・下ならグレー)
    const kd=CAB_ROWS[C.r], now=cabCur(S,kd), nx=C.set[kd]||null;
    r=cabPlInfo(S,kd,now,null,'now','NOW')+r+cabPlInfo(S,kd,nx,now,'nx'+(nx===now?' same':''),'NEXT');
  } else if(C.m==="tags"){
    // 縦に回るホイールでタグを選び、下に効き目(誰に・6つの能力の上乗せ・試合の中の倍率)
    const L=cabTagItems(S);
    if(!L.length)r='<p class="cab-none">—</p>';
    else { const t=Math.min(C.t||0,L.length-1), d=C.wd||0; C.t=t; C.wd=0;
      r=cabWheel(L.length,t,d,(j,o)=>{ const x=L[j];
        return o===0?'<span class="nm">'+tagSpan(x)+'<small class="tc">'+x.cat+'</small></span>':'<button class="row" data-act="cabtrow" data-v="'+j+'"><span class="nm"><b class="tn">'+x.name+'</b><small class="tc">'+x.cat+'</small></span></button>'; },' tw')+cabTagInfo(L[t]); }
  }
  return '<button class="cab-l" data-act="ggopen" aria-label="OVR の内訳を開く"><b class="rd-ttl">TEAM SPEC</b><span class="cab-rd">'+cabRadar(S)+'</span></button><div class="cab-r m-'+C.m+'">'+r+'</div>'+
    // 下の帯の右は陣形。FORMATION では選んでいる陣形(押すと決める)、ほかでは今の陣形(押すと FORMATION へ)
    cabFootHtml(teamOvr(S),C.m==="form"&&C.auto?Math.round((C.auto.ovr-teamOvr(S))*10)/10:0,C.m==="form"
      ?'<button class="ft-fm'+(SQ_FORMS[C.f]===S.form?' now':'')+'" data-act="cabok"><small>FORMATION</small><b'+(formName(SQ_FORMS[C.f]).length>11?' class="lg"':'')+'>'+formName(SQ_FORMS[C.f])+'</b></button>'
      :'<button class="ft-fm now" data-act="cabgo" data-v="form"><small>FORMATION</small><b'+(formName(S.form).length>11?' class="lg"':'')+'>'+formName(S.form)+'</b></button>',"ggopen");
}
function squadCabHtml(){
  const S=CL.S, C=cabSt(); fillLayout(S);
  const on=S.sq.slice(0,11), bench=S.sq.slice(11);
  const gh=C.m==="form"?FORMS[SQ_FORMS[C.f]].map((p,i)=>{ const q=sqPos(p[0],p[1],i===0); return '<i class="cab-gh" style="left:'+q.l.toFixed(2)+'%;top:'+q.t.toFixed(2)+'%"></i>'; }).join(""):'';
  const out=C.m==="form"&&C.auto?C.auto.out:[];
  // ヘッダにメニュー(→docs/61 §61.3)。映像の下は試合と同じ KP の帯
  // 上は HOME と同じヘッダ、その下に小さなタブ(→docs/61 §61.3)
  return '<div class="cab-disp">'+homeHeadHtml()+
    '<nav class="subtabs cab-menu">'+CAB_MENU.map(([k,l],j)=>'<button class="'+(C.m===k?'on':'')+(C.m==="home"&&C.i===j&&k!=="home"?' cur':'')+'" data-act="cabgo" data-v="'+k+'">'+l+'</button>').join("")+'</nav>'+
    '<div class="cab-view">'+cabViewHtml(S,C)+'</div>'+
    '</div><div class="cab-deck"><div class="sq-3col sq-2col">'+
    '<div class="sq-pitch'+(C.m==="set"&&C.r===0?' kpmode':C.m==="set"?' setmode':'')+'" id="sqPitch">'+
    '<i class="pm half"></i><i class="pm circ"></i><i class="pm pa top"></i><i class="pm pa bot"></i><i class="pm ga top"></i><i class="pm ga bot"></i>'+pitchPrintHtml()+
    (CL.noLinks?'':sqLinksSvg())+gh+on.map((id,i)=>sqTokenHtml(id,i,true).replace('class="sqc ','class="sqc '+
      (C.m==="set"&&C.r===0&&!styleOfCard(CARDS[id])?'dim ':'')+(C.m==="set"&&C.set[CAB_ROWS[C.r]]===id?'cand ':'')+(out.includes(id)?'aout ':''))).join("")+
    '</div><div class="sq-side"><div class="sq-bench"><span class="lbl">SUB</span>'+bench.map((id,j)=>sqTokenHtml(id,11+j,false).replace('class="sqc ','class="sqc '+(C.m==="form"&&C.auto&&C.auto.inn.includes(id)?'ain ':''))).join("")+'</div></div></div></div>'+
    cabPadHtml();
}
/** 試合と同じ操作の台(見た目は #pad の決まりを build.py が #cpad に写す) */
function cabPadHtml(noKp,kpLabel,kpAct){
  return '<div id="cpad"><div class="cross">'+
    '<button class="btn tac up" data-act="cabk" data-k="up" aria-label="上"></button><button class="btn tac lf" data-act="cabk" data-k="left" aria-label="左"></button>'+
    '<button class="btn tac md" data-act="none" tabindex="-1" aria-hidden="true"></button>'+
    '<button class="btn tac rt" data-act="cabk" data-k="right" aria-label="右"></button><button class="btn tac dn" data-act="cabk" data-k="down" aria-label="下"></button></div>'+
    '<div class="mid"><button class="btn btn-kp'+(kpLabel?' lbl':'')+(!noKp&&!kpAct&&cabSt().m==="set"&&cabSt().r===0?' on':'')+'" data-act="'+(noKp?'none':kpAct||'cabkp')+'"'+(noKp?' disabled':'')+'>'+(kpLabel||'KP')+'</button></div>'+
    '<div class="act"><button class="btn btn-shoot" data-act="cabok" aria-label="決定">OK</button><button class="btn btn-keeper" data-act="cabback" aria-label="戻る">BACK</button></div></div>';
}
/** 盤面の大きさを試合と同じ式で(→docs/61。board.js の fitBoard) */
function cabFit(){
  const m=document.querySelector("#club .cl-main.cabm"); if(!m)return;
  const dk=m.querySelector(".cab-deck"), p=m.querySelector(".sq-pitch"), sd=m.querySelector(".sq-side"); if(!dk||!p||!sd)return;
  const P=TUNING.play, bw=TUNING.view.cabBench, top=TUNING.view.cabTop, dw=dk.clientWidth, dh=dk.clientHeight-top-P.boardFoot;
  const w=Math.min(dw-2*bw,Math.round(dh*P.boardAspect)), bh=Math.min(dh,Math.round(w/P.boardAspect));
  const set=(el,o)=>{ for(const k in o)el.style.setProperty(k,o[k],"important"); };   // SQUAD の盤面の決まり(幅・比率)より強く
  set(p,{ width:w+"px", height:bh+"px", "margin-left":Math.round((dw-w-bw)/2)+"px", "margin-top":top+"px", "aspect-ratio":"auto" });   // 盤面と控えをひとまとめに中央へ(試合と同じ位置)
  set(sd,{ width:bw+"px", "flex-basis":bw+"px", height:bh+"px", "margin-top":top+"px" });
}
window.addEventListener("resize",()=>cabFit());
/* ---- チーム練習の筐体(→docs/61 §61.4) ----
 * 右のホイールで 練習する/休養する → 強さ → 練習 の順に選ぶ。左のレーダーと OVR は、カーソルの練習のあとの見込み */
const TR_STEPS=["TRAINING","COACHING","SCOUT","TACTICS"];
/** 1段目は練習量と休養を1つのホイールに(上から ハード・普通・軽め・休養)。TR_INT は行 → CL.int */
const TR_INT=[2,1,0], TR_M0=["ハードな練習","練習","軽めの練習","休養"], TR_M0E=["HARD","NORMAL","LIGHT","REST"];
const trSt=()=>CL.tr||(CL.tr={ lv:0, m:Math.max(0,TR_INT.indexOf(CL.int==null||CL.int<0?1:CL.int)), wd:0 });
/** いまの段の選択肢の数と、カーソル */
function trCur(S,T){ if(T.lv===0)return [TR_M0.length,T.m]; return [trainOptions(S).length,CL.trSel==null?0:CL.trSel]; }
function trSet(S,T,v){ if(T.lv===0)T.m=v; else CL.trSel=v; }
/** 十字: 上下は選ぶもの、左右は情報の窓のページ(→docs/62 §62.3) */
function trKey(k){
  const S=CL.S, T=trSt();
  if(k==="left"||k==="right"){ ipLR(k); return; }
  const [n,c]=trCur(S,T); if(n<2)return;
  const d=k==="up"?-1:1, v=wStep(n,c,d); if(v===c)return; trSet(S,T,v); T.wd=d; sndUi("tap"); showClub(true);
}
function trOk(){
  const S=CL.S, T=trSt();
  if(T.lv===0){ if(T.m===3){ CL.tr=null; const b=document.createElement("button"); b.dataset.act="rest"; onClubClick({ target:b }); return; }
    CL.int=TR_INT[T.m]; T.lv=1; if(CL.trSel==null){ const r=(!S.briefOff&&briefOf(S)||{}).rec||{}; CL.trSel=r.train!=null?r.train:0; } T.wd=0; sndUi("tap"); showClub(true); return; }
  CL.tr=null; const b=document.createElement("button"); b.dataset.act="trgo"; onClubClick({ target:b });
}
/** 黄色: 秘書のおすすめ(休養・練習)へ */
function trAdvice(){
  const S=CL.S, T=trSt(), R=cabRec(S);
  if(T.lv===0&&R.rest)return ()=>{ T.wd=wDir(TR_M0.length,T.m,3); T.m=3; sndUi("tap"); showClub(true); };
  if(T.lv===0&&R.train!=null)return ()=>{ sndUi("tap"); showClub(true); };   // 練習量を選ぶ間は話すだけ
  if(T.lv===1&&R.train!=null)return ()=>{ const n=trainOptions(S).length; T.wd=wDir(n,CL.trSel||0,R.train); CL.trSel=R.train; sndUi("tap"); showClub(true); };
  return false;
}
function trBack(){
  const T=trSt();
  if(ipBack())return;
  if(T.lv>0){ T.lv--; CL.trSel=null; T.wd=0; sndUi("tap"); showClub(true); return; }
  CL.tr=null; const b=document.createElement("button"); b.dataset.act="home"; onClubClick({ target:b });
}
/** 盤面(SQUAD の筐体と同じ形)。o(id) … sqTokenHtml の4つめ */
function cabBoardHtml(o,cls,extra){
  const S=CL.S, xi=S.sq.slice(0,11), bench=S.sq.slice(11); fillLayout(S);
  return '<div class="cab-deck"><div class="sq-3col sq-2col"><div class="sq-pitch cab-bp'+(cls?' '+cls:'')+'">'+
    '<i class="pm half"></i><i class="pm circ"></i><i class="pm pa top"></i><i class="pm pa bot"></i><i class="pm ga top"></i><i class="pm ga bot"></i>'+pitchPrintHtml()+(extra||'')+
    xi.map((id,i)=>sqTokenHtml(id,i,true,o(id))).join("")+'</div>'+
    '<div class="sq-side"><div class="sq-bench"><span class="lbl">SUB</span>'+bench.map((id,j)=>sqTokenHtml(id,11+j,false,o(id))).join("")+'</div></div></div></div>';
}
/** 準備のヘッダ: 試合中のヘッダと同じ形で、次の試合のマッチアップ(左に大会、真ん中に 自分 VS 相手、右に GAME)。→docs/61 §61.1 */
function prepHudHtml(){
  const S=CL.S, fx=CL.fx, me=myTeam(S), t=TEAMS[fx.opp], en=compEn(fx);
  return '<header class="cab-hud"><div class="mu"><b>'+en.name+'</b>'+(en.round?'<i>'+en.round+'</i>':'')+'</div>'+
    '<div class="sb"><i class="em">'+emblemSvg(me,22)+'</i><b class="tn">'+me.short+'</b><span class="vs">VS</span><b class="tn">'+t.short+'</b><i class="em">'+emblemSvg(Object.assign({ id:fx.opp },t),22)+'</i></div>'+
    '<div class="clk"><small>GAME</small><b>'+fx.no+'</b></div></header>';
}
/* ---- 情報の窓(→docs/62 §62.2): ディスプレイの左。ページを十字の左右で切り替え、盤面の選手を押すとその選手 ---- */
const IP_PAGES={ train:["team","growth"], comm:["team","growth"], scout:["matchup","adv"], strat:["team","cond"] };
const IP_LB={ team:"TEAM", growth:"GROWTH", matchup:"MATCH UP", cond:"CONDITION", adv:"ADVANTAGE" };
const ipKey=()=>CL.S.g.step==="train"?"train":CL.strat?"strat":CL.scout?"scout":"comm";
function ipSt(){ const k=ipKey(); if(!CL.ip||CL.ip.k!==k)CL.ip={ k, page:0, pl:null }; return CL.ip; }
function ipLR(k){ const I=ipSt(), n=IP_PAGES[I.k].length; I.page=I.pl?(k==="left"?n-1:0):((I.page+(k==="left"?-1:1))+n)%n; I.pl=null; sndUi("tap"); showClub(true); }
function ipBack(){ const I=ipSt(); if(!I.pl)return false; I.pl=null; sndUi("tap"); showClub(true); return true; }
/** pages … { ページ名: ()=>html }。o = { gain(id) → [個人, 特殊] の ▲ の数, sign(id), extra(id) → 足す行 } */
function ipHtml(S,pages,o){
  const I=ipSt(), keys=IP_PAGES[I.k], pl=I.pl&&S.g.pl[I.pl]?I.pl:null, page=keys[Math.min(I.page,keys.length-1)];
  if(!pl)I.pl=null;
  const n=keys.length, pi=keys.indexOf(page), ar=(d,t)=>'<button class="ar" data-act="ippg" data-v="'+((pi+d+n)%n)+'" aria-label="'+t+'">'+t+'</button>';
  const dots='<div class="pg-dots">'+(pl?'<button class="plx" data-act="ippl" data-id="'+pl+'">PLAYER<i>×</i></button>':
    ar(-1,'◀')+keys.map((p,j)=>'<button class="'+(p===page?'on':'')+'" data-act="ippg" data-v="'+j+'">'+IP_LB[p]+'</button>').join("")+ar(1,'▶'))+'</div>';
  return (pl?ipPlayerHtml(S,pl,o||{}):pages[page]())+dots;
}
/** 窓の一覧の伸び: 3つの枠に灯る数(赤は個人・青は特殊) */
const ipLed=(n,sp)=>'<i class="led'+(sp?' sp':'')+'">'+[0,1,2].map(k=>'<u'+(k<n?' class="on"':'')+'></u>').join("")+'</i>';
function ipPlayerHtml(S,id,o){
  const c=CARDS[id], g=S.g.pl[id], [gi,gs]=o.gain?o.gain(id):[0,0], cc=growCard(S,c), sg=o.sign?o.sign(id):hasSign(S,id);
  const row=(lb,v)=>'<div class="pr"><small>'+lb+'</small>'+v+'</div>';
  return '<div class="cab-l pg-pl"><div class="pp-h"><b class="no">'+c.no+'</b><i class="po">'+c.pos+'</i><b class="pn">'+nameOf(c)+'</b>'+(sg?'<em class="sg">'+BUB+'</em>':'')+'<span class="ov"><small>OVR</small>'+Math.round(statTotal(cc))+'</span></div>'+
    row('個人',starRow(g.is,"is",g.q)+(o.gain?ipLed(gi):''))+row('特殊',starRow(g.ss,"ss",g.sq)+(o.gain?ipLed(gs,1):''))+
    row('調子','<em class="mtg m'+g.mot+'">'+MOT_EN[g.mot]+'</em>'+stmGaugeHtml(g))+
    row('信頼','<span class="tx">'+TRUST_LABEL[Math.min(TRUST_LABEL.length-1,trustLv(g))]+'</span>')+(o.extra?o.extra(id,row):'')+'</div>';
}
/** GROWTH: 話がある選手・よく伸びる選手を上に。★は個人(黄)と特殊(青) */
function ipGrowthHtml(S,o){
  const gain=o.gain||(()=>[0,0]), sign=o.sign||(id=>hasSign(S,id));
  const ids=S.sq.filter(id=>S.g.pl[id]), sc=id=>{ const [i,s]=gain(id), g=S.g.pl[id]; return (o.gain?(i+s)*100+i:(sign(id)?100:0))+(g.q||g.sq?5:0)+(g.is+g.ss)*0.1; };
  return '<div class="cab-l pg-gr">'+ids.slice().sort((a,b)=>sc(b)-sc(a)).slice(0,7).map(id=>{ const g=S.g.pl[id], c=CARDS[id], [i,s]=gain(id);
    return '<button class="gr'+(i+s?' up':'')+'" data-act="ippl" data-id="'+id+'"><b class="no">'+c.no+'</b><span class="pn">'+nameOf(c)+'</span><em class="sg">'+(sign(id)?BUB:'')+'</em>'+
      '<i class="st is'+(g.is>=5?' aw':'')+'">★'+g.is+'</i><i class="st ss'+(g.ss>=5?' aw':'')+'">★'+g.ss+'</i><span class="gw">'+ipLed(i)+ipLed(s,1)+'</span></button>'; }).join("")+'</div>';
}
/**
 * ADVANTAGE(視察。→docs/62 §62.9): 相手を上回る軸ごとに、軸の力(自軍 − 相手)と、その軸を担う先発(GK を除く)とその軸の力。
 * 上回る軸が無いときは、差のいちばん小さい軸を灰色で。行は光らせない
 */
function ipAdvHtml(S,R,hl,bestAx){
  const ax=RADAR_AX.slice().sort((a,b)=>(R.mpw[b]-R.opw[b])-(R.mpw[a]-R.opw[a]));
  let up=ax.filter(a=>hl[a]==="u"); const none=!up.length; if(none)up=ax.slice(0,1);
  const xi=S.sq.slice(1,11), pw=id=>axisPowerOf([growCard(S,CARDS[id])]);
  up=up.slice(0,3); const rows=[], slot=up.map(()=>1); for(let k=7-up.length*2,i=0;k>0&&up.length;k--,i=(i+1)%up.length)if(slot[i]<3)slot[i]++;
  up.forEach((a,i)=>{
    const d=R.mpw[a]-R.opw[a], who=xi.filter(id=>bestAx(id)===a);
    const ids=(who.length?who:xi.slice()).sort((x,y)=>pw(y)[a]-pw(x)[a]).slice(0,slot[i]);
    rows.push('<div class="av-h'+(none?' dn':'')+'"><b>'+AXIS_ABBR[a]+'</b><span>'+R.mpw[a].toFixed(1)+'<i>-</i>'+R.opw[a].toFixed(1)+'</span><em>'+(d>=0?'+':'')+d.toFixed(1)+'</em></div>');
    for(const id of ids){ const c=CARDS[id];
      rows.push('<button class="gr av" data-act="ippl" data-id="'+id+'"><b class="no">'+c.no+'</b><span class="pn">'+nameOf(c)+'</span><em class="av-v">'+pw(id)[a].toFixed(1)+'</em></button>'); }
  });
  return '<div class="cab-l pg-gr pg-av">'+rows.join("")+'</div>';
}
/** CONDITION: 調子と疲れ。気になる選手(ケガ・不調・疲れ)を上に */
function ipCondHtml(S){
  const ids=S.sq.filter(id=>S.g.pl[id]), sc=id=>{ const g=S.g.pl[id]; return g.mot*4+batteryOf(g)+(S.sq.indexOf(id)<11?0:20); };
  return '<div class="cab-l pg-gr pg-cd">'+ids.slice().sort((a,b)=>sc(a)-sc(b)).slice(0,7).map(id=>{ const g=S.g.pl[id], c=CARDS[id];
    return '<button class="gr'+(S.sq.indexOf(id)<11?'':' bn')+'" data-act="ippl" data-id="'+id+'"><b class="no">'+c.no+'</b><span class="pn">'+nameOf(c)+'</span><em class="mtg m'+g.mot+'">'+MOT_EN[g.mot]+'</em>'+stmGaugeHtml(g)+'</button>'; }).join("")+'</div>';
}
/**
 * 段の帯(→docs/62 §62.3): 左に4段の進み(済んだ段は ✓。戻れる段は押せる)と今の段の名前、右端にいつも「次の段 ›」。
 * cta = { act, on } … on のときだけ押せる
 */
function cabStepBar(no,cta){
  const back=i=>i+1<no&&(i===2||(i===1&&commLeft(CL.S)>0));
  const pips=TR_STEPS.map((t,i)=>'<button class="pip'+(i+1===no?' on':'')+(i+1<no?' done':'')+'" '+(back(i)?'data-act="stepto" data-v="'+(i+1)+'"':'data-act="none" tabindex="-1"')+' aria-label="'+t+'">'+(i+1<no?'✓':i+1)+'</button>').join("");
  const nx=TR_STEPS[no]||"KICK OFF";
  return prepHudHtml()+'<nav class="cab-steps"><span class="pips">'+pips+'</span><b class="now">'+TR_STEPS[no-1]+'</b>'+(no===3?'':'<button class="say-sw'+(CL.S.briefOff?'':' on')+'" data-act="brieftg" role="switch" aria-checked="'+!CL.S.briefOff+'" aria-label="秘書のおすすめ">'+secAv(CL.S)+'<i><u></u></i></button>')+
    '<button class="cta'+(cta.on?' on':'')+(cta.hot?' hot':'')+(cta.arm?' arm':'')+'" data-act="'+(cta.on?cta.act:'none')+'"'+(cta.on?'':' disabled')+'>'+nx+'<i>›</i></button></nav>';
}
/* ---- コーチングの筐体(→docs/61 §61.5) ----
 * 右のホイールで種類を選び、盤面の選手を押す。会話はディスプレイの左、返事は右の板(十字で選び、赤で答える) */
const CM_KINDS=Object.keys(COMM_UI), CM_EN={ ind:"PERSONAL", meet:"MEETING", lounge:"LOUNGE", talk:"MEDICAL" };
const cmSt=()=>CL.cm||(CL.cm={ wd:0, a:0 });
const cmTalking=()=>!!(CL.chat||(COMM_UI[CL.comm]&&CL.pick.length===COMM_UI[CL.comm].n));
/* ---- 会話が順番に届く(→docs/62 §62.19): 相手の「…」→ 言葉 → 次の人。返事の候補は最後。押すか十字・赤で残りを一度に出す ---- */
let chT=0;
const chItems=()=>[...document.querySelectorAll("#club .cabm .cm-view .ch-log>.cm:not(.typ),#club .cabm .cm-view .ch-acts")];
function chBind(){
  clearTimeout(chT);
  const v=document.querySelector("#club .cabm .cab-view.cm-view:not(.mvo)"); if(!v||!cmTalking()){ CL.chR=null; return; }
  const k=CL.cmKey+":"+CL.S.g.cn, n=chItems().length;
  if(!CL.chR||CL.chR.k!==k)CL.chR={ k, n:CL.chat?CL.chat.who.length:0 };   // 答えたあとは、選手の最初の言葉はもう出ている
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)CL.chR.n=n;
  if(CL.chR.n>=n)return;
  v.addEventListener("click",chSkip);
  chItems().forEach((e,i)=>e.classList.toggle("wait",i>=CL.chR.n));
  chStep(true);
}
/** 次の1つ。相手の言葉の前は「…」を出しておく */
function chStep(first){
  const R=CL.chR, V=TUNING.view.chat, e=R&&chItems()[R.n]; if(!e)return;
  const log=e.closest(".ch-log"), me=e.classList.contains("me"), acts=e.classList.contains("ch-acts"), end=()=>{ log.scrollTop=log.scrollHeight; };
  let ty=null;
  const show=()=>{ if(!e.isConnected||CL.chR!==R)return; if(ty)ty.remove(); e.classList.remove("wait"); e.classList.add("pop"); R.n++; end(); if(!acts)sndUi("pop"); chStep(); };
  if(me||acts){ chT=setTimeout(show,me?V.me:V.act); return; }
  chT=setTimeout(()=>{ if(!e.isConnected||CL.chR!==R)return;
    ty=e.cloneNode(true); ty.classList.remove("wait"); ty.classList.add("typ"); ty.setAttribute("aria-hidden","true"); ty.querySelector("p").innerHTML="<i></i><i></i><i></i>"; log.insertBefore(ty,e); end();
    chT=setTimeout(show,Math.min(V.max,V.type+V.per*e.querySelector("p").textContent.length)); },first?V.first:V.gap);
}
/** 残りを一度に出す。まだ途中だったら true */
function chSkip(){
  const R=CL.chR, L=chItems(); if(!R||R.n>=L.length)return false;
  clearTimeout(chT); R.n=L.length; document.querySelectorAll("#club .cabm .cm.typ").forEach(x=>x.remove()); L.forEach(x=>x.classList.remove("wait"));
  const g=document.querySelector("#club .cabm .ch-log"); if(g)g.scrollTop=g.scrollHeight; return true;
}
function cmActs(){ return [...document.querySelectorAll("#club .cabm .ch-acts button")]; }
function cmKey(k){
  const S=CL.S, M=cmSt();
  if(cmTalking()){ if(chSkip())return; const n=cmActs().length; if(n<2)return; M.a=M.a<0?0:(M.a+(k==="up"||k==="left"?-1:1)+n)%n; sndUi("tap"); showClub(true); return; }   // 最初は枠なし。十字を押すと出る
  if(k==="left"||k==="right"){ ipLR(k); return; }
  if(!commLeft(S))return;
  const n=CM_KINDS.length, d=k==="up"?-1:1, c=Math.max(0,CM_KINDS.indexOf(CL.comm)), v=wStep(n,c,d); if(v===c)return;
  CL.comm=CM_KINDS[v]; CL.pick=[]; M.wd=d; sndUi("tap"); showClub(true);
}
function cmOk(){
  if(cmTalking()){ if(chSkip())return; const M=cmSt(), bs=cmActs(); if(M.a<0){ if(bs.length>1){ M.a=0; sndUi("tap"); showClub(true); return; } M.a=0; } const b=bs[M.a]; if(b)onClubClick({ target:b }); return; }
  if(!commLeft(CL.S)){ const b=document.createElement("button"); b.dataset.act="strat"; onClubClick({ target:b }); }
}
function cmBack(){
  const b=document.createElement("button");
  if(CL.chat){ if(document.querySelector("#club .cabm .cr.prop"))return; b.dataset.act="chatok"; }   // 選手の提案には答えてから
  else if(CL.pick.length){ if(CL.pick.length===1&&CL.comm==="lounge"){ CL.pick=[]; showClub(true); return; } b.dataset.act="chatx"; }
  else { if(ipBack())return; b.dataset.act="home"; }
  onClubClick({ target:b });
}
/** 黄色: 秘書のおすすめの種類へ */
function cmAdvice(){
  const S=CL.S, R=cabRec(S); if(cmTalking()||!commLeft(S)||!R.comm)return false;
  return ()=>{ const n=CM_KINDS.length; cmSt().wd=wDir(n,Math.max(0,CM_KINDS.indexOf(CL.comm)),CM_KINDS.indexOf(R.comm)); CL.comm=R.comm; CL.pick=[]; sndUi("tap"); showClub(true); };
}
/** ディスプレイの下の帯: 左に OVR、右にその段の数字(練習のメーター・残りの回数)。→docs/62 §62.12 */
const cabFootHtml=(ovr,d,r,act)=>'<div class="cab-foot"><span class="fo"'+(act?' data-act="'+act+'"':'')+'><small>'+(d?'<i class="dv '+(d>0?'u':'d')+'">'+(d>0?'▲':'▼')+Math.abs(d).toFixed(1)+'</i>':'')+'OVR</small><b>'+ovr.toFixed(1)+'</b></span><div class="fr">'+r+'</div></div>'+cabSayHtml();
/** コーチングの残りの回数の吹き出し。残りは「…」入り、使ったぶんは輪郭だけ。次に使う1つは「…」が動く(→docs/62 §62.18) */
const cmBud=(on,next)=>'<svg class="bud'+(on?' on':'')+(next?' nx':'')+'" viewBox="0 0 34 26" aria-hidden="true"><path d="M6 2h24.5a2 2 0 0 1 2 2.4l-2.3 12a2 2 0 0 1-2 1.6H14l-6.5 6 1-6H4a2 2 0 0 1-2-2.4l2-12A2 2 0 0 1 6 2z"/>'+(on?'<circle cx="11.5" cy="10" r="2"/><circle cx="17.5" cy="10" r="2"/><circle cx="23.5" cy="10" r="2"/>':'')+'</svg>';
/* ---- 秘書のひと言: おすすめがあるとき、ディスプレイの下の端に顔つきで出て、しばらくで引っ込む。ADVICE でもう一度話す(→docs/62 §62.18) ---- */
function cabSayOf(){
  const S=CL.S; if(!S||!S.g||S.briefOff||CL.flow!=="prep"||CL.tab!=="home"||CL.scout||CL.mu||cmTalking()||(CL.strat&&tcSt().open))return null;
  if(!CL.strat&&S.g.step!=="train"&&!commLeft(S))return null;
  const B=briefOf(S); return B&&B.t&&Object.keys(B.rec||{}).length?{ k:S.played+":"+briefStep(S)+":"+B.t, t:B.t }:null;
}
/** もう一度話してもらう(次に描くときに出る) */
const cabSayAgain=()=>{ CL.say=null; };
function cabSayHtml(){
  const B=cabSayOf(), now=Date.now(); if(!B)return "";
  const first=!CL.say||CL.say.k!==B.k; if(first)CL.say={ k:B.k, until:now+TUNING.view.sayMs };
  if(CL.say.until<=now)return "";
  return '<button class="cab-say'+(first?' in':'')+'" data-act="sayclose">'+secAv(CL.S)+'<span><small>'+secOf(CL.S).name+'</small><b>'+B.t+'</b></span></button>';
}
/** 時間が来たら(押したら)引っ込める */
function cabSayOut(){ const e=document.querySelector("#club .cab-say"); if(CL.say)CL.say.until=0; if(e){ e.classList.remove("in"); e.classList.add("out"); setTimeout(()=>e.remove(),220); } }
let cabSayT=0;
function cabSayBind(){ clearTimeout(cabSayT); if(CL.say&&document.querySelector("#club .cab-say"))cabSayT=setTimeout(cabSayOut,Math.max(0,CL.say.until-Date.now())); }
function commCabHtml(){
  const S=CL.S, M=cmSt(), left=commLeft(S), max=TUNING.grow.comm.max, BRF=(!S.briefOff&&briefOf(S)||{}).rec||{};
  if(!CL.comm&&left){ CL.comm=BRF.comm||"ind"; CL.pick=[]; }
  const talking=cmTalking(), U=COMM_UI[CL.comm];
  let view;
  if(talking){
    const ch=commChatHtml();
    const key=(CL.chat?"r":"q")+CL.pick.join(); if(CL.cmKey!==key){ CL.cmKey=key; M.a=-1; }
    // 返事の候補はチャットの流れの最後に(右に別の板を作らない)
    const at=ch.lastIndexOf('</div><div class="ch-acts">'), body=at<0?ch:ch.slice(0,at)+'<div class="ch-acts" data-cur="'+M.a+'">'+ch.slice(at+27,-6)+'</div></div>';
    view='<div class="cab-view cm-view talk"><i class="ch-bg" style="background-image:'+emblemTileUri(myTeam(S))+'"></i>'+body+'</div>';   // チームのロゴを互い違いに敷く(ロッカールームと同じ柄。→docs/62 §62.19)
  }else{
    CL.cmKey=null;
    const G=S.g.graph, R=TUNING.grow.graph, cur={}; for(const a in G)cur[a]=G[a]/R.max;
    const rd=radarSvg([cabGraphLayer(S,cur)],{ gold:S.g.gold, noGl:true, cls:"cab-radar"+cabGoldCls(S) });
    M.wd=0;
    // 左: 情報の窓(TEAM / GROWTH / 選手)。GROWTH の吹き出しは選んでいる種類の話
    const sign=id=>!!(left&&CL.comm&&commSign(S,id,CL.comm));
    const l=ipHtml(S,{ team:()=>'<div class="cab-l pg-tm"><b class="rd-ttl">TEAM SPEC</b><span class="cab-rd">'+rd+'</span></div>', growth:()=>ipGrowthHtml(S,{ sign }) },{ sign });
    // 右: 残りの回数と、4つの種類のボタン(→docs/62 §62.3)
    const btn=k=>{ const sg=left&&Object.keys(S.g.pl).some(id=>commSign(S,id,k));
      return '<button class="to'+(k===CL.comm&&left?' cur':'')+'" data-act="cmrow" data-v="'+CM_KINDS.indexOf(k)+'"'+(left?'':' disabled')+'><b>'+COMM_LABEL[k]+'</b>'+(sg?'<em class="sg">'+BUB+'</em>':'')+'<small>'+commFacHtml(S,k)+'</small></button>'; };
    view='<div class="cab-view tr-view">'+l+
      '<div class="cab-r m-tr"><div class="tr-opts cm-opts'+(left?'':' spent')+'">'+CM_KINDS.map(btn).join("")+'</div></div>'+
      cabFootHtml(teamOvr(S),0,'<div class="cm-rest'+(left?'':' out')+'"><small>TALK</small><span class="cm-buds" role="img" aria-label="残り'+left+'回">'+Array.from({ length:max },(_,i)=>cmBud(i<left,i===left-1)).join("")+'</span></div>')+'</div>';
  }
  // 盤面: 種類ごとの札(★・吹き出し・ラウンジの関係)。話している間と、回数が尽きたら押せない
  const first=CL.comm==="lounge"&&CL.pick.length?CL.pick[0]:null, pickable=left&&!talking;
  const o=id=>{ const g=S.g.pl[id]; if(!g)return { act:"none" };
    return { act:pickable?"pick":"none", info:U&&U.info?U.info(g,id):"", hi:CL.pick.includes(id),
      sign:first?id!==first&&linkSign(S,first,id):commSign(S,id,CL.comm), stars:CL.comm==="ind"?"is":CL.comm==="meet"?"ss":null }; };
  const L=fillLayout(S), xi=S.sq.slice(0,11);
  const links=first&&L[first]&&xi.includes(first)?loungeLinksSvg(first,xi.filter(id=>S.g.pl[id]),L):'';
  return '<div class="cab-disp">'+cabStepBar(2,{ act:"strat", on:true, hot:!left, arm:!!CL.armPlay })+view+'</div>'+cabBoardHtml(o,'cm-pitch',links)+cabAdvicePad(cmAdvice());
}
function trainCabHtml(){
  const S=CL.S, T=trSt(), fx=CL.fx, comp=COMPS[fx.comp], opts=trainOptions(S);
  const rest=T.lv===0&&T.m===3, sel=T.lv===1&&CL.trSel!=null&&opts[CL.trSel];
  const pv=sel?trainPreview(S,CL.trSel,CL.int):null, G=S.g.graph, R=TUNING.grow.graph, cur={}, aft={}, hl={}, delta={};
  for(const a in G){ cur[a]=G[a]/R.max; if(pv){ aft[a]=pv.graph[a]/R.max; const dd=pv.graph[a]-G[a]; if(Math.abs(dd)>=0.05){ hl[a]=dd>0?"u":"d"; delta[a]=dd; } } }
  // 練習量を選ぶ間は、伸びしろを光の輪で(強いほど外へ広がり、速く脈打つ。グラフが満ちた軸は広がらない)
  const N=TUNING.grow.int, kMax=Math.max(...N.k), iNow=T.lv===0?(rest?-1:TR_INT[T.m]):CL.int, kr=iNow<0?0:N.k[iNow]/kMax;
  const aura={}; for(const a in cur)aura[a]=Math.min(1,cur[a]+(1-cur[a])*0.3*kr);
  const auraL=T.lv===0&&kr>0?[{ v:aura, color:"#d7192f", fill:"#d7192f", op:0.1, cls:"aura a"+iNow }]:[];
  // 練習のあとの見込みは赤の点線(→docs/62 §62.1)
  const rd=radarSvg(auraL.concat([cabGraphLayer(S,cur)]).concat(pv&&Object.keys(hl).length?[{ v:aft, color:"#d7192f", fill:"#d7192f", op:0.12, cls:"pv" }]:[]),{ hl, delta, gold:S.g.gold, noGl:true, cls:"cab-radar"+cabGoldCls(S) });
  const ovr=teamOvr(S), dO=pv?Math.round((graphOvr(pv.graph,pv.gold||S.g.gold)-graphOvr(G,S.g.gold))*10)/10:0;
  // 伸び方の ▲(1〜3)。個人は赤・特殊は青(→docs/62 §62.2。進みの % は出さない)
  const mxI=pv?Math.max(0,...Object.values(pv.pl).map(x=>x.ind)):0, mxS=pv?Math.max(0,...Object.values(pv.pl).map(x=>x.sp)):0;
  const tier=(v,m)=>v>0.0005&&m>0?(v>=m*0.8?3:v>=m*0.5?2:1):0;   // いちばん伸びる選手との比で3段
  const gainOf=id=>{ const p=pv&&pv.pl[id]; return p?[tier(p.ind,mxI),tier(p.sp,mxS)]:[0,0]; };
  // 右: 練習量は4つのボタン、練習の種類はホイール(→docs/62 §62.3)
  const [n,c]=trCur(S,T), d=T.wd||0; T.wd=0;
  let r;
  if(T.lv===0){
    r='<div class="tr-opts">'+TR_M0.map((lb,j)=>'<button class="to'+(j===3?' rs':'')+(j===T.m?' cur':'')+'" data-act="'+(j===T.m?'cabok':'trrow')+'" data-v="'+j+'"><b>'+lb+'</b>'+'<small>'+TR_M0E[j]+'</small></button>').join("")+'</div>';
  } else {
    const cell=(j,o)=>{ const x=opts[j], st=htStars(S,x.sp), lb=trainLabel(x), sub=!x.ev&&st?st:x.sp<0&&!x.ev?AXIS_ABBR[PARAM_AXIS[x.param]]:'', cls=(x.sp>=0?' sp':'')+(x.ev?' ev':'');
      const inner='<span class="nm'+cls+'"><b class="tn">'+lb+'</b>'+'<small class="tc">'+sub+'</small></span>';
      return o===0?'<button class="row" data-act="cabok">'+inner+'</button>':'<button class="row" data-act="trrow" data-v="'+j+'">'+inner+'</button>'; };
    r='<button class="cab-crumb" data-act="cabback"><i>'+TR_M0[TR_INT.indexOf(CL.int)]+'</i></button>'+cabWheel(n,c,d,cell,' trw');
  }
  // 練習量のメーター: 伸びしろ(GROWTH)と体力(STAMINA)。前の値から今の値へ伸び縮みする
  const fMax=Math.max(...N.fat), fr=iNow<0?0:N.fat[iNow]/fMax, pg=T.pg!=null?T.pg:kr, ps=T.ps!=null?T.ps:fr; T.pg=kr; T.ps=fr;
  const bar=(cls,lb,f,t,val)=>'<div class="mt '+cls+'"><small>'+lb+'</small><span class="bar"><u style="--f:'+(f*100).toFixed(0)+'%;--t:'+(t*100).toFixed(0)+'%"></u></span><b>'+val+'</b></div>';
  const meter='<div class="tr-meter lv'+(iNow<0?'r':iNow)+'">'+bar('g',"GROWTH",pg,kr,iNow<0?'—':'×'+N.k[iNow].toFixed(1))+
    (iNow<0?'<div class="mt s rec"><small>STAMINA</small><span class="bar"><u style="--f:0%;--t:100%"></u></span><b>RECOVER</b></div>':bar('s',"STAMINA",ps,fr,fr?'−'+Math.round(N.fat[iNow]*100)+'%':'±0'))+'</div>';
  // 左: 情報の窓(→docs/62 §62.2)
  const tm=()=>'<div class="cab-l pg-tm"><b class="rd-ttl">TEAM SPEC</b><span class="cab-rd">'+rd+'</span></div>';
  const l=ipHtml(S,{ team:tm, growth:()=>ipGrowthHtml(S,{ gain:gainOf }) },{ gain:gainOf }), pl=ipSt().pl;
  // 盤面: 練習の種類を選んでいる間は伸び方の ▲。押すと情報の窓がその選手。疲れの見込みで電池(休養は回復の見込み)
  if(rest){ const Tt=JSON.parse(JSON.stringify(S)); doRest(Tt); CL.batTo={}; CL.fatTo={}; CL.motTo={}; for(const id in S.g.pl){ const b=Tt.g.pl[id]||S.g.pl[id]; CL.batTo[id]=batteryOf(b); CL.fatTo[id]=b.fat||0; CL.motTo[id]=b.mot; } }
  else { const add=N.fat[T.lv===0?TR_INT[T.m]:CL.int]||0; if(add>0){ CL.batTo={}; CL.fatTo={}; for(const id in S.g.pl){ const g=S.g.pl[id]; CL.fatTo[id]=Math.min(N.fatMax,g.fat+add); CL.batTo[id]=batteryOf({ fat:CL.fatTo[id] }); } } }
  const board=cabBoardHtml(id=>({ act:"ippl", hi:id===pl, stars:null }),'tr-pitch');
  CL.batTo=null; CL.fatTo=null; CL.motTo=null;
  const ready=T.lv===1&&!!sel||rest;
  return '<div class="cab-disp">'+cabStepBar(1,{ act:"trnext", on:ready, hot:ready })+
    '<div class="cab-view tr-view">'+l+
    '<div class="cab-r m-tr">'+r+'</div>'+cabFootHtml(ovr,dO,meter)+'</div></div>'+board+cabAdvicePad(trAdvice());
}
/** 準備の筐体の操作(練習・コーチング・視察・戦略方針) */
function prepCab(){
  if(CL.flow!=="prep"||!CL.S||!CL.S.g)return null;
  const adv=f=>()=>{ const g=f(); if(g){ cabSayAgain(); g(); } };
  if(CL.S.g.step==="train")return { k:trKey, ok:trOk, back:trBack, kp:adv(trAdvice) };
  if(CL.scout&&CL.scoutRep){ const close=()=>cabAct("screpclose"), sc=k=>{ const e=document.querySelector("#club .cab-rep .cr-body"); if(e)e.scrollBy({ top:(k==="up"||k==="left"?-1:1)*e.clientHeight*0.6, behavior:"smooth" }); };
    return { k:sc, ok:close, back:close, kp:close }; }   // レポートを開いている間は十字で送り、どれかで閉じる
  if(CL.scout)return { k:k=>{ if(k==="left"||k==="right")ipLR(k); }, ok:()=>cabAct("scoutgo"), back:()=>{ if(ipBack())return; commLeft(CL.S)>0?cabAct("stepto",{ v:"2" }):cabAct("home"); }, kp:()=>cabAct("screp") };
  if(CL.mu)return { k:()=>{}, ok:()=>cabAct("mugo"), back:()=>cabAct("muback") };
  if(CL.strat)return { k:tcKey, ok:tcOk, back:tcBack, kp:adv(tcAdvice) };
  return { k:cmKey, ok:cmOk, back:cmBack, kp:adv(cmAdvice) };
}
/** 画面の act を押したことにする */
function cabAct(act,ds){ const b=document.createElement("button"); b.dataset.act=act; Object.assign(b.dataset,ds||{}); onClubClick({ target:b }); }
/* ---- 視察の筐体(→docs/61 §61.6): 両チームのレーダーを重ねたマッチアップ。盤面は相手の予想布陣。黄色でスカウティングレポート ---- */
function oppTokenHtml(c,i,on,x){
  const col=cardColor(c); let pos='', rl=null;
  if(on){ const p=sqPos(x.h,x.x,i===0); rl=i===0?"GK":posAt(x.h,x.x); pos=' style="left:'+p.l.toFixed(2)+'%;top:'+p.t.toFixed(2)+'%;--cc:'+col+'"'; } else pos=' style="--cc:'+col+'"';
  return '<button class="sqc opp '+c.pos.toLowerCase()+' r-'+rarCls(c.rar||"B")+(on?'':' bn')+'" data-act="oppcard" data-id="'+c.id+'"'+pos+'>'+
    '<b class="rl">'+c.no+'.'+(rl||c.pos)+'</b><span class="bd"><i class="no">'+Math.round(statTotal(c))+'</i><span class="nm">'+nameOf(c)+'</span></span>'+
    (c.gm!=null?'<em class="mtg m'+c.gm+'">'+MOT_EN[c.gm]+'</em>':'')+'</button>';
}
function scoutCabHtml(){
  const S=CL.S, fx=CL.fx, t=TEAMS[fx.opp], def=oppDefOf(S,fx), R=scoutReport(S,fx,def);
  const nv=pw=>{ const v={}; for(const a in pw)v[a]=pw[a]/STAT_MAX; return v; };
  const hl={}; for(const a in R.mpw){ const dd=R.mpw[a]-R.opw[a]; if(dd>0.3)hl[a]="u"; else if(dd<-0.3)hl[a]="d"; }   // 上回る軸は赤、下回る軸はグレー(レポートの ▲▼ と同じ幅)
  const [cM,cO]=muColors(S,fx);   // 金色にはしない(チーム同士の比べ)
  // 強みの軸(赤い字)と、その軸を担う先発の札を同じ拍子で光らせる。軸が2つ以上なら軸ごとに順番に(→docs/62 §62.9)
  const ups=RADAR_AX.filter(a=>hl[a]==="u"), syn=n=>' syn'+Math.min(6,n), syc=a=>{ const k=ups.indexOf(a); return k<0?'':' sync sy'+k+syn(ups.length); };
  // 自分を塗りで下に、相手は太い線で上に重ねる(相手が隠れないように)
  const rd=radarSvg([{ v:nv(R.mpw), color:cM, fill:cM, op:0.35 },{ v:nv(R.opw), color:cO, fill:cO, op:0.1, cls:"op" }],{ hl, cls:"cab-radar sc-radar", lbCls:syc });
  const vd=R.ovM>=R.ovO+2?["up","LEAD"]:R.ovO>=R.ovM+2?["dn","BEHIND"]:["ev","EVEN"];
  const r='<div class="cab-pl pl-kp pl-hero h-op">'+hartHtml(R.kc)+'<i class="plt">KEY PLAYER</i><b>'+(R.kc?nameOf(R.kc):'—')+'</b>'+(R.st?'<span>'+R.st.name+' '+rankChip(R.rk)+'</span>':'')+'</div>'+
    // 秘書のスカウティングレポートがディスプレイに届く(試合ごとに最初の1回だけ届く動き)。押すと画面いっぱいに開く
    (()=>{ const key=S.term+":"+S.played+":"+fx.opp, first=CL.repArr!==key; CL.repArr=key;
      return '<button class="sc-doc'+(first?' arrive':'')+(S.g.repRead?'':' unread')+'" data-act="screp"><i class="plt">REPORT</i><span class="pp"><small>WCC F ・ SCOUTING DEPT.</small><b>SCOUTING REPORT</b><em>'+teamNameOf(t)+'</em>'+
        '<i class="em">'+emblemSvg(t,34)+'</i><i class="stp">CONFIDENTIAL</i></span><span class="fr">FROM <b>'+secOf(S).name+'</b></span></button>'; })();
  // 盤面は自分のチーム(筐体に並んでいるのは自分の選手)。上回る軸を得意にする先発を光らせる
  const bestAx=id=>{ const p=axisPowerOf([growCard(S,CARDS[id])]); return Object.keys(p).sort((a,b)=>p[b]-p[a])[0]; };
  const strong=S.sq.slice(1,11).filter(id=>hl[bestAx(id)]==="u");
  const pl=ipSt().pl;
  const board=cabBoardHtml(id=>({ act:"ippl", hi:pl?id===pl:strong.includes(id), cls:!pl&&strong.includes(id)?syc(bestAx(id)).trim():'' }),'tr-pitch');
  const mu=()=>'<button class="cab-l pg-tm" data-act="screp" aria-label="スカウティングレポート"><span class="cab-rd">'+rd+'</span>'+
      '<span class="cab-lg"><i class="me" style="background:'+cM+'"></i>'+myTeam(S).short+'<i class="op" style="background:'+cO+'"></i>'+t.short+'</span></button>';
  return '<div class="cab-disp">'+cabStepBar(3,{ act:"scoutgo", on:true, hot:!!S.g.repRead })+
    '<div class="cab-view tr-view sc-view">'+ipHtml(S,{ matchup:mu, adv:()=>ipAdvHtml(S,R,hl,bestAx) })+
    '<div class="cab-r m-sc">'+r+'</div>'+
    cabFootHtml(R.ovM,0,'<div class="ft-vs"><i>VS</i><small>'+t.short+'</small><b>'+R.ovO.toFixed(1)+'</b><em class="v-'+vd[0]+'">'+vd[1]+'</em></div>')+'</div></div>'+board+cabPadHtml(false,"REPORT","screp");
}
/* ---- 戦略方針の筐体(→docs/61 §61.7): ディスプレイはセット済みの札と KICK OFF。札を押すと、選ぶ一覧が画面いっぱいのフロートで開く ---- */
const TC_TABS=[["style","TEAM STYLE"],["ht","HALF-TIME"],["rec","RECRUIT"]];
const tcSt=()=>CL.tc||(CL.tc={ c:3, open:null, i:0, shake:false });
function tcList(S,m){
  if(m==="style")return MAB.map(a=>a.id);
  if(m==="ht")return htAvail(S);
  const F=S.frag||{}; return FRAG_ATTRS.flatMap(a=>Object.keys(F).filter(k=>k.startsWith(a+":")).sort((x,y)=>F[y]-F[x]));
}
const tcHasRec=S=>Object.keys(S.frag||{}).length>0;
/** いまセットしているもの・枠の数 */
const tcSet=(S,m)=>m==="style"?S.mab.set:m==="ht"?S.ht.set:fragFix(S);
const tcMax=(S,m)=>m==="style"?TUNING.mab.max:m==="ht"?TUNING.ht.max:fragSlots(S);
/** 1つを入れる/外す。満杯で入らないときは false(枠を揺らす) */
function tcToggle(S,m,id){
  const set=tcSet(S,m), on=set.includes(id);
  if(!on&&set.length>=tcMax(S,m))return false;
  if(m==="style")toggleMab(S,id); else if(m==="ht")toggleHt(S,id); else fragToggle(S,id);
  persist(S); return true;
}
function tcOpen(m){ const S=CL.S, T=tcSt(), L=tcList(S,m); T.open=m; T.c=TC_TABS.findIndex(x=>x[0]===m); T.shake=false;
  const f=L.findIndex(x=>!tcSet(S,m).includes(x)); T.i=Math.max(0,f); sndUi("tap"); showClub(true); }
function tcKey(k){
  const S=CL.S, T=tcSt(), d=k==="up"||k==="left"?-1:1;
  if(!T.open&&(k==="left"||k==="right")){ ipLR(k); return; }
  if(!T.open){ const ord=tcHasRec(S)?[0,1,2,3]:[0,1,3], j=ord.indexOf(T.c), v=Math.max(0,Math.min(ord.length-1,j+d)); if(v===j)return; T.c=ord[v]; sndUi("tap"); showClub(true); return; }
  const n=tcList(S,T.open).length, v=Math.max(0,Math.min(n-1,T.i+d)); if(v===T.i)return; T.i=v; T.shake=false; sndUi("tap"); showClub(true);
}
function tcOk(){
  const S=CL.S, T=tcSt();
  if(!T.open){ if(T.c===3){ cabAct("play"); return; } tcOpen(TC_TABS[T.c][0]); return; }
  const id=tcList(S,T.open)[T.i]; if(id==null)return;
  T.shake=!tcToggle(S,T.open,id); sndUi(T.shake?"ng":"tap"); showClub(true);
}
function tcBack(){ const T=tcSt(); if(T.open){ T.open=null; T.shake=false; sndUi("tap"); showClub(true); return; } if(ipBack())return; CL.tc=null; cabAct("stepto",{ v:"3" }); }
/** 黄色: 秘書のおすすめのチームスタイルへ(一覧を開いてカーソルを合わせる) */
function tcAdvice(){ const S=CL.S, T=tcSt(), rm=cabRec(S).mab; if(!rm||(T.open&&T.open!=="style"))return false;
  return ()=>{ if(T.open!=="style")tcOpen("style"); T.i=MAB.findIndex(x=>x.id===rm); sndUi("tap"); showClub(true); }; }
function tacticsCabHtml(){
  const S=CL.S, T=tcSt(), hasRec=tcHasRec(S);
  if(T.open==="rec"&&!hasRec)T.open=null;
  const mabChip=k=>{ const a=MAB.find(x=>x.id===k); return '<span class="tcp"><b>'+a.name+'</b><i class="rk">'+MAB_RANK[mabRank(S,k)]+'</i></span>'; };
  const htChip=id=>'<span class="tcp"><b>'+htOf(id).name+'</b></span>';
  const fset=fragFix(S), fn=fragSlots(S), empty=n=>'<span class="tcp none">—</span>'.repeat(Math.max(0,n));
  const pl=(j,lb,body)=>'<button class="cab-pl tc-pl'+(T.c===j?' cur':'')+'" data-act="tcgo" data-v="'+TC_TABS[j][0]+'"><i class="plt">'+lb+'</i><span class="tcs">'+body+'</span></button>';
  const r=pl(0,"TEAM STYLE",S.mab.set.map(mabChip).join("")+empty(TUNING.mab.max-S.mab.set.length))+
    pl(1,"HALF-TIME",S.ht.set.map(htChip).join("")+empty(TUNING.ht.max-S.ht.set.length))+
    (hasRec?pl(2,"RECRUIT",fset.map(k=>'<span class="tcp"><b>'+fragLabel(k)+'</b><i class="rk">'+FRAG_NAME[fragSplit(k)[0]]+'</i></span>').join("")+empty(fn-fset.length)):'');
  const ko='<button class="cab-ko'+(T.c===3?' cur':'')+'" data-act="play">KICK OFF<i>›</i></button>';
  // 盤面: いまのチームスタイルが効く先発を光らせる
  const fx=[...new Set(S.mab.set.flatMap(k=>mabWho(S,k)))];
  // 選手のページには、その選手に効くチームスタイル
  const extra=(id,row)=>{ const L=S.mab.set.filter(k=>mabWho(S,k).includes(id)); return L.length?row('STYLE','<span class="tx">'+L.map(k=>MAB.find(x=>x.id===k).name).join(" ・ ")+'</span>'):''; };
  const ipl=ipSt().pl;
  return '<div class="cab-disp">'+cabStepBar(4,{ act:"play", on:true, hot:T.c===3 })+
    '<div class="cab-view tr-view tc-view">'+ipHtml(S,{ team:()=>'<div class="cab-l pg-tm"><b class="rd-ttl">TEAM SPEC</b><span class="cab-rd">'+cabRadar(S)+'</span></div>', cond:()=>ipCondHtml(S) },{ extra })+
    '<div class="cab-r m-tc">'+r+'</div>'+cabFootHtml(teamOvr(S),0,ko)+'</div></div>'+cabBoardHtml(id=>({ act:"ippl", hi:ipl?id===ipl:fx.length<11&&fx.includes(id) }),'tr-pitch')+cabAdvicePad(tcAdvice());
}
/** 試合前のマッチアップ(ディスプレイの中。→docs/61 §61.9): 両チームの帯が左右から入り、真ん中に2つのレーダーと VS。赤かタッチで試合へ */
function muCabHtml(){
  const S=CL.S, fx=CL.fx, t=Object.assign({ id:fx.opp },TEAMS[fx.opp]), me=myTeam(S), def=oppDefOf(S,fx), R=scoutReport(S,fx,def);
  const nv=pw=>{ const v={}; for(const a in pw)v[a]=pw[a]/STAT_MAX; return v; };
  const mk=S.kp&&CARDS[S.kp], ms=mk?styleOfCard(mk):null, art=c=>c&&typeof artSrc==="function"?artSrc(c,"play"):null;
  const band=(side,T,kc,st,rk,extra)=>'<div class="mu-band '+side+'" style="--tc:'+teamColor(T)+'">'+(art(kc)?'<span class="mu-clip"><img class="mu-art" src="'+art(kc)+'" alt=""></span>':'')+
    '<i class="mu-em">'+emblemSvg(T,34)+'</i><div class="mu-inf"><b'+(teamNameOf(T).length>8?' class="lg"':'')+'>'+teamNameOf(T)+'</b><small>'+(T.tier?"★".repeat(T.tier)+' ・ ':'')+formName(T.form||S.form)+(extra||'')+'</small>'+
    (kc?'<span class="mu-kp"><i>KP</i>'+nameOf(kc)+'</span>'+(st?'<span class="mu-kp"><em>'+st.name+'</em>'+rankChip(rk)+'</span>':''):'')+'</div></div>';
  const meC=teamColor(me);   // 両チームともチームカラー(金色にはしない)
  const rd=(v,c,o,cls)=>'<div class="mu-rd '+cls+'">'+radarSvg([{ v, color:c, op:0.35 }],{ cls:"cab-radar" })+'<p><b>'+o.toFixed(1)+'</b><small>OVR</small></p></div>';
  const view='<div class="cab-view mu-view" data-act="mugo">'+
    band("home",me,mk,ms,mk&&ms?myStyleRank(S,ms,S.kp):null)+
    '<div class="mu-mid">'+rd(nv(R.mpw),meC,R.ovM,"me")+'<div class="mu-vs">VS</div>'+rd(nv(R.opw),teamColor(t),R.ovO,"op")+'</div>'+
    band("away",t,R.kc,R.st,R.rk,' ・ '+R.pers.name+'型')+
    (fx.agg?'<p class="mu-note">第1試合 '+fx.agg[0]+' - '+fx.agg[1]+'</p>':fx.ko?'<p class="mu-note">KNOCK OUT MATCH</p>':'')+'</div>';
  return '<div class="cab-disp">'+prepHudHtml()+view+'</div>'+cabBoardHtml(id=>({ act:"none", hi:S.sq.indexOf(id)<11 }),'mu-pitch')+cabPadHtml(true);
}
/** 戦略方針のフロート: 上にセット中の枠(押すと外す)、下に選べる一覧(押すと入れる/外す) */
function tcFloatHtml(){
  const S=CL.S, T=tcSt(), m=T.open; if(!m)return '';
  const L=tcList(S,m), set=tcSet(S,m), max=tcMax(S,m), rm=m==="style"?cabRec(S).mab:null, F=S.frag||{};
  const name=id=>m==="style"?MAB.find(x=>x.id===id).name:m==="ht"?htOf(id).name:fragLabel(id);
  const sub=id=>m==="style"?'<i class="rk">'+MAB_RANK[mabRank(S,id)]+'</i>':m==="rec"?'<i class="rk">'+FRAG_NAME[fragSplit(id)[0]]+' ×'+F[id]+'</i>':'';
  const desc=id=>{ if(m==="style")return MAB.find(x=>x.id===id).desc; if(m==="ht"){ const h=htOf(id); return htAxHtml(h)+(h.train?' <small>'+h.train+'</small>':''); } return ''; };
  const slots='<div class="tf-slots'+(T.shake?' shake':'')+'">'+Array.from({ length:max },(_,j)=>{ const id=set[j];
    return id?'<button class="tf-slot on" data-act="tcoff" data-v="'+id+'"><b>'+name(id)+'</b>'+sub(id)+'<u>×</u></button>':'<span class="tf-slot">—</span>'; }).join("")+'</div>';
  const list='<div class="tf-list">'+L.map((id,j)=>'<button class="tf-it'+(set.includes(id)?' on':'')+(T.i===j?' cur':'')+'" data-act="tcon" data-i="'+j+'">'+
    '<span class="tf-h"><i class="ck">'+(set.includes(id)?'●':'○')+'</i><b>'+name(id)+'</b>'+sub(id)+'</span>'+(desc(id)?'<span class="tf-d">'+desc(id)+'</span>':'')+'</button>').join("")+'</div>';
  const foot=m==="rec"&&set.length?'<p class="tf-n">全部合う <b>'+fragCount(S,set).all+'</b>人</p>':'';
  return '<div class="cab-rep tc-float"><header><b>'+TC_TABS.find(x=>x[0]===m)[1]+'</b><em class="cnt">'+set.length+'/'+max+'</em><button class="km-x" data-act="tcclose" aria-label="閉じる">×</button></header>'+
    '<div class="cr-body">'+slots+foot+list+'</div></div>';
}
/** チームスタイルが効く先発(盤面で光らせる。見た目の目安で、位置の帯で分ける)。全員に効くものは全員 */
function mabWho(S,k){
  const L=fillLayout(S), xi=S.sq.slice(0,11), R=S.roles||{};
  const band=id=>{ const l=L[id]; if(!l)return {}; const [h,x]=l; return { gk:id===xi[0], df:id!==xi[0]&&h<0.33, mf:h>=0.33&&h<0.68, fw:h>=0.68, side:id!==xi[0]&&(x<30||x>70), mid:x>=30&&x<=70 }; };
  const f={ center:b=>(b.fw||b.mf)&&b.mid, side:b=>b.side, counter:b=>b.fw||(b.mf&&b.side), post:b=>b.fw, duel:b=>b.df||(b.mf&&b.mid), hotline:b=>b.mf,
    dfc:b=>b.df, saving:b=>b.gk }[k];
  if(k==="leader")return S.kp?[S.kp]:[];
  if(k==="setpiece")return [...new Set(["pk","fk","ck"].map(r=>R[r]).filter(Boolean))];
  return f?xi.filter(id=>f(band(id))):xi.slice();
}
/** 秘書のおすすめ(準備の段ごと)。秘書のアドバイスを切っていれば空 */
const cabRec=S=>(!S.briefOff&&briefOf(S)||{}).rec||{};
/** 準備の操作の台。黄色は ADVICE(秘書がもう一度話し、おすすめへ飛ぶ)。おすすめが無いときは押せない */
const cabAdvicePad=f=>cabPadHtml(!f,"ADVICE","cabkp");
/** ORDER のホイール: 回る動きを始め、縦のはらいとマウスのホイールで回す */
function cabWheelBind(){
  cabSayBind(); chBind();
  const lg=document.querySelector("#club .cabm .ch-log"); if(lg)lg.scrollTop=lg.scrollHeight;   // コーチングの会話は最後の言葉を見せる
  const tc=document.querySelector("#club .tf-list .cur"); if(tc)tc.scrollIntoView({ block:"nearest" });   // 戦略方針のフロートはカーソルを見える所に
  const w=document.querySelector("#club .cab-wheel"); if(!w)return;
  if(w.classList.contains("pre"))requestAnimationFrame(()=>requestAnimationFrame(()=>w.classList.remove("pre")));
  let y0=null;
  w.addEventListener("touchstart",e=>{ y0=e.touches[0].clientY; },{ passive:true });
  const key=k=>{ const P=prepCab(); P?P.k(k):cabKey(k); };
  w.addEventListener("touchend",e=>{ if(y0==null)return; const dy=e.changedTouches[0].clientY-y0; y0=null; if(Math.abs(dy)>24)key(dy<0?"down":"up"); },{ passive:true });
  w.addEventListener("wheel",e=>{ e.preventDefault(); if(Math.abs(e.deltaY)>4)key(e.deltaY>0?"down":"up"); },{ passive:false });
}
window.addEventListener("keydown",e=>{
  if(!document.querySelector("#club.on .cl-main.cabm")||document.querySelector("#club .kmodal")||/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||""))return;
  const k={ ArrowUp:"up", ArrowDown:"down", ArrowLeft:"left", ArrowRight:"right" }[e.key];
  const P=prepCab(), tr=!!P;
  if(k){ e.preventDefault(); tr?P.k(k):cabKey(k); } else if(e.key==="Enter"){ e.preventDefault(); tr?P.ok():cabOk(); } else if(e.key==="Escape"||e.key==="Backspace"){ e.preventDefault(); tr?P.back():cabBack(); }
});
/** 選手を選ぶ。2人目で入れ替え(→pool.js moveSquad)。任命の枠を選んでいるときは、その役に任命する */
function sqPick(id){
  const S=CL.S;
  if(cabPickCard(id))return;
  if(CL.roleSel){
    if(S.sq.indexOf(id)<11){ const m=setRole(S,CL.roleSel,id); CL.roleSel=null; persist(S); showClub(true); infoBar(m); return; }
    showClub(true); return;
  }
  CL.sqSel=CL.sqSel===id?null:id;              // タップは選ぶだけ。入れ替えはカードを引っ張る(試合と同じ。→docs/14 §14.12)
  showClub(true);
}
/** 2人を入れ替える(引っ張って重ねたとき)。KP が控えに下がったら、代わりに入った人が引き継ぐ */
function sqSwap(a,b){
  const S=CL.S; if(!moveSquad(S,a,b))return;
  if(S.kp===a&&S.sq.indexOf(a)>=11)S.kp=b; else if(S.kp===b&&S.sq.indexOf(b)>=11)S.kp=a;
  fillLayout(S); CL.sqSel=null; persist(S); sndUi&&sndUi("tap");
}
/** 動かしている選手の適性を、ピッチに薄く色で出す / 消す */
function sqAptOn(pitch,id){ sqAptOff(pitch); const z=pitch.querySelector(".pzp"); (z||pitch).insertAdjacentHTML(z?"afterend":"afterbegin",aptOverlaySvg(growCard(CL.S,CARDS[id]),(h,x)=>{ const p=sqPos(h,x); return [p.l,p.t]; })); }
function sqLinkFocus(pitch,id){ const s=pitch.querySelector(".sq-links"); if(!s)return; s.classList.toggle("fx",!!id);
  s.querySelectorAll(".lk").forEach(l=>l.classList.toggle("hi",!!id&&(l.dataset.a===id||l.dataset.b===id))); }
function sqAptOff(pitch){ const o=pitch.querySelector(".apt-ov"); if(o)o.remove(); }
/** 指の下にある、自分以外の選手のカード(ピッチでも控えでも) */
function sqCardAt(x,y,self){
  for(const n of document.elementsFromPoint(x,y)){ const c=n.closest&&n.closest("#club .sqc"); if(c&&c!==self)return c; }
  return null;
}
/** ピッチのカードをドラッグで動かす。動かさずに離したらタップ(選ぶ・入れ替え) */
function sqBind(pitch){
  let d=null;
  const at=e=>{ const r=pitch.getBoundingClientRect();
    const q=sqInv((e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100,d.i===0);
    return clampPos(d.i===0,q.h,q.x); };
  pitch.addEventListener("pointerdown",e=>{
    const el=e.target.closest(".sqc"); if(!el)return;
    d={ el, id:el.dataset.id, i:+el.dataset.i, x0:e.clientX, y0:e.clientY, moved:false, pid:e.pointerId };
    sqLinkFocus(pitch,d.id);   // 押している選手の線だけ濃く
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
  });
  pitch.addEventListener("pointermove",e=>{
    if(!d||e.pointerId!==d.pid)return;
    if(!d.moved&&Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<7)return;
    if(!d.moved)sqAptOn(pitch,d.id);               // 動かし始めたら適性の色を出す(→docs/14 §14.14)
    d.moved=true; d.el.classList.add("drag");
    const q=at(e), p=sqPos(q.h,q.x,d.i===0); d.q=q;
    d.el.style.left=p.l+"%"; d.el.style.top=p.t+"%";
    const rl=sqRole(d.id,d.i,q.h,q.x), b=d.el.querySelector(".rl");
    b.className="rl "+rl.cls; b.textContent=rl.role;
    pitch.querySelectorAll('line[data-a="'+d.id+'"]').forEach(l=>{ l.setAttribute("x1",p.l); l.setAttribute("y1",p.t); });
    pitch.querySelectorAll('line[data-b="'+d.id+'"]').forEach(l=>{ l.setAttribute("x2",p.l); l.setAttribute("y2",p.t); });
    const tg=sqCardAt(e.clientX,e.clientY,d.el);
    document.querySelectorAll("#club .sqc.tgt").forEach(x=>{ if(x!==tg)x.classList.remove("tgt"); });
    if(tg)tg.classList.add("tgt");
  });
  const end=e=>{
    if(!d||e.pointerId!==d.pid)return;
    const dd=d; d=null; sqAptOff(pitch); sqLinkFocus(pitch,CL.sqSel);
    const tg=dd.moved?sqCardAt(e.clientX,e.clientY,dd.el):null;
    if(tg){ sqSwap(dd.id,tg.dataset.id); showClub(true); }               // 別の選手に重ねたら入れ替え
    else if(dd.moved&&dd.q){ CL.S.layout[dd.id]=[r2(dd.q.h),r2(dd.q.x)]; persist(CL.S); showClub(true); }
    else if(!dd.moved&&e.type==="pointerup")sqPick(dd.id);
  };
  pitch.addEventListener("pointerup",end);
  pitch.addEventListener("pointercancel",end);
  // 控えのカード: 引っ張ってピッチの選手に重ねると入れ替え(試合の交代と同じ操作)。動かさずに離せば選ぶだけ
  const bench=document.querySelector("#club .sq-bench");
  if(!bench)return;
  let b=null;
  bench.addEventListener("pointerdown",e=>{
    const el=e.target.closest(".sqc"); if(!el)return;
    b={ el, id:el.dataset.id, x0:e.clientX, y0:e.clientY, moved:false, pid:e.pointerId, g:null };
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
  });
  bench.addEventListener("pointermove",e=>{
    if(!b||e.pointerId!==b.pid)return;
    if(!b.moved&&Math.hypot(e.clientX-b.x0,e.clientY-b.y0)<10)return;
    if(!b.moved){ sqAptOn(pitch,b.id); b.moved=true; b.g=b.el.cloneNode(true); b.g.classList.add("sq-ghost");
      // 写しは控えと同じ枠組み(#club の中の sq-3col > sq-bench)に入れて、控えの札と同じ見た目のまま指についてくる
      b.w=document.createElement("div"); b.w.className="sq-3col sq-ghost-wrap"; b.w.innerHTML='<div class="sq-bench"></div>'; b.w.firstChild.appendChild(b.g); document.getElementById("club").appendChild(b.w); b.el.classList.add("dragging"); }
    b.g.style.left=e.clientX+"px"; b.g.style.top=(e.clientY-24)+"px";
    const tg=sqCardAt(e.clientX,e.clientY,b.el);
    document.querySelectorAll("#club .sqc.tgt").forEach(x=>{ if(x!==tg)x.classList.remove("tgt"); });
    if(tg&&tg!==b.g)tg.classList.add("tgt");
  });
  const bend=e=>{
    if(!b||e.pointerId!==b.pid)return;
    const bb=b; b=null; sqAptOff(pitch);
    if(bb.w)bb.w.remove(); bb.el.classList.remove("dragging");
    if(!bb.moved){ if(e.type==="pointerup")sqPick(bb.id); return; }
    const tg=sqCardAt(e.clientX,e.clientY,bb.el);
    if(tg&&!tg.classList.contains("sq-ghost")){ sqSwap(bb.id,tg.dataset.id); }
    showClub(true);
  };
  bench.addEventListener("pointerup",bend);
  bench.addEventListener("pointercancel",bend);
}

/* ---- カード(→pool.js) ---- */

/** カードの人物の影(独自に描いた汎用の上半身。絵は後で差し替える) */
const CARD_SIL='<svg class="k-sil" viewBox="0 0 100 110" preserveAspectRatio="xMidYMax meet">'+
  '<path d="M50 8c11 0 19 9 19 21 0 9-4 16-10 20l3 5c16 3 28 11 32 26l4 30H2l4-30c4-15 16-23 32-26l3-5c-6-4-10-11-10-20 0-12 8-21 19-21z"/></svg>';
/**
 * カードの人物の絵(→docs/09 第3弾)。ポジションごとのポーズを関節の位置で描く(独自の意匠)。
 * 上着はクラブの色、胸に背番号。座標は 100×110(地面 y=108)。[頭, 首, 腰, 左腕(肩→肘→手), 右腕, 左脚(腰→膝→足), 右脚, ボール]
 */
const POSES={
  GK:{ hd:[50,17], nk:[50,27], hp:[50,58], la:[[44,31],[31,19],[22,7]], ra:[[56,31],[69,19],[78,7]], ll:[[46,58],[37,81],[30,106]], rl:[[54,58],[63,81],[70,106]], ball:null },
  DF:{ hd:[40,27], nk:[43,36], hp:[53,63], la:[[42,39],[30,51],[24,62]], ra:[[47,39],[59,47],[67,41]], ll:[[51,63],[40,84],[30,105]], rl:[[56,63],[72,79],[90,96]], ball:[92,100] },
  MF:{ hd:[50,15], nk:[50,25], hp:[50,59], la:[[47,29],[36,43],[30,55]], ra:[[53,29],[64,41],[73,47]], ll:[[48,59],[46,83],[44,106]], rl:[[52,59],[64,75],[75,83]], ball:[80,86] },
  FW:{ hd:[43,16], nk:[46,26], hp:[51,58], la:[[44,30],[31,30],[20,23]], ra:[[49,30],[60,41],[66,53]], ll:[[49,58],[44,82],[40,106]], rl:[[53,58],[71,62],[89,55]], ball:[94,52] }
};
function poseSvg(c){
  const P=POSES[c.pos]||POSES.MF, col=cardColor(c);
  const ln=(pts,w,cl,cls)=>'<polyline'+(cls?' class="'+cls+'"':'')+' points="'+pts.map(p=>p.join(",")).join(" ")+'" fill="none" stroke="'+cl+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
  const mid=[(P.nk[0]+P.hp[0])/2,(P.nk[1]+P.hp[1])/2];
  return '<svg class="k-pose" viewBox="0 0 100 110" preserveAspectRatio="xMidYMax meet">'+
    '<ellipse cx="50" cy="107" rx="30" ry="3" fill="rgba(0,0,0,.18)"/>'+
    ln(P.ll,7.5,"#1d1d1d","lg")+ln(P.rl,7.5,"#1d1d1d","lg")+
    ln([P.hp,[P.ll[1][0]*0.35+P.hp[0]*0.65,P.ll[1][1]*0.35+P.hp[1]*0.65]],10,"#f4f4f4")+ln([P.hp,[P.rl[1][0]*0.35+P.hp[0]*0.65,P.rl[1][1]*0.35+P.hp[1]*0.65]],10,"#f4f4f4")+
    ln([P.nk,P.hp],17,col)+ln(P.la,6.5,col)+ln(P.ra,6.5,col)+
    '<circle class="hd" cx="'+P.hd[0]+'" cy="'+P.hd[1]+'" r="8.5" fill="#1d1d1d"/>'+
    '<text x="'+mid[0]+'" y="'+(mid[1]+3.5)+'" text-anchor="middle" font-size="10" font-weight="900" fill="#fff" font-family="Oswald,system-ui,sans-serif">'+c.no+'</text>'+
    (P.ball?'<circle cx="'+P.ball[0]+'" cy="'+P.ball[1]+'" r="5" fill="#fff" stroke="#1d1d1d" stroke-width="1.2"/>':'')+'</svg>';
}
/** 【仮】選手の絵(pftb の汎用選手。→docs/10 §10.9)。GK は GK の絵、ほかは外野の絵から、id で決まる1枚 */
const ART_POOL={ gk:[], out:[] };
if(typeof PLAYER_ART!=="undefined")for(const k in PLAYER_ART){ const m=/^any-(gk|out)-(\w+)_play$/.exec(k); if(m)ART_POOL[m[1]].push(k.slice(0,-5)); }
function artKeyOf(c){ const p=ART_POOL[c.pos==="GK"?"gk":"out"]; return p&&p.length?p[hashStr("art:"+c.id)%p.length]:null; }
const artSrc=(c,kind)=>{ const a=c&&typeof PACK!=="undefined"&&PACK.art&&PACK.art[c.id];   // 実名パックの絵があればそれ(→docs/41)。喜びの絵が無い所はプレイ絵
  if(a&&(a[kind]||(kind==="goal"&&a.play)))return a[kind]||a.play;
  const k=artKeyOf(c); return k&&PLAYER_ART[k+"_"+kind]||null; };
/** カードのクラブ(エンブレムを描くため) */
const cardTeam=c=>c.team&&TEAMS[c.team]?TEAMS[c.team]:c.id[0]==="h"?TEAMS.azr:c.id[0]==="a"?TEAMS.ros:null;
// レアリティの呼び方(→docs/08 §8.10): 白 = REGULAR / 黒 = SPECIAL / ワールドクラス = WORLD CLASS / レジェンド = LEGENDS
const RAR_TAG={ W:"REGULAR", B:"SPECIAL", K:"WORLD CLASS", L:"LEGENDS", A:"ALL-TIME LEGENDS" };
/** カードのシーズン(活躍した年。カテゴリの後ろに付ける。→docs/14 §14.117)。シーズンを足すときはここから */
const CARD_SEASON="25-26";
/** レアカードの刻印: WC / LE + メインポジション */
const EMB_PRE={ K:"WC", L:"LE", A:"AL" }, EMB_POS={ GK:"GOALKEEPER", DF:"DEFENDER", MF:"MIDFIELDER", FW:"FORWARD" };
/** カードのクラブの色(実在クラブ・アズーロFC) */
const cardColor=c=>(c.team&&TEAMS[c.team]?TEAMS[c.team].color:c.id&&c.id[0]==="h"?TEAMS.azr.color:"#888");
/**
 * カード1枚の見た目(→docs/07 §7.8)。トレーディングカードの構成:
 *   斜めの色帯(クラブの色)/ 網点の地に人物の影 / 背番号と役割 / リボン状の名前帯 / レアリティの箔
 * size: "s" 小(一覧) / "m" 中(払い出し・詳細)
 */
function cardHtml(id,size,extra){
  const c=CARDS[id], r=c.rar||"B", st=styleOfCard(c), sk=c.skill?SKILLS[c.skill]:null;
  const top=STATS.slice().sort((a,b)=>c[b]-c[a]).slice(0,3);
  const n=CL.S&&CL.S.coll[id]||0;
  return '<div class="kc r-'+rarCls(r)+' kc-'+size+(extra||"")+'" data-act="card" data-id="'+id+'" style="--tc:'+cardColor(c)+'">'+
    '<i class="k-band"></i>'+(EMB_PRE[r]?'<i class="k-emb2" data-t="'+EMB_PRE[r]+' '+(EMB_POS[c.pos]||c.pos)+'">'+EMB_PRE[r]+' '+(EMB_POS[c.pos]||c.pos)+'</i>':'')+'<div class="k-art">'+(artSrc(c,"play")?'<img class="k-img" src="'+artSrc(c,"play")+'" alt="">':poseSvg(c))+'</div>'+
    (cardTeam(c)?'<i class="k-emb">'+emblemSvg(cardTeam(c),size==="m"?22:13)+'</i>':'')+
    '<div class="k-top"><b class="k-no">'+statTotal(c)+'</b><i class="k-pos '+c.pos.toLowerCase()+'">'+c.pos+'</i></div>'+
    '<div class="k-rar">'+RAR_TAG[r]+' '+(c.season||CARD_SEASON)+'</div>'+(c.rc?'<i class="k-rc">RC</i>':'')+   // ルーキーカード(→docs/43 B)
    '<div class="k-name"><b>'+nameOf(c)+'</b><small>'+clubOfCard(c)+'<em class="k-num">'+c.no+'</em></small></div>'+
    '<i class="k-cno">'+cardNoOf(c)+'</i>'+
    // WORLD CLASS・LEGENDS: メタリックの輝き(一覧ではゆっくり流れ、大きく開くと指に合わせて動く。→docs/14 §14.114)
    (r==="K"||r==="L"?'<i class="k-holo" style="--hd:-'+(hashStr("holo:"+id)%90/10).toFixed(1)+'s"></i>':'')+'<i class="k-glare"></i>'+
    (size==="m"?'<div class="k-st">'+top.map(k=>'<span><i>'+STAT_LABEL[k]+'</i><b>'+c[k]+'</b></span>').join("")+'</div>'+
      '<div class="k-sk">'+(sk?sk.label:"")+'<em>'+(st?st.name:"")+'</em></div>'
      :'<div class="k-sk">'+(sk?sk.label:"")+'</div>')+
    // 重なったカード: 右下に白いカードのアイコンを枚数ぶん(最大5枚)、手札のように少し重ねて扇に(正確な数は詳細で。→docs/14 §14.121)
    '<i class="k-foil"></i>'+(n>1?'<i class="k-dup" aria-label="'+n+'枚">'+Array.from({ length:Math.min(5,n) },(_,i,a)=>'<u style="--r:'+((i-(Math.min(5,n)-1)/2)*9).toFixed(1)+'deg"></u>').join("")+'</i>':'')+
    '</div>';
}
/** その選手のレアKP が、いま KP にすれば発動するか(★5) */
const rareOn=(S,id)=>!!rareOfCard(CARDS[id])&&!!S.g.pl[id]&&S.g.pl[id].ss>=5&&myStyleRank(S,styleOfCard(CARDS[id]),id)==="G";   // 発動は ★5 かつランク G(→docs/15 §15.6)
/** カードの詳細に出すレアKP の行。★4以下のあいだは伏せる */
function rareRowHtml(S,id){
  const R=rareOfCard(CARDS[id]); if(!R)return "";
  const mv=R.mv?RARE_MOVES[R.mv]:null, g=S.g.pl[id], ss=g?g.ss:0;
  if(ss<5)return '<p class="rarekp lock"><b>RARE KP</b> ？？？ <small>特殊能力 ★5 で解放(いま ★'+ss+')</small></p>';
  return '<p class="rarekp"><b>RARE KP</b> '+R.name+(mv?' <small>技: '+mv.label+'</small>':'')+'<br><span class="get">KP にすると発動。スキルとスタイルが強まる</span></p>';
}
/** カードの裏(登録中なら育成を入れた値)。CARDS のフロートと、入れ替えの比べ合いで使う */
function cardBackOf(id){
  const S=CL.S, c=CARDS[id], g=S.g.pl[id], cc=g?growCard(S,c):c;
  return '<div class="kdet back">'+cardBackHtml(cc,{ stars:g?[g.is,g.ss]:null, ss:g?g.ss:0, front:cardHtml(id,"s"),
    extra:'<p class="dim">'+RAR_TAG[c.rar||"B"]+' ・ 持っている枚数 '+(S.coll[id]||0)+'</p>'+   // 動物は出さない(選手の声で伝わる。→docs/14 §14.79)
      (dupOf(S,id)?'<p class="dup">重なり ×'+dupOf(S,id)+': 個人練習の経験 +'+Math.round(TUNING.grow.dup.indK*dupOf(S,id)*100)+'% ・ 覚醒の上がり幅が大きくなりやすい</p>':'') })+'</div>';
}
/**
 * 選んだカードを画面の中央にフロートで出す(→docs/14 §14.27)。‹ › で並びの前後へ。
 * 登録していない選手は「SQUAD と交代」を押したときだけ16人の札を出し、相手を選ぶと下にその選手の詳細を出して比べ、「入れ替える」で交代
 */
function cardModalHtml(id,list){
  const S=CL.S, c=CARDS[id], inSq=S.sq.includes(id), i=list.indexOf(id);
  // 前後送りは、交代の相手と同じくカードの左右の縦長のボタン(→docs/14 §14.137)
  const nav=(d,t)=>{ const j=i+d; return '<button class="ko-arw kn" data-act="card" data-id="'+(list[j]||"")+'"'+(i>=0&&list[j]?'':' disabled')+' aria-label="'+(d<0?'前のカード':'次のカード')+'">'+t+'</button>'; };
  // 枠のない窓: 暗くした背景にカードとボタンだけを浮かべる(→docs/14 §14.136)
  let h='<div class="kmodal kcard mid" data-act="kclose"><div class="kmod-box'+(CL.kSwap?' cmp':'')+'" data-act="none">'+
    '<header class="km-head"><span></span><b>'+c.no+' '+nameOf(c)+'</b><small class="ct">'+(i>=0?(i+1)+' / '+list.length:'')+'</small><span></span>'+
      '<button class="km-x" data-act="kclose" aria-label="閉じる">×</button></header>'+
    '<div class="ko-row">'+nav(-1,"‹")+k3dHtml(id,"kFlip",CL.kSwap&&!inSq?"in":null)+nav(1,"›")+'</div>';
  if(!inSq){   // 登録中の選手の説明文は出さない(→docs/14 §14.115)
    // 交代中は「交代をやめる」と分離線の代わりに、2枚の間に交代の印(赤の ↑ = OUT・緑の ↓ = IN。OUT が赤なのに合わせる)。飾りで押しても何も起きない(→docs/14 §14.122)
    const arw=(d,c1,c2)=>'<svg class="'+d+'" viewBox="0 0 20 40" aria-hidden="true"><defs><linearGradient id="xg'+d+'" x1="0" y1="'+(d==="up"?1:0)+'" x2="0" y2="'+(d==="up"?0:1)+'"><stop offset="0" stop-color="'+c1+'" stop-opacity=".15"/><stop offset="1" stop-color="'+c2+'"/></linearGradient></defs>'+
      '<path d="'+(d==="up"?'M10 1 L19 14 L13 14 L13 39 L7 39 L7 14 L1 14 Z':'M10 39 L19 26 L13 26 L13 1 L7 1 L7 26 L1 26 Z')+'" fill="url(#xg'+d+')"/></svg>';
    h+=CL.kSwap?'<div class="km-xchg" role="img" aria-label="交代(IN と OUT)">'+arw("up","#e8304a","#ff8a9a")+arw("dn","#2fb36a","#7dffb0")+'</div>'
      :'<button class="btn btn-main km-swap" data-act="kswap">⇄ 入れ替える</button>';
    if(CL.kSwap){
      // 交代の相手は、下のカードの左右の ‹ › で登録の順に切り替える(16人の札の並びはやめた。→docs/14 §14.122)
      if(!CL.kOut||!S.sq.includes(CL.kOut))CL.kOut=S.sq[0];
      h+='<div class="km-cmp"><div class="ko-row"><button class="ko-arw" data-act="koutnav" data-d="-1" aria-label="前の選手">‹</button>'+
        k3dHtml(CL.kOut,"kFlip2","out")+'<button class="ko-arw" data-act="koutnav" data-d="1" aria-label="次の選手">›</button></div>'+
        '<div class="ko-dots">'+S.sq.map((x,j)=>'<i class="'+(j<11?'st':'sb')+(x===CL.kOut?' on':'')+'"></i>').join("")+'</div>'+   // 先発か SUB か・何人目か(→docs/24 U1)
        // 長押しで入れ替える: 押している間、左から緑のゲージが満ちて、満ちたら交代(間違いを防ぐ。→docs/14 §14.124)
        '<button class="btn btn-main hold-btn" data-hold="swap" data-id="'+CL.kOut+'"><span>長押しで入れ替える(経験が失われます)</span></button></div>';
    }
  }
  if(!CL.kSwap&&(S.coll[id]||0)>=2)h+='<button class="btn btn-sub km-frag" data-act="fragx" data-id="'+id+'">フラグメントに交換<small>重なり '+(S.coll[id]-1)+'枚</small></button>';   // →docs/48
  return h+'</div></div>';
}
/** 大きなカード(→docs/14 §14.114)。表 = カード、裏 = 情報(cardBackOf)。指でぐりぐり傾き、横にはじくと裏返る */
function k3dHtml(id,fk,tag){
  fk=fk||"kFlip";   // 裏返しの状態を持つ CL の項目(交代の相手は kFlip2)
  // tag … 交代のときの角の帯 "in"(右上・入る)/ "out"(左上・出る)。表と裏の両方に付ける(→docs/14 §14.122)
  const rib=tag?'<b class="k-rib '+tag+'">'+tag.toUpperCase()+'</b>':'', add=h=>rib?h.slice(0,-6)+rib+'</div>':h;
  return '<div class="k3d"'+(fk==="kFlip"?' id="k3d"':'')+' data-fk="'+fk+'"><div class="k3d-in'+(CL[fk]?' flip':'')+'">'+
    '<div class="k3d-f">'+add(cardHtml(id,"m"," big").replace('data-act="card"','data-act="none"'))+'</div>'+
    '<div class="k3d-b">'+add(kBackHtml(id))+'</div></div>'+
    '</div>';   // 裏返しの目印(↻)は出さない(オーナー。→docs/14 §14.123)
}
/**
 * カードの裏面(→docs/14 §14.115)。表と同じ形・大きさで、印刷されたカードの裏のように並べる。
 * 上の帯 = 背番号・名前・ポジション / クラブ・年齢・国籍、中段 = 適性マップと6能力、下段 = スキル・KP・RARE KP・キャプテンシー、いちばん下 = レアリティ・番号・枚数。
 * 登録中の選手は育成を入れた値
 */
/**
 * キッカーの向き(→docs/14 §14.183)。試合で相手のキッカーを決める式(oppRoles)と同じ物差しで、全カードの中の順位から
 * 上位 10% = S / 30% = A / 65% = B / 残り C。フリーキッカーのスキルは FK を一段上げる
 */
const KICK_F={ pk:c=>c.off*1.2+c.tec, fk:c=>c.tec*1.2+c.off*0.8, ck:c=>c.tec+c.pow*0.6 };
let KICK_SORT=null;
function kickGrades(c){
  if(!KICK_SORT){ KICK_SORT={}; const L=Object.values(CARDS).filter(x=>x.pos!=="GK"); for(const k in KICK_F)KICK_SORT[k]=L.map(KICK_F[k]).sort((a,b)=>b-a); }
  const out={};
  for(const k in KICK_F){
    if(c.pos==="GK"){ out[k]="C"; continue; }
    const v=KICK_F[k](c), L=KICK_SORT[k]; let i=L.findIndex(x=>x<=v); if(i<0)i=L.length; const q=i/L.length;
    let gr=q<0.10?3:q<0.30?2:q<0.65?1:0; if(k==="fk"&&c.skill==="kicker")gr=Math.min(3,gr+1);
    out[k]=CAP_MARK[gr];
  }
  return out;
}
function kBackHtml(id){
  const S=CL.S, c0=CARDS[id], g=S.g.pl[id], c=g?growCard(S,c0):c0, r=c0.rar||"B";
  const sk=c0.skill?SKILLS[c0.skill]:null, st=styleOfCard(c0), RK=rareOfCard(c0), tot=Math.round(STATS.reduce((a,k)=>a+c[k],0));
  const bar=k=>'<div class="kb-st"><i>'+STAT_LABEL[k]+'</i><em><u style="width:'+(c[k]/STAT_MAX*100).toFixed(0)+'%"></u></em><b>'+Math.round(c[k])+'</b></div>';
  return '<div class="kb r-'+rarCls(r)+'" style="--tc:'+cardColor(c0)+'">'+
    '<div class="kb-head"><b class="kb-no">'+c0.no+'</b><div class="kb-nm"><b>'+nameOf(c0)+'</b><small>'+clubOfCard(c0)+(c0.age?' ・ '+c0.age+'歳':'')+' ・ '+natTxt(c0)+'</small></div>'+
      '<i class="kb-pos '+c0.pos.toLowerCase()+'">'+c0.pos+'</i></div>'+
    '<div class="kb-mid"><div class="kb-map">'+aptMapSvg(c)+'<small>'+c0.roles.join(" / ")+'</small></div>'+
      '<div class="kb-sts">'+STATS.map(bar).join("")+'<div class="kb-tot"><i>TOTAL</i><b>'+tot+'</b></div></div></div>'+
    '<div class="kb-txt">'+(sk?'<p><b>★'+sk.label+'</b>'+sk.desc+'</p>':'')+
      (st?'<p><b>KP</b>'+st.name+' <small>'+(st.scope==="team"?"全体":"個人")+'・'+AXIS_ABBR[st.axis]+'</small></p>':'')+
      (RK?'<p class="rkp"><b>RARE KP</b>'+((g?g.ss:0)>=5?RK.name:'？？？')+'</p>':'')+
      (()=>{ const ps=S.persSeen&&S.persSeen[id], an=S.aniSeen&&S.aniSeen[id]&&aniTxt(c0);   // 性格は★突破の成功、動物は HOME で選手がほのめかすと分かる(→docs/24 G3・docs/14 §14.183)
        return ps||an?'<p>'+(ps?'<b>性格</b>'+PERS_LABEL[persOf(id)]:'')+(an?'<b class="kb-ani'+(ps?'':' first')+'">動物</b>'+an:'')+'</p>':''; })()+
      '<p class="kb-roles"><b>CAP</b>'+CAP_MARK[capApt(c0)]+(()=>{ const k=kickGrades(c0); return '<b>PK</b>'+k.pk+'<b>FK</b>'+k.fk+'<b>CK</b>'+k.ck; })()+'</p></div>'+   // 育成の★は SQUAD で見せる
    '<div class="kb-foot"><b>'+RAR_TAG[r]+' '+(c0.season||CARD_SEASON)+'</b><span>'+cardNoOf(c0)+'</span><span>×'+(S.coll[id]||0)+(dupOf(S,id)?' ・ 経験 +'+Math.round(TUNING.grow.dup.indK*dupOf(S,id)*100)+'%':'')+'</span></div>'+
    '<i class="k-glare"></i></div>';
}
/** 長押しのボタン(→docs/14 §14.124): 押している間ゲージが満ち、HOLD_MS 押し続けたら data-hold の動き(クリックと同じ)をする。離すと戻る */
const HOLD_MS=1200;
function holdBind(){
  document.querySelectorAll("#club [data-hold]").forEach(b=>{
    let t=null;
    const stop=()=>{ clearTimeout(t); t=null; b.classList.remove("holding"); };
    b.addEventListener("contextmenu",e=>e.preventDefault());
    b.addEventListener("pointerdown",e=>{ e.preventDefault(); b.classList.add("holding");
      t=setTimeout(()=>{ t=null; b.classList.add("done"); if(navigator.vibrate)try{ navigator.vibrate(30); }catch(_){}
        b.dataset.act=b.dataset.hold; b.click(); },HOLD_MS); });
    ["pointerup","pointerleave","pointercancel"].forEach(k=>b.addEventListener(k,()=>{ if(!b.classList.contains("done"))stop(); }));
  });
}
/** 大きなカードの操作: ドラッグで傾き(輝きと光沢が指に付いてくる)、速く横にはじくと裏返る */
function k3dBind(){ document.querySelectorAll("#club .k3d").forEach(k3dBindOne); }
/** 大きなカードの倍率(→docs/14 §14.199)。表と裏は 230 × 322 で描き、置き場所の幅に合わせる(CARDS は列の 86%・最大 230、排出の画面は囲みの幅) */
const K3D_W=230;
function k3dFit(st){
  const box=st.closest(".pk-cardin"), w=box?box.clientWidth:Math.min(K3D_W,st.clientWidth*0.86);
  if(w>0)st.style.setProperty("--kz",(w/K3D_W).toFixed(4));
}
window.addEventListener("resize",()=>document.querySelectorAll(".k3d").forEach(k3dFit));
function k3dBindOne(st){
  k3dFit(st);
  const fk=st.dataset.fk||"kFlip";
  const inner=st.querySelector(".k3d-in"), face=()=>st.querySelector(CL[fk]?".k3d-b .kb":".k3d-f .kc");   // 見えている面に光沢
  let d=null;
  const base=()=>CL[fk]?180:0;
  const set=(rx,ry,ease)=>{ inner.style.transition=ease?"transform .45s cubic-bezier(.2,.8,.2,1.2)":"none"; inner.style.transform="rotateX("+rx+"deg) rotateY("+ry+"deg)"; };
  const shine=(px,py)=>{ const card=face(); for(const x of st.querySelectorAll(".kc,.kb"))if(x!==card)x.classList.remove("tilting"); if(!card)return; card.style.setProperty("--mx",(px*100).toFixed(1)+"%"); card.style.setProperty("--my",(py*100).toFixed(1)+"%"); card.classList.toggle("tilting",px!=null); };
  set(0,base(),false);
  // 初めて大きなカードを開いたときだけ、一度ゆっくり傾いて裏をのぞかせる(はじくと裏返ると気づけるように。→docs/24 U4)
  if(fk==="kFlip"&&!st.closest(".pk-slot")){ let seen=false; try{ seen=!!localStorage.getItem("wcc_f.k3dPeek"); localStorage.setItem("wcc_f.k3dPeek","1"); }catch(_){ seen=true; }
    if(!seen){ setTimeout(()=>{ inner.style.transition="transform .7s ease-in-out"; inner.style.transform="rotateY(70deg)"; setTimeout(()=>set(0,base(),true),750); },400); } }
  // 画像のドラッグ・文字の選択を止める(止めないとブラウザが操作を打ち切る)
  st.addEventListener("dragstart",e=>e.preventDefault());
  const live=()=>{ const sl=st.closest(".pk-slot"); return !sl||sl.classList.contains("st2"); };   // パックの中は破ったあとだけ
  st.addEventListener("pointerdown",e=>{ if(!live())return; e.preventDefault(); d={ x:e.clientX, y:e.clientY, t:performance.now(), hx:[[e.clientX,performance.now()]] }; try{ st.setPointerCapture(e.pointerId); }catch(_){} });
  // マウスは押さずに上を動かすだけでも傾く(サンプルと同じ)
  st.addEventListener("pointerleave",()=>{ if(!d){ set(0,base(),true); shine(null,null); } });
  st.addEventListener("pointermove",e=>{
    if(!d){ if(e.pointerType!=="mouse"||!live())return;
      const r=st.getBoundingClientRect(), px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height;
      set(-(py-0.5)*28,base()+(px-0.5)*28,false); shine(px,py); return; }
    const r=st.getBoundingClientRect(), dx=e.clientX-d.x, dy=e.clientY-d.y;
    const ry=base()+Math.max(-40,Math.min(40,dx*0.35)), rx=Math.max(-28,Math.min(28,-dy*0.3));
    set(rx,ry,false);
    shine(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)));
    d.hx.push([e.clientX,performance.now()]); if(d.hx.length>6)d.hx.shift();
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8&&typeof SC!=="undefined")SC.packMoved=true; });   // つまんで動かしたあとのタップでは進まない
  const end=e=>{ if(!d)return;
    const h=d.hx, a=h[0], z=h[h.length-1], v=(z[0]-a[0])/Math.max(1,z[1]-a[1]), dx=e.clientX-d.x; d=null;
    // ピン！とはじいたら裏返る(速さ 0.6px/ms 以上・30px 以上)
    if(Math.abs(v)>0.6&&Math.abs(dx)>30){ CL[fk]=!CL[fk]; inner.classList.toggle("flip",CL[fk]);
    }
    set(0,base(),true); shine(null,null); };
  st.addEventListener("pointerup",end); st.addEventListener("pointercancel",end);
}
/** コレクション(持っているカード全部。登録中のカードには印) */
function collectionHtml(){
  const S=CL.S, ids=Object.keys(S.coll);
  const ord=r=>RAR_ORDER.indexOf(r), posOrd={ GK:0, DF:1, MF:2, FW:3 };
  const by={ rar:(a,b)=>ord(CARDS[b].rar)-ord(CARDS[a].rar)||posOrd[CARDS[a].pos]-posOrd[CARDS[b].pos]||cnoCmp(a,b),
    no:cnoCmp, tot:(a,b)=>statTotal(CARDS[b])-statTotal(CARDS[a])||cnoCmp(a,b) };
  let h='<section class="card coll"><h3>CARDS</h3>'+
    // 絞り込みと並べ替えを1段に。並べ替えは押すたびに切り替わる(→docs/14 第2弾)。COMBO は特別なコンビごとの並び(→docs/23 §23.15)
    '<div class="cfrow"><div class="tabs t6">'+["ALL","GK","DF","MF","FW","COMBO"].map(k=>'<button class="tab'+(CL.cf===k?' on':'')+'" data-act="cf" data-v="'+k+'">'+
      k+'</button>').join("")+'</div>'+
    (CL.cf==="COMBO"?'':'<button class="tab sortb" data-act="cs" data-v="next">↕ '+({ rar:"RARITY", no:"No.", tot:"TOTAL" })[CL.cs||"rar"]+'</button>')+'</div>'+
    (()=>{ const d=ids.reduce((s,id)=>s+Math.max(0,S.coll[id]-1),0); return d?'<button class="btn btn-lite frg-all" data-act="fragall">重なりをまとめてフラグメントに<small>'+d+'枚</small></button>':''; })();   // →docs/48
  if(CL.cf==="COMBO")return h+comboViewHtml(S)+'</section>';
  // 登録中のカードも並べて「登録中」の印を付ける(コレクションとして全部見えるように)
  const list=ids.filter(id=>CL.cf==="ALL"||CARDS[id].pos===CL.cf).sort(by[CL.cs]||by.rar);
  h+=list.length?'<div class="kgrid">'+list.map(id=>cardHtml(id,"s",(CL.sel===id?" on":"")+(S.sq.includes(id)?" insq":""))).join("")+'</div>'
    :'<p class="dim">このポジションのカードはまだ無い。試合のあとに1枚ずつ出る</p>';
  CL.kList=list;                               // フロート(cardModalHtml)の ‹ › で使う。フロートは監督室の外側に出す(clubHtml)
  return h+'</section>';
}
/**
 * CARDS の COMBO: メンバーを1人でも持っている特別なコンビを、メンバーのカードを横に並べて(→docs/23 §23.15)。
 * 持っていない相手は「?」。そのコンビを見たことがあれば(自分で発動・相手で見た)、薄いカードで見せる。持っている人数の多い組から
 */
function comboViewHtml(S){
  const L=Object.keys(COMBOS).filter(k=>COMBOS[k].special&&COMBOS[k].ids.some(id=>S.coll[id]))
    .sort((a,b)=>COMBOS[b].ids.filter(id=>S.coll[id]).length/COMBOS[b].ids.length-COMBOS[a].ids.filter(id=>S.coll[id]).length/COMBOS[a].ids.length);
  const own=[];
  const h=L.map(k=>{ const C=COMBOS[k], seen=comboSeen(S,k), miss=C.ids.filter(id=>!S.coll[id]).length;
    return '<div class="cbx"><header>'+tagSpan({ name:C.name, cls:'up cmb'+(miss?' near':''), left:miss?'あと'+miss+'人':'' })+'<small>'+comboDesc(C).replace(/^[^:]*: /,"")+'</small></header><div class="cbm">'+
      C.ids.map(id=>{ if(S.coll[id]){ own.push(id); return cardHtml(id,"s",(CL.sel===id?" on":"")+(S.sq.includes(id)?" insq":"")); }
        return seen?cardHtml(id,"s"," unown").replace('data-act="card"','data-act="none"'):'<div class="cb-unk">?</div>'; }).join("")+'</div></div>'; }).join("");
  CL.kList=[...new Set(own)];
  return h?'<div class="cbview">'+h+'</div>':'<p class="dim">コンビの選手はまだ無い</p>';
}

/** 年俸の表示(10億未満は小数1桁。0.3 → 0.3) */
const payTxt=v=>v<10?(Math.round(v*10)/10).toString():String(Math.round(v));
/** 任期終了の画面。称号・年俸・監督ランク・ついてくる選手(→term.js) */
function termEndHtml(){
  const S=CL.S, e=S.tend, x=e.facts, t=titleOf(e.title);
  const ttl=S.titles.filter(z=>z.term===S.term).map(z=>compNm(z.comp));
  let h='<section class="card next tend"><h3>TERM '+e.term+' END</h3>'+
    '<div class="ttl"><small>監督称号</small><b>'+t.name+'</b><i>'+t.need+'</i></div>'+
    '<div class="sc2"><b>'+x.w+'勝 '+x.d+'分 '+x.l+'敗</b></div>'+
    '<p>勝率 '+Math.round(x.wr*100)+'% ・ タイトル '+x.titles+' ・ 賞金 '+Math.round(x.money)+'億</p>'+
    (ttl.length?'<p class="dim">'+ttl.join(" / ")+'</p>':'')+
    '<p>覚醒 '+x.awake+'人 ・ 黄金線 '+x.gold+'本 ・ KP 変更 '+x.kpCh+'回 ・ 先発で使った選手 '+x.used+'人</p>'+
    // 年俸は「前 → 次」と増減の割合。評価 P と求められた評価 R を pt で(→docs/28 §28.5)
    '<div class="sal"><div><small>年俸</small><b>'+payTxt(e.salary)+'<i>億</i></b>'+(e.pay0!=null?'<i class="'+(e.salary>=e.pay0?'up':'dn')+'">'+payTxt(e.pay0)+' → '+(e.salary>=e.pay0?'+':'')+Math.round((e.salary/e.pay0-1)*100)+'%</i>':'')+'</div>'+
      (e.ev!=null?'<div><small>評価</small><b>'+Math.round(e.ev*100)+'<i>pt</i></b><i>求め '+Math.round(e.req*100)+'</i></div>':'')+
      '<div><small>監督ランク</small><b>'+e.fac+'</b>'+(e.facUp?'<i class="up">UP</i>':'')+'</div></div>'+
    (e.parts?'<ul class="texp tev">'+[["title","監督称号"],["win","勝率"],["cup","優勝"]].map(([k,l])=>'<li><span>'+l+'</span><b>'+(e.parts[k]>=0?'+':'')+Math.round(e.parts[k]*100)+'pt</b></li>').join("")+'</ul>':'')+
    termExpHtml(e);
  h+='<h4>次の任期についてくる選手</h4>'+(e.follow.length?'<ul class="fol">'+e.follow.map(id=>{
      const g=S.g.pl[id], c=CARDS[id];
      return '<li><b>'+c.no+' '+nameOf(c)+'</b> 個人'+stars(g.is)+' 特殊'+stars(g.ss)+' <small>絆 '+g.bond+'</small></li>'; }).join("")+'</ul>'
    :'<p class="dim">絆を深めた選手がいない</p>')+
    '<button class="btn btn-sub" data-act="trep">TERM REPORT</button>'+
    '<button class="btn btn-main" data-act="term">次の任期へ</button></section>';
  return h;
}
/** 歴代の任期のクラブのエンブレム */
const careerEmb=(cl,size)=>embSvg("azr",cl.name||"",Math.round(size*1.1),{ color:cl.color, design:cl.emblem, text:cl.short });
/** 殿堂の棚(→docs/56 C)。押すとカードの詳細 */
function hofHtml(){
  const S=CL.S, H=S.hof||{}, ids=Object.keys(H).filter(id=>CARDS[id]).sort((a,b)=>H[a].term-H[b].term);
  if(!ids.length)return "";
  return '<section class="card hof"><h3>HALL OF FAME</h3><div class="hof-list">'+ids.map(id=>{ const c=CARDS[id], r=(S.car||{})[id]||{}, a=artSrc(c,"play"), hon=((S.honors||{})[id]||[]).length;
    return '<button class="hof-row" data-act="card" data-id="'+id+'">'+(a?'<img src="'+a+'" alt="">':'<i></i>')+'<b>'+nameOf(c)+'</b><small>第'+H[id].term+'任期 ・ '+(r.ap||0)+'試合'+(hon?' ・ 受賞 '+hon:'')+((S.fol||{})[id]?' ・ '+S.fol[id]+'任期':'')+'</small></button>'; }).join("")+'</div></section>';
}
/** 歴代の任期 */
function careerHtml(){
  const S=CL.S;
  if(!S.career.length)return "";
  const best=Math.max(...S.career.map(c=>c.money||0));
  const cls=S.career.filter(c=>c.club);   // 率いたクラブ(→docs/56 A)
  return '<section class="card"><h3>HISTORY</h3>'+(cls.length?'<div class="hs-clubs">'+cls.map(c=>'<span><i>'+careerEmb(c.club,30)+'</i><small>'+embEsc(c.club.short||"")+'</small><em>'+c.term+'</em></span>').join("")+'</div>':'')+'<table class="tbl">'+
    '<tr><th></th><th></th><th>勝</th><th>分</th><th>敗</th><th>冠</th><th>資金</th><th>年俸</th></tr>'+
    S.career.map(c=>'<tr'+(c.money&&c.money===best?' class="me"':'')+'><td>第'+c.term+'任期</td><td class="nm2">'+titleOf(c.title).name+'</td><td>'+c.w+'</td><td>'+c.d+
      '</td><td>'+c.l+'</td><td>'+c.titles+'</td><td>'+(c.money!=null?c.money:"—")+'</td><td>'+c.salary+'</td></tr>').join("")+'</table></section>';
}
/* ---- 監督室(→docs/07 §7.9)。HOME をハブにして、下のタブで行き来する ---- */

/** 下のメニューの専用アイコン(独自の線画。→docs/14 §14.18) */
const TAB_ICON={
  home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  squad:'<rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M3.5 12h17"/><circle cx="12" cy="12" r="2.6"/><circle cx="8" cy="7.5" r="1"/><circle cx="16" cy="7.5" r="1"/><circle cx="12" cy="17" r="1"/>',
  cards:'<rect x="7" y="3.5" width="12" height="16" rx="1.5" transform="rotate(8 13 11.5)"/><rect x="4.5" y="5" width="12" height="16" rx="1.5"/><path d="M8 9h5M8 12h3"/>',
  season:'<path d="M7 4h10v4a5 5 0 01-10 0z"/><path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  club:'<path d="M12 3l7 3v6c0 4.2-3 7.5-7 9-4-1.5-7-4.8-7-9V6z"/><path d="M9.5 12.5l1.8 1.8 3.5-4"/>',
  mgr:'<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.8-4.2 3.6-6.5 7-6.5s6.2 2.3 7 6.5"/><path d="M12 14l-1.3 2.2L12 20l1.3-3.8z"/>'
};
const TABS=[["home","HOME","⌂"],["squad","SQUAD","◫"],["cards","CARDS","▤"],["season","SEASON","☰"],["club","CLUB","◎"],["mgr","MANAGER","👤"]];

/** 秘書の一言。次に何をするとよいかを、状況から1つ選ぶ。言葉はいまの秘書の口調(→grow.js の secSay) */
function secLine(S){
  const fx=CL.fx, g=S.g, pl=Object.values(g.pl);
  if(CL.alert)return CL.alert;                 // 保存の異常は何より先に知らせる
  if(S.termOver)return secSay(S,"termOver");
  const sign=Object.keys(g.pl).filter(id=>hasSign(S,id)).length;
  const omen=pl.filter(p=>p.q||p.sq).length+Object.values(g.links).filter(l=>l.gold).length;
  // ケガをした先発がいれば、入れ替えかケアを勧める(→docs/08 §8.8)
  const hurt=S.sq.slice(0,11).filter(id=>g.pl[id]&&g.pl[id].mot===0);
  if(hurt.length&&g.step!=="ready")return secSay(S,"hurt",{ n:hurt.map(cname).join("・") });
  const ms=secMilestone(S); if(ms)return ms;   // 通算の試合の節目(→docs/59 §59.6)
  const hh=secHofHint(S); if(hh)return hh;     // 殿堂入りが近い選手(→docs/56 §56.6)
  const rh=secRepHint(S); if(rh)return rh;      // ごくまれに、視察レポートの出来(親密度)をほのめかす(→docs/14 §14.170)
  if(fx.kind==="friendly"&&omen)return secSay(S,"omen");
  if(g.step!=="train"&&commLeft(S))return secSay(S,"comm",{ n:commLeft(S) });
  if(tiredStarters(S)>=TUNING.voice.manyTired)return secSay(S,"tiredMany");   // 多くの選手が疲れを訴えている(→docs/14 §14.81)
  if(teamFatigue(S)>=TUNING.grow.int.tiredSign)return secSay(S,"tired");
  if(sign)return secSay(S,"sign",{ n:sign });
  if(fx.ko&&/決勝/.test(fx.label))return secSay(S,"final",{ c:COMPS[fx.comp].name });
  if(S.played===0)return secRecall(S)||secSay(S,"welcome");   // 任期2以降の幕開けは、秘書が振り返る(→docs/59 §59.6)
  return secSay(S,"next");
}
/** 次の試合の煽り(同じ試合なら毎回同じ文) */
function hypeOf(S,fx){
  const t=tierOf(fx.opp), me=S.grade+1;
  if(fx.kind==="friendly")return "腕試しの一戦。";
  if(fx.agg)return "第1試合の結果を背負って、勝負の第2戦。";
  if(/決勝/.test(fx.label))return "頂点まで、あと一つ。";
  if(fx.kind==="league"&&S.league.done===13)return "リーグ最終節。";
  if(t>=me+2)return "強豪への挑戦。番狂わせを起こせ。";
  if(t<=me-1)return "取りこぼしは許されない。";
  return fx.kind==="cup"?"負ければ終わりの一戦。":"勝ち点3を積み上げる。";
}
/** HOME の見出し(クラブと任期) */
const powDelta=S=>{ const d=teamPower(S)-(S.ts.pow0||teamPower(S)); return d>=0.05?" +"+d.toFixed(1):d<=-0.05?" "+d.toFixed(1):""; };
/** 数え上げる数字(→docs/60 U6)。前に見せた値から、描き直したあとに数え上げる */
const cuSpan=(k,v,d)=>'<span class="cu" data-k="'+k+'" data-v="'+(+v).toFixed(d)+'" data-d="'+d+'">'+(+v).toFixed(d)+'</span>';
function cuRun(el){
  const P=CL._cu||(CL._cu={}), rm=matchMedia("(prefers-reduced-motion:reduce)").matches;
  el.querySelectorAll(".cu").forEach(n=>{
    const k=n.dataset.k, v=+n.dataset.v, d=+n.dataset.d, p=P[k]; P[k]=v;
    if(p==null||p===v||rm)return;
    const t0=performance.now(), T=TUNING.view.cuMs; n.classList.add(v>p?"cu-up":"cu-dn");
    const f=t=>{ if(!n.isConnected)return; const r=Math.min(1,(t-t0)/T), e=1-Math.pow(1-r,3);
      n.textContent=(p+(v-p)*e).toFixed(d); if(r<1)requestAnimationFrame(f); else n.classList.remove("cu-up","cu-dn"); };
    n.textContent=p.toFixed(d); requestAnimationFrame(f);
  });
}
function homeHeadHtml(){
  if(CL.S.ts&&CL.S.ts.pow0==null){ CL.S.ts.pow0=teamPower(CL.S); CL.S.ts.ax0=teamAxisPower(CL.S); }   // 任期の始め(または初めて見たとき)のチーム力と6軸(→docs/14 §14.111)
  const S=CL.S, C=TUNING.club, last=S.career.length?titleOf(S.career[S.career.length-1].title).name:null, nl=[...myTeam(S).name].length;   // 長いクラブ名は字を小さく(左の板の幅が決まっているため)
  // 2行目は1行に収まる分だけ(格・ランク・称号は CLUB にある。→docs/14 第2弾)
  const nd=teamOvr(S).toFixed(1).length+String(S.played).length+(+S.money).toFixed(0).length+(S.biz?(S.biz.fans/10000).toFixed(1).length:0);   // 数字の桁が増えたら字を少し小さく
  return '<header class="chd'+(nd>12?' tight':'')+'">'+emblemSvg(myTeam(S),30)+'<div><b class="n'+(nl>11?3:nl>9?2:1)+'">'+myTeam(S).name+'</b><small class="chd-mgr"><span>'+(S.mgr?S.mgr.name+' 監督':'')+'</span>'+mgrTitleChip(S)+'</small></div>'+
    '<div class="num pw"><small>OVR</small><b>'+cuSpan("ovr",teamOvr(S),1)+'</b></div>'+   // 合算値だけ。伸びの内訳は SQUAD の窓(→docs/14 §14.110)
    '<div class="num"><small>第'+S.term+'任期</small><b>'+S.played+'<i>/'+C.termLen+'</i></b></div>'+
    '<div class="num"><small>資金</small><b>'+cuSpan("money",S.money,0)+'<i>億</i></b></div>'+
    (S.biz?'<div class="num"><small>サポーター</small><b>'+cuSpan("fans",S.biz.fans/10000,1)+'<i>万</i></b></div>':'')+'</header>';
}
/** 次の試合のタイル。**タイル全体が押す面**で、中にボタンを置かない(pftb の決まり) */
/* ---- HOME の試合のパネルを回す(→docs/45 §45.16) ----
   過去の試合(結果)→ 次の試合 → この先の試合の大きなパネルを横に並べ、スワイプで回す(真ん中から離れたパネルほど奥へ傾く)。
   準備のボタンはパネルの下に固定。ほかのパネルを見ているときに押すと、次の試合のパネルまで回ってから準備に入る */
function nxPastPanel(h){
  const pso=h[5], w=h[2]>h[3]||(h[2]===h[3]&&pso&&pso[0]>pso[1]), l=h[2]<h[3]||(h[2]===h[3]&&pso&&pso[0]<pso[1]), r=w?'W':l?'L':'D', t=TEAMS[h[1]];
  return '<section class="tile next nx-p past">'+
    '<div class="nx-band">'+(COMPS[h[0]]&&COMPS[h[0]].grade?gradeTag(COMPS[h[0]].grade):'')+compLogo(h[0],26,true)+'<b>'+compNm(h[0])+'</b><em>'+(h[4]?compEn({ comp:h[0], label:h[4] }).round:'')+'</em><i>GAME '+(h[6]||'')+'</i></div>'+
    // チームは「エンブレムと3文字(横並び)→ 小さくチームの名前 → 得点者」。真ん中の相手の名前の行は出さない(→docs/45 §45.16)
    '<div class="nx-vs"><div class="me"><span class="tm">'+emblemSvg(myTeam(CL.S),46)+'<b>'+myTeam(CL.S).short+'</b></span><small class="tn">'+myTeam(CL.S).name+'</small>'+nxScorers(h,"H")+'</div>'+
      '<span class="nx-sc r-'+r+'">'+h[2]+'<i>-</i>'+h[3]+(pso?'<small>PK '+pso[0]+'-'+pso[1]+'</small>':'')+'<em class="nx-res"><b class="sd-res '+r+'">'+r+'</b></em></span>'+   // 勝ち負けの札はスコアのすぐ下
      '<div class="op">'+(t?'<span class="tm">'+emblemSvg(Object.assign({ id:h[1] },t),46)+'<b>'+t.short+'</b></span><small class="tn">'+teamNameOf(t)+'</small>'+nxScorers(h,"A"):'')+'</div></div>'+
    '</section>';
}
/** 試合のあとのパネル: その側の得点者を最大3人(その試合のクラブ新聞の記事から。名前と分) */
function nxScorers(h,side){
  const a=(CL.S.paper||[]).find(x=>x.term===CL.S.term&&x.no===h[6]&&x.goals); if(!a)return '';
  const g=a.goals.filter(x=>side==="A"?x[2]==="A":x[2]!=="A").slice(0,3);
  return g.length?'<ul class="nx-gl">'+g.map(x=>'<li>'+(CARDS[x[1]]?nameOf(CARDS[x[1]]):'')+' <i>'+x[0]+"'</i></li>").join("")+'</ul>':'';
}
function nxFutPanel(r){
  const t=r.opp&&TEAMS[r.opp], comp=COMPS[r.comp];
  return '<section class="tile next nx-p fut">'+
    '<div class="nx-band">'+(comp&&comp.grade?gradeTag(comp.grade):'')+compLogo(r.comp,26,true)+'<b>'+compNm(r.comp)+'</b><em>'+(r.label?compEn(r).round:'')+'</em><i>GAME '+r.no+'</i></div>'+

    '<div class="nx-vs"><div class="me">'+emblemSvg(myTeam(CL.S),46)+'<b>'+myTeam(CL.S).short+'</b></div><span class="vs">VS</span>'+
      '<div class="op">'+(t?emblemSvg(Object.assign({ id:r.opp },t),46)+'<b>'+t.short+'</b>':'<i class="ms-q">?</i><b>—</b>')+'</div></div>'+
    '<p class="nx-opp">'+(t?teamNameOf(t)+' <span>'+"★".repeat(tierOf(r.opp))+'</span>':(r.cup?"開催予定："+(TROPHY_SHORT[r.cup]||compNm(r.cup)):(r.slot?(TROPHY_SHORT[r.slot]||compNm(r.slot))+" の枠":r.note)||'相手は当日に決まる'))+'</p>'+
    '<p class="nx-meta">'+(r.comp==="FR"?'FRIENDLY':(r.home?'HOME':'AWAY'))+'</p></section>';
}
/** パネルを回す仕組み: 次の試合を真ん中に置き、回すと傾ける。to(i, fn) … i 番目まで回して fn */
function msBind(){
  const row=document.querySelector("#club .nx-row"); if(!row)return;
  const cs=[...row.children], now=+row.dataset.now||0;
  row.style.setProperty("--pw",(row.clientWidth-70)+"px");   // パネルの幅(となりが左右の端に 35px ほどのぞく)
  const tilt=()=>{ const c=row.scrollLeft+row.clientWidth/2;
    cs.forEach(e=>{ const d=(e.offsetLeft+e.offsetWidth/2-c)/row.clientWidth, a=Math.max(-1.4,Math.min(1.4,d*1.4)), q=Math.abs(a);
      e.style.transform='perspective(900px) rotateY('+(-a*28).toFixed(1)+'deg) scale('+(1-Math.min(1,q)*0.14).toFixed(3)+')';
      e.style.opacity=(1-Math.min(1,q)*0.35).toFixed(2); e.style.zIndex=String(100-Math.round(q*40)); }); };   // 真ん中が手前、となりは奥で端がのぞく
  const at=i=>cs[i].offsetLeft+cs[i].offsetWidth/2-row.clientWidth/2;
  row.scrollLeft=at(now); tilt();
  row.addEventListener("scroll",()=>requestAnimationFrame(tilt),{ passive:true });
  CL.nxSpin=fn=>{ const from=row.scrollLeft, to=at(now);
    if(Math.abs(from-to)<4){ fn(); return; }
    // くるくるっと: 次の試合のパネルまで回す(遠いほど少し長く)
    const T=Math.min(700,280+Math.abs(from-to)/row.clientWidth*160), t0=performance.now(), ease=x=>1-Math.pow(1-x,3);
    row.style.scrollSnapType="none";
    const step=n=>{ const k=Math.min(1,(n-t0)/T); row.scrollLeft=from+(to-from)*ease(k); tilt();
      if(k<1)requestAnimationFrame(step); else{ row.style.scrollSnapType=""; setTimeout(fn,120); } };
    requestAnimationFrame(step); };
}
function nextTileHtml(){
  const S=CL.S, fx=CL.fx, comp=COMPS[fx.comp], t=TEAMS[fx.opp], kp=CARDS[t.kp], st=styleOfCard(kp);
  const go=S.g.step==="train"?"準備をはじめる":"準備のつづき";
  // カップの1戦目: エントリーか棄権を選ぶまで準備に入れない(準備を始めたあとの古いセーブはそのまま対戦へ)
  if(fx.ask&&S.g.step==="train")return entryTileHtml();
  const fr=fx.kind==="friendly"&&fx.missed&&S.g.step==="train";   // フレンドリー: 節を飛ばせる(→docs/22)
  const h='<section class="tile next'+(fr?' two':'')+'"'+(fr?'':' data-act="go"')+'>'+
    '<div class="nx-band">'+gradeTag(comp.grade)+compLogo(fx.comp,26,true)+'<b>'+compNm(fx.comp)+'</b><em>'+compEn(fx).round+'</em><i>GAME '+fx.no+'</i></div>'+
    '<div class="nx-vs"><div class="me">'+emblemSvg(myTeam(CL.S),46)+'<b>'+myTeam(CL.S).short+'</b></div>'+
      '<span class="vs">VS</span>'+
      '<div class="op">'+emblemSvg(t,46)+'<b>'+t.short+'</b></div></div>'+
    '<p class="nx-opp">'+teamNameOf(t)+' <span>'+"★".repeat(tierOf(fx.opp))+'</span></p>'+
    '<p class="nx-meta">KP '+nameOf(kp)+(st?' ・ '+st.name:'')+' ・ '+formName(t.form)+
      (fx.kind==="friendly"?"":fx.home?" ・ HOME":" ・ AWAY")+(fx.agg?' ・ 第1試合 '+fx.agg[0]+'-'+fx.agg[1]:fx.ko?' ・ KNOCK OUT':'')+'</p>'+
    (fx.missed?'<p class="nx-meta dim">'+(TROPHY_SHORT[fx.missed]||compNm(fx.missed))+' の枠 ・ '+(({ "条件を満たしていない":"条件未達" })[fx.why]||fx.why)+'</p>':'')+
    '</section>';
  // パネルを回す: 過去の試合(最大4)→ 次の試合 → この先(4)。直近の結果は過去のパネルで見せる(「直近」の行はやめた。→docs/45 §45.16)
  const past=(S.history||[]).slice(-4).map(nxPastPanel), fut=upcoming(S,5).slice(1).map(nxFutPanel);
  const now=h.replace('<section class="tile next'+(fr?' two':'')+'"'+(fr?'':' data-act="go"'),'<section class="tile next nx-p now'+(fr?' two':'')+'"');
  return '<div class="bz bzh"><div class="nx-car"><div class="nx-row" data-now="'+past.length+'">'+past.join("")+now+fut.join("")+'</div></div>'+homeDispFoot()+'</div><div class="nx-car nx-acts">'+   // 次の試合・調子・MATCH REPORT は黒い縁のディスプレイの中、ボタンはその下(→docs/63 §63.9)
    (fr?'<div class="nx-go2 nx-btm"><button class="go" data-act="nxgo" data-v="go">'+go+'</button><button class="sk" data-act="nxgo" data-v="skipslot">スキップ</button></div>'
      :'<div class="nx-go nx-btm" data-act="nxgo" data-v="go"><span>'+go+'</span></div>')+'</div>';
}
/** カップのエントリー受付(1戦目の前。→docs/20 §20.4)。エントリーすると対戦の札、棄権するとフレンドリーの札に変わる */
function entryTileHtml(){
  const S=CL.S, fx=CL.fx, comp=COMPS[fx.comp], st=comp.stages;
  const flow=st.map(x=>compEn({ comp:fx.comp, label:x[1].replace(/ 第\d試合$/,"") }).round).filter((x,i,a)=>a.indexOf(x)===i).join(" → ");
  return '<div class="bz bzh"><section class="tile next two entry">'+
    '<i class="en-wm" aria-hidden="true">'+compLogo(fx.comp,170,true)+'</i>'+   // 右の余白に大会のロゴを薄く大きく(→docs/45 §45.18)
    '<div class="nx-band">'+gradeTag(comp.grade)+compLogo(fx.comp,26,true)+'<b>'+compNm(fx.comp)+'</b><em>ENTRY</em><i>GAME '+fx.no+'</i></div>'+
    '<div class="en-cup">'+trophyIconSvg(fx.comp,false)+'<div><b>'+compNm(fx.comp)+'</b><small>'+flow+'(全'+st.length+'試合)</small>'+
      '<small>組み合わせはエントリーで発表</small></div></div>'+
    '<div class="nx-go2"><button class="go" data-act="cupenter">エントリー</button><button class="sk" data-act="decline">棄権</button></div></section>'+homeDispFoot()+'</div>';
}
/** HOME のディスプレイの下の段: 調子の帯と MATCH REPORT */
const homeDispFoot=()=>formStripHtml()+mrepLineHtml();
/** 試合の結果の印(W/D/L) */
const wdlOf=a=>{ const d=a.hg-a.ag, w=d>0||(d===0&&a.pso&&a.pso[0]>a.pso[1]), l=d<0||(d===0&&a.pso&&a.pso[0]<a.pso[1]); return w?"W":l?"L":"D"; };
/* ---- WEEKLY NEWS(→docs/14 第2弾)。最新号のゴシップから大事な順に1件を、HOME に1行で ---- */
const NEWS_ORDER=["【速報】","【独占】","【話題】","【分析】","【スポンサー】","【クラブ】","【うわさ】"];
function newsPick(a){
  if(!a)return null;
  if(a.topic==="story")return a.head;   // レジェンドの軌跡は一面の見出しを
  for(const t of NEWS_ORDER){ const x=a.side.find(y=>y.indexOf(t)===0); if(x)return x; }
  return a.head;
}
/** 号の見分け(最大30号で古いものから消えるので、数ではなく任期と試合で) */
const paperKey=a=>a?a.term+":"+a.no+(a.ls?":L":""):"";   // ls … レジェンドの軌跡の号(同じ試合数の号と見分ける。→docs/50)
function newsLineHtml(){
  const S=CL.S, P=S.paper||[], a=P[P.length-1]; if(!a)return "";
  const unread=S.paperSeen!==paperKey(a), more=a.side.length-1;
  return '<button class="tile news'+(unread?' unread':'')+'" data-act="news"><i class="nw-tag">WEEKLY<br>NEWS</i>'+
    '<span class="nw-line">'+newsPick(a)+'</span>'+(more>0?'<em>+'+more+'</em>':'')+'<b>›</b></button>';
}
/** 秘書が HOME に出るのは、伝えることがあるときだけ(定型の一言は出さない) */
function secNeeded(S){
  if(CL.alert||CL.secDone)return true;
  if(S.sec&&S.sec.ev!=null)return true;
  const g=S.g, fx=CL.fx;
  if(S.sq.slice(0,11).some(id=>g.pl[id]&&g.pl[id].mot===0)&&g.step!=="ready")return true;   // ケガ
  if(fx&&fx.kind==="friendly"&&(Object.values(g.pl).some(p=>p.q||p.sq)||Object.values(g.links).some(l=>l.gold)))return true;   // 兆し
  if(fx&&fx.ko&&/決勝/.test(fx.label||""))return true;
  if(secRepHint(S)||secHofHint(S))return true;
  return S.played===0;                            // 最初のあいさつ
}
/** 秘書の一言 */
function secHtml(){
  const S=CL.S, se=secOf(S);
  // 監督室の短い会話(親密度のイベント)。会話があるときは一言の札を出さない(秘書の札は1枚。保存の異常だけは別に出す。→docs/47 A1)
  const ev=S.sec&&S.sec.ev!=null?SEC_EVENTS[S.sec.ev]:null, talk=!S.termOver&&(ev||CL.secDone);
  let h=talk&&!CL.alert?'':'<section class="sec">'+secAv(S)+'<div><b class="sec-nm">'+se.name+'</b><p>'+secLine(S)+'</p></div></section>';
  if(ev&&!S.termOver)h+='<section class="sec sec-ev">'+secAv(S)+'<div><b class="sec-nm">'+se.name+'<em class="sec-tag talk">TALK</em></b><p>「'+secEvQ(S,ev)+'」</p>'+
    '<div class="sec-ch">'+ev.ch.map((c,i)=>'<button class="btn ch" data-act="secev" data-i="'+i+'">'+c[0]+'</button>').join("")+'</div></div></section>';
  else if(CL.secDone&&!S.termOver)h+=talkDoneHtml(CL.secDone,secAv(S),se.name,"TALK");
  return h;
}
/**
 * 答えたあとの会話(→docs/14 §14.165)。問いはそのまま、下に監督の答え(右・赤)と相手のリアクション(左・白)。
 * 次の試合に入るまで残す。動き(答え → 少し間をおいてリアクション)は最初の1回だけ
 */
function talkDoneHtml(d,av,nm,tag){
  const an=d.seen?'':' anim'; d.seen=true;
  return '<section class="sec sec-ev done'+an+'">'+av+'<div><b class="sec-nm">'+nm+'<em class="sec-tag">'+tag+'</em></b><p>'+d.q+'</p>'+
    '<div class="tk-me"><span>'+d.a+'</span></div>'+
    (d.rx?'<div class="tk-rx">'+(d.id&&CARDS[d.id]&&artSrc(CARDS[d.id],"stand")?'<i class="sec-av pl-av rx-av"><img src="'+artSrc(CARDS[d.id],"stand")+'" alt=""></i>':'')+'<div><small>'+d.who+'</small><p>「'+d.rx+'」</p></div></div>':'')+'</div></section>';   // 返事をした選手の顔(→docs/14 §14.213)
}
/** CLUB の秘書の欄: いまの秘書と親密度。開くと選び直せる */
function secClubHtml(){
  const S=CL.S, se=secOf(S), b=secBond(S), lv=secLv(S), t=TUNING.sec.lv;
  if(CL.secOpen)return secPickHtml("SECRETARY");
  const f=secArt(se.id,"full");
  return '<section class="card sec-card"><h3>SECRETARY</h3>'+
    '<div class="sc-row">'+(f?'<img class="sp-full" src="'+f+'" alt="">':'')+'<div>'+
    '<p><b>'+se.name+'</b> ・ '+se.desc+'</p><p class="dim">親密度 '+SEC_LV_LABEL[lv]+(lv<t.length?'(次まで '+(t[lv]-b)+')':'')+
    '</p><p class="sc-say">「'+secSay(S,"next")+'」</p></div></div>'+
    '<button class="btn btn-lite" data-act="secopen">秘書を替える</button></section>';   // 見出しを英字にしたときに消えていた入口を戻す(→docs/14 §14.211)
}
/* ---- スタジアムと施設(→docs/05 §5.13) ---- */
/** スタジアムの絵(夜)。段が上がるほどスタンドが高く広く、照明塔と屋根が付く(独自の意匠 →docs/14 第3弾) */
function stadiumSvg(lv){
  // オーナーが用意した5段の絵があれば、それを使う(→docs/14 §14.150)。無ければ下の手描きの SVG
  if(typeof STAD_ART!=="undefined"&&STAD_ART[(lv||1)-1])return '<img class="stad-img" src="'+STAD_ART[Math.max(1,Math.min(5,lv||1))-1]+'" alt="スタジアム Lv'+lv+'">';
  return stadiumSvgOld(lv);
}
function stadiumSvgOld(lv){
  const H=[0,16,26,38,50,58][lv]||16, top=92-H, wide=lv>=4;
  let g='<defs><linearGradient id="stSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a14"/><stop offset="1" stop-color="#1c2540"/></linearGradient>'+
    '<linearGradient id="stBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></linearGradient>'+
    '<linearGradient id="stPitch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e8a45"/><stop offset="1" stop-color="#1d6a33"/></linearGradient></defs>'+
    '<rect x="0" y="0" width="300" height="120" fill="url(#stSky)"/>';
  // 星
  for(let k=0;k<18;k++){ const x=(k*53)%300, y=(k*29)%40+4; g+='<circle cx="'+x+'" cy="'+y+'" r="'+(k%3?0.6:1)+'" fill="#fff" opacity=".6"/>'; }
  // 照明の光の筋(Lv3 から)
  if(lv>=3)[[16,1],[284,-1]].forEach(([x,d])=>{ const y=lv>=4?14:24;
    g+='<polygon points="'+x+','+y+' '+(x+d*150)+',100 '+(x+d*70)+',100" fill="url(#stBeam)"/>'; });
  // スタンド: 斜めの段(左右の端ほど高い)。座席の赤と通路の線
  const stand=(x0,x1,h)=>{ let q='<polygon points="'+x0+',92 '+x0+','+(92-h)+' '+x1+','+(92-h*0.82)+' '+x1+',92" fill="#5a0f1c"/>';
    for(let y=92-h+5;y<92;y+=5)q+='<line x1="'+x0+'" y1="'+y+'" x2="'+x1+'" y2="'+(y+(h*0.18)*(92-y)/h)+'" stroke="#c8102e" stroke-width="2.2" opacity=".85"/>';
    return q; };
  g+=stand(0,wide?130:110,H)+stand(300,wide?170:190,H);
  if(lv>=2)g+='<rect x="'+(wide?130:110)+'" y="'+(92-H*0.55)+'" width="'+(wide?40:80)+'" height="'+(H*0.55)+'" fill="#3d0a14"/>';
  // 観客の点(段が上がるほど多い)
  for(let k=0;k<lv*26;k++){ const r1=hashStr("st"+k), x=r1%300, y=92-((r1>>9)%Math.max(4,H-4))-2; g+='<rect x="'+x+'" y="'+y+'" width="1.4" height="1.4" fill="'+(k%4?"#ffd9de":"#fff")+'" opacity=".7"/>'; }
  // 屋根(Lv5)
  if(lv>=5)g+='<path d="M0 '+(top-4)+' Q150 '+(top-22)+' 300 '+(top-4)+'" fill="none" stroke="#c9d1dc" stroke-width="5"/>';
  // 照明塔(Lv3 から)
  if(lv>=3)[16,284].forEach(x=>{ const y=lv>=4?14:24;
    g+='<line x1="'+x+'" y1="92" x2="'+x+'" y2="'+y+'" stroke="#8a93a6" stroke-width="2.5"/><rect x="'+(x-9)+'" y="'+(y-5)+'" width="18" height="7" rx="1" fill="#fff6c8"/>'; });
  // ピッチ
  g+='<rect x="0" y="92" width="300" height="28" fill="url(#stPitch)"/>'+
    '<rect x="60" y="96" width="180" height="20" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/><line x1="150" y1="96" x2="150" y2="116" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/>'+
    '<circle cx="150" cy="106" r="5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/>';
  return '<svg class="stad-svg" viewBox="0 0 300 120" preserveAspectRatio="xMidYMax meet">'+g+'</svg>';
}
/** HOME の改修の知らせ(秘書の言葉で)。払うか見送るか */
/** スタジアムの改修の話の問い(秘書の言葉と絵) */
function stadOfferQ(S){
  const o=S.biz.offer, nx=TUNING.biz.stad[o.lv-1], why=o.why==="資金"?secSay(S,"stadMoney"):secSay(S,"stadRep",{ r:o.why });
  return why+secSay(S,"stad",{ nm:nx.name, cap:(nx.cap/10000).toFixed(1), c:o.cost, d:o.why!=="資金"?"(今なら割引)":"" })+'</p>'+stadiumSvg(o.lv)+'<p class="dim0">';
}
function stadOfferHtml(){
  const S=CL.S, o=S.biz&&S.biz.offer;
  if(!o&&CL.stadDone&&!S.termOver)return talkDoneHtml(CL.stadDone,secAv(S),secOf(S).name,"STADIUM").replace('class="sec sec-ev done','class="sec sec-ev stad-offer done');   // 答えたあと(→docs/14 §14.197)
  if(!o||S.termOver)return "";
  return '<section class="sec stad-offer">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">STADIUM</em></b>'+
    '<p>'+stadOfferQ(S)+'</p>'+
    '<div class="sec-ch"><button class="btn ch" data-act="stad" data-v="1"'+(S.money<o.cost?' disabled':'')+'>改修する(資金 '+S.money.toFixed(0)+'億)</button>'+
    '<button class="btn ch" data-act="stad" data-v="0">見送る</button></div></div></section>';
}
/* ---- スポンサー(→docs/05 §5.14)。マスタは club.js の SP_IND(業種 × ☆1〜5) ---- */
const spStars=r=>"★".repeat(r)+"☆".repeat(5-r);
function missionsHtml(ms){
  return '<ul class="msn">'+ms.map(m=>'<li class="'+(m.done?'ok':m.fail?'ng':'')+'"><b>'+missionTxt(m)+'</b><em>'+missionProg(m)+'</em></li>').join("")+'</ul>';
}
/** 1社ぶん(業種・☆・収入・報酬・ミッション) */
function spCardHtml(o){
  const ind=spIndOf(o.ind);
  // 頭は会社の色の帯に白抜きのロゴ(→docs/35 §35.3)。社名・業種・収入はその下
  return '<div class="sp-bn" style="--spc:'+spColors(o)[0]+'">'+spLogoSvg(o,true)+(o.rare?'<em class="sp-rare">RARE</em>':'')+'<span class="st">'+spStars(o.rank)+'</span></div>'+
    '<div class="spo-h"><b>'+o.name+'</b><i>'+ind.name+'</i>'+
    '<small>1試合 '+o.pay.toFixed(2)+'億 ・ ミッションを達成するたびに報酬</small></div>'+
    '<p class="rw"><b>'+spItem(ind,o.rank)+'</b> '+spEffTxt(ind.eff,o.rank)+'(<u>'+spDur(ind,o.rank)+'試合</u>)</p>'+
    (o.rare?'<p class="rw oil"><b>オイルマネー</b> 契約しているあいだ、カードの金パック(ワールドクラス・レジェンド)が出る率 ×'+TUNING.pack.oilK+'</p>':'')+missionsHtml(o.ms);
}
/** 候補から選ぶ。first なら選ばないと始められない(任期の始め)、そうでなければ今の契約を続けられる */
function spPickHtml(first){
  const S=CL.S, Z=S.biz;
  return '<section class="card sppick"><h3>SPONSOR</h3>'+
    Z.offers.map((o,i)=>'<div class="spo r'+o.rank+(o.rare?' rare':'')+'">'+spCardHtml(o)+
      '<button class="btn btn-main" data-act="spsign" data-i="'+i+'">この社と契約する</button></div>').join("")+
    (!first&&Z.sp?'<button class="btn btn-sub" data-act="spkeep">'+Z.sp.name+' との契約を続ける(ミッションは新しくなる)</button>':'')+'</section>';
}
/** いま効いている報酬の効果 */
function spBoostHtml(){
  const Z=CL.S.biz, on=SP_IND.filter(x=>Z.boost[x.eff]>0);
  return on.length?'<p class="boost">'+on.map(x=>{ const r=Z.boostRank[x.eff]||1; return spItem(x,r)+': '+spEffTxt(x.eff,r)+' 残り'+Z.boost[x.eff]+'試合'; }).join('<br>')+'</p>':'';
}
/** HOME: 区切りのスポンサーの候補は1行の帯にたたむ(押すと開く) */
function spRenewBarHtml(){ return '<button class="tile sp-bar" data-act="spopen">📣 スポンサーの契約を更新できます<b>›</b></button>'; }
/** HOME: スポンサーは1行(社名・ミッションの達成数・効いている効果)。詳しくは CLUB タブ */
/** CLUB のスポンサーの欄(胸ロゴとミッションの進み) */
function spTileHtml(){
  const S=CL.S, sp=S.biz&&S.biz.sp; if(!sp||S.termOver)return "";
  return '<section class="tile sptile"><h3>SPONSOR</h3><div class="spo r'+sp.rank+'">'+spCardHtml(sp)+'</div>'+spBoostHtml()+'</section>';
}
/** CLUB のスタジアムと施設の欄 */
function bizClubHtml(){
  const S=CL.S, Z=S.biz; if(!Z)return "";
  const sd=stadOf(S), nx=TUNING.biz.stad[Z.stad];
  let st='<section class="card stad"><h3>STADIUM</h3>'+stadiumSvg(Z.stad)+
    '<p>収容 <b>'+(sd.cap/10000).toFixed(1)+'万人</b> ・ ファン <b>'+(Z.fans/10000).toFixed(1)+'万人</b>'+(Z.att?' ・ 前のホーム '+(Z.att/10000).toFixed(1)+'万人':'')+'</p>'+
    '<p class="dim">'+(nx?'次の改修: 「'+nx.name+'」'+nx.cost+'億':'これ以上の改修はない')+'</p></section>';
  // 施設(お金を使う唯一の操作)を先に、スタジアムの絵はそのあと(→docs/14 第2弾)
  const mx=TUNING.biz.facCost.length;
  let h='<section class="card facs"><h3>FACILITIES</h3><div class="fac-grid">'+FAC_KEYS.map(k=>{
    const lv=Z.fac[k], c=facCost(S,k), f=FAC_INFO[k];
    return '<div class="fac'+(lv?' on':'')+'"><div><b>'+f.name+'</b><span class="fac-lv"><i>Lv'+lv+'</i>'+Array.from({ length:mx },(_,i)=>'<u class="'+(i<lv?'on':'')+'"></u>').join("")+'</span><small>'+f.eff+(lv?'(いま '+facEffTxt(k,lv)+')':'')+'</small></div>'+
      (c==null?'<span class="dim">最大</span>':'<button class="btn btn-lite" data-act="fac" data-v="'+k+'"'+(S.money<c?' disabled':'')+'>'+c+'億で'+(lv?'上げる':'建てる')+'</button>')+'</div>'; }).join("")+'</div></section>';
  return h+st;
}
const facEffTxt=(k,lv)=>k==="med"?"疲労の残り ×"+TUNING.biz.medFat[lv]+"・ケガが治る率 +"+Math.round(TUNING.biz.medHeal[lv]*100)+"%"
  :"経験 ×"+TUNING.biz.facK[lv];
/* ---- 監督能力(→docs/10 §10.2 C)。準備の画面の下で、1試合に3つまでセットする ---- */
/* ---- 視察(→docs/18)。コミュニケーションと戦略方針のあいだ。秘書が相手の SQUAD を整理して伝える ---- */
// 監督の型を、秘書の言い回しで(→docs/18 §18.4)
const PERS_DESC={ steady:"いつもの戦い方を崩さない、手堅い人", quick:"試合の流れを読むのが得意な人",
  stubborn:"自分たちのやり方を最後まで貫く人", attack:"同点でも終盤は攻めてくる、強気な人",
  careful:"リードするとすぐに守りを固める、慎重な人" };
// 強い2つの軸の組 → チームの色(たとえ)
const AX_STYLE={ OS:"速い攻撃", OP:"力強い攻撃", OR:"技術で崩す攻撃", OC:"前から奪って攻める", DP:"体を張った堅い守り", CD:"粘り強く奪う守備",
  RS:"素早いパス回し", CR:"ボールを持つ時間が長い戦い", CS:"よく走り回る", CP:"球際の強さ", DS:"戻りの速い守り", DR:"落ち着いた組み立て",
  OD:"攻守のバランス", PS:"体の強さと速さ", PR:"技術と強さ", DO:"攻守のバランス" };
const AX_WORD={ O:"攻める力", D:"守る力", R:"ボールを持つ力", C:"奪う力", S:"速さ", P:"強さ" };
const AX_ADVICE={ O:"積極的に攻める", D:"落ち着いて守りから入る", R:"ボールを持って主導権を握る",
  C:"前から奪いにいく", S:"スピードで振り切る", P:"競り合いで勝負する" };
/** 軸ごとの戦力(先発の能力の平均。足すと OVR)。cards … 先発11枚 */
function axisPowerOf(cards){
  const out={ O:0, D:0, R:0, C:0, S:0, P:0 };
  for(const c of cards)for(const k of STATS)out[PARAM_AXIS[k]]+=c[k]/cards.length;
  return out;
}
const cardTotal=c=>STATS.reduce((s,k)=>s+c[k],0);
function axisWithGraph(pw,g){ const b=graphStatBonus(g), o={}; for(const a in pw)o[a]=pw[a]+(b[AXIS_PARAM[a]]||0); return o; }
/** マッチアップの2色: 両チームのチームカラー。近すぎるときは相手を墨に */
function muColors(S,fx){
  const me=teamColor(myTeam(S)), op=teamColor(Object.assign({ id:fx.opp },TEAMS[fx.opp]));
  const rgb=h=>{ const m=/^#?([0-9a-f]{6})$/i.exec(h||""); if(!m)return null; const n=parseInt(m[1],16); return [n>>16,(n>>8)&255,n&255]; };
  const hue=c=>{ const [r,g,b]=c.map(v=>v/255), mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn; if(d<0.08)return null;
    const h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4; return (h*60+360)%360; };
  const a=rgb(me), b=rgb(op); if(!a||!b)return [me,op];
  const ha=hue(a), hb=hue(b), dh=ha==null||hb==null?(ha===hb?0:180):Math.min(Math.abs(ha-hb),360-Math.abs(ha-hb));
  return [me,dh<40?"#3d404a":op];   // 色合いが近い(青と水色など)ときは相手を墨に
}
/**
 * 相手の CAP とキッカー(→docs/18 §18.3)。試合と同じ決め方: CAP はキャプテンの適性が一番高い選手(同じなら年長。engine.js の buildTeam)、
 * キッカーは指名が無いので、その場の一番うまい選手(engine.js の spKicker を、試合前の能力で)
 */
function oppRoles(def){
  const xi=def.xi.map(s=>s.card), fld=xi.filter(c=>c.pos!=="GK");
  const best=f=>fld.slice().sort((a,b)=>f(b)-f(a))[0]||null;
  const cap=xi.slice().sort((a,b)=>capApt(b)-capApt(a)||b.age-a.age)[0];
  return { cap:cap&&cap.id, kp:def.kp, pk:(best(c=>c.off*1.2+c.tec)||{}).id, fk:(best(c=>c.tec*1.2+c.off*0.8)||{}).id, ck:(best(c=>c.tec+c.pow*0.6)||{}).id };
}
/** 秘書の報告(相手の情報を整理した数行)。数字は出さず、たとえで伝える(→docs/18 §18.4) */
function scoutReport(S,fx,def){
  // 軸の力 = 選手の能力 + チームの成長グラフの上乗せ(試合と同じ graphStatBonus。両チームとも。→docs/62 §62.6)
  const t=TEAMS[fx.opp], tier=tierOf(fx.opp), xi=def.xi.map(s=>s.card), opw=axisWithGraph(axisPowerOf(xi),def.graph), mpw=axisWithGraph(teamAxisPower(S),Object.assign({},S.g.graph,{ gold:S.g.gold }));
  const ovO=xi.reduce((s,c)=>s+cardTotal(c),0)/xi.length+graphOvr(def.graph), ovM=teamOvr(S);   // OVR = 選手 + 成長
  const ax=Object.keys(opw), hi=ax.slice().sort((a,b)=>opw[b]-opw[a]);
  const kc=def.kp&&CARDS[def.kp], st=kc?styleOfCard(kc):null, kx=def.xi.find(s=>s.card.id===def.kp), rk=st?styleRank({ graph:def.graph },st,kx?kx.card.ss:null):null;
  const pick=(f,g)=>xi.filter(f).sort((a,b)=>g(b)-g(a))[0];
  const atk=pick(c=>c.pos!=="GK"&&c.pos!=="DF",c=>c.off*1.2+c.tec+c.spd), dfn=pick(c=>c.pos==="DF"||c.pos==="GK",c=>c.def*1.2+c.pow);
  const pers=TUNING.coach.pers[def.pers]||TUNING.coach.pers.steady, nm=c=>c?c.no+" "+nameOf(c):"—";
  const lines=[];
  // チームの色(強い2つの軸)
  const key=[hi[0],hi[1]].sort().join(""), sty=AX_STYLE[key]||AX_STYLE[[hi[1],hi[0]].join("")]||"まとまった戦い";
  const say=(k,v)=>lines.push(secSay(S,k,v));
  say("scStyle",{ s:sty });
  // こちらが上回る軸
  const adv=ax.filter(a=>mpw[a]>opw[a]+0.3).sort((a,b)=>(mpw[b]-opw[b])-(mpw[a]-opw[a]))[0];
  if(adv)say("scAdv",{ w:AX_WORD[adv], a:AX_ADVICE[adv] }); else say("scNoAdv");
  say("scPers",{ p:PERS_DESC[def.pers]||PERS_DESC.steady });
  // KP のスタイル(何をしてくるか)
  if(st){ const g=String(st.get||"").split(/[。、]/)[0];
    if(st.scope==="team")say("scKpTeam",{ g }); else say("scKpOne",{ n:nm(kc), g });
    if(def.rareOpp&&rareOfCard(kc))say("scRare",{ n:nm(kc) }); }
  const pillarIx=atk||dfn?lines.length:-1;
  if(atk||dfn)say("scPillar",{ x:(atk?"攻めは "+nm(atk):"")+(atk&&dfn?"、":"")+(dfn?"守りは "+nm(dfn):"") });
  const OR=oppRoles(def), kick={}; for(const k of ["pk","fk","ck"]){ const id=OR[k]; (kick[id]=kick[id]||[]).push(k.toUpperCase()); }
  say("scRoles",{ c:nm(CARDS[OR.cap]), k:Object.keys(kick).map(id=>kick[id].join("・")+" を "+nm(CARDS[id])).join("、") });
  say(ovM>=ovO+2?"scUp":ovO>=ovM+2?"scDown":"scEven");
  return { lines, opw, mpw, ovO, ovM, kc, st, rk, tier, pers, atk, dfn, pillarIx };
}
/** SEASON から見る相手の SQUAD(フロート。視察レポートは出さない)。リーグの相手は、Premier Div なら育成レベル最大で */
function oppViewModalHtml(){
  const S=CL.S, id=CL.oppView; if(!id||!TEAMS[id])return "";
  const inLg=S.league&&S.league.clubs.includes(id), def=oppDefOf(S,{ opp:id, kind:inLg?"league":"cup" });
  return '<div class="kmodal mid" data-act="oppvclose"><div class="kmod-box opp-vbox" data-act="none">'+
    '<header class="km-head"><span></span><b>OPPONENT</b><small>'+teamNameOf(TEAMS[id])+'</small><span></span><button class="km-x" data-act="oppvclose" aria-label="閉じる">×</button></header>'+
    '<div class="ov-body">'+scoutRepModalHtml(true,CL.fx&&CL.fx.opp===id?null:{ opp:id, kind:inLg?"league":"cup" })+'</div></div></div>';   // 視察と同じスカウティングレポート(→docs/34 §34.13)
}
/** 相手の選手のカードの裏(フロート) */
/** 視察レポート(秘書の報告)のフロート */
function scoutRepModalHtml(inline,fx0){
  // 報告書の書式(→docs/14 §14.166): 題と判子 → 相手・大会・作成者 → 01 総合評価 → 02 戦力比較 → 03 要注意人物 → 04 所見 → 署名
  // fx0 … SEASON から次の試合でない相手を見るとき(→docs/34 §34.13)。大会の行は出さない
  const S=CL.S, fx=fx0||CL.fx, def=oppDefOf(S,fx), R=scoutReport(S,fx,def), se=secOf(S), t=TEAMS[fx.opp];
  const nm=c=>c?c.no+" "+nameOf(c):"—", en=fx0?null:compEn(fx);
  // 秘書の親密度で読める量が変わる(→docs/14 §14.167)。読めないところは黒塗り
  const lv=secLv(S), RP=TUNING.sec.rep, keyOk=k=>RP.key[lv].includes(k);
  const rng=mulberry32((S.seed^hashStr("srep:"+S.term+":"+S.played+":"+fx.opp))>>>0);   // どの所見が読めるかは、この試合の中では変わらない
  const hide=i=>i===R.pillarIx&&!(keyOk("atk")&&keyOk("dfn"));   // 柱の名前が出る所見は、両方の柱が読めるまで選ばない
  const order=R.lines.map((l,i)=>({ i, r:rng()+(hide(i)?9:0) })).sort((a,b)=>a.r-b.r), open=new Set(order.slice(0,RP.notes[lv]).map(o=>o.i));
  const red=w=>'<s class="sr-red" style="width:'+w+'%"></s>';
  const sub=(def.bench||[]).filter(c=>c.pos!=="GK").sort((a,b)=>(b.off*1.2+b.spd+b.tec)-(a.off*1.2+a.spd+a.tec))[0];   // スーパーサブ(控えで攻めの力がいちばん)
  const keyRow=(k,tag,c,lab)=>c?'<li'+(keyOk(k)?'':' class="lock"')+'><i>'+tag+'</i>'+(keyOk(k)?'<b>'+nm(c)+'</b>':red(38))+'<span>'+lab+'</span></li>':'';
  const vd=R.ovM>=R.ovO+2?["up","LEAD"]:R.ovO>=R.ovM+2?["dn","BEHIND"]:["ev","EVEN"];   // 英字の判子(→docs/14 §14.168)
  const bw=v=>Math.max(4,Math.min(100,(v-6)/12*100)).toFixed(0);
  const axRow=a=>{ const m=R.mpw[a], o=R.opw[a], d=m-o, mk=d>0.3?'<i class="up">▲</i>':d<-0.3?'<i class="dn">▼</i>':'<i class="ev">＝</i>';
    return '<tr><th>'+AXIS_ABBR[a]+'</th><td class="me"><u style="width:'+bw(m)+'%"></u><b>'+m.toFixed(1)+'</b></td><td class="mk">'+mk+'</td><td class="op"><u style="width:'+bw(o)+'%"></u><b>'+o.toFixed(1)+'</b></td></tr>'; };
  const no=n=>'<h4><i>'+n[0]+'</i>'+n[1]+'</h4>';
  // inline … 視察の画面にそのまま置く(→docs/34 §34.11)。モーダルの枠と × は付けない
  return (inline?'<div class="srep-inline">':'<div class="kmodal" data-act="screpclose"><div class="kmod-box sc-rbox srep-box" data-act="none">'+
    '<header class="km-head"><span></span><b>SCOUTING REPORT</b><small>'+(t?teamNameOf(t):'')+'</small><span></span><button class="km-x" data-act="screpclose" aria-label="閉じる">×</button></header>')+
    '<article class="srep">'+
      '<header class="sr-top"><small>WCC F ・ SCOUTING DEPARTMENT</small><h2>SCOUTING REPORT</h2><i class="sr-stamp">CONFIDENTIAL</i></header>'+
      '<dl class="sr-meta"><dt>対戦相手</dt><dd>'+emblemSvg(Object.assign({ id:fx.opp },t),18)+'<b>'+teamNameOf(t)+'</b> <span class="sr-tier">'+"★".repeat(R.tier)+'</span></dd>'+
        (en?'<dt>大会</dt><dd>'+en.name+(en.round?' ・ '+en.round:'')+' ・ GAME '+fx.no+'</dd>':'')+
        '<dt>陣形・監督</dt><dd>'+formName(t.form)+' ・ '+R.pers.name+'型</dd>'+
        // 相手監督のチームスタイルは 07 相手監督へ移した(→docs/34 §34.3)
        '<dt>作成</dt><dd>'+se.name+'(監督付き秘書)</dd></dl>'+
      no(["01","総合評価"])+
      '<div class="sr-ovr"><div><small>自チーム</small><b>'+R.ovM.toFixed(1)+'</b></div><span>VS</span><div><small>'+t.short+'</small><b>'+R.ovO.toFixed(1)+'</b></div>'+
        '<i class="sr-verdict v-'+vd[0]+'">'+vd[1]+'</i></div>'+
      no(["02","戦力比較"])+
      '<table class="sr-ax"><thead><tr><th></th><th>自チーム</th><th></th><th>'+t.short+'</th></tr></thead><tbody>'+["O","R","S","D","C","P"].map(axRow).join("")+'</tbody></table>'+
      no(["03","要注意人物"])+
      '<div class="sr-sec">'+(RP.key[lv].length<4?'<i class="sr-unk">UNKNOWN</i>':'')+'<ul class="sr-key">'+(R.kc?'<li><i class="kp">KP</i><b>'+nm(R.kc)+'</b><span>'+(R.st?R.st.name+' '+rankChip(R.rk):'')+'</span></li>':'')+
        keyRow("atk","攻",R.atk,"攻めの柱")+keyRow("dfn","守",R.dfn,"守りの柱")+keyRow("sub","控",sub,"スーパーサブ")+'</ul></div>'+
      no(["04","所見"])+
      '<div class="sr-sec">'+(open.size<R.lines.length?'<i class="sr-unk">UNKNOWN</i>':'')+'<ol class="sr-notes">'+R.lines.map((l,i)=>open.has(i)?'<li>'+l+'</li>':'<li class="lock">'+red(55+((i*37)%40))+'</li>').join("")+'</ol></div>'+

      scoutMoreHtml(S,fx,def,lv,no,red)+
      '<footer class="sr-sign"><small>以上、ご報告いたします。</small><div><span>報告者</span><b>'+se.name+'</b><i class="sr-hanko">'+se.name.slice(0,2)+'</i></div></footer>'+
    '</article>'+(inline?'</div>':'</div></div>');
}
/** 視察レポートの続き(→docs/34 §34.3): 05 予想布陣・06 直近の戦績・07 相手監督・秘書の手書きのメモ(親密度が高いとき) */
function scoutMoreHtml(S,fx,def,lv,no,red){
  const xi=def.xi, kpId=def.kp;
  // 05 予想布陣: 相手の陣形(相手の GK が下。相手の SQUAD と同じ向き)に背番号・ポジション・名前と、KP と好調(絶好調)の印。押すと相手の選手のカード
  const OR=oppRoles(def), posOf=(x,i)=>i===0?"GK":posAt(x.h,x.x);
  const dots=xi.map((x,i)=>{ const c=x.card, top=84-x.h*74, left=x.x;
    return '<button class="sr-dot'+(c.id===kpId?' kp':'')+(c.gm===4?' hot':'')+'" data-act="oppcard" data-id="'+c.id+'" style="left:'+left.toFixed(1)+'%;top:'+top.toFixed(1)+'%"><b>'+c.no+'</b><em>'+posOf(x,i)+' '+nameOf(c)+'</em></button>'; }).join("");
  const pitch='<div class="sr-pitch">'+dots+'</div><div class="sr-leg"><span><i class="kp"></i>KP</span><span><i class="hot"></i>好調</span></div>';
  // メンバー: 先発11人と控え5人(背番号・ポジション・名前・カードの数字・調子・役)
  const role=id=>[["cap","CAP"],["pk","PK"],["fk","FK"],["ck","CK"]].filter(([k])=>OR[k]===id).map(r=>r[1]).join(" ");
  const mrow=(c,pos)=>'<tr data-act="oppcard" data-id="'+c.id+'"><td class="no">'+c.no+'</td><td class="ps">'+pos+'</td><td class="nm">'+nameOf(c)+(c.id===kpId?' <b class="kpb">KP</b>':'')+(role(c.id)?' <small>'+role(c.id)+'</small>':'')+'</td><td class="ov">'+Math.round(cardTotal(c))+'</td><td>'+(c.gm!=null?'<em class="mtg m'+c.gm+'">'+MOT_LABEL[c.gm]+'</em>':'')+'</td></tr>';
  const members='<table class="sr-mem"><tbody>'+xi.map((x,i)=>mrow(x.card,posOf(x,i))).join("")+'<tr class="sub"><td colspan="5">SUB</td></tr>'+(def.bench||[]).map(c=>mrow(c,c.roles[0])).join("")+'</tbody></table>';
  // 06 直近の戦績: 同じリーグなら順位と勝ち負け
  const L=S.league, row=L&&L.table&&L.table[fx.opp];
  const form=row?(()=>{ const ord=sortTable(L.table); return '<p class="sr-form"><b>'+(ord.indexOf(fx.opp)+1)+'位</b> '+row.w+'勝 '+row.d+'分 '+row.l+'敗 ・ 得失点 '+(row.gf-row.ga>0?'+':'')+(row.gf-row.ga)+'</p>'; })()
    :'<p class="sr-form dim">同じリーグではないため記録なし</p>';
  // 07 相手監督: 戦い方・チームスタイル・後半に出しそうな指示
  const P=TUNING.coach.pers[def.pers]||{}, ht=def.pers==="attack"?"同点か負けていれば攻めの指示":def.pers==="careful"?"同点か勝っていれば守りの指示":"前半の結果しだいで攻めか守り";
  const mab=def.mab?Object.keys(def.mab).map((k,i)=>i<Math.min(3,lv+1)?(MAB.find(x=>x.id===k)||{ name:k }).name:red(26)).join(" ・ "):'';
  const coach='<dl class="sr-meta"><dt>戦い方</dt><dd>'+(P.name||'')+'型</dd>'+(mab?'<dt>スタイル</dt><dd>'+mab+' <small>'+MAB_RANK[def.mabRank||0]+'</small></dd>':'')+'<dt>後半</dt><dd>'+ht+'</dd></dl>';
  // 秘書のメモ: 親密度が高いとき。相手の守備でいちばん足の遅い選手と、こちらでいちばん速い攻め手
  let memo='';
  if(lv>=2){ const slow=xi.map(x=>x.card).filter(c=>c.pos==="DF").sort((a,b)=>a.spd-b.spd)[0];
    const mine=S.sq.slice(0,11).map(id=>CARDS[id]).filter(c=>c&&(c.pos==="FW"||c.pos==="MF")).sort((a,b)=>b.spd-a.spd)[0];
    if(slow&&mine)memo='<div class="sr-memo">'+slow.no+'番の'+nameOf(slow)+'は足が遅めです。'+nameOf(mine)+'で裏を狙いましょう!<small>― '+secOf(S).name.split(" ").pop()+'</small></div>'; }
  return no(["05","予想布陣"])+pitch+members+no(["06","直近の戦績"])+form+no(["07","相手監督"])+coach+memo;
}
function oppCardModalHtml(){
  const c=CARDS[CL.oppSel]; if(!c)return "";
  return '<div class="kmodal mid" data-act="oppclose"><div class="kmod-box" data-act="none">'+
    '<header class="km-head"><span></span><b>'+c.no+' '+nameOf(c)+'</b><small>相手</small><span></span><button class="km-x" data-act="oppclose" aria-label="閉じる">×</button></header>'+
    '<div class="kdet back">'+cardBackHtml(c,{ ss:0, front:cardHtml(c.id,"s") })+'</div></div></div>';
}
/* ---- 称号のセット(→docs/10 §10.2 B) ---- */
function titleSetHtml(){
  const S=CL.S, ids=earnedTitles(S);
  return '<section class="card tset"><h3>TITLE SET</h3>'+
    ids.map(id=>'<button class="sp" data-act="tset" data-v="'+id+'"><b>'+titleOf(id).name+'</b><i>'+TITLE_FX[id].desc+'</i></button>').join("")+
    '<button class="sp" data-act="tset" data-v=""><b>セットしない</b></button></section>';
}
/* ---- クラブオファー(→docs/16)。任期の始めに3つのクラブから選ぶ。見比べられるように、格・ファン・資金・スタジアム・施設・成長グラフ・期待を並べる ---- */
const OF_DIV_LABEL=["Premier Div","1st Div","2nd Div"];   // オファーの div(1〜3)→ Div の名前(→docs/19)
const misLevelTxt=p=>p>=0.4?"多い":p>=0.25?"ふつう":"少ない";
function offerCardHtml(o,i){
  const R=OF_REGIONS.find(r=>r.id===o.region), rare=o.rare?OF_RARES.find(x=>x.id===o.rare):null, G=TUNING.grow.graph, v={};
  for(const a in o.graph)v[a]=o.graph[a]/G.max;
  const fac=["train","tact","lounge","med"].map(k=>'<span'+(R.fac===k?' class="hi"':'')+'>'+OF_FAC_NAME[k]+' <b>Lv'+o.fac[k]+'</b></span>').join("");
  return '<article class="ofc'+(rare?' rare':'')+'">'+
    '<header><small>'+R.name+' ・ '+(leagueOf(o)||'')+(rare?' ・ RARE':' ・ '+OF_DIV_LABEL[o.div-1])+'</small><b>'+o.name+'</b>'+
      (rare?'<i>'+rare.desc+'</i>':'<i>'+R.name+'のクラブは'+OF_FAC_NAME[R.fac]+'が育っている</i>')+
      '<span class="lv">GRADE '+o.lv+'</span></header>'+
    '<div class="of-body">'+radarSvg([{ v, color:"#d0102f" }],{ cls:"of-radar" })+
      '<dl><div><dt>リーグ</dt><dd>'+(countryOf(o)?countryOf(o)+' ':'')+OF_DIV_LABEL[o.div-1]+'</dd></div>'+
        '<div><dt>ファン</dt><dd>'+(o.fans/10000).toFixed(1)+'万人</dd></div>'+
        '<div><dt>初めの資金</dt><dd>'+o.money+'億</dd></div>'+
        '<div'+(R.fac==="stad"?' class="hi"':'')+'><dt>スタジアム</dt><dd>'+TUNING.biz.stad[o.stad-1].name+'</dd></div></dl></div>'+
    '<p class="of-fac">'+fac+'</p>'+
    '<p class="of-exp">期待される獲得賞金 <b>'+o.target+'億</b> ・ オーナーの指令 <b>'+misLevelTxt(o.misP)+'</b></p>'+
    '<button class="btn btn-main" data-act="offer" data-i="'+i+'">このクラブと契約する</button></article>';
}
function offerHtml(){
  const S=CL.S, list=offersOf(S);
  return '<section class="card offers"><h3>CLUB OFFERS</h3>'+
    list.map(offerCardHtml).join("")+'</section>';
}
/** HOME: クラブの期待(獲得賞金の進み)と、進んでいるオーナーの指令 */
/**
 * COACHING NOTE(→docs/23 §23.10): 見つけたタグの付き方と効き目。任期をまたいで残る。区分を押すと開く
 */
function noteHtml(){
  const S=CL.S, N=Object.assign({},S.note||{}), all=noteAll();
  // 監督称号は歴代(S.career)から: 初めて獲った任期と回数(→docs/14 §14.147)
  for(const c of S.career||[]){ const k="mt:"+c.title; if(!N[k])N[k]={ term:c.term, n:0 }; N[k].n++; }
  const tot=Object.values(all).reduce((a,l)=>a+l.length,0), got=Object.keys(N).filter(id=>noteCat(id)).length;
  const ttl=id=>TITLES.find(x=>x.id===id.slice(3))||{};
  const nameOfId=id=>/^sc:/.test(id)?SCOOPS[id.slice(3)].name:/^cb:/.test(id)?(COMBOS[id.slice(3)]||{}).name:/^mt:/.test(id)?ttl(id).name:TAGS[id].name;
  const descOf=id=>/^sc:/.test(id)?'2択: '+SCOOPS[id.slice(3)].ch.map(c=>c[0]).join(' / '):/^cb:/.test(id)?comboDesc(COMBOS[id.slice(3)]):/^mt:/.test(id)?(TITLE_FX[id.slice(3)]?'セットすると: '+TITLE_FX[id.slice(3)].desc+' ・ ':'')+'年俸 +'+ttl(id).bonus+'億 ・ 監督の格 '+ttl(id).grade:TAGS[id].desc;
  // 効き目の文から消え方の話を外す(消え方は3行目に。→docs/23 §23.10)
  const noEnd=t=>String(t).replace(/[(（][^()（）]*(消える|まで)[)）]/g,"").split("。").filter(x=>!/消える$|に戻る$|に変わる$|」に$/.test(x.trim())).join("。").replace(/。$/,"");
  const cls=id=>/^sc:/.test(id)?'up':/^cb:/.test(id)?'cmb':/^mt:/.test(id)?'up ttl':TAGS[id].kind==="title"?'ttl':TAGS[id].kind==="unique"?'unq':TAGS[id].kind==="fame"?'fm':TAGS[id].pol<0?'dn':'up';
  let h='<section class="card note"><h3>COACHING NOTE</h3>'+
    '<div class="nt-cats">'+NOTE_CAT.map(([k,l])=>{ const n=all[k].filter(id=>N[id]).length;
      return '<button class="nt-cat'+(CL.noteCat===k?' on':'')+'" data-act="notecat" data-v="'+k+'">'+l+'<small>'+n+'/'+all[k].length+'</small></button>'; }).join("")+'</div>';
  if(CL.noteCat&&all[CL.noteCat]){
    const L=all[CL.noteCat], got2=L.filter(id=>N[id]), un=L.length-got2.length;
    h+='<ul class="nt-list">'+got2.map(id=>'<li><span class="tg '+cls(id)+'"><b>'+nameOfId(id)+'</b></span><small class="nt-at">第'+N[id].term+'任期で発見'+(N[id].opp?'(相手)':'')+' ・ '+N[id].n+'回</small>'+
        '<p><i>付き方</i>'+noteHow(id)+'</p><p><i>効き目</i>'+noEnd(descOf(id))+'</p>'+(noteEnd(id)?'<p><i>消え方</i>'+noteEnd(id)+'</p>':'')+'</li>').join("")+'</ul>'+
      (un?'<div class="nt-un"><small>まだ見つけていない '+un+'</small>'+'<span class="tg"><b>???</b></span>'.repeat(un)+'</div>':'<p class="dim">この区分はすべて見つけた</p>');
  }
  return h+'</section>';
}
/** 黄金期の行(タグ「黄金期到来」の残り) */
function goldenLineHtml(S){ const t=(S.g.tags||[]).find(x=>x.id==="golden"); return t?'<p class="gr-golden">👑 黄金期 ・ あと '+t.n+' 試合 全員が絶好調</p>':''; }
/** HOME のチームのタグ(→docs/23 §23.6)。押すと説明がインフォバーで出る */
function teamTagsHtml(){
  const v=teamTagsView(CL.S).filter(t=>!t.title&&!t.combo); if(!v.length||CL.S.termOver)return "";   // チームの状態だけ。称号・コンビは SQUAD(→docs/23 §23.15)
  return '<section class="tt-row"><small>TEAM</small>'+v.map(t=>tagChip({ name:t.name, cls:(t.pol<0?'dn':'up'), desc:t.desc, left:t.left })).join("")+'</section>';
}
/** 選手の声(→docs/14 §14.79)。試合のあとに、ときどき選手が自分のことを伝えてくる(次の試合まで) */
function playerVoiceHtml(){
  const S=CL.S, v=S.g&&S.g.pvoice; if(!v||S.termOver||!CARDS[v.id]||!S.sq.includes(v.id))return "";
  const c=CARDS[v.id], a=artSrc(c,"stand");
  return '<section class="sec pvoice"><i class="sec-av pl-av">'+(a?'<img src="'+a+'" alt="">':'')+'</i>'+
    '<div><b class="sec-nm">'+c.no+' '+nameOf(c)+'<em class="sec-tag">VOICE</em></b><p>「'+v.text+'」</p></div></section>';
}
/** スクープの報告(→docs/38)。本当なら2択、ただの噂なら一言 */
function scoopRepHtml(){
  const S=CL.S, r=S.scoop&&S.scoop.rep; if(!r||S.termOver)return "";
  const X=SCOOPS[r.k];
  return '<section class="sec sec-ev scoop-rep">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">SCOOP</em></b>'+
    '<p>'+(r.direct?'極秘の情報です。':'')+(r.ok?scoopFill(X.truth,r):'「'+scoopFill(X.rumor,r)+'」の件、調べてみましたが、ただの噂でした。')+'</p>'+   // 相棒からは新聞を通さず直接(→docs/53 §53.3)
    '<div class="sec-ch">'+(r.ok?X.ch.map((c,i)=>'<button class="btn ch" data-act="scoopans" data-i="'+i+'">'+scoopFill(c[0],r)+'</button>').join(""):'<button class="btn ch" data-act="scoopans" data-i="0">わかった</button>')+'</div></div></section>';
}
/** 秘書の誘導: まだ読んでいない号に、調べられる手がかりがあるとき(→docs/38 §38.5) */
function scoopNudgeHtml(){
  const S=CL.S, a=(S.paper||[])[(S.paper||[]).length-1]; if(!a||!a.scoop||S.termOver||!scoopCanAsk(S,a.scoop)||S.paperSeen===paperKey(a))return "";
  const line=SCOOP_NUDGE[hashStr("nudge:"+a.term+":"+a.no)%SCOOP_NUDGE.length];
  return '<section class="sec scoop-nudge">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">NEWS</em></b><p>'+line+'</p>'+
    '<div class="sec-ch"><button class="btn ch" data-act="news">新聞を読む</button></div></div></section>';
}
/** 出来事(→docs/23 §23.2 の 2)。秘書が知らせ、2択で答える */
function tagEventHtml(){
  const S=CL.S, ev=tagEventOf(S);
  if(!ev&&CL.tagDone&&!S.termOver)return talkDoneHtml(CL.tagDone,secAv(S),secOf(S).name,"EVENT");   // 話しているのは秘書なので、顔も秘書(→docs/14 §14.213)
  if(!ev||S.termOver)return "";
  return '<section class="sec sec-ev tag-ev">'+secAv(S)+
    '<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">EVENT</em></b><p>'+tagEventText(S,ev)+'</p>'+
    '<div class="sec-ch">'+ev.ch.map((c,i)=>'<button class="btn ch" data-act="tagev" data-i="'+i+'">'+c[0]+'</button>').join("")+'</div></div></section>';
}
/** 好採点が続いた選手の特性を選ぶ(→docs/23 §23.13 B): いちばん合う特性(◎)・ほかの2つ・付けない */
function traitPropHtml(){
  const S=CL.S, P=S.g&&S.g.prop; if(!P||P.src!=="rate"||S.termOver)return "";
  return '<section class="sec sec-ev tag-ev">'+secAv(S)+
    '<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag">TRAIT</em></b><p>'+nameOf(CARDS[P.id])+' の '+(P.role||CARDS[P.id].pos)+' での動きが評判です。どの特性を伸ばしますか？</p>'+
    '<div class="sec-ch">'+P.opts.map((k,i)=>'<button class="btn ch" data-act="propick" data-i="'+i+'">'+(i===0?'◎ ':'')+TAGS[k].name+'</button>').join("")+
    '<button class="btn ch" data-act="propick" data-i="-1">付けない</button></div></div></section>';
}
/** 選手のタグの札(選手の窓)。第3段から付く */
function playerTagsHtml(id){
  const v=playerTagsView(CL.S,id); if(!v.length)return "";
  return '<div class="pt-row tt-row">'+v.map(t=>tagChip({ name:t.name, cls:(t.fame?'fm':t.pol<0?'dn':'up')+(t.combo||t.mate?' cmb':'')+(t.unique?' unq':''), desc:t.desc, left:t.left })).join("")+'</div>';
}
function expTileHtml(){
  const S=CL.S, cp=S.cprof; if(!cp||cp.legacy||S.termOver)return "";
  // クラブからの目標(→docs/14 §14.193): 見出しに目標そのもの、進み具合・残り試合、達成したときの年俸の上乗せ。オーナーの指令も達成・失敗の増減を添える
  const got=S.ts.prize||0, pc=Math.min(100,got/cp.target*100), O=TUNING.offer, lv=cp.expLv||1, ok=got>=cp.target;
  const left=Math.max(0,TUNING.club.termLen-S.played), pay=S.pay!=null?S.pay:TUNING.term.pay0, pu=Math.round(misUp(pay)*100), pd=Math.round(misDn(pay)*100);
  return '<section class="exp-tile'+(ok?' done':'')+'"><div class="et-top"><i class="et-tag">CLUB MISSION</i><small>'+cp.name+'</small></div>'+
    '<b class="et-goal">任期中に賞金 '+cp.target+'億を獲得</b>'+
    '<i class="et-bar"><u style="width:'+pc.toFixed(1)+'%"'+(ok?' class="ok"':'')+'></u></i>'+
    '<div class="et-nums"><span><b>'+Math.round(got)+'</b> / '+cp.target+'億'+(ok?' ・ 達成':' ・ あと '+Math.max(0,Math.ceil(cp.target-got))+'億')+' ・ 残り '+left+'試合</span>'+
      '<em class="et-rw">'+(ok?'達成 ・ 年俸 +'+pu+'%':'達成で 年俸 +'+pu+'% / 未達で −'+pd+'%')+'</em></div>'+   // 目標は年俸に直接(→docs/28 §28.10)
    (S.mis?'<p class="et-mis"><i class="et-tag own">OWNER</i><b>'+S.mis.text+'</b><em>達成 +'+Math.round(TUNING.term.mis.own*misUp(pay)*100)+'% / 失敗 −'+Math.round(TUNING.term.mis.own*misDn(pay)*100)+'%</em></p>':'')+'</section>';
}
/** 任期終了: クラブの期待と指令の結果(年俸の内訳) */
function termExpHtml(e){
  if(!e.exp&&!(e.mis&&e.mis.length))return "";
  return '<h4>クラブの期待 <small>'+(e.club||"")+'</small></h4><ul class="texp">'+
    (e.exp?'<li class="'+(e.exp.ok?'ok':'ng')+'">獲得賞金 '+e.exp.prize+' / 目標 '+e.exp.target+'億 → '+(e.exp.ok?'達成':'届かず')+(e.misK?' 年俸 '+(e.misK>0?'+':'')+Math.round(e.misK*100)+'%':'')+'</li>':'')+
    (e.mis||[]).map(m=>'<li class="'+(m.ok===null?'':m.ok?'ok':'ng')+'">👔 '+m.text+' → '+(m.ok===null?'任期の終わりで打ち切り':(m.ok?'達成 ':'失敗 ')+'年俸 '+(m.v>=0?'+':'')+m.v+'%')+'</li>').join("")+'</ul>';
}
/* ---- エンブレムエディター(→docs/27 §27.8)。盾の上にパーツ(紋章・文字・リボン・外装)を最大6つ重ねる ----
 * 大きなプレビューで、選んだパーツを指でドラッグして動かす(矢印・大きさの − + で微調整)。タブは パーツ / 盾 / 色。
 * 文字は画面の英字キーボードで入れる(英字・数字・& . ')。テンプレートはどれも架空の組み合わせ */
const EE_TPL=[
  { n:"紋章と上下のリボン", e:{ shape:"shield", field:"solid", rim:"double", parts:[{ t:"crest", k:"lion", x:50, y:52, s:0.85, c:"third" },{ t:"ribbon", pos:"top", s:"", c:"gold" },{ t:"ribbon", pos:"bottom", s:"", c:"gold" }] } },
  { n:"丸に円弧の文字", e:{ shape:"round", field:"solid", rim:"double", parts:[{ t:"text", s:"", font:"serif", x:50, y:40, size:20, arc:1, c:"gold" },{ t:"crest", k:"star", x:50, y:60, s:0.5, c:"gold" }] } },
  { n:"縦縞に頭文字", e:{ shape:"oval", field:"stripe", n:5, parts:[{ t:"text", s:"", font:"sans", x:50, y:64, size:30, c:"ink" }] } },
  { n:"月桂樹と王冠", e:{ shape:"shield", field:"half", parts:[{ t:"crest", k:"eagle", x:50, y:50, s:0.8, c:"ink" },{ t:"orn", k:"laurel" },{ t:"orn", k:"crown" }] } }
];
const EE_PART_LABEL={ crest:"紋章", text:"文字", ribbon:"リボン", orn:"外装" };
const EE_COL_LABEL={ home:"地", away:"柄", third:"3色目", ink:"おまかせ", gold:"金", white:"白", black:"黒" };
/** いまの下書きを v2(パーツの並び)にそろえる。旧い並べ方の文字は、動かせる文字に直す */
function eeDesign(c,name){
  const e=c.emb||{};
  if(Array.isArray(e.parts))return e;
  const d=embDesign("azr",name,e,c.color), short=(c.short||clubAbbr(name)).toUpperCase();
  const parts=embParts(d).map(p=>p.t==="text"&&p.lay?{ t:"text", s:short.slice(0,3), font:"serif", x:50, y:64, size:short.length>2?28:38, c:p.c }:p);
  c.emb={ v:2, shape:d.shape, field:d.field, home:d.home, away:d.away, ink:d.ink, parts };
  return c.emb;
}
function emblemEditorHtml(c,name){
  const e=eeDesign(c,name), P=e.parts, sel=Math.min(CL.eeSel|0,P.length-1), p=P[sel], tab=CL.eeTab||"parts";
  const btn=(op,v,lab,on,extra)=>'<button class="ce'+(on?' on':'')+'" data-act="ee" data-op="'+op+'" data-v="'+v+'"'+(extra||"")+'>'+lab+'</button>';
  const row=(lab,html)=>'<div class="ce-row"><i>'+lab+'</i>'+html+'</div>';
  const hues=EMB_CLASSIC.map(id=>embHueById(id));
  const sw=(op,cur)=>hues.map(h=>'<button class="ce sw'+(cur===h.id||cur===h.hex?' on':'')+'" data-act="ee" data-op="'+op+'" data-v="'+h.id+'" style="--sw:'+h.hex+'" title="'+h.name+'"></button>').join("");
  const cols=(op,cur,list)=>(list||EMB_COLS).map(k=>btn(op,k,EE_COL_LABEL[k],(cur||"ink")===k)).join("");
  const kb=(max)=>'<div class="ee-kb">'+"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&.'".split("").map(ch=>btn("key",ch,ch,false)).join("")+
    (max>4?btn("key"," ","␣",false):"")+btn("bs","","⌫",false)+'</div>';
  let h='<div class="ee"><div class="ee-prev">'+embSvg("azr",name,200,{ color:c.color, design:e, tag:"ee" })+'</div>';
  // 動かす(紋章・文字)/ 大きさ
  const movable=p&&(p.t==="crest"||p.t==="text");
  h+='<div class="ee-nudge'+(movable?'':' off')+'">'+btn("mv","-1,0","←")+btn("mv","0,-1","↑")+btn("mv","0,1","↓")+btn("mv","1,0","→")+btn("sz","-1","−")+btn("sz","1","＋")+'</div>';
  h+='<div class="tabs t3 ee-tabs">'+[["parts","パーツ"],["shield","盾"],["color","色"]].map(([k,l])=>'<button class="tab'+(tab===k?' on':'')+'" data-act="ee" data-op="tab" data-v="'+k+'">'+l+'</button>').join("")+'</div>';
  if(tab==="shield"){
    h+=row("形",EMB_SHAPES.map(v=>btn("set","shape:"+v,EMB_LABEL[v],e.shape===v)).join(""))
      +row("地の柄",EMB_FIELDS.map(v=>btn("set","field:"+v,EMB_LABEL[v],e.field===v)).join(""))
      +(e.field==="stripe"||e.field==="hoop"?row("本数",[3,5,7,9].map(n=>btn("set","n:"+n,n+"本",(e.n||(e.field==="stripe"?7:5))===n)).join("")):"")
      +row("縁",[["thin","細い"],["normal","ふつう"],["thick","太い"],["double","二重"]].map(([v,l])=>btn("set","rim:"+v,l,(e.rim||"normal")===v)).join(""));
  }else if(tab==="color"){
    h+=row("地の色",sw("col","home:"+"",e.home).replace(/data-v="/g,'data-v="home:'))
      +row("柄の色",sw("col","",e.away).replace(/data-v="/g,'data-v="away:'))
      +row("3色目",sw("col","",e.third).replace(/data-v="/g,'data-v="third:'));
  }else{
    h+=row("テンプレート",EE_TPL.map((t,i)=>btn("tpl",i,t.n,false)).join(""));
    h+='<div class="ee-parts">'+P.map((q,i)=>'<button class="ee-pt'+(i===sel?' on':'')+'" data-act="ee" data-op="pick" data-v="'+i+'"><small>'+(i+1)+'</small>'+EE_PART_LABEL[q.t]+
        '<b>'+embEsc(q.t==="crest"?EMB_LABEL[q.k]||q.k:q.t==="orn"?EMB_LABEL[q.k]||q.k:(q.s||"—"))+'</b></button>').join("")+'</div>';
    h+='<div class="ee-add">'+["crest","text","ribbon","orn"].map(t=>btn("add",t,"＋ "+EE_PART_LABEL[t],false,P.length>=EMB_MAXPARTS?" disabled":"")).join("")+'</div>';
    if(p){
      h+='<div class="ee-sel"><div class="ee-ops">'+btn("z","-1","奥へ")+btn("z","1","手前へ")+btn("del","","消す")+'</div>';
      if(p.t==="crest")h+=row("紋章",EMB_CRESTS.filter(v=>v!=="none").map(v=>btn("pset","k:"+v,EMB_LABEL[v],p.k===v)).join(""))+row("色",cols("pset",p.c).replace(/data-v="/g,'data-v="c:'))+row("向き",btn("pset","f:0","そのまま",!p.f)+btn("pset","f:1","左右反転",!!p.f));
      if(p.t==="text")h+='<div class="ee-txt"><b>'+embEsc(p.s||"")+'</b><small>'+(p.s||"").length+'/4</small></div>'+kb(4)
        +row("字体",[["serif","セリフ"],["sans","ゴシック"],["slab","スラブ"]].map(([v,l])=>btn("pset","font:"+v,l,(p.font||"serif")===v)).join(""))
        +row("円弧",[["-1","下に反る"],["0","なし"],["1","上に反る"]].map(([v,l])=>btn("pset","arc:"+v,l,String(p.arc||0)===v)).join(""))
        +row("色",cols("pset",p.c).replace(/data-v="/g,'data-v="c:'));
      if(p.t==="ribbon")h+='<div class="ee-txt"><b>'+embEsc(p.s||"")+'</b><small>'+(p.s||"").length+'/12</small></div>'+kb(12)
        +row("位置",[["top","上"],["mid","中央"],["bottom","下"]].map(([v,l])=>btn("pset","pos:"+v,l,(p.pos||"bottom")===v)).join(""))
        +row("帯の色",cols("pset",p.c||"gold").replace(/data-v="/g,'data-v="c:'))+row("字の色",cols("pset",p.ink||"ink",["ink","home","away","third","white","black","gold"]).replace(/data-v="/g,'data-v="ink:'));
      if(p.t==="orn")h+=row("種類",[["crown","王冠"],["laurel","月桂樹"],["stars","星"]].map(([v,l])=>btn("pset","k:"+v,l,p.k===v)).join(""))
        +(p.k==="stars"?row("星の数",[1,2,3,4,5].map(n=>btn("pset","n:"+n,n,(p.n||3)===n)).join("")):"");
      h+='</div>';
    }
  }
  return h+'</div>';
}
/** エディターの操作 */
function eeAct(op,v){
  const c=CL.draft&&CL.draft.c; if(!c)return;
  const name=c.name||"(クラブ名)", e=eeDesign(c,name), P=e.parts; let sel=Math.min(CL.eeSel|0,P.length-1); const p=P[sel];
  const kv=s=>{ const i=String(s).indexOf(":"); return [s.slice(0,i),s.slice(i+1)]; };
  const num=x=>/^-?[\d.]+$/.test(x)?+x:x;
  if(op==="tab"){ CL.eeTab=v; return; }
  if(op==="pick"){ CL.eeSel=+v; return; }
  if(op==="tpl"){ const T=JSON.parse(JSON.stringify(EE_TPL[+v].e)), short=(c.short||clubAbbr(name)).toUpperCase();
    T.parts.forEach(q=>{ if(q.t==="text")q.s=short.slice(0,3); if(q.t==="ribbon")q.s=q.pos==="top"?embTxt(String(name).replace(/[^A-Za-z ]/g,""),12)||short:""; });
    c.emb=Object.assign({ v:2, home:e.home, away:e.away, third:e.third, ink:e.ink },T); CL.eeSel=0; return; }
  if(op==="set"){ const [k,x]=kv(v); e[k]=num(x); return; }
  if(op==="col"){ const [k,x]=kv(v); e[k]=x; if(k==="home")c.color=(embHueById(x)||{}).hex||c.color; return; }
  if(op==="add"){ if(P.length>=EMB_MAXPARTS)return;
    const q=v==="crest"?{ t:"crest", k:"star", x:50, y:50, s:0.6, c:"ink" }:v==="text"?{ t:"text", s:(c.short||clubAbbr(name)).toUpperCase().slice(0,3), font:"serif", x:50, y:64, size:28, c:"ink" }
      :v==="ribbon"?{ t:"ribbon", pos:P.some(x=>x.t==="ribbon"&&x.pos==="bottom")?"top":"bottom", s:"", c:"gold" }:{ t:"orn", k:"crown" };
    P.push(q); CL.eeSel=P.length-1; return; }
  if(!p)return;
  if(op==="del"){ P.splice(sel,1); CL.eeSel=Math.max(0,sel-1); return; }
  if(op==="z"){ const j=sel+(+v); if(j<0||j>=P.length)return; P.splice(sel,1); P.splice(j,0,p); CL.eeSel=j; return; }
  if(op==="pset"){ const [k,x]=kv(v); p[k]=num(x); if(k==="f")p.f=x==="1"; return; }
  if(op==="key"){ const max=p.t==="ribbon"?12:4; if(p.t!=="text"&&p.t!=="ribbon")return; p.s=embTxt((p.s||"")+v,max); return; }
  if(op==="bs"){ p.s=String(p.s||"").slice(0,-1); return; }
  if(op==="mv"&&(p.t==="crest"||p.t==="text")){ const [dx,dy]=v.split(",").map(Number); p.x=clamp((p.x!=null?p.x:50)+dx,0,100); p.y=clamp((p.y!=null?p.y:50)+dy,0,100); return; }
  if(op==="sz"){ if(p.t==="crest")p.s=clamp(+((p.s||1)+(+v)*0.05).toFixed(2),0.2,1.4); else if(p.t==="text")p.size=clamp((p.size||28)+(+v)*2,8,48); return; }
}
/** プレビューを指でドラッグして、選んだパーツ(紋章・文字)を動かす。動かしている間はプレビューだけ描き直す */
let EE_DRAG=null;
function eeBindDrag(){
  if(eeBindDrag.done)return; eeBindDrag.done=true;
  const at=(ev,svg)=>{ const pt=svg.createSVGPoint(); pt.x=ev.clientX; pt.y=ev.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  document.addEventListener("pointerdown",ev=>{
    const box=ev.target.closest&&ev.target.closest(".ee-prev"); if(!box)return;
    const c=CL.draft&&CL.draft.c, e=c&&c.emb, p=e&&e.parts&&e.parts[CL.eeSel|0]; if(!p||(p.t!=="crest"&&p.t!=="text"))return;
    const svg=box.querySelector("svg"), q=at(ev,svg);
    EE_DRAG={ box, p, dx:(p.x!=null?p.x:50)-q.x, dy:(p.y!=null?p.y:50)-q.y }; box.setPointerCapture&&box.setPointerCapture(ev.pointerId); ev.preventDefault();
  });
  document.addEventListener("pointermove",ev=>{
    if(!EE_DRAG)return; const D=EE_DRAG, svg=D.box.querySelector("svg"); if(!svg)return;
    const q=at(ev,svg); D.p.x=Math.round(clamp(q.x+D.dx,0,100)); D.p.y=Math.round(clamp(q.y+D.dy,0,100));
    const c=CL.draft.c; D.box.innerHTML=embSvg("azr",c.name||"(クラブ名)",200,{ color:c.color, design:c.emb, tag:"ee" });
  });
  document.addEventListener("pointerup",()=>{ if(EE_DRAG){ EE_DRAG=null; } });
}
/* ---- 監督ライセンスと監督契約(→docs/10 §10.2 A) ---- */
/** 監督ライセンス(初回だけ。あとから変えられない) */
function licenseHtml(){
  const d=CL.draft||(CL.draft={});
  const ani=(()=>{ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d.birth||""); return m?aniOfDate(+m[1],+m[2],+m[3]):null; })();
  return '<section class="card lic"><h3>MANAGER LICENSE</h3>'+
    '<label>監督名<input data-f="mname" maxlength="12" value="'+embEsc(d.mname||"")+'" placeholder="例: 山田 太郎"></label>'+
    '<label>生年月日(任意)<input type="date" data-f="birth" value="'+embEsc(d.birth||"")+'"></label>'+
    '<p class="lbl2">アバター</p>'+mgrAvPickHtml(d.av|0,"licav")+
    (ani!=null?'<p class="dim">監督の動物: '+ANI_ICON[ani]+ANIMALS[ani].name+'('+ANI_GROUP[ANIMALS[ani].g]+')</p>':'')+
    '<button class="btn btn-main" data-act="license">登録する</button></section>';
}
/** 監督契約(初回と新しい任期の始め): クラブ名・略称・ホームタウン・色・エンブレム */
function contractHtml(edit){
  // edit … CLUB からクラブの設定を変える(→docs/14 §14.71)。中身は監督契約と同じで、いまのクラブを読み込んで始める
  const S=CL.S, d=CL.draft||(CL.draft={});
  if(!d.c){ const nm=S.term>1?"":"アズーロFC";
    d.c={ name:nm, short:"", town:TOWNS[(S.term-1)%TOWNS.length], color:"#1B4FD8", emb:{} }; }
  const c=d.c, name=c.name||"(クラブ名)", e=embDesign("azr",name,c.emb,c.color);
  const row=(k,list,lab)=>'<div class="ce-row"><i>'+lab+'</i>'+list.map(v=>'<button class="ce'+(e[k]===v?' on':'')+'" data-act="emb" data-k="'+k+'" data-v="'+v+'">'+(EMB_LABEL[v]||v)+'</button>').join("")+'</div>';
  const hues=EMB_CLASSIC.map(id=>embHueById(id));
  return '<section class="card contract">'+(edit?'<h3>CLUB SETTINGS</h3>':'<h3>CONTRACT</h3>')+
    '<div class="ce-prev">'+embSvg("azr",name,64,{ color:c.color, design:c.emb, text:c.short||clubAbbr(name) })+'<div><b>'+embEsc(name)+'</b><small>'+(leagueOf(S.cprof)?embEsc(leagueOf(S.cprof))+' ・ ':'')+embEsc((c.short||clubAbbr(name)).toUpperCase().slice(0,3))+'</small>'+
      (S.mgr?'<small>監督 '+embEsc(S.mgr.name)+'</small>':'')+'</div></div>'+
    '<label>クラブ名<input data-f="cname" maxlength="10" value="'+embEsc(c.name)+'" placeholder="例: ミナト・ブルーズ"></label>'+
    '<label>略称(英字3字・スコアに出る)<input data-f="cshort" maxlength="3" value="'+embEsc(c.short)+'" placeholder="'+clubAbbr(name)+'"></label>'+
    // ホームタウンは今は選ばない(2026-11-22 オーナー。データは残す →docs/14 §14.71)
    '<div class="ce-row"><i>クラブの色</i>'+hues.map(h=>'<button class="ce sw'+(c.color===h.hex?' on':'')+'" data-act="ccolor" data-v="'+h.hex+'" style="--sw:'+h.hex+'" title="'+h.name+'"></button>').join("")+'</div>'+
    '<h4>エンブレム</h4>'+emblemEditorHtml(c,name)+   // パーツを重ねるエディター(→docs/27)
    '<div class="ce-acts"><button class="btn btn-sub" data-act="embauto">おまかせ</button>'+
      (edit?'<button class="btn btn-main" data-act="csave">この内容で保存する</button></div><button class="lnk" data-act="cedit">やめる</button>'
        :'<button class="btn btn-main" data-act="contract">この内容で契約する</button></div>')+'</section>';
}
const EMB_INK_LABEL={ auto:"おまかせ", white:"白", black:"黒", gold:"金", away:"柄の色" };
const EMB_LABEL={ shield:"盾", round:"丸", oval:"楕円", pointed:"尖り盾", banner:"旗",
  solid:"無地", stripe:"縦縞", half:"左右", quarter:"四分割", sash:"たすき", hoop:"横縞", chevron:"山形", cross:"十字", saltire:"斜め十字",
  none:"なし", star:"星", crown:"王冠", eagle:"鷲", lion:"獅子", horse:"馬", helm:"兜", dragon:"竜", fleur:"百合", cannon:"大砲", griffin:"グリフィン", wyvern:"ワイバーン", athena:"女神",
  laurel:"月桂樹", ribbon:"リボン", wreath:"月桂冠", row:"横", col:"縦", diag:"斜め", stars:"星" };
EMB_LABEL.none="なし";   // 紋章・外装・文字の「なし」(文字なし = 無地)
/** 監督の絵(→docs/14 §14.69)。k: full 立ち絵 / bust バストアップ / face 顔 */
const mgrArt=(av,k)=>typeof MGR_ART!=="undefined"&&MGR_ART.length?MGR_ART[Math.min(MGR_ART.length-1,Math.max(0,av|0))][k||"face"]:null;
/** アバターを選ぶ列(顔を並べる) */
function mgrAvPickHtml(cur,act){
  return typeof MGR_ART==="undefined"?"":'<div class="mg-avs">'+MGR_ART.map((x,i)=>'<button class="mg-av'+(i===cur?' on':'')+'" data-act="'+act+'" data-v="'+i+'"><img src="'+x.full+'" alt=""></button>').join("")+'</div>';
}
/** 秘書の顔(→docs/05 §5.12。絵は tools/gen_sec_art.py が pftb から取り込む)。id を省くといまの秘書 */
const secArt=(id,k)=>typeof SEC_ART!=="undefined"&&SEC_ART[id]?SEC_ART[id][k||"face"]:null;
const secAv=(S,id)=>{ const a=secArt(id||secOf(S).id,"full"); return '<i class="sec-av">'+(a?'<img src="'+a+'" alt="">':'')+'</i>'; };   // 顔の丸は立ち絵を選手と同じ切り方で(→docs/14 §14.70)
/** 秘書を選ぶ(任期の始め・CLUB の設定)。口調の見本と、その秘書との親密度を出す */
function secPickHtml(title){
  const S=CL.S;
  return '<section class="card secpick"><h3>'+title+'</h3>'+SECS.map(x=>{
    const b=S.sec.bond[x.id]||0, t=TUNING.sec.lv; let lv=0; while(lv<t.length&&b>=t[lv])lv++;
    const f=secArt(x.id,"full");
    return '<button class="sp'+(S.sec.id===x.id?' on':'')+'" data-act="secpick" data-v="'+x.id+'">'+(f?'<img class="sp-full" src="'+f+'" alt="">':'')+
      '<span class="sp-tx"><b>'+x.name+'</b><small>'+x.desc+' ・ '+SEC_LV_LABEL[lv]+'</small>'+
      '<i>「'+SEC_LINES[x.id].hello+'」</i></span></button>'; }).join("")+'</section>';
}
/** クラブ新聞の紙面(ヨーロッパのタブロイド紙風)。i … S.paper の番号 */
/**
 * クラブ新聞(→docs/14 §14.134)。ヨーロッパのスポーツ日刊紙のような紙面(淡いピンクの新聞紙・太い斜体の題字・写真の上に大きなスコア・採点の丸札・ゴシップ欄)。
 * 紙名は架空(略称 + SPORT)。実在の新聞の名前・ロゴ・意匠は使わない
 */
function paperHtml(i){
  const S=CL.S, a=S.paper[i]; if(!a)return "";
  const me=myTeam(S), opp=a.opp&&TEAMS[a.opp], ph=a.photo&&CARDS[a.photo], img=ph&&artSrc(ph,"play");
  const short=(S.club?S.club.short:"AZR"), town=(S.club?S.club.town:"");
  // カードを開いたときと同じ配置: 上に号数と赤い丸の ×、前後の号は画面の縦の中央・新聞の左右に縦長の ‹ ›(→docs/14 §14.138)
  const nav='<header class="pp-top" data-act="none"><b>'+(i+1)+' / '+S.paper.length+'</b><button class="km-x" data-act="paperclose" aria-label="新聞をたたむ">×</button></header>'+
    '<button class="ko-arw pp-arw l" data-act="paper" data-i="'+(i-1)+'"'+(i>0?'':' disabled')+' aria-label="前の号">‹</button>'+
    '<button class="ko-arw pp-arw r" data-act="paper" data-i="'+(i+1)+'"'+(i<S.paper.length-1?'':' disabled')+' aria-label="次の号">›</button>';
  const res=a.hg>a.ag||(a.pso&&a.pso[0]>a.pso[1])?"w":a.hg<a.ag||(a.pso&&a.pso[0]<a.pso[1])?"l":"d";
  const score='<div class="pp-score r-'+res+'">'+emblemSvg(me,30)+'<b>'+a.hg+'<i>-</i>'+a.ag+'</b>'+(opp?emblemSvg(Object.assign({ id:a.opp },opp),30):'')+
    (a.pso?'<small>PK '+a.pso[0]+'-'+a.pso[1]+'</small>':'')+'</div>';
  const tp=a.topic||"match", isM=tp==="match"||tp==="cup";
  const voto=isM&&a.mvp&&CARDS[a.mvp.id]?'<div class="pp-voto"><small>VOTO</small><b>'+a.mvp.r.toFixed(1)+'</b></div>':'';
  // 写真: 選手(話題の選手・相手の KP)か、スタジアム・施設ならスタジアムの絵(→docs/14 §14.135)
  const heroArt=img?'<img class="pp-ph" src="'+img+'" alt="">':(a.stadLv?'<div class="pp-stad">'+stadiumSvg(a.stadLv)+'</div>':'');
  const lead=String(a.lead||""), drop=lead.slice(0,1), rest=lead.slice(1);
  const p2=paperPage2(a), p3=paperPage3(a), dir=CL.paperDir?' sl-'+CL.paperDir:''; CL.paperDir=null;
  // 面は1枚ずつ。上へはらう(または右下の折り返し)と下からめくれて次の面、下へはらうと前の面が降りてくる(→docs/34 §34.14)
  const pgs=['<article class="paper v2 k-'+a.kind+'" data-act="none">'+paperFront(a,{ town, short, isM, compLine:isM?compNm(a.comp)+(a.label?' ・ '+compEn(a).round:''):a.tag, heroArt, voto, score, ph, drop, rest, p3 })+'</article>',p2,p3].filter(Boolean);
  const pg=CL.ppPg=Math.max(0,Math.min(pgs.length-1,CL.ppPg||0));
  const dots=pgs.length>1?'<i class="pp-dots">'+pgs.map((_,k)=>'<i class="'+(k===pg?'on':'')+'"></i>').join("")+'</i>':'';
  return '<div class="paper-wrap" data-act="paperclose">'+nav.replace('</b>','</b>'+dots)+'<div class="pp-view'+dir+'" data-act="none"><div class="pp-pages flip" data-act="none">'+
    pgs.map((h,k)=>'<div class="pp-sheet '+(k<pg?'up':k===pg?'cur':'dn')+'" data-pg="'+k+'" data-act="none">'+h+(k<pgs.length-1?'<button class="pp-ear" data-act="ppnext" aria-label="次の面"></button>':'')+'</div>').join("")+'</div></div></div>';
}
/** 1面の中身 */
function paperFront(a,o){
  const { town, short, isM, compLine, heroArt, voto, score, ph, drop, rest, p3 }=o;
  return ''+
    '<div class="pp-strip"><span>第'+a.term+'任期 ・ No.'+a.no+'</span><span>'+town+'</span><span>¥150</span></div>'+
    '<header class="pp-mast"><b>'+short+'<em>SPORT</em></b><small>QUOTIDIANO SPORTIVO</small></header>'+
    '<div class="pp-hero">'+
      '<p class="pp-kick">'+compLine+'</p>'+
      heroArt+voto+(isM?score:'')+
      (ph?'<p class="pp-cap">'+nameOf(ph)+'</p>':'')+
    '</div>'+
    (isM?'':'<div class="pp-res"><b>RISULTATO</b><span>'+(a.compTxt||compNm(a.comp))+(a.label?' '+compEn(a).round:'')+'</span>'+score.replace('pp-score','pp-score sm')+'</div>')+
    '<h1 class="pp-h1">'+a.head+'</h1><p class="pp-sub">'+a.sub+'</p>'+
    '<div class="pp-body"><p class="pp-lead"><b class="pp-drop">'+drop+'</b>'+rest+'</p>'+(a.quote?'<blockquote class="pp-q">'+a.quote+'</blockquote>':'')+'</div>'+
    paperMatchBox(a)+
    (a.pag&&a.pag.length?'<section class="pp-data pp-tab"><p class="pp-k">TABELLINO ・ 出場</p><p>'+a.pag.map(x=>CARDS[x[0]]?nameOf(CARDS[x[0]]):'').filter(Boolean).join('、')+'</p></section>':'')+   // 面を埋める(→docs/34 §34.15)
    (!p3&&a.side.length?'<aside id="ppGossip" class="pp-gos"><header><b>RUMORS</b><span>ゴシップ</span></header><ol>'+a.side.map(x=>'<li>'+x+'</li>').join("")+'</ol></aside>':'');
}
/* ---- 面をめくる(→docs/34 §34.14)。紙は平らなまま、右下の角から左上へ斜めの折り目が動く。
   折り目の外は切り取り(clip-path)、その分を裏返った紙として折り目で映して重ねる。切り口から下の面が見え、折り目のそばに影 ---- */
const PP_DIR=(()=>{ const x=-0.62, y=-1, l=Math.hypot(x,y); return [x/l,y/l]; })();   // 角が動く向き(左上。やや上向き)
/** めくりの形を描く。q = めくった割合(0 = 平ら・1 = めくり切った) */
function ppPeel(fx,q){
  const W=fx.W, H=fx.H, [dx,dy]=PP_DIR, nX=-dx, nY=-dy;   // n … 折り目に垂直、角の側を向く
  const t=q*(2*(W*nX+H*nY)+40), mX=W+dx*t/2, mY=H+dy*t/2;   // 角は (W,H) から t だけ動く。折り目は角と動いた先の真ん中
  const side=(x,y)=>(x-mX)*nX+(y-mY)*nY;   // > 0 が切り取られる側
  const R=[[0,0],[W,0],[W,H],[0,H]], keep=[], cut=[];
  for(let i=0;i<4;i++){ const A=R[i], B=R[(i+1)%4], sa=side(A[0],A[1]), sb=side(B[0],B[1]);
    (sa<=0?keep:cut).push(A);
    if((sa<=0)!==(sb<=0)){ const k=sa/(sa-sb), X=[A[0]+(B[0]-A[0])*k,A[1]+(B[1]-A[1])*k]; keep.push(X); cut.push(X); } }
  const poly=(P,ox,oy)=>P.length?"polygon("+P.map(p=>(p[0]+ox).toFixed(1)+"px "+(p[1]+oy).toFixed(1)+"px").join(",")+")":"polygon(0 0,0 0,0 0)";
  const refl=cut.map(([x,y])=>{ const sd=side(x,y); return [x-2*sd*nX,y-2*sd*nY]; });
  fx.s.style.clipPath=poly(keep,0,0);
  fx.flap.style.clipPath=poly(refl,W,H);
  fx.shade.style.clipPath=poly(cut,W,H);
  const ang=Math.atan2(dy,dx)*180/Math.PI;   // 裏の紙の陰は折り目から角の動く向きへ
  fx.flapG.style.transform=fx.shadeG.style.transform="translate("+(mX+W).toFixed(1)+"px,"+(mY+H).toFixed(1)+"px) rotate("+ang.toFixed(1)+"deg)";
  fx.wrap.style.opacity=q>0.985?0:1;
}
/** めくりを始める。d = +1 次の面 / -1 前の面(めくり切った前の面を戻す) */
function ppStart(d){
  const pw=document.querySelector("#club .paper-wrap"); if(!pw)return null;
  const sh=[...pw.querySelectorAll(".pp-sheet")], cur=CL.ppPg||0, nx=cur+d; if(nx<0||nx>=sh.length)return null;
  const s=d>0?sh[cur]:sh[nx], under=d>0?sh[nx]:sh[cur], box=s.parentNode;
  s.classList.add("peel"); under.classList.add("nx");
  const W=s.offsetWidth, H=s.offsetHeight;
  const wrap=document.createElement("div"); wrap.className="pp-flapw"; wrap.style.width=W+"px"; wrap.style.height=H+"px";
  wrap.innerHTML='<i class="pp-shade"><b></b></i><span class="pp-flaps"><i class="pp-flap"><b></b></i></span>';   // 影は裏返った紙(pp-flaps)にだけ落とす
  for(const e of wrap.querySelectorAll(".pp-shade,.pp-flap")){ e.style.left=-W+"px"; e.style.top=-H+"px"; e.style.width=3*W+"px"; e.style.height=3*H+"px"; }
  box.appendChild(wrap);
  const fx={ d, s, under, wrap, W, H, pw, cur, nx, flap:wrap.querySelector(".pp-flap"), shade:wrap.querySelector(".pp-shade"),
    flapG:wrap.querySelector(".pp-flap>b"), shadeG:wrap.querySelector(".pp-shade>b"), q:d>0?0:1 };
  ppPeel(fx,fx.q);
  return fx;
}
/** めくりを終える。ok = 最後までめくる / 戻す。指を離したあとやボタンのときは動かして終える */
function ppEnd(fx,ok){
  const to=fx.d>0?(ok?1:0):(ok?0:1), from=fx.q, t0=performance.now(), T=Math.max(160,Math.abs(to-from)*520);
  const ease=x=>1-Math.pow(1-x,3);
  const step=now=>{ const k=Math.min(1,(now-t0)/T); fx.q=from+(to-from)*ease(k); ppPeel(fx,fx.q);
    if(k<1){ requestAnimationFrame(step); return; }
    fx.wrap.remove(); fx.s.classList.remove("peel"); fx.under.classList.remove("nx"); fx.s.style.clipPath="";
    if(ok){ const sh=[...fx.pw.querySelectorAll(".pp-sheet")];
      if(fx.d>0){ sh[fx.cur].classList.replace("cur","up"); sh[fx.nx].classList.replace("dn","cur"); }
      else{ sh[fx.nx].classList.replace("up","cur"); sh[fx.cur].classList.replace("cur","dn"); }
      CL.ppPg=fx.nx; fx.pw.querySelectorAll(".pp-dots>i").forEach((x,k)=>x.classList.toggle("on",k===fx.nx));
      fx.pw.scrollTo({ top:0, behavior:"smooth" }); }
    CL.ppBusy=false; };
  CL.ppBusy=true;
  if(ok&&typeof sndFlip==="function")try{ sndFlip(); }catch(e){}
  requestAnimationFrame(step);
}
/** 面をめくる(右下の折り返し・ホイールから) */
function ppTurn(d){ if(CL.ppBusy)return false; const fx=ppStart(d); if(!fx)return false; ppEnd(fx,true); return true; }
/** 新聞の指の動き(→docs/34 §34.9・§34.14)
 *  横のスワイプ … 前後の号(バックナンバー)
 *  上へはらう   … いちばん下まで読んだ面が、右下の角から斜めにめくれる(指に付いてくる。3割を超えて離すとめくる)
 *  下へはらう   … いちばん上にいるとき、前の面が左上から戻ってくる */
function ppBind(pw){
  // 3枚の面の高さを、いちばん高い面にそろえる(実際の新聞のように。→docs/34 §34.15)
  { const arts=[...pw.querySelectorAll(".pp-sheet > article")], h=Math.max(0,...arts.map(x=>x.offsetHeight)); if(h)arts.forEach(x=>x.style.minHeight=h+"px"); }
  let t0=null, fx=null;
  const atTop=()=>pw.scrollTop<=2, atBot=()=>pw.scrollTop+pw.clientHeight>=pw.scrollHeight-4;
  pw.addEventListener("touchstart",e=>{ t0=CL.ppBusy?null:[e.touches[0].clientX,e.touches[0].clientY,atTop(),atBot()]; fx=null; },{ passive:true });
  pw.addEventListener("touchmove",e=>{ if(!t0)return;
    const dx=e.touches[0].clientX-t0[0], dy=e.touches[0].clientY-t0[1];
    if(!fx){
      if(Math.abs(dy)<12||Math.abs(dy)<Math.abs(dx)*1.2)return;
      if(dy<0&&t0[3])fx=ppStart(1); else if(dy>0&&t0[2])fx=ppStart(-1);
      if(!fx){ t0=null; return; }
    }
    e.preventDefault();
    const k=Math.min(1,Math.hypot(dx,dy)/Math.max(260,fx.H*0.6));   // 指が動いた長さ
    fx.q=fx.d>0?k:1-k; ppPeel(fx,fx.q);
  },{ passive:false });
  pw.addEventListener("touchend",e=>{ if(!t0)return;
    const dx=e.changedTouches[0].clientX-t0[0], dy=e.changedTouches[0].clientY-t0[1]; t0=null;
    if(fx){ const f=fx; fx=null; ppEnd(f,f.d>0?f.q>0.3:f.q<0.7); return; }
    if(Math.abs(dx)<50||Math.abs(dx)<Math.abs(dy)*1.5)return;
    const btn=pw.querySelector(dx<0?".pp-arw.r":".pp-arw.l"); if(btn&&!btn.disabled)btn.click(); });
  // PC: いちばん下でさらにホイールを回すとめくる・いちばん上で戻す
  let wl=0;
  pw.addEventListener("wheel",e=>{ const now=Date.now(); if(now-wl<700)return;
    if(e.deltaY>30&&atBot()){ if(ppTurn(1))wl=now; }
    else if(e.deltaY<-30&&atTop()){ if(ppTurn(-1))wl=now; } },{ passive:true });
}
/** 1面の下: 試合のデータ(支配率・シュート・得点の経過。→docs/34 §34.7) */
function paperMatchBox(a){
  if(!a.stats)return '';
  const gl=(a.goals||[]).map(g=>'<li><b>'+g[0]+"'</b>"+(CARDS[g[1]]?nameOf(CARDS[g[1]]):'')+(g[2]==="A"?' <small>('+(a.opp&&TEAMS[a.opp]?TEAMS[a.opp].short:'')+')</small>':'')+'</li>').join("");
  return '<section class="pp-data"><p class="pp-k">LA PARTITA</p><div class="pp-nums"><div><b>'+a.stats.poss+'%</b><span>支配率</span></div><div><b>'+a.stats.sh+' / '+a.stats.on+'</b><span>シュート / 枠内</span></div></div>'+
    (gl?'<ol class="pp-goals">'+gl+'</ol>':'')+'</section>';
}
/** 2面: 採点(PAGELLE)・順位表・他会場の結果 */
function paperPage2(a){
  if(!a.pag||!a.pag.length)return '';
  const row=x=>'<li><b>'+(CARDS[x[0]]?nameOf(CARDS[x[0]]):'')+'</b><em class="'+(x[1]>=7?'hi':x[1]<=5.5?'lo':'')+'">'+x[1].toFixed(1)+'</em><small>'+x[2]+'</small></li>';
  const half=Math.ceil(a.pag.length/2);
  const nm=id=>id==="me"?myTeam(CL.S).name:TEAMS[id]?teamNameOf(TEAMS[id]):id;
  const tbl=a.table?'<section class="pp-sec"><p class="pp-k">CLASSIFICA ・ '+(a.lgName||'LEAGUE')+'</p><table class="pp-tbl"><tr><th>#</th><th>CLUB</th><th>P</th><th>GD</th><th>PTS</th></tr>'+
    a.table.map(r=>'<tr'+(r[0]==="me"?' class="me"':'')+'><td>'+r[1]+'</td><td>'+nm(r[0])+'</td><td>'+r[2]+'</td><td>'+(r[3]>0?'+':'')+r[3]+'</td><td>'+r[4]+'</td></tr>').join("")+'</table></section>':'';
  const rd=a.round&&a.round.length?'<section class="pp-sec"><p class="pp-k">ALTRI RISULTATI ・ 他会場</p><div class="pp-round">'+a.round.map(r=>'<div><span>'+nm(r[0])+'</span><b>'+r[2]+' - '+r[3]+'</b><span>'+nm(r[1])+'</span></div>').join("")+'</div></section>':'';
  return '<article class="paper v2 pp-p2" data-act="none"><div class="pp-folio"><span>PAGELLE &amp; CAMPIONATO</span><span>2</span></div>'+
    '<section class="pp-sec"><p class="pp-k">PAGELLE ・ 採点</p><div class="pp-two"><ul class="pp-pag">'+a.pag.slice(0,half).map(row).join("")+'</ul><ul class="pp-pag">'+a.pag.slice(half).map(row).join("")+'</ul></div></section>'+
    tbl+rd+paperSeason(a)+'</article>';
}
/** 2面の下: 今季の記録(戦績・チーム内の得点とアシストの上位。→docs/34 §34.15) */
function paperSeason(a){
  const Z=a.season; if(!Z)return '';
  const nm=id=>CARDS[id]?nameOf(CARDS[id]):'', li=(L,u)=>L.length?L.map((x,i)=>'<li><i>'+(i+1)+'</i><b>'+nm(x[0])+'</b><em>'+x[1]+u+'</em></li>').join(""):'<li class="dim">—</li>';
  return '<section class="pp-sec"><p class="pp-k">STAGIONE ・ 今季の記録</p>'+
    '<div class="pp-nums pp-rec"><div><b>'+Z.rec[0]+'</b><span>勝</span></div><div><b>'+Z.rec[1]+'</b><span>分</span></div><div><b>'+Z.rec[2]+'</b><span>敗</span></div><div><b>'+Z.gf+'-'+Z.ga+'</b><span>得失点</span></div></div>'+
    '<div class="pp-two"><div><p class="pp-k2">GOL ・ 得点</p><ol class="pp-rank">'+li(Z.sc,'')+'</ol></div><div><p class="pp-k2">ASSIST ・ アシスト</p><ol class="pp-rank">'+li(Z.as,'')+'</ol></div></div></section>';
}
/** 3面の中ほど: 日程・株価(採点の上下)・医務室(→docs/34 §34.15) */
function paperP3More(a){
  const nm=id=>CARDS[id]?nameOf(CARDS[id]):'';
  const cal=a.cal&&a.cal.length?'<section class="pp-sec"><p class="pp-k">CALENDARIO ・ 日程</p><ul class="pp-cal">'+a.cal.map(x=>'<li><small>'+(COMPS[x[0]]?compNm(x[0]):'')+(x[1]?' '+x[1]:'')+'</small><b>'+teamNameOf(TEAMS[x[2]])+'</b><i>'+"★".repeat(tierOf(x[2]))+'</i></li>').join("")+'</ul></section>':'';
  const P=(a.pag||[]).slice().sort((x,y)=>y[1]-x[1]), up=P.filter(x=>x[1]>=6.5).slice(0,2), dn=P.filter(x=>x[1]<=5.5).slice(-2).reverse();
  const bor=P.length?'<section class="pp-sec"><p class="pp-k">BORSINO ・ 株価</p><ul class="pp-bor">'+
    (up.map(x=>'<li class="up"><i>▲</i><b>'+nm(x[0])+'</b></li>').join("")+dn.map(x=>'<li class="dn"><i>▼</i><b>'+nm(x[0])+'</b></li>').join("")||'<li class="eq"><i>―</i><b>横ばい</b></li>')+'</ul></section>':'';
  const inf=a.inf?'<section class="pp-sec"><p class="pp-k">INFERMERIA ・ 医務室</p><ul class="pp-inf">'+(a.inf.length?a.inf.map(id=>'<li><b>'+nm(id)+'</b><small>負傷</small></li>').join(""):'<li class="dim">負傷者なし</li>')+'</ul></section>':'';
  return cal+(bor||inf?'<div class="pp-two">'+bor+inf+'</div>':'');
}
/** 3面: 次の相手・ゴシップ・秘書のコラム・サポーターの投書・スポンサーの広告 */
/** ゴシップの手がかりの判子(→docs/38)。押すと秘書が調べる。調査中・調査済み・古くなったものは押せない印 */
function scoopStamp(a){
  const S=CL.S, sc=a.scoop, Z=scoopOf(S);
  if(scoopCanAsk(S,sc))return '<button class="pp-scoop" data-act="scoop" data-v="'+a.term+':'+a.no+'">SCOOP?</button>';
  if(sc.asked)return '<i class="pp-scoop '+(Z.inv&&Z.inv.at===sc.at||Z.rep&&Z.rep.at===sc.at?'on">調査中':'done">調査済み')+'</i>';
  return '';
}
function paperPage3(a){
  if(!a.col&&!a.side.length)return '';
  const S=CL.S, T=a.next&&TEAMS[a.next.opp], kp=T&&T.kp&&CARDS[T.kp], st=kp?styleOfCard(kp):null, pers=T?(TUNING.coach.pers[persOfClub(a.next.opp)]||{}).name:'';
  const next=T?'<section class="pp-box"><p class="pp-k">PROSSIMA ・ NEXT</p><b>'+teamNameOf(T)+' <small>'+"★".repeat(tierOf(a.next.opp))+'</small></b><p>'+(COMPS[a.next.comp]?compNm(a.next.comp)+'。':'')+(kp?'KP は '+nameOf(kp)+(st?'('+st.name+')':'')+'。':'')+(pers?'相手監督は'+pers+'型。':'')+'</p></section>':'';
  const ind=a.ad&&typeof SP_IND!=="undefined"?(SP_IND.find(x=>x.id===a.ad.ind)||{}).name:'';
  return '<article class="paper v2 pp-p3" data-act="none"><div class="pp-folio"><span>PROSSIMA &amp; PETTEGOLEZZI</span><span>3</span></div>'+next+paperP3More(a)+
    '<div class="pp-two">'+(a.side.length?'<section id="ppGossip" class="pp-sec"><p class="pp-k">RUMORS ・ ゴシップ</p><ol class="pp-rum">'+a.side.map(x=>'<li>'+x+(a.scoop&&x===a.scoop.txt?scoopStamp(a):'')+'</li>').join("")+'</ol></section>':'')+
    (a.col?'<section class="pp-sec"><p class="pp-k">LA RUBRICA ・ コラム</p><div class="pp-col">'+secAv(S)+'<p><b>秘書 '+secOf(S).name+'</b><br>'+a.col+'</p></div></section>':'')+'</div>'+
    (a.letter?'<p class="pp-letter">「'+a.letter+'」<small>'+(S.club?S.club.town:'')+'・サポーター</small></p>':'')+
    (a.ad?'<div class="pp-ad" style="--spc:'+spColors(a.ad)[0]+'"><small>OFFICIAL SPONSOR</small>'+spLogoSvg(a.ad,true)+'<small>'+a.ad.name+' ・ '+ind+'</small></div>':'')+'</article>';   // 広告はスポンサーのロゴバナー(→docs/35 §35.3)
}
/** 答えが要る出来事は1つずつ出し、ほかは数だけ(→docs/33 GD1) */
function oneAtATime(list){
  // 答えたあとの吹き出し(class に done)は数えず下に残す。まだ答えていないものを1つ、その上に出す(→docs/14 §14.219)
  const L=list.filter(Boolean), isDone=h=>/^<section class="[^"]*\bdone\b/.test(h), P=L.filter(h=>!isDone(h)), D=L.filter(isDone);
  if(!L.length)return '';
  return (P.length>1?'<p class="ev-count">1 / '+P.length+'</p>':'')+(P[0]||'')+D.join("");
}
/* ---- MATCH REPORT(→docs/34 §34.10): 試合のあとのアナリストの1枚。直近の試合だけ ---- */
function matchReportData(S,M,L,RT){
  const H=M.home, A=M.away, all=H.st.steps+A.st.steps, nm=id=>CARDS[id]?nameOf(CARDS[id]):"";
  const shots=M.events.filter(e=>e.type==="shot").map(e=>[e.min,e.side,e.by,e.res,e.sp||""]);
  const sk={}; for(const e of M.events)if(e.side==="H"&&e.sk)sk[e.sk]=(sk[e.sk]||0)+1;
  const mine=RT.list.filter(x=>x.side==="H").sort((a,b)=>b.r-a.r);
  const pr=(T)=>T.st.pass?Math.round(T.st.passOk/T.st.pass*100):0;
  return { no:S.played, comp:L.comp, label:L.label||"", opp:L.opp, hg:L.hg, ag:L.ag, pso:L.pso||null,
    poss:all?Math.round(H.st.steps/all*100):50, sh:[H.st.shots,A.st.shots], on:[H.st.onT,A.st.onT], pass:[pr(H),pr(A)],
    shots:shots.filter(x=>x[3]==="goal").concat(shots.filter(x=>x[3]!=="goal")).slice(0,16).sort((a,b)=>a[0]-b[0]), sk:Object.entries(sk).sort((a,b)=>b[1]-a[1]).slice(0,4), best:mine.slice(0,3).map(x=>[x.id,x.r]), low:mine.length?[mine[mine.length-1].id,mine[mine.length-1].r]:null,
    kpCh:M.events.filter(e=>e.type==="kp"&&e.side==="H").length };
}
function mrepLineHtml(){
  const S=CL.S, r=S.mrep; if(!r||r.no!==S.played)return "";
  return '<button class="tile news mrep" data-act="mrep"><i class="nw-tag">MATCH<br>REPORT</i><span class="nw-line">'+(TEAMS[r.opp]?teamNameOf(TEAMS[r.opp]):'')+' 戦 '+r.hg+' - '+r.ag+'</span><b>›</b></button>';
}
/** 次への課題: 数字から1〜2つ */
function mrepAdvice(r){
  const ADV={ off:"シュートは打てているが、枠に飛んでいない。ゴール前の精度を上げたい(攻撃練習・OFE)", def:"相手にシュートを多く打たれた。守備の厚みを増やしたい(守備練習・DEF)", tec:"ボールを持てる時間が短かった。つなぎを安定させたい(パス練習・TEC)" };
  const out=matchIssues(r).map(x=>ADV[x.p]);
  if(r.pass[0]&&r.pass[0]<70)out.push("パスの成功が7割を切った。連携を深めたい(ラウンジ)");
  if(!out.length)out.push(r.hg>r.ag?"狙いどおりの試合。この形を次も続けたい":"内容は悪くない。あとは決め切るだけ");
  return out.slice(0,2);
}
function mrepModalHtml(){
  const S=CL.S, r=S.mrep, se=secOf(S), t=TEAMS[r.opp]; if(!r||!t)return "";
  const no=n=>'<h4><i>'+n[0]+'</i>'+n[1]+'</h4>', nm=id=>CARDS[id]?nameOf(CARDS[id]):"";
  const bar=(l,a,b,u)=>{ const sum=(a+b)||1; return '<tr><th>'+l+'</th><td class="me"><u style="width:'+(a/sum*100).toFixed(0)+'%"></u><b>'+a+(u||'')+'</b></td><td class="mk"></td><td class="op"><u style="width:'+(b/sum*100).toFixed(0)+'%"></u><b>'+b+(u||'')+'</b></td></tr>'; };
  const resJa={ goal:"ゴール", save:"セーブ", miss:"枠外", block:"ブロック", post:"ポスト" };
  const shots=r.shots.map(x=>'<li class="'+(x[1]==="H"?'me':'op')+(x[3]==="goal"?' gl':'')+'"><b>'+x[0]+"'</b>"+nm(x[2])+' <small>'+(resJa[x[3]]||x[3]||'')+(x[4]==="pk"?' ・ PK':x[4]==="fk"?' ・ FK':x[4]==="hdr"?' ・ ヘディング':'')+'</small></li>').join("");
  return '<div class="kmodal" data-act="mrepclose"><div class="kmod-box sc-rbox srep-box" data-act="none">'+
    '<header class="km-head"><span></span><b>GAME '+r.no+'</b><small>'+compNm(r.comp)+'</small><span></span><button class="km-x" data-act="mrepclose" aria-label="閉じる">×</button></header><article class="srep mrep">'+
    '<header class="sr-top"><small>WCC F ・ ANALYSIS DEPARTMENT</small><h2>MATCH REPORT</h2><i class="sr-stamp">GAME '+r.no+'</i></header>'+
    '<dl class="sr-meta"><dt>試合</dt><dd>'+compNm(r.comp)+(r.label?' ・ '+r.label:'')+'</dd><dt>結果</dt><dd><b>'+myTeam(S).short+' '+r.hg+' - '+r.ag+' '+t.short+'</b>'+(r.pso?' (PK '+r.pso[0]+'-'+r.pso[1]+')':'')+'</dd><dt>作成</dt><dd>'+se.name+'(監督付き秘書)</dd></dl>'+
    no(["01","数字"])+'<table class="sr-ax mr-ax"><thead><tr><th></th><th>'+myTeam(S).short+'</th><th></th><th>'+t.short+'</th></tr></thead><tbody>'+
      bar("支配率",r.poss,100-r.poss,"%")+bar("シュート",r.sh[0],r.sh[1])+bar("枠内",r.on[0],r.on[1])+bar("パス成功",r.pass[0],r.pass[1],"%")+'</tbody></table>'+
    no(["02","シュートの記録"])+(shots?'<ol class="mr-shots">'+shots+'</ol>':'<p class="dim">シュートなし</p>')+
    no(["03","効いたもの"])+'<ul class="sr-key">'+r.best.map((b,i)=>'<li><i>'+(i?'':'MVP')+'</i><b>'+nm(b[0])+'</b><span>採点 '+b[1].toFixed(1)+'</span></li>').join("")+
      r.sk.map(s=>'<li><i>SK</i><b>'+s[0]+'</b><span>'+s[1]+'回</span></li>').join("")+'</ul>'+
    no(["04","次への課題"])+'<ol class="sr-notes">'+mrepAdvice(r).map(x=>'<li>'+x+'</li>').join("")+'</ol>'+
    '<footer class="sr-sign"><small>以上、ご報告いたします。</small><div><span>報告者</span><b>'+se.name+'</b><i class="sr-hanko">'+se.name.slice(0,2)+'</i></div></footer>'+
    '</article></div></div>';
}
/* ---- TERM REPORT(→docs/34 §34.10): 任期の終わりのオーナーからの評価書 ---- */
const TREP_WORD={ over:["期待を大きく上回る任期だった。来期も君に任せたい。","見事な仕事ぶりだった。クラブの誰もが満足している。"],
  meet:["求めた水準には届いた。次はさらに上を目指してほしい。","堅実な任期だった。積み上げたものは大きい。"],
  under:["求めた水準には届かなかった。次の任期で巻き返してほしい。","厳しい任期だった。課題は明らかだ。"] };
function trepModalHtml(){
  const S=CL.S, e=S.tend; if(!e)return "";
  const x=e.facts, t=titleOf(e.title), no=n=>'<h4><i>'+n[0]+'</i>'+n[1]+'</h4>';
  const ttl=S.titles.filter(z=>z.term===S.term).map(z=>compNm(z.comp));
  const lv=e.ev!=null&&e.req!=null?(e.ev>=e.req*1.25?"over":e.ev>=e.req?"meet":"under"):"meet";
  const word=TREP_WORD[lv][hashStr("trep:"+S.term)%2];
  const up=e.pay0!=null&&e.salary>=e.pay0;
  return '<div class="kmodal" data-act="trepclose"><div class="kmod-box sc-rbox srep-box" data-act="none">'+
    '<header class="km-head"><span></span><b>TERM '+e.term+'</b><small>'+embEsc((e.club&&e.club.short)||myTeam(S).short)+'</small><span></span><button class="km-x" data-act="trepclose" aria-label="閉じる">×</button></header><article class="srep trep">'+
    '<header class="sr-top"><small>'+myTeam(S).name+' ・ BOARD OF DIRECTORS</small><h2>TERM REPORT</h2><i class="sr-stamp">'+(lv==="over"?'EXCELLENT':lv==="meet"?'APPROVED':'REVIEW')+'</i></header>'+
    '<dl class="sr-meta"><dt>任期</dt><dd>第'+e.term+'任期</dd><dt>監督</dt><dd>'+(S.mgr?S.mgr.name:'')+' 監督</dd><dt>監督称号</dt><dd><b>'+t.name+'</b></dd></dl>'+
    no(["01","成績"])+'<p class="tr-rec"><b>'+x.w+'勝 '+x.d+'分 '+x.l+'敗</b> 勝率 '+Math.round(x.wr*100)+'% ・ 賞金 '+Math.round(x.money)+'億</p>'+
      (ttl.length?'<p class="tr-ttl">'+ttl.map(z=>'<span>🏆 '+z+'</span>').join("")+'</p>':'<p class="dim">タイトルなし</p>')+
    (e.ev!=null?no(["02","評価"])+'<div class="sr-ovr"><div><small>評価</small><b>'+Math.round(e.ev*100)+'</b></div><span>VS</span><div><small>求め</small><b>'+Math.round(e.req*100)+'</b></div></div>'+
      (e.parts?'<ul class="texp tev">'+[["title","監督称号"],["win","勝率"],["cup","優勝"]].map(([k,l])=>'<li><span>'+l+'</span><b>'+(e.parts[k]>=0?'+':'')+Math.round(e.parts[k]*100)+'pt</b></li>').join("")+'</ul>':''):'')+
    no(["03","目標と指令"])+termExpHtml(e)+
    no(["04","年俸"])+'<p class="tr-pay"><b>'+(e.pay0!=null?payTxt(e.pay0)+'億 → ':'')+payTxt(e.salary)+'億</b>'+(e.pay0!=null?' <i class="'+(up?'up':'dn')+'">'+(up?'増額':'減額')+'</i>':'')+'</p>'+
    no(["05","オーナーより"])+'<p class="pr-note">'+word+'</p>'+
    '<footer class="sr-sign"><div><span>クラブオーナー</span><b>BOARD</b><i class="sr-hanko">理事</i></div></footer>'+
    '</article></div></div>';
}
/** 大金を使う前の確認(→docs/14 §14.210)。何に・いくら・資金がどう変わるか・何が良くなるか */
function confirmHtml(){
  const S=CL.S, c=CL.confirm; if(!c)return "";
  return '<div class="kmodal mid cfm" data-act="cfno"><div class="kmod-box cf-box" data-act="none">'+
    '<header class="cf-h"><small>INVESTMENT</small><b>'+c.title+'</b></header>'+
    '<dl class="cf-dl"><dt>費用</dt><dd><b>'+c.cost+'億</b></dd><dt>資金</dt><dd>'+S.money.toFixed(0)+'億 → <b>'+(S.money-c.cost).toFixed(0)+'億</b></dd><dt>効果</dt><dd>'+c.eff+'</dd></dl>'+
    '<div class="cf-act"><button class="btn btn-sub" data-act="cfno">やめる</button><button class="btn btn-main" data-act="'+c.act+'" data-v="'+c.v+'" data-ok="1">投資する</button></div>'+
    '</div></div>';
}
function homeHtml(){
  const S=CL.S;
  // セーブの異常の知らせは、選ぶ画面より先に出す(秘書の一言の欄が無い画面でも見えるように)
  const alertBox=CL.alert?'<section class="sec"><i class="sec-ic">SEC</i><div><p>'+CL.alert+'</p></div></section>':"";
  // 秘書を最初に選ぶ。ライセンス・オファー・契約・スポンサーは秘書が案内する(→docs/36 §36.6)
  if(S.sec&&!S.sec.chosen&&!S.termOver&&(!S.mgr||!S.cprof||!S.club))return alertBox+secPickHtml("SECRETARY");
  if(!S.mgr&&!S.termOver)return alertBox+licenseHtml();
  if(!S.cprof&&!S.termOver)return alertBox+offerHtml();          // クラブオファー(→docs/16)
  if(!S.club&&!S.termOver)return alertBox+contractHtml();
  if(!S.tsetChosen&&!S.termOver){ if(earnedTitles(S).length)return homeHeadHtml()+alertBox+titleSetHtml(); S.tsetChosen=true; }
  if(S.sec&&!S.sec.chosen&&!S.termOver)return homeHeadHtml()+alertBox+secPickHtml("SECRETARY");
  // スポンサー: 契約が無ければ選ぶまで始められない。区切りでは選び直せる(続けてもよい)
  if(S.biz&&S.biz.offers&&!S.biz.sp&&!S.termOver)return homeHeadHtml()+alertBox+spPickHtml(true);
  // 次の試合が主役。その下に WEEKLY NEWS の1行。秘書・スポンサー・改修は、答えや判断が要るときだけ(→docs/14 第2弾)
  return homeHeadHtml()+(S.termOver?termEndHtml():nextTileHtml()+(typeof tutTileHtml==="function"?tutTileHtml():'')+teamTagsHtml()+newsLineHtml()+expTileHtml()+   // 並び: TEAM → WEEKLY NEWS → CLUB MISSION → EVENT → CHAT(→docs/14 §14.218)
    (typeof storyInvite==="function"&&!S.termOver?(storyInvite(S),''):'')+(typeof mentorInvite==="function"&&!S.termOver?(mentorInvite(S),''):'')+
    oneAtATime([storyInvHtml(),lmInviteHtml(),mentorInvHtml(),scoopRepHtml(),tagEventHtml(),traitPropHtml(),stadOfferHtml()])+storyTileHtml()+mentorTileHtml()+scoopNudgeHtml()+(S.biz&&S.biz.offers?(CL.spOpen?spPickHtml(false):spRenewBarHtml()):'')+
    playerVoiceHtml()+(secNeeded(S)?secHtml():''));
}
/** SEASON の賞レース(→docs/37 §37.4): リーグの得点王・アシスト王と、任期のゴールデンシュー。自分の選手とライバルが混ざる */
function awardsHtml(){
  const S=CL.S, short=x=>x.club==="me"?clubShort("me"):clubShort(x.club);
  const row=(x,i)=>'<tr class="'+(x.me?'me':'')+'"><td>'+(i+1)+'</td><td class="nm2">'+nameOf(CARDS[x.id])+' <small>'+short(x)+'</small></td><td><b>'+x.v+'</b></td></tr>';
  const tb=(en,L)=>'<div class="aw-race"><p class="aw-k">'+en+'</p>'+(L.length?'<table class="tbl aw">'+L.map(row).join("")+'</table>':'<p class="dim">—</p>')+'</div>';
  const k=Math.min(1,(S.played||0)/TUNING.club.termLen);
  const shoe=Object.keys(S.tstat||{}).filter(id=>CARDS[id]&&S.tstat[id].gl>0).map(id=>({ id, club:"me", v:S.tstat[id].gl, me:true }))
    .concat(awRivalTerm(S).map(r=>({ id:r.id, club:r.club, v:Math.round(r.gl*k) }))).filter(x=>x.v>0).sort((a,b)=>b.v-a.v||(a.me?-1:1)).slice(0,5);
  return '<section class="card awards"><h3>AWARDS</h3><div class="aw-two">'+tb("TOP SCORER",awRace(S,"gl",5))+tb("TOP ASSIST",awRace(S,"as",5))+'</div>'+tb("GOLDEN SHOE",shoe)+'</section>';
}
/** SEASON: リーグの順位と大会 */
/** 大会に出る条件(club.js の entryOk と同じ中身を言葉で) */
/** 大会の紹介(SEASON の大会の一覧で、名前の下に。→docs/45 §45.17) */
const ENTRY_NEED={ NSC:"この周にプレシーズンカップかキングスクラブカップで優勝", W4:"前の周のリーグ4位以内",
  CONTI:"前の周のリーグ2位以内、または前の周にエンタープライズ・キングスクラブ・ナショナルスーパー・W4のどれかで優勝",
  CSC:"この周にコンチネンタルカップで優勝", CT:"前の周のリーグ優勝、または前の周にコンチネンタルカップかW4で優勝",
  JT:"この周にチャンピオンズトロフィーで優勝", ICC:"この周にチャンピオンズトロフィーかコンチネンタルカップで優勝、または前の周にチャンピオンズトロフィーで優勝" };
/** SEASON の日程: 過去5試合と、次の試合から10試合(→docs/07 §7.16) */
const SCHED_SHORT={ PRE:"PRE", ENT:"ENT", CONTI:"CONTI", CSC:"CSC", CT:"CT", JT:"JAPAN", NSC:"NSC", ICC:"ICC" };   // 日程の列は細いので、ロゴの横は短い呼び名(→docs/63 A6)
const schedRound=t=>{ t=t.replace("GROUP MATCH","GROUP"); return / · /.test(t)?t.replace("SEMI-FINAL","SF").replace("ROUND 1","R1"):t; };   // 2試合制は「SF · 1ST LEG」
const schedComp=c=>c==="FR"?"FRIENDLY":SCHED_SHORT[c]||TROPHY_SHORT[c]||compNm(c);
function schedRowHtml(r){
  // 進行表: 番号 | 大会と段 | H/A | 相手 | 結果(勝敗の印 + スコア)。行の高さはそろえる(注記は1行で切る)
  const T=r.opp&&TEAMS[r.opp], g=r.comp==="FR"?"":COMPS[r.comp].grade;
  const opp=T?'<span class="sd-opp oppv" data-act="oppview" data-id="'+r.opp+'">'+emblemSvg(Object.assign({ id:r.opp },T),18)+'<b>'+teamNameOf(T)+'</b></span>'
    :'<span class="sd-opp none">'+(r.cup?"開催予定："+(TROPHY_SHORT[r.cup]||compNm(r.cup)):(r.slot?(TROPHY_SHORT[r.slot]||compNm(r.slot))+" の枠":(r.note&&r.n>1?"次の周":r.note))||"相手は当日に決まる")+(r.note&&r.n>1?' <em class="sd-n">×'+r.n+'</em>':'')+'</span>';   // 注記は短く(→docs/47 A3)
  const res=r.res?'<b class="sd-res '+r.res+'">'+r.res+'</b><span class="sd-sc">'+r.sc+'</span>'+(r.pk?'<small class="sd-pk">'+r.pk+'</small>':'')
    :r.next?'<b class="sd-res nx">NEXT</b>':(r.ifWin?'<i class="sd-if">勝ち進めば</i>':'<i class="sd-if">—</i>');
  return '<li class="sd-row'+(r.res?' past':'')+(r.next?' next':'')+(r.comp==="FR"?' fr':'')+'"><i class="sd-no">'+r.no+'</i>'+
    '<span class="sd-comp"><b>'+(g&&g!=="-"?gradeTag(g):'')+compLogo(r.comp,20,true)+'<span class="sd-nm">'+schedComp(r.comp)+'</span>'+(r.n>1&&!r.note?' <em class="sd-n">×'+r.n+'</em>':'')+'</b><small>'+(r.label?schedRound(compEn(r).round):"")+'</small></span>'+
    '<i class="sd-ha'+(T?(r.home?' h':' a'):'')+'">'+(T?(r.home?'H':'A'):'')+'</i>'+
    opp+'<span class="sd-r">'+res+'</span></li>';
}
function scheduleHtml(){
  const S=CL.S;
  const past=(S.history||[]).slice(-5).map((h,i,a)=>{
    const pso=h[5], win=h[2]>h[3]||(h[2]===h[3]&&pso&&pso[0]>pso[1]), lose=h[2]<h[3]||(h[2]===h[3]&&pso&&pso[0]<pso[1]);
    return { no:h[6]||"", comp:h[0], label:h[4]||"", opp:h[1], home:h[7]!==0, res:win?"W":lose?"L":"D",
      sc:h[2]+" - "+h[3], pk:pso?"PK "+pso[0]+"-"+pso[1]:"" }; });
  const fut=S.termOver?[]:upcoming(S,10).map((r,i)=>Object.assign(r,{ next:i===0 }));
  if(!past.length&&!fut.length)return "";
  // この先の続くフレンドリー(次の試合を除く)は1行にまとめて ×N(→docs/24 A2)。下の注記は出さない(字で説明しない)
  const grp=[]; for(const r of fut){ const l=grp[grp.length-1];
    if(r.comp==="FR"&&!r.next&&l&&l.comp==="FR"&&!l.next){ l.n=(l.n||1)+1; continue; }
    if(r.note&&!r.opp&&l&&l.note&&!l.opp&&l.comp===r.comp){ l.n=(l.n||1)+1; continue; }   // 次の周の相手の決まっていない試合も、同じ大会が続けば1行に(→docs/60 第1弾)
    grp.push(r); }
  return '<section class="card sched"><h3>SCHEDULE</h3><ol class="sd-list">'+
    past.map(schedRowHtml).join("")+grp.map(schedRowHtml).join("")+'</ol></section>';
}
function seasonHtml(){
  const S=CL.S, L=S.league, order=sortTable(L.table);
  // 順位表は首位・自分の前後・最下位に畳む(「全部見る」で広げる →docs/14 第2弾)
  const mi=order.indexOf("me"), keep=i=>CL.fullTable||i===0||i===order.length-1||Math.abs(i-mi)<=2;
  let gap=false;
  let h=scheduleHtml()+'<section class="card"><h3>'+compNm("LG")+'</h3><table class="tbl lgdiv">'+
    '<tr><th></th><th></th><th>試</th><th>勝</th><th>分</th><th>敗</th><th>得失</th><th>点</th></tr>'+
    order.map((id,i)=>{ const r=L.table[id];
      if(!keep(i)){ if(gap)return ""; gap=true; return '<tr class="gap"><td colspan="8">…</td></tr>'; }
      gap=false;
      const zc=(i+1<=TUNING.club.promoteRank&&S.grade<3?' up':'')+(i+1>=TUNING.club.relegateRank&&S.grade>1?' down':'');   // 昇格・降格の圏内(→docs/19)
      return '<tr class="'+(id==="me"?'me':'')+zc+'"><td>'+(i+1)+'</td><td class="nm2">'+(id==="me"?clubName(id):'<button class="lnk oppv" data-act="oppview" data-id="'+id+'">'+clubName(id)+'</button>')+'</td><td>'+r.p+
        '</td><td>'+r.w+'</td><td>'+r.d+'</td><td>'+r.l+'</td><td>'+(r.gf-r.ga>0?"+":"")+(r.gf-r.ga)+'</td><td><b>'+r.pts+'</b></td></tr>'; }).join("")+
    '</table>'+foldBtn("fulltable",CL.fullTable)+'</section>'+awardsHtml();
  const stTxt={ wait:"—", in:"出場中", out:"敗退", quit:"棄権", won:"優勝" };
  // 「S の大会への道」は大会表と同じ中身なので、大会表にまとめた(条件は名前の下の行。→docs/14 第2弾)
  // 大会は日程の順に。左の流れ: 終わった大会は点、いま・次にやってくる大会に ▶、その先は白丸(→docs/14 §14.222)
  const firstSlot=id=>SCHED.findIndex(x=>x[0]===id), lastSlot=id=>SCHED.map(x=>x[0]).lastIndexOf(id);
  const cupOrd=CUP_IDS.slice().sort((a,b)=>firstSlot(a)-firstSlot(b)), nextComp=S.termOver?null:cupOrd.find(id=>lastSlot(id)>=S.slot);
  h+='<section class="card"><h3>COMPETITIONS</h3><table class="tbl cups">'+
    cupOrd.map(id=>{ const c=S.cups[id], past=SCHED.findIndex(x=>x[0]===id)<S.slot, ok=entryOk(S,id), fl=id===nextComp?"now":S.termOver||lastSlot(id)<S.slot?"done":"next";
      // 状態は札(→docs/45 §45.17): 出場中 = 赤 / 出場可能 = 赤の線 / 条件達成で出場・出場なし・棄権 = 灰 / 敗退 = 黒 / 優勝 = 金。押すと出場条件を知らせの帯で
      const k=c.st==="wait"?(past?"none":ok?"ok":"need"):c.st, lb={ none:"出場なし", ok:"出場可能", need:"条件達成で出場", in:"出場中", out:"敗退", quit:"棄権", won:"優勝" }[k]||stTxt[c.st];
      const txt='<button class="cp-st k-'+k+'" data-act="cupneed" data-v="'+id+'">'+lb+'</button>';
      return '<tr class="st-'+c.st+(c.st==="wait"&&!past&&ok?' ok':'')+' fl-'+fl+'"><td class="cp-fl"><i></i></td><td class="cp-gl">'+gradeTag(COMPS[id].grade)+compLogo(id,34)+'</td><td class="nm2">'+(c.rmap&&c.st!=="quit"?'<button class="lnk oppv" data-act="bracket" data-v="'+id+'">'+compNm(id)+'</button>':compNm(id))+'</td><td>'+txt+'</td></tr>'; }).join("")+
    '</table></section>';
  return h;
}
/* ---- トーナメント表(→docs/20)。SEASON の大会の一覧から開く。組み合わせが決まった時点で全部見える ---- */
function bracketModalHtml(){
  const S=CL.S, id=CL.brView, cup=S.cups[id], comp=COMPS[id]; if(!cup||!cup.rmap)return "";
  const sh=c=>c==="me"?myTeam(S).short:c&&TEAMS[c]?TEAMS[c].short:"—";
  const em=c=>c==="me"?emblemSvg(myTeam(S),16):c&&TEAMS[c]?emblemSvg(Object.assign({ id:c },TEAMS[c]),16):'<i class="bt-q">?</i>';
  const row=(c,sc,w,dec)=>'<div class="bt'+(c==="me"?' me':'')+(dec&&w===c?' win':dec&&c?' lose':'')+'"'+(c&&c!=="me"?' data-act="oppview" data-id="'+c+'"':'')+'>'+
    em(c)+'<b>'+sh(c)+'</b><i>'+(sc!=null?sc:'')+'</i></div>';
  const nr=Math.max(...cup.rmap)+1, rounds=[];
  for(let r=0;r<nr;r++){
    const lab=compEn({ comp:id, label:(comp.stages[cup.rmap.indexOf(r)]||["",""])[1].replace(/ 第\d試合$/,"") }).round;
    let P=cup.br.rounds[r];
    if(!P){ const prev=rounds.length?rounds[rounds.length-1].P.length:(comp.adv===2?4:2); P=new Array(Math.max(1,prev/2)).fill(0).map(()=>({ a:null, b:null })); }
    rounds.push({ lab, P });
  }
  const grpT=(g,lab)=>{ if(!g)return ""; const o=sortTable(g.table);
    return '<div class="bg"><h5>'+lab+'</h5>'+o.map((c,i)=>'<div class="bt'+(c==="me"?' me':'')+(i<(comp.adv||1)?' win':'')+'"'+(c!=="me"?' data-act="oppview" data-id="'+c+'"':'')+'>'+
      '<i class="rk">'+(i+1)+'</i>'+em(c)+'<b>'+sh(c)+'</b><i>'+g.table[c].pts+'点</i></div>').join("")+'</div>'; };
  return '<div class="kmodal mid" data-act="brclose"><div class="kmod-box br-box" data-act="none">'+
    '<header class="km-head"><span></span><b>TOURNAMENT</b><small>'+gradeTag(comp.grade)+' '+compNm(id)+'</small><span></span><button class="km-x" data-act="brclose" aria-label="閉じる">×</button></header>'+
    '<div class="br-body">'+
      (cup.grp?'<div class="br-grps">'+grpT(cup.grp,"GROUP A")+grpT(cup.grp2,"GROUP B")+'</div>':'')+
      '<div class="br-cols">'+rounds.map(R=>'<div class="br-col"><h5>'+R.lab+'</h5><div class="br-ps">'+R.P.map(p=>
        '<div class="bp'+(p.a==="me"||p.b==="me"?' mine':'')+'">'+row(p.a,p.sc?p.sc[0]:null,p.w,!!p.w)+row(p.b,p.sc?p.sc[1]:null,p.w,!!p.w)+(p.pk?'<small class="pk">PK</small>':'')+'</div>').join("")+'</div></div>').join("")+'</div>'+
      '</div></div></div>';
}
/* ---- トロフィーの棚(→docs/14 §14.20): 全大会のトロフィーを並べ、獲得したものだけ光らせる ---- */
const TROPHY_ORDER=["ICC","CT","JT","LGP","CONTI","CSC","LG1","W4","KINGS","NSC","LG2","ENT","PRE"];      // 格の高い順。リーグは Div ごと(→docs/19)
const LG_KEY=["LG2","LG2","LG1","LGP"];
/** 大会のロゴ(cuplogo.js。→docs/45 §45.18)。リーグは今の Div のロゴ。フレンドリーは無し */
const compLogo=(comp,size,noWord)=>comp==="FR"||typeof cupLogoSvg!=="function"?'':cupLogoSvg(comp==="LG"?LG_KEY[CL.S&&CL.S.grade||1]:comp,size,noWord);                 // div(1〜3)→ 棚の id(div の無い前の記録は 2nd Div)
const trophyKey=t=>t.comp==="LG"?LG_KEY[t.div||1]:t.comp;
const trophyName=id=>/^LG/.test(id)?"REGULAR LEAGUE "+({ LGP:"PREMIER DIV", LG1:"1ST DIV", LG2:"2ND DIV" })[id]:compNm(id);
const TROPHY_SHORT={ ICC:"INT'L CC", CT:"CHAMPIONS", JT:"JAPAN", LG:"LEAGUE", CONTI:"CONTINENTAL", CSC:"CONTI SC",
  W4:"W4", KINGS:"KING'S", NSC:"NATIONAL SC", ENT:"ENTERPRISE", PRE:"PRE-SEASON", LGP:"PREMIER", LG1:"1ST DIV", LG2:"2ND DIV" };   // 英字(→docs/14 §14.164)
/**
 * トロフィーの絵(→docs/33 §33.12)。格ごとの形(S = 取っ手の大杯 / リーグ = 盾の皿 / A = 脚の長い杯 / B = 星 / C = 小杯 / D・E = メダル)。
 * 取ったものは金・銀・銅の金属の照りと刻まれた帯・木の台座。取っていないものは棚に彫られた輪郭だけ
 */
function trophyIconSvg(id,won){
  const g=/^LG/.test(id)?"L":COMPS[id].grade, k=g==="S"||g==="L"||g==="A"?"g":g==="B"||g==="C"?"s":"b", gid="tm-"+id+(won?"w":"o");
  const c=k==="g"?["#fff4c2","#f0cf75","#c9971f","#7a5a10"]:k==="s"?["#ffffff","#dfe3ea","#a7adb8","#5d636e"]:["#ffe2c4","#d79a5c","#a4612a","#5a3014"];
  const grad='<linearGradient id="'+gid+'" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="'+c[2]+'"/><stop offset=".35" stop-color="'+c[0]+'"/><stop offset=".55" stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[3]+'"/></linearGradient>';
  const f=won?"url(#"+gid+")":"none", st=won?"rgba(0,0,0,.25)":"currentColor", sw=won?0.8:1.4, hl='rgba(255,255,255,.6)';
  const base='<path d="M14 66h36l3 10H11z" fill="'+(won?"#2a1d12":"none")+'" stroke="'+(won?"none":st)+'" stroke-width="1.4"/><rect x="18" y="60" width="28" height="7" fill="'+(won?"#3d2a18":"none")+'" stroke="'+(won?"none":st)+'" stroke-width="1.4"/>'+
    (won?'<rect x="22" y="69" width="20" height="4" fill="'+c[1]+'" opacity=".85"/>':'');
  let b="";
  if(g==="S")b='<path d="M18 6h28v8c0 15-6 24-12 27v10h6l3 9H21l3-9h6V41c-6-3-12-12-12-27z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/><path d="M19 11H8c0 11 5 16 13 17M45 11h11c0 11-5 16-13 17" fill="none" stroke="'+(won?"url(#"+gid+")":st)+'" stroke-width="4"/>'+(won?'<path d="M22 16h20" stroke="rgba(0,0,0,.2)" stroke-width="2"/><path d="M26 9c-2 8-1 18 4 25" stroke="'+hl+'" stroke-width="2" fill="none"/>':'');
  else if(g==="L")b='<circle cx="32" cy="28" r="22" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/><circle cx="32" cy="28" r="15" fill="none" stroke="'+(won?"rgba(0,0,0,.22)":st)+'" stroke-width="1.6"/>'+(won?'<path d="M32 18l2.6 5.4 6 .8-4.4 4.2 1 6L32 31.6 26.8 34.4l1-6-4.4-4.2 6-.8z" fill="rgba(0,0,0,.2)"/><path d="M16 20c3-7 9-11 16-11" stroke="'+hl+'" stroke-width="2" fill="none"/>':'')+'<path d="M27 49h10l3 11H24z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
  else if(g==="A")b='<path d="M17 4h30c0 14-5 22-11 24v20h7v12H21V48h7V28C22 26 17 18 17 4z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>'+(won?'<path d="M24 8c0 8 2 14 7 17" stroke="'+hl+'" stroke-width="2" fill="none"/><path d="M20 12h24" stroke="rgba(0,0,0,.18)" stroke-width="2"/>':'');
  else if(g==="B")b='<path d="M32 4l5 10.4 11.4 1.6-8.2 8 2 11.3L32 30l-10.2 5.3 2-11.3-8.2-8L27 14.4z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/><path d="M29.5 34h5v18h6l2 8H21.5l2-8h6z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
  else if(g==="C")b='<path d="M18 12h28c0 15-6 21-12 23v13h7l3 12H20l3-12h7V35c-6-2-12-8-12-23z" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>'+(won?'<path d="M25 15c0 8 3 13 7 15" stroke="'+hl+'" stroke-width="2" fill="none"/>':'');
  else b='<path d="M22 2h9l4 18h-9zM42 2h-9l-4 18h9z" fill="'+(won?"#c8102e":"none")+'" stroke="'+(won?"none":st)+'" stroke-width="1.4"/><circle cx="32" cy="40" r="17" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/><circle cx="32" cy="40" r="11" fill="none" stroke="'+(won?"rgba(0,0,0,.22)":st)+'" stroke-width="1.5"/>'+(won?'<path d="M32 33l2 4.3 4.6.6-3.3 3.2.8 4.6L32 43.5l-4.1 2.2.8-4.6-3.3-3.2 4.6-.6z" fill="rgba(0,0,0,.25)"/>':'');
  return '<svg class="tro-ic'+(won?'':' off')+'" viewBox="0 0 64 78"><defs>'+grad+'</defs>'+b+(g==="D"||g==="E"?'':base)+'</svg>';
}

/** トロフィーの金・銀・銅の色 */
function trophyDefs(){
  const stop=(o,c)=>'<stop offset="'+o+'" stop-color="'+c+'"/>', grad=(k,cs)=>'<linearGradient id="tm-'+k+'" x1="0" x2="1">'+cs.map((c,i)=>stop(i/(cs.length-1),c)).join("")+'</linearGradient>';
  return '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+grad("g",["#8a6414","#ffe9a3","#e2b84a","#7a5510"])+
      grad("s",["#5d6470","#f4f6fa","#b8bec9","#555c68"])+grad("b",["#5a2f10","#f3c08e","#c07a3e","#5a2f10"])+'</defs></svg>';
}
/** トロフィーの棚。termOnly … CLUB(この任期のクラブのぶんだけ。任期ごとに別のクラブなのでリセット)/ なし … MANAGER(監督の通算。→docs/14 §14.120) */
function trophyShelfHtml(termOnly){
  const S=CL.S, n={}, now={}, list=termOnly?S.titles.filter(t=>t.term===S.term):S.titles;
  for(const t of list){ const k=trophyKey(t); n[k]=(n[k]||0)+1; if(!termOnly&&t.term===S.term)now[k]=1; }
  const kinds=TROPHY_ORDER.filter(id=>n[id]).length;
  return '<section class="card troph'+(termOnly?'':' career')+'"><h3>'+(termOnly?'TROPHIES':'CAREER TROPHIES')+'</h3>'+   // MANAGER は監督の通算(→docs/58 A21)
    trophyDefs()+
    // 取ったトロフィーは大きく、まだのものは小さな列にまとめる(→docs/60 U3)。MANAGER(通算)は金の台
    (kinds?'<div class="tro-grid">'+TROPHY_ORDER.filter(id=>n[id]).map(id=>'<div class="tro won" title="'+trophyName(id)+'">'+trophyIconSvg(id,true)+
      '<small>'+TROPHY_SHORT[id]+'</small><b>×'+n[id]+'</b>'+(now[id]?'<i>今期</i>':'')+'</div>').join("")+'</div>':'')+
    '<div class="tro-rest">'+TROPHY_ORDER.filter(id=>!n[id]).map(id=>'<i title="'+trophyName(id)+'">'+trophyIconSvg(id,false)+'</i>').join("")+'</div></section>';
}
/** CLUB: この任期の記録・歴代・設定 */
/** CLUB の上段: クラブの情報(エンブレム・名前・略称・ホームタウン)。「クラブを編集する」で設定を変える(→docs/14 §14.71) */
function clubInfoHtml(){
  const S=CL.S, c=S.club;
  if(CL.clubEdit)return contractHtml(true);
  const T=myTeam(S);
  return '<div class="bz"><section class="card club-card hero"><h3>CLUB</h3>'+
    // MANAGER と同じ並び: 左に絵(エンブレム)、右に名前と編集ボタンを1行、その下に小さな行(→docs/45 §45.15)
    '<div class="mg-top cc-top">'+emblemSvg(T,72)+'<div class="mg-body"><div class="mg-name"><b>'+embEsc(T.name)+'</b><button class="ebtn" data-act="cedit" aria-label="クラブを編集する">✎</button></div>'+
      '<small class="cc-sub">'+embEsc(T.short)+' ・ '+(leagueOf(S.cprof)?leagueOf(S.cprof)+' ':'')+divName(S.grade)+'</small></div></div>'+recRowHtml([[S.rec.w,"勝"],[S.rec.d,"分"],[S.rec.l,"敗"],[S.rec.gf,"得点"],[S.rec.ga,"失点"]])+'</section></div>'+clubOverHtml();
}
/** CLUB の顔の下: スタジアム・スポンサー・施設・トロフィーをひと目で。押すとそのタブへ(→docs/63 B2) */
function clubOverHtml(){
  const S=CL.S, Z=S.biz; if(!Z)return "";
  const go=(v,c,h,st)=>'<button class="ck '+c+'"'+(st||'')+' data-act="sub" data-k="club" data-v="'+v+'">'+h+'</button>', mx=TUNING.biz.facCost.length, sp=Z.sp;
  const has=new Set(S.titles.filter(t=>t.term===S.term).map(trophyKey)), won=TROPHY_ORDER.filter(k=>has.has(k)).slice(0,7), rest=TROPHY_ORDER.filter(k=>!has.has(k)).slice(0,Math.max(0,7-won.length));
  return go("fac","st",stadiumSvg(Z.stad)+'<span class="cap"><b class="lbx">STADIUM</b><span>収容<b>'+(stadOf(S).cap/10000).toFixed(1)+'</b>万人</span><span>ファン<b>'+(Z.fans/10000).toFixed(1)+'</b>万人</span></span>')+
    '<div class="ck2">'+(sp?go("sp","sp",spLogoSvg(sp,true)+'<span class="st5">'+spStars(sp.rank)+'</span>',' style="background:'+spColors(sp)[0]+'"'):go("sp","sp none",'<b class="lbx">SPONSOR</b>'))+
    go("fac","fc",FAC_KEYS.map(k=>'<span>'+FAC_INFO[k].name+'<u>'+Array.from({ length:mx },(_,i)=>'<i class="'+(i<Z.fac[k]?'on':'')+'"></i>').join("")+'</u></span>').join(""))+'</div>'+
    go("tro","tr",trophyDefs()+'<b class="lbx">TROPHIES</b><span class="rw">'+won.map(k=>trophyIconSvg(k,true)).join("")+rest.map(k=>'<i>'+trophyIconSvg(k,false)+'</i>').join("")+'</span><span class="sh"></span>');
}
/** HOME の調子の帯(→docs/60 §60.3): 直近5試合の丸・リーグの順位・チームの疲れ。説明の文は付けない */
function formStripHtml(){
  const S=CL.S, H=(S.history||[]).slice(-5);
  const dots=H.map(h=>{ const p=h[5], w=h[2]>h[3]||(h[2]===h[3]&&p&&p[0]>p[1]), l=h[2]<h[3]||(h[2]===h[3]&&p&&p[0]<p[1]); return '<i class="fm '+(w?'w':l?'l':'d')+'">'+(w?'W':l?'L':'D')+'</i>'; }).join("");
  const pos=S.league&&S.league.table?sortTable(S.league.table).indexOf("me")+1:0;
  const fat=S.g&&S.g.pl?batteryHtml({ fat:teamFatigue(S) }):'';
  if(!dots&&!pos)return '';
  return '<div class="form-strip">'+(dots?'<div><small>FORM</small><span>'+dots+'</span></div>':'')+(pos?'<div><small>LEAGUE</small><b>'+pos+'<em>'+(pos===1?'st':pos===2?'nd':pos===3?'rd':'th')+'</em></b></div>':'')+(fat?'<div><small>CONDITION</small>'+fat+'</div>':'')+'</div>';
}
/** 主役の欄の下の数字の列(→docs/60 U1) */
const recRowHtml=L=>'<div class="rec">'+L.map(x=>'<div><b>'+x[0]+'</b><small>'+x[1]+'</small></div>').join("")+'</div>';
/** 画面の中の小さなタブ(→docs/60 U2)。key … CL.sub のどれか */
function subTabsHtml(key,items){
  const cur=CL.sub[key];
  return '<nav class="subtabs">'+items.map(([k,l])=>'<button class="'+(cur===k?'on':'')+'" data-act="sub" data-k="'+key+'" data-v="'+k+'">'+l+'</button>').join("")+'</nav>';
}
function clubTabHtml(){
  const S=CL.S, r=S.rec, names=S.titles.filter(t=>t.term===S.term).map(t=>trophyName(trophyKey(t)));
  // 中のタブで分ける(→docs/60 U2)。この任期の成績はクラブの顔の欄に入れた
  const tabs=subTabsHtml("club",[["club","CLUB"],["fac","FACILITIES"],["sp","SPONSOR"],["tro","TROPHIES"]]), k=CL.sub.club;
  return tabs+(k==="fac"?bizClubHtml():k==="sp"?(spTileHtml()||'<section class="card"><h3>SPONSOR</h3><p class="dim">—</p></section>'):k==="tro"?trophyShelfHtml(true):clubInfoHtml());   // クラブのトロフィーはこの任期のぶんだけ
}
/**
 * MANAGER(→docs/07 §7.9): 監督の情報(名前は変えられる)・生涯成績・称号・歴代・秘書・設定。
 * クラブ(任期ごとに替わるもの)の記録と持ち物は CLUB に残す
 */
function managerTabHtml(){
  const S=CL.S, m=S.mgr||{ name:"—" }, all=S.career.reduce((a,c)=>({ w:a.w+c.w, d:a.d+c.d, l:a.l+c.l }),{ w:0, d:0, l:0 });
  if(!S.termOver){ all.w+=S.rec.w; all.d+=S.rec.d; all.l+=S.rec.l; }
  const d=CL.draft||(CL.draft={});
  // 編集は ✎ ひとつ(名前と絵をまとめて)。開いている間は、閉じるボタンをカードの中央下に(→docs/14 §14.212)
  const name=CL.mEdit?'<span class="mg-edit"><input data-f="mname" maxlength="12" value="'+embEsc(d.mname!=null?d.mname:m.name)+'"><button class="btn btn-main" data-act="mrename">決定</button></span>'
    :'<b>'+embEsc(m.name)+'</b><button class="ebtn" data-act="medit" aria-label="名前と絵を変える">✎</button>';
  const full=mgrArt(m.av,"full");
  const tabs=subTabsHtml("mgr",[["pro","PROFILE"],["rec","RECORDS"],["rv","RIVALS"],["note","NOTE"],["set","SETTINGS"]]), k=CL.sub.mgr;   // 中のタブ(→docs/60 U2)
  if(k==="rec")return tabs+trophyShelfHtml()+careerHtml()+hofHtml();
  if(k==="rv")return tabs+rvHtml();
  if(k==="note")return tabs+noteHtml()+fragMgrHtml()+storyMgrHtml();
  if(k==="set"){ CL.set=true; return tabs+settingsHtml(); }
  return tabs+'<div class="bz"><section class="card mgr-card hero"><h3>MANAGER</h3>'+
      '<div class="mg-top">'+(full?'<img class="mg-full" src="'+full+'" alt="">':'')+'<div class="mg-body">'+
      '<div class="mg-name">'+name+'</div>'+
      '<div class="mg-tags">'+mgrTitleChip(S)+'</div></div></div>'+
      (CL.mEdit?mgrAvPickHtml(m.av|0,"mav")+foldBtn("medit",true):'')+
      recRowHtml([[all.w,"勝"],[all.d,"分"],[all.l,"敗"],[S.titles.length,"タイトル"],[payTxt(S.pay!=null?S.pay:0),"年俸(億)"]])+'</section></div>'+   // 通算の成績は監督の顔の欄に
    secClubHtml();   // 任期の記録(HISTORY)は成績とトロフィーの近くに(→docs/14 §14.212)   // 生涯のトロフィー(CLUB と同じ棚。→docs/14 §14.63)
}
/** 監督の登録とクラブの契約・スポンサーが済むまで(この間は下のタブを出さない。→docs/36 §36.6) */
const inSetup=S=>!S.termOver&&(!S.mgr||!S.cprof||!S.club||(S.sec&&!S.sec.chosen)||(!!S.biz&&!!S.biz.offers&&!S.biz.sp));
function tabbarHtml(){
  const S=CL.S; if(S&&inSetup(S))return "";
  return '<nav class="tabbar">'+TABS.map(([k,l,ic])=>'<button class="'+(CL.tab===k?'on':'')+'" data-act="tab" data-v="'+k+'">'+
    (TAB_ICON[k]?'<svg class="ico" viewBox="0 0 24 24">'+TAB_ICON[k]+'</svg>':'<i>'+ic+'</i>')+'<span>'+l+'</span></button>').join("")+'</nav>';   // SQUAD に兆しの点は出さない(→docs/14 §14.14)
}
function clubHtml(){
  if(CL.paperI!=null)return paperHtml(CL.paperI);
  if(CL.flow==="prep"&&!CL.S.termOver)return prepHtml();
  // フッターのタブの画面には、どれも HOME と同じヘッダ(HOME と SQUAD は自分で出す。→docs/14 §14.105)
  const cab=CL.tab==="squad";
  const body=cab?squadCabHtml():CL.tab==="cards"?homeHeadHtml()+collectionHtml():CL.tab==="season"?homeHeadHtml()+seasonHtml()
    :CL.tab==="club"?homeHeadHtml()+clubTabHtml():CL.tab==="mgr"?homeHeadHtml()+managerTabHtml():homeHtml();
  return '<div class="cl-main tab-'+CL.tab+(cab?' cabm cpaper':'')+'">'+body+'</div>'+(cab?'':tabbarHtml())+
    (CL.tab==="cards"&&CL.sel&&CARDS[CL.sel]?cardModalHtml(CL.sel,CL.kList||[]):'')+(CL.tab==="squad"&&CL.ggOpen?ggModalHtml():'')+(CL.tab==="squad"&&CL.kpOpen?kpModalHtml():'')+(CL.tab==="season"?(CL.brView?bracketModalHtml():'')+(CL.oppView?oppViewModalHtml()+(CL.oppSel?oppCardModalHtml():''):''):'')+(CL.tab==="squad"&&CL.tagsOpen?tagsModalHtml():'')+(CL.tab==="squad"&&CL.sqSel&&!CL.kpOpen&&!CL.ggOpen&&!CL.tagsOpen?sqModalHtml():'')+(CL.mrepOpen&&CL.S.mrep?mrepModalHtml():'')+(CL.trepOpen&&CL.S.tend?trepModalHtml():'')+(CL.confirm?confirmHtml():'');
}

/** 試合を始める。配置は前の試合の最後のまま */
function startFixture(noScene){
  CL.secDone=CL.tagDone=CL.stadDone=null;      // 答えた会話は、次の試合に入ったら下げる(→docs/14 §14.165・§14.197)
  skipComm(CL.S);                              // 残りのコミュニケーションは使わない
  CL.flow=null; CL.tab="home";
  const fx=CL.fx, m=fixtureMatch(CL.S,fx), comp=COMPS[fx.comp];
  CL.msg=[]; CL.comm=null; CL.pick=[]; CL.chat=null;
  const go=()=>{
    sceneHide(); hideClub();
    newMatch(m.home,m.away,m.seed,m.opts,{ title:comp.name+(fx.label?" "+fx.label:""), en:compEn(fx), career:true,
      starters:m.home.xi.map(x=>x.card.id),
      oppSp:(m.away.combos||[]).filter(c=>COMBOS[c.id]&&COMBOS[c.id].special&&c.ids.every(x=>m.away.xi.some(s=>s.card.id===x))) });   // 相手の特別なコンビ(手帳に。→docs/23 §23.13 E)
  };
  if(noScene)go(); else sceneMatchup(fx,go);   // 筐体からは、マッチアップをディスプレイで見せたあと(→docs/61 §61.9)
}
/** 試合が終わったら呼ぶ。結果を反映して保存し、クラブハウスへ戻る */
function finishFixture(M){
  // 並びと KP は SQUAD で決めた既定のまま。試合中に動かしたぶんはその試合だけ(→docs/07 §7.10)
  const onPitch=M.home.players.map(p=>p.id);
  const played=[...new Set((G.meta.starters||[]).concat(onPitch))];
  const inj=M.events.filter(e=>e.type==="injury"&&e.side==="H").map(e=>e.by);
  // この任期の選手ごとの得点(→docs/14 第4弾)
  if(!CL.S.tgoals)CL.S.tgoals={};
  for(const e of M.events)if(e.type==="shot"&&e.res==="goal"&&e.side==="H")CL.S.tgoals[e.by]=(CL.S.tgoals[e.by]||0)+1;
  // 選手のタグの判定に: 得点・採点・MVP・試合の最後の KP(→docs/23 §23.4)
  const RT0=matchRatings(M), goals={}, rate={};
  for(const e of M.events)if(e.type==="shot"&&e.res==="goal"&&e.side==="H")goals[e.by]=(goals[e.by]||0)+1;
  for(const x of RT0.list)if(x.side==="H")rate[x.id]=x.r;
  { const T=CL.S.tstat||(CL.S.tstat={}), st=id=>T[id]||(T[id]={ ap:0, gl:0, as:0, mvp:0, rs:0, rn:0 });   // この任期の成績(→docs/34 §34.4)
    for(const id of played){ const s=st(id); s.ap++; if(rate[id]!=null){ s.rs+=rate[id]; s.rn++; } }
    for(const e of M.events)if(e.type==="shot"&&e.res==="goal"&&e.side==="H"){ st(e.by).gl++; if(e.as)st(e.as).as++; }
    if(RT0.mvp&&played.includes(RT0.mvp)){ st(RT0.mvp).mvp++; plHist(CL.S,RT0.mvp,"MVP(採点 "+(rate[RT0.mvp]||0).toFixed(1)+")"); } }
  const assists={}; for(const e of M.events)if(e.type==="shot"&&e.res==="goal"&&e.side==="H"&&e.as)assists[e.as]=(assists[e.as]||0)+1;   // 賞のアシスト王(→docs/37)
  applyResult(CL.S,CL.W,CL.fx,{ hg:M.home.score, ag:M.away.score, pso:M.pso, layout:null, kp:null, played, onPitch, inj,
    starters:G.meta.starters||[], oppSp:G.meta.oppSp||[], subs:M.home.subs, goals, assists, rate, mvp:RT0.mvp, kpEnd:M.home.kp,
    kpCh:M.events.filter(e=>e.type==="kp"&&e.side==="H").length });
  const L=CL.S.last;
  if(L)addArticle(CL.S,makeArticle(CL.S,M,L,matchRatings(M)));   // クラブ新聞の記事(→docs/07 §7.13)
  if(L)CL.S.mrep=matchReportData(CL.S,M,L,RT0);   // MATCH REPORT の材料(→docs/34 §34.10)
  persist(CL.S);
  // 結果 → ロッカールーム(大会の優勝なら撮影)→ カード(→docs/07 §7.12)
  sceneResult(M,L,RT=>{
    const done=()=>{ sceneHide(); showClub(); };
    // 任期の最後の試合のあとは、カードの次に授賞式(→docs/37 §37.4)
    const hof=()=>{ const S=CL.S, h=S.tend&&S.tend.hof; if(h&&h.length&&!S.tend.hofShown){ S.tend.hofShown=true; persist(S); sceneHof(h,done); } else done(); };   // 殿堂入りの式(→docs/56)
    const aw=()=>{ const S=CL.S; if(S.tAwards&&S.tAwards.length&&!S.tAwShown){ S.tAwShown=true; persist(S); sceneAwards(S.tAwards,hof); } else hof(); };
    const card=()=>{ if(L&&L.card)sceneCard(L.card,L.cardNew,aw); else aw(); };
    if(L&&L.lines.some(x=>/^🏆 /.test(x)))sceneTrophy(M,L,card); else sceneLocker(M,L,RT,card);
  });
}
function onClubClick(e){
  const b=e.target.closest("[data-act]");
  if(!b||b.disabled)return;
  const act=b.dataset.act, S=CL.S, save=()=>persist(S);
  if(act!=="reset")CL.armReset=false;
  if(act!=="strat")CL.armPlay=false;
  if(onSettingsClick(act,b))return;
  if(act==="nxgo"){ const v=b.dataset.v, run=()=>{ const t=document.createElement("button"); t.dataset.act=v; onClubClick({ target:t }); };   // 次の試合のパネルまで回してから(→docs/45 §45.16)
    if(CL.nxSpin)CL.nxSpin(run); else run(); return; }
  if(act==="comm")CL.chat=null;
  if(act==="sub"){ CL.sub[b.dataset.k]=b.dataset.v; if(b.dataset.v!=="set")CL.set=false; showClub(); return; }   // 中のタブ(→docs/60 U2)
  if(act==="tab"){ CL.cab=null; CL.tab=b.dataset.v; CL.sel=null; CL.sqSel=null; CL.secOpen=false; CL.oppView=null; CL.oppSel=null; CL.brView=null; showClub(); return; }
  if(act==="secpick"){ chooseSec(S,b.dataset.v); CL.secOpen=false; CL.msg=[secOf(S).name+"「"+SEC_LINES[secOf(S).id].hello+"」"]; save(); showClub(true); return; }
  if(act==="secopen"){ CL.secOpen=true; showClub(true); return; }
  if(act==="tutgo"){ tutMatchStart(); return; }
  if(act==="mtyes"||act==="mtno"){ mentorAnswer(CL.S,act==="mtyes"); persist(CL.S); showClub(); return; }   // 師弟関係(→docs/53 §53.9)
  if(act==="lmgo"){ lmMatchStart(); return; }   // レジェンドマッチ(→docs/44)   // 練習試合(→docs/36 §36.3)
  if(act==="tutno"){ tutState(S).match=true; save(); showClub(true); return; }
  if(act==="chatx"){ CL.pick=[]; showClub(true); return; }
  if(act==="chatok"){ CL.chat=null; showClub(true); return; }
  if(act==="propick"){ const i=+b.dataset.i, ln=answerProposal(S,i<0?null:i); if(CL.chat)CL.chat.lines=CL.chat.lines.concat(ln); save(); showClub(true); setTimeout(()=>infoBar(ln.filter(x=>/^🏷/.test(x))),0); return; }
  if(act==="chatgo"){ CL.chat=null; CL.scout=true; S.g.scouted=true; save(); showClub(); return; }   // 最後の1回の結果を見てから視察へ   // 最後の1回の結果を見てから戦略方針へ
  if(act==="ppage"){ CL.paperPg=+b.dataset.p; const box=document.querySelector(".pp-pages"); if(box){ box.style.transform="translateX("+(-100*CL.paperPg)+"%)";
      document.querySelectorAll(".pp-pager [data-p]").forEach(x=>x.setAttribute("aria-current",+x.dataset.p===CL.paperPg)); } return; }   // 新聞の面をめくる(→docs/34)
  if(act==="ppnext"){ ppTurn(1); return; }
  if(act==="paper"){ CL.paperDir=+b.dataset.i>CL.paperI?"r":"l"; CL.paperI=+b.dataset.i; CL.ppPg=0; if(CL.paperI===S.paper.length-1){ S.paperSeen=paperKey(S.paper[CL.paperI]); persist(S); } showClub(); return; }
  if(act==="news"){ CL.paperI=S.paper.length-1; CL.ppPg=0; S.paperSeen=paperKey(S.paper[CL.paperI]); persist(S); showClub(); return; }   // 最新号の1面から開く
  if(act==="brief"){ briefShow(); return; }
  if(act==="cupneed"){ const id=b.dataset.v; infoBar([compNm(id)+" ・ 出場条件: "+(ENTRY_NEED[id]||"条件なし(日程どおりに出場)")]); return; }   // 大会の札を押すと出場条件(→docs/45 §45.17)
  if(act==="brieftg"){ S.briefOff=!S.briefOff; cabSayAgain(); save(); showClub(true); return; }   // 秘書のアドバイスを出さない(→docs/46)
  if(act==="paperclose"){ CL.paperI=null; CL.ppPg=0; showClub(); return; }
  if(act==="scoop"){ const [t,n]=b.dataset.v.split(":").map(Number), a=(S.paper||[]).find(x=>x.term===t&&x.no===n);   // 秘書に調べてもらう(→docs/38)
    if(a&&scoopAsk(S,a.scoop)){ save(); infoBar(["🔎 "+secOf(S).name+" が調べてくれる(次の試合のあとに報告)"]); } showClub(true); return; }
  if(act==="scoopans"){ const out=scoopAnswer(S,+b.dataset.i); CL.msg=out; save(); showClub(true); return; }
  if(act==="fulltable"){ CL.fullTable=!CL.fullTable; showClub(true); return; }
  if(act==="none")return;
  { const P=prepCab(); if(P&&/^cab(k|ok|back|kp)$/.test(act)){ if(act==="cabk")P.k(b.dataset.k); else if(act==="cabok")P.ok(); else if(act==="cabkp"){ if(P.kp)P.kp(); } else P.back(); return; } }
  if(act==="tcgo"){ tcOpen(b.dataset.v); return; }   // 戦略方針のフロート(→docs/61 §61.7)
  if(act==="tcon"){ const T=tcSt(); T.i=+b.dataset.i; tcOk(); return; }
  if(act==="tcoff"){ const T=tcSt(); tcToggle(S,T.open,b.dataset.v); T.shake=false; sndUi("tap"); showClub(true); return; }
  if(act==="tcclose"){ tcBack(); return; }
  if(act==="cmrow"){ const n=CM_KINDS.length, c=Math.max(0,CM_KINDS.indexOf(CL.comm)), v=+b.dataset.v; cmSt().wd=wDir(n,c,v); CL.comm=CM_KINDS[v]; CL.pick=[]; CL.chat=null; sndUi("tap"); showClub(true); return; }
  if(act==="ippl"){ const I=ipSt(), id=b.dataset.id; I.pl=I.pl===id?null:id; sndUi("tap"); showClub(true); return; }   // 盤面の選手 → 情報の窓(→docs/62 §62.2)
  if(act==="ippg"){ const I=ipSt(); I.pl=null; I.page=+b.dataset.v; sndUi("tap"); showClub(true); return; }
  if(act==="trnext"){ const T=trSt(); if(T.lv===1||T.m===3)trOk(); return; }
  if(act==="trrow"){ const T=trSt(), [n,c]=trCur(S,T), v=+b.dataset.v; T.wd=wDir(n,c,v); trSet(S,T,v); sndUi("tap"); showClub(true); return; }
  if(act==="cabk"){ cabKey(b.dataset.k); return; }   // SQUAD の筐体(→docs/61)
  if(act==="cabok"){ cabOk(); return; }
  if(act==="cabback"){ cabBack(); return; }
  if(act==="sayclose"){ cabSayOut(); return; }
  if(act==="cabkp"){ cabKp(); return; }
  if(act==="cabgo"){ const C=cabSt(), v=b.dataset.v; if(C.m===v)return; cabEnter(v); sndUi("tap"); showClub(true); return; }   // タブは切り替えだけ(押し直しで閉じない)
  if(act==="cabttl"){ cabEnter("tags"); cabSt().t=+b.dataset.v; cabSt().wd=0; sndUi("tap"); showClub(true); return; }
  if(act==="cabtrow"){ const C=cabSt(), n=cabTagItems(S).length, v=+b.dataset.v; C.wd=wDir(n,C.t||0,v); C.t=v; sndUi("tap"); showClub(true); return; }
  if(act==="cabrow"){ const C=cabSt(), n=CAB_ROWS.length, v=+b.dataset.v; C.wd=wDir(n,C.r,v); C.r=v; sndUi("tap"); showClub(true); return; }
  if(act==="cabsr"){ const C=cabSt(); C.r=+b.dataset.v; cabKey(b.dataset.k); return; }
  if(act==="htopen"){ CL.htOpen=!CL.htOpen; showClub(true); return; }
  if(act==="htset"){ CL.htOpen=true; if(!toggleHt(S,b.dataset.v))CL.msg=["ハーフタイムの指示は "+TUNING.ht.max+" つまで"]; save(); showClub(true); return; }
  if(act==="mab"){ if(!toggleMab(S,b.dataset.v))CL.msg=["チームスタイルは "+TUNING.mab.max+" つまで"]; save(); showClub(true); return; }
  if(act==="mabopen"){ CL.mabOpen=!CL.mabOpen; showClub(true); return; }
  if(act==="tset"){ setTitle(S,b.dataset.v||null); CL.msg=S.tset?["称号「"+titleOf(S.tset).name+"」をセットした("+TITLE_FX[S.tset].desc+")"]:[]; save(); showClub(true); return; }
  if(act==="notecat"){ CL.noteCat=CL.noteCat===b.dataset.v?null:b.dataset.v; showClub(true); return; }
  if(act==="medit"){ CL.mEdit=!CL.mEdit; if(CL.draft)CL.draft.mname=null; showClub(true); return; }
  if(act==="mrename"){ const nm=CL.draft&&CL.draft.mname!=null?CL.draft.mname:S.mgr&&S.mgr.name; if(renameManager(S,nm)){ CL.mEdit=false; CL.draft.mname=null; save(); } else infoBar(["監督名を入れてください"]); showClub(true); return; }
  if(act==="licav"){ (CL.draft||(CL.draft={})).av=+b.dataset.v; showClub(true); return; }
  if(act==="mav"){ if(setManagerAvatar(S,+b.dataset.v))save(); showClub(true); return; }   // 絵を選んでも編集は開いたまま(閉じるは下の ▲)
  if(act==="avopen"){ CL.avOpen=!CL.avOpen; showClub(true); return; }
  if(act==="license"){ const d=CL.draft||{}; if(registerManager(S,d.mname,d.birth,d.av|0)){ CL.draft=null; save(); } else CL.msg=["監督名を入れてください"]; showClub(true); return; }
  if(act==="ctown"||act==="ccolor"){ const c=CL.draft.c; if(act==="ctown")c.town=b.dataset.v; else{ c.color=b.dataset.v; c.emb=Object.assign({},c.emb,{ home:b.dataset.v }); } showClub(true); return; }   // 選んだ色はエンブレムの地の色にも(名前の色の言葉より優先)
  if(act==="emb"){ const c=CL.draft.c; c.emb=Object.assign({},c.emb,{ [b.dataset.k]:b.dataset.v }); showClub(true); return; }
  if(act==="embauto"){ const c=CL.draft.c; c.emb={}; CL.eeSel=0; showClub(true); return; }
  if(act==="ee"){ eeAct(b.dataset.op,b.dataset.v||""); showClub(true); return; }
  if(act==="offer"){ if(pickOffer(S,CL.W,+b.dataset.i)){ CL.msg=[S.cprof.name+" の監督に就任した。次はクラブ名とエンブレムを決める"]; save(); } showClub(true); return; }
  if(act==="cedit"){ CL.clubEdit=!CL.clubEdit; if(CL.clubEdit){ const c=S.club||{};
      (CL.draft||(CL.draft={})).c={ name:c.name||myTeam(S).name, short:c.short||"", town:c.town||TOWNS[0], color:c.color||myTeam(S).color, emb:Object.assign({},c.emblem||{}) }; }
    else if(CL.draft)CL.draft.c=null;
    showClub(true); return; }
  if(act==="csave"){ const c=CL.draft&&CL.draft.c;
    if(c&&signClub(S,{ name:c.name, short:c.short, town:c.town, color:c.color,
      emblem:Object.keys(c.emb).length?Object.assign(embDesign("azr",c.name,c.emb,c.color),{ text:undefined }):null })){ CL.draft.c=null; CL.clubEdit=false; save(); infoBar(["クラブの設定を保存した"]); }
    else infoBar(["クラブ名を入れてください"]); showClub(true); return; }
  if(act==="contract"){ const c=CL.draft&&CL.draft.c;
    if(c&&signClub(S,{ name:c.name, short:c.short, town:c.town, color:c.color,
      emblem:Object.keys(c.emb).length?Object.assign(embDesign("azr",c.name,c.emb,c.color),{ text:undefined }):null })){ CL.draft=null; save(); }
    else CL.msg=["クラブ名を入れてください"]; showClub(true); return; }
  if(act==="stad"&&b.dataset.v==="1"&&!b.dataset.ok){ const o=S.biz.offer; if(!o||S.money<o.cost)return; const sd=TUNING.biz.stad[o.lv-1];   // 大金を使う前に確認
    CL.confirm={ act:"stad", v:"1", cost:o.cost, title:"スタジアムを「"+sd.name+"」に", eff:"収容 "+(sd.cap/10000).toFixed(1)+"万人" }; showClub(true); return; }
  if(act==="stad"){ CL.confirm=null; const yes=b.dataset.v==="1", q=stadOfferQ(S);   // 答えた話を残す(トークと同じ。→docs/14 §14.197)
    const r=answerStadium(S,yes); if(r&&r.ok&&typeof paperNews==="function")paperNews(S,{ t:"stad", lv:S.biz.stad });   // 次の号の話題
    if(r){ CL.stadDone={ q, a:yes?"改修しよう":"今回は見送ろう", rx:secStadRx(S,!!r.ok), who:secOf(S).name };
      CL.msg=[r.ok?"スタジアムを改修した: 「"+stadOf(S).name+"」(収容 "+(stadOf(S).cap/10000).toFixed(1)+"万人)":"改修を見送った"].concat(r.tl||[]); }
    save(); showClub(true);
    if(r&&r.tl&&r.tl.length)setTimeout(()=>infoBar(r.tl),0); return; }
  if(act==="spopen"){ CL.spOpen=true; showClub(true); return; }
  if(act==="spsign"||act==="spkeep"){ CL.spOpen=false; }
  if(act==="spsign"||act==="spkeep"){ if(signSponsor(S,+b.dataset.i,act==="spkeep"))CL.msg=[S.biz.sp.name+" と契約した(ユニフォームの胸に "+S.biz.sp.name+")"]; save(); showClub(true); return; }
  if(act==="fac"&&!b.dataset.ok){ const k=b.dataset.v, c=facCost(S,k); if(c==null||S.money<c)return;   // 大金を使う前に確認(→docs/14 §14.210)
    CL.confirm={ act:"fac", v:k, cost:c, title:FAC_INFO[k].name+" を Lv"+(S.biz.fac[k]+1)+" に", eff:facEffTxt(k,S.biz.fac[k]+1) }; showClub(true); return; }
  if(act==="cfno"){ CL.confirm=null; showClub(true); return; }
  if(act==="fac"){ CL.confirm=null; const k=b.dataset.v; if(buildFac(S,k)){ CL.msg=[FAC_INFO[k].name+" を Lv"+S.biz.fac[k]+" にした("+facEffTxt(k,S.biz.fac[k])+")"];  if(typeof paperNews==="function")paperNews(S,{ t:"fac", k, lv:S.biz.fac[k] }); } save(); showClub(true); return; }
  if(act==="tagev"){ const ev=tagEventOf(S), i=+b.dataset.i;
    if(ev&&ev.ch[i]){ const id=S.g.tev.id, rx=tagEvRx(S,ev.k,i);   // 答えとリアクションを残す(→docs/14 §14.165)
      CL.tagDone={ id:rx&&rx.who==="pl"?id:null, q:tagEventText(S,ev), a:ev.ch[i][0], rx:rx?rx.text:"", who:rx&&rx.who==="pl"&&id?CARDS[id].no+" "+nameOf(CARDS[id]):secOf(S).name }; }
    const ln=answerTagEvent(S,i); CL.msg=ln; save(); showClub(true); setTimeout(()=>infoBar(ln),0); return; }
  if(act==="secev"){ const ei=S.sec.ev, ev=SEC_EVENTS[ei], i=+b.dataset.i;
    if(ev&&ev.ch[i])CL.secDone={ q:"「"+secEvQ(S,ev)+"」", a:ev.ch[i][0], rx:secEvRx(S,ei,i), who:secOf(S).name };
    const r=answerSecEvent(S,i); if(r){ CL.msg=[r.line].concat(r.up?[r.up]:[]); save(); } showClub(true); return; }
  if(act==="cupenter"){ enterCup(S,CL.fx.comp); save(); showClub(true); infoBar(["🏆 "+COMPS[CL.fx.comp].name+" にエントリーした。組み合わせが決まった"]); return; }
  if(act==="tagtip"){ infoBar(["🏷 "+b.dataset.n+" ― "+b.dataset.d+(b.dataset.l?"(あと "+b.dataset.l+")":"")]); return; }
  if(act==="taginfo"){ const t=teamTagsView(S).find(x=>x.id===b.dataset.v); if(t)infoBar(["🏷 "+t.name+" ― "+t.desc+(t.left?"(あと "+t.left+")":"")]); return; }
  if(act==="skipslot"){ const r=skipSlot(S,CL.W); if(r){ save(); showClub(true); infoBar(r); } return; }
  if(act==="go"){ CL.flow="prep"; CL.comm=null; CL.pick=[]; CL.chat=null;
    // コーチングを使い切ったか、一度視察まで進んでいれば、視察から再開する(→docs/61 §61.6)
    CL.scout=S.g.step!=="train"&&(S.g.scouted||!commLeft(S)); CL.strat=false; showClub(); return; }
  if(act==="home"){ CL.cabStep=null; CL.mu=false; CL.flow=null; CL.tab="home"; CL.strat=false; CL.scout=false; CL.oppSel=null; showClub(); return; }
  if(act==="strat"){
    if(commLeft(S)>0&&!CL.armPlay){ CL.armPlay=true; showClub(true); return; }   // 残りがあるときは2度押しで確かめる(→docs/14)
    CL.armPlay=false; CL.scout=true; CL.strat=false; CL.chat=null; CL.pick=[]; S.g.scouted=true; save(); showClub(); return;   // コミュニケーションのあとは視察(→docs/18)
  }
  if(act==="scoutback"){ CL.scout=false; CL.scoutRep=false; CL.oppSel=null; showClub(); return; }   // 視察 → 個別指導(→docs/33 §33.10)
  if(act==="mrep"){ CL.mrepOpen=true; showClub(true); return; }
  if(act==="mrepclose"){ CL.mrepOpen=false; showClub(true); return; }
  if(act==="trep"){ CL.trepOpen=true; showClub(true); return; }
  if(act==="trepclose"){ CL.trepOpen=false; showClub(true); return; }
  if(act==="scoutgo"){ CL.tc=null; CL.scoutRep=false; CL.scout=false; CL.strat=true; CL.mabOpen=false; CL.oppSel=null; showClub(); return; }
  if(act==="scoutback"){ CL.scout=false; CL.oppSel=null; showClub(); return; }
  if(act==="oppcard"){ CL.oppSel=b.dataset.id; showClub(true); return; }
  if(act==="bracket"){ CL.brView=b.dataset.v; showClub(true); return; }
  if(act==="brclose"){ CL.brView=null; showClub(true); return; }
  if(act==="oppview"){ CL.oppView=b.dataset.id; CL.oppSel=null; showClub(true); return; }
  if(act==="oppvclose"){ CL.oppView=null; CL.oppSel=null; showClub(true); return; }
  if(act==="oppclose"){ CL.oppSel=null; showClub(true); return; }
  if(act==="screp"){ CL.scoutRep=true; if(S.g&&!S.g.repRead){ S.g.repRead=true; save(); } showClub(true); return; }
  if(act==="screpclose"){ CL.scoutRep=false; showClub(true); return; }
  if(act==="stepto"){ const v=+b.dataset.v; if(v===2&&!commLeft(S))return; CL.scoutRep=false; CL.oppSel=null; CL.mabOpen=false; CL.htOpen=false; CL.strat=false; CL.scout=v===3; showClub(); return; }   // 段のタブで戻る(→docs/14 §14.227)
  if(act==="stratback"){ CL.strat=false; CL.scout=true; CL.mabOpen=false; CL.htOpen=false; showClub(); return; }
  if(act==="play"&&CL.flow==="prep"&&!CL.mu){ CL.mu=true; CL.tc=null; sndUi("ok"); setTimeout(()=>sndCrowdBurst(),420); showClub(true); return; }   // 試合前のマッチアップはディスプレイの中で(→docs/61 §61.9)
  if(act==="mugo"){ CL.mu=false; CL.strat=false; CL.scout=false; startFixture(true); return; }
  if(act==="muback"){ CL.mu=false; sndUi("tap"); showClub(true); return; }
  if(act==="play"){ CL.mu=false; CL.strat=false; CL.scout=false; CL.mabOpen=false; CL.htOpen=false; startFixture(); }
  else if(act==="decline"){ const nm=COMPS[CL.fx.comp].name; declineCup(S,CL.fx.comp); save(); showClub(true); infoBar([nm+" は棄権した。この大会の枠はフレンドリーマッチになる"]); }
  else if(act==="term"){ startNextTerm(S,CL.W); CL.msg=[]; save(); showClub(); }
  else if(act==="train"){ const i=+b.dataset.i; CL.trSel=CL.trSel===i?null:i; showClub(true); }   // 選ぶだけ。決定は下のボタン(→docs/14)
  else if(act==="trgo"&&CL.trSel!=null){
    const i=CL.trSel, o=trainOptions(S)[i]; CL.trSel=null;
    CL.msg=["練習: "+trainLabel(o)+"("+INT_LABEL[CL.int]+")"].concat(doTraining(S,i,CL.int));
    CL.comm="ind"; CL.pick=[]; save(); showClub();   // 個別指導は個人練習を開いた状態で(→docs/14 §14.194)
    infoBar(CL.msg.filter(x=>INFO_BAR_RE.test(x)));   // めったに出ない大事な知らせは、横から出るインフォバーで(→docs/14 §14.41)
  }
  else if(act==="int"){ CL.int=+b.dataset.i; if(CL.int===-1)CL.trSel=null; showClub(true); }
  else if(act==="rest"){ CL.msg=doRest(S); CL.comm="ind"; CL.pick=[]; CL.int=1; save(); showClub(); }
  else if(act==="cf"){ CL.cf=b.dataset.v; CL.sel=null; showClub(true); }
  else if(act==="cs"){ const o=["rar","no","tot"]; CL.cs=b.dataset.v==="next"?o[(o.indexOf(CL.cs||"rar")+1)%3]:b.dataset.v; showClub(true); }
  else if(act==="card"){ if(!b.dataset.id)return; const nx=b.dataset.id, nav=b.classList.contains("km-nav")||b.classList.contains("kn");
    CL.sel=!nav&&CL.sel===nx?null:nx; CL.kSwap=false; CL.kOut=null; CL.kFlip=false; if(nav)CL.kTo=".km-head"; showClub(true); }
  else if(act==="sqclose"){ CL.sqSel=null; showClub(true); }
  else if(act==="sqnav"){ if(b.dataset.id){ CL.sqSel=b.dataset.id; CL.kTo=".km-head"; showClub(true); } }
  else if(act==="kpopen"){ CL.kpOpen=true; showClub(true); }
  else if(act==="kpclose"){ CL.kpOpen=false; showClub(true); }
  else if(act==="kppick"){ const id=b.dataset.id; S.kp=id; CL.kpOpen=false; save(); showClub(true); if(rareOn(S,id))cutIn(CARDS[id],"H"); }
  else if(act==="sttoggle"){ CL.noStars=!CL.noStars; showClub(true); }
  else if(act==="lktoggle"){ CL.noLinks=!CL.noLinks; showClub(true); }
  else if(act==="tagsopen"){ CL.tagsOpen=true; showClub(true); }
  else if(act==="tagsclose"){ CL.tagsOpen=false; showClub(true); }
  else if(act==="ggopen"){ CL.ggOpen=true; showClub(true); }
  else if(act==="ggclose"){ CL.ggOpen=false; showClub(true); }
  else if(act==="kclose"){ CL.sel=null; CL.kSwap=false; CL.kOut=null; showClub(true); }
  else if(act==="storyyes"||act==="storyno"){ storyAnswer(S,act==="storyyes"); save(); showClub(true); }   // レジェンドの軌跡(→docs/50)
  else if(act==="storygo"){ storyMatchStart(); }
  else if(act==="rvmake"){ CL.rvCode=rvEncode(S); showClub(true); }   // RIVALS(→docs/49)
  else if(act==="rvcopy"){ const u=rvUrl(CL.rvCode||rvEncode(S)); try{ navigator.clipboard.writeText(u).then(()=>infoBar(["URL をコピーした"]),()=>infoBar(["コピーできなかった"])); }catch(e){ infoBar(["コピーできなかった"]); } }
  else if(act==="rvshare"){ try{ navigator.share({ title:"RIVALS", text:myTeam(S).name+" と対戦しよう", url:rvUrl(CL.rvCode||rvEncode(S)) }).catch(()=>{}); }catch(e){} }
  else if(act==="rvload"){ const R=rvDecode((CL.draft&&CL.draft.rvcode)||""); CL.rvIn=R.err?null:R; CL.rvErr=R.err||null; showClub(true); }
  else if(act==="rvx"){ CL.rvIn=null; CL.rvErr=null; if(CL.draft)CL.draft.rvcode=""; showClub(true); }
  else if(act==="rvgo"){ rvMatchStart(); }
  else if(act==="rvpast"){ const p=pastSelves(S).find(x=>x.term===+b.dataset.i); if(p){ CL.rvIn=p.R; CL.rvErr=null; } showClub(true); }   // 歴代の自分(→docs/59 §59.5)
  else if(act==="fragx"){ const key=fragExchange(S,b.dataset.id); if(key){ save(); infoBar(["🧩 フラグメント「"+FRAG_NAME[key.slice(0,key.indexOf(":"))]+" "+fragLabel(key)+"」を手に入れた"]); } showClub(true); }   // →docs/48
  else if(act==="fragall"){ const L=fragExchangeAll(S); if(L.length){ save(); const c={}; L.forEach(k=>c[k]=(c[k]||0)+1);
      infoBar(["🧩 フラグメントを "+L.length+"個 手に入れた"].concat(Object.keys(c).slice(0,4).map(k=>FRAG_NAME[k.slice(0,k.indexOf(":"))]+" "+fragLabel(k)+(c[k]>1?" ×"+c[k]:"")))); } showClub(true); }
  else if(act==="frag"){ fragToggle(S,b.dataset.v); save(); showClub(true); }
  else if(act==="fragopen"){ CL.fragOpen=!CL.fragOpen; showClub(true); }
  else if(act==="kswap"){ CL.kSwap=!CL.kSwap; CL.kOut=null; if(CL.kSwap)CL.kTo=".km-swap"; showClub(true); }
  else if(act==="koutnav"){ const q=S.sq, i=q.indexOf(CL.kOut); CL.kOut=q[(i+(+b.dataset.d)+q.length)%q.length]; CL.kFlip2=false; CL.kTo=".km-cmp"; showClub(true); }
  else if(act==="kout"){ CL.kOut=b.dataset.id; CL.kFlip2=false; CL.kTo=".km-cmp"; showClub(true); }
  else if(act==="swap"&&CL.sel){
    const out=b.dataset.id, inn=CL.sel;
    if(swapSquad(S,out,inn)){ if(typeof paperNews==="function")paperNews(S,{ t:"join", id:inn });   // 次の号の話題 CL.msg=["登録: "+cname(out)+" → "+cname(inn)+"(次の試合から使える)"].concat(S.joinLines||[]); CL.sel=null; CL.kSwap=false; CL.kOut=null; save();
      // 通知バーで「〇〇 がチームに参加しました」(加わった選手のタグの知らせが続く。→docs/14 §14.126)
      { const jl=[nameOf(CARDS[inn])+" がチームに参加しました"].concat(S.joinLines||[]); setTimeout(()=>infoBar(jl),0); } S.joinLines=null; }
    showClub(true);
  }
  else if(act==="sqpick")sqPick(b.dataset.id);
  else if(act==="sqform"){ formAuto(S,b.dataset.v); CL.sqSel=null; save(); showClub(true); }
  else if(act==="sqauto"){ autoSquad(S); CL.sqSel=null; CL.msg=[]; save(); showClub(true); sndUi("ok"); }
  else if(act==="sqrole"){ const k=b.dataset.v; CL.sqSel=null; CL.roleMsg=null; let ib=null;
    if(CL.roleSel===k){ if(S.roles[k])ib=setRole(S,k,null); CL.roleSel=null; save(); }   // もう一度押すと解く
    else{ CL.roleSel=k; ib=["👆 "+ROLE_LABEL[k]+" にする選手をピッチでタップ(もう一度 "+ROLE_LABEL[k]+" を押すと"+(k==="cap"?"任命を解く":"自動に戻す")+")"]; }
    setTimeout(()=>infoBar(ib),0);
    showClub(true); }
  else if(act==="sqkp"){ const id=b.dataset.id; S.kp=id; save(); showClub(true);
    if(rareOn(S,id))cutIn(CARDS[id],"H");   // レアKP が発動する選手を KP にした(→docs/11)
  }
  else if(act==="comm"){ CL.comm=b.dataset.v; CL.pick=[]; showClub(true); }
  else if(act==="ind"&&CL.pick.length===1){
    const id=CL.pick[0], ready=indReady(S,id), said=ready?b.textContent:mgrSay(S,"ind",0,id), r=doIndTrain(S,id,b.dataset.k);
    chatResult("ind",[id],said,r,reactOf(S,id,"ind",ready?r.res:hashStr("ri:"+S.term+":"+S.played+":"+id)%2));
    save(); showClub(true);
  }
  else if(act==="talk"&&CL.pick.length===1){
    const id=CL.pick[0], said=mgrSay(S,"talk",0,id), r=doTalk(S,id); chatResult("talk",[id],said,r,reactOf(S,id,"talk",0));
    save(); showClub(true);
  }
  else if(act==="consult"&&CL.pick.length===1){   // 相談(→docs/39 C)
    const id=CL.pick[0], said=b.textContent, r=doConsult(S,id,+b.dataset.i); chatResult("talk",[id],said,r,reactOf(S,id,"talk",r.res));
    save(); showClub(true);
  }
  else if(act==="pick"){
    const id=b.dataset.id, max=COMM_UI[CL.comm]?COMM_UI[CL.comm].n:1, i=CL.pick.indexOf(id);
    if(i>=0)CL.pick.splice(i,1); else{ if(CL.pick.length>=max)CL.pick.shift(); CL.pick.push(id); }
    showClub(true);
  }
  else if(act==="lounge"&&CL.pick.length===2){
    const who=CL.pick.slice(), said=mgrSay(S,"lounge",+b.dataset.i,who[0]), r=doLounge(S,who[0],who[1],+b.dataset.i);
    chatResult("lounge",who,said,r,r.res>=0?reactOf(S,who[0],"lounge",r.res):"");
    save(); showClub(true);
  }
  else if(act==="meet"&&CL.pick.length===1){
    const who=CL.pick.slice(), ready=spReady(S,who[0]), said=ready?b.textContent:mgrSay(S,"meet",0,who[0]), r=doMeeting(S,who[0],+b.dataset.i);
    chatResult("meet",who,said,r,r.res>=0?reactOf(S,who[0],"meet",r.res):"");
    save(); showClub(true);
  }
  else if(act==="reset"){
    if(!CL.armReset){ CL.armReset=true; showClub(true); return; }
    CL.armReset=false; clearCareer(CL.store); CL.msg=[];
    CL.S=newCareer(Date.now()&0x7fffffff); CL.W=worldOf(CL.S);
    persist(CL.S); showClub();
  }
}

/** 監督室の <select>(フォーメーションのプルダウンなど)。data-chg に名前 */
function onClubChange(e){
  const t=e.target; if(!t||!t.dataset||!t.dataset.chg)return;
  if(t.dataset.chg==="sqform"){ formAuto(CL.S,t.value); CL.sqSel=null; persist(CL.S); showClub(true); }
}
