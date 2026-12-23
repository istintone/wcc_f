/**
 * チュートリアル(→docs/36)。A = クラブハウスの場面に初めて来たときだけ秘書が案内する / B = 練習試合で試合中の操作を順に。
 * 画面の上に重なる層(#tut)。押すところを光らせて(まわりを暗く)、秘書の顔と吹き出しで1〜2行。TOUCH で次へ、SKIP でその場面だけ飛ばす(全部止めるのは設定)。
 * 見たかどうかは S.tut = { seen:{ 場面:1 }, off, match }
 */
/** クラブハウスの場面ごとの案内。when … その場面か / steps … [光らせる部品, 話すこと] */
const TUT_CLUB=[
  // 登録の流れ(秘書を選んだあと。→docs/36 §36.6)。setup … 登録が済む前でも出す
  { id:"lic", setup:true, when:()=>!!document.querySelector("#club .card.lic"), steps:[
    ["#club .card.lic","まずは監督ライセンスの登録です。お名前とアバターを決めてください。"] ] },
  { id:"offer", setup:true, when:()=>!!document.querySelector("#club .card.offers"), steps:[
    ["#club .card.offers","監督に、3つのクラブからオファーが届いています。地域も規模も違います。1つ選んで契約しましょう。"] ] },
  { id:"contract", setup:true, when:()=>!!document.querySelector("#club .card.contract"), steps:[
    ["#club .card.contract","クラブの名前・略称・色・エンブレムを決めて、契約です。"] ] },
  { id:"home", when:()=>CL.tab==="home"&&!CL.flow&&CL.paperI==null&&!!document.querySelector("#club .dk-t"), steps:[
    ["#club .chd","監督、ここがクラブの情報です。OVR はチームの強さ、資金は施設やスタジアムの改修に使えます。"],
    ["#club .tk-ask","大会の1戦目の前は、出るかどうかをうかがいます。見送ると、その枠はフレンドリーになります。"],
    ["#club .dk-t.now","次の試合のチケットです。下の半券を切ると、TRAINING → COACHING → SCOUT → TACTICS と進めて、試合に入ります。"],
    ["#club .tabbar","下のメニューで、選手の並び・カード・日程・クラブ・監督の画面を行き来できます。"],
    ["#club .tut-tile","まずは練習試合で、試合中の操作を覚えましょう。結果は記録に残りません。"] ] },
  { id:"sponsor", setup:true, when:()=>CL.tab==="home"&&!CL.flow&&!!document.querySelector("#club .sppick"), steps:[
    ["#club .sppick","スポンサーを1社選びます。試合のたびに収入が入り、ミッションを達成すると報酬の効果が始まります。"] ] },
  { id:"entry", when:()=>CL.tab==="home"&&!CL.flow&&CL.paperI==null&&!!document.querySelector("#club .tk-ask"), steps:[
    ["#club .tk-ask","大会の1戦目の前は、出るかどうかをうかがいます。見送ると、その枠はフレンドリーになります。"] ] },
  { id:"tag", when:()=>CL.tab==="home"&&!CL.flow&&CL.paperI==null&&!!document.querySelector("#club .dk-tags"), steps:[
    ["#club .dk-tags","チケットに貼ってある札は、いまのチームの状態です。試合を重ねると付いたり消えたりします。"] ] },
  { id:"mission", when:()=>CL.tab==="home"&&!CL.flow&&CL.paperI==null&&!!document.querySelector("#club .et-mis"), steps:[
    ["#club .et-mis","オーナーからの指令です。達成すると年俸が上がり、失敗すると下がります。"] ] },
  { id:"train", when:()=>CL.flow==="prep"&&CL.S.g.step==="train", steps:[
    ["#club .cab-r.m-tr","① 練習です。右で練習量を選んで、赤で決定。次に練習の種類を選びます。"],
    ["#club .pg-dots","左の窓は十字の左右で切り替わります。盤面の選手を押すと、その選手の様子が出ます。"],
    ["#club .cab-steps .cta","決まったら、右上で次の段へ進みます。"],
    ["#club .tr-meter","GROWTH が伸びしろ、STAMINA が体力の減りです。強いほど伸びますが、疲れもたまります。疲れたら休養も。"],
    ["#cpad .btn-kp","黄色の ADVICE で、わたしのおすすめに合わせられます。"] ] },
  { id:"comm", when:()=>CL.flow==="prep"&&CL.S.g.step!=="train"&&!CL.scout&&!CL.strat, steps:[
    ["#club .cab-r.m-tr","② COACHING です。個人練習・ミーティング・ラウンジ・メディカルから選んで、残りの回数だけ選手と話せます。"],
    ["#club .cab-deck","盤面の選手を押すと話せます。吹き出しの印は、話したがっている選手です。"] ] },
  { id:"scout", when:()=>CL.flow==="prep"&&CL.scout, steps:[
    ["#club .sc-view .cab-foot","③ 視察です。両チームの力の比べです。レーダーの赤い項目は、こちらが上回っている軸です。"],
    ["#club .sc-doc","わたしが相手を調べたレポートです。押すと開きます。親密度が上がると、黒塗りのところも読めるようになります。"] ] },
  { id:"strat", when:()=>CL.flow==="prep"&&CL.strat, steps:[
    ["#club .m-tc","④ TACTICS です。チームスタイルとハーフタイムの指示は、札を押して選びます。整ったら KICK OFF です。"] ] },
  { id:"squad", when:()=>CL.tab==="squad"&&!CL.flow, steps:[
    ["#sqPitch","SQUAD です。カードを指で引っ張ると、並びを入れ替えたり位置を動かしたりできます。"],
    ["#club .cab-menu","陣形・KP・セットプレイ・タグはここから。十字で選んで、赤いボタンで決定。青で戻ります。陣形を変えると、その陣形でいちばん合う並びになります。"],
    ["#cpad .btn-kp","黄色の KP を押してから盤面の選手を押すと、キープレイヤーの候補になります。試合と同じ操作です。"] ] },
  { id:"cards", when:()=>CL.tab==="cards"&&!CL.flow, steps:[
    ["#club .alb","CARDS です。試合のあとに引いたカードがここに集まります。押すと大きく見られます。"] ] },
  { id:"season", when:()=>CL.tab==="season"&&!CL.flow, steps:[
    ["#club .cl-main","SEASON です。日程と順位、大会の勝ち上がりが見られます。相手のクラブを押すと、スカウティングレポートが開きます。"] ] },
  { id:"mgr", when:()=>CL.tab==="mgr"&&!CL.flow&&!!document.querySelector("#club .md-id"), steps:[
    ["#club .md-id","MANAGER です。監督の記録と歴代の任期、秘書や設定もここにあります。"] ] },
  { id:"club", when:()=>CL.tab==="club"&&!CL.flow, steps:[
    ["#club .dk-card","CLUB です。クラブの成績がここにまとまっています。スタジアム・施設・スポンサー・トロフィーは、押すとくわしく見られます。"] ] } ];
/** 練習試合の案内(→docs/36 §36.3)。try … その操作をすると次へ */
const TUT_MATCH=[
  ["#cards","練習試合です。盤面のカードを指で引っ張ると、その位置で戦います。1人動かしてみましょう。","move"],
  ["#cards","後ろに見える暗い札が、相手の選手です。赤いほど、危ない所で空いています。近くに味方を寄せて塞ぎましょう。逆に、こちらは相手のいない所で待たせると、いい形で撃てます。"],
  ["#pad .cross","十字の戦術ボタンです。上が中央突破、左右がサイド攻撃、真ん中がプレス、下がカウンター。試合の流れに合わせて押します。押してみましょう。","ins"],
  ["#btnKp","KP ボタンを押してから選手のカードを押すと、その選手がキープレイヤーになり、試合のスタイルが替わります。"],
  ["#btnShoot","SHOOT は、押しておくと次のチャンスで撃ちます。もう一度押すと取り消し。押してみましょう。","shoot"],
  ["#btnKeeper","KEEPER は、キーパーへの指示です。前に出て守るか、ゴールを守るか。"],
  ["#bench","控えです。控えのカードを盤面の選手に重ねると、交代できます。"],
  ["","では、キックオフです! 試合が終わったら、クラブハウスに戻りましょう。"] ];
const TUT={ on:false, steps:null, i:0, done:null, wait:null, id:null };
const tutState=S=>S.tut||(S.tut={ seen:{}, off:false, match:false });
/** showClub のたびに呼ぶ。初めての場面なら案内を出す */
function tutCheck(){
  const S=CL.S; if(!S||TUT.on||CL.am)return;
  const T=tutState(S); if(T.off||S.termOver||(S.sec&&!S.sec.chosen))return;
  const ready=!!(S.mgr&&S.club&&S.biz&&S.biz.sp);   // 登録が済む前は setup の場面だけ(→docs/36 §36.6)
  if(document.querySelector("#club .kmodal")||(typeof SC!=="undefined"&&SC.el&&/\bon\b/.test(SC.el.className))||CL.chat)return;
  const sc=TUT_CLUB.find(x=>!T.seen[x.id]&&(ready||x.setup)&&x.when());
  if(!sc)return;
  setTimeout(()=>{ if(TUT.on||T.seen[sc.id]||!sc.when()||(typeof SC!=="undefined"&&SC.el&&/\bon\b/.test(SC.el.className)))return;   // 待つ間にタイトルなどの場面が出ていたら、次の機会に
    T.seen[sc.id]=1;
    const st=sc.steps.filter(s=>!s[0]||document.querySelector(s[0]));
    if(st.some(s=>s[0]==="#club .dk-t.entry"))T.seen.entry=1;   // HOME の案内でエントリーを話したら、あとで同じことを言わない
    persist(S);
    tutRun(st.map(s=>({ sel:s[0], text:s[1] })),sc.id,null); },450);   // 画面の入りの動きが済んでから
}
/** 案内を順に出す。fin … 終わったら(飛ばしても)呼ぶ */
function tutRun(steps,id,fin){
  if(!steps.length){ if(fin)fin(); return; }
  Object.assign(TUT,{ on:true, steps, i:0, done:fin, id }); document.body.classList.add("tut-on");   // 案内の間は準備の秘書のアドバイスを隠す(→docs/36 §36.5)
  let el=document.getElementById("tut");
  if(!el){ el=document.createElement("div"); el.id="tut"; document.body.appendChild(el);
    el.addEventListener("click",e=>{
      if(e.target.closest("[data-tut=skip]")){ tutEnd(); return; }   // SKIP はその場面だけ(→docs/36 §36.5)
      if(!TUT.wait||e.target.closest(".tut-say"))tutNext(); }); }
  tutDraw();
}
function tutDraw(){
  const el=document.getElementById("tut"), st=TUT.steps[TUT.i], S=CL.S; if(!el||!st)return;
  const tg=st.sel?document.querySelector(st.sel):null;
  if(tg){ const r0=tg.getBoundingClientRect(); if(r0.bottom<0||r0.top>innerHeight)tg.scrollIntoView({ block:"center" }); }
  const r=tg?tg.getBoundingClientRect():null, pad=6, low=r&&r.top+r.height/2>innerHeight*0.55;
  TUT.wait=st.wait||null;
  el.className="on"+(TUT.wait?" try":"")+(low?" top":"");
  el.innerHTML=(r?'<i class="tut-hole" style="left:'+(r.left-pad)+'px;top:'+(r.top-pad)+'px;width:'+(r.width+pad*2)+'px;height:'+(r.height+pad*2)+'px"></i>':'<i class="tut-dim"></i>')+
    '<div class="tut-say">'+(typeof secAv==="function"&&S?secAv(S):'')+'<div><b>'+(S?secOf(S).name:'')+'</b><p>'+st.text+'</p>'+
    '<span class="tut-ft"><small>'+(TUT.i+1)+' / '+TUT.steps.length+'</small>'+(TUT.wait?'<em>やってみる</em>':'')+'<u>TOUCH</u></span></div>'+
    '<button class="tut-skip" data-tut="skip">SKIP</button></div>';
}
function tutNext(){
  TUT.i++;
  if(TUT.i<TUT.steps.length){ tutDraw(); return; }
  tutEnd();
}
function tutEnd(){
  const el=document.getElementById("tut"); if(el){ el.className=""; el.innerHTML=""; } document.body.classList.remove("tut-on");
  const f=TUT.done; Object.assign(TUT,{ on:false, steps:null, done:null, wait:null, id:null });
  if(f)f();
}
/** 設定の「チュートリアルを出さない」: 残りを全部止める(「もう一度見る」で戻る) */
function tutSkipAll(){
  if(CL.S){ const T=tutState(CL.S); T.off=true; persist(CL.S); }
  tutEnd();
}
/** 「やってみる」の操作をしたら次へ */
function tutAct(k){ if(TUT.on&&TUT.wait===k)setTimeout(tutNext,350); }
/** 設定の「チュートリアルをもう一度見る」 */
function tutReplay(S){ S.tut={ seen:{}, off:false, match:false, again:true }; }   // again … 見直したときは試合数に関係なく練習試合の札を出す(→docs/36 §36.1)
/** HOME の練習試合の札 */
function tutTileHtml(){
  const S=CL.S, T=tutState(S); if(T.off||T.match||S.termOver||(!T.again&&((S.career&&S.career.length)||S.played>=5)))return "";   // 1任期目の初めの5試合だけ(→docs/47 A1)
  return '<section class="tile tut-tile"><div><small>TUTORIAL MATCH</small><b>練習試合で操作を覚える</b></div>'+
    '<button class="btn btn-main" data-act="tutgo">練習試合</button><button class="btn btn-sub" data-act="tutno">今はしない</button></section>';
}
/** 練習試合を始める(次の試合の相手と。結果は記録に残さない) */
function tutMatchStart(){
  const S=CL.S, fx=CL.fx, m=fixtureMatch(S,fx);
  hideClub();
  newMatch(m.home,m.away,(m.seed^0x5a5a)>>>0,m.opts,{ title:"TUTORIAL MATCH", en:{ name:"TUTORIAL MATCH", round:"" }, tut:true, career:false });
  closeOverlay(); setPlaying(false);
  setTimeout(()=>tutRun(TUT_MATCH.map(s=>({ sel:s[0], text:s[1], wait:s[2] })),"match",()=>{
    overlay("KICK OFF",'<small class="en">TUTORIAL MATCH</small>',TUNING.play.capKick,()=>setPlaying(true)); }),300);
}
/** 練習試合が終わった */
function tutMatchEnd(){
  const S=CL.S; tutState(S).match=true; persist(S);
  showClub();
  setTimeout(()=>{ if(!TUT.on)tutRun([{ sel:"#club .dk-t.now", text:"お疲れさまでした。本番は、チケットの半券を切ってください。結果は記録に残ります。" }].filter(s=>document.querySelector(s.sel)),"matchEnd",null); },500);   // 締めの一言(→docs/36 §36.5)
}
/** 練習試合のハーフタイム(→docs/36 §36.5)。案内の間は残り時間を止める。パネルが裏(TACTICS)に返ってから話す */
function tutHalftime(){
  setTimeout(()=>tutRun([
    { sel:"#hf .hf-g", text:"ハーフタイムです。指示を1つ選ぶと、後半はその能力が上がります。効く選手は盤面で光ります。" },
    { sel:"#hf .hf-b .hf-tb", text:"前半のスタッツは、パネルの裏表です。いつでも返して見比べられます。" },
    { sel:"#hfGo", text:"決めたら「後半へ」。本番では、時間が来るとそのまま後半に入ります。" }].filter(s=>document.querySelector(s.sel)),"ht",null),TUNING.ht.flip+900);
}
/* 試合中の「やってみる」: 盤面のカードを動かした・十字のボタン・SHOOT */
document.addEventListener("pointerup",()=>{ if(TUT.on&&typeof BD!=="undefined"&&BD.drag&&BD.drag.moved&&!BD.drag.bench)tutAct("move"); },true);
document.addEventListener("click",e=>{ if(!TUT.on||!e.target.closest)return;
  if(e.target.closest("#pad .cross .btn"))tutAct("ins"); else if(e.target.closest("#btnShoot"))tutAct("shoot"); },true);
