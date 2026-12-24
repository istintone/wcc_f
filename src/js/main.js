/* =========================================================================
   wcc_f — 進行。エンジンを1ステップずつ解き、解けたイベントを順に再生する。
   再生速度を変えても、止めても、結果は変わらない(描画は読むだけ)。
   ========================================================================= */

const G={ M:null, seed:1, playing:false, speed:1, queue:[], cur:null, curT:0, hold:0,
  flash:false, last:0, stopAt:0, onOv:null, ins:{}, info:null, kpMode:false,
  rec:[], replay:null };                     // rec … 得点に向かうボールの動き(リプレイ用)
const $=id=>document.getElementById(id);
const SPEEDS=[1,2,4];

/**
 * 試合を始める。クラブハウスからは両クラブの定義と大会の条件が渡る。
 * 何も渡さなければ、その場かぎりの練習試合(検証用の ?quick=1)。
 */
function newMatch(homeDef,awayDef,seed,opts,meta){
  if(typeof bgmPlay==="function"&&(!meta||meta.career||meta.tut||meta.lm||meta.rv||meta.story))bgmPlay("match");   // 試合の BGM(クラブハウスの下に作る見本の試合では鳴らさない)
  if(typeof htBoardClear==="function")htBoardClear();   // 前の試合のハーフタイムの層が残らないように
  G.seed=seed>>>0;
  G.meta=meta||{ title:"KICK OFF", career:false };
  { const h=TUNING.volt.heat; if(!opts||!opts.heat)opts=Object.assign({},opts,{ heat:G.meta.lm||G.meta.story?h.story:G.meta.rv?h.rival:h.FR }); }   // 試合の熱さ(→docs/78)
  G.M=createMatch(homeDef||makeTeamDef("azr",false),awayDef||makeTeamDef("ros",true),G.seed,opts);
  G.queue=[]; G.cur=null; G.hold=0; G.playing=false; G.rec=[]; endReplay();
  G.ins={}; G.kpMode=false; G.cutDone=false; G.ko=null; G.koHalf=false; G.koGoal=false; RV.koWait=false; G.calls={ cd:{}, rn:0, cut:false };
  G.volt=newVolt(G.M,G.M.volt.heat);            // 会場の熱(→docs/78)。見せる側の値
  viewKickoff();                                // 並び・ボール・カメラ・演出をキックオフのときに(→docs/29 §29.6)
  BD.pendingIn.clear(); BD.kp=null; BD.goals.clear(); BD.sent=[];
  const M=G.M;
  $("hudH").textContent=M.home.short; $("hudA").textContent=M.away.short;
  $("hudHc").innerHTML=emblemSvg(M.home,22); $("hudAc").innerHTML=emblemSvg(M.away,22);
  // 大会名と回戦は英字で2行(→docs/14 §14.163)
  const en=(G.meta.career||G.meta.rv||G.meta.story)&&G.meta.en?G.meta.en:{ name:"FRIENDLY", round:"" };
  $("hudComp").innerHTML='<b>'+en.name+'</b>'+(en.round?'<i>'+en.round+'</i>':'');
  setHud(0,0,"0'");
  G.tk=[];
  say(teamNameOf(M.home)+" vs "+teamNameOf(M.away));
  hideInfo();
  buildBoard(M);
  updateCtl();
  overlay("KICK OFF",'<small class="en">'+(G.meta.en?G.meta.en.name+(G.meta.en.round?" ・ "+G.meta.en.round:""):G.meta.title)+'</small>'+
    (G.M.opts.agg?'<small>第1試合 '+G.M.opts.agg[0]+' - '+G.M.opts.agg[1]+'</small>':'')+(G.M.opts.ko?'<small class="ko">KNOCK OUT MATCH</small>':''),   // 勝ち抜き戦(→docs/14 §14.158)
    TUNING.play.capKick,()=>setPlaying(true));
}

/* ---- 表示まわり ---- */
function setHud(hg,ag,clock){
  $("hudScore").textContent=hg+" - "+ag;
  $("hudClock").textContent=clock;
}
/* ---- 実況の帯(→docs/14 §14.22): 直近の3行を出す(古い行ほど薄く)。チームの略称はチームの色の札、監督の指示は目立つ色 ---- */
const TICKER_N=3;
const escT=s=>String(s).replace(/[&<>"]/g,ch=>({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[ch]));
/** 地の色に乗せる字の色(明るい色なら黒) */
function inkOn(hex){
  const m=/^#?([0-9a-f]{6})$/i.exec(hex||""); if(!m)return "#fff";
  const n=parseInt(m[1],16), y=((n>>16)&255)*0.299+((n>>8)&255)*0.587+(n&255)*0.114;
  return y>150?"#111":"#fff";
}
function tickHtml(text){
  let h=escT(text);
  if(G.M)for(const T of [G.M.home,G.M.away]){
    const k="["+escT(T.short)+"]"; if(!h.includes(k))continue;
    const col=typeof teamColor==="function"?teamColor(T):(T.color||"#888");
    h=h.split(k).join('<b class="tk-tm" style="background:'+col+';color:'+inkOn(col)+'">'+escT(T.short)+'</b>');
  }
  return h.replace("⚽ GOAL! ",'<b class="tk-goal">GOAL</b>').replace(/^監督「/,'<b class="tk-boss">監督</b>「');
}
/** kind … "boss"(監督の指示)/ "hint"(操作の手引き)/ なし(実況) */
function say(text,goal,kind){
  const t=$("ticker"); if(!t)return;
  G.tk=G.tk||[];
  G.tk.push('<p class="'+(goal?"goal":"")+(kind?" "+kind:"")+'">'+tickHtml(String(text).replace(/！、/g,"！ "))+'</p>');
  if(G.tk.length>TICKER_N)G.tk.splice(0,G.tk.length-TICKER_N);
  t.innerHTML='<div class="tk">'+G.tk.join("")+'</div>';
  t.classList.toggle("goal",!!goal);
}
/* ---- 監督の声(→docs/14 §14.22): 自分の操作は、監督がピッチに叫ぶせりふで実況の帯に出す。言い回しは数通りから選ぶ ---- */
const BOSS_SAY={
  shoot:["シュートしろ！！","撃て！ 狙っていけ！","どんどん打っていけ！"],
  shootCancel:["シュートは待て！","無理に打つな、つなげ！"],
  center:["中央から崩せ！","真ん中を突破しろ！"], centerOff:["中央突破はもういい！"],
  left:["左サイドを使え！","左から攻めろ！"], leftOff:["左はもういい！"],
  right:["右サイドを使え！","右から攻めろ！"], rightOff:["右はもういい！"],
  both:["両サイドを使え！","幅を使って揺さぶれ！"],
  counter:["カウンターを狙え！","奪ったら一気に行け！"], counterOff:["カウンターはやめだ、落ち着け！"],
  press:["前から追い込め！","プレスをかけろ！"], pressOff:["プレスを緩めろ！"],
  keeper:["キーパーは上がれ！","GK、ラインを押し上げろ！"], keeperOff:["キーパーは下がれ！"],
  kp:["頼んだぞ、%！","%、お前が軸だ！","%、見せてやれ！"],
  sub:["交代だ！ 準備しろ！","次のプレーで代えるぞ！"]
};
function bossSay(key,name,extra){
  const a=BOSS_SAY[key]; if(!a)return;
  const line=a[Math.floor(Math.random()*a.length)].replace("%",name||"");   // 見た目だけの揺らぎ(試合の乱数は使わない)
  say("監督「"+line+"」"+(extra||""),false,"boss");
}
/** 発動中の指示を、ピッチの左上に札で出し入れする(十字のボタンは字を出さないので。→docs/14 §14.100) */
function updateInsTags(){
  const box=$("insTags"); if(!box)return;
  const I=Object.assign({},G.ins||{},{ shoot:$("btnShoot").classList.contains("armed") }), side=I.left&&I.right?"両サイド攻撃":I.left?"左サイド攻撃":I.right?"右サイド攻撃":"";   // SHOOT はボタンの光り方に合わせる
  // KP は映像の下の白い帯に両チームぶん出す(→docs/14 §14.156)
  for(const el of box.children){ const k=el.dataset.k, on=k==="side"?!!side:!!I[k];
    if(k==="side"&&side)el.textContent=side;
    el.classList.toggle("on",on); }
}
function updateCtl(){
  if(G.M&&$("btnShoot"))$("btnShoot").classList.toggle("armed",G.M.home.shootOrder>0);
  $("btnSpeed").textContent="×"+G.speed;
  $("subInfo").textContent="交代 "+(G.M.home.subs+BD.pendingIn.size)+"/"+TUNING.squad.subMax;
  $("btnKp").classList.toggle("on",G.kpMode);
  $("board").classList.toggle("kpmode",G.kpMode);
  for(const [id,k] of INS_BTN)$(id).classList.toggle("on",!!G.ins[k]);
  updateInsTags();
  updateStyleBar();
}
/**
 * いま有効な KP を両チームぶん、映像の下の白い帯に出す(→docs/14 §14.156)。
 * 左 = 自チーム、右 = 相手。同じ意匠(黒い帯に金の KP)で、切れ目は平行なスラッシュで向かい合う
 */
function kpLabel(T,pendingKp){
  const id=pendingKp||T.kp, c=id?CARDS[id]:null, st=c?styleOfCard(c):null;
  if(!st)return { key:"none", html:'<b class="kbg">KP</b><span class="nm none">なし</span>' };
  const rank=pendingKp?styleRank(T,st,ssOfP(playerOf(T,id))):T.rank||styleRank(T,st,ssOfP(playerOf(T,id)));
  return { key:id, html:'<b class="kbg">KP</b><span class="nm">'+nameOf(c)+'</span><small>'+st.name+'</small><b class="rk rk'+rank+'">'+rank+'</b>' };
}
/** KP が替わったときだけ、帯を滑り込ませる(自チームは左から、相手は右から) */
function setKpLabel(el,o,dir){
  if(el.dataset.key===o.key){ el.innerHTML=o.html; return; }
  el.dataset.key=o.key; el.innerHTML=o.html;
  el.classList.remove("in"+dir); void el.offsetWidth; el.classList.add("in"+dir);
}
function updateStyleBar(){
  setKpLabel($("styH"),kpLabel(G.M.home,BD.kp),"L");
  setKpLabel($("styA"),kpLabel(G.M.away,null),"R");
  updateInsTags();
}
function setPlaying(v){ G.playing=v; updateCtl(); if(v){ sndCrowd(true); wakeLock(true); } }
/** 試合が始まってから終わるまで画面を消さない(止めて考えている間も)。対応していない端末では何もしない */
const WL={ s:null, want:false };
function wakeLock(on){
  WL.want=on;
  try{
    if(on&&!WL.s&&navigator.wakeLock)navigator.wakeLock.request("screen").then(s=>{
      if(!WL.want){ s.release().catch(()=>{}); return; }
      WL.s=s; s.addEventListener("release",()=>{ if(WL.s===s)WL.s=null; });
    }).catch(()=>{});
    else if(!on&&WL.s){ const s=WL.s; WL.s=null; s.release().catch(()=>{}); }
  }catch(e){}
}
/**
 * 試合の区切りの字幕(→docs/07 §7.11)。モニターの上に中継の字幕として出し、ms ミリ秒で自動で消えて fn を呼ぶ(本家と同じく強制で進む)。
 * 出ているあいだ試合は止まる。盤面のカードは触れる
 */
function overlay(title,body,ms,fn){
  const c=$("cap"); clearTimeout(G.capOffT);
  // ms>0 の字幕には残り時間のバー(ハーフタイムの指示を読んでいる間に時間が切れても分かるように →docs/14)
  c.innerHTML='<b>'+title+'</b>'+(body?'<div>'+body+'</div>':'')+(ms>0?'<i class="cap-bar"><u></u></i>':'');
  c.className="on"; G.onOv=fn; G.capT=ms; G.capT0=ms;
}
const capOn=()=>$("cap").classList.contains("on");
/**
 * 指示の効きを2段で(→docs/14 §14.33)。上段 = 上がる能力(青)、下段 = 下がる能力(赤)。
 * 矢印の数は1軸あたりの効きの強さ(エンジンと同じ: 上がる = k、下がる = k × downR)で 1〜3 本
 */
const htArrows=v=>v>=0.9?3:v>=0.55?2:1;
function htAxHtml(h){
  const X=TUNING.ht, ax=t=>t.split("").map(a=>AXIS_ABBR[a]).join(" ");
  return '<span class="hx"><span class="hx-up">'+(h.up?ax(h.up)+' <b>'+"↑".repeat(htArrows(h.k))+'</b>':'—')+'</span>'+
    '<span class="hx-dn">'+(h.down?ax(h.down)+' <b>'+"↓".repeat(htArrows(h.k*X.downR))+'</b>':h.stam?'EXHAUST <b>↑</b>':h.pos?h.pos.join("・")+' だけに効く':'下がる能力なし')+'</span></span>';
}
/* ---- ハーフタイムの戦術ボード(→docs/14 §14.229・docs/65 §65.24) ----
 * モニター: 表がスタッツ、裏が指示の3つのボタンのパネル(→halftime.js)。選ぶと効き目を盤面に重ねて見せ、ハーフタイムが終わるまで選び直せる。
 * 終わると(「後半へ」か時間切れ)、選んだ指示がエンジンに渡る */
const HTB={ set:[], sel:null, lay:null, t:[] };
/** 能力ごとに効く位置(役割か束ね) */
const HT_AX_GRP={ O:["FW","OMF"], D:["DF","DMF"], R:["MF"], C:["DMF","CMF","SMF"], S:["WG","SB","SMF"], P:["CF","CB"] };
function htStatsHtml(M,set){
  const nm=id=>{ for(const T of [M.home,M.away])for(const p of T.players.concat(T.out||[]))if(p.id===id)return nameOf(p.c); const c=CARDS[id]; return c?nameOf(c):"?"; };
  const tl=M.events.filter(e=>e.half===1&&((e.type==="shot"&&e.res==="goal")||(e.type==="foul"&&e.card)))
    .map(e=>({ s:e.side, m:e.min, c:e.type==="foul", y:e.type==="foul"&&e.card==="y", mk:e.type==="shot"?'<i class="gb">⚽</i>':'<i class="'+(e.card==="y"?"yc":"rc")+'"></i>', n:nm(e.by) }));
  const col=sd=>hfEvents(tl.filter(x=>x.s===sd)).map(x=>'<li><em>'+x.m+"'</em>"+x.mk+'<span>'+x.n+'</span></li>').join("")||'<li class="no">―</li>';
  const tm=(e,n)=>'<div class="hs-tm"><i class="em">'+$(e).innerHTML+'</i><small>'+$(n).textContent+'</small></div>';
  return hfHtml('<div class="hs-w">'+tm("hudHc","hudH")+'<div class="hs-c"><h5>STATS</h5>'+resStatsHtml(M)+
    '<div class="hs-ev"><ul>'+col("H")+'</ul><ul class="a">'+col("A")+'</ul></div></div>'+tm("hudAc","hudA")+'</div>',set);
}
const htAbbr=t=>t.split("").map(a=>AXIS_ABBR[a]).join(" ");
/** 盤面に重ねる層。h が無ければ札と得点の印だけ。h があれば、効く選手を光らせ、能力ごとに矢印や線を描く */
function htDraw(h){
  const board=$("board"), R=board.getBoundingClientRect(); board.querySelectorAll(".ht-ly,.ht-band").forEach(e=>e.remove());
  board.classList.toggle("ht-on",!!h);
  const pl=G.M.home.players.filter(p=>BD.map.get(p.id)).map(p=>{ const el=BD.map.get(p.id), r=el.getBoundingClientRect(), role=p.role||(p.gk?"GK":"CMF");
    return { p, el, role, grp:GROUP_OF[role]||role, x:r.left-R.left+r.width/2, y:r.top-R.top, b:r.bottom-R.top, l:r.left-R.left, w:r.width }; });
  const inG=(q,list)=>list.includes(q.role)||list.includes(q.grp);
  const all=h&&(h.up||"").length>=5, field=pl.filter(q=>q.grp!=="GK"), pos=h&&h.pos?field.filter(q=>h.pos.includes(q.grp)):field;
  const hot=new Set();
  if(h)for(const a of (h.up||""))for(const q of pos)if(all||inG(q,HT_AX_GRP[a]))hot.add(q);
  pl.forEach(q=>{ q.el.classList.toggle("ht-hot",!!h&&hot.has(q)); q.el.classList.toggle("ht-dim",!!h&&!hot.has(q)); });
  const W=R.width, red="#ff2e4d", wh="rgba(255,255,255,.92)", g=[];
  const arrow=(x,y,d)=>'<path d="M'+x+' '+y+' q 7 '+(-18*d)+' 0 '+(-36*d)+'" class="'+(d>0?"ar":"ar dn")+'" marker-end="url(#htAh'+(d>0?'':'D')+')"/>';
  const chip=(x,y,t,dn)=>'<g class="chip'+(dn?' dn':'')+'"><rect x="'+(x-17)+'" y="'+(y-10)+'" width="34" height="18" rx="2"/><text x="'+x+'" y="'+(y+4)+'">'+t+'</text></g>';
  const cen=L=>L.length?{ x:L.reduce((a,q)=>a+q.x,0)/L.length, y:L.reduce((a,q)=>a+q.y,0)/L.length }:{ x:W/2, y:R.height/2 };
  if(h&&!all){
    for(const a of h.up||""){ const L=pos.filter(q=>inG(q,HT_AX_GRP[a]));
      if(a==="O")L.forEach(q=>g.push(arrow(q.x,q.y-4,1)));
      else if(a==="D"&&L.length){ const y=Math.min(...L.map(q=>q.y))-8; g.push('<line x1="12" y1="'+y+'" x2="'+(W-12)+'" y2="'+y+'" class="ln"/>'+'<text x="'+(W/2)+'" y="'+(y-6)+'" class="lt">DEF ↑</text>'); }
      else if(a==="R"&&L.length>1){ const s=L.slice().sort((p,q)=>p.x-q.x); g.push('<polygon points="'+s.map(q=>q.x+","+(q.y+q.b)/2).join(" ")+'" class="tri"/>'); }
      else if(a==="C")L.forEach(q=>g.push('<ellipse cx="'+q.x+'" cy="'+(q.y+q.b)/2+'" rx="'+(q.w*.72)+'" ry="'+((q.b-q.y)*.66)+'" class="ring"/>'));
      else if(a==="S")L.forEach(q=>g.push('<path d="M'+(q.l-5)+' '+(q.b-6)+' l0 -20 M'+(q.l-10)+' '+(q.b-2)+' l0 -14" class="spd"/>'));
      else { const c=cen(L); g.push(chip(c.x,c.y-14,AXIS_ABBR[a]+"↑")); } }
    for(const a of h.down||""){ const L=field.filter(q=>inG(q,HT_AX_GRP[a]));
      if(a==="D"&&L.length){ const y=Math.min(...L.map(q=>q.y))-8; g.push('<line x1="12" y1="'+y+'" x2="'+(W-12)+'" y2="'+y+'" class="ln dn"/>'+'<text x="'+(W/2)+'" y="'+(y-6)+'" class="lt">DEF ↓</text>'); }
      else { const c=cen(L); g.push(chip(c.x,c.y+8,AXIS_ABBR[a]+"↓",true)); } } }
  if(all){ const c=cen(field); g.push(chip(c.x-22,c.y,"ALL↑")); if(h.stam)g.push('<g class="chip dn wide"><rect x="'+(c.x+2)+'" y="'+(c.y-10)+'" width="72" height="18" rx="2"/><text x="'+(c.x+38)+'" y="'+(c.y+4)+'">EXHAUST↑</text></g>'); }
  for(const q of pl)if(q.p.st&&q.p.st.goals)g.push('<g class="gl"><circle cx="'+(q.l+q.w-2)+'" cy="'+(q.y+2)+'" r="7"/><text x="'+(q.l+q.w-2)+'" y="'+(q.y+5.5)+'">⚽</text></g>');
  board.insertAdjacentHTML("beforeend",'<svg class="ht-ly" width="'+W+'" height="'+R.height+'"><defs>'+
    '<marker id="htAh" markerWidth="6" markerHeight="6" refX="3.5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="'+red+'"/></marker>'+
    '<marker id="htAhD" markerWidth="6" markerHeight="6" refX="3.5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="'+wh+'"/></marker></defs>'+g.join("")+'</svg>'+
    '<div class="ht-band"><b>HALF TIME</b><span>TACTICS</span></div>');
}
/** ハーフタイムが終わった(字幕が閉じた)。選んだ指示をエンジンへ。選んだ指示は盤面の札の続きに残ってから消える。
 *  盤面がキックオフのときと同じ姿に戻ってから後半を始める(効果を残したまま後半に入らない。→docs/14 §14.229) */
function htFinish(){
  const h=HTB.sel!=null?HTB.set[HTB.sel]:null, K=TUNING.ht, keep=h?K.keepMs:300;
  if(h){ orderMatch(G.M,"H",{ type:"htPlan", up:h.up, down:h.down, k:h.k, stam:h.stam, pos:h.pos, name:h.name }); say("監督「"+h.name+"！」",false,"boss");
    const band=$("board").querySelector(".ht-band"); if(band)band.insertAdjacentHTML("beforeend","<em>"+h.name+"</em>"); }
  document.body.classList.remove("ht-board");   // 操作の台が左右から戻る
  HTB.t.push(setTimeout(()=>$("board").classList.add("ht-fade"),keep));
  HTB.t.push(setTimeout(()=>{ htBoardClear(); setPlaying(true); },keep+400));
}
/** 層・光・「後半へ」を片づける */
function htBoardClear(){
  HTB.t.forEach(clearTimeout); HTB.t=[];
  if(HTB.lay){ HTB.lay.remove(); HTB.lay=null; } document.body.classList.remove("ht-board");
  const b=$("board"); if(!b)return; b.classList.remove("ht-on","ht-open","ht-fade"); b.querySelectorAll(".ht-ly,.ht-band").forEach(e=>e.remove());
  b.querySelectorAll(".cd.ht-hot,.cd.ht-dim").forEach(e=>e.classList.remove("ht-hot","ht-dim"));
}

function closeOverlay(){
  // 閉じるときは、上下の赤い線が中央へ寄って1本の光の線になり、横に縮んで消える(テレビが切れるように。→docs/14 §14.160)。
  // 試合は裏ですぐ再開する(待ち時間は増えない)
  const c=$("cap"); G.capT=0; clearTimeout(G.capOffT);
  if(c.classList.contains("on")){ c.classList.remove("on"); c.classList.add("off");
    G.capOffT=setTimeout(()=>{ if(c.classList.contains("off"))c.className=""; },TUNING.play.capOff); }
  else c.className="";
  const fn=G.onOv; G.onOv=null;
  if(fn)fn();
}
function onSubQueued(){ updateCtl(); bossSay("sub"); }
/** KP を替える。エンジンには次のステップで渡り、それまでは盤面に仮の印を出す */
function pickKp(id){
  if(G.M.over||!G.M.home.players.some(p=>p.id===id))return;
  orderMatch(G.M,"H",{ type:"kp", id });
  BD.kp=id; G.kpMode=false;
  const st=styleOfCard(CARDS[id]);
  bossSay("kp",nm(id),st?"  KP ▶ "+st.name:"");
  syncBoard(G.M); updateCtl();
}
/** 盤面のカードをタップしたとき。KP ボタンを押したあとなら KP に。詳細は長押し(→board.js) */
function tapCard(id){ if(G.kpMode)pickKp(id); else if(G.info===id)hideInfo(); else if(G.info)showInfo(id); else say("長押しで選手の情報 ・ KP ボタン → タップで KP",false,"hint"); }
/** 十字の戦術ボタン + キーパー(→docs/04 §4.9b)。どれも同時に点けられ、もう一度押すと消える */
const INS_BTN=[["btnCenter","center"],["btnLeft","left"],["btnRight","right"],["btnCounter","counter"],["btnPress","press"],["btnKeeper","keeper"]];
function toggleIns(key){
  if(!G.M||G.M.over)return;
  G.ins[key]=!G.ins[key];
  orderMatch(G.M,"H",Object.assign({ type:"ins" },{ [key]:G.ins[key] }));
  bossSay(G.ins[key]?(G.ins.left&&G.ins.right&&(key==="left"||key==="right")?"both":key):key+"Off");
  updateCtl();
}

/* ---- 選手の帯(札の長押しで開く。→docs/67) ---- */
const infoPl=id=>G.M.home.players.find(q=>q.id===id)||null;
const infoBars=s=>'<span class="'+(s<TUNING.stam.tiredAt?"lo":s<0.6?"md":"")+'">'+Array.from({ length:10 },(_,i)=>'<i'+(i<Math.round(s*10)?' class="on"':'')+'></i>').join("")+'</span><b>'+Math.round(s*100)+'<u>%</u></b>';
function showInfo(id){
  const M=G.M, p=infoPl(id);
  // 育成を反映したカード(盤面の選手か控え)を見せる。無ければ元のカード
  const c=(p&&p.c)||M.home.bench.find(b=>b.id===id)||CARDS[id]; if(!c)return;
  const sk=c.skill?SKILLS[c.skill]:null, st=styleOfCard(c), art=artSrc(c,"play"), top=STATS.slice().sort((a,b)=>c[b]-c[a]).slice(0,2), kp=(BD.kp||M.home.kp)===id;
  const lg=(s,n)=>[...s].length>n?' lg':'', apt=p?Math.round(p.apt*100):100;
  $("info").innerHTML='<i class="pi-bg">'+emblemSvg(M.home,220)+'</i>'+(art?'<img class="pi-art" src="'+art+'" alt="">':'')+
    '<div class="pi-h"><b class="no">'+c.no+'</b><b class="nm'+lg(nameOf(c),7)+'">'+nameOf(c)+'</b>'+(p&&p.yc?'<i class="yc"></i>':'')+(p&&p.inj?'<i class="ij">✚</i>':'')+
      (apt<100?'<small class="ap">APT '+apt+'%</small>':'')+'<span class="ro '+(p?c.pos.toLowerCase():'')+'">'+(p?p.role:'SUB')+'</span></div>'+
    '<div class="pi-m"><small>STAMINA</small>'+infoBars(p?p.stam:1)+'</div>'+
    '<div class="pi-s">'+STATS.map(k=>'<div'+(top.includes(k)?' class="t"':'')+'><small>'+STAT_LABEL[k]+'</small><b>'+Math.round(c[k])+'</b></div>').join("")+'</div>'+
    '<div class="pi-f">'+(st?'<div class="kp'+(kp?' now':'')+'"><i>KP</i><b class="'+lg(st.name,9)+'">'+st.name+'</b><em>'+styleRank(M.home,st,ssOfP({ c }))+'</em></div>':'')+(sk?'<div><i>SKILL</i><b class="'+lg(sk.label,8)+'">'+sk.label+'</b></div>':'')+'</div>';
  G.info=id; $("info").classList.add("on"); infoPlace();
}
/** 選んだ札のすぐ下に。操作盤に掛かるなら札の上に */
function infoPlace(){
  const el=document.querySelector('#deck .cd[data-id="'+G.info+'"]')||BD.map.get(G.info); if(!el)return;
  document.querySelectorAll("#deck .cd.pion").forEach(e=>e.classList.remove("pion")); el.classList.add("pion");
  const D=$("deck").getBoundingClientRect(), r=el.getBoundingClientRect(), h=$("info").offsetHeight, max=document.querySelector("#pad .cross").getBoundingClientRect().top-36-D.top-h;
  const dn=r.bottom-D.top+9, up=r.top-D.top-h-16; $("info").style.top=Math.max(4,dn<=max||up<4?Math.min(dn,D.height-h-4):up)+"px";
}
/** 開いている間、体力を動かす。選手がいなくなったら閉じる(→board.js の syncBoard) */
function infoLive(){
  if(!G.info)return; const p=infoPl(G.info), m=document.querySelector("#info .pi-m"); if(!p){ if(!G.M.home.bench.some(b=>b.id===G.info))hideInfo(); return; }
  if(m)m.innerHTML='<small>STAMINA</small>'+infoBars(p.stam);
  const k=document.querySelector("#info .kp"); if(k)k.classList.toggle("now",(BD.kp||G.M.home.kp)===G.info);
}
function hideInfo(){ $("info").classList.remove("on"); G.info=null; document.querySelectorAll("#deck .cd.pion").forEach(e=>e.classList.remove("pion")); }

const nm=id=>{ const c=CARDS[id]; return c?nameOf(c):""; };
const tag=ev=>"["+teamOf(G.M,ev.side).short+"] ";
/* ---- 実況の言葉(→docs/52): 効いたプレーは、表(calls.js)の文で描く ----
 * そのプレーの役(誰が何をしたか)を拾い、仲間のタグ → 型のコンビ → レアKP → 特性 → スタイル → スキル の順に、当てはまる文を探す。
 * 特性・コンビはそのプレーが成功しただけで、スキル・スタイル・レアKP は試合のエンジンが「効いた」と印を付けたときだけ */
function callRoles(ev){
  const C=TUNING.calls, o=[], R=(tag,id)=>{ if(id)o.push([tag,id]); };
  const deep=ev.ok&&ev.dest&&ev.from&&ev.dest[0]>=C.deepH&&ev.dest[0]-ev.from[0]>=C.deepGain;
  const gkOf=(side,id)=>{ const p=playerOf(teamOf(G.M,side),id); return !!(p&&p.gk); };
  const opp=ev.side==="H"?"A":"H";
  if(ev.type==="pass"&&ev.ok){
    const cr=/Cross|Early/.test(ev.ch||"");
    R(gkOf(ev.side,ev.by)?"gkpass":"pass",ev.by); R("recv",ev.to);
    if(cr){ R("cross",ev.by); R("aerial",ev.to); }
    if(deep){ R("deep",ev.by); R("deep",ev.to); }
    if(G.rec.length===1)R("ctr",ev.by);
  }else if(ev.type==="pass"&&!ev.foul&&ev.vs)R(gkOf(opp,ev.vs)?"gkcut":"cut",ev.vs);
  else if(ev.type==="carry"&&ev.ok)R("carry",ev.by);
  else if(ev.type==="carry"&&!ev.foul&&ev.vs){ R("win",ev.vs); if(ev.min>=C.lateMin)R("winLate",ev.vs); }
  else if(ev.type==="cross"&&ev.ok){ R("cross",ev.by); R("aerial",ev.to); R("recv",ev.to); }
  else if(ev.type==="cross"&&ev.vs)R("clear",ev.vs);
  else if(ev.type==="shot"&&ev.res==="goal")R(ev.sp==="pk"?"pkgoal":ev.sp==="fk"?"fkgoal":"goal",ev.by);
  else if(ev.type==="shot"&&ev.res==="save")R(ev.sp==="pk"?"pksave":"save",ev.gk);
  else if(ev.type==="shot"&&ev.res==="block"&&!ev.wall&&!ev.foul)R("block",ev.vs);
  else if(ev.type==="offside")for(const p of teamOf(G.M,opp).players)R("offside",p.id);   // ラインを上げた側の誰か
  return o;
}
/** 主役(a)と相手役(b)。守る側のプレーは、守った選手が主役で、攻めた選手が相手役 */
function callAB(ev,tag,id){
  if(tag==="recv"||tag==="aerial")return { a:ev.by, b:ev.to };
  if(tag==="deep")return { a:ev.by, b:ev.to };
  if(tag==="offside")return { a:id, b:ev.to };
  if(ev.type==="shot")return ev.res==="goal"?{ a:ev.by, b:null }:{ a:id, b:ev.by };
  if(/^(cut|gkcut|win|winLate|clear)$/.test(tag))return { a:id, b:ev.by };
  return { a:ev.by, b:ev.to||ev.vs };
}
function pickCall(ev){
  const roles=callRoles(ev); if(!roles.length)return null;
  const C=TUNING.calls, K=G.calls||(G.calls={ cd:{}, rn:0, cut:false }), goal=ev.type==="shot"&&ev.res==="goal";
  // エンジンが「効いた」と印を付けた選手
  const flag=new Set();
  if(ev.sk)flag.add(ev.ask||ev.by);
  if(ev.dsk)flag.add(ev.type==="shot"?(ev.res==="save"?ev.gk:ev.vs):ev.vs);
  const cands=[];   // [順位, 元の鍵, 文の行, 役, 選手, 付け足し]
  for(const [tag,id] of roles){
    const side=/^(cut|gkcut|win|winLate|clear|save|pksave|block|offside)$/.test(tag)?(ev.side==="H"?"A":"H"):ev.side;
    const T=teamOf(G.M,side), p=playerOf(T,id); if(!p)continue;
    const on=new Set(T.players.map(q=>q.id)), add=(rank,key,rows,x)=>{ if(rows)for(const r of rows)
      if(r[0].split(" ").some(t=>t===tag||t==="any"))cands.push({ rank, key, text:r[1], tag, id, x:x||{} }); };
    for(const cb of p.c.cmb||[]){ if(!cb.ids.every(q=>on.has(q)))continue;
      const D=COMBOS[cb.id]; if(!D)continue;
      if(D.special)add(0,"m:"+side+cb.id,CALLS.mate[D.name],{ m:cb.ids, sp:D });
      else add(1,"k:"+side+cb.id,CALLS.combo[cb.id],{ m:cb.ids }); }
    const fl=flag.has(id), st=p.kp?styleOfCard(p.c):null;
    if(fl&&p.kp&&T.rare)add(2,"p:"+id,CALLS.rare,{ n:T.rare.name, rare:true });
    if(p.c.trait)add(3,"t:"+id,CALLS.trait[p.c.trait]);
    if(fl&&st&&st.scope==="solo")add(4,"p:"+id,CALLS.style[Object.keys(STYLES).find(k=>STYLES[k]===st)]);
    if(fl&&p.c.skill)add(5,"p:"+id,CALLS.skill[p.c.skill]);
  }
  cands.sort((a,b)=>a.rank-b.rank);
  for(const c of cands){
    const last=K.cd[c.key], cd=c.rank<=1?C.cdCombo:C.cd;
    if(!goal&&last!=null&&ev.min-last<cd)continue;
    const ab=callAB(ev,c.tag,c.id);
    let text=c.text;
    if(c.x.rare){   // レアKP は当てはまる文を順番に
      const rows=CALLS.rare.filter(r=>r[0].split(" ").some(t=>t===c.tag||t==="any")&&(ab.b||!/\{b\}/.test(r[1])));
      if(!rows.length)continue; text=rows[K.rn++%rows.length][1];
    }
    if(/\{b\}/.test(text)&&!ab.b)continue;
    text=text.split("{a}").join(nm(ab.a)).split("{b}").join(nm(ab.b)).split("{n}").join(c.x.n||"")
      .split("{m}").join((c.x.m||[]).map(nm).join("と"));
    K.cd[c.key]=ev.min;
    return { text, sp:c.x.sp||null, side:c.tag&&/^(cut|gkcut|win|winLate|clear|save|pksave|block|offside)$/.test(c.tag)?(ev.side==="H"?"A":"H"):ev.side };
  }
  return null;
}
/** 言葉を出す。特別なコンビは、試合で初めて出たときにカットイン(試合ごとに1回) */
function sayCall(ev,call,goal,tail){
  say((goal?"⚽ GOAL! ":"")+"["+teamOf(G.M,call.side).short+"] "+call.text+(tail||""),goal);
  if(call.sp&&!G.calls.cut&&!G.replay){ G.calls.cut=true; G.hold=Math.max(G.hold||0,TUNING.calls.mateMs); mateCutIn(call.sp,call.side); }
}
function sayStart(ev){
  if(ev.type==="kickoff")return say(tag(ev)+"キックオフ");
  const hot=(k,id)=>{ const t=voltSay(G.volt,k,ev); return t?t.split("{a}").join(nm(ev.by)).split("{b}").join(nm(id)):null; };
  if(ev.type==="shot"&&!ev.sp&&!ev.nk&&hot("shot"))return say(tag(ev)+hot("shot"));   // 熱い試合の言葉(→docs/78)
  if(ev.type==="shot")
    return say(tag(ev)+(ev.nk?"指名キッカーの":"")+nm(ev.by)+(ev.sp==="pk"?"のPK！":ev.sp==="fk"?"が直接狙う！":ev.sp==="hdr"?"のヘディング！":"のシュート！"));
  const call=pickCall(ev);
  if(ev.type==="offside")return call?sayCall(ev,call):say(tag(ev)+nm(ev.by)+"の"+ev.label+" → "+nm(ev.to)+"はオフサイド");
  const tail=ev.foul?"(反則)":ev.ck?"、コーナーへ":ev.out?"、タッチを割る":"";
  if(call)return sayCall(ev,call,false,ev.ok?"":tail);
  if(ev.type==="cross")
    return say(tag(ev)+nm(ev.by)+"の"+ev.label+(ev.ok?" → "+nm(ev.to)+"が競り勝つ":"は"+nm(ev.vs)+"がはね返す"));
  if(ev.type==="pass")
    return say(tag(ev)+(ev.ok?nm(ev.by)+" "+ev.label+" → "+nm(ev.to)
      :nm(ev.by)+"の"+ev.label+"を"+nm(ev.vs)+"がカット"+tail));
  if(ev.type==="carry")
    return say(tag(ev)+(ev.ok?nm(ev.by)+"の"+ev.label
      :nm(ev.vs)+"が"+nm(ev.by)+"を止める"+tail));
}
function sayShotEnd(ev){
  const call=ev.res==="goal"||ev.res==="save"||ev.res==="block"?pickCall(ev):null;
  const hot=(k,id)=>{ const t=voltSay(G.volt,k,ev); return t?t.split("{a}").join(nm(ev.by)).split("{b}").join(nm(id)):null; };
  if(ev.res==="goal")return call?sayCall(ev,call,true):say("⚽ GOAL! "+tag(ev)+(hot("goal")||nm(ev.by)),true);
  if(ev.res==="save"){ const tl=ev.ck?"、コーナーへ":ev.reb?"、こぼれ球！":"";
    return call?sayCall(ev,call,false,tl):say(hot("save",ev.gk)?"["+teamOf(G.M,ev.side==="H"?"A":"H").short+"] "+hot("save",ev.gk)+tl:tag(ev)+nm(ev.by)+"のシュートは"+nm(ev.gk)+"がセーブ"+tl); }
  if(ev.res==="miss")return say(tag(ev)+(hot("miss")||nm(ev.by)+"のシュートは枠の外"));
  if(ev.res==="block"){
    if(call)return sayCall(ev,call,false,ev.ck?"、コーナーへ":"");
    return say(tag(ev)+nm(ev.by)+"のシュートは"+(ev.wall?"壁に当たる":nm(ev.vs)+"がブロック")+
      (ev.foul?"…反則！":ev.ck?"、コーナーへ":""));
  }
}
function sayFoul(ev){
  const card=ev.card==="r"?" 🟥一発退場":ev.card==="yr"?" 🟨🟥2枚目で退場":ev.card==="y"?" 🟨警告":"";
  const set=ev.set==="pk"?" → PK！":ev.set==="fk"?" → フリーキック":"";
  say(tag(ev)+nm(ev.by)+"が"+nm(ev.on)+"に反則"+card+set,ev.set==="pk");
  const p=playerOf(teamOf(G.M,ev.side),ev.by), K=TUNING.volt.on;   // 熱にあてられた選手の反則(→docs/78)。1試合に overMax 本まで
  if(p&&p.heat>=K.over&&(G.volt.overN||0)<K.overMax){ G.volt.overN=(G.volt.overN||0)+1; say(tag(ev)+voltLine({ k:"over" },ev).split("{a}").join(nm(ev.by)),false,"heat"); }
}
function statsHtml(){
  const H=G.M.home, A=G.M.away, tot=H.st.steps+A.st.steps||1;
  const pct=(a,b)=>b?Math.round(a/b*100)+"%":"-";
  const row=(a,l,b)=>"<tr><td>"+a+"</td><td>"+l+"</td><td>"+b+"</td></tr>";
  return "<b>"+H.score+" - "+A.score+"</b><table>"+
    row(H.st.shots,"シュート",A.st.shots)+row(H.st.onT,"枠内",A.st.onT)+
    row(pct(H.st.steps,tot),"支配率",pct(A.st.steps,tot))+
    row(pct(H.st.passOk,H.st.pass),"パス成功",pct(A.st.passOk,A.st.pass))+
    row(H.st.ck,"コーナー",A.st.ck)+row(H.st.fouls,"反則",A.st.fouls)+
    row(H.st.yc+" / "+H.st.rc,"警告 / 退場",A.st.yc+" / "+A.st.rc)+
    row(H.st.off,"オフサイド",A.st.off)+"</table>";
}

/* ---- 再生 ---- */
function startEvent(ev){
  const P=TUNING.play;
  if(!ev.from)voltEvent(G.volt,ev);            // 交代と退場(火消しの出入り。→docs/78 §78.7)
  if(ev.type==="sub"){
    if(ev.side==="H"){ BD.pendingIn.delete(ev.in); buildBoard(G.M); updateCtl(); }
    say("["+teamOf(G.M,ev.side).short+"] 交代 "+nm(ev.out)+" → "+nm(ev.in));
    G.hold=350;
    return;
  }
  if(ev.type==="posture"){
    const T=teamOf(G.M,ev.side);
    say("["+T.short+"] "+(ev.mode==="attack"?"前がかりになった":ev.mode==="defend"?"中央を固めてきた":"構えを戻した"));
    G.hold=500;
    return;
  }
  if(ev.type==="kp"){
    const st=styleOfCard(CARDS[ev.id]);
    say(tag(ev)+"KP "+nm(ev.id)+(ev.rare?" ▶ "+ev.rare:st?" ▶ "+st.name:""),true);
    syncBoard(G.M); updateStyleBar(); G.hold=ev.side==="H"?500:900;
    if(ev.rare){ const p=playerOf(teamOf(G.M,ev.side),ev.id); G.hold=TUNING.rare.cutMs; cutIn(p?p.c:CARDS[ev.id],ev.side); }   // レアKP(→docs/11)
    return;
  }
  if(ev.type==="shootCall"){
    if(ev.side==="H"){ const f=$("flash"); f.innerHTML='<b>SHOOT!</b>'; f.className="on mine sh"; G.flash=true; G.hold=420; }
    return;
  }
  if(ev.type==="injury"){
    say(tag(ev)+nm(ev.by)+"が負傷(このまま出ると能力が落ちる)"+(ev.side==="H"?" ・ 控えと交代できる":""),ev.side==="H");
    sndAww(); syncBoard(G.M); G.hold=ev.side==="H"?1100:500;
    return;
  }
  if(ev.type==="tired"){
    say(tag(ev)+nm(ev.by)+"の足が止まった");
    syncBoard(G.M); G.hold=ev.side==="H"?700:300;
    return;
  }
  if(ev.type==="htPlan"){                    // 相手監督のハーフタイムの指示(→docs/31 §31.4)。自分の指示は選んだときに出している
    if(ev.side==="H")return;
    say(tag(ev)+"監督「"+ev.name+"！」",false); G.hold=700;
    return;
  }
  if(ev.type==="shape"){                     // 相手監督の陣形の変更(→docs/13)。実況の1行で知らせる
    say(tag(ev)+(ev.shape==="pp"?"パワープレー！ 前線に人数をかけてきた":ev.shape==="shield"?"守備固め。前の選手を下げて逃げ切りを図る":"陣形を元に戻した"),ev.shape!=="none");
    G.hold=ev.shape==="none"?400:800;
    return;
  }
  if(ev.type==="ins"){
    if(ev.side==="H")return;                 // 自分の指示はボタンに出ている
    const a=[["center","中央突破"],["left","左サイド"],["right","右サイド"],["counter","カウンター"],["press","プレス"],["keeper","キーパー"]]
      .filter(k=>ev[k[0]]).map(k=>k[1]);
    say(tag(ev)+"指示: "+(a.join("・")||"解除"));
    G.hold=500;
    return;
  }
  if(ev.type==="foul"){
    sndWhistle(1);
    sayFoul(ev);
    if(ev.card==="r"||ev.card==="yr"){ if(ev.side==="H"){ sentMark(ev.by); buildBoard(G.M); } G.hold=P.cardHold; }
    else G.hold=ev.card||ev.set!=="re"?P.foulHold:P.foulHold*0.5;
    syncBoard(G.M);
    return;
  }
  if(ev.type==="pso"){
    if(ev.ok)sndGoal(ev.side==="H"); else sndAww();
    say(tag(ev)+"PK戦 "+nm(ev.by)+(ev.ok?" 決めた":" 失敗")+"("+ev.h+" - "+ev.a+")",ev.ok);
    G.hold=P.psoHold;
    return;
  }
  if(ev.type==="halftime"){
    sndWhistle(2,true);
    if(typeof viewKickoff==="function")viewKickoff();   // 後半は試合の始めと同じ: 画面の裏でキックオフの並びに立ち、閉じたら笛(→docs/29)
    RV.ko={ side:null, by:null }; G.koHalf=true;
    setPlaying(false);
    setHud(ev.hg,ev.ag,"HT");
    // ハーフタイムの指示(→docs/10 §10.8・docs/14 §14.229): モニターは前半のスタッツ、指示はその裏の3つのボタン。選ばずに時間が来れば、何も変えずに後半へ
    const set=(CL&&CL.S&&CL.S.ht&&(G.meta.career||G.meta.rv||G.meta.story)?CL.S.ht.set:["b1","b2","b3"]).map(htOf).filter(Boolean);
    overlay("HALF TIME",htStatsHtml(G.M,set),TUNING.ht.timer,htFinish);
    $("cap").classList.add("ht"); hfOpen(set);
    if(G.meta.tut&&typeof tutHalftime==="function")tutHalftime();   // 練習試合だけ案内(→docs/36 §36.5)
    return;
  }
  if(ev.type==="fulltime"){
    sndWhistle(3,true);
    setPlaying(false); wakeLock(false);
    setHud(ev.hg,ev.ag,"FT");
    const H=G.M.home, A=G.M.away, pso=G.M.pso;
    const d=pso?pso[0]-pso[1]:H.score-A.score;
    // 試合の結果は結果の画面で出すので、ここは短い字幕だけ。数秒で結果へ(練習試合は次の試合へ)
    overlay("FULL TIME",'<span class="sc">'+H.score+' - '+A.score+'</span>'+(pso?'<small>PK '+pso[0]+' - '+pso[1]+'</small>':''),TUNING.play.capEnd,
      ()=>{ if(G.meta.career)finishFixture(G.M); else if(G.meta.tut)tutMatchEnd(); else if(G.meta.lm)lmMatchEnd(G.M); else if(G.meta.rv)rvMatchEnd(G.M); else if(G.meta.story)storyMatchEnd(G.M); else newMatch(null,null,G.seed+1); });   // レジェンドマッチ(→docs/44)   // 練習試合はクラブハウスへ(→docs/36)
    return;
  }
  if(!ev.from)return;                        // 知らない種類のイベントは読み飛ばす
  if(ev.type==="kickoff"){ sndWhistle(1); RV.ko=null; }
  // 試合の初めのキックオフ: レアKP が発動しているチームはカットイン(→docs/11 §11.6)
  if(ev.type==="kickoff"&&ev.min===0&&!G.cutDone){
    G.cutDone=true;
    const q=[G.M.home,G.M.away].filter(T=>T.rare).map(T=>({ T, p:T.players.find(x=>x.kp) })).filter(o=>o.p);
    if(q.length){ G.hold=TUNING.rare.cutMs*q.length;
      const nx=i=>{ if(i<q.length)cutIn(q[i].p.c,q[i].T.side,TUNING.rare.cutMs-60,()=>nx(i+1)); }; nx(0); }
  }
  if(ev.type==="shot"&&ev.mv&&ev.mv!==RARE_MOVES.godsave.label)mvFlash(ev);      // ロングシュート・オーバーヘッドは撃つ前に
  ev.dur=ev.type==="shot"?P.shotMs:ev.type==="kickoff"?P.kickMs:ev.type==="cross"?P.stepMs*1.3:P.stepMs;
  // 緩急(→docs/77): 等速のときだけ、1手の長さと蹴る前の溜めを変える。リプレイは元の長さ(dur0)で流す
  const tp=G.speed===1&&G.tpm?G.tpm.get(ev):null;
  ev.dur0=ev.dur; G.tmK=tp?tp.k:1; ev.dur*=G.tmK; G.heat=!!(tp&&tp.hot); G.pre=!!(tp&&tp.pre);
  if(tp&&tp.pre)G.hold=Math.max(G.hold||0,tp.pre);
  G.star=tp&&tp.star?tp.star:G.speed===1&&G.star===ev.by&&!ev.sp?G.star:null;   // 見せ場の光: 受けた選手が持っている間だけ続く
  // セットプレー(→docs/29 §29.6): 蹴る前に帯を出し、その間(試合は止まる)に並び・ボールを置く位置を見せる
  const spk=ev.type==="cross"&&ev.sp?ev.sp:ev.type==="shot"&&(ev.sp==="fk"||ev.sp==="pk")?ev.sp:null;
  // 大きな帯は PK と直接 FK だけ。コーナーキックとクロスのフリーキックは帯を出さず、並びを見せる間だけ短く止める(→docs/69 C10)
  if(spk&&!G.replay&&ev.type==="shot"){ const f=$("flash"); f.innerHTML='<b>'+(spk==="pk"?"PENALTY KICK":"FREE KICK")+'</b>';
    f.className="on sp"+(ev.side==="H"?" mine":""); G.flash=true; G.hold=Math.max(G.hold||0,TUNING.view.sp.pre); }
  else if(spk&&!G.replay)G.hold=Math.max(G.hold||0,TUNING.view.sp.preX);
  const lr=G.rec[G.rec.length-1];
  if(ev.type==="kickoff"||(lr&&lr.side!==ev.side))G.rec=[];
  G.rec.push(ev); if(G.rec.length>P.replayN)G.rec.shift();
  (G.snaps||(G.snaps=new WeakMap())).set(ev,viewSnap());   // リプレイを始める位置(この出来事が始まったときの描画)
  if(ev.type==="shot"){ if(G.hold>0)G.kick=true; else sndKick(); }   // 溜めがあれば、明けて蹴るときに鳴らす
  G.cur=ev; G.curT=0;
  $("hudClock").textContent=ev.min+(ev.at?"+":"'");
  sayStart(ev);
}
function endEvent(ev){
  const P=TUNING.play;
  if(!ev.ok||ev.type==="shot")G.star=null;
  if(ev.type==="offside"){ G.hold=P.foulHold; return; }
  if(ev.type!=="shot"){ const tp=G.speed===1&&G.tpm?G.tpm.get(ev):null; if(tp&&tp.hold)G.hold=Math.max(G.hold||0,tp.hold); if(ev.mv)mvFlash(ev); return; }
  sayShotEnd(ev);
  if(ev.res==="save"&&ev.mv===RARE_MOVES.godsave.label){ mvFlash(ev); return; }   // 神セーブ
  if(ev.res==="goal"){
    setHud(ev.hg,ev.ag,ev.min+(ev.at?"+":"'"));
    // 得点者のアップ(→docs/14 第4弾): 絵を大きく、名前・今季N点目・アシスト・時間。相手の得点は控えめに
    const f=$("flash"), c=CARDS[ev.by], art=c&&typeof artSrc==="function"?artSrc(c,"play"):null;
    let nth="";
    if(ev.side==="H"&&G.meta.career&&CL.S){ const before=(CL.S.tgoals&&CL.S.tgoals[ev.by])||0;
      const now=G.M.events.filter(e=>e.type==="shot"&&e.res==="goal"&&e.side==="H"&&e.by===ev.by&&e.ix<=ev.ix).length; nth="今季 "+(before+now)+" 点目"; }
    f.innerHTML=(art?'<img class="gl-art'+(ev.side==="A"?' opp':'')+'" src="'+art+'" alt="">':'')+
      '<b>GOAL!</b><i>'+nm(ev.by)+'</i><small>'+teamOf(G.M,ev.side).short+' ・ '+ev.min+(ev.at?"+":"'")+(nth?' ・ '+nth:'')+(ev.as?' ・ アシスト '+nm(ev.as):'')+'</small>';
    f.className="on gl"+(ev.side==="H"?" mine":""); G.flash=true;
    sndGoal(ev.side==="H",0.8+0.6*voltCrowd(G.volt));
    if(ev.side==="H")goalMark(ev.by);   // 盤面の印(→docs/63 C2)
    G.hold=P.goalHold; G.koGoal=true;   // 次のキックオフの前は幕(→docs/29)
    if(G.speed===1&&G.rec.length)G.replay={ list:G.rec.slice(), i:0 };   // 倍速のときは流さない
    G.rec=[];
  }else{ G.hold=P.shotHold; if(ev.res==="save"||ev.res==="miss")sndAww(); }
}
/** 帯の色(→docs/45 §45.10): チームの色。両チームの色が近いときは、相手の帯を黒(自分が暗い色なら金)にして見分けられるようにする */
function bandColor(side){
  const rgb=h=>{ const m=/^#?([0-9a-f]{6})$/i.exec(String(h||"")); const n=m?parseInt(m[1],16):0xd0102f; return [n>>16&255,n>>8&255,n&255]; };
  const H=G.M?G.M.home.color:"#d0102f", A=G.M?G.M.away.color:"#121318";
  if(side==="H")return H||"#d0102f";
  const a=rgb(H), b=rgb(A), d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]), lum=x=>0.3*x[0]+0.59*x[1]+0.11*x[2];
  return d>=110?A:(lum(a)>70?"#121318":"#c9971f");
}
/** 技の名前をモニターに大きく出す(→docs/11 §11.6) */
function mvFlash(ev){
  const f=$("flash"), T=teamOf(G.M,ev.side), mine=(ev.mvBy&&playerOf(G.M.home,ev.mvBy))?" mine":"";
  f.innerHTML='<b>'+ev.mv+'！</b><i>'+nm(ev.mvBy)+'</i><small>RARE KP</small>';
  f.style.setProperty("--tc",bandColor(ev.side));   // レアな技の帯はチームの色
  f.className="on mv"+mine; G.flash=true; G.hold=Math.max(G.hold||0,TUNING.rare.mvHold);
  if(typeof sndShimmer==="function")sndShimmer(false);
}
/** 出来事を見せ終えたあと、会場の熱を動かして、物語の一言を実況に足す(→docs/78) */
function voltAfter(ev){
  const r=voltEvent(G.volt,ev);
  if(r)say((r.side?"["+teamOf(G.M,r.side).short+"] ":"")+voltLine(r,ev).split("{a}").join(r.id?nm(r.id):""),false,"heat");
}
function advance(dt){
  if(G.hold>0){
    G.hold-=dt;
    if(G.hold<=0&&G.flash){ $("flash").className=""; G.flash=false; }
    if(G.hold<=0){ G.pre=false; if(G.kick){ G.kick=false; sndKick(); } }
    return;
  }
  if(G.replay){ stepReplay(dt); return; }
  if(G.cur){
    G.curT+=dt;
    if(G.curT>=G.cur.dur){ const ev=G.cur; G.cur=null; endEvent(ev); voltAfter(ev); syncBoard(G.M); }
    return;
  }
  if(!G.queue.length){
    if(G.M.over)return;
    if(G.stopAt&&matchMin(G.M)>=G.stopAt){ G.stopAt=0; setPlaying(false); return; }
    G.queue=stepMatch(G.M);
    if(!G.tp||G.tp.M!==G.M){ G.tp=newTempo(); G.tp.M=G.M; G.tpm=new WeakMap(); G.kick=G.pre=G.heat=false; G.tmK=1; G.star=null; }   // 緩急(→docs/77)
    tempoOf(G.M,G.queue,G.tp).forEach((t,i)=>{ if(t)G.tpm.set(G.queue[i],t); });
    $("btnShoot").classList.toggle("armed",G.M.home.shootOrder>0); updateInsTags();
    BD.kp=null;                              // KP の指定はエンジンに渡った
    updateStyleBar();
    syncBoard(G.M);
  }
  // 得点のあと・後半の始めは、キックオフの前に並ぶ間を取る(→docs/29。描画と待ち時間だけ)
  const nx=G.queue[0];
  if(nx&&nx.type==="kickoff"&&nx.min>0&&G.ko!==nx){ koPrep(nx); return; }
  const ev=G.queue.shift();
  if(ev)startEvent(ev);
}
/** キックオフの前(→docs/29)。得点のあとだけ幕: 斜めの幕が横切り、覆った瞬間に全員をキックオフの並びに置き直す。明けたら一拍おいて笛。
 *  幕の色はこちらの得点なら赤・失点なら黒。後半の始め(とそれ以外)は幕なし: 字幕がプツンと閉じると並んでいる */
function koPrep(ev){
  const K=TUNING.view.ko, ms=K.wipeMs, goal=G.koGoal;
  G.ko=ev; G.koGoal=false; G.koHalf=false;
  if(!goal){ RV.ko={ side:ev.side, by:ev.by }; return; }
  RV.koWait=true;   // 幕が覆うまでは、ボールも選手も次のキックオフへ先に動かさない
  G.hold=(ms+K.beat)*G.speed;   // 幕は実時間で流れる。待ち時間は試合の時間なので倍速の分を掛ける
  koWipe(ev.side==="A",()=>{ RV.koWait=false; if(G.ko!==ev)return; viewKickoff(); RV.ko={ side:ev.side, by:ev.by }; });   // 蹴る側の相手が決めた
}
/** 幕を流す(→docs/29)。mine … こちらの得点(赤)/ 失点(黒)。覆った瞬間に fn(置き直し) */
function koWipe(mine,fn){
  const K=TUNING.view.ko, ms=K.wipeMs;
  const wrap=$("viewWrap"), old=wrap.querySelector(".ko-clip"); if(old)old.remove();
  const w=document.createElement("div");
  w.className="ko-clip"; w.style.setProperty("--ms",ms+"ms"); w.style.setProperty("--tc",mine?K.mine:K.opp);
  w.innerHTML='<div class="ko-wipe"></div>';
  wrap.appendChild(w);
  setTimeout(fn,ms*0.5);
  setTimeout(()=>w.remove(),ms+40);
}
/* ---- ゴールのリプレイ(→docs/07 §7.12)。記録したイベントを遅く描き直すだけで、試合は進めない ---- */
function stepReplay(dt){
  const R=G.replay, P=TUNING.play;
  // 入る前に幕(→docs/29): 覆っている間に、リプレイの1手目が始まったときの選手とボールの位置へ置き直す。明けたらそこから流す
  if(!R.on){
    if(!R.wipe){ const K=TUNING.view.ko, ev0=R.list[0], gl=R.list[R.list.length-1];
      R.wipe=true; G.cur=null; RV.koWait=true; G.hold=(K.wipeMs+K.beat)*G.speed;
      koWipe(gl.side==="H",()=>{ RV.koWait=false; if(G.replay!==R)return; viewRestore(G.snaps&&G.snaps.get(ev0)); R.on=true; $("replay").classList.add("on"); });
      return; }
    return;   // 幕が覆うまで待つ
  }
  if(G.cur){
    G.curT+=dt*P.replaySlow;
    if(G.curT>=G.cur.dur)G.cur=null;
    return;
  }
  const ev=R.list[R.i++];
  if(!ev){ endReplay(); G.hold=P.replayEnd; return; }
  if(ev.dur0)ev.dur=ev.dur0;
  G.cur=ev; G.curT=0;
}
function endReplay(){
  if(G.replay&&G.replay.on)G.cur=null;
  G.replay=null; const b=$("replay"); if(b)b.classList.remove("on");
}
function skipReplay(){ if(!G.replay)return; endReplay(); G.hold=200; sndUi("tap"); }
function frame(ts){
  const dt=Math.min(100,ts-(G.last||ts)); G.last=ts;
  if(G.capT>0&&!(typeof TUT!=="undefined"&&TUT.on)){ G.capT-=dt; const u=$("cap").querySelector(".cap-bar u"); if(u)u.style.width=Math.max(0,G.capT/G.capT0*100)+"%"; if(G.capT<=0)closeOverlay(); }   // 字幕は実時間で数える(倍速に関わらず数秒)
  if(G.playing&&!capOn())advance(dt*G.speed);
  // 監督室や場面に隠れている間は描かない(電池)。試合の画面が見えている間だけ
  const hidden=document.getElementById("club").classList.contains("on")||document.getElementById("scene").classList.contains("on");
  // 描画で1度つまずいても試合は止めない(→docs/63 A9): 選手の位置を捨てて、次のコマで並べ直す
  if(!hidden)try{ drawFrame(G,dt); }catch(e){ RV.vis.clear(); RV.fx=[]; RV.trail=[]; if(!G.drawErr){ G.drawErr=true; console.error(e); } }
  // 攻め込むほど歓声が大きい(どちらのゴールに近いか)
  if(G.playing&&G.M&&G.M.ball){ const C=TUNING.tempo.crowd, W=TUNING.volt.crowd, v=voltCrowd(G.volt), hz=W.hz[0]+(W.hz[1]-W.hz[0])*v;   // 土台は会場の熱、その上にボールの高さと見せ場
    if(G.pre)sndCrowdLevel(C[1],0.08); else sndCrowdLevel(v*W.add-W.low+Math.max(0,(G.M.ball.h-0.62)/0.38)+(G.heat?C[0]:0),G.heat?0.2:0.5,hz); }
  requestAnimationFrame(frame);
}

/* ---- 起動 ---- */
function boot(){
  initView(); initBoard();
  $("btnSpeed").addEventListener("click",()=>{
    G.speed=SPEEDS[(SPEEDS.indexOf(G.speed)+1)%SPEEDS.length]; updateCtl();
    if(G.speed>1&&G.replay){ endReplay(); G.hold=200; }   // 倍速にしたらリプレイは飛ばす
  });
  // SHOOT(→docs/08 §8.12): 押すと「撃て」が残り、光っている間にもう一度押すと取り消し
  $("btnShoot").addEventListener("click",()=>{
    const armed=G.M.home.shootOrder>0||$("btnShoot").classList.contains("armed");
    orderMatch(G.M,"H",{ type:armed?"shootCancel":"shoot" });
    $("btnShoot").classList.toggle("armed",!armed); updateInsTags();
    bossSay(armed?"shootCancel":"shoot");
  });
  $("btnKp").addEventListener("click",()=>{
    if(G.M.over)return;
    if(G.info&&infoPl(G.info)&&(BD.kp||G.M.home.kp)!==G.info&&!G.M.over){ pickKp(G.info); infoLive(); return; }   // 帯を開いているなら、その選手を KP に(→docs/67)
    G.kpMode=!G.kpMode; hideInfo();
    if(G.kpMode)say("KP にする選手のカードをタップ(もう一度 KP ボタンで取り消し)",false,"hint");
    updateCtl();
  });
  for(const [id,k] of INS_BTN)$(id).addEventListener("click",()=>toggleIns(k));
  $("replay").addEventListener("click",skipReplay);
  // 「TOUCH で再開」の字幕(時間で消えない)は、画面のどこを触っても再開する
  document.addEventListener("pointerdown",()=>{ if(capOn()&&G.capT<=0&&G.onOv)closeOverlay(); },true);
  $("info").addEventListener("click",hideInfo);
  $("deck").addEventListener("pointerdown",e=>{ if(G.info&&!e.target.closest(".cd,#info"))hideInfo(); });   // 盤面の空いた所で閉じる
  window.addEventListener("resize",()=>{ if(G.info)infoPlace(); });
  $("subYes").addEventListener("click",()=>answerSub(true));
  $("subNo").addEventListener("click",()=>answerSub(false));
  document.addEventListener("visibilitychange",()=>{
    // 裏に回ったら止め、戻ったら中継の字幕「TOUCH で再開」を出す(一時停止ボタンは無いので、ここで必ず戻れるようにする)
    if(document.hidden&&G.playing){ setPlaying(false); G.resume=true; }
    if(!document.hidden&&G.resume&&!G.M.over&&!capOn())overlay("中継再開",'<small>TOUCH で再開</small>',0,()=>{ G.resume=false; setPlaying(true); });
    sndSuspend(document.hidden);               // 裏に回ったら音を止め、戻ったら鳴らせる状態に戻す
  });
  // iOS のピンチ・ダブルタップ拡大を止める
  document.addEventListener("gesturestart",e=>e.preventDefault());
  document.addEventListener("touchmove",e=>{ if(e.touches.length>1)e.preventDefault(); },{ passive:false });

  document.getElementById("club").addEventListener("click",onClubClick);
  document.getElementById("club").addEventListener("change",onClubChange);
  applyTheme(storedTheme());                   // テーマ(→settings.js)
  sceneInit();
  // 押したら必ず音が返る(→docs/07 §7.3)
  // 音は離したとき(click)に鳴らす。pointerdown だと、一覧をなでてスクロールしただけで鳴る
  document.addEventListener("click",e=>{ if(e.target.closest&&e.target.closest(".btn,.tab,.tr,.chipb,.kc,.cd"))sndUi("tap"); },true);
  document.addEventListener("pointerdown",e=>{ const b=e.target.closest&&e.target.closest("button:not(:disabled),.tab"); if(b&&navigator.vibrate)try{ navigator.vibrate(8); }catch(_){} },true);   // 押したときの短い振動(→docs/33 GC1)
  // iPhone は電話・通知・裏に回ったあと音が止まる(interrupted)。触ったら戻す
  document.addEventListener("pointerdown",()=>{ if(SND.ctx&&SND.ctx.state!=="running")sndUnlock(); },true);
  // 監督ライセンス・監督契約の入力欄は、打つたびに下書き(CL.draft)へ。日付・決定のときは画面を作り直してプレビューを更新
  document.getElementById("club").addEventListener("input",e=>{
    const f=e.target.dataset&&e.target.dataset.f; if(!f)return;
    const d=CL.draft||(CL.draft={}), v=e.target.value;
    if(f==="mname"||f==="birth")d[f]=v; else if(d.c){ if(f==="cname")d.c.name=v; else if(f==="cshort")d.c.short=v; }
  });
  document.getElementById("club").addEventListener("change",e=>{
    const f=e.target.dataset&&e.target.dataset.f; if(f==="birth"||f==="cname"){ showClub(true); return; } if(e.target.dataset&&e.target.dataset.file)onSettingsFile(e.target); });
  loadStoredPack();                           // 端末に保存した実名パック(→settings.js)
  // ホーム画面に追加した版(http/https で配ったとき)はオフラインでも動くようにする。file:// では何もしない
  if(/^https?:$/.test(location.protocol)&&"serviceWorker" in navigator)
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  // 検証用: ?quick=1&seed=7&auto=1&speed=8&stopat=30&ff=1 (quick = クラブハウスを通さず1試合だけ)
  const q=new URLSearchParams(location.search);
  const seed0=+q.get("seed")||(Date.now()&0x7fffffff);
  if(!q.get("quick")){
    newMatch(null,null,seed0);                // 盤面と映像を先に作っておく(クラブハウスの下に隠れる)
    closeOverlay(); setPlaying(false);
    initCareer(seed0);
    if(!q.get("notitle"))sceneTitle(()=>sceneHide());
    updateCtl();
    requestAnimationFrame(frame);
    if(!document.documentElement.dataset.boot)document.documentElement.dataset.boot="ok";
    return;
  }
  newMatch(null,null,seed0);
  if(q.get("speed"))G.speed=+q.get("speed");
  if(q.get("stopat"))G.stopAt=+q.get("stopat");
  if(q.get("auto"))closeOverlay();
  if(q.get("ff")){                            // 描画を待たずに stopat まで進める(スクリーンショット用)
    for(let i=0;i<200000;i++){
      if(!G.playing){
        if(q.get("auto")&&!G.M.over&&capOn())closeOverlay(); else break;
      }
      advance(100);
    }
  }
  updateCtl();
  requestAnimationFrame(frame);
}
boot();
