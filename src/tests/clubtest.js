// クラブ運営の検証。 node clubtest.js [任期の数]
//   ① 世界    相手クラブが毎回同じに作られ、強さの段が実際の強さになっている
//   ② 日程    43試合で1周し、本家の並びどおり
//   ③ PK戦    必ず決着が付く
//   ④ 任期    100試合を最後まで回せる。順位表と大会が壊れない
//   ⑤ 保存    書いて読んで、同じ続きになる
//   ⑥ 育成    練習・ラウンジ・ミーティング・★・覚醒・連携・モチベーション
const E=require("./_setup.js").load();
const TERMS=+process.argv[2]||6;
let fail=0;
const check=(name,ok,detail)=>{
  console.log((ok?"  ok   ":"  FAIL ")+name+(detail?"  "+detail:""));
  if(!ok)fail++;
};
const f2=v=>v.toFixed(2), pc=v=>(v*100).toFixed(1)+"%";

// ---------- ① 世界 ----------
console.log("① 世界(相手クラブ)");
const S0=E.newCareer(2026), W=E.worldOf(S0);
{
  const snap=id=>JSON.stringify([E.TEAMS[id],E.TEAMS[id].xi.map(c=>E.CARDS[c])]);
  const a=snap("c07"); E.genWorld(2026); const b=snap("c07"); E.genWorld(999); const c=snap("c07");
  E.genWorld(2026);
  check("同じたね → 同じクラブ / 違うたね → 別のクラブ",a===b&&a!==c);
  check("相手は32クラブ(架空 15 + ロッソ + 実在 16)",W.clubs.length===32,W.clubs.length+"クラブ");
  let ok=true, names=new Set(), n=0;
  for(const id of W.clubs){
    const t=E.TEAMS[id], all=t.xi.concat(t.bench);
    if(t.real)continue;                          // 実在クラブは ⑦ で見る
    if(all.length!==16||E.CARDS[t.xi[0]].pos!=="GK"||!t.xi.includes(t.kp))ok=false;
    for(const cid of all){
      const cd=E.CARDS[cid]; n++; names.add(cd.name);
      if(!cd||!E.SKILLS[cd.skill]||!E.STYLES[E.SKILLS[cd.skill].style])ok=false;
      for(const k of ["off","def","tec","pow","spd","sta"])if(!(cd[k]>=1&&cd[k]<=20))ok=false;
    }
    if(!t.links.every(l=>t.xi.includes(l[0])&&t.xi.includes(l[1])&&l[2]>=1&&l[2]<=3))ok=false;
    if(!all.some((cid,i)=>i>=11&&E.CARDS[cid].pos==="GK"))ok=false;
  }
  check("どのクラブも16枚・GK2人・スキルと KP と連携が正しい(架空クラブ)",ok,n+"枚");
  check("生成した選手名はクラブをまたいで重ならない(架空クラブ)",names.size===n,names.size+"/"+n);
  // 強さの段: 段が上のクラブが実際に勝つこと
  const byTier=t=>W.clubs.filter(id=>E.tierOf(id)===t);
  const vs=(ta,tb,N)=>{ let pts=0;
    for(let i=0;i<N;i++){
      const a=byTier(ta)[i%byTier(ta).length], b=byTier(tb)[i%byTier(tb).length];
      const M=E.simulateMatch(E.makeTeamDef(a,true),E.makeTeamDef(b,true),7000+i);
      pts+=M.home.score>M.away.score?3:M.home.score===M.away.score?1:0;
    }
    return pts/N; };
  const p51=vs(5,1,600), p31=vs(3,1,120), p53=vs(5,3,120), p33=vs(3,3,120);
  console.log("    1試合あたりの勝点  段5対段1 "+f2(p51)+" / 段3対段1 "+f2(p31)+" / 段5対段3 "+f2(p53)+" / 段3対段3 "+f2(p33));
  check("段が上のクラブほど勝つ",p51>p31&&p31>p33&&p53>p33);
  check("ただし番狂わせは起きる(段5対段1でも勝点 3 未満、段5対段3 は 2.95 未満。グラフの上乗せで差が開いた。→docs/55 §55.9)",p51<3&&p53<2.95);
}

// ---------- ② 日程 ----------
console.log("② 日程");
{
  check("1周は43試合",E.SCHED.length===43,E.SCHED.length+"試合");
  check("リーグは14節",E.SCHED.filter(s=>s[0]==="LG").length===14);
  check("並びの頭は プレシーズンカップ3試合 → リーグ2節 → W4",
    E.SCHED.slice(0,6).map(s=>s[0]).join(",")==="PRE,PRE,PRE,LG,LG,W4");
  const cnt={}; E.SCHED.forEach(s=>cnt[s[0]]=(cnt[s[0]]||0)+1);
  check("どの大会も、定義した試合数だけ枠がある",E.CUP_IDS.every(id=>cnt[id]===E.COMPS[id].stages.length));
  const ids=["me","a","b","c","d","e","f","g"], seen={};
  let ok=true;
  for(let r=0;r<14;r++){
    const round=E.leagueRound(ids,r), flat=round.flat();
    if(new Set(flat).size!==8)ok=false;
    round.forEach(p=>{ const k=p[0]+">"+p[1]; seen[k]=(seen[k]||0)+1; });
  }
  check("リーグは毎節全員が1試合ずつ、どの組もホームとアウェイで1回ずつ",
    ok&&Object.keys(seen).length===56&&Object.values(seen).every(v=>v===1));
}

// ---------- ③ PK戦 ----------
console.log("③ PK戦");
{
  let n=0, bad=0, kicks=0, hw=0;
  for(let i=0;i<400;i++){
    const M=E.simulateMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),90000+i,{ ko:true });
    if(M.home.score===M.away.score){
      n++; if(!M.pso||M.pso[0]===M.pso[1])bad++;
      else{ kicks+=M.events.filter(e=>e.type==="pso").length; if(M.pso[0]>M.pso[1])hw++; }
    }else if(M.pso)bad++;
  }
  check("同点の試合だけ PK 戦になり、必ず決着が付く",n>40&&bad===0,n+"試合 / 平均 "+f2(kicks/n)+"本 / ホーム勝ち "+pc(hw/n));
  const a=E.simulateMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),90007,{ ko:true });
  const b=E.simulateMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),90007,{ ko:true });
  check("同じたねなら PK 戦も同じ",JSON.stringify(a.pso)===JSON.stringify(b.pso));
  const c=E.simulateMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),90007,{ ko:true, agg:[3,0] });
  check("2試合制は合計で見る(第1試合で差があれば PK 戦にならない)",!c.pso||c.home.score+3===c.away.score);
  const d=E.simulateMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),90007);
  check("勝ち抜き戦でなければ PK 戦は無い",!d.pso);
}

// ---------- ④ 任期を回す ----------
console.log("④ 任期("+TERMS+"任期ぶん。自分のクラブも監督まかせで回す)");
/**
 * 育成の方針(検証用): 練習は順に回し、疲れていなければ普通、疲れていれば軽め。
 * コミュニケーションは3回: ★突破 > やる気の落ちた選手 > 黄金線の兆し > KP の特殊能力 > 連携 > 個人練習
 */
function develop(S,log,intensity){
  // 秘書の勧めどおり、たまる疲れの段2の先発が4人を超えたら休養(→docs/72)
  if(S.g.step==="train"&&intensity==null&&E.tiredStarters(S)>=E.TUNING.voice.manyTired)(log||[]).push(...E.doRest(S));
  if(S.g.step==="train"){
    const lv=intensity!=null?intensity:E.teamFatigue(S)>0.08?0:1;
    (log||[]).push(...E.doTraining(S,S.played%6,lv));
  }
  for(let k=0;k<3&&S.g.step==="comm";k++)commOnce(S,log);
}
// 検証用の方針(→docs/08 §8.5 の遊び方): 育てる選手を絞って集中させる。
//   ★突破の話 → ミーティング / 先発の絶不調 → 声かけ / 3回目は連携(ラウンジ) / それ以外は「育てる選手」に集中
const FOCUS=["h10","h08","h04","h07","h02"];
// 兆しが出たら(あとはフレンドリーマッチで勝つのを待つだけなので)次の選手へ移る
const waiting=g=>(g.is===5||g.q)&&(g.ss===5||g.sq);
const focusOf=S=>FOCUS.find(id=>S.g.pl[id]&&!waiting(S.g.pl[id]));
function commOnce(S,log){
  const xi=E.squadXi(S), out=log||[];
  const ready=Object.keys(S.g.pl).find(id=>E.spReady(S,id));
  if(ready){ out.push(...E.doMeeting(S,ready,E.persOf(ready)).lines); return; }
  const iready=Object.keys(S.g.pl).find(id=>E.indReady(S,id));   // 個人練習の★突破(→docs/14 §14.201)
  if(iready){ out.push(...E.doIndTrain(S,iready,E.indBest(S,iready)).lines); return; }
  const low=xi.find(id=>S.g.pl[id].mot<=1);
  if(low){ out.push(...E.doTalk(S,low).lines); return; }
  if(S.g.cn===2){
    // 太線の組は黄金線の兆しを、そうでなければ相性が悪くて自然には育たない組を育てる
    let pair=null;
    for(let a=0;a<xi.length&&!pair;a++)for(let b=a+1;b<xi.length&&!pair;b++){
      const l=E.linkOf(S,xi[a],xi[b]); if(l.lv===2&&!l.gold)pair=[xi[a],xi[b]]; }
    for(let a=0;a<xi.length&&!pair;a++)for(let b=a+1;b<xi.length&&!pair;b++){
      const l=E.linkOf(S,xi[a],xi[b]); if(l.lv<2&&E.compatOf(xi[a],xi[b])<2)pair=[xi[a],xi[b]]; }
    if(pair){ out.push(...E.doLounge(S,pair[0],pair[1],E.LOUNGE_BEST[E.compatOf(pair[0],pair[1])]).lines); return; }
  }
  const id=focusOf(S)||xi.slice().sort((a,b)=>S.g.pl[a].is-S.g.pl[b].is)[0], g=S.g.pl[id];
  if(g.is<4||(g.is===4&&!g.q))out.push(...E.doIndTrain(S,id).lines);
  else if(g.ss<5&&!g.sq)out.push(...E.doMeeting(S,id,E.persOf(id)).lines);
  else out.push(...E.doIndTrain(S,id).lines);
}
function playOne(S,W,decline,opt){
  opt=opt||{};
  if(!opt.noDev)develop(S,opt.log,opt.intensity);
  let fx=E.nextFixture(S,W);
  if(decline&&fx.canDecline&&decline(fx)){ E.declineCup(S,fx.comp); fx=E.nextFixture(S,W); }
  const m=E.fixtureMatch(S,fx);
  m.home.cpu=true;
  const starters=m.home.xi.map(x=>x.card.id);
  const M=E.simulateMatch(m.home,m.away,m.seed,m.opts);
  const layout={}; M.home.players.forEach(p=>layout[p.id]=[p.b.h,p.b.x]);
  const onPitch=M.home.players.map(p=>p.id), played=[...new Set(starters.concat(onPitch))];
  const lines=E.applyResult(S,W,fx,{ hg:M.home.score, ag:M.away.score, pso:M.pso, layout, kp:M.home.kp,
    played, onPitch, starters, volt:E.voltTagRes(M), subs:M.home.subs, kpCh:M.events.filter(e=>e.type==="kp"&&e.side==="H").length,
    inj:M.events.filter(e=>e.type==="injury"&&e.side==="H").map(e=>e.by) });
  if(S.g.prop&&S.g.prop.src==="rate")E.answerProposal(S,0);   // 好採点の特性の4択は、いちばん合う特性を選ぶ(→docs/23 §23.13 B)
  return { fx, M, lines };
}
{
  const S=E.newCareer(2026), W=E.worldOf(S);
  const kinds={ league:0, cup:0, friendly:0 }, comps={}, tot={ w:0, d:0, l:0, titles:0, money:0 };
  let ok=true, why="", cupsSeen=new Set(), grades=[], psoN=0, tableOk=true;
  for(let term=1;term<=TERMS;term++){
    let n=0;
    while(!S.termOver){
      const cyc=S.cyc, slot=S.slot;
      const r=playOne(S,W);
      n++; kinds[r.fx.kind]++; comps[r.fx.comp]=(comps[r.fx.comp]||0)+1;
      if(r.fx.kind==="cup")cupsSeen.add(r.fx.comp);
      if(r.M.pso)psoN++;
      if(r.fx.ko&&r.M.home.score+(r.fx.agg?r.fx.agg[0]:0)===r.M.away.score+(r.fx.agg?r.fx.agg[1]:0)&&!r.M.pso){ ok=false; why="決着なし"; }
      if(r.fx.no!==n){ ok=false; why="試合番号"; }
      if(n>200){ ok=false; why="終わらない"; break; }
      // 順位表: 全クラブの試合数が揃い、勝点の合計が合う
      if(S.cyc===cyc&&r.fx.kind==="league"){
        const t=S.league.table, ps=Object.values(t);
        if(!ps.every(x=>x.p===S.league.done))tableOk=false;
        if(ps.reduce((s,x)=>s+x.gf-x.ga,0)!==0)tableOk=false;
        if(ps.reduce((s,x)=>s+x.w,0)!==ps.reduce((s,x)=>s+x.l,0))tableOk=false;
      }
    }
    if(n!==E.TUNING.club.termLen){ ok=false; why="試合数 "+n; }
    console.log("    第"+term+"任期  "+S.rec.w+"勝"+S.rec.d+"分"+S.rec.l+"敗  得失 "+S.rec.gf+"-"+S.rec.ga+
      "  リーグの格 "+S.grade+"  賞金 "+S.money.toFixed(0)+"億  タイトル "+S.titles.filter(t=>t.term===term).map(t=>t.comp).join(",") );
    tot.w+=S.rec.w; tot.d+=S.rec.d; tot.l+=S.rec.l; grades.push(S.grade);
    if(S.tend)console.log("      称号 "+E.titleOf(S.tend.title).name+"  年俸 "+S.tend.salary+"億(累計 "+S.tend.total+")  施設 "+S.tend.fac+
      "  ついてくる "+S.tend.follow.length+"人  次の格 "+S.tend.grade);
    E.startNextTerm(S,W);
  }
  console.log("    試合の内訳  リーグ "+kinds.league+" / カップ "+kinds.cup+" / フレンドリー "+kinds.friendly+
    "  PK戦 "+psoN+"回  出た大会: "+[...cupsSeen].join(" "));
  check("どの任期も100試合で終わり、決着の付かない勝ち抜き戦が無い",ok,why);
  check("順位表が壊れない(試合数が揃う・得失点の合計が0・勝ちと負けの数が同じ)",tableOk);
  check("リーグが1任期に 14節 × 2周 + 途中まで",kinds.league/TERMS>=28&&kinds.league/TERMS<=42,f2(kinds.league/TERMS)+"試合/任期");
  check("フレンドリーマッチが任期の2〜6割(覚醒と黄金連携の機会)",kinds.friendly/TERMS>=20&&kinds.friendly/TERMS<=60,
    f2(kinds.friendly/TERMS)+"試合/任期");
  check("格の高い大会にも出られる(B 以上に1つは出ている)",["W4","CONTI","CT","ICC","CSC","JT"].some(c=>cupsSeen.has(c)),
    [...cupsSeen].join(" "));
  // 資金は任期ごとに元に戻る(本家と同じく別のクラブへ移る。→docs/08 §8.12)。稼いだ額は歴代の記録に残る
  const earned=S.career.map(c=>c.money||0);
  check("タイトルが積み上がり、稼いだ資金は任期ごとに歴代へ残る",S.titles.length>0&&earned.length>0&&earned.every(v=>v>0),S.titles.length+"個 / 任期ごと "+earned.join("・")+"億");
  const wr=tot.w/(tot.w+tot.d+tot.l);
  // 1任期(100試合)だけだと、たねによって 33〜53% に散る(平均44%)。少ない任期では下の端を広げる
  const wrLo=TERMS<3?0.28:0.35;
  check("監督まかせの勝率が "+Math.round(wrLo*100)+"〜75%(簡単すぎず、勝てなさすぎない)",wr>=wrLo&&wr<=0.75,pc(wr));
}

{ // クラブオファー(→docs/16): 3つ・地域は重ならない・格は監督の格に見合う・選ぶとクラブの状態が決まる・期待と指令が年俸に効く
  console.log("  クラブオファー");
  const S=E.newCareer(606), W=E.worldOf(S), L=E.offersOf(S);
  check("オファーは3つ、地域は重ならず、同じ任期なら同じ",L.length===3&&new Set(L.map(o=>o.region)).size===3&&
    JSON.stringify(E.makeOffers(E.newCareer(606)))===JSON.stringify(L),L.map(o=>o.name).join(" / "));
  let lvs=[], rare=0;
  for(let i=0;i<400;i++){ const T=E.newCareer(7000+i); E.offersOf(T).forEach(o=>{ lvs.push(o.lv); if(o.rare)rare++; }); }
  const avg=lvs.reduce((s,x)=>s+x,0)/lvs.length, hi=lvs.filter(x=>x>=4).length/lvs.length;
  check("1任期目のオファーは弱小〜中堅が中心(格の平均 1〜2、格4以上は 5% 未満。レアを除く)",avg>=1&&avg<=2.3&&hi<0.05,"平均 "+avg.toFixed(2)+" / 格4以上 "+(hi*100).toFixed(1)+"%");
  check("レアオファーはまれ(1任期目は3択のうち1つが 5% ほど)",rare/400>0.02&&rare/400<0.09,(rare/400*100).toFixed(1)+"%");
  const mk=(lv,reg,rare,seed)=>{ let a=seed||1; return E.mkOffer(S,()=>{ a=(a*1103515245+12345)%2147483648; return a/2147483648; },lv,reg,rare); };
  const eu=mk(3,"eu"), sa=mk(3,"sa");
  check("地域の特色: 欧州はスタジアム、南米は練習場が育ち、得意な軸(OFE・TEC)が高い",
    eu.stad>sa.stad&&sa.fac.train>eu.fac.train&&eu.graph.O>=eu.graph.R&&sa.graph.R>=sa.graph.O,"欧州 "+eu.name+" / 南米 "+sa.name);
  const mega=mk(6,"eu"), weak=mk(1,"as");
  check("規模: メガは1部・ファンと資金が多く・期待も指令も多い",mega.div===1&&mega.fans>weak.fans*3&&mega.money>weak.money&&mega.target>weak.target&&mega.misP>weak.misP,
    mega.name+" ファン "+mega.fans+" / "+weak.name+" ファン "+weak.fans);
  const ri=mk(4,"af","rising"), tr=mk(2,"eu","trad");
  check("新興クラブは1部級で期待が低く、伝統的クラブは2〜3部級で期待が高い",ri.div===1&&ri.expLv<ri.lv&&tr.div>=2&&tr.expLv>tr.lv);
  check("成長グラフの初めは対の器に収まり、MAX・金色からは始まらない",[eu,sa,mega,weak,ri,tr].every(o=>Object.keys(o.graph).every(a=>o.graph[a]>=0&&o.graph[a]<100&&o.graph[a]+o.graph[E.AXIS_PAIR[a]]<=E.graphCap(S))));
  S.coffers=[mega]; E.pickOffer(S,W,0);
  check("選ぶと、リーグの格・ファン・資金・スタジアム・施設・成長グラフがそのクラブのものになる",
    S.grade===3&&S.biz.fans===mega.fans&&S.money===mega.money&&S.money0===mega.money&&S.biz.stad===mega.stad&&S.g.graph.O===mega.graph.O&&!!S.biz.offers&&S.league.clubs.length===8);
  // 1任期を回して、期待と指令が年俸に入る
  S.club=E.defaultClub();
  while(!S.termOver)playOne(S,W);
  const e=S.tend;
  check("任期の終わりに、年俸を評価で上げ下げし、クラブの目標・指令の結果を年俸に直接掛ける(→docs/28)",e.exp&&e.exp.target===mega.target&&Math.abs(e.exp.prize-S.ts.prize)<1&&
    e.mis.length>0&&e.payEv===E.nextPay(e.pay0,e.ev)&&e.salary===E.missionPay(e.pay0,e.payEv,e.exp.ok,e.mis.map(m=>m.ok)),
    "獲得 "+e.exp.prize+" / 期待 "+e.exp.target+" ・ 指令 "+e.mis.map(m=>(m.ok?"○":"×")+m.v).join(" ")+" ・ 年俸 "+e.salary+"億");
  E.startNextTerm(S,W);
  check("次の任期はクラブを選び直す(オファーが届く)",!S.cprof&&!S.club&&E.offersOf(S).length===3);
  const M=E.migrate(JSON.parse(JSON.stringify(Object.assign({},S,{ cprof:undefined, club:E.defaultClub() }))));
  check("古いセーブ(途中の任期)は、オファーを出さずに続ける",M.cprof&&M.cprof.legacy===true);
}

{ // Div 制(→docs/19): 最終節で昇格・降格を知らせ、周の終わりに反映。優勝は Div ごと
  console.log("  Div 制");
  const S=E.newCareer(515), W=E.worldOf(S); S.grade=2; S.league=E.newLeague(S,W); S.cups=E.newCups();
  let lines=[], n=0; const on=S.sq.slice(0,11);
  // 最終節はその周の最後の試合(結果のあと次の周に切り替わる)ので、知らせの行で見る
  while(S.cyc===1&&n<80){ const fx=E.nextFixture(S,W); const r=E.applyResult(S,W,fx,{ hg:0, ag:3, played:on, onPitch:on, starters:on }); if(r.some(x=>/^(⬆|⬇|🛡|➡) /.test(x)))lines=r; n++; }
  check("最下位で終えた最終節に降格の知らせ",lines.some(x=>/^⬇ 降格/.test(x)),lines.filter(x=>/^(⬆|⬇|🛡|➡)/.test(x)).join(" "));
  check("周の終わりに 2nd Div へ下がる",S.grade===1&&E.COMPS.LG.name.includes("2nd Div"),E.COMPS.LG.name);
  const T=E.newCareer(516), TW=E.worldOf(T); T.grade=3; T.league=E.newLeague(T,TW);
  const prem=T.league.clubs.filter(c=>c!=="me").map(c=>E.tierOf(c));
  check("Premier Div はメガクラブ(段4・5)ばかり",prem.every(x=>x>=4)&&prem.filter(x=>x===5).length>=5,prem.join(","));
}

{ // トーナメント(→docs/20): 組み合わせは出場が決まった時点で全部。勝ち上がったクラブが次の相手
  console.log("  トーナメント");
  const S=E.newCareer(717), W=E.worldOf(S); E.drawCup(S,W,"PRE"); const c=S.cups.PRE, R0=c.br.rounds[0];
  check("勝ち抜き戦(3ラウンド)は8クラブの山を抽選の時点で全部組む",R0.length===4&&new Set(R0.flatMap(p=>[p.a,p.b])).size===8&&R0[0].a==="me"&&c.opp[0]===R0[0].b);
  E.brAdvance(S,"PRE",0,true,[2,1]);
  const R1=c.br.rounds[1], mine=R1.find(p=>p.a==="me"||p.b==="me");
  check("自分が勝つと、ほかの試合も決まり、隣の山の勝者が次の相手",R1.length===2&&R0.every(p=>p.w)&&mine&&c.opp[1]===(mine.a==="me"?mine.b:mine.a)&&c.opp[1]===R0[1].w);
  E.brAdvance(S,"PRE",1,false,[0,1]);
  check("負けると残りのラウンドも決めて山を最後まで埋める",c.br.rounds.length===3&&c.br.rounds[2][0].w,c.br.rounds.map(r=>r.length).join("-"));
  const T=E.newCareer(718), TW=E.worldOf(T); E.drawCup(T,TW,"ICC"); const ic=T.cups.ICC;
  check("グループ戦のある大会は、もう1つのグループも作る",ic.grp.clubs.length===3&&ic.grp2.clubs.length===4&&ic.opp[0]===ic.grp.clubs[0]);
  ["me"].concat(ic.grp.clubs).forEach((k,i)=>{ ic.grp.table[k].pts=10-i*3; });
  E.brAfterGroups(T,"ICC",true);
  const sf=ic.br.rounds[0];
  check("ICC: グループの1位は相手グループの2位と準決勝",sf.length===2&&sf[0].a==="me"&&ic.grp2.clubs.includes(sf[0].b)&&ic.opp[3]===sf[0].b);
}

{ // 日程(→docs/22): 出ない・出られないカップの枠は休んで節を進められる(任期の試合は減らない)。リーグは飛ばせない
  console.log("  日程");
  const S=E.newCareer(919), W=E.worldOf(S), on=S.sq.slice(0,11);
  let fx=E.nextFixture(S,W); while(fx.kind!=="league"){ E.applyResult(S,W,fx,{ hg:0, ag:1, played:on, onPitch:on, starters:on }); fx=E.nextFixture(S,W); }
  check("リーグの節は飛ばせない",E.skipSlot(S,W)===null);
  let n=0; fx=E.nextFixture(S,W);
  while(!(fx.kind==="friendly"&&fx.missed)&&n<50){ E.applyResult(S,W,fx,{ hg:0, ag:1, played:on, onPitch:on, starters:on }); fx=E.nextFixture(S,W); n++; }
  const p0=S.played, s0=S.slot, r=E.skipSlot(S,W);
  check("出ないカップの枠は休める(節は進み、試合数は増えない)",!!r&&S.played===p0&&S.slot===s0+1,r&&r[0]);
}

// ---------- ⑤ 棄権と保存 ----------
console.log("⑤ 棄権と保存");
{
  const S=E.newCareer(77), W=E.worldOf(S);
  const fx=E.nextFixture(S,W);
  check("最初の試合はプレシーズンカップの1回戦",fx.kind==="cup"&&fx.comp==="PRE"&&fx.ko&&fx.canDecline,fx.comp+" "+fx.label);
  check("1戦目はエントリー受付(選ぶまで ask)",fx.ask===true,String(fx.ask));
  { const S2=E.newCareer(77), W2=E.worldOf(S2); E.nextFixture(S2,W2); E.enterCup(S2,"PRE"); const fe=E.nextFixture(S2,W2);
    check("エントリーすると対戦の札(ask が消える)",fe.kind==="cup"&&!fe.ask,String(fe.ask)); }
  E.declineCup(S,"PRE");
  const f2x=E.nextFixture(S,W);
  check("棄権するとフレンドリーマッチになる",f2x.kind==="friendly"&&f2x.missed==="PRE",f2x.kind+"("+f2x.why+")");
  for(let i=0;i<3;i++)playOne(S,W);
  check("棄権した大会は残りの枠もフレンドリー",S.history.slice(0,3).every(h=>h[0]==="FR"));
  check("そのあとはリーグ戦",E.nextFixture(S,W).kind==="league");
  for(let i=0;i<20;i++)playOne(S,W);
  // 保存 → 読み込み
  const box={ v:null, setItem(k,t){ this.v=t; }, getItem(){ return this.v; }, removeItem(){ this.v=null; } };
  check("保存できる",E.saveCareer(box,S)&&box.v.length>100,(box.v.length/1024).toFixed(1)+" KB");
  const L=E.loadCareer(box), LW=E.worldOf(L);
  check("読み込むと同じ状態",JSON.stringify(L)===JSON.stringify(S));
  const a=playOne(S,W), b=playOne(L,LW);
  check("読み込んだあとの続きが、読み込まなかった場合と同じ",
    a.fx.opp===b.fx.opp&&a.M.home.score===b.M.home.score&&a.M.away.score===b.M.away.score&&JSON.stringify(S)===JSON.stringify(L));
  check("配置と KP が次の試合に引き継がれる",Object.keys(S.layout).length>=9&&!!S.kp,"配置 "+Object.keys(S.layout).length+"人(退場があれば10人・2人なら9人)");
  box.v="{壊れたデータ"; check("壊れたセーブは無視する",E.loadCareer(box)===null);
  // 読めないセーブは上書きせず退避する(→clubui.js initCareer)
  const ms=E.memStore(); ms.setItem(E.SAVE_KEY,"{壊れたデータ");
  check("読めないセーブを退避できる",E.loadCareer(ms)===null&&E.backupSave(ms,E.rawSave(ms))&&ms.getItem(E.SAVE_BAD_KEY)==="{壊れたデータ");
  const nv=JSON.parse(JSON.stringify(S)); nv.ver=2; ms.setItem(E.SAVE_KEY,JSON.stringify(nv));
  check("新しい版のセーブも読めないものとして扱う(上書きしない前提)",E.loadCareer(ms)===null&&E.rawSave(ms).length>100);
  { // 1つ前の世代と、退避3件(→docs/09 第1弾)
    const st=E.memStore(), A=JSON.parse(JSON.stringify(S));
    E.saveCareer(st,A); A.played++; E.saveCareer(st,A);
    st.setItem(E.SAVE_KEY,"{壊れた");
    const P=E.loadCareer(st);
    check("最新が読めなければ、1つ前の世代から戻す",!!P&&P.fromPrev===true&&P.played===A.played-1);
    const bs=E.memStore(); ["a","b","c","d"].forEach(x=>E.backupSave(bs,x));
    check("退避は新しい順に3件まで持つ",bs.getItem(E.SAVE_BAD_KEY)==="d"&&bs.getItem(E.SAVE_BAD_KEY+".1")==="c"&&bs.getItem(E.SAVE_BAD_KEY+".2")==="b");
  }
  E.clearCareer(box); check("消せる",box.v===null);
}

// ---------- ⑥ 育成 ----------
console.log("⑥ 育成(1任期を、検証用の方針で育てながら回す)");
{
  const S=E.newCareer(2026), W=E.worldOf(S), G0=E.TUNING.grow;
  // 手順の守り: 練習 → コミュニケーション → 試合 の順でしか進まない
  check("練習の候補は6つ(能力ごとに1つ)",E.trainOptions(S).length===6&&E.trainOptions(S).every((o,i)=>o.param===E.STATS[i]));
  check("練習の前にラウンジは使えない",E.doLounge(S,"h07","h08",0).res===-1);
  E.doTraining(S,0,1);
  const ie0=S.g.pl.h10.ie; E.doTraining(S,0,1);
  check("練習は1試合に1回だけ",S.g.pl.h10.ie===ie0&&S.g.step==="comm");
  { // 休憩: 練習の代わりに1手使う。経験は入らず、疲労が抜け、調子が戻る
    const T=E.newCareer(77); for(const id in T.g.pl){ T.g.pl[id].fat=0.1; T.g.pl[id].mot=1; }
    const ie=T.g.pl.h10.ie; E.doRest(T);
    const pl=Object.values(T.g.pl);
    check("休憩は経験が入らず、疲労が抜け、調子が戻る",T.g.pl.h10.ie===ie&&pl.every(g=>g.fat<0.05)&&pl.some(g=>g.mot>1)&&T.g.step==="comm",
      pl.filter(g=>g.mot>1).length+"人が戻る");
    check("選手の言葉が状態に応じて出る",E.voiceOf(T,"h10").length>0);
  }
  check("練習の直後は★が上がらない(試合のあとに上がる)",Object.values(S.g.pl).every(g=>g.is===0));
  E.doMeeting(S,"h10",0); E.doTalk(S,"h05"); E.doIndTrain(S,"h03");
  check("コミュニケーションは3回まで",E.doLounge(S,"h07","h08",0).res===-1&&S.g.step==="ready"&&S.g.cn===3,S.g.done.join(","));
  // 強度: ハードは伸びるが疲れる
  const T0=E.newCareer(31), T1=E.newCareer(31), T2=E.newCareer(31);
  E.doTraining(T0,0,0); E.doTraining(T1,0,1); E.doTraining(T2,0,2);
  check("強度が高いほど経験とグラフが伸び、疲労がたまる",
    T0.g.pl.h10.ie<T1.g.pl.h10.ie&&T1.g.pl.h10.ie<T2.g.pl.h10.ie&&T0.g.graph.O<T2.g.graph.O&&
    T0.g.pl.h10.fat===0&&T2.g.pl.h10.fat>T1.g.pl.h10.fat,
    "経験 "+[T0,T1,T2].map(T=>f2(T.g.pl.h10.ie)).join("/")+" 疲労 "+[T0,T1,T2].map(T=>pc(T.g.pl.h10.fat)).join("/"));
  { const d=E.playerDef(T2), M=E.createMatch(d,E.makeTeamDef("ros",true),1);
    check("練習の疲れを残したまま試合が始まる",M.home.players[9].stam<1,pc(M.home.players[9].stam)); }
  // ハードを続けた場合と、普通を続けた場合の強さ(1任期の途中まで)
  const fatRun=lv=>{ const T=E.newCareer(2026), TW=E.worldOf(T);
    for(let i=0;i<40;i++)playOne(T,TW,null,{ intensity:lv });
    // 強度の効きは「育てる選手以外」(練習だけで経験がたまる選手)の累計の経験で見る
    const need=E.TUNING.grow.ind.need, cum=g=>need.slice(0,Math.min(g.is,4)).reduce((a,b)=>a+b,0)+g.ie;
    const rest=Object.keys(T.g.pl).filter(id=>!FOCUS.includes(id)).map(id=>T.g.pl[id]);
    return { fat:E.teamFatigue(T), is:Object.values(T.g.pl).reduce((s,g)=>s+g.is,0)/16,
      exp:rest.reduce((s,g)=>s+cum(g),0)/rest.length, rec:T.rec }; };
  const r1=fatRun(1), r2=fatRun(2), r0=fatRun(0);
  console.log("    40試合で  軽め: ★"+f2(r0.is)+" 疲労"+pc(r0.fat)+" "+r0.rec.w+"勝"+r0.rec.l+"敗 / 普通: ★"+f2(r1.is)+" 疲労"+pc(r1.fat)+" "+r1.rec.w+"勝"+r1.rec.l+"敗 / ハード: ★"+
    f2(r2.is)+" 疲労"+pc(r2.fat)+" "+r2.rec.w+"勝"+r2.rec.l+"敗");
  check("ハードを続けると経験は早くたまるが、疲労が高止まりする",r2.exp>r1.exp&&r1.exp>r0.exp&&r2.fat>r1.fat*1.5,
    "育てる選手以外の経験 "+[r0,r1,r2].map(r=>f2(r.exp)).join(" / "));
  // 3択の当たり外れ
  const cnt=(fn,n)=>{ const c=[0,0,0]; for(let i=0;i<n;i++){ const T=E.newCareer(5000+i); T.g.step="comm"; c[fn(T)]++; } return c.map(v=>v/n); };
  const good=cnt(T=>E.doLounge(T,"h07","h08",E.LOUNGE_BEST[E.compatOf("h07","h08")]).res,600);
  const bad=cnt(T=>E.doLounge(T,"h07","h08",(E.LOUNGE_BEST[E.compatOf("h07","h08")]+2)%3).res,600);
  console.log("    ラウンジ(大成功/成功/失敗)  合う手 "+good.map(pc).join(" ")+"  /  合わない手 "+bad.map(pc).join(" "));
  check("相性に合う手は大成功しやすく、合わない手は失敗しやすい",good[0]>0.5&&bad[2]>0.5);
  const pz=E.CARDS.h10.pers; E.CARDS.h10.pers="praise";   // 性格の効き目(職人肌など)が混ざらないように(→docs/40)
  const mt=ok=>cnt(T=>{ T.g.pl.h10.se=99; const m=E.TUNING.pers.meet[E.persOf("h10")]; return E.doMeeting(T,"h10",ok?m:(m+1)%3).res; },600);
  const mOk=mt(true), mNg=mt(false);
  // 性格に合う言い方は成功しやすいが外れることもあり、合わなくても通ることがある(→docs/14 §14.108)
  check("ミーティングの★突破は、性格に合う言い方で成功しやすい(外れも・合わなくても通ることも)",mOk[0]>0.6&&mOk[0]<0.95&&mNg[0]>0.15&&mNg[0]<0.45,pc(mOk[0])+" / "+pc(mNg[0])); E.CARDS.h10.pers=pz;
  // 個人練習の★突破(→docs/14 §14.201): 得意な能力のメニューで成功しやすい。外れ(例: FW の守備)も低い率で通り、選んだ能力が伸びる
  const itr=ok=>cnt(T=>{ const g=T.g.pl.h10; g.ie=99; const b=E.indBest(T,"h10"), k=ok?b:E.indOpts(T,"h10").map(o=>o.k).find(x=>x!==b); const u0=g.up[k]||0, r=E.doIndTrain(T,"h10",k).res; if(r===0&&!((g.up[k]||0)>u0))throw new Error("選んだ能力が伸びない"); return r; },600);
  const iOk=itr(true), iNg=itr(false);
  check("個人練習の★突破は、得意な能力のメニューで成功しやすい(外れも低い率で通り、選んだ能力が伸びる)",iOk[0]>0.6&&iOk[0]<0.95&&iNg[0]>0.15&&iNg[0]<0.45,pc(iOk[0])+" / "+pc(iNg[0]));
  { const T=E.newCareer(4242), seen=new Set(); for(let i=0;i<40;i++){ T.played=i; T.g.pl.h10.ie=99; E.indOpts(T,"h10").forEach(o=>seen.add(o.k)); }
    check("個人練習の3択には、試合ごとにどの能力のメニューも出てくる(正解は毎回入る)",seen.size===6&&[0,1,2,3].every(i=>{ T.played=i; return E.indOpts(T,"h10").some(o=>o.k===E.indBest(T,"h10")); }),seen.size+"種"); }
  { const tr=lv=>cnt(T=>{ T.g.pl.h10.se=99; T.g.pl.h10.bond=lv; return E.doMeeting(T,"h10",(E.persOf("h10")+1)%3).res; },600)[0];
    const lo=tr(0), hi=tr(999);
    check("信頼が深いと、合わない言い方でも通りやすくなる",hi>lo+0.08,pc(lo)+" → "+pc(hi)); }
  { // ミーティングは周りにも効く(→docs/08 §8.3): 盤面で近い先発に経験。控えを呼んでも周りはいない
    const T=E.newCareer(88); T.g.step="comm"; for(const x in T.g.pl)T.g.pl[x].bond=20;
    const near=E.meetNear(T,"h10"), far=T.sq.slice(0,11).filter(x=>x!=="h10"&&!near.includes(x));
    const se0={}; for(const x of T.sq)se0[x]=T.g.pl[x].se;
    const r=E.doMeeting(T,"h10",0);
    const gotNear=near.every(x=>T.g.pl[x].se>se0[x]), gotFar=far.some(x=>T.g.pl[x].se>se0[x]);
    check("ミーティングは盤面で近い先発(1〜3人)にも経験が入り、遠い選手には入らない",
      near.length>=1&&near.length<=4&&gotNear&&!gotFar&&r.near.join()===near.join(), near.join(","));
    { const U=E.newCareer(88); for(const x in U.g.pl)U.g.pl[x].bond=20;
      const c=U.sq.slice(0,11).sort((a,b)=>E.meetNear(U,b).length-E.meetNear(U,a).length)[0], hi=E.meetNear(U,c).length;   // 周りの多い先発で見る
      U.g.pl[c].bond=0; const lo=E.meetNear(U,c).length;
      for(const x in U.g.pl)U.g.pl[x].bond=0; U.g.pl[c].bond=20; const none=E.meetNear(U,c).length;
      check("聞く人数は監督への信頼で増減する(呼んだ選手の信頼で上限・聞く側も信頼が要る。→docs/58 §58.11)",hi>lo&&lo===1&&none===0,hi+" / "+lo+" / "+none); }
    check("控えを呼んだときは、連携のある選手がいなければ周りに効かない",E.meetNear(T,T.sq[13]).length===0);
    { const U=E.newCareer(88), b=U.sq[13], a=U.sq[2]; for(const x in U.g.pl)U.g.pl[x].bond=20; U.g.links[[a,b].sort().join("|")]={ lv:2, exp:0, gold:false };
      check("連携のある選手は、控えでも盤面が遠くても周りに入る(先頭)",E.meetNear(U,b)[0]===a,E.meetNear(U,b).join(",")); }
    // ★突破の成否が周りのやる気に響く(多くの任期で数える)
    let up=0, down=0;
    for(let i=0;i<300;i++){
      for(const ok of [true,false]){
        const U=E.newCareer(9000+i); U.g.step="comm"; U.g.pl.h10.se=99; for(const x in U.g.pl)U.g.pl[x].bond=20;
        const nr=E.meetNear(U,"h10"), m0=nr.map(x=>U.g.pl[x].mot);
        const res=E.doMeeting(U,"h10",ok?E.persOf("h10"):(E.persOf("h10")+1)%3).res;
        nr.forEach((x,k)=>{ const d=U.g.pl[x].mot-m0[k]; if(res===0&&d>0)up++; if(res===2&&d<0)down++; });
      }
    }
    check("★突破が成功すると周りのやる気が上がり、失敗すると下がることがある",up>0&&down>0,"上がった "+up+" / 下がった "+down);
  }
  { // 経営(→docs/05 §5.13): 入場料・ファン・スタジアム改修・施設
    const T=E.newCareer(71), TW=E.worldOf(T), on=T.sq.slice(0,11);
    let home=0, away=0, gateH=0, gateA=0;
    for(let i=0;i<12;i++){ const fx=E.nextFixture(T,TW), m0=T.money;
      const L=E.applyResult(T,TW,fx,{ hg:2, ag:0, played:on, onPitch:on, starters:on });
      const g=L.some(x=>/入場料/.test(x)); if(fx.home){ home++; if(g)gateH++; } else { away++; if(g)gateA++; } }
    check("入場料はホームの試合だけに入る",gateH===home&&gateA===0,"ホーム "+home+" / アウェイ "+away);
    check("勝てばファンが増える",T.biz.fans>E.TUNING.biz.fans0,E.TUNING.biz.fans0+" → "+T.biz.fans);
    check("年俸に使う額は、施設やスタジアムに使っても減らない",(()=>{ const e=T.biz.earn; T.money+=100; E.buildFac(T,"train"); return T.biz.earn===e&&T.biz.fac.train===1; })());
    T.money=500; T.biz.offer={ lv:2, cost:40, why:"資金" };
    const r=E.answerStadium(T,true);
    check("改修すると資金を払い、スタジアムが上がり、収容人数が増える",r.ok&&T.biz.stad===2&&T.money===460&&E.stadOf(T).cap>E.TUNING.biz.stad[0].cap);
    T.biz.offer={ lv:3, cost:90, why:"資金" }; E.answerStadium(T,false);
    check("見送るとしばらく知らせが出ない",T.biz.offer===null&&T.biz.cool===E.TUNING.biz.cool);
    // 施設の効き目: 練習場があると個人練習で入る経験が多い
    const A=E.newCareer(72), B=E.newCareer(72); B.biz.fac.train=3; A.g.step=B.g.step="comm";
    E.doIndTrain(A,"h10"); E.doIndTrain(B,"h10");
    check("練習場 Lv3 は個人能力の経験を ×1.3",Math.abs(B.g.pl.h10.ie/A.g.pl.h10.ie-1.3)<1e-9,f2(A.g.pl.h10.ie)+" → "+f2(B.g.pl.h10.ie));
  }
  { // コミュニケーションの「！」は種類ごと(その指示を求めている選手だけ)
    const T=E.newCareer(4242), P=T.g.pl;
    P.h10.ie=E.TUNING.grow.ind.need[0]; P.h08.se=E.TUNING.grow.sp.need[0]; P.h05.mot=0;
    T.g.links[["h02","h03"].sort().join("|")]={ lv:2, exp:0, gold:true, cap:2 };
    const who=k=>Object.keys(P).filter(id=>E.commSign(T,id,k)).sort().join(",");
    check("「！」は種類ごと: 個人=★突破(→docs/14 §14.201) / ミーティング=★突破 / ラウンジ=黄金線の兆し / ケア=ケガ",
      who("ind")==="h10"&&who("meet")==="h08"&&who("lounge")==="h02,h03"&&who("talk")==="h05",["ind","meet","lounge","talk"].map(who).join(" / "));
  }
  { // ハーフタイムの指示・称号のレア訓練(→docs/26)
    const T=E.newCareer(101);
    check("初めは3つの指示が使えて、登録済み",E.htAvail(T).length===3&&T.ht.set.length===3);
    // 称号なしなら、出るレア訓練は「称号なし」の2種だけ
    const pool=E.titleTrainPool(T), seen=new Set();
    let n=0, got=null;
    for(let i=0;i<300&&!got;i++){ T.g.step="train"; T.g.opts=null; const o=E.trainOptions(T); o.forEach(x=>{ if(x.sp>=0)seen.add(x.sp); }); const j=o.findIndex(x=>x.sp>=0);
      if(j>=0){ const L=E.doTraining(T,j,0); n++; if(L.some(x=>/を身につけた/.test(x)))got=L.find(x=>/を身につけた/.test(x)); } T.played++; }
    check("出るレア訓練は称号のものだけ(称号なし = 2種)",pool.length===2&&[...seen].every(i=>pool.includes(i)),[...seen].map(i=>E.TRAIN_SP[i].name).join("・"));
    check("同じレア訓練を3回すると、その指示を身につける",!!got&&E.htAvail(T).length>3,got||"");
    check("登録は3つまで(外してから入れ替える)",!E.toggleHt(T,E.htAvail(T)[3])&&E.toggleHt(T,"b1")&&E.toggleHt(T,E.htAvail(T)[3]));
    // どの指示にも代わりがある(下がる軸・消耗・限定のどれか)
    const ids=E.HT_BASIC.map(b=>b.id).concat(E.TRAIN_SP.map((t,i)=>E.HT_SPEC[t.name]?"t"+i:null).filter(Boolean)), bad=ids.map(E.htOf).filter(h=>!h.down&&!h.stam&&!h.pos);
    check("どの指示にも代わり(下がる軸・スタミナ消耗・役割の限定)がある",ids.length===36&&!bad.length,bad.map(h=>h.name).join("・"));
    // 称号ごとのレア訓練は2〜3種で、どの称号にも重なりがない
    const all=Object.values(E.TITLE_TRAIN).flat();
    check("称号ごとのレア訓練は2〜3種で重ならない",Object.values(E.TITLE_TRAIN).every(a=>a.length>=2&&a.length<=3)&&new Set(all).size===all.length);
    // イベントのレア訓練: 次の練習に1回だけ出て、練習したら消える
    const ev=E.TAG_EVENTS.find(e=>e.k==="trLocal"); T.g.tev={ k:"trLocal", id:null, tr:ev.tr[0] }; T.g.step="train"; T.g.opts=null;
    const L1=E.answerTagEvent(T,0), o1=E.trainOptions(T), ei=o1.findIndex(x=>x.ev);
    check("イベントのレア訓練は次の練習に1回だけ出る",ei>=0&&E.TRAIN_SP[o1[ei].sp].name===ev.tr[0]&&L1.some(x=>/1回だけ/.test(x)),L1.join(" / "));
    E.doTraining(T,ei,0); T.g.step="train"; T.g.opts=null;
    check("イベントのレア訓練は練習したら消え、指示の ★ は付かない",!E.trainOptions(T).some(x=>x.ev)&&E.htStars(T,o1[ei].sp)===null);
    // 練習の出来事は施設の段で変わる: スタジアム Lv5 でないと非公開練習は出ない
    let media=0; const T2=E.newCareer(77);
    for(let i=0;i<400;i++){ T2.g.tev=null; T2.g.evTrain=null; T2.played=i; E.trainEventRoll(T2); if(T2.g.tev&&T2.g.tev.k==="trMedia")media++; }
    T2.biz.stad=5; let media5=0;
    for(let i=0;i<400;i++){ T2.g.tev=null; T2.g.evTrain=null; T2.played=i; E.trainEventRoll(T2); if(T2.g.tev&&T2.g.tev.k==="trMedia")media5++; }
    check("非公開練習の出来事はスタジアム Lv5 でだけ起きる",media===0&&media5>0,media+" → "+media5);
  }
  { // 監督能力(→docs/10 §10.2 C)
    const T=E.newCareer(99), TW=E.worldOf(T), on=T.sq.slice(0,11);
    check("チームスタイルの初期セットはリーダーシップ・ハーフタイムケア・士気向上",T.mab.set.join()==="leader,half,morale",T.mab.set.join());
    T.mab.set=[];
    check("監督能力は3つまでセットでき、もう一度押すと外れる",E.toggleMab(T,"center")&&E.toggleMab(T,"half")&&E.toggleMab(T,"dfc")&&!E.toggleMab(T,"duel")&&E.toggleMab(T,"half")&&T.mab.set.join()==="center,dfc");
    for(let i=0;i<30;i++)E.applyResult(T,TW,E.nextFixture(T,TW),{ hg:1, ag:0, played:on, onPitch:on, starters:on });
    check("セットして30試合でランク II、試合に効き目が渡る",E.mabRank(T,"center")===1&&E.playerDef(T).mab.center>E.TUNING.mab.base.center,JSON.stringify(E.playerDef(T).mab));
    E.toggleMab(T,"center"); T.played=100; T.termOver=true; E.endTerm(T); E.startNextTerm(T,TW);
    check("熟練度は任期をまたいで残る(監督のデータ)",T.mab.xp.center===30);
    { const U=E.newCareer(990); U.mab.xp.center=300; U.pay=0.3; const r1=E.mabRank(U,"center"); U.pay=80; const r5=E.mabRank(U,"center");
      check("チームスタイルのランクの上限は監督ランク(年俸)で決まる(→docs/58 §58.8 C7)",E.mabRankRaw(U,"center")===3&&r1===1&&r5===3,r1+" → "+r5); }
    { const U=E.newCareer(991), id=U.sq[U.sq.length-1], g=U.g.pl[id]; g.bond=20; const out=[];
      for(let i=0;i<20;i++){ U.played=i; E.bondDecay(U,out); } const g1=g.bond;
      const x=U.sq[U.sq.length-2], h=U.g.pl[x]; h.bond=20; for(let i=0;i<20;i++){ U.played=20+i; if(i%3===0)h.bond+=1; E.bondDecay(U,out); }
      check("呼ばない控えは5試合ごとに絆 −1、呼んでいれば下がらない(→docs/58 §58.8 C12)",g1===17&&h.bond===27,g1+" / "+h.bond); }
  }
  { // 称号のセット(→docs/10 §10.2 B)
    const T=E.newCareer(97); T.career=[{ term:1, title:"factory" },{ term:2, title:"rookie" }];
    check("獲った称号(効き目のあるもの)だけセットできる",!E.setTitle(T,"heir")&&E.setTitle(T,"factory")&&E.earnedTitles(T).join()==="factory");
    // 特殊練習の出方: 覚醒工場は個人能力の特殊練習が出やすい
    const share=tset=>{ let hit=0, n=0;
      for(let i=0;i<400;i++){ const U=E.newCareer(4000+i); U.fac=5; U.tset=tset;
        for(const o of E.trainOptions(U))if(o.sp>=0){ n++; if(E.TRAIN_SP[o.sp].eff.ind)hit++; } }
      return hit/n; };
    const s0=share(null), s1=share("factory");
    check("覚醒工場をセットすると、個人能力の特殊練習が出やすい",s1>s0+0.08,(s0*100).toFixed(0)+"% → "+(s1*100).toFixed(0)+"%");
    const A=E.newCareer(98), B=E.newCareer(98); B.tset="factory"; A.g.step=B.g.step="comm";
    E.doIndTrain(A,"h10"); E.doIndTrain(B,"h10");
    check("覚醒工場: 個人練習の経験 ×1.2",Math.abs(B.g.pl.h10.ie/A.g.pl.h10.ie-1.2)<1e-9);
    const TW=E.worldOf(T); T.played=100; T.termOver=true; E.endTerm(T); E.startNextTerm(T,TW);
    check("新しい任期では称号を選び直す",T.tsetChosen===false);
  }
  { // 監督ライセンスと監督契約(→docs/10 §10.2 A)
    const T=E.newCareer(95), TW=E.worldOf(T);
    check("監督名は一度だけ登録でき、あとから変えられない",E.registerManager(T,"山田 太郎","1990-04-01")&&!E.registerManager(T,"別人",null)&&T.mgr.name==="山田 太郎"&&T.mgr.ani!=null);
    check("監督契約で決めたクラブ名・略称・色で試合に出る",E.signClub(T,{ name:"ミナト・ブルーズ", color:"#128A3E" })&&E.playerDef(T).name==="ミナト・ブルーズ"&&E.playerDef(T).short==="MIN"&&E.playerDef(T).color==="#128A3E");
    T.played=100; T.termOver=true; E.endTerm(T); E.startNextTerm(T,TW);
    check("新しい任期ではクラブを決め直し、監督は引き継ぐ",T.club===null&&T.mgr.name==="山田 太郎");
  }
  { // 重なったカード(→docs/08 §8.12): 個別指導 +10%/枚(最大5枚)、覚醒の上がり幅 1〜3 が大きくなりやすい
    const A=E.newCareer(91), B=E.newCareer(91); B.coll.h10=4; A.g.step=B.g.step="comm";
    E.doIndTrain(A,"h10"); E.doIndTrain(B,"h10");
    check("重なり3枚で個別指導の経験 ×1.3、数えるのは5枚まで",Math.abs(B.g.pl.h10.ie/A.g.pl.h10.ie-1.3)<1e-9&&(()=>{ const C=E.newCareer(1); C.coll.h10=20; return E.dupOf(C,"h10")===5; })());
    const avg=n=>{ const T=E.newCareer(92); T.coll.h10=1+n; let s=0; const r=(()=>{ let a=12345; return ()=>{ a=(a*1103515245+12345)%2147483648; return a/2147483648; }; })();
      for(let i=0;i<4000;i++)s+=E.awakePts(E.dupOf(T,"h10"),r); return s/4000; };   // レア度の倍率の前のポイント(→docs/55)
    const a0=avg(0), a5=avg(5);
    check("覚醒の上がり幅は、重なりなしで平均2.35前後、5枚で3前後(1〜3 に awakeAdd 1 を足す。→docs/47 §47.8)",Math.abs(a0-2.35)<0.06&&Math.abs(a5-3.0)<0.08,a0.toFixed(2)+" → "+a5.toFixed(2));
    // 覚醒(→docs/14 §14.207): ポイント 2〜4 を能力に割り振る。合計はポイントと同じ(最大 +4。→docs/47 §47.8)
    { const r=(()=>{ let a=777; return ()=>{ a=(a*1103515245+12345)%2147483648; return a/2147483648; }; })(), pat={}; let bad=0, mx=0;
      const rk=E.rarK(E.CARDS.h10), lo=Math.round(2*rk), hi=Math.round(4*rk);
      for(let i=0;i<3000;i++){ const T=E.newCareer(93); T.coll.h10=1+(i%6); const g=T.g.pl.h10, u0=Object.assign({},g.up), out=[]; E.awaken(T,"h10",r,out);
        const d=E.STATS.map(k=>(g.up[k]||0)-(u0[k]||0)).filter(v=>v>0).sort((x,y)=>y-x), s=d.reduce((x,y)=>x+y,0); mx=Math.max(mx,s);
        if(!d.length||s<lo||s>hi||d.length>hi||d.some(v=>v!==Math.round(v)))bad++; pat[d.join("+")]=(pat[d.join("+")]||0)+1; }
      console.log("    覚醒の割り振り "+Object.keys(pat).sort().map(k=>k+" "+(pat[k]/30).toFixed(0)+"%").join(" / "));
      check("覚醒はポイント 2〜4 × レア度の倍率を能力に割り振る(ブロンズ ×1.4 で合計 3〜6。→docs/55)",bad===0&&mx===hi); }
  }
  { // スポンサーとミッション(→docs/05 §5.14・docs/08 §8.9): マスタ = 業種 × ☆1〜5
    check("マスタは11業種 × ☆5(報酬の名前が5つずつ)",E.SP_IND.length===11&&E.SP_IND.every(x=>x.items.length===5));
    const T=E.newCareer(81), TW=E.worldOf(T), on=T.sq.slice(0,11), o=T.biz.offers;
    check("任期の始めに3社の候補(業種は重ならない)",o&&o.length===3&&new Set(o.map(x=>x.ind)).size===3&&o.every(x=>x.rank>=1&&x.rank<=5)&&!T.biz.sp,
      o.map(x=>E.spIndOf(x.ind).name+"☆"+x.rank).join(" / "));
    const i=o.findIndex(x=>E.spIndOf(x.ind).eff!=="injury"); E.signSponsor(T,i);
    const sp=T.biz.sp, ind=E.spIndOf(sp.ind);
    sp.ms=[{ t:"win", n:1, m:5, p:0, st:0, done:false, fail:false }];
    const m0=T.money, L=E.applyResult(T,TW,E.nextFixture(T,TW),{ hg:2, ag:0, played:on, onPitch:on, starters:on });
    check("試合のたびにスポンサー収入が入る",L.some(x=>/スポンサー収入/.test(x))&&T.money>m0);
    check("ミッションを達成すると、業種の効果が☆で決まる試合数だけ始まる",sp.ms[0].done&&T.biz.boost[ind.eff]===E.spDur(ind,sp.rank)&&L.some(x=>x.includes(ind.items[sp.rank-1])),
      L.filter(x=>/ミッション/.test(x)).join(" / "));
    const on5=U=>{ U.biz.boost={ indExp:3, noFat:3 }; U.biz.boostRank={ indExp:5, noFat:5 }; };
    const A=E.newCareer(82), B=E.newCareer(82); on5(B); A.g.step=B.g.step="comm";
    E.doIndTrain(A,"h10"); E.doIndTrain(B,"h10");
    check("食品☆5: 個人練習の経験 ×1.4",Math.abs(B.g.pl.h10.ie/A.g.pl.h10.ie-1.4)<1e-9);
    const C=E.newCareer(84), D=E.newCareer(84); on5(D);
    for(const X of [C,D]){ const W2=E.worldOf(X); X.g.step="ready"; E.applyResult(X,W2,E.nextFixture(X,W2),{ hg:1, ag:1, played:on, onPitch:on, starters:on }); }
    check("飲料☆5: 試合の疲労がたまりにくい",D.g.pl.h10.fat<C.g.pl.h10.fat*0.5,(C.g.pl.h10.fat*100).toFixed(1)+"% → "+(D.g.pl.h10.fat*100).toFixed(1)+"%");
    const G=E.newCareer(85); G.biz.boost={ injury:3 }; G.biz.boostRank={ injury:5 };
    check("医療☆5: 試合に渡すケガの起きやすさ ×0.2",E.playerDef(G).injK===0.2&&E.playerDef(E.newCareer(85)).injK===1);
    E.spRenew(T);
    check("区切りで候補が出直し、終わっていないミッションは期限切れになる",T.biz.offers.length===3&&T.biz.sp.ms.every(m=>m.done||m.fail));
    const U=E.newCareer(83); U.biz.fans=80000;
    check("ファンが増えると上のランクのスポンサーが届く",E.spRankMax(E.newCareer(83))===1&&E.spRankMax(U)===5);
  }
  { // 秘書(→docs/08 §8.7): 選べる4人・親密度・フォロー
    const T=E.newCareer(61), TW=E.worldOf(T);
    check("新しい任期では秘書を選ぶ(初めは未選択)",T.sec&&!T.sec.chosen&&E.chooseSec(T,"s2")&&T.sec.chosen&&E.secOf(T).id==="s2");
    const on=T.sq.slice(0,11);
    for(let i=0;i<6;i++)E.applyResult(T,TW,E.nextFixture(T,TW),{ hg:1, ag:0, played:on, onPitch:on, starters:on });
    check("試合のたびに親密度が上がる",T.sec.bond.s2>=6&&E.secLv(T)>=1,"親密度 "+T.sec.bond.s2+" 段 "+E.secLv(T));
    E.chooseSec(T,"s1"); const b1=T.sec.bond.s1||0; E.chooseSec(T,"s2");
    check("秘書を替えても、元の秘書との親密度は消えない",b1===0&&T.sec.bond.s2>=6);
    check("口調は秘書ごとに違う",E.secSay(T,"tired")!==(E.chooseSec(T,"s1"),E.secSay(T,"tired")));
    { // 答えを覚える・段で開く問い(→docs/71 §71.3)
      const U=E.newCareer(62); U.sec.id="s0"; U.sec.chosen=true; U.sec.bond={ s0:0 }; const EV=E.SEC_EVENTS;
      const lvs=[0,1,2,3,4,5].map(l=>EV.filter(e=>(e.lv||0)<=l).length);
      check("秘書の会話は15問。親密度の段で開く",EV.length===15&&lvs[0]===6&&lvs[5]===15,lvs.join("/"));
      let bad=0; const rr=E.mulberry32(5); for(let i=0;i<200;i++){ U.sec.ev=null; E.secTalkRoll(U,true,rr); if((EV[U.sec.ev].lv||0)>0)bad++; }
      check("段0では、開いていない問いは出ない",bad===0,bad);
      U.sec.ev=0; U.sec.evRe=false; E.answerSecEvent(U,0); U.sec.evLast=-1;
      let re=false; for(let i=0;i<50&&!re;i++){ E.secTalkRoll(U,true,rr); re=U.sec.ev===0&&U.sec.evRe; }
      const q=re?E.secEvCur(U).q:"";
      check("答えた問いが2度目に来ると、前の答えに触れる",re&&/コーヒー/.test(q),q);
      E.answerSecEvent(U,1); check("2度目の答えでは、覚えた答えは変わらない",E.secMem(U)[0]===0&&!U.sec.evRe);
      U.sec.ev=0; U.sec.evRe=false; E.answerSecEvent(U,2); check("「今はいらない」は覚えない(次はふつうの問い)",E.secMem(U)[0]==null);
      check("どの問いも、4人の言葉と2度目の言葉がある",EV.every((e,i)=>e.re&&e.re.q.length===4&&e.m&&e.m.length===e.ch.length));
      check("どの問いも、答えごとに4人それぞれの返事がある",EV.every((e,i)=>["s0","s1","s2","s3"].every(k=>E.SEC_EV_RX[k][i]&&e.ch.every((_,j)=>!!E.SEC_EV_RX[k][i][j]))));
    }
    { // 選手の再会と節目(→docs/71 §71.3)
      const U=E.newCareer(63), id=U.sq[2]; U.car={}; U.car[id]={ ap:99, gl:0, as:0, mvp:0, cs:0, tt:0 };
      E.carAfterMatch(U,{ played:[id] },1,0);
      check("監督の下で通算100試合に出ると、その選手が一言",U.g.pvoice&&U.g.pvoice.id===id&&U.g.pvoice.kind==="mile"&&/100/.test(U.g.pvoice.text),U.g.pvoice&&U.g.pvoice.text);
      const UW=E.worldOf(U); U.played=100; U.termOver=true; E.endTerm(U); U.tend.follow=[id]; E.startNextTerm(U,UW);
      check("ついてきた選手(30試合以上)が、次の任期の始めに再会の一言",U.g.pvoice&&U.g.pvoice.id===id&&U.g.pvoice.kind==="meet",U.g.pvoice&&U.g.pvoice.text);
    }
    // フォローの率: 親密度が高いほど起きる(ラウンジの失敗で数える)
    const rate=bond=>{ let n=0, hit=0;
      for(let i=0;i<400;i++){ const U=E.newCareer(30000+i); U.sec.bond.s0=bond; U.g.step="comm";
        for(const id in U.g.pl)U.g.pl[id].mot=2;
        const pick=(E.LOUNGE_BEST[E.compatOf("h07","h08")]+2)%3, r=E.doLounge(U,"h07","h08",pick);
        if(r.res===2){ n++; if(r.lines.some(x=>/秘書のフォロー/.test(x)))hit++; } }
      return hit/n; };
    const lo=rate(0), hi=rate(99);
    check("フォローは親密度が高いほど起きやすい(他人行儀 15% → 右腕 50% 前後)",lo>0.07&&lo<0.25&&hi>0.4&&hi<0.6,pc(lo)+" → "+pc(hi));
    const M=E.migrate(JSON.parse(JSON.stringify(Object.assign({},T,{ sec:undefined }))));
    check("古いセーブは秘書を補い、途中なら選び直しを求めない",M.sec&&M.sec.chosen===true);
  }
  { // 連携が付きやすくなるボーナス(→docs/08 §8.6): 国籍・同じ実在クラブ・動物占い
    const C=E.CARDS;
    check("動物は生年月日から出す(gen_cards.py と同じ決まり)",E.aniOfDate(1999,2,25)===C.mcb01.ani&&E.aniOfDate(1900,1,13)===0,
      "mcb01 → "+E.ANIMALS[C.mcb01.ani].name);
    check("相性は動物の群れで決まる(同じ群れ 良い / 向かい 張り合う)",E.aniCompat(0,4)===2&&E.aniCompat(0,2)===0&&E.aniCompat(0,1)===1);
    const ids=Object.keys(C), pair=f=>{ for(const a of ids)for(const b of ids)if(a<b&&f(a,b))return [a,b]; };
    const nat=pair((a,b)=>C[a].nat===C[b].nat&&C[a].team!==C[b].team&&C[a].ani!==C[b].ani);
    const club=pair((a,b)=>C[a].team&&C[a].team===C[b].team&&C[a].nat!==C[b].nat&&C[a].ani!==C[b].ani&&E.compatOf(a,b)===0);
    check("同じ国籍は ×1.5、同じクラブは張り合う相性でも薄線まで育つ",E.linkBonusK(nat[0],nat[1])===1.5&&E.linkCap(club[0],club[1])===1,
      nat.join("・")+" / "+club.join("・"));
    check("アズーロFC の初めの16人には、クラブのボーナスが付かない",!E.linkBonusOf("h01","h02").includes("club"));
  }
  { // ケガ(→docs/08 §8.8): 試合の中のケガ → 「ケガ」に。1〜3試合で治る。ケアで手当てできる
    const T=E.newCareer(55), TW=E.worldOf(T), J=E.TUNING.inj;
    const fx=E.nextFixture(T,TW), on=T.sq.slice(0,11);
    E.applyResult(T,TW,fx,{ hg:1, ag:0, played:on, onPitch:on, starters:on, inj:["h10"] });
    check("試合の中でケガをした選手は「ケガ」になる",T.g.pl.h10.mot===0,T.last.gl.filter(x=>/ケガ/.test(x)).join(" "));
    let n=0;
    while(T.g.pl.h10.mot===0&&n<10){ n++; const f=E.nextFixture(T,TW); E.applyResult(T,TW,f,{ hg:0, ag:0, played:on, onPitch:on, starters:on }); }
    check("ケガは maxN 試合のうちに治る",n>=1&&n<=J.maxN&&T.g.pl.h10.mot===J.healTo,n+"試合で治った");
    const U=E.newCareer(56); U.g.step="comm"; U.g.pl.h07.mot=0; U.g.pl.h07.injN=1;
    E.doTalk(U,"h07");
    check("ケガの選手はケアで手当てでき、「不調」以上に戻る",U.g.pl.h07.mot>=2,E.MOT_LABEL[U.g.pl.h07.mot]);
    // 頻度(試合の中で、自チーム)
    let hurt=0; const N=2400, tm=Object.keys(E.TEAMS).filter(k=>E.TEAMS[k].real);
    for(let i=0;i<N;i++){ const M=E.simulateMatch(E.makeTeamDef("azr",false),E.makeTeamDef(tm[i%tm.length],true),8100+i);
      hurt+=M.events.filter(e=>e.type==="injury"&&e.side==="H").length; }
    check("ケガは自チームで 9〜18 試合に1回",N/hurt>=9&&N/hurt<=18,"1回/"+f2(N/hurt)+"試合");
  }

  // 育てる前の強さ(段4の相手に300試合)
  // 育成だけの強さを比べる: 調子と疲れは初めと同じにそろえる(その日の調子・ケガで差が出ないように。→docs/31)
  { // 相手も育成済み(→docs/31 §31.2): 段と任期の進みで★・覚醒が増え、同じ試合なら毎回同じ。自分の上限を超えない
    const at=(pl,t)=>{ const o=W.clubs.filter(c=>E.tierOf(c)===t)[0]; return E.oppDefOf(Object.assign({},S,{ played:pl }),{ opp:o, kind:"friendly" }).xi.map(x=>x.card); };
    const av=xi=>xi.reduce((a,c)=>a+c.is,0)/xi.length, awN=xi=>xi.filter(c=>c.is>=5).length;
    const a0=at(0,5), a1=at(99,5), b1=at(99,1), same=JSON.stringify(at(40,4))===JSON.stringify(at(40,4));
    const okMax=a1.every(c=>c.is<=5&&c.ss<=5&&E.STATS.every(k=>c[k]<=E.STAT_MAX&&(c.up[k]||0)<=0.5*4+3));
    check("相手も育成済み: 任期の後半ほど育ち、強い段ほど★と覚醒が多い。同じ試合なら同じ・上限は自分と同じ",av(a1)>av(a0)&&awN(a1)>awN(a0)&&av(a1)>av(b1)&&same&&okMax,
      "段5 ★"+av(a0).toFixed(1)+"→"+av(a1).toFixed(1)+" 覚醒 "+awN(a0)+"→"+awN(a1)+" / 段1 ★"+av(b1).toFixed(1)); }
  // 相手は任期の初めの育成済みの段4(→docs/31 §31.2)。初めと終わりで同じ相手と比べる
  const opp4=W.clubs.filter(c=>E.tierOf(c)===4)[0], oppDef=E.oppDefOf(Object.assign({},S,{ played:0 }),{ opp:opp4, kind:"friendly" });
  const strength=T0=>{ let gd=0; const N=300;
    const T=JSON.parse(JSON.stringify(T0)); for(const id in T.g.pl){ T.g.pl[id].mot=E.TUNING.grow.mot.start; T.g.pl[id].fat=0; }
    for(let i=0;i<N;i++){ const d=E.playerDef(T); d.cpu=true;
      const M=E.simulateMatch(d,oppDef,333000+i); gd+=M.home.score-M.away.score; }
    return gd/N; };
  const before=strength(S);
  const log=[]; let ok=true;
  while(!S.termOver){
    playOne(S,W,null,{ log });
    for(const id in S.g.pl){ const g=S.g.pl[id]; if(g.mot<0||g.mot>4||g.is>5||g.ss>5)ok=false; }
    for(const a in S.g.graph)if(S.g.graph[a]<-1e-9||S.g.graph[a]>G0.graph.max+1e-9||S.g.graph[a]+S.g.graph[E.AXIS_PAIR[a]]>E.graphCap(S)+1e-9)ok=false;
  }
  const after=strength(S);
  const pl=Object.values(S.g.pl), xi=E.squadXi(S), avg=f=>pl.reduce((s,g)=>s+f(g),0)/pl.length;
  const awake=pl.filter(g=>g.is===5).length, sp5=pl.filter(g=>g.ss===5).length, spMax=Math.max(...pl.map(g=>g.ss));
  const lv=[0,0,0,0]; Object.values(S.g.links).forEach(l=>lv[l.lv]++);
  const def=E.playerDef(S), maxStat=Math.max(...def.xi.map(x=>Math.max(...E.STATS.map(k=>x.card[k]))));
  console.log("    個人能力 ★平均 "+f2(avg(g=>g.is))+" / 覚醒 "+awake+"人   特殊能力 最高 ★"+spMax+" / ★5 "+sp5+"人");
  console.log("    連携  薄線 "+lv[1]+" / 太線 "+lv[2]+" / 黄金線 "+lv[3]+"(盤面の11人で合計 "+
    def.links.filter(l=>xi.includes(l[0])&&xi.includes(l[1])).reduce((s,l)=>s+l[2],0)+")");
  console.log("    成長グラフ "+Object.keys(S.g.graph).map(a=>E.AXIS_ABBR[a]+" "+Math.round(S.g.graph[a])+(S.g.gold[a]?"(金)":"")).join(" ")+"   セットプレイ +"+pc(S.g.set));
  console.log("    モチベーション "+[0,1,2,3,4].map(m=>E.MOT_LABEL[m]+" "+pl.filter(g=>g.mot===m).length).join(" / "));
  console.log("    成績 "+S.rec.w+"勝"+S.rec.d+"分"+S.rec.l+"敗   段4の相手との得失点差 "+f2(before)+" → "+f2(after));
  check("値が範囲を出ない(★0〜5・モチベーション0〜4(0=ケガ)・成長グラフ 0〜100 と対角の器・能力20以下)",ok&&maxStat<=20,"能力の最大 "+maxStat);
  { // チームの成長グラフ(→docs/15)
    const R=G0.graph, U=E.newCareer(77), cap=E.graphCap(U);
    E.graphAdd(U,"O",80); E.graphAdd(U,"D",80);
    check("対角の2軸は器を分け合う(伸ばすと対角が下がる)",U.g.graph.O+U.g.graph.D<=cap+1e-9&&U.g.graph.D===80&&U.g.graph.O===cap-80,"OFE "+U.g.graph.O+" DEF "+U.g.graph.D+" 器 "+cap);
    E.graphAdd(U,"O",200); U.g.gold.O=true; E.graphAdd(U,"O",-50); E.graphAdd(U,"D",50);
    check("金色の軸は下がらず、対角は「器 − 100」まで",U.g.graph.O===R.max&&U.g.graph.D===cap-R.max,"OFE "+U.g.graph.O+" DEF "+U.g.graph.D);
    const T={ graph:{ O:100, D:0, R:45, C:0, S:80, P:0, gold:{ O:true } } }, st=id=>E.STYLES[id];
    check("ランク: 必要な軸(2つなら低いほう)が 40 で A・75 で S、すべて金色で G",
      E.styleRank(T,st("T05"))==="G"&&E.styleRank(T,st("T10"))==="S"&&E.styleRank(T,st("T01"))==="A"&&E.styleRank(T,st("T12"))==="B"&&E.styleRank({ graph:null },st("T05"))===E.TUNING.rank.none,
      ["T05","T10","T01","T12"].map(k=>k+" "+E.styleRank(T,st(k))).join(" "));
    // 狙って育てる(3軸 OFE・SPE・TEC を伸ばす練習を選ぶ)と、60〜80試合で黄金期
    const aim=["O","S","R"], at=[];
    for(let seed=1;seed<=12;seed++){
      const V=E.newCareer(seed*7), VW=E.worldOf(V); let n=0, hit=null, mot=true;
      while(!V.termOver&&n<100){
        const G=V.g.graph, gold=V.g.gold, want=a=>aim.includes(a)&&!gold[a];
        let bi=0, bs=-1e9;
        E.trainOptions(V).forEach((o,i)=>{ let sc=0;
          if(o.sp<0){ const a=E.PARAM_AXIS[o.param]; if(want(a))sc+=R.basic*(G[a]>=R.max?2:1); }
          else{ const t=E.TRAIN_SP[o.sp], all=t.up.length===6; for(const a of t.up)if(want(a))sc+=(all?R.upAll:R.up)*(G[a]>=R.max?2:1); for(const a of t.down)if(want(a))sc-=R.down; }
          if(sc>bs){ bs=sc; bi=i; } });
        E.doTraining(V,bi,E.teamFatigue(V)>0.08?0:1); V.g.step="comm";
        if(V.g.tags.some(t=>t.id==="golden")&&Object.values(V.g.pl).some(g=>g.mot>0&&g.mot<4))mot=false;
        const fx=E.nextFixture(V,VW), on=V.sq.slice(0,11);
        E.applyResult(V,VW,fx,{ hg:0, ag:2, played:on, onPitch:on, starters:on });
        n++; if(hit==null&&E.graphGoldN(V)>=3)hit=n;
      }
      at.push(hit==null?999:hit);
      if(seed===1)check("黄金期のあいだは、負けても全員が絶好調のまま",mot);
    }
    at.sort((a,b)=>a-b); const med=at[at.length>>1];
    check("狙って育てると、およそ 60〜80 試合で黄金期(金色が3つ)",med>=60&&med<=80&&at[0]>=50,"中央 "+med+"試合(最短 "+at[0]+" / 最長 "+at[at.length-1]+")");
  }
  // 集中育成の釣り合い(→docs/08 §8.5)
  const fo=FOCUS.slice(0,3).map(id=>S.g.pl[id]), never=Object.keys(S.g.pl).filter(id=>!FOCUS.includes(id)&&!xi.includes(id)).map(id=>S.g.pl[id]);
  const nevAvg=never.reduce((s,g)=>s+g.is,0)/(never.length||1);
  // 1つの任期は勝ち負けの並びで大きくぶれるので、別のたねの任期を6つ足して、7つのうち4つ以上で見る(1つの任期で届くのは 8〜9 割。→docs/78 §78.6)
  const reach=g3=>g3.filter(g=>(g.is===5||g.q)&&(g.ss===5||g.sq)).length>=2&&g3.every(g=>g.is>=4&&g.ss>=3), star3=g3=>g3.map(g=>"★"+g.is+(g.q?"兆":"")+"/"+g.ss+(g.sq?"兆":"")).join(" ");
  const terms=[{ fo, awake }]; for(const sd of [101,102,103,104,105,106]){ const T=E.newCareer(sd), TW=E.worldOf(T); while(!T.termOver)playOne(T,TW,null,{ log:[] }); terms.push({ fo:FOCUS.slice(0,3).map(id=>T.g.pl[id]), awake:Object.values(T.g.pl).filter(g=>g.is===5).length }); }
  check("集中して育てた3人のうち2人以上は、個人・特殊とも★5(または★5の兆し)に届き、残りもその手前まで(7つの任期のうち4つ以上。→docs/70 §70.10)",terms.filter(t=>reach(t.fo)).length>=4,terms.map(t=>star3(t.fo)).join(" | "));
  check("覚醒は狙った選手が中心で、全員ではない(2〜8人。7つの任期のうち4つ以上。→docs/23 §23.13 H)",terms.filter(t=>t.awake>=2&&t.awake<=8).length>=4,terms.map(t=>t.awake+"人").join(" / "));
  check("関わらなかった選手は★2以下にとどまる",nevAvg<=2,"控えの★平均 "+f2(nevAvg));
  check("特殊能力は KP に絞れば ★4 以上まで届く",spMax>=4,"★"+spMax);
  check("連携が育ち、黄金線も生まれる",lv[2]>=5&&lv[3]>=1,"太線 "+lv[2]+" / 黄金線 "+lv[3]);
  // 集中育成(→docs/08 §8.5)では覚醒するのは3人ほどなので、チーム全体の伸びは控えめ(2026-11-18 に +0.3 から改めた)
  check("育てると強くなる(得失点差 +0.2 以上)",after>before+0.2,f2(before)+" → "+f2(after));
  check("ただし別物にはならない(+2.0 未満)",after<before+2.0);
  check("任期の初めは段4の相手より弱い",before<0,f2(before));
  // 個人能力の★は個人練習の3択で上がる(試合のあとの行には出ない。→docs/14 §14.201)。連携の段は試合のあとの行に出る
  const later=[]; { const T=E.newCareer(77), TW=E.worldOf(T); for(let i=0;i<30;i++){ const r=playOne(T,TW); later.push(...r.lines); } }
  check("個人能力の★は個人練習で上がり、連携の変化は試合のあとに出る",!later.some(x=>/個人能力 ★/.test(x))&&later.some(x=>/連携が/.test(x))&&
    log.some(x=>/個人能力 ★/.test(x)),later.length+"行");
  // 特殊練習は施設が良いほど出る
  const spN=fac=>{ let n=0; for(let i=0;i<200;i++){ const T=E.newCareer(8000+i); T.fac=fac; n+=E.trainOptions(T).filter(o=>o.sp>=0).length; } return n/200; };
  check("特殊練習は施設レベルが高いほど候補に出る",spN(1)>0.3&&spN(5)>spN(1)*2.5,f2(spN(1))+" → "+f2(spN(5))+" 枠/回");
  check("特殊練習48種がすべてどこかの枠に入る",E.TRAIN_SP.length===48&&E.TRAIN_SP.every(t=>["off","def","tec","pow","spd","sta","any"].includes(t.slot)));
  // 年齢: 若い選手ほど★が早く、やる気の上下が大きい
  { const ids=Object.keys(S.g.pl).filter(id=>!FOCUS.includes(id)), young=ids.filter(id=>E.CARDS[id].age<=22), old=ids.filter(id=>E.CARDS[id].age>=30);   // 集中して育てた選手は除く(誰を選んだかで差が出ないように)
    // ★は個人練習の3択の順番でも変わるので、たまった個人能力の経験(★に使った分も足す)で比べる(→docs/14 §14.201)
    const need=E.TUNING.grow.ind.need, expOf=g=>need.slice(0,Math.min(4,g.is)).reduce((a,b)=>a+b,0)+(g.is>=5?E.TUNING.grow.ind.awake:0)+g.ie;
    const avgIs=list=>list.reduce((s,id)=>s+expOf(S.g.pl[id]),0)/list.length;
    console.log("    年齢  22歳以下 "+young.length+"人 経験 "+f2(avgIs(young))+" / 30歳以上 "+old.length+"人 経験 "+f2(avgIs(old)));
    // 同じ個人練習1回で入る経験を、若い選手と年配の選手で比べる(育て方の違いが入らないように)
    const one=id=>{ const T=E.newCareer(4242); T.g.step="comm"; T.g.pl[id].ie=0; E.doIndTrain(T,id); return T.g.pl[id].ie; };
    const yE=young.reduce((a,id)=>a+one(id),0)/young.length, oE=old.reduce((a,id)=>a+one(id),0)/old.length;
    check("若い選手ほど個人能力の★が早い(同じ個人練習で入る経験)",yE>oE,f2(yE)+" > "+f2(oE)); }
  { // やる気の上下の回数(同じ試合を200回)
    const swings=id=>{ let n=0; for(let i=0;i<300;i++){ const T=E.newCareer(9100+i); const m0=T.g.pl[id].mot;
      E.applyResult(T,E.worldOf(T),E.nextFixture(T,E.worldOf(T)),{ hg:i%3===0?2:i%3===1?0:1, ag:1, played:[id], onPitch:[id] });
      if(T.g.pl[id].mot!==m0)n++; } return n/300; };
    const y=swings("h15"), o=swings("h12");
    check("若い選手ほどやる気の上下が大きい(19歳 対 34歳)",y>o*1.5,pc(y)+" / "+pc(o)); }
  // 保存と、任期またぎ
  const box={ v:null, setItem(k,t){ this.v=t; }, getItem(){ return this.v; }, removeItem(){ this.v=null; } };
  E.saveCareer(box,S);
  check("育成の状態も保存できる",JSON.stringify(E.loadCareer(box))===JSON.stringify(S),(box.v.length/1024).toFixed(1)+" KB");
  // ---- 任期の終わり(→term.js) ----
  check("任期が終わると称号・年俸・施設が決まる",!!S.tend&&!!E.titleOf(S.tend.title)&&S.tend.salary>0&&S.tend.fac>=1,
    S.tend?E.titleOf(S.tend.title).name+" / "+S.tend.salary+"億":"なし");
  const fol=S.tend.follow, keep=fol.map(id=>JSON.stringify([S.g.pl[id].is,S.g.pl[id].ss,S.g.pl[id].up]));
  check("絆の深い選手が1〜3人ついてくる",fol.length>=1&&fol.length<=3,fol.map(id=>E.CARDS[id].name+"(絆"+S.g.pl[id].bond+")").join(" "));
  const career0=S.career.length;
  E.startNextTerm(S,W);
  check("ついてきた選手は★と能力を保つ",fol.every((id,i)=>JSON.stringify([S.g.pl[id].is,S.g.pl[id].ss,S.g.pl[id].up])===keep[i]));
  check("ほかの選手は育成が初めから",Object.keys(S.g.pl).filter(id=>!fol.includes(id)).every(id=>S.g.pl[id].is===0&&S.g.pl[id].ss===0));
  check("ついてきた選手どうし以外の連携は消える",Object.keys(S.g.links).every(k=>k.split("|").every(id=>fol.includes(id))));
  check("任期の記録は新しく始まり、歴代に残る",S.ts.used.length===0&&S.career.length===career0&&S.tend===null&&S.term===2);
  // 称号: 条件の順番どおりに決まる
  { const T=E.newCareer(1), f=E.termFacts(T);
    const pick=x=>E.TITLES.find(t=>t.ok(Object.assign({},f,x))).name;
    check("称号は条件どおり(負け越し → 迷将 / 両方 ★5 が5人 → 覚醒工場 / S3つ+勝率7割 → レジェンド)",
      pick({ w:30, l:40 })==="迷将"&&pick({ dual:5, w:50, l:30 })==="覚醒工場"&&pick({ dual:4, w:50, l:30 })!=="覚醒工場"&&pick({ sWins:3, wr:0.72 })==="レジェンド");
    // 取りにくい称号が先。一度取った称号は後回し(→docs/21 §21.5)
    const both=Object.assign({},f,{ dual:5, w:50, l:30, used:12 });
    const P=(career)=>E.pickTitle(Object.assign({},T,{ career }),both).name;
    check("取りにくい称号が先(覚醒工場と生え抜きの両方を満たせば覚醒工場)・一度取った称号は後回し",
      P([])==="覚醒工場"&&P([{ title:"factory" }])==="生え抜き"&&P([{ title:"factory" },{ title:"native" }])==="覚醒工場",P([])+" / "+P([{ title:"factory" }]));
    check("どれにも当てはまらなければ新米監督",pick({ w:40, l:40 })==="新米監督"); }
  check("監督ランクは今の年俸で上がる(0.3億 → 1 / 15億 → 3 / 70億 → 5)",E.facLevel(0.3)===1&&E.facLevel(15)===3&&E.facLevel(70)===5);
  { // 年俸の伸び方(→docs/28): 毎任期「とても良い」(0.80)で 20任期 40〜60億、「並」(0.50)では 10億に届かない。100億では「良」(0.65)で下がる
    const run=(P,n)=>{ let p=0.3; for(let i=0;i<n;i++)p=E.nextPay(p,P); return p; };
    // 評価は 称号・勝率・優勝だけ(目標は年俸に直接)。毎任期「とても良い」(0.42)で目標も達成し続けると 20任期 35〜60億
    const run2=(P,n)=>{ let p=0.3; for(let i=0;i<n;i++)p=E.missionPay(p,E.nextPay(p,P),true,[]); return p; };
    check("年俸は 10〜20任期で 50億を目指せ、20億から緩やか・100億から下がりやすい",run2(0.42,20)>=35&&run2(0.42,20)<=65&&run(0.22,20)<10&&E.missionPay(100,E.nextPay(100,0.33),false,[])<80&&E.nextPay(20,0.42)/20<E.nextPay(5,0.42)/5,
      "0.42×20 "+run2(0.42,20)+" / 0.22×20 "+run(0.22,20)+" / 100億で0.33・未達 → "+E.missionPay(100,E.nextPay(100,0.33),false,[])); }
}

// ---------- ⑦ カード ----------
console.log("⑦ カード(払い出し・コレクション・登録)");
{
  const P=E.POOL, rar={}; P.forEach(id=>{ const r=E.CARDS[id].rar; rar[r]=(rar[r]||0)+1; });
  console.log("    一覧 "+P.length+"枚  "+E.RAR_ORDER.map(r=>E.RARITY[r].name+" "+(rar[r]||0)).join(" / "));
  let ok=true;
  for(const id of P){ const c=E.CARDS[id];
    if(!E.SKILLS[c.skill]||!E.RARITY[c.rar]||!(c.age>=(c.rc||c.legend?15:18))||!c.club)ok=false;   // ルーキーカードと伝説のチーム(当時の年齢。2003-04 のファブレガスは16歳)は15歳から(→docs/43)
    for(const k of E.STATS)if(!(c[k]>=1&&c[k]<=20))ok=false; }
  check("一覧は 実在16クラブ × 16人 = 256枚 + オールタイムレジェンド(→docs/43)。どのカードもスキル・レアリティ・年齢・クラブを持つ",P.length===256+(E.LEGEND_ROWS||[]).length+(E.ROOKIE_ROWS||[]).length&&ok,P.length+"枚");
  check("本体の名前は偽名だけ(実名パックを読んでいない状態では PACK が空)",Object.keys(E.PACK.names).length===0);
  { const byTier=t=>E.REAL_IDS.filter(id=>E.TEAMS[id].tier===t).length;
    check("実在クラブは相手として登場する(段5 8クラブ / 段4 8クラブ)",byTier(5)===8&&byTier(4)===8&&
      E.REAL_IDS.every(id=>E.worldOf(E.newCareer(1)).clubs.includes(id)&&E.TEAMS[id].xi.length===11&&E.CARDS[E.TEAMS[id].xi[0]].pos==="GK"),
      E.REAL_IDS.filter(id=>E.TEAMS[id].tier===5).map(id=>E.TEAMS[id].short).join(" ")); }
  const avg=r=>{ const l=P.filter(id=>E.CARDS[id].rar===r); return l.reduce((s,id)=>s+E.STATS.reduce((t,k)=>t+E.CARDS[id][k],0),0)/l.length/6; };
  console.log("    能力の平均  "+E.RAR_ORDER.map(r=>E.RARITY[r].name+" "+f2(avg(r))).join(" / "));
  check("レアリティが上ほど能力が高い",avg("W")<avg("B")&&avg("B")<avg("K")&&avg("K")<avg("L"));
  // 払い出しの率(2000回)
  const cnt={W:0,B:0,K:0,L:0};
  for(let i=0;i<2000;i++){ const T=E.newCareer(1); T.played=i; cnt[E.CARDS[E.drawCard(T)].rar]++; }
  console.log("    2000回引いた内訳  "+E.RAR_ORDER.map(r=>E.RARITY[r].name+" "+pc(cnt[r]/2000)).join(" / "));
  check("払い出しの率が設定どおり(レジェンド 0.5〜3%)",cnt.L/2000>=0.005&&cnt.L/2000<=0.03&&cnt.W>cnt.B&&cnt.B>cnt.K);
  // 1任期で払い出される
  const S=E.newCareer(2026), W=E.worldOf(S);
  for(let i=0;i<30;i++)playOne(S,W);
  const n=Object.values(S.coll).reduce((s,v)=>s+v,0);
  check("試合のたびに1枚払い出される",n===16+30&&!!S.last.card,n+"枚(初めの16 + 30試合)");
  check("同じ試合を読み込み直しても同じカード",(()=>{ const T=JSON.parse(JSON.stringify(S)); T.played=5; return E.drawCard(T)===E.drawCard(Object.assign(JSON.parse(JSON.stringify(S)),{ played:5 })); })());
  // 登録の入れ替え
  const newc=Object.keys(S.coll).find(id=>!S.sq.includes(id));
  const out=S.sq[3], lay=S.layout[out], kept=JSON.stringify(S.g.pl[S.sq[0]]);
  check("登録選手と入れ替えられる",E.swapSquad(S,out,newc)&&S.sq[3]===newc&&!S.sq.includes(out),E.CARDS[out].name+" → "+E.CARDS[newc].name);
  check("入れ替えた枠の位置を引き継ぐ",!lay||JSON.stringify(S.layout[newc])===JSON.stringify(lay));
  check("外した選手の育成は消え、入った選手は初めから、ほかは保つ",!S.g.pl[out]&&S.g.pl[newc].is===0&&JSON.stringify(S.g.pl[S.sq[0]])===kept);
  check("外した選手の連携は消える",Object.keys(S.g.links).every(k=>!k.split("|").includes(out)));
  check("持っていないカードや登録済みのカードとは入れ替えられない",!E.swapSquad(S,S.sq[1],"k999")&&!E.swapSquad(S,S.sq[1],S.sq[2]));
  const d=E.playerDef(S);
  check("次の試合から使える(先発の4番目の枠に入る)",d.xi[3].card.id===newc&&d.xi.length===11&&d.bench.length===5);
  const a0=S.sq[2], b0=S.sq[12];
  check("先発と控えを入れ替えても育成は消えない",E.moveSquad(S,a0,b0)&&S.sq[2]===b0&&S.sq[12]===a0&&!!S.g.pl[a0]&&!!S.g.pl[b0]);
  const M=E.simulateMatch(d,E.makeTeamDef("ros",true),3);
  check("入れ替えたあとも試合が回る",M.over);
  // 任期をまたぐ
  const coll0=JSON.stringify(S.coll), sq0=JSON.stringify(S.sq);
  while(!S.termOver)playOne(S,W);
  E.startNextTerm(S,W);
  check("コレクションと登録選手は任期をまたいで残る",Object.keys(S.coll).length>=Object.keys(JSON.parse(coll0)).length&&
    S.sq.length===16&&S.sq.every(id=>S.g.pl[id]));
  // 古いセーブ(カード前)を読み込む
  const old=E.newCareer(9); delete old.sq; delete old.coll;
  const box={ v:JSON.stringify(old), setItem(k,t){ this.v=t; }, getItem(){ return this.v; }, removeItem(){ this.v=null; } };
  const L=E.loadCareer(box);
  check("カードを入れる前のセーブも読める",L.sq.length===16&&Object.keys(L.coll).length===16);
  // 一覧が変わる前のセーブ(架空のカード k123 を持っている)
  const o2=E.newCareer(9); o2.coll.k123=2; o2.sq[4]="k123"; o2.layout.k123=[0.3,20]; delete o2.g.pl[E.startSquad()[4]]; o2.g.pl.k123=o2.g.pl[o2.sq[0]];
  box.v=JSON.stringify(o2); const L2=E.loadCareer(box);
  check("無くなったカードは外し、登録の空きは初めの16枚で埋める",!L2.coll.k123&&!L2.sq.includes("k123")&&L2.sq.length===16&&
    L2.sq.every(id=>E.CARDS[id]&&L2.g.pl[id])&&!L2.g.pl.k123);
}

// 最適配置(→docs/14): 崩した並びから、陣形の枠に合う11人に戻す
{
  // 強さは適性込み(枠の細かいポジションで slotValue を足す。→docs/17)
  const fit=T=>{ const f=E.FORMS[T.form]; return T.sq.slice(0,11).reduce((s,id,i)=>s+E.slotValue(T,id,i===0?"GK":E.posAt(f[i][0],f[i][1])),0); };
  const S=E.newCareer(3), base=fit(S); E.fillLayout(S);
  const sq=S.sq; [sq[0],sq[11]]=[sq[11],sq[0]]; [sq[3],sq[12]]=[sq[12],sq[3]]; S.layout={}; E.fillLayout(S);
  const bad=fit(S); E.autoSquad(S);
  check("最適配置: 崩した並びから強さ(適性込み)が戻り、GK が枠の先頭、16人が重ならない",fit(S)>=base-1e-9&&fit(S)>bad&&E.CARDS[S.sq[0]].pos==="GK"&&new Set(S.sq).size===16,
    f2(bad)+" → "+f2(fit(S)));
}
// タグ(→docs/23): 連勝で勢い・連敗でスランプ・打ち消し・上限・効き目・任期でクリア
{
  console.log("\n■ タグ");
  const S=E.newCareer(4242), out=[], run=r=>E.tagsAfterMatch(S,{ kind:"friendly" },{ win:r==="w", lose:r==="l" },out);
  const has=id=>S.g.tags.some(t=>t.id===id);
  "ww".split("").forEach(run); const before=has("momentum"); run("w");
  check("3連勝で「勢い」が付き、調子の上がりやすさが上がる",!before&&has("momentum")&&E.tagK(S,"motUp")>1,E.tagK(S,"motUp"));
  run("l"); check("負けると「勢い」は消える",!has("momentum"));
  "ll".split("").forEach(run);
  check("3連敗で「スランプ」(勝つまで続く)",has("slump")&&E.tagK(S,"motDown")>1&&S.g.tags.find(t=>t.id==="slump").n==null);
  run("w"); check("勝つと「スランプ」は消える",!has("slump"));
  E.addTeamTag(S,"promo",out); E.addTeamTag(S,"releg",out);
  check("反対のタグは打ち消す(昇格の勢い → 降格の重圧)",has("releg")&&!has("promo"));
  E.addTeamTag(S,"momentum",out); E.addTeamTag(S,"releg",out);
  check("同じタグは重ねず、期限を延ばす",S.g.tags.filter(t=>t.id==="releg").length===1&&S.g.tags.find(t=>t.id==="releg").n===E.TAGS.releg.dur);
  E.addTeamTag(S,"slump",out); E.addTeamTag(S,"promo",out);
  check("チームの汎用は "+E.TUNING.tag.teamMax+" つまで",S.g.tags.length<=E.TUNING.tag.teamMax,S.g.tags.map(t=>t.id).join(","));
  for(let i=0;i<12;i++)run("d");
  check("期限が来たタグは消える(10試合)",!has("promo"),S.g.tags.map(t=>t.id+":"+t.n).join(","));
  if(S.biz)S.biz.boost={ indExp:3 };
  check("スポンサーの報酬は「施設充実」のタグとして見える",!S.biz||E.teamTagsView(S).some(t=>t.id==="facTrain"));
  check("任期ごとの育成が新しくなると、タグは空(任期の終わりで全部クリア)",E.newGrowth(S.sq).tags.length===0);
  // 黄金期もタグ(「黄金期到来」)。上限の数に入らず押し出されない。付いた時点で全員が絶好調、期限で消える
  { const V=E.newCareer(77), o=[]; V.g.pl[V.sq[2]].mot=1;
    E.addTeamTag(V,"slump",o); E.addTeamTag(V,"releg",o); E.addTeamTag(V,"golden",o,true); E.addTeamTag(V,"momentum",o);
    const g0=V.g.tags.some(t=>t.id==="golden"), lock=V.g.pl[V.sq[2]].mot===4;
    for(let k=0;k<E.TUNING.grow.graph.golden;k++)E.tagsAfterMatch(V,{ kind:"friendly" },{ win:false, lose:false },o);
    check("黄金期もタグ: 押し出されず、付いた時点で全員が絶好調、"+E.TUNING.grow.graph.golden+"試合で消える",g0&&lock&&!V.g.tags.some(t=>t.id==="golden"),V.g.tags.map(t=>t.id).join(",")); }
}
// チームの称号(→docs/23 §23.3): 国の称号は同じ国籍の11人で戦って確率で、クラブの称号は金色の3軸で。相手も称号を持つ
{
  console.log("\n■ チームの称号");
  const ita=Object.values(E.CARDS).filter(c=>c.nat==="ITA").map(c=>c.id), N=E.TUNING.tag.nation;
  const at=[];
  for(let seed=1;seed<=20;seed++){ const S=E.newCareer(seed), o=[]; let got=null;
    for(let n=1;n<=60&&!got;n++){ S.played=n; E.tagsAfterMatch(S,{ kind:"friendly" },{ win:n%2===0, lose:false, starters:ita.slice(0,11) },o);
      if(S.g.tags.some(t=>t.id==="n_ITA"))got=n; }
    at.push(got||99); }
  at.sort((a,b)=>a-b);
  check("国の称号: 同じ国籍の11人で "+N.from+" 試合目より前には付かない(急造では取れない)",at[0]>=N.from,"最短 "+at[0]);
  check("国の称号: 重ねれば付く(20通りすべて 40試合以内。中央 8〜20試合)",at[at.length-1]<=40&&at[10]>=8&&at[10]<=20,"中央 "+at[10]+" / 最長 "+at[at.length-1]);
  { const S=E.newCareer(5), o=[]; const mix=ita.slice(0,10).concat(Object.values(E.CARDS).find(c=>c.nat==="ESP").id);
    for(let n=1;n<=40;n++){ S.played=n; E.tagsAfterMatch(S,{ kind:"friendly" },{ win:true, lose:false, starters:mix },o); }
    check("国の称号: 1人でも別の国籍なら付かない",!S.g.tags.some(t=>/^n_/.test(t.id))); }
  { const S=E.newCareer(6); S.sq=ita.slice(0,16); S.layout={}; E.fillLayout(S); S.g=E.newGrowth(S.sq);
    const d0=E.playerDef(S).xi.map(x=>x.card.def); S.g.tags=[{ id:"n_ITA", n:null }];
    const d1=E.playerDef(S).xi.map(x=>x.card.def);
    S.sq=[S.sq[0]].concat(S.sq.slice(1).reverse()); const sw=S.sq.slice(); sw[5]=Object.values(E.CARDS).find(c=>c.nat==="ESP").id; S.sq=sw; S.g=E.newGrowth(S.sq); S.g.tags=[{ id:"n_ITA", n:null }];
    const d2=E.playerDef(S);
    const ux=ita.slice(0,11).map(id=>!!E.TAGS["u_"+id]);   // 固有を持つカードは上限(+3)で頭打ちになるので除く
    check("国の称号の効き目: 先発がその国の11人なら全員の DEF +2、そろっていなければ効かない",d1.every((v,k)=>ux[k]||Math.abs(v-d0[k]-2)<1e-9||v===E.STAT_MAX)&&E.nationOf(d2.xi.map(x=>x.card.id))===null,d0[3]+" → "+d1[3]); }
  check("クラブの称号: 金色の3軸の組み合わせで決まる(8通り)",E.clubTitleOf({ D:true, P:true, C:true })==="c_DPC"&&E.clubTitleOf({ O:true, S:true, R:true })==="c_OSR"&&
    Object.keys(E.TAGS).filter(k=>/^c_/.test(k)).length===8);
  { const S=E.newCareer(9), W=E.worldOf(S); const hi=Object.keys(E.TEAMS).find(k=>E.tierOf(k)>=4), lo=Object.keys(E.TEAMS).find(k=>E.tierOf(k)<=2&&k!=="azr");
    const dh=E.oppDefOf(S,{ opp:hi, kind:"cup" }), dl=E.oppDefOf(S,{ opp:lo, kind:"cup" });
    check("相手の称号: 段4以上のクラブはクラブの称号を持ち、段の低いクラブは持たない",dh.titles.some(t=>/^c_/.test(t))&&!dl.titles.some(t=>/^c_/.test(t)),dh.titles.join(",")+" / "+dl.titles.join(",")); }
}
// 選手のタグ(→docs/23 §23.4): 汎用・特性・選手からの提案
{
  console.log("\n■ 選手のタグ");
  const P=E.TUNING.tag.player, S=E.newCareer(4242), out=[], id=S.sq[9], xi=S.sq.slice(0,11);
  const has=(x,t)=>(S.g.pl[x].tags||[]).some(q=>q.id===t);
  const after=(o)=>{ S.played++; E.playerTagsAfterMatch(S,{ kind:"friendly" },Object.assign({ played:xi, starters:xi, goals:{}, rate:{}, win:false, lose:false, inj:[] },o),out,null); };
  for(let n=0;n<P.ace;n++)after({ goals:{ [id]:1 } });
  const d=E.playerDef(S,{ kind:"friendly" }), c=d.xi.find(s=>s.card.id===id).card, base=E.growCard(S,E.CARDS[id]);
  check("先発で "+P.ace+" 点で「エース」、続けて得点で得点の系統(得点感覚 → 量産体制)。先発すると能力が上がる",has(id,"ace")&&has(id,"machine")&&!has(id,"scorer")&&c.off>base.off,base.off+" → "+c.off);
  const bc=d.bench.length?d.bench[0]:null;
  check("エースの上乗せは先発のときだけ(控えのカードには乗らない)",!bc||!has(bc.id,"ace")||bc.off===E.growCard(S,E.CARDS[bc.id]).off);
  const S2=E.newCareer(77), o2=[], g=S2.sq[4];
  for(let n=0;n<P.rateN;n++){ S2.played++; E.playerTagsAfterMatch(S2,{ kind:"friendly" },{ played:S2.sq.slice(0,11), starters:S2.sq.slice(0,11), goals:{}, rate:{ [g]:7.5 }, win:true, inj:[] },o2,null); }
  const pr=S2.g.prop, none=!(S2.g.pl[g].tags||[]).some(t=>E.TAGS[t.id].kind==="trait");
  check("そのポジションで採点 "+P.rateMin+" 以上が "+P.rateN+" 試合続くと、特性の4択(勝手には付かない。1つめはいちばん合う特性)",
    !!pr&&pr.src==="rate"&&pr.id===g&&pr.opts.length===3&&pr.opts[0]===E.bestTrait(S2,g,pr.role)&&none,pr&&pr.opts.map(k=>E.TAGS[k].name).join(","));
  E.answerProposal(S2,1);
  check("選んだ特性が付く(付けないも選べる)",(S2.g.pl[g].tags||[]).some(t=>t.id===pr.opts[1])&&!S2.g.prop);
  { const pc=Object.values(E.CARDS).find(c=>c.ptype==="cf_false9");
    check("いちばん合う特性はカードの型から(偽9番の型の CF → 偽9番)",!!pc&&E.bestTrait(S2,pc.id,"CF")==="t_false9",pc&&pc.id); }
  const b=S.sq[14]; S.g.pl[b].bench=P.wait; after({});
  const w=has(b,"waiting"); S.g.pl[b].bench=0; after({ played:xi.concat([b]) });
  check("出場なしが "+P.wait+" 試合で「出番待ち」、出ると「やる気爆発」(絶好調)",w&&!has(b,"waiting")&&has(b,"burst")&&S.g.pl[b].mot===4);
  const k=S.sq[2]; for(let n=0;n<P.injN;n++)after({ inj:[k] });
  const injK=E.growCard(S,E.CARDS[k]).injK;
  for(let n=0;n<P.careN;n++){ S.g.step="comm"; S.g.cn=0; S.g.done=[]; E.doTalk(S,k); }
  check("ケガ "+P.injN+" 回で「ケガがち」(ケガが起きやすい)、ケア "+P.careN+" 回で「ケガに強い」に変わる",injK>1&&has(k,"injRes")&&!has(k,"injProne"),injK);
  const pt=S.sq[5]; S.g.pl[pt].tags=[]; ["bandiera","strat","ace","iron","scorer","growth"].forEach(t=>E.addPlayerTag(S,pt,t,out));
  const ids=S.g.pl[pt].tags.map(t=>t.id);
  check("選手の汎用は、任期まで続くもの "+E.TUNING.tag.playerMax+" つ + 一過性 "+E.TUNING.tag.playerMax+" つ(続くものは先に取ったものが残り、一過性は押し出される)",
    ids.includes("bandiera")&&ids.includes("strat")&&!ids.includes("ace")&&ids.filter(t=>["iron","scorer","growth"].includes(t)).length===2&&ids.includes("growth"),ids.join(","));
  // 選手からの提案
  const S3=E.newCareer(9), q=S3.sq[9], gq=S3.g.pl[q]; gq.bond=99; let got=null;
  for(let n=0;n<80&&!got;n++){ S3.g.step="comm"; S3.g.cn=0; S3.g.done=[]; S3.played++; E.doIndTrain(S3,q); if(S3.g.prop)got=n+1; }
  const opts=S3.g.prop?S3.g.prop.opts.slice():[]; E.answerProposal(S3,0);
  check("信頼の深い選手の個人練習で、まれに育成の方針の3択(選んだ特性が付く)",got!=null&&opts.length===3&&(gq.tags||[]).some(t=>t.id===opts[0]),got+" 回目");
  let again=false; for(let n=0;n<80;n++){ S3.g.step="comm"; S3.g.cn=0; S3.g.done=[]; S3.played++; E.doIndTrain(S3,q); if(S3.g.prop)again=true; }
  check("提案は1人につき任期に1回",!again);
  { const S4=E.newCareer(5), out4=[], y=Object.values(E.CARDS).find(c=>c.age<=P.rookieAge&&!S4.sq.includes(c.id));
    S4.coll[y.id]=1; E.swapSquad(S4,S4.sq[15],y.id);
    check("若手が加わると「ROOKIE」(絶好調で始まる)",(S4.g.pl[y.id].tags||[]).some(t=>t.id==="rookie")&&S4.g.pl[y.id].mot===4); }
}
// 実況の言葉(→docs/52): 特性・コンビ・特別なコンビ・スキル・スタイルのすべてに文がある
{
  console.log("\n■ 実況の言葉");
  const C=E.CALLS, miss=[], bad=[];
  const ok=rows=>Array.isArray(rows)&&rows.length>0;
  for(const k in E.TAGS)if(E.TAGS[k].kind==="trait"&&!ok(C.trait[k.slice(2)]))miss.push(k);
  for(const k in E.COMBOS){ const D=E.COMBOS[k]; if(!ok(D.special?C.mate[D.name]:C.combo[k]))miss.push(k); }
  for(const k in E.SKILLS)if(!ok(C.skill[k]))miss.push(k);
  for(const k in E.STYLES)if(E.STYLES[k].scope==="solo"&&!ok(C.style[k]))miss.push(k);
  const all=[].concat(...["trait","combo","mate","skill","style"].map(g=>Object.values(C[g]).flat()),C.rare);
  for(const [t,x] of all)if(/\{(?!a\}|b\}|m\}|n\})/.test(x)||!t||/GOAL|★/.test(x))bad.push(x);
  check("特性・コンビ・特別なコンビ・スキル・スタイルのすべてに文がある",!miss.length,miss.join(","));
  check("文の差し込みは {a} {b} {m} {n} だけ・★と GOAL を書かない",!bad.length,bad.join(" / "));
}
// コンビ(→docs/23 §23.13): 特性の組み合わせ(型)・仲間のタグの組(特別)。試合の中の動きの倍率
{
  console.log("\n■ コンビ");
  const mk=()=>{ const S=E.newCareer(4242); E.fillLayout(S); return S; };
  const give=(S,id,t)=>{ const g=S.g.pl[id]; g.tags=(g.tags||[]).filter(x=>E.TAGS[x.id].kind!=="trait"); g.tags.push({ id:"t_"+t, n:null }); };
  { const S=mk(), role=E.xiRoles(S), cb=S.sq.slice(0,11).filter(id=>role[id]==="CB");
    give(S,cb[0],"stopper"); give(S,cb[1],"libero");
    const a=E.activeCombos(S).find(c=>c.id==="k_kyougeki"), d=E.playerDef(S,{ kind:"friendly" }), c0=d.xi.find(s=>s.card.id===cb[0]).card, base=E.growCard(S,E.CARDS[cb[0]]);
    check("CB のストッパー + リベロで「挟撃」(先発のカードに試合の中の倍率。能力は上げない)",!!a&&!!c0.cmb&&c0.cmb[0].fx.tkl>1&&c0.def===d.xi.find(s=>s.card.id===cb[0]).card.def,a&&a.ids.join(","));
    const o=[]; E.comboCheck(S,o);
    check("初めて発動したら手帳に載り、知らせる",!!S.note["cb:k_kyougeki"]&&o.some(x=>/挟撃/.test(x)));
    const o2=[]; E.comboCheck(S,o2);
    check("2回目からは知らせない(回数は数える)",!o2.some(x=>/挟撃/.test(x))&&S.note["cb:k_kyougeki"].n===2);
    S.sq=[S.sq[0]].concat(S.sq.slice(1).filter(x=>x!==cb[1]),[cb[1]]);
    check("メンバーが先発にいなければ発動しない",!E.activeCombos(S).some(c=>c.id==="k_kyougeki")); }
  { const S=mk(), role=E.xiRoles(S), cb=S.sq.slice(0,11).filter(id=>role[id]==="CB"), fw=S.sq.slice(0,11).find(id=>/CF|ST|WG/.test(role[id]||""));
    give(S,cb[0],"stopper"); give(S,fw,"libero");
    check("特性がそのポジションで効かなければ数えない(FW にリベロ)",!E.activeCombos(S).some(c=>c.id==="k_kyougeki")); }
  { const S=mk(), role=E.xiRoles(S), xi=S.sq.slice(0,11), w=xi.find(id=>/^(L|R)WG$/.test(role[id]||"")), sb=xi.find(id=>/^(L|R)SB$/.test(role[id]||"")&&role[id][0]===(w?role[w][0]:"")),
      sb2=xi.find(id=>/^(L|R)SB$/.test(role[id]||"")&&w&&role[id][0]!==role[w][0]);
    if(w&&sb&&sb2){ give(S,w,"inside"); give(S,sb2,"fakesb");
      const no=!E.activeCombos(S).some(c=>c.id==="k_cutin"); give(S,sb,"fakesb");
      check("「カットイン」は同じサイドのインサイドフォワード + 偽サイドバック",no&&E.activeCombos(S).some(c=>c.id==="k_cutin")); } }
  { const S=E.newCareer(1), sp=E.SPECIAL_COMBOS[0];
    S.sq=[S.sq[0]].concat(sp.ids,S.sq.slice(1).filter(x=>!sp.ids.includes(x))).slice(0,16); sp.ids.forEach(id=>{ S.coll[id]=1; });
    S.layout={}; E.fillLayout(S); S.g=E.newGrowth(S.sq);
    const C=E.COMBOS[sp.id];
    check("特別なコンビ: 仲間のタグ「"+sp.name+"」の組が全員先発で発動。型より強い",E.activeCombos(S).some(c=>c.id===sp.id)&&E.TAGS["m_"+sp.ids[0]].combo===sp.id&&
      E.comboFx(C)[Object.keys(E.COMBO_FX[C.eff][1])[0]]>E.comboFx(E.COMBOS.k_shihai).pas,sp.ids.join(","));
    const names=E.SPECIAL_COMBOS.map(c=>c.name);
    check("仲間のタグの名前は組ごとに別(被りなし)",new Set(names).size===names.length); }
  { const S=E.newCareer(2), od=E.oppDefOf(S,{ opp:"CAT", kind:"cup" });
    check("相手: 特別なコンビのカードがそろっていれば、そのコンビが効く",(od.combos||[]).some(c=>E.COMBOS[c.id].special),(od.combos||[]).map(c=>E.COMBOS[c.id].name).join(","));
    const n=(od.combos||[]).filter(c=>!E.COMBOS[c.id].special).length;
    check("相手: 段4以上は型のコンビを1〜2つ持つとみなす",E.tierOf("CAT")<4||(n>=1&&n<=2),n); }
  { const S=mk(), role=E.xiRoles(S), cb=S.sq.slice(0,11).filter(id=>role[id]==="CB");
    give(S,cb[0],"stopper"); give(S,cb[1],"libero");
    const h=E.playerDef(S,{ kind:"friendly" }), a=E.oppDefOf(S,{ opp:Object.keys(E.TEAMS)[0], kind:"friendly" }), M=E.createMatch(h,a,7);
    const p=M.home.players.find(q=>q.id===cb[0]);
    check("試合の中: メンバーがそろってピッチにいると、その動きの倍率が上がる",!!p&&p.fx.tkl>1,p&&p.fx.tkl); }
}
// B案(→docs/32 §32.12): スキルの効き目は格が高いほど控えめ。それでも「格が高いほど強い」は崩れない
{
  console.log("■ スキルの効き目と格(B案)");
  const K=id=>E.skGradeK(E.CARDS[id]);
  check("スキルの効き目は格が高いほど控えめ(格 1.5 まで 1、下限 0.6)",K("rmc16")===1&&K("cat10")<1&&K("mcb10")<K("cat10")&&K("mcb10")>=0.6,
    "格1.2 "+K("rmc16").toFixed(2)+" / 2.2 "+K("cat10").toFixed(2)+" / 3.4 "+K("mcb10").toFixed(2));
  const gd=cf=>{ let g=0; const N=300; for(let i=0;i<N;i++){ const H=E.makeTeamDef("azr",false); const j=H.xi.findIndex((x,k)=>k>0&&E.posAt(x.h,x.x)==="CF");
      H.xi[j]=Object.assign({},H.xi[j],{ card:E.CARDS[cf] }); const M=E.simulateMatch(H,E.makeTeamDef("ros",true),777000+i); g+=M.home.score-M.away.score; } return g/N; };
  const hi=gd("mcb10"), mid=gd("cat10"), lo=gd("rmc16");
  check("同じスキル(ジャッカル)なら、格が高い CF のチームほど強い(逆転しない)",hi>mid&&mid>lo,"格3.4 "+f2(hi)+" / 2.2 "+f2(mid)+" / 1.2 "+f2(lo));
}
// 第5段(→docs/23): 固有・出来事・自動で付くチームのタグ
{
  console.log("\n■ 固有と出来事");
  // 固有の能力は、上限(20)に届いていない能力で確かめる(作り直しで、固有の能力の多くは初めから 20。→docs/32 §32.9)
  { const S=E.newCareer(4242); S.coll.mcb01=1; E.swapSquad(S,S.sq[15],"mcb01"); S.sq=["mcb01"].concat(S.sq.filter(x=>x!=="mcb01")).slice(0,16);
    const base=E.growCard(S,E.CARDS.mcb01), d=E.playerDef(S,{ kind:"friendly" }), c=d.xi.concat(d.bench.map(x=>({ card:x }))).find(s=>s.card.id==="mcb01").card;
    check("カードが持つ固有: 初めから効く(能力の数字は変えず、試合の中の効きに掛かる)",c.tec===base.tec&&c.ufx&&c.ufx.tec>1&&E.playerTagsView(S,"mcb01").some(t=>t.unique),"TEC "+c.tec+" × "+(c.ufx&&c.ufx.tec)); }
  { const S=E.newCareer(3), od=E.oppDefOf(S,{ opp:"MCB", kind:"cup" }), h=od.xi.find(s=>s.card.id==="mcb01");
    check("相手のカードの固有も効く(上限 20 の能力にも)",!!h&&h.card.ufx&&h.card.ufx.def>1&&h.card.def>=20,"DEF "+(h&&h.card.def)+" × "+(h&&h.card.ufx&&h.card.ufx.def)); }
  // 固有を WC・LE・ATLE の全員に(→docs/23 §23.14)
  { const all=Object.values(E.CARDS).filter(c=>/^[KLA]$/.test(c.rar)), miss=all.filter(c=>!E.TAGS["u_"+c.id]&&!E.TAGS["m_"+c.id]).map(c=>c.id);
    const bad=all.filter(c=>{ const U=E.TAGS["u_"+c.id]; return U&&U.ufx[0].k!==(c.rar==="K"?(U.ufx[0].st.length===3?"s":"m"):(U.ufx[0].st.length===3?"m":"l")); }).map(c=>c.id);
    const nm={}, dup=[]; for(const k in E.TAGS){ const n=E.TAGS[k].name; if(/^m_/.test(k))continue; if(nm[n]&&!(/^(kami|prince|crybaby)$/.test(nm[n])||/^(kami|prince|crybaby)$/.test(k)))dup.push(n); nm[n]=k; }
    check("WC・LE・ATLE の全員が固有(か特別なコンビ)を持つ。強さは WC 中・LE と ATLE 大",!miss.length&&!bad.length,"なし "+miss.join(",")+" / 強さ違い "+bad.join(","));
    check("固有の名前はほかのタグと重ならない",!dup.length,dup.join(",")); }
  { const A=Object.values(E.CARDS).filter(c=>c.rar==="A"), ex=A.filter(c=>{ const U=E.TAGS["u_"+c.id]; return U&&(U.traitUp||U.ustat||U.linkUp||(U.teamFx&&U.teamFx.motDown)); });
    check("ATLE は持ち味を1つ持つ(特性の上位互換・主将・大舞台・気分屋・切り札・つなぎ役)",ex.length===A.filter(c=>E.TAGS["u_"+c.id]).length,ex.length+"/"+A.filter(c=>E.TAGS["u_"+c.id]).length); }
  { const id="rma09", U=E.TAGS["u_"+id], T=E.TAGS["t_"+U.traitUp];
    let at=null; for(let h=0.3;h<=0.95&&!at;h+=0.05)for(let x=20;x<=80&&!at;x+=5)if(T.pos.includes(E.posAt(h,x)))at=[h,x];
    const st=E.CARDS[id], k0=T.stat[0].st.find(k=>st[k]<=17)||T.stat[0].st[0];
    const d=E.applyTagStats({ xi:[{ card:E.CARDS.mcb01, h:0, x:50 },{ card:st, h:at[0], x:at[1] }], bench:[] },[],null,{ kind:"friendly" }), c=d.xi[1].card, up=c[k0]-st[k0];
    const d2=E.applyTagStats({ xi:[{ card:E.CARDS.mcb01, h:0, x:50 },{ card:st, h:0.05, x:50 }], bench:[] },[],null,{ kind:"friendly" });
    check("特性の上位互換: 型の特性がいつも効き、上乗せが一段大きい(相手のときも。ほかのポジションでは効かない)",c.trait===U.traitUp&&up===Math.min(E.TUNING.tag.stat[T.stat[0].k==="s"?"m":"l"],20-st[k0])&&!d2.xi[1].card.trait,
      U.name+" "+T.name+" "+E.posAt(at[0],at[1])+" "+k0+" +"+up); }
  { const T={ links:[["a","b",1]], lkUp:new Set(["a"]) };
    check("つなぎ役: 関わる連携は1段上(線がなくても段1。最大3)",E.linkLv(T,"a","b")===2&&E.linkLv(T,"a","c")===1&&E.linkLv(T,"b","c")===0&&E.linkLv({ links:[["a","b",3]], lkUp:new Set(["a"]) },"a","b")===3); }
  { const S=E.newCareer(10); S.g.pl.acm09=S.g.pl.acm09||{ tags:[] }; const v=E.playerTagsView(S,"acm09").filter(t=>t.mate).map(t=>t.name);
    check("1人が2つの特別なコンビの仲間のタグを持てる",v.length===2,v.join("・")); }
  { const id=Object.keys(E.UNIQUE_CARDS)[0], n0=E.TAGS["u_"+id].name; E.PACK.uniques[id]="テストの呼び名"; E.uniqNames(); const n1=E.TAGS["u_"+id].name;
    delete E.PACK.uniques[id]; E.uniqNames();
    check("実名パックの呼び名が固有の名前になる(無ければ公開版の名前)",n1==="テストの呼び名"&&E.TAGS["u_"+id].name===n0,n0+" → "+n1); }
  { const S=E.newCareer(11), o=[]; for(const id of S.sq)if(S.g.pl[id])S.g.pl[id].c=Object.assign(S.g.pl[id].c||{},{ app:99, bad:9 }); E.uniqueCheck(S,o);
    check("神の子・イル・プリンチペ・クライベイビーは条件では付かない(カードの固有に移した)",!S.sq.some(id=>(S.g.pl[id]&&S.g.pl[id].tags||[]).some(t=>/^(kami|prince|crybaby)$/.test(t.id)))); }
  { const S=E.newCareer(5), o=[]; const y=S.sq.find(id=>E.CARDS[id].age<=21)||S.sq[3]; S.g.pl[y].is=5;
    E.uniqueCheck(S,o); const yes=E.CARDS[y].age<=21;
    check("条件で付く固有: 21歳以下で覚醒すると「下部組織の至宝」(チームに1人)",!yes||(S.g.pl[y].tags||[]).some(t=>t.id==="academy"),yes?E.CARDS[y].age+"歳":"若手なし"); }
  { const S=E.newCareer(6); S.g.tev={ k:"camp", id:null }; const ln=E.answerTagEvent(S,0);
    check("出来事: 合宿を受けると「合宿」(練習の経験 ×1.3、疲労がたまりやすい)",S.g.tags.some(t=>t.id==="camp")&&E.tagK(S,"exp")>1&&E.tagK(S,"fat")>1&&!S.g.tev,ln.join(" / "));
    S.g.tev={ k:"rumor", id:S.sq[9] }; E.answerTagEvent(S,1);
    check("出来事: 移籍の噂を放っておくと「反抗期」",(S.g.pl[S.sq[9]].tags||[]).some(t=>t.id==="rebel")); }
  { const S=E.newCareer(7); let n=0; for(let k=0;k<200;k++){ S.played=k; S.g.tev=null; E.tagEventRoll(S); if(S.g.tev)n++; }
    check("出来事は試合のあとにときどき起きる(200試合で 10〜45回)",n>=10&&n<=45,n+"回"); }
  { const S=E.newCareer(8), o=[]; S.titles=[]; S.g.titleN=0; S.titles.push({ comp:"PRE" }); E.autoTeamTags(S,{ kind:"cup" },{},o);
    for(let k=0;k<E.TUNING.tag.crowd-1;k++)E.autoTeamTags(S,{ kind:"cup" },{},o);
    const crowd=S.g.tags.some(t=>t.id==="crowded"); E.autoTeamTags(S,{ kind:"league" },{},o);
    check("優勝で「優勝の余韻」、カップが続くと「過密日程」(カップ以外の試合で消える)",S.g.tags.some(t=>t.id==="afterglow")&&crowd&&!S.g.tags.some(t=>t.id==="crowded")); }
}
// レアスポンサー(→docs/05 §5.14・docs/23): ランダムに出て、契約中はオイルマネー(金パックの率 ×2)
{
  console.log("\n■ レアスポンサー");
  let n=0; for(let s=1;s<=400;s++){ const S=E.newCareer(s); S.biz.fans=200000; if(E.spOffers(S).some(o=>o.rare))n++; }
  check("レアスポンサーは候補にときどき出る(400回で 8〜60回)",n>=8&&n<=60,n+"回");
  const S=E.newCareer(9), cnt=sp=>{ S.biz.sp=sp; const c={ K:0, L:0 }; for(let k=0;k<4000;k++){ S.played=k; const r=E.CARDS[E.drawCard(S)].rar; if(c[r]!=null)c[r]++; } return c.K+c.L; };
  const a=cnt(null), b=cnt({ ind:"oil", rank:5, name:"x", pay:1, ms:[] });
  check("オイルマネーと契約中は、金パック(ワールドクラス・レジェンド)がおよそ2倍出る",b>a*1.6&&b<a*2.6,a+" → "+b);
  check("契約中はチームのタグ「オイルマネー」が見える",E.teamTagsView(S).some(t=>t.id==="oil"));
}
// COACHING NOTE(→docs/23 §23.10): 付いたタグを手帳に書き、任期をまたいで残す。全部に付き方の文がある
{
  console.log("\n■ COACHING NOTE");
  const S=E.newCareer(4242), W=E.worldOf(S), o=[];
  E.addTeamTag(S,"momentum",o); E.addPlayerTag(S,S.sq[9],"ace",o);
  check("付いたタグは手帳に書かれる(チーム・選手)",!!(S.note&&S.note.momentum&&S.note.ace));
  for(let n=0;n<120&&!S.termOver;n++){ const fx=E.nextFixture(S,W); if(!fx){ const r=E.skipSlot(S,W); if(!r)break; continue; } const on=S.sq.slice(0,11); E.applyResult(S,W,fx,{ hg:1, ag:0, played:on, onPitch:on, starters:on }); }
  if(S.termOver){ E.endTerm(S); E.startNextTerm(S,W); }
  check("任期をまたいでも手帳は残る(タグそのものはクリア)",!!(S.note.momentum&&S.note.ace)&&!(S.g.tags||[]).some(t=>t.id==="momentum"),"第"+S.term+"任期");
  const A=E.noteAll(), miss=[]; for(const k in A)for(const id of A[k])if(!E.noteHow(id))miss.push(id);
  check("手帳に載るタグ・コンビのすべてに付き方の文がある",!miss.length,miss.join(","));
  // 相手の特別なコンビも手帳に(→docs/23 §23.13 E)
  const S2=E.newCareer(4343), o2=[], sp=Object.values(E.COMBOS).find(C=>C.special);
  E.comboCheck(S2,o2,[{ id:sp.id, ids:sp.ids.slice() },{ id:"k_quick", ids:[] }]);
  check("相手の特別なコンビは手帳に書く(相手の印つき)。型のコンビは書かない",!!(S2.note["cb:"+sp.id]&&S2.note["cb:"+sp.id].opp)&&!S2.note["cb:k_quick"]&&o2.some(x=>/相手の/.test(x)),o2.join(" / "));
  o2.length=0; E.comboCheck(S2,o2,[{ id:sp.id, ids:sp.ids.slice() }]);
  check("2回目は知らせず、回数だけ数える",S2.note["cb:"+sp.id].n===2&&!o2.length);
}
// 話題のタグ(→docs/23 §23.11): スターは入場料とスポンサー収入に掛け算(年俸の稼ぎには数えない)・ゴシップ2回で問題児
{
  console.log("\n■ 話題のタグ(スター選手・問題児)");
  const S=E.newCareer(777), o=[], F=E.TUNING.tag.fame;
  S.biz.fans=200000; S.biz.stad=5; S.biz.sp={ name:"テスト", pay:1, ms:[], rank:3, ind:"food" };
  const fx={ home:true, kind:"league" }, run=()=>{ const m0=S.money, e0=S.biz.earn; E.bizAfterMatch(S,fx,{ titles:0, prize:0 },[]); return [S.money-m0,S.biz.earn-e0]; };
  const [g0,e0]=run();
  E.addPlayerTag(S,S.sq[1],"star",o); E.addPlayerTag(S,S.sq[2],"star",o);
  const [g1,e1]=run();
  check("スター2人で入場料 ×1.3²(資金。0.1億の丸めがあるので誤差 0.05 まで)",Math.abs(g1/g0-F.star*F.star)<0.05,g0.toFixed(1)+" → "+g1.toFixed(1)+"億");
  check("年俸の稼ぎには数えない(元の入場料のまま)",Math.abs(e1-e0)<1e-9,e0.toFixed(1)+" / "+e1.toFixed(1));
  E.addPlayerTag(S,S.sq[3],"gossip",o); E.addPlayerTag(S,S.sq[3],"gossip",o);
  const tr=(S.g.pl[S.sq[3]].tags||[]).some(t=>t.id==="trouble");
  check("同じ任期にゴシップ2回で問題児",tr);
  check("スポンサー収入の倍率 = スター² × 問題児",Math.abs(E.fameK(S,"sp")-F.star*F.star*F.trouble)<1e-9&&Math.abs(E.fameK(S,"gate")-F.star*F.star)<1e-9,
    "sp ×"+E.fameK(S,"sp").toFixed(3)+" ・ 入場料 ×"+E.fameK(S,"gate").toFixed(3));
  const mvp=S.sq[6]; E.fameAfterMatch(S,{ fame:{ giant:true }, played:S.sq.slice(0,11), mvp },o);
  check("ジャイアントキリングで MVP がスターに",(S.g.pl[mvp].tags||[]).some(t=>t.id==="star"));
  const n0=S.sq.filter(id=>(S.g.pl[id].tags||[]).some(t=>t.id==="star")).length;
  E.fameAfterMatch(S,{ fame:{ titles:1 }, played:S.sq.slice(0,11) },o);
  const n1=S.sq.filter(id=>(S.g.pl[id].tags||[]).some(t=>t.id==="star")).length;
  check("優勝でスターが "+F.titleN+" 人増える(もうスターの選手は除く)",n1-n0===F.titleN,n0+" → "+n1+"人");
}

// 連鎖するタグ(→docs/23 §23.12)
{
  console.log("\n■ 連鎖するタグ");
  const C=E.TUNING.tag.chain, S=E.newCareer(77), out=[], tg=()=>S.g.tags.map(t=>t.id);
  const match=(win,lose)=>{ S.played++; E.tagsAfterMatch(S,{ kind:"friendly" },{ win, lose },out); };
  for(let i=0;i<C.rush;i++)match(true,false);
  check("5連勝で「破竹の勢い」(勢いは外れる)",tg().includes("rush")&&!tg().includes("momentum"),tg().join(","));
  match(false,true);
  check("負けると1段戻る(破竹の勢い → 勢い)",tg().includes("momentum")&&!tg().includes("rush"),tg().join(","));
  for(let i=0;i<C.mire;i++)match(false,true);
  check("5連敗で「泥沼」。上の系統はすべて外れる",tg().includes("mire")&&!tg().some(x=>E.TAGS[x].fam==="flowUp"),tg().join(","));
  match(true,false);
  check("勝つと1段戻る(泥沼 → スランプ)",tg().includes("slump")&&!tg().includes("mire"),tg().join(","));
  const S2=E.newCareer(78); S2.g.tags=[{ id:"collapse", n:null }];
  const d0=E.playerDef(S2,{ kind:"friendly" }), c0=d0.xi[5].card, g0=E.growCard(S2,E.CARDS[c0.id]);
  check("崩壊寸前はチーム全員の能力を下げる",c0.off<g0.off,g0.off+" → "+c0.off);
  // 選手: 不発・疲れ・ゾーン・組み合わせ
  const P=E.newCareer(79), o2=[], xi=P.sq.slice(0,11), fw=xi.find(x=>E.CARDS[x].pos==="FW"), has=(x,t)=>(P.g.pl[x].tags||[]).some(q=>q.id===t);
  const after=o=>{ P.played++; E.playerTagsAfterMatch(P,{ kind:"friendly" },Object.assign({ played:xi, starters:xi, goals:{}, rate:{}, win:false, lose:false, inj:[] },o),o2,null); };
  for(let i=0;i<C.dud;i++)after({});
  check("FW が先発で3試合無得点で「不発」",has(fw,"dud"),(P.g.pl[fw].tags||[]).map(t=>t.id).join(","));
  after({ goals:{ [fw]:1 } });
  check("得点すると不発が消えて「得点感覚」",has(fw,"scorer")&&!has(fw,"dud"));
  // 疲れのタグは、たまる疲れの段で付け外し(→docs/72 §72.4)
  const id=xi[4], LT=E.TUNING.load.lv; P.g.pl[id].load=LT[1]; after({});
  check("たまる疲れが段2で「疲労の蓄積」",has(id,"tire1")&&!has(id,"tire2"));
  P.g.pl[id].load=LT[2]; after({});
  check("段3で「オーバーワーク」",has(id,"tire2")&&!has(id,"tire1"));
  P.g.pl[id].load=LT[1]; after({});
  check("段2に戻っても、オーバーワークのまま(境目で付いたり消えたりしない)",has(id,"tire2"));
  P.g.pl[id].load=LT[0]; after({});
  check("段1まで抜けると「疲労の蓄積」に戻る",has(id,"tire1")&&!has(id,"tire2"));
  P.g.pl[id].load=0; after({});
  check("疲れが抜けると消える",!has(id,"tire2")&&!has(id,"tire1"));
  const z=xi[6]; for(let i=0;i<C.zone;i++){ P.g.pl[z].mot=4; after({}); }
  check("絶好調が3試合続くと「ゾーン」",has(z,"zone"));
  const r=xi[7]; E.addPlayerTag(P,r,"rebel",o2); E.addPlayerTag(P,r,"gossip",o2); E.comboTagCheck(P,o2);
  check("反抗期 + ゴシップ → 「騒動」(2つはまとまる)",has(r,"turmoil")&&!has(r,"rebel")&&!has(r,"gossip"));
  const m=xi[8]; E.addPlayerTag(P,m,"mood",o2); P.g.tags=[{ id:"momentum", n:5 }]; E.comboTagCheck(P,o2);
  check("ムードメーカー + 勢い → チームに「一体感」",P.g.tags.some(t=>t.id==="unity"));
  // 出来事の第2弾: 資金・ファン・SQUAD 全員の疲労
  P.money=5; P.g.tev={ k:"trip", id:null }; const m0=P.money; E.answerTagEvent(P,0);
  check("出来事「長距離遠征」で前の日に入ると資金 −0.5億・疲れが抜ける",Math.abs(P.money-(m0-0.5))<1e-9);
  P.g.tev={ k:"kids", id:null }; const f0=P.biz.fans; E.answerTagEvent(P,0);
  check("出来事「地元の子どもたち」でファンが増え、チームに「地域の誇り」",P.biz.fans>f0&&P.g.tags.some(t=>t.id==="pride"));
}
// 長い期間の賞(→docs/37)
{
  console.log("\n■ 長い期間の賞");
  const S=E.newCareer(31), W=E.worldOf(S), out=[], id=S.sq.find(x=>E.CARDS[x].pos==="FW");
  for(const c of S.league.clubs)if(c!=="me"){ const t=S.league.table[c]; t.p=14; t.gf=20; t.w=6; t.ga=18; }
  E.awLeagueAdd(S,{ played:S.sq.slice(0,11), goals:{ [id]:30 }, assists:{ [id]:2 }, rate:{ [id]:7.5 } });
  const race=E.awRace(S,"scorer",5);
  check("得点王レース: 自分の選手とライバル(相手のクラブのエース)が並ぶ",race[0].id===id&&race.some(x=>!x.me),race.map(x=>x.id+":"+x.v).join(" "));
  E.awCycleEnd(S,out);
  check("リーグの1周の終わり: 得点王は自分の選手。ごほうびはスター選手",(S.g.pl[id].tags||[]).some(t=>t.id==="star")&&S.awards.some(a=>a.key==="scorer"&&a.id===id),out.filter(x=>/🏅/.test(x)).join(" / "));
  check("受賞歴はカードに残る",E.awHonorTxt(S,id).length>0,E.awHonorTxt(S,id).join(","));
  check("周が終わるとリーグの成績は空に",Object.keys(S.lstat).length===0);
  const T=S.tstat; T[id]={ ap:60, gl:80, as:20, mvp:15, rs:60*7.6, rn:60 }; S.titles=["PRE","LG","KINGS"].map(comp=>({ comp, term:S.term, at:1 })); S.rec={ w:70, d:20, l:10, gf:200, ga:60 };
  E.awTermEnd(S);
  check("任期の終わり: 5つの賞の授賞(候補3人まで)",S.tAwards.length===5&&S.tAwards.every(a=>a.cand.length>=1&&a.cand.length<=3),S.tAwards.map(a=>a.key+":"+a.win.id).join(" "));
  check("年間最優秀選手を取ると賞金が入り、次の任期に受賞者のタグが付く予定",S.tAwards.find(a=>a.key==="poy").win.id===id&&S.awBonus&&S.awBonus.money>0&&S.awNext.some(a=>a.id===id),S.awBonus&&S.awBonus.money+"億(次のクラブで付く)");
  E.awNextTerm(S);
  check("次の任期の初めに「受賞者」と(年間最優秀は)スター選手",(S.g.pl[id].tags||[]).some(t=>t.id==="laureate"));
}
// 見直し2周目の不具合(→docs/69 A)
{
  console.log("\n■ 見直し2周目(docs/69)");
  const S=E.newCareer(61), W=E.worldOf(S), on=S.sq.slice(0,11), out=[];
  // A4 連勝で段が下がらない・負けたら1段戻る
  S.g.tags=[{ id:"rush", n:null }]; E.addTeamTag(S,"momentum",out); check("上の段が付いている間は、下の段で上書きしない",S.g.tags.length===1&&S.g.tags[0].id==="rush");
  S.g.tags=[{ id:"march", n:null }]; E.applyResult(S,W,E.nextFixture(S,W),{ hg:0, ag:1, played:on, onPitch:on, starters:on });
  check("負けたら1段だけ戻る",S.g.tags.some(t=>t.id==="rush")&&!S.g.tags.some(t=>t.id==="march"));
  // A5 賞の点数は、その任期のタイトルだけ
  const T=E.newCareer(62); T.titles=[...Array(20)].map((_,i)=>({ comp:"KINGS", term:0, at:i })); T.rec={ w:20, d:20, l:60, gf:0, ga:0 };
  E.awTermEnd(T); const m=T.tAwards.find(a=>a.key==="mgr").cand.find(x=>x.id==="mgr"); check("最優秀監督の点数に、前の任期のタイトルは入らない",!m||m.v<=20,m?m.v+"":"候補外");
  // A3 外した選手あての出来事は片づく / A18 資金が足りない答えは選べない
  const U=E.newCareer(63), id=U.sq[3], inn=Object.keys(E.CARDS).find(k=>!U.sq.includes(k)&&E.CARDS[k].pos===E.CARDS[id].pos);
  U.coll[inn]=1; U.g.tev={ k:"extra", id }; U.g.prop={ id, opts:[], src:"rate" }; E.swapSquad(U,id,inn);
  check("外した選手あての出来事と提案は片づく",!U.g.tev&&!U.g.prop);
  U.money=0; U.g.tev={ k:"trainee", id:null }; const r0=E.answerTagEvent(U,0); check("資金が足りない答えは選べない",r0.length===0&&!!U.g.tev&&U.money===0);
  E.answerTagEvent(U,1); check("払わない答えは選べる",!U.g.tev);
  const Z=E.scoopOf(U); Z.rep={ k:"youth", ok:true, at:0 }; E.scoopAnswer(U,0); check("スクープも、足りなければ払えない",!!Z.rep&&U.money===0);
  // A12・A13 次の任期
  Z.invest={ at:95, w0:0 }; U.awBonus={ money:2.5, fans:3000 }; U.played=100; U.termOver=true; E.newTerm(U,W);
  check("前のクラブの調べもの・約束は持ち越さない",!Z.rep&&!Z.invest);
  const of=E.offersOf(U)[0], m0=of.money, f0=of.fans; E.pickOffer(U,W,0); check("賞の賞金とファンは次のクラブで付く",U.money===m0+2.5&&U.biz.fans===f0+3000&&!U.awBonus);
}
// 相手のタグと連携の育ち(→docs/70)
{
  console.log("\n■ 相手のタグ(docs/70)");
  const Q=E.TUNING.oppTag, mk=(pl,term)=>{ const S=E.newCareer(71), W=E.worldOf(S); S.played=pl; S.term=term; S.league.done=10; return [S,W,E.nextFixture(S,W)]; };
  const strong=S=>{ S.g.graph={ O:100,D:100,R:100,S:100,P:100,C:100 }; S.g.gold={ O:true,S:true,R:true }; for(const id in S.g.pl){ S.g.pl[id].is=5; S.g.pl[id].up={ off:3, def:3, tec:3, pow:3, spd:3, sta:3 }; } };
  Q.p=1;
  { const [S,,fx]=mk(80,2); strong(S); const d=E.oppDefOf(S,fx), n=E.oppTags(S,fx.opp).length, a=JSON.stringify(S.ot.tags); check("ずっと弱い相手には、任期の後半にタグが付く",n>=1&&n<=3,n+"");
    S.g.graph={ O:0,D:0,R:0,S:0,P:0,C:0 }; S.g.gold={}; E.oppDefOf(S,fx); check("同じ試合の準備の間は付け直さない",JSON.stringify(S.ot.tags)===a);
    const c0=E.CARDS[d.xi[5].card.id].sta; check("カードの元の数字は変わらない",d.xi[5].card.sta>c0-1&&E.CARDS[d.xi[5].card.id].sta===c0);
    const w0=E.oppWorth(S,fx); S.ot.tags={}; check("タグの付いた相手に勝つほうがファンが増える",w0>E.oppWorth(S,fx),w0+"");
    S.ot.beat={ x:1 }; E.newTerm(S,E.worldOf(S)); check("任期が変わると消える",!S.ot||!Object.keys(S.ot.tags).length); }
  { const [S,,fx]=mk(10,2); strong(S); check("任期の序盤には付かない",E.oppDefOf(S,fx).otags.length===0); }
  { const [S,,fx]=mk(80,1); strong(S); E.oppDefOf(S,fx); check("初めての任期は1つまで",E.oppTags(S,fx.opp).length<=1); }
  { const [S,,fx]=mk(80,2); S.g.graph={ O:0,D:0,R:0,S:0,P:0,C:0 }; check("力の近い相手には付かない",E.defPower(E.playerDef(S,fx))-E.defPower(E.oppDefOf(S,fx))>=Q.gap[0]||E.oppTags(S,fx.opp).length===0); }
  { const sum=pl=>{ const [S,,fx]=mk(pl,2); return E.oppDefOf(S,fx).links.reduce((s,l)=>s+l[2],0); }; check("相手の連携は任期が進むほど太く増える",sum(0)<sum(50)&&sum(50)<sum(95),sum(0)+" → "+sum(50)+" → "+sum(95)); }
  check("COACHING NOTE の数には入らない",!E.noteAll||!Object.values(E.noteAll()).some(v=>v.some(id=>/^op_/.test(id))));
  Q.p=0.65;
  // 覚醒の星(§70.10)
  { const S=E.newCareer(72), W=E.worldOf(S), opp=W.clubs.find(c=>E.tierOf(c)===1), top=W.clubs.find(c=>E.tierOf(c)===5), fx={ opp, slot:0, kind:"cup" }, kp=E.TEAMS[opp].kp, L=[], P=[];
    for(const p of [0,20,40,60,80,99]){ S.played=p; const c=E.oppDefOf(S,fx).xi.find(x=>x.card.id===kp).card; L.push(E.oppStarLv(S,fx)); P.push(E.STATS.reduce((s,k)=>s+c[k],0)); }
    check("弱いクラブの KP は任期の間に★5 まで育つ",L[0]===0&&L[5]===5&&L.every((v,i)=>!i||v>=L[i-1])&&P[5]-P[0]>=15,L.join("→")+" / "+P.map(v=>v.toFixed(0)).join("→"));
    check("覚醒すると札と新聞に出る",E.oppStarTag(S,fx).id==="op_star");
    check("強いクラブと日程の外の試合には居ない",E.oppStarLv(S,{ opp:top, slot:0 })===0&&E.oppStarLv(S,{ opp })===0);
    check("元のカードは変わらない",E.CARDS[kp].is==null); }
}
// ゴシップの秘密の情報(→docs/38)
{
  console.log("\n■ スクープ");
  const S=E.newCareer(41), W=E.worldOf(S), K=E.TUNING.scoop; K.p=1;
  const sc0=E.scoopLead(S,E.mulberry32(7));
  check("新聞の号に手がかり(うわさ)ができる",!!sc0&&/【うわさ】/.test(sc0.txt),sc0&&sc0.txt);
  while(!E.TEAMS[E.upcoming(S,1)[0].opp])S.slot++;   // 相手の決まっている試合まで進める
  const opp=E.upcoming(S,1)[0].opp, sc={ k:"ace", opp, ace:E.TEAMS[opp].kp, at:S.played, txt:"【うわさ】" };
  K.truth=[1,1,1,1,1,1]; const Z=E.scoopOf(S), nt={ k:"night", id:S.sq[3], at:S.played, txt:"" };
  check("判子を押すと秘書が調べ始める(同時に1つ)",E.scoopAsk(S,nt)&&!!Z.inv&&!Z.rep&&!E.scoopAsk(S,Object.assign({},nt,{ asked:false })));
  E.scoopAfterMatch(S,{ opp:"x" }); check("次の試合のあとに報告が来る(本当の秘密)",!!Z.rep&&Z.rep.ok&&!Z.inv); Z.rep=null;
  // 次の相手の情報は、試合の前に報告する(→docs/38 §38.7)
  S.played++; check("その試合が終わった相手の情報は調べられない",!E.scoopAsk(S,sc)); S.played--;
  check("相手の情報は、その場で報告が来る",E.scoopAsk(S,sc)&&!!Z.rep&&Z.rep.ok&&!Z.inv);
  { const r=Z.rep; E.scoopAfterMatch(S,{ opp }); check("答えないまま試合が終われば、相手の報告は消える",!Z.rep);
    Z.inv=r; E.scoopMigrate(S); check("前のセーブの調査中(これからの相手)は、その場で報告になる",!!Z.rep&&!Z.inv);
    Z.rep=Object.assign({},r,{ at:S.played-1 }); E.scoopMigrate(S); check("前のセーブの終わった相手の報告は片づける",!Z.rep); Z.rep=r; }
  K.cheatP=0; E.scoopAnswer(S,0);
  const fx={ opp:sc.opp, kind:"cup" }, d=E.oppDefOf(S,fx), ace=d.xi.find(x=>x.card.id===sc.ace);
  Z.weak=null; const d0=E.oppDefOf(S,fx), ace0=d0.xi.find(x=>x.card.id===sc.ace);
  check("「そこを突く」と次の試合で相手のエースの能力が下がる",!!ace&&!!ace0&&ace.card.off<ace0.card.off,ace0&&ace0.card.off+" → "+(ace&&ace.card.off));
  Z.plan={ opp:sc.opp }; check("「対策を練る」と相手監督は布陣を変えない(頑固)",E.oppDefOf(S,fx).pers==="stubborn");
  E.scoopAfterMatch(S,fx); check("その相手と試合をしたら対策は使い終わる",!Z.plan);
  { // 断っても相手の事実は起きる。断る側はファン(→docs/71 §71.2)
    const f0=S.biz.fans; Z.rep={ k:"plan", ok:true, opp:sc.opp, at:S.played }; E.scoopAnswer(S,1);
    check("「気にしない」でも相手は布陣を変えてくる(よく動く)。ファンが少し増える",E.oppDefOf(S,fx).pers==="quick"&&S.biz.fans===f0+K.calmFans,E.oppDefOf(S,fx).pers+" "+(S.biz.fans-f0)); Z.plan=null;
    const base=E.oppDefOf(S,fx), diff=d=>d.xi.filter((x,i)=>x.card.id!==base.xi[i].card.id).length;
    Z.rep={ k:"rest", ok:true, opp:sc.opp, at:S.played }; E.scoopAnswer(S,1); const n1=diff(E.oppDefOf(S,fx));
    Z.rep={ k:"rest", ok:true, opp:sc.opp, at:S.played }; E.scoopAnswer(S,0); const n2=diff(E.oppDefOf(S,fx)); Z.rot=null;
    check("「普段どおり」でも相手は主力を休ませる(1人)。「全力で叩く」は2人",n1===K.rotCalm&&n2===2,n1+" / "+n2); }
  check("見つけた秘密は手帳に(スクープ)",!!(S.note&&S.note["sc:ace"])&&E.noteCat("sc:ace")==="scoop"&&E.noteHow("sc:ace").length>0);
  Z.rep={ k:"ob", ok:true, at:S.played }; E.scoopAnswer(S,0);
  check("伝説の OB に会うと隠しイベントの種(S.obSeed)",S.obSeed===true);
  // 極秘の情報(段4)は、終わった相手ではなく次の相手を指す(→docs/38 §38.7)
  { const T=E.newCareer(44), TW=E.worldOf(T), Y=E.scoopOf(T), on=T.sq.slice(0,11), dp=K.directP, w0=K.w; K.directP=1; K.w={ ace:1e9, plan:1e9, rest:1e9 };
    T.sec=E.newSec?E.newSec():T.sec; T.sec.bond={ s0:9999 }; T.sec.id="s0"; let n=0, bad=0;
    for(let i=0;i<30;i++){ Y.tk={ term:T.term, ks:[] }; const fx=E.nextFixture(T,TW); E.applyResult(T,TW,fx,{ hg:1, ag:0, played:on, onPitch:on, starters:on });
      if(Y.rep&&Y.rep.opp&&["ace","plan","rest"].includes(Y.rep.k)){ n++; const nf=E.nextFixture(T,TW); if(nf.opp!==Y.rep.opp)bad++; } Y.rep=null; }
    check("極秘の情報は次の相手のもの",n>5&&!bad,n+"件 / 外れ "+bad); K.directP=dp; K.w=w0; }
  // 後半のスクープ(→docs/53 §53.2)
  { const T=E.newCareer(43), Y=E.scoopOf(T), id=T.sq[3], m0=T.money;
    Y.rep={ k:"invest", ok:true, at:T.played }; E.scoopAnswer(T,0);
    check("投資家に会うと資金が増える",T.money>m0&&!!Y.invest,m0+" → "+T.money);
    const f0=T.biz.fans; T.played+=K.investN; E.scoopAfterMatch(T,{ opp:"x" });
    check("約束の勝ち数に届かないとファンが減る",T.biz.fans<f0&&!Y.invest);
    const m1=T.money; Y.rep={ k:"ledger", ok:true, at:T.played }; E.scoopAnswer(T,0);
    check("帳簿の穴を調べさせると調査費がかかる",T.money<m1);
    K.painP=1; Y.rep={ k:"pain", ok:true, at:T.played, id }; E.scoopAnswer(T,1);
    check("隠した痛みを放っておくとケガになる",T.g.pl[id].injN>0);
    const b0=T.g.pl[id].bond||0; Y.rep={ k:"poach", ok:true, at:T.played, id }; E.scoopAnswer(T,0);
    check("引き抜きの話を止めると絆が深まる",(T.g.pl[id].bond||0)>b0);
    const n0=Object.keys(T.coll).length; Y.rep={ k:"youth", ok:true, at:T.played }; E.scoopAnswer(T,0);
    check("下部組織の逸材を見に行くとルーキーカード",Object.keys(T.coll).filter(k=>E.CARDS[k]&&E.CARDS[k].rc).length>0&&Object.keys(T.coll).length>n0);
    Y.rep={ k:"bigsp", ok:true, at:T.played }; E.scoopAnswer(T,0);
    check("大口のスポンサーをもてなすと次の候補が1段上がる",T.biz.spPlus===true);
    const opp=Object.keys(E.TEAMS).find(k=>k!=="azr"&&E.TEAMS[k].xi&&E.TEAMS[k].bench&&E.TEAMS[k].bench.length>=2);
    if(opp){ const fx={ opp, kind:"cup" }, a=E.oppDefOf(T,fx).xi.map(x=>x.card.id).join();
      Y.rep={ k:"rest", ok:true, at:T.played, opp }; E.scoopAnswer(T,0);
      check("主力を休ませる噂が本当なら、次の試合で相手の先発が変わる",E.oppDefOf(T,fx).xi.map(x=>x.card.id).join()!==a); }
    K.painP=0.4; }
  K.p=0.3; K.truth=[0.4,0.55,0.7,0.85]; K.cheatP=0.4;
}
// コミュニケーションのパターン(→docs/39)
{
  console.log("\n■ コミュニケーション");
  const S=E.newCareer(51), xi=S.sq.slice(0,11), id=xi[9], o=[];
  S.lastPl={ goals:{ [id]:2 }, rate:{}, mvp:null };
  check("前の試合で点を取った選手は、そのことを話す(場面)",E.voiceScene(S,id)==="scored",E.voiceOf(S,id,"talk"));
  S.g.step="comm"; S.g.cn=0; S.g.pl[id].mot=0; S.g.pl[id].injN=1; E.doTalk(S,id); S.g.cn=0;
  check("ケガを手当てしたあとは「ケガ明け」の場面",E.voiceScene(S,id)==="back",E.voiceOf(S,id,"talk"));
  const w=xi[5]; E.addPlayerTag(S,w,"doubt",o); S.g.pl[w].mot=2;
  check("迷いのある選手は相談の3択が出る(言い方は3つ)",E.worryOf(S,w)==="doubt"&&E.consultOpts(S,w).length===3);
  S.g.cn=0; const best=E.CONSULT_BEST[E.persOf(w)], m0=S.g.pl[w].mot, r=E.doConsult(S,w,best);
  check("性格に合う言い方なら、やる気が大きく戻り、悩みのタグが消える",r.res===0&&S.g.pl[w].mot>=m0+2&&!(S.g.pl[w].tags||[]).some(t=>t.id==="doubt"),m0+" → "+S.g.pl[w].mot);
  const v=xi[6]; E.addPlayerTag(S,v,"doubt",o); S.g.pl[v].mot=2; S.g.cn=0;
  const bad=[0,1,2].find(i=>i!==E.CONSULT_BEST[E.persOf(v)]), r2=E.doConsult(S,v,bad);
  check("合わない言い方なら、いつものケアと同じ(タグは残る)",r2.res===1&&(S.g.pl[v].tags||[]).some(t=>t.id==="doubt"));
  const rx=E.reactOf(S,id,"lounge",2);
  check("返事は種類と性格で変わる(ラウンジの失敗)",/「.+」/.test(rx),rx);
  check("監督の言葉は悩みに合わせる",E.mgrSay(S,"talk",0,v).length>0,E.mgrSay(S,"talk",0,v));
}
// 選手の性格(→docs/40)
{
  console.log("\n■ 性格");
  check("性格は10",E.PERS_IDS.length===10&&E.PERS_LABEL.length===10);
  check("手元の一覧で決めた性格がカードに乗る(エースの FW = 陽気なムードメーカー)",E.persIdOf("mcb10")==="cheer",E.persIdOf("mcb10"));
  const S=E.newCareer(61), seen={}, bad=[];
  for(const id of Object.keys(E.CARDS)){ const p=E.persIdOf(id); if(seen[p])continue; seen[p]=id; }
  for(const p of E.PERS_IDS){ const id=seen[p]; if(!id){ bad.push(p+":カード無し"); continue; }
    if(!S.g.pl[id])S.g.pl[id]=JSON.parse(JSON.stringify(S.g.pl[S.sq[0]]));
    const v=E.voiceOf(S,id,"talk"), r=E.reactOf(S,id,"lounge",2), c=E.CONSULT.low.confess[E.persOf(id)];
    if(!v||!r||/undefined/.test(r)||!c)bad.push(p); }
  check("10の性格すべてで、話しかけ・返事・相談の言葉がある",bad.length===0,bad.join(","));
  const hot=Object.keys(E.CARDS).find(id=>E.persIdOf(id)==="hot"&&!E.CARDS[id].age||E.persIdOf(id)==="hot"), base=Object.assign({},E.CARDS[hot],{ pers:"praise" });
  check("熱血漢はキャプテンに向く",E.capApt(E.CARDS[hot])>=E.capApt(base)&&E.capApt(E.CARDS[hot])>0);
  const sens=Object.keys(E.CARDS).find(id=>E.persIdOf(id)==="sens"), cool=Object.keys(E.CARDS).find(id=>E.persIdOf(id)==="cool");
  check("繊細は調子が上下しやすく、クールは落ちにくい",E.persK(sens,"motDown")>1&&E.persK(cool,"motDown")<1,E.persK(sens,"motDown")+" / "+E.persK(cool,"motDown"));
}
// オールタイムレジェンド(→docs/43)
{
  console.log("\n■ オールタイムレジェンド");
  const T=E.TEAMS.ACM, W=E.worldOf(E.newCareer(3));
  check("伝説のチーム(ACミラン 2004-05)は16人で、世界のリーグ・大会には入らない",!!T&&T.legend&&T.xi.length===11&&T.bench.length===5&&!W.clubs.includes("ACM"));
  check("伝説のカードはすべて ALL-TIME LEGENDS(A)",T.xi.concat(T.bench).every(id=>E.CARDS[id].rar==="A"&&E.CARDS[id].season==="04-05"));
  const S=E.newCareer(9); let a=0; for(let k=0;k<5000;k++){ S.played=k; if(E.CARDS[E.drawCard(S)].rar==="A")a++; }
  check("オールタイムレジェンドはめったに出ない(5000枚で 3〜25枚)",a>=3&&a<=25,a+"枚");
}
// ルーキーカード(→docs/43 B)
{
  console.log("\n■ ルーキーカード");
  const rc=(E.ROOKIE_ROWS||[]).map(r=>r[0]);
  check("ルーキーカードはパックから出て、相手のクラブの16人には入らない",rc.length>0&&rc.every(id=>E.CARDS[id].rc&&E.POOL.includes(id))&&!Object.values(E.TEAMS).some(T=>(T.xi||[]).concat(T.bench||[]).some(id=>rc.includes(id))));
  const S=E.newCareer(71), id=rc[0], base=Object.assign({},E.CARDS[id],{ rc:false });
  E.CARDS["_rc_base"]=Object.assign({},base,{ id:"_rc_base" });
  check("ルーキーカードは育ちやすい(経験 ×1.3)",Math.abs(E.growK(id,S)/E.growK("_rc_base",S)-E.TUNING.rc.grow)<1e-9);
  delete E.CARDS["_rc_base"];
  S.coll[id]=1; E.swapSquad(S,S.sq[12],id); const o=[]; S.g.pl[id].is=E.TUNING.rc.starIs; S.played++;
  E.playerTagsAfterMatch(S,{ kind:"friendly" },{ played:[], starters:[], goals:{}, rate:{}, win:false, lose:false, inj:[] },o,null);
  check("個人能力が ★4 に届くと「ライジングスター」(能力すべて +1)",(S.g.pl[id].tags||[]).some(t=>t.id==="rising"),o.join(" / "));
}
// レジェンドマッチ(→docs/44)
{
  console.log("\n■ レジェンドマッチ");
  const S=E.newCareer(81), o=[];
  E.lmOnTitle(S,"CONTI",o);
  check("2大巨頭(CT・ICC)以外の優勝では招待状は届かない",!E.lmState(S).inv);
  S.obSeed=true; E.lmOnTitle(S,"CT",o);
  check("OB に会ったあとに CT を獲ると、招待状(伝説のチーム)",E.lmState(S).inv&&E.lmState(S).inv.team==="ACM",o.join(" / "));
  const Z=E.lmState(S); Z.inv=null; Z.done=S.term; E.lmOnTitle(S,"ICC",o);
  check("勝っても負けても、任期に1回まで",!Z.inv);
  let n=0; for(let k=0;k<400;k++){ const T=E.newCareer(1000+k); T.played=k; E.lmOnTitle(T,"ICC",[]); if(E.lmState(T).inv)n++; }
  check("OB に会っていなくても、まれに届く(400回で 20〜110回 = 約15%)",n>=20&&n<=110,n+"回");
  const P=E.newCareer(82), got=E.lmPack(P,"ACM"), own=E.TEAMS.ACM.xi.concat(E.TEAMS.ACM.bench);
  check("レジェンドパックは3枚。1枚目は勝った伝説のチームから(ALL-TIME LEGENDS)",got.length===3&&own.includes(got[0].id)&&got.every(g=>P.coll[g.id]>=1));
  let a=0; for(let k=0;k<300;k++){ const Q=E.newCareer(2000+k); Q.term=k+1; for(const g of E.lmPack(Q,"ACM").slice(1))if(E.CARDS[g.id].rar==="A")a++; }
  // 正規の道(→docs/53 §53.3)
  { const T=E.newCareer(83), Z=E.lmState(T), LK=E.TUNING.lm, op=LK.offP; LK.offP=1; const o=[];
    E.lmOnTitle(T,"PRE",o);
    check("レガシーを解放していなければ、正規の招待は来ない",!Z.inv);
    T.story=T.story||{}; T.story.done={ ars11:true, rma10:true };
    E.lmOnTitle(T,"PRE",o);
    check("秘書が最良のパートナーでなければ、正規の招待は来ない",!Z.inv);
    T.sec.bond[E.secOf(T).id]=E.TUNING.sec.lv[4]; E.lmOnTitle(T,"PRE",o);
    check("最良のパートナーなら、カップを獲ると解放したレガシーのチームから招待",!!Z.inv&&Z.inv.hero==="ars11"&&Z.inv.team==="ARS",o.join(" / "));
    Z.inv=null; E.lmOnTitle(T,"PRE",o);
    check("次は、まだ当たっていないレガシーのチーム",!!Z.inv&&Z.inv.team==="RMA");
    Z.inv=null; E.lmOnTitle(T,"PRE",o);
    check("1チームにつき任期に1度まで",!Z.inv);
    T.term++; E.lmOnTitle(T,"PRE",o);
    check("次の任期にはまた抽選がある",!!Z.inv);
    check("解放したレガシーは最大6チーム",E.lmLegacyTeams({ story:{ done:{ acm09:1, ars11:1, rma10:1, mun09:1, int08:1, bar10:1 } } }).length===6);
    LK.offP=op; }
  check("2枚目・3枚目は約30%でオールタイムレジェンド(600枚で 140〜230枚)",a>=140&&a<=230,a+"枚");
}
{ // 師弟関係(→docs/53 §53.9)
  console.log("\n■ 師弟関係");
  const S=E.newCareer(5301); S.club=S.club||{ name:"T" };
  check("1任期目は3試合目まで申し出が来ない(→docs/36 §36.5)",!E.mentorInvite(S));
  S.rec.w=3;
  const inv=E.mentorInvite(S);
  check("レガシーに要る称号を持っていなければ、序盤に師匠から申し出(表の上から)",!!inv&&inv.t==="magic",inv&&inv.t);
  check("申し出は1任期に1度",!E.mentorInvite(S));
  E.mentorAnswer(S,true);
  check("受けると師弟関係(この任期)",E.mtActive(S)==="magic");
  S.ts.kpCh=10; const o=[]; E.mentorAfterMatch(S,o);
  check("LESSON 1 を越えると、ごほうびの教え(ミーティングの経験 ×1.5)",E.mtOf(S).step===1&&E.mentorK(S,"meet")===1.5&&E.mentorK(S,"ind")===1,o.join(" / "));
  for(let i=0;i<5;i++)E.mentorAfterMatch(S,[]);
  check("教えは5試合で終わる",E.mentorK(S,"meet")===1);
  S.ts.kpCh=30; S.rec={ w:12, d:3, l:5, gf:0, ga:0 }; const id=S.sq[0], m0=S.g.pl[id].mot; const o2=[]; E.mentorAfterMatch(S,o2);
  check("条件を満たしていれば LESSON 2 と 3 を続けて越え、師匠が認める",E.mtOf(S).step===3&&/認めた/.test(o2.join(" "))&&S.g.pl[id].mot>=Math.min(4,m0),o2.join(" / "));
  check("認められると、次の号の1面の種(新聞)",(S.pnews||[]).some(n=>n.t==="mentor"));
  { const x=E.termFacts(S); x.titles=9; x.sWins=9; x.wr=0.9; x.awake=9;   // ほかの称号の条件もそろえても
    check("師匠に認められた任期は、師匠の称号になる(→docs/69 C6)",E.pickTitle(S,x).id==="magic"); }
  S.term++; check("任期が終われば師弟関係も終わる",!E.mtActive(S));
  S.career=(S.career||[]).concat([{ title:"magic" }]); E.mtOf(S).asked=0;
  check("取った称号は候補から外れる(次の称号へ)",E.mtCandidate(S)==="fighter");
  S.story=S.story||{}; S.story.done={ acm09:1, ars11:1, rma10:1, mun09:1, int08:1, bar10:1 };
  check("レガシーを全部終えていれば、申し出は来ない",!E.mtCandidate(S));
  const T=E.newCareer(5302); T.club={ name:"T" }; T.rec={ w:8, d:1, l:2, gf:0, ga:0 };
  check("11試合目からは申し出が来ない",!E.mentorInvite(T));
}
{ // フラグメント(→docs/48)
  console.log("\n■ フラグメント");
  const S=E.newCareer(4801), F=E.TUNING.frag;
  const k=E.POOL.find(id=>E.CARDS[id].rar==="K"), w=E.POOL.find(id=>E.CARDS[id].rar==="W");
  S.coll[k]=1;
  check("重なりの無いカードは交換できない",E.fragExchange(S,k)===null&&S.coll[k]===1);
  S.coll[k]=2001; const cnt={}; for(let i=0;i<2000;i++){ const key=E.fragExchange(S,k); const a=key.split(":")[0]; cnt[a]=(cnt[a]||0)+1; }
  const v=E.fragVals(E.CARDS[k]), FW=Object.assign({},F.w,{ RARE:F.rareW.K }), tot=Object.keys(v).reduce((x,a)=>x+FW[a],0);
  const off=Object.keys(v).every(a=>Math.abs((cnt[a]||0)/2000-FW[a]/tot)<0.03);
  check("交換1回でカードが1枚減り、属性は重みどおりに出る(ワールドクラスの RARE は 6% ほど)",S.coll[k]===1&&off,JSON.stringify(cnt));
  check("どのキーも、そのカードの属性の値。グレードはそのカードのレア度(→docs/51 §51.8)",Object.keys(S.frag).every(key=>{ const [a,x,g]=E.fragSplit(key); return String(v[a])===x&&g==="K"&&(a==="RARE"||/@K$/.test(key)); }));
  const S2=E.newCareer(4807); S2.coll[w]=2; const kw=E.fragExchange(S2,w);
  check("白のカードのフラグメントはグレードの印が付かない(古いセーブのキーと同じ形)",!/@/.test(kw)&&E.fragSplit(kw)[2]==="W");
  check("白のカードからは RARE が出ない",!("RARE" in E.fragVals(E.CARDS[w])));
  const T=E.newCareer(4802); T.coll[k]=4; T.coll[w]=3; const got=E.fragExchangeAll(T);
  check("まとめて交換は、どのカードも1枚残す",got.length===5&&T.coll[k]===1&&T.coll[w]===1);
  check("組める数はリーグの格で 1 / 2 / 3",[1,2,3].every(g=>{ T.grade=g; return E.fragSlots(T)===F.slots[g-1]; }));
  const U=E.newCareer(4803); U.grade=3;
  const cb=E.POOL.filter(id=>E.CARDS[id].roles[0]==="CB"), nat=E.CARDS[cb[0]].nat;
  U.frag={ "POS:CB":30, ["NAT:"+nat]:30, "POS:GK":5, "RARE:L":10 };
  check("同じ属性は1つまで(組み直すと入れ替わる)",E.fragToggle(U,"POS:CB")&&E.fragToggle(U,"POS:GK")&&U.fragSet.join()==="POS:GK"&&E.fragToggle(U,"POS:CB")&&E.fragToggle(U,"NAT:"+nat)&&U.fragSet.length===2);
  const rar={}; let hit2=0, n=0;
  for(let i=0;i<30;i++){ U.played=i; const r=E.payout(U); n++; const c=E.CARDS[r.id]; rar[c.rar]=(rar[c.rar]||0)+1;
    if(c.roles[0]==="CB"&&c.nat===nat)hit2++; if(!r.frag||r.frag.of!==2)n=-999; }
  check("組んだ条件に合う選手から引き、引くたびに1つずつ使う(30回で 30 → 0)",n===30&&!U.frag["POS:CB"]&&U.fragSet.length===0,"全部合う "+hit2+"/30 "+JSON.stringify(rar));
  const V=E.newCareer(4804); V.grade=3; V.frag={ "RARE:L":5, "POS:CF":5 }; E.fragToggle(V,"RARE:L"); E.fragToggle(V,"POS:CF");
  let allL=true; for(let i=0;i<5;i++){ V.played=i; const r=E.payout(V); if(E.CARDS[r.id].rar!=="L")allL=false; }
  check("RARE を組むと、そのレア度から引く",allL&&!V.frag["RARE:L"]);
  const X=E.newCareer(4805); X.grade=2; X.frag={ "POS:CB":4000 }; E.fragToggle(X,"POS:CB"); const rr={};   // Premier は隠れた率が掛かるので 1st Div で(→docs/58 C10)
  for(let i=0;i<4000;i++){ X.played=i; X.term=1+Math.floor(i/100); const r=E.payout(X); const c=E.CARDS[r.id]; rr[c.rar]=(rr[c.rar]||0)+1; }
  check("RARE を組まなければ、レア度は標準の率(白 6割・ワールドクラス 1割弱)",Math.abs(rr.W/4000-0.598)<0.04&&Math.abs((rr.K||0)/4000-0.085)<0.02,JSON.stringify(rr));
  const Y=E.newCareer(4806), WY=E.worldOf(Y); Y.frag={ "POS:CB":3 }; Y.fragSet=["POS:CB"];
  let g=0; while(!Y.termOver&&g<200){ const fx=E.nextFixture(Y,WY), m=E.fixtureMatch(Y,fx); m.home.cpu=true; const M=E.simulateMatch(m.home,m.away,m.seed,m.opts);
    E.applyResult(Y,WY,fx,{ hg:M.home.score, ag:M.away.score, pso:M.pso, layout:null, kp:null, played:m.home.xi.map(x=>x.card.id), onPitch:M.home.players.map(p=>p.id), starters:m.home.xi.map(x=>x.card.id), subs:0, kpCh:0, inj:[] }); g++;
    if(g===1)check("試合のあとの払い出しでも使う(3 → 2)",Y.frag["POS:CB"]===2); if(g===5)Y.frag["NAT:ESP"]=7; }
  E.startNextTerm(Y,WY);
  check("フラグメントは任期をまたいで残る",Y.frag["NAT:ESP"]===7);
  check("グレードの倍率: 白 ×1・ワールドクラス3つ ×2.5・RARE は数えない",E.fragGradeK(["POS:CB"])===1&&Math.abs(E.fragGradeK(["POS:CB@K","AGE:20-24@K","KP:x@K"])-2.5)<1e-9&&E.fragGradeK(["RARE:L","POS:CB@B"])===1.15);
  const pk0=E.TUNING.pack.hid.premK; E.TUNING.pack.hid.premK=1;   // Premier の隠れた率は外して測る
  const Z=E.newCareer(4808); Z.grade=3; Z.frag={ "POS:CB@K":3000, "AGE:20-24@K":3000, "ERA:2000-@K":3000 }; ["POS:CB@K","AGE:20-24@K","ERA:2000-@K"].forEach(x=>E.fragToggle(Z,x)); const rz={};
  for(let i=0;i<3000;i++){ Z.played=i; Z.term=1+Math.floor(i/100); const r=E.payout(Z); const c=E.CARDS[r.id]; rz[c.rar]=(rz[c.rar]||0)+1; }
  check("ワールドクラスのグレードを3つ組むと、ワールドクラス以上の率が 2.5倍(白から引く)",Math.abs((rz.K||0)/3000-0.085*2.5)<0.025&&Math.abs((rz.B||0)/3000-0.30)<0.03,JSON.stringify(rz));
  E.TUNING.pack.hid.premK=pk0;
  { const Q=E.newCareer(4809); const cnt=(grade,title)=>{ let k=0; Q.grade=grade; for(let i=0;i<3000;i++){ Q.played=i; Q.term=1+Math.floor(i/100); Q.titleNow=title; const r=E.payout(Q); if("KLA".includes(E.CARDS[r.id].rar))k++; } Q.titleNow=null; return k/3000; };
    const a=cnt(1,null), b=cnt(3,null), c=cnt(1,[{ comp:"CONTI" }]);
    check("隠れた率: Premier でワールドクラス以上 ×1.3、A 以上の大会の優勝の直後は ×3(→docs/58 C10)",Math.abs(b/a-1.3)<0.15&&Math.abs(c/a-3)<0.4,(a*100).toFixed(1)+"% / "+(b*100).toFixed(1)+"% / "+(c*100).toFixed(1)+"%"); }
}
{ // カードの通算の記録(→docs/51 §51.12。輝きは廃止 →docs/58 §58.9)
  console.log("\n■ カードの通算の記録");
  const S=E.newCareer(5101);
  const fw=E.POOL.find(id=>E.CARDS[id].pos==="FW"&&E.CARDS[id].rar==="W"), df=E.POOL.find(id=>E.CARDS[id].pos==="DF"&&E.CARDS[id].rar==="W");
  for(let i=0;i<300;i++)E.carAfterMatch(S,{ played:[fw,df], goals:i%3===0?{ [fw]:1 }:{}, assists:{}, mvp:i%10===0?fw:null },i%2,0);
  check("出場・得点・MVP・無失点(DF・GK)を積む",E.carOf(S,fw).ap===300&&E.carOf(S,fw).gl===100&&E.carOf(S,fw).mvp===30&&E.carOf(S,df).cs===150,JSON.stringify(E.carOf(S,fw)));
  const T=E.newCareer(5102), W=E.worldOf(T); T.car[T.sq[0]]={ ap:400, gl:200, as:200, mvp:50, cs:200, tt:0 };
  const g0=E.CARDS[T.sq[0]], gc=E.growCard(T,g0), base=E.newCareer(5102), gb=E.growCard(base,g0);
  check("長く使っても、カードは強くならない",E.STATS.every(k=>gc[k]===gb[k])&&gc.buffK===gb.buffK);
  E.startNextTerm(T,W);
  check("記録は任期をまたいで残る",T.car[T.sq[0]]&&T.car[T.sq[0]].ap===400);
}
{ // RIVALS(→docs/49 §49.1)
  console.log("\n■ RIVALS");
  const S=E.newCareer(4901), W=E.worldOf(S);
  for(let i=0;i<30&&!S.termOver;i++){ const fx=E.nextFixture(S,W), m=E.fixtureMatch(S,fx); m.home.cpu=true; const M=E.simulateMatch(m.home,m.away,m.seed,m.opts);
    E.applyResult(S,W,fx,{ hg:M.home.score, ag:M.away.score, pso:M.pso, layout:null, kp:null, played:m.home.xi.map(x=>x.card.id), onPitch:M.home.players.map(p=>p.id), starters:m.home.xi.map(x=>x.card.id), subs:0, kpCh:0, inj:[] }); }
  for(const id in S.g.pl){ S.g.pl[id].mot=3; S.g.pl[id].fat=0; }   // コードは調子と疲れを持たない(組み直すとふつうの調子)。比べる前にそろえる
  const code=E.rvEncode(S), R=E.rvDecode("https://example/#rival="+code), me=E.playerDef(S,{ kind:"friendly" }), d=E.rvDef(R);
  const same=me.xi.every((s,i)=>s.card.id===d.xi[i].card.id&&E.STATS.every(k=>Math.round(s.card[k])===d.xi[i].card[k])&&Math.abs(s.h-d.xi[i].h)<0.006&&Math.abs(s.x-d.xi[i].x)<0.6)&&me.bench.every((c,i)=>c.id===d.bench[i].id);
  check("コードから、先発11人・控え・能力・位置が元どおりに戻る(URL ごとでも読める)",!R.err&&same,"コード "+code.length+"文字");
  check("連携・成長グラフ・KP・監督の名前も戻る",JSON.stringify(me.links.map(l=>l[2]).sort())===JSON.stringify(R.links.map(l=>l[2]).sort())&&["O","D","R","C","S","P"].every(a=>Math.abs((me.graph[a]||0)-R.graph[a])<0.51)&&R.kp===me.kp);
  let gd=0; const N=120; for(let i=0;i<N;i++){ const M=E.simulateMatch(Object.assign(E.playerDef(S,{ kind:"friendly" }),{ cpu:true }),E.rvDef(R),7000+i); gd+=M.home.score-M.away.score; }
  check("組み直した相手は元のチームと互角(同じチームどうしの得失点差が ±0.35 以内)",Math.abs(gd/N)<0.35,(gd/N).toFixed(2));
  check("壊れたコード・別の版のコードは読まない",!!E.rvDecode("zzzz").err&&!!E.rvDecode("").err&&!!E.rvDecode(code.slice(0,20)).err);
  const T=E.newCareer(4902); T.frag={};
  const r1=E.rvResult(T,R,2,0,null,"2026-12-04"), r2=E.rvResult(T,R,1,0,null,"2026-12-04"), r3=E.rvResult(T,R,0,1,null,"2026-12-04"), r4=E.rvResult(T,R,1,1,[4,3],"2026-12-05");
  const x=T.rv.rec[E.rvKey(R)];
  check("戦績は相手ごと。勝ったら1日1回だけフラグメント(相手の選手の属性)",!!r1.frag&&!r2.frag&&!r3.frag&&!!r4.frag&&x.w===3&&x.l===1&&Object.values(T.frag).reduce((a,b)=>a+b,0)===2);
}
{ // レジェンドの軌跡(→docs/50)
  console.log("\n■ レジェンドの軌跡");
  const S=E.newCareer(5001), W=E.worldOf(S); S.club=E.defaultClub(); S.pay=2.5;
  check("称号を過去に取っていなければ招待は来ない",E.storyInvite(S)===null);
  S.career=[{ title:"magic" }]; S.story.asked=0;
  const inv=E.storyInvite(S);
  check("称号・年俸・未所持を満たせば招待。1任期に1回",!!inv&&inv.id==="acm09"&&E.storyInvite(S)===null);
  E.storyAnswer(S,true); const out=[];
  E.storyOnTitle(S,"LG",out); const no=!S.story.ready; E.storyOnTitle(S,"PRE",out);
  check("STEP の条件のタイトルを取ると挑める(ほかのタイトルでは起きない)",E.storyHero(S)==="acm09"&&no&&S.story.ready&&out.length===1);
  const st=E.storySetup(S);
  check("イベントマッチ: 主役が先発に入り、相手は決めた強さの段",st.home.xi.some(s=>s.card.id==="acm09")&&E.tierOf(st.opp)===3&&st.mis==="goalAst");
  const fail={ home:{ score:0 }, away:{ score:1 }, events:[] }, okM={ home:{ score:1 }, away:{ score:0 }, events:[{ type:"shot", res:"goal", side:"H", by:"x", as:"acm09" }] };
  const r0=E.storyResult(S,fail);
  check("失敗すると、もう一度タイトルを取るまで挑めない",!r0.ok&&!S.story.ready&&E.storySetup(S)===null);
  E.storyOnTitle(S,"PRE",[]); const r1=E.storyResult(S,okM);
  check("MF はアシストでも課題を満たし、STEP が進む",r1.ok&&S.story.step.acm09===1);
  { const n0=(S.paper||[]).length, art=E.storyArticle(S,r1,{ opp:st.opp },okM);
    check("STEP を越えた号の1面は主役の話(写真は主役・リードは足跡・同じ試合数の号と見分ける)",(S.paper||[]).length===n0+1&&art.photo==="acm09"&&art.ls&&art.topic==="story"&&art.lead===E.storyText("acm09","post",0)); }
  check("課題の判定: 先に失点して逆転 / 無失点 / 2点差",E.storyCheck("comeback","x",{ home:{ score:2 }, away:{ score:1 }, events:[{ type:"shot", res:"goal", side:"A" },{ type:"shot", res:"goal", side:"H" }] })&&
    !E.storyCheck("comeback","x",{ home:{ score:2 }, away:{ score:1 }, events:[{ type:"shot", res:"goal", side:"H" },{ type:"shot", res:"goal", side:"A" }] })&&
    E.storyCheck("clean","x",{ home:{ score:1 }, away:{ score:0 }, events:[] })&&E.storyCheck("win2","x",{ home:{ score:3 }, away:{ score:1 }, events:[] }));
  S.story.step.acm09=4; S.story.ready=true; const L=E.storySetup(S);
  check("STEP 5 の相手は主役の元の伝説のチーム(主役はそこから外す)",L.opp==="ACM"&&!L.away.xi.some(s=>s.card.id==="acm09"));
  const r5=E.storyResult(S,{ home:{ score:2 }, away:{ score:1 }, events:[{ type:"shot", res:"goal", side:"H", by:"acm09" }] });
  check("5つ越えると、選手の固有フラグメントを1つ",r5.ok&&r5.done&&S.frag["NAME:acm09"]===1);
  S.grade=1; E.fragToggle(S,"NAME:acm09"); const pk=E.payout(S);
  check("固有フラグメントを組むと、その選手が確定で出る(使えば無くなる)",pk.id==="acm09"&&!S.frag["NAME:acm09"]);
  S.story.asked=0; S.story.hero=null; check("持っている・終えた選手は招待されない",E.storyInvite(S)===null);
  const T=E.newCareer(5002); E.worldOf(T); T.club=E.defaultClub(); T.career=[{ title:"fighter" }]; T.pay=3; E.storyInvite(T); E.storyAnswer(T,true); T.story.step.ars11=2; T.term++;
  check("任期が変わるとレンタルは終わり、進んだ STEP は残る",E.storyHero(T)===null&&T.story.step.ars11===2);
  { const U=E.newCareer(5003), WU=E.worldOf(U); U.club=E.defaultClub(); U.career=[{ title:"fighter" }]; U.pay=3; E.storyInvite(U); E.storyAnswer(U,true);
    E.storyOnTitle(U,E.STORY_STEPS[0].comps[0],[]); U.termOver=true; E.endTerm(U);
    check("最後の試合で挑めるようになったら、任期の終わり(署名の前)でも挑める",U.story.ready&&!!E.storySetup(U)); }
}
{ // 育成の効き(→docs/55)
  console.log("\n■ 育成の効き");
  const C=id=>E.CARDS[id], find=r=>E.POOL.find(id=>C(id).rar===r);
  check("★1つの伸び幅はレア度で(W 1.8 / B 1.4 / K 1.0 / L 0.5 / ATLE 0)",["W","B","K","L","A"].map(r=>E.starGain(C(find(r)))).join("/")==="1.8/1.4/1/0.5/0");
  const S=E.newCareer(5501); E.worldOf(S); S.club=E.defaultClub();
  S.sq.slice(0,11).forEach(id=>{ S.g.pl[id].is=2; }); S.played=20;
  const out=E.POOL.find(id=>!S.sq.includes(id)&&C(id).rar==="W"&&C(id).age>24&&C(id).age<30); S.coll[out]=1;
  E.swapSquad(S,S.sq[3],out);
  check("任期の途中に入れた選手に「伸びしろ」(経験 ×2)",E.pHas(S,out,"newcomer")&&E.playerTagK(S,out,"exp")===2);
  S.g.pl[out].is=2; const o=[]; E.newcomerCheck(S,o);
  check("チームの★の平均に届くと「伸びしろ」は消える",!E.pHas(S,out,"newcomer"),o.join(" / "));
  check("王者の行進は能力を上げない(調子だけ)",!E.TAGS.march.stat);
}
{ // 殿堂(→docs/56)
  console.log("\n■ 殿堂");
  const S=E.newCareer(5601); E.worldOf(S); S.club=E.defaultClub();
  const a=S.sq[0], b=S.sq[1]; S.car=S.car||{}; S.car[a]={ ap:300 }; S.car[b]={ ap:10 };
  const got=E.hofJudge(S);
  check("通算300試合で殿堂入り",got.includes(a)&&!got.includes(b)&&S.hof[a].term===S.term);
  check("一度入ったら二度は入らない",!E.hofJudge(S).includes(a));
  check("殿堂入りは次の号の1面の種",(S.pnews||[]).some(n=>n.t==="hof"&&n.id===a));
  const at=E.POOL.find(id=>E.CARDS[id].rar==="A");
  S.car[at]={ ap:5 }; S.honors=S.honors||{}; S.honors[at]=[[1,"mvp"]]; check("長い期間の賞1つだけでは入らない",!E.hofJudge(S).includes(at));
  S.honors[at].push([2,"best11"]); check("長い期間の賞2つで入る",E.hofJudge(S).includes(at));
  { const N=E.newCareer(5603); E.worldOf(N); const x=N.sq[2]; N.car={ [x]:{ ap:265 } };
    check("出場があと40試合の先発は、殿堂入りが近い(秘書のほのめかし。→docs/56 §56.6)",E.hofNear(N)===x&&(N.car[x].ap=200,E.hofNear(N)===null)); }
  const T=E.newCareer(5602); E.worldOf(T); T.club=E.defaultClub(); T.club.emblem={ x:1 };
  E.endTerm(T); const last=T.career[T.career.length-1];
  check("歴代の記録にクラブの名前・色・エンブレムが残る",!!last.club&&last.club.name===T.club.name&&!!last.club.emblem);
}
{ // 出来事の続き(→docs/57)
  console.log("\n■ 出来事の続き");
  const S=E.newCareer(5701); E.worldOf(S); S.club=E.defaultClub(); S.played=10;
  const id=S.sq[2], ev=E.TAG_EVENTS.find(e=>e.k==="night");
  check("続きの出来事はふつうの抽選に入らない",E.TAG_EVENTS.filter(e=>e.chain).length>=12);
  let seeded=0, tries=0;
  while(!seeded&&tries<40){ S.played=10+tries; S.g.seeds=[]; S.g.tev={ k:"night", id }; E.answerTagEvent(S,1); seeded=(S.g.seeds||[]).length; tries++; }
  const sd=S.g.seeds[0];
  check("選んだものに続きがあれば、数試合後の種になる(率で)",!!sd&&sd.k==="c_night"&&sd.id===id&&sd.at>=S.played+3&&sd.at<=S.played+7,JSON.stringify(sd));
  S.g.tev=null; S.played=sd.at; E.tagEventRoll(S);
  check("時が来ると、続きの出来事が同じ選手で起きる",S.g.tev&&S.g.tev.k==="c_night"&&S.g.tev.id===id);
  const o=E.answerTagEvent(S,1);
  check("続きの選択の結果(また見逃すと問題児)",E.pHas(S,id,"trouble"),o.join(" / "));
  S.g.seeds=[{ k:"c_sorry", id:"none", at:0 }]; S.g.tev=null; E.tagEventRoll(S);
  check("選手が SQUAD にいなければ、続きは消える",!(S.g.tev&&S.g.tev.k==="c_sorry")&&!S.g.seeds.length);
  const T=E.newCareer(5702); E.worldOf(T); T.club=E.defaultClub(); const c0=Object.keys(T.coll).length;
  T.g.tev={ k:"c_youth", id:null }; const o2=E.answerTagEvent(T,0);
  check("下部組織に迎え入れると、ルーキーカード",Object.keys(T.coll).length===c0+1||/ルーキーカード/.test(o2.join("")),o2.join(" / "));
}
{ // 歴代の自分・秘書が覚えている(→docs/59)
  console.log("\n■ 歴代の自分・秘書が覚えている");
  const S=E.newCareer(5901), W=E.worldOf(S); S.club=E.defaultClub(); S.played=30; S.g.pl[S.sq[0]].is=4;
  E.endTerm(S); const c=S.career[S.career.length-1];
  check("任期の終わりのチームを歴代の記録に残す(先発11人以上・★も)",!!c.rv&&c.rv.pl.length>=11&&c.rv.pl.some(p=>p.is===4)&&!c.rv.code);
  const P=E.pastSelves(S); check("PAST SELVES に任期ごとに出る",P.length===1&&P[0].term===c.term&&/^TERM /.test(P[0].R.name)&&P[0].R.past===c.term);
  const r1=E.pastResult(S,c.term,1,0,null), r2=E.pastResult(S,c.term,2,0,null), r3=E.pastResult(S,c.term,0,1,null);
  check("初めて勝った任期に「超えた」印(2度目からは印だけ残る)",r1.first&&!r2.first&&r3.lose&&S.rv.past[c.term].beat&&S.rv.past[c.term].w===2&&S.rv.past[c.term].l===1);
  check("RIVALS の相手の一覧には混ぜない",Object.keys(S.rv.rec).length===0);
  const T=E.newCareer(5902); E.worldOf(T); T.club=E.defaultClub(); T.sec.chosen=true; T.played=0;
  check("任期1では振り返らない",E.secRecall(T)===null);
  T.career=[{ term:1, title:E.TITLES[0].id, w:30, d:10, l:20, club:{ name:"テスト・ユナイテッド" } }];
  const say=E.secRecall(T); check("任期2の幕開けに、前の任期・通算の試合を振り返る",typeof say==="string"&&say.length>0&&!/\{/.test(say),say);
  T.played=1; check("試合が始まったら振り返らない",E.secRecall(T)===null);
  T.played=40; const ms=E.secMilestone(T); T.played=41; check("通算100試合の節目にひと言",typeof ms==="string"&&/100/.test(ms)&&E.secMilestone(T)===null,ms);
}
{ // ロッカールーム: 負けたあとの課題とタグの増減(→docs/63 §63.10)
  console.log("\n■ ロッカールームの課題とタグ");
  const S=E.newCareer(6301); E.worldOf(S); S.played=5;
  const R={ no:5, hg:2, ag:3, pso:null, poss:44, sh:[11,20], on:[5,12], pass:[77,85] };
  S.mrep=R; const I=E.lockerIssue(S);
  check("負けて打たれたら、シュートの数字と守備練習",!!I&&I.p==="def"&&I.a===11&&I.b===20&&I.next==="守備練習",I&&I.say+I.ask);
  check("のぞいただけで練習の候補は決まらない",!S.g.opts);
  S.mrep=Object.assign({},R,{ hg:3 , ag:2 }); check("勝ちと引き分けでは課題を出さない",E.lockerIssue(S)===null&&(S.mrep=Object.assign({},R,{ hg:3 }),E.lockerIssue(S)===null));
  S.mrep=Object.assign({},R,{ hg:3, pso:[2,4] }); check("PK 負けでは出す",!!E.lockerIssue(S));
  S.mrep=R; S.sq.slice(0,5).forEach(id=>S.g.pl[id].load=E.TUNING.load.lv[1]); check("先発の疲れが多いと休養をすすめる",E.lockerIssue(S).rest===true);
  S.mrep=Object.assign({},R,{ no:4 }); check("前の試合の数字では出さない",E.lockerIssue(S)===null);
  const L=[];
  E.addTeamTag(S,"slump",L); E.addTeamTag(S,"promo",L); L.push("成長の知らせ");
  const V=E.tagMoves(S,L);
  check("チームのタグの増減をまとめ、ほかの行は残す",V.who.length===1&&V.who[0].id===null&&V.who[0].tags.some(t=>t.name===E.TAGS.slump.name&&!t.off&&t.bad)&&V.rest.includes("成長の知らせ"),JSON.stringify(V));
}
// 任期を通してたまる疲れ(→docs/72)
{
  console.log("\n■ たまる疲れ(docs/72)");
  const S=E.newCareer(72), W=E.worldOf(S), K=E.TUNING.load, xi=S.sq.slice(0,11), bn=S.sq.slice(11);
  for(let i=0;i<10;i++)E.applyResult(S,W,E.nextFixture(S,W),{ hg:1, ag:1, played:xi, onPitch:xi, starters:xi });
  const a=S.g.pl[xi[3]], b=bn.length?S.g.pl[bn[0]]:null;
  check("出続けた先発は10試合で段1に届く。控えはたまらない",E.loadLv(a)>=1&&(!b||(b.load||0)===0),(a.load||0).toFixed(1)+" / "+(b?b.load:"-"));
  check("試合の日の疲れ(fat)は、たまる疲れで増えない(試合のスタミナは今のまま)",a.fat<=E.TUNING.grow.int.fatMax);
  const l0=a.load; E.doRest(S); check("休養で全員のたまる疲れが抜ける",Math.abs(a.load-Math.max(0,l0-K.rest))<1e-9,l0.toFixed(1)+" → "+a.load.toFixed(1));
  a.load=K.lv[2]; a.lt=0; check("段3はケガの倍率が上がり、電池が空になる",E.loadInjK(a)===K.injK[3]&&E.batteryOf(a)===0);
  const fx=E.nextFixture(S,W), d=E.oppDefOf(S,fx);
  check("相手は基準の疲れ(普通の練習と同じ)で試合を始める",d.xi.every(x=>x.card.fat0>=K.oppFat0),K.oppFat0);
  // 過密日程のあいだは、相手がときどき主力を1人休ませる
  const T=E.newCareer(73), TW=E.worldOf(T); T.g.tags=[{ id:"crowded", n:null }]; let rot=0, n=0;
  for(let i=0;i<60;i++){ T.played=i; const f=E.nextFixture(T,TW); if(!f||!E.TEAMS[f.opp])continue; n++; if(E.oppDefOf(T,f).rested)rot++; }
  check("過密日程のあいだ、相手は3割ほど主力を休ませる",n>0&&rot/n>0.1&&rot/n<0.5,rot+"/"+n);
  T.g.tags=[]; check("過密日程でなければ休ませない",!E.oppRotates(T,E.nextFixture(T,TW)));
  { const U=E.newCareer(73), UW=E.worldOf(U), ids=U.sq.slice(0,4);
    for(const id of ids){ U.g.pl[id].load=0; U.g.pl[id].lt=1; E.addPlayerTag(U,id,"tire1",[]); }
    const o=[]; E.playerTagsAfterMatch(U,{ kind:"league" },{ played:[], starters:[] },o);
    check("休養のあと、疲れのタグが何人も消えたら1行にまとめる(→docs/72 §72.9)",o.filter(x=>/疲れが抜けた/.test(x)).length===1&&!o.some(x=>/疲労の蓄積/.test(x)),o.join(" / ")); }
}
console.log("\n■ 決め手の場面(docs/76)");
{
  const S=E.newCareer(81), ids=S.sq, mk=(hg,ag,events)=>({ home:{ cpu:false, score:hg }, away:{ score:ag }, events }), opp=Object.keys(E.CARDS).find(k=>!ids.includes(k));
  const goal=(id,min,o)=>Object.assign({ type:"shot", side:"H", res:"goal", by:id, min, ix:min },o);
  let L=E.handsOf(mk(1,0,[goal(ids[9],50)]));
  check("監督の手が無い得点は、場面にしない",L.length===0);
  L=E.handsOf(mk(2,1,[{ type:"sub", side:"H", in:ids[12], out:ids[9], min:60, ix:60 },goal(ids[8],20,{ hand:true }),{ type:"shot", side:"A", res:"goal", by:opp, min:30, ix:30 },goal(ids[12],80)]));
  check("交代で入った選手の決勝点がいちばん重い",L[0].k==="sub"&&L[0].win&&L[1].k==="open"&&!L[1].win,L.map(x=>x.k).join(","));
  L=E.handsOf(mk(0,0,[{ type:"pass", side:"A", by:opp, vs:ids[3], stop:opp, ok:false, min:40, ix:40 }]));
  check("寄せて止めた場面は、相手の名前つきで残る",L[0].k==="stop"&&L[0].vs===opp);
  const M=mk(1,0,[{ type:"shootCall", side:"H", ix:50, min:50 },goal(ids[9],50)]), a=[]; for(let i=0;i<4;i++){ S.played=i+1; a.push(!!E.handChoose(S,M)); }
  check("同じ種類の場面は続けて話さない",a[0]&&!a[1]&&a[2],a.join(","));
  const x=E.handsOf(M)[0], v={ me:"ミナト", opp:"ロッソ", mgr:"山田" }, bad=[];
  for(const k of ["open","sub","shoot","stop"])for(const as of [false,true])for(const id of ids){ const y=Object.assign({},x,{ k, as:as&&(k==="open"||k==="sub"), id, vs:opp }), r=E.handArticle(S,y,v);
    for(const t of [E.handSay(S,y),r.text,r.head||""])if(/[{}]|undefined/.test(t))bad.push(t); }
  check("言葉に穴が残らない",!bad.length,bad[0]||"");
  S.played=5; E.handKeep(S,M,{ opp:"ros", label:"" });
  check("任期でいちばんの場面が残り、最終号の一行になる",/ゴール$/.test(E.handTermText(S)),E.handTermText(S));
}
console.log("\n■ 試合の緩急(docs/77)");
{
  const P=E.TUNING.play, K=E.TUNING.tempo; let on=0, off=0, hot=0, pre=0, ng=0, twice=0, same=true; const N=60;
  for(let i=0;i<N;i++){
    const mk=()=>E.createMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),4000+i*17), M=mk(), R=mk(), st=E.newTempo(); let side=null, used=false;
    while(!M.over){ const L=E.stepMatch(M), T=E.tempoOf(M,L,st); E.stepMatch(R);
      L.forEach((e,j)=>{ const t=T[j]; if(!t)return; if(e.side!==side){ side=e.side; used=false; }
        const d=e.type==="shot"?P.shotMs:e.type==="kickoff"?P.kickMs:e.type==="cross"?P.stepMs*1.3:P.stepMs; off+=d; on+=d*t.k+t.pre+t.hold;
        if(t.pre)pre++; if(t.hold||t.hot&&e.type!=="shot"){ hot++; if(!e.ok)ng++; if(used)twice++; used=true; } }); }
    if(JSON.stringify(M.events)!==JSON.stringify(R.events))same=false;
  }
  check("緩急は試合の出来事を変えない",same);
  check("手を見せる時間の合計は、前と ±5% 以内",Math.abs(on/off-1)<=0.05,(on/off).toFixed(3)+" / "+(on/N/1000).toFixed(0)+"秒");
  const star=[0,0,0], mine=act=>{ let n=0; for(let i=0;i<N;i++){   // act … 前の2人を、相手のいない所へ先に動かす監督
    const M=E.createMatch(E.makeTeamDef("azr",false),E.makeTeamDef("ros",true),700+i*13), st=E.newTempo();
    while(!M.over){
      if(act&&M.ball&&M.ix%24===12){ const D=M.away.players.filter(p=>!p.gk).map(p=>({ h:1-p.h, x:100-p.x }));
        for(const p of M.home.players.filter(p=>!p.gk&&p.b.h>=0.5).slice(0,2)){ let b=null;
          for(let dx=-20;dx<=20;dx+=5){ const x=p.b.x+dx; if(x<8||x>92)continue; const d=Math.min(...D.map(q=>Math.hypot(q.h-p.h,(q.x-x)/100))); if(!b||d>b.d)b={ d, x }; }
          E.orderMatch(M,"H",{ type:"move", id:p.id, h:p.h, x:b.x }); } }
      const L=E.stepMatch(M), T=E.tempoOf(M,L,st); L.forEach((e,j)=>{ if(T[j]&&T[j].hot&&e.type!=="shot"&&e.side==="H")n++; if(T[j]&&T[j].star){ star[act?1:0]++; if(e.side!=="H"||T[j].star!==e.to)star[2]++; } }); } }
    return n/N; };
  const a0=mine(false), a1=mine(true);
  check("味方へのゆっくりは、先に動かして空けた監督にだけ多く出る",a0<=2&&a1>=3&&a1<=9,"何もしない "+a0.toFixed(1)+"回 / 先に動かす "+a1.toFixed(1)+"回・CPU どうし 計"+(hot/N).toFixed(1)+"回・溜め "+(pre/N).toFixed(1)+"回");
  check("見せ場の光は、自分が動かして空けた味方にだけ出る",!star[0]&&star[1]>=N&&!star[2],"先に動かす "+(star[1]/N).toFixed(1)+"回");
  check("通らなかったパスも同じようにゆっくりになる(流れで結果が読めない)",ng>0&&ng<hot,(ng/hot*100).toFixed(0)+"%");
  check("勝負どころは1回の攻撃で1度",!twice);
}
console.log("\n■ 会場の熱(docs/78)");
{
  const G=(s,min,x)=>Object.assign({ type:"shot", side:s, res:"goal", by:"x", from:[0.9,50], min, ix:min*2 },x), mk=(gap,heat)=>{ const V=E.newVolt(E.createMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),1),heat||1); V.gap={ H:gap, A:-gap }; return V; };
  const say=(gap,L)=>{ const V=mk(gap); return L.map(e=>(E.voltEvent(V,e)||{}).k||"-").join(","); };
  check("格下の先制・同点・逆転は、番狂わせの言葉になる",say(1,[G("H",10)])==="upLead"&&say(1,[G("A",10),G("H",20),G("H",30)])==="-,upTie,upTurn",say(1,[G("A",10),G("H",20),G("H",30)]));
  check("互角の同点・逆転・追い上げ・終盤の勝ち越し",say(0,[G("A",10),G("A",20),G("H",30),G("H",40),G("H",50)])==="-,-,back,tie,turn"&&say(0,[G("H",85)])==="lateWin"&&say(0,[G("A",10),G("H",85)])==="-,tieLate");
  const up=(gap,heat)=>{ const V=mk(gap,heat), b=V.H, a=V.A; E.voltEvent(V,G("H",10)); return [V.H-b,V.A-a]; };
  check("格下の得点ほど大きく沸き、相手は冷める",up(1)[0]>up(0)[0]&&up(0)[0]>up(-1)[0]&&up(0)[1]<0,[1,0,-1].map(g=>up(g)[0].toFixed(0)).join(" / "));
  const S=E.newCareer(82), h=(comp,label,kind)=>E.voltHeat(S,{ comp, label, kind:kind||"cup" });
  check("大会の格と決勝で熱さが変わる",h("FR","","friendly")<h("LG","","league")&&h("LG","","league")<h("CT","準決勝 第1試合")&&h("CT","準決勝 第1試合")<h("CT","決勝"));
  const N=60, hot=heat=>{ let n=0, l=0; for(let i=0;i<N;i++){ const M=E.createMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),5000+i*13), V=E.newVolt(M,heat); let mx=0; while(!M.over)for(const e of E.stepMatch(M)){ if(E.voltEvent(V,e))l++; mx=Math.max(mx,E.voltLv(V)); if(V.H<0||V.A<0||V.H>100||V.A>100)n=NaN; } n+=mx>0?1:0; } return [n/N,l/N]; };
  const f=hot(E.TUNING.volt.heat.FR), z=hot(E.TUNING.volt.heat.S*E.TUNING.volt.heat.final);
  check("フレンドリーは静か・大舞台の決勝は熱い・一言は多すぎない",f[0]<=0.35&&z[0]>=0.8&&z[1]<=5,(f[0]*100).toFixed(0)+"% / "+(z[0]*100).toFixed(0)+"%・"+f[1].toFixed(1)+"本 / "+z[1].toFixed(1)+"本");
  const by=p=>Object.values(E.CARDS).find(c=>E.PERS_IDS[E.persOf(c.id)]===p), sn=(p,age)=>E.heatSens(Object.assign({},by(p),{ age }));
  check("若いほど・熱血漢ほど熱を受け、クールな熟練は動じない",sn("hot",20)>sn("leader",20)&&sn("leader",20)>sn("leader",33)&&sn("leader",33)>sn("cool",33),[sn("hot",20),sn("leader",20),sn("leader",33),sn("cool",33)].map(x=>x.toFixed(2)).join(" / "));
  const wear=heat=>{ let fo=0, st=0, same=true; for(let i=0;i<150;i++){ const M=E.createMatch(E.makeTeamDef("azr",true),E.makeTeamDef("ros",true),900+i*31,{ heat }), V=E.newVolt(M,heat); while(!M.over)for(const e of E.stepMatch(M))E.voltEvent(V,e);
    fo+=M.home.st.fouls+M.away.st.fouls; for(const T of [M.home,M.away])st+=T.players.reduce((a,p)=>a+p.stam,0)/T.players.length/2; while(M.vi<M.events.length)E.voltEvent(M.volt,M.events[M.vi++]); if(Math.abs(V.H-M.volt.H)>1e-9||Math.abs(V.A-M.volt.A)>1e-9)same=false; } return [fo/150,st/150,same]; };
  const w0=wear(0.01), w1=wear(1.56);
  check("熱い試合ほど、疲れて反則も増える",w1[0]>w0[0]&&w1[1]<w0[1],w0[0].toFixed(1)+" → "+w1[0].toFixed(1)+"回・体力 "+w0[1].toFixed(2)+" → "+w1[1].toFixed(2));
  check("画面の側の熱と、試合の計算の熱は同じ所を通る",w0[2]&&w1[2]);
  // 熱のタグ(→docs/78 §78.7)
  { const mv=(dh,da,ev)=>{ const h=E.makeTeamDef("azr",true), a=E.makeTeamDef("ros",true); dh&&dh(h); da&&da(a); const M=E.createMatch(h,a,1), V=E.newVolt(M,1); V.gap={ H:0, A:0 }; (ev||[]).forEach(e=>E.voltEvent(V,e)); const b0=V.H; E.voltEvent(V,G("H",10)); return +(V.H-b0).toFixed(3); };
    const mark=(k,i)=>d=>{ d.xi=d.xi.map((x,n)=>n===i?Object.assign({},x,{ card:Object.assign({},x.card,{ [k]:true }) }):x); }, bm=d=>{ d.bench=d.bench.map((c,n)=>n?c:Object.assign({},c,{ douse:true })); };
    const A0=E.makeTeamDef("ros",true), out=A0.xi[2].card.id, inn=A0.bench[0].id, sb=(o,i)=>({ type:"sub", side:"A", out:o, in:i }), z0=mv(), z1=mv(null,mark("douse",2));
    check("火消しは、ピッチにいる間だけ相手の熱を抑える",z1<z0*0.8&&mv(null,bm)===z0&&mv(null,bm,[sb(out,inn)])===z1&&mv(null,mark("douse",2),[sb(out,inn)])===z0&&mv(null,mark("douse",2),[{ type:"foul", side:"A", by:out, card:"r" }])===z0,z0+" → "+z1);
    check("連敗のタグと残留争いの相手で、熱が上がりにくい",mv(d=>{ d.vrise=0.8; })<z0&&mv(null,d=>{ d.vdamp=0.85; })<z0);
    const hk=(h,a)=>{ const d=E.makeTeamDef("azr",true); mark("blaze",9)(d); const M=E.createMatch(d,E.makeTeamDef("ros",true),1); M.volt.H=h; M.volt.A=a; E.refreshVolt(M); const L=M.home.players; return L[9].hk/(1+(E.TUNING.volt.on.eff*(L[9].heat||0))); };
    check("熱狂を力には、相手より熱い間だけ効く",hk(60,20)>hk(20,60)+0.03,hk(60,20).toFixed(3)+" / "+hk(20,60).toFixed(3));
    const T=E.newCareer(83), TW=E.worldOf(T), on=T.sq.slice(0,11), vt=[on[8],on[9]], old=on[1], nd=E.TUNING.volt.tag.need, has=(id,k)=>(T.g.pl[id].tags||[]).some(t=>t.id===k);
    const go=volt=>E.applyResult(T,TW,E.nextFixture(T,TW),{ hg:1, ag:0, played:on, onPitch:on, starters:on, volt }); go({ turn:vt, hold:[old] });
    const one=vt.filter(i=>has(i,"blaze")).length; for(let i=1;i<nd-1;i++)go({ turn:[], hold:[old] }); const bf=has(old,"douse"); go({ turn:[], hold:[old] });
    check("熱狂を力にはチームに1人、火消しは決まった回数で付く",one===1&&!bf&&has(old,"douse"),one+"人・"+nd+"回");
  }
  const all=[...Object.values(E.VOLT_STORY),...Object.values(E.VOLT_SAY)].flat();
  check("実況の帯に収まる長さで、仕組みの言葉を言わない",all.every(t=>t.length<=21&&!/ボルテージ|熱量|ゲージ|パラメ/.test(t)),all.filter(t=>t.length>21).join(" "));
}
console.log(fail?"\n"+fail+" 件 失敗":"\nすべて通過");
process.exit(fail?1:0);
