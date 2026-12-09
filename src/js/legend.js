/**
 * 隠しイベント: レジェンドチームとの一戦(→docs/44)。
 * 招待状: 伝説の OB に会ったあと(S.obSeed)にチャンピオンズトロフィー(CT)かインターナショナルクラブチャンピオンシップ(ICC)を獲る。
 *   OB に会っていなくても、CT・ICC を獲ったときにまれに届く。任期に1回(勝っても負けても)
 * 試合: 記録に残らない一戦(練習試合と同じ)。勝てばレジェンドパック3枚
 * 前半(lmState / lmOnTitle / lmTeamOf / lmPack)は DOM に触らない。後半(lm…Html / lmMatchStart / lmMatchEnd)は画面
 */
const lmState=S=>{ const Z=S.lm||(S.lm={ inv:null, done:0, won:{} }); if(!Z.off)Z.off={}; return Z; };
/** 正規の道(→docs/53 §53.3): 解放したレガシー(レジェンドの軌跡を終えた主役)の、元の伝説のチーム */
function lmLegacyTeams(S){
  const D=S.story&&S.story.done||{}, L=typeof LEGEND_CLUBS!=="undefined"?LEGEND_CLUBS.map(c=>c[0]):[];
  return Object.keys(D).filter(id=>D[id]).map(id=>({ hero:id, team:id.slice(0,3).toUpperCase() })).filter(x=>L.includes(x.team)&&TEAMS[x.team]);
}
/** 挑む伝説のチーム(まだ勝っていないチームから。全部勝っていれば最初のチーム) */
function lmTeamOf(S){
  const L=typeof LEGEND_CLUBS!=="undefined"?LEGEND_CLUBS.map(c=>c[0]).filter(id=>TEAMS[id]):[]; if(!L.length)return null;
  return L.find(id=>!lmState(S).won[id])||L[0];
}
/** 大会を獲ったとき(applyResult から)。CT・ICC なら招待状を立てる */
function lmOnTitle(S,comp,out){
  const K=TUNING.lm, Z=lmState(S);
  if(Z.inv||S.termOver)return;
  // 正規の道: 秘書が最良のパートナーなら、解放したレガシーのチームごとに抽選(1チームにつき任期に1度)
  if(typeof secLv==="function"&&secLv(S)>=K.secLv){
    const rng=mulberry32((S.seed^hashStr("lmo:"+S.term+":"+S.played+":"+comp))>>>0);
    for(const x of lmLegacyTeams(S)){
      if(Z.off[x.team]===S.term)continue;
      if(rng()<K.offP){ Z.off[x.team]=S.term; Z.inv={ team:x.team, term:S.term, hero:x.hero };
        out.push("✉ "+secOf(S).name+" が、伝説の一戦の話を持ってきた"); return; } } }
  if(!K.comps.includes(comp)||Z.done===S.term)return;
  const rare=mulberry32((S.seed^hashStr("lm:"+S.term+":"+S.played))>>>0)()<K.rareP;
  if(!S.obSeed&&!rare)return;
  const team=lmTeamOf(S); if(!team)return;
  Z.inv={ team, term:S.term, ob:!!S.obSeed };
  out.push("✉ 伝説の OB から、一通の招待状が届いた");
}
/** レジェンドパック: 1枚は勝った伝説のチームから確定。残り2枚は packA の率でオールタイムレジェンド、ほかはふつうの抽選 */
function lmPack(S,team){
  const K=TUNING.lm, T=TEAMS[team], rng=mulberry32((S.seed^hashStr("lmp:"+S.term+":"+team))>>>0), pick=a=>a[Math.floor(rng()*a.length)];
  const own=T.xi.concat(T.bench), all=POOL.filter(id=>CARDS[id].rar==="A"), ids=[pick(own)];
  for(let i=0;i<2;i++)ids.push(rng()<K.packA?pick(all):drawCard(S,"lm"+i));
  return ids.map(id=>{ const isNew=!S.coll[id]; S.coll[id]=(S.coll[id]||0)+1; return { id, isNew }; });
}

/* ---- 画面 ---- */
/** HOME の招待状(秘書の札) */
function lmInviteHtml(){
  const S=CL.S, Z=lmState(S); if(!Z.inv||S.termOver)return "";
  const T=TEAMS[Z.inv.team];
  return '<section class="sec sec-ev lm-inv">'+secAv(S)+'<div><b class="sec-nm">'+secOf(S).name+'<em class="sec-tag lm">LEGEND</em></b>'+
    '<p>'+(Z.inv.hero?'監督、'+nameOf(CARDS[Z.inv.hero])+'さんの昔の仲間たちが、一戦を望んでいるそうです。わたしから、ぜひにとお願いしておきました。':Z.inv.ob?'あの伝説の OB から、招待状が届きました。「約束どおり、わたしの昔の仲間たちと一戦、どうだろう」とのことです。':'差出人のない招待状が届きました。「頂点に立ったクラブへ。伝説と一戦、交えてみないか」……。')+'</p>'+
    '<p class="lm-vs"><b>LEGEND MATCH</b> '+teamNameOf(T)+' <small>'+(T.season||"")+'</small></p>'+
    '<div class="sec-ch"><button class="btn ch" data-act="lmgo">挑む</button></div></div></section>';
}
/** レジェンドマッチを始める。相手は全盛期(成長グラフの上限・全軸の金色・レア KP) */
function lmMatchStart(){
  const S=CL.S, Z=lmState(S); if(!Z.inv)return;
  const team=Z.inv.team, fx={ opp:team, kind:"cup", comp:"FR", no:0, label:"" }, home=playerDef(S,fx), away=oppDefOf(S,fx), mx=TUNING.grow.graph.max;
  away.graph={ O:mx, D:mx, R:mx, C:mx, S:mx, P:mx, gold:{ O:true, D:true, R:true, C:true, S:true, P:true } }; away.rareOpp=true;
  const seed=(S.seed^hashStr("lmm:"+S.term))>>>0, T=TEAMS[team];
  sceneMatchup(fx,()=>{
    sceneHide(); hideClub();
    newMatch(home,away,seed,{ final:true },{ title:"LEGEND MATCH", en:{ name:"LEGEND MATCH", round:teamNameOf(T)+" "+(T.season||"") }, lm:true, team, career:false });
  });
  const el=SC.el; el.classList.add("lm");   // 対戦カードを黒と金に
  const band=el.querySelector(".vs-band"); if(band)band.innerHTML='<i>ALL-TIME</i><b>LEGEND MATCH</b><em>'+(T.season||"")+'</em>';
}
/** 試合が終わった(main.js の FULL TIME から)。勝てばレジェンドパック。勝っても負けても、任期に1回 */
function lmMatchEnd(M){
  const S=CL.S, Z=lmState(S), team=G.meta.team, win=M.home.score>M.away.score||(M.pso&&M.pso[0]>M.pso[1]);
  const off=!!(Z.inv&&Z.inv.hero); Z.inv=null; if(!off)Z.done=S.term;   // 正規の道は「任期に1回」に数えない
  if(!win){ persist(S); showClub(); setTimeout(()=>infoBar(["✉ 伝説の OB「いい試合だった。また挑みに来てくれ」"]),300); return; }
  Z.won[team]=true;
  const got=lmPack(S,team); persist(S);
  infoBar(["🏆 伝説を破った! レジェンドパックを開ける"]);
  const next=i=>{ if(i>=got.length){ sceneHide(); showClub(); return; } sceneCard(got[i].id,got[i].isNew,()=>next(i+1)); };
  next(0);
}
