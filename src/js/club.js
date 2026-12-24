/* =========================================================================
   wcc_f — クラブ運営(DOM非依存。Node でそのまま回せる)→docs/05
   1本の流れ: 次の試合を決める → 試合 → 結果を反映 → …(100試合で任期終了)
   ここが持つのは「試合の外」だけ。試合の中身は engine.js に任せる。
     ・世界(相手クラブ)は**たねから毎回同じものを作る**。セーブには入れない
     ・セーブ(S)は JSON にそのまま落とせる素の値だけで持つ
   ========================================================================= */

/* ---------- 大会(→docs/05 §5.7) ---------- */

/**
 * 大会の定義。stages の種類:
 *   ko   … 1試合で決着(同点なら PK 戦)
 *   leg1 … 2試合制の第1試合 / leg2 … 第2試合(2試合の合計。同点なら PK 戦)
 *   grp  … 4クラブの総当たりの1試合。最後の grp のあと、順位が adv 以内なら次へ
 * tiers … 出てくる相手の強さ(1=弱い 〜 5=強い)
 */
const COMPS={
  LG:   { name:"レギュラーリーグ", en:"REGULAR LEAGUE", grade:"-" },
  FR:   { name:"フレンドリーマッチ", en:"FRIENDLY MATCH", grade:"-" },
  PRE:  { name:"プレシーズンカップ", en:"PRE-SEASON CUP", grade:"E", tiers:[1,2],
          stages:[["ko","1回戦"],["ko","準決勝"],["ko","決勝"]] },
  ENT:  { name:"エンタープライズカップ", en:"ENTERPRISE CUP", grade:"D", tiers:[2,3],
          stages:[["ko","1回戦"],["ko","準決勝"],["ko","決勝"]] },
  KINGS:{ name:"キングスクラブカップ", en:"KING'S CLUB CUP", grade:"C", tiers:[2,3,4],
          stages:[["ko","1回戦"],["ko","準決勝"],["ko","決勝"]] },
  NSC:  { name:"ナショナルスーパーカップ", en:"NATIONAL SUPER CUP", grade:"C", tiers:[3,4],
          stages:[["ko","決勝"]] },
  W4:   { name:"W4タイトルホルダーズカップ", en:"W4 TITLE HOLDERS CUP", grade:"B", tiers:[3,4], adv:1,
          stages:[["grp","リーグ戦 第1試合"],["grp","リーグ戦 第2試合"],["grp","リーグ戦 第3試合"],["ko","決勝"]] },
  CONTI:{ name:"コンチネンタルカップ", en:"CONTINENTAL CUP", grade:"A", tiers:[4,5],
          stages:[["leg1","1回戦 第1試合"],["leg2","1回戦 第2試合"],["ko","決勝"]] },
  CSC:  { name:"コンチネンタルスーパーカップ", en:"CONTINENTAL SUPER CUP", grade:"A", tiers:[4,5],
          stages:[["ko","決勝"]] },
  CT:   { name:"チャンピオンズトロフィー", en:"CHAMPIONS TROPHY", grade:"S", tiers:[4,5],
          stages:[["leg1","1回戦 第1試合"],["leg2","1回戦 第2試合"],
                  ["leg1","準決勝 第1試合"],["leg2","準決勝 第2試合"],["ko","決勝"]] },
  JT:   { name:"ジャパントロフィー", en:"JAPAN TROPHY", grade:"S", tiers:[5],
          stages:[["ko","決勝"]] },
  ICC:  { name:"インターナショナルクラブチャンピオンシップ", en:"INT'L CLUB CHAMPIONSHIP", grade:"S", tiers:[5], adv:2,
          stages:[["grp","1回戦 第1試合"],["grp","1回戦 第2試合"],["grp","1回戦 第3試合"],
                  ["ko","準決勝"],["ko","決勝"]] }
};
const CUP_IDS=["PRE","W4","KINGS","NSC","CT","JT","ENT","CONTI","CSC","ICC"];

/** 1周 43試合の並び(本家のスケジュール)。[大会, その大会の何番目の試合か] */
const SCHED=(()=>{
  const out=[], lg=n=>{ for(let i=0;i<n;i++)out.push(["LG",out.filter(s=>s[0]==="LG").length]); };
  const cup=id=>COMPS[id].stages.forEach((_,i)=>out.push([id,i]));
  cup("PRE"); lg(2); cup("W4"); lg(2); cup("KINGS"); cup("NSC"); lg(2); cup("CT"); cup("JT"); lg(2);
  cup("ENT"); lg(2); cup("CONTI"); cup("CSC"); lg(2); cup("ICC"); lg(2);
  return out;
})();

/* ---------- 世界(相手クラブ)の生成 ---------- */

/** 役割ごとの能力のひな形 [off,def,tec,pow,spd,sta] と、付けるスキルの候補 */
const GEN_ROLE={
  GK: { st:[3,16,10,14,9,10],   pos:"GK", sk:["stopper","stopper","pkstop","sweeper","feeder"] },
  CB: { st:[6,16,10,15,11,12],  pos:"DF", sk:["leader","block","line","cover","mark","manmark","intercept","libero","tower"] },
  SB: { st:[9,13,12,10,15,15],  pos:"DF", sk:["over","over","cross","allout","dynamo"] },
  DMF:{ st:[8,14,13,13,11,16],  pos:"MF", sk:["hunt","maker","cover","captain","dynamo","passer"] },
  CMF:{ st:[12,10,15,11,12,14], pos:"MF", sk:["passer","thru","maker","touch","combo","longp","area","dynamo"] },
  OMF:{ st:[14,8,16,10,13,12],  pos:"MF", sk:["chance","fanta","drib","middle","kicker","thru"] },
  SMF:{ st:[13,8,14,9,16,13],   pos:"MF", sk:["wing","cross","allout","dynamo"] },
  WG: { st:[15,6,15,9,16,12],   pos:"FW", sk:["wing","cross","fanta","sprint"] },
  CF: { st:[16,5,13,15,13,11],  pos:"FW", sk:["hunter","runner","post","target","tower","jackal","chase","sprint"] }
};
const GEN_BENCH=["GK","CB","CMF","SMF","CF"];
const GEN_NO=[1,2,5,4,3,6,8,10,7,9,11,12,15,14,17,19];
const GEN_SYL=["ア","イ","ウ","エ","オ","カ","キ","ク","ケ","コ","サ","シ","ス","セ","ソ","タ","チ","ト","ナ","ニ",
  "ノ","ハ","ヒ","フ","ヘ","ホ","マ","ミ","ム","メ","モ","ラ","リ","ル","レ","ロ","ガ","ギ","グ","ゴ","ザ","ジ","ズ",
  "ダ","デ","ド","バ","ビ","ブ","ベ","ボ","パ","ピ","ポ","ヴァ","ヴィ","ジョ","シャ","チェ","ファ","フィ","フェ"];
const GEN_END=["","","","ス","ン","ル","ノ","ニ","ッチ","ーロ","ーニ","ソン","ック","ート"];
const GEN_CLUB=[["ノルド","NOR"],["ヴェルデ","VER"],["アウレア","AUR"],["カステル","CAS"],["リオ","RIO"],
  ["ポルト","POR"],["グラン","GRA"],["ネロ","NER"],["ビアンコ","BIA"],["エスト","EST"],["モンテ","MON"],
  ["ラーゴ","LAG"],["フェロ","FER"],["ソル","SOL"],["ルナ","LUN"],["ステラ","STE"],["マーレ","MAR"],
  ["ティエラ","TIE"],["シエロ","CIE"],["フォルテ","FOR"],["オリゾン","ORI"],["ブルーム","BLU"],["ガレオン","GAL"]];
const GEN_SUF=["FC","ユナイテッド","シティ","SC","アスレティック","ローヴァーズ"];
const GEN_COL=["#e0483a","#e08a2f","#d8c23a","#58b04a","#2fa8a0","#7a5fe0","#c94fb0","#8a8f9c","#b0522d","#3f9be0"];
const GEN_FORM=["4-3-3","4-4-2","4-2-3-1","3-5-2"];
/** 強さの段ごとのクラブ数(生成ぶん)。ロッソ・ユナイテッドは段3として別に加わる */
/** 生成する架空クラブの段。段4・5は実在の16クラブ(→pool.js) */
const GEN_TIERS=[1,1,1,1, 2,2,2,2,2,2, 3,3,3,3,3];

function genWorld(seed){
  const C=TUNING.club, rng=mulberry32((seed^hashStr("world"))>>>0);
  const pick=a=>a[Math.floor(rng()*a.length)], used=new Set(), clubs=[];
  const name=()=>{
    for(let k=0;k<50;k++){
      let s=""; const n=2+Math.floor(rng()*2);
      for(let i=0;i<n;i++)s+=pick(GEN_SYL);
      s+=pick(GEN_END);
      if(!used.has(s)){ used.add(s); return s; }
    }
    return "ナナシ"+used.size;
  };
  GEN_TIERS.forEach((tier,ci)=>{
    const id="c"+String(ci+1).padStart(2,"0"), nm=GEN_CLUB[ci], form=pick(GEN_FORM), slots=FORMS[form];
    // 細かいポジション(→docs/17)。控えの SMF は左右をたねで
    const roles=slots.map((s,i)=>i===0?"GK":posAt(s[0],s[1])).concat(GEN_BENCH.map(r=>LR_ROLE[r]?LR_ROLE[r][rng()<0.5?0:1]:r));
    const cards=roles.map((role,i)=>{
      const g=GEN_ROLE[baseRole(role)], off=C.tierStat[tier-1];
      const age=18+Math.floor(rng()*17), ageOff=age<=21?-0.8:age>=31?0.4:0;
      const tys=ptypesOf(role), ptype=tys[Math.floor(rng()*tys.length)];   // 型(→docs/32 §32.8)。ひな形は型から
      const st=ptypeSt(ptype).map((v,k)=>clamp(Math.round(v+(v<=6?off*0.3:off+ageOff)+(rng()*2-1)*C.statNoise),1,STAT_MAX));
      const cid=id+"p"+String(i+1).padStart(2,"0");
      const sd=/^L/.test(role)?"L":"R";
      const two=role==="CMF"?["CMF",rng()<0.5?"DMF":"OMF"]:baseRole(role)==="SMF"?[role,sd+"WG"]:baseRole(role)==="WG"?[role,sd+"MF"]
        :role==="OMF"?["OMF","CMF"]:role==="DMF"?["DMF","CMF"]:role==="ST"?["ST","CF"]:role==="CF"?["CF","ST"]:[role];
      CARDS[cid]={ id:cid, no:GEN_NO[i], name:name(), pos:g.pos, roles:two,
        off:st[0], def:st[1], tec:st[2], pow:st[3], spd:st[4], sta:st[5], skill:pick(g.sk), age, ptype };
      return cid;
    });
    const xi=cards.slice(0,11), links=[], nLink=C.linkBase+C.linkTier*tier;
    for(let k=0;k<nLink*3&&links.length<nLink;k++){
      const a=xi[1+Math.floor(rng()*10)], b=xi[1+Math.floor(rng()*10)];
      if(a===b||links.some(l=>(l[0]===a&&l[1]===b)||(l[0]===b&&l[1]===a)))continue;
      links.push([a,b,clamp(Math.round(tier/2+rng()*1.2),1,3)]);
    }
    TEAMS[id]={ id, name:nm[0]+" "+pick(GEN_SUF), short:nm[1], color:GEN_COL[ci%GEN_COL.length], form,
      kp:xi[7+Math.floor(rng()*4)], xi, bench:cards.slice(11), links, tier };
    clubs.push(id);
  });
  TEAMS.ros.tier=3; clubs.push("ros");
  REAL_IDS.forEach(id=>clubs.push(id));       // 実在の16クラブ(段4・5)
  return { seed, clubs };
}
const tierOf=id=>TEAMS[id].tier||3;

/* ---------- セーブの形 ---------- */

/* ---------- Div 制(→docs/19) ----------
 * リーグの格 1〜3 = 2nd Div < 1st Div < Premier Div。周の最終節で昇格(上位 promoteRank)・降格(relegateRank 以下)を決め、次の周から反映 */
const DIV_NAME=["","2nd Div","1st Div","Premier Div"];
const divName=g=>DIV_NAME[g]||DIV_NAME[1];
/** リーグの表示名を今の Div に合わせる(画面のあちこちが COMPS.LG.name を使う) */
function setLeagueName(S){ if(COMPS.LG){ COMPS.LG.name="レギュラーリーグ "+divName(S.grade); COMPS.LG.en="REGULAR LEAGUE "+divName(S.grade).toUpperCase(); } }
/**
 * 試合の画面に出す大会名と回戦を英字で(→docs/14 §14.163)。{ name:"KING'S CLUB CUP", round:"FINAL" }
 * 回戦は日程の label(日本語)から: 第N節 → MATCHDAY N / 1回戦 → ROUND 1 / 準決勝 → SEMI-FINAL / 決勝 → FINAL /
 * リーグ戦 第N試合 → GROUP MATCH N / 第N試合 → 2試合制は 1ST LEG・2ND LEG、総当たりは MATCH N
 */
function compEn(fx){
  const comp=COMPS[fx.comp]||{}, lb=fx.label||"";
  const ty=fx.type||((comp.stages||[]).find(x=>x[1]===lb)||[])[0], leg=ty==="leg1"||ty==="leg2";   // 日程の行には type が無いので、大会の段から探す
  const md=lb.match(/^第(\d+)節$/);
  const round=md?"MATCHDAY "+md[1]:lb.replace("リーグ戦","GROUP").replace("1回戦","ROUND 1").replace("準決勝","SEMI-FINAL").replace("決勝","FINAL")
    .replace(/\s*第(\d+)試合/,(m,n)=>leg?" · "+(n==="1"?"1ST":"2ND")+" LEG":(/^リーグ戦/.test(lb)?" MATCH ":" · MATCH ")+n);
  return { name:comp.en||comp.name||"", round };
}
/** 大会名(英字。→docs/14 §14.164) */
const compNm=id=>COMPS[id]?COMPS[id].en||COMPS[id].name:id;
/**
 * 相手も育成済みのチーム(→docs/31 §31.2)。自分の選手と同じ育成の結果(個人能力の★・覚醒・特殊能力の★)を、
 * 強さの段と任期の進み(節)から決めて持たせる。たねは任期とクラブで決まり、任期のあいだ選手ごとの順は変わらない(育つだけ)
 * 返り値は { id: 育てたカード }(先発と控え)
 */
function oppGrowth(S,teamId){
  const G=TUNING.club.oppGrow, I=TUNING.grow.ind, t=Math.max(0,Math.min(4,tierOf(teamId)-1)), T=TEAMS[teamId];
  const pr=clamp((S.played||0)/TUNING.club.termLen,0,1), lerp=(a,b)=>a[t]+(b[t]-a[t])*pr;
  const avg=lerp(G.is0,G.is1), nAw=Math.round(lerp(G.aw0,G.aw1));
  const u=id=>mulberry32((S.seed^hashStr("og:"+S.term+":"+id))>>>0)();
  const xi=T.xi.slice().sort((a,b)=>u(b)-u(a)), aw=new Set(xi.slice(0,nAw));
  const out={};
  for(const id of T.xi.concat(T.bench)){
    const card=CARDS[id], up={};
    const is=aw.has(id)?5:clamp(Math.floor(avg+(u(id)-0.5)*2*G.isSpread+0.5),0,4);
    for(let s=0;s<Math.min(4,is);s++){ const k=bestStat(card,up); if(card[k]+(up[k]||0)<STAT_MAX)up[k]=Math.min(STAT_MAX-card[k],(up[k]||0)+I.starUp); }
    if(is>=5){ const r=mulberry32((S.seed^hashStr("ogA:"+S.term+":"+id))>>>0), add=awakeSplit(card,up,awakePts(0,r),r); for(const k in add)up[k]=(up[k]||0)+add[k]; }
    const ss=id===T.kp?G.ss[t]:Math.min(4,Math.floor(avg));
    // 調子(→docs/31 §31.3): 試合ごとに段の割合から(1〜4。ケガは無し)。倍率は自分と同じ
    const rm=mulberry32((S.seed^hashStr("om:"+S.term+":"+S.played+":"+id))>>>0)(), P=G.mot[t];
    let mot=1, acc=0; for(let i=0;i<4;i++){ acc+=P[i]; if(rm<acc){ mot=i+1; break; } mot=i+1; }
    const c=Object.assign({},card,{ is, ss, up, buffK:1+TUNING.grow.sp.buff*ss, cond:TUNING.grow.mot.mul[mot], gm:mot });
    for(const k of STATS)c[k]=clamp(card[k]+(up[k]||0),1,STAT_MAX);
    out[id]=c;
  }
  return out;
}
/** 相手の定義。Premier Div のリーグ戦では、相手は育成レベル最大(全軸が高く、KP の軸は金色) */
function oppDefOf(S,fx){
  const d=makeTeamDef(fx.opp,true);
  // 相手も育成済み(→docs/31 §31.2): 選手の★・覚醒・特殊能力の★
  const gr=oppGrowth(S,fx.opp);
  if(typeof oppStar==="function")oppStar(S,fx,gr);   // 覚醒の星(→docs/70 §70.10)
  // 相手監督のチームスタイルとハーフタイムの指示(→docs/31 §31.4)。自分と同じ効き目
  const G=TUNING.club.oppGrow, ti=Math.max(0,Math.min(4,tierOf(fx.opp)-1)), rk=G.mabRank[ti];
  d.mab={}; for(const k of G.mabPers[d.pers]||G.mabPers.steady)if(TUNING.mab.base[k]!=null)d.mab[k]=TUNING.mab.base[k]*TUNING.mab.rankK[rk];
  d.mabRank=rk;
  d.htc=HT_BASIC.map(b=>b.id).concat(ti+1>=G.htSpec?TRAIN_SP.map((t,i)=>"t"+i).filter(id=>{ const h=htOf(id); return h&&!h.pos; }):[]);
  d.xi=d.xi.map(x=>gr[x.card.id]?Object.assign({},x,{ card:gr[x.card.id] }):x);
  d.bench=d.bench.map(c=>gr[c.id]||c);
  if(fx.kind==="league"&&S.grade>=3){
    const v=TUNING.club.premierGraph, st=d.kp&&CARDS[d.kp]?styleOfCard(CARDS[d.kp]):null;
    d.graph={ O:v, D:v, R:v, C:v, S:v, P:v, gold:{} };
    if(st)for(const a of styleAxes(st)){ d.graph[a]=TUNING.grow.graph.max; d.graph.gold[a]=true; }
    d.rareOpp=true;                                   // 育成レベル最大 = KP の特殊能力も ★5 相当(→docs/21 §21.5)
  }
  // 相手の称号(→docs/23 §23.7 の 4): 段4・5のクラブと Premier Div の相手はクラブの称号、先発が同じ国籍なら国の称号も
  const strong=tierOf(fx.opp)>=4||d.rareOpp;
  d.titles=oppTitleIds(d,strong);
  // 相手のコンビ(→docs/23 §23.13 E): 特別なコンビはカードがそろえば、型は段4以上の相手が1〜2つ持つとみなす
  d.combos=oppCombos(d,d.rareOpp?5:tierOf(fx.opp));
  const d2=applyTagStats(d,d.titles,null,fx,d.combos);
  if(typeof oppTagDef==="function")oppTagDef(S,fx,d2);   // 相手のタグと連携の育ち(→docs/70)
  const d3=typeof scoopOppDef==="function"?scoopOppDef(S,fx,d2):d2;   // 調べた弱み(エースの負傷・布陣の変更。→docs/38)
  return typeof oppLoadDef==="function"?oppLoadDef(S,fx,d3):d3;      // 試合の日の疲れの基準・過密日程のローテーション(→docs/72)
}
function newLeague(S,W){
  setLeagueName(S);
  const want=TUNING.club.leagueTiers[S.grade-1].slice(), rng=mulberry32((S.seed^hashStr("lg"+S.term+":"+S.cyc))>>>0);
  const pool=W.clubs.slice(), ids=[];
  for(const t of want){
    const c=pool.filter(id=>tierOf(id)===t&&!ids.includes(id));
    if(c.length)ids.push(c[Math.floor(rng()*c.length)]);
  }
  const clubs=["me"].concat(ids), table={};
  clubs.forEach(id=>table[id]={ p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 });
  return { clubs, table, done:0 };
}
function newCups(){
  const c={};
  CUP_IDS.forEach(id=>c[id]={ st:"wait", opp:[], leg:null, grp:null });
  return c;
}
function newCareer(seed){
  const S={ ver:1, seed:seed>>>0, term:1, played:0, slot:0, cyc:1, grade:1, money:0, money0:0,
    rec:{ w:0, d:0, l:0, gf:0, ga:0 }, titles:[], prev:null, league:null, cups:null,
    layout:{}, form:TEAMS.azr.form, kp:TEAMS.azr.kp, last:null, termOver:false, history:[], g:newGrowth(),
    ts:newTermStats(), tend:null, career:[], salary:0, fac:1,
    sq:startSquad(), coll:newCollection(), frag:{}, fragSet:[], story:{ hero:null, term:0, inv:null, asked:0, step:{}, done:{}, ready:false }, sec:newSec(), biz:newBiz(), mgr:null, club:null, tset:null, tsetChosen:true, mab:{ set:MAB_DEFAULT.slice(), xp:{} }, ht:{ cnt:{}, set:["b1","b2","b3"] }, htV2:true, mabDef:true, pay:TUNING.term.pay0, paper:[],
    roles:{ cap:null, pk:null, fk:null, ck:null }, capHist:[], tgoals:{}, tstat:{}, cprof:null, coffers:null, mis:null, tut:{ seen:{}, off:false, match:false }, car:{}, awards:[], honors:{}, lstat:{}, awAcc:{}, awNext:[], mgrAwards:0 };
  const W=genWorld(S.seed);
  S.league=newLeague(S,W); S.cups=newCups();
  spRenew(S);                                  // 最初のスポンサーの候補
  return S;
}
/** 読み込んだセーブに世界を作り直して返す(世界はたねから決まる) */
function worldOf(S){ return genWorld(S.seed); }

/* ---------- リーグ ---------- */

/** 8クラブの2回総当たり。r(0〜13)節の対戦を [ホーム, アウェイ] の配列で返す */
function leagueRound(clubs,r){
  const n=clubs.length, half=n-1, k=r%half, arr=clubs.slice(1), out=[];
  const rot=arr.slice(k).concat(arr.slice(0,k)), list=[clubs[0]].concat(rot);
  for(let i=0;i<n/2;i++){
    const a=list[i], b=list[n-1-i];
    // 前半(7節)で決めた向きを、後半はそっくり裏返す → どの組もホームとアウェイが1回ずつ
    const fwd=(i+k)%2===0;
    out.push(fwd===(r<half)?[a,b]:[b,a]);
  }
  return out;
}
function addTable(table,h,a,hg,ag){
  const H=table[h], A=table[a];
  H.p++; A.p++; H.gf+=hg; H.ga+=ag; A.gf+=ag; A.ga+=hg;
  if(hg>ag){ H.w++; A.l++; H.pts+=3; }
  else if(hg<ag){ A.w++; H.l++; A.pts+=3; }
  else{ H.d++; A.d++; H.pts++; A.pts++; }
}
function sortTable(table){
  return Object.keys(table).sort((a,b)=>{
    const x=table[a], y=table[b];
    return y.pts-x.pts||(y.gf-y.ga)-(x.gf-x.ga)||y.gf-x.gf||(a<b?-1:1);
  });
}
/** 相手どうしの試合を解く。どちらも監督つき */
function simCpu(a,b,seed){
  const M=simulateMatch(makeTeamDef(a,true),makeTeamDef(b,true),seed);
  return [M.home.score,M.away.score];
}

/* ---------- 次の試合 ---------- */

/** その大会に出られるか(→docs/05 §5.7)。prev は前の周の成績 */
function entryOk(S,id){
  const p=S.prev, won=S.cups, wonNow=x=>won[x].st==="won", wonPrev=x=>!!p&&p.won.includes(x);
  switch(id){
    case "PRE": case "ENT": case "KINGS": return true;
    case "NSC":   return wonNow("PRE")||wonNow("KINGS");
    case "W4":    return !!p&&p.rank<=4;
    case "CONTI": return !!p&&(p.rank<=2||["ENT","KINGS","NSC","W4"].some(wonPrev));
    case "CSC":   return wonNow("CONTI");
    case "CT":    return !!p&&(p.rank===1||wonPrev("CONTI")||wonPrev("W4"));
    case "JT":    return wonNow("CT");
    case "ICC":   return wonNow("CT")||wonNow("CONTI")||wonPrev("CT");
  }
  return false;
}
function cupRng(S,id,tag){ return mulberry32((S.seed^hashStr(id+":"+S.term+":"+S.cyc+":"+tag))>>>0); }
/**
 * 大会の相手を決める(→docs/20)。**出場が決まった時点で、トーナメントの山を全部決める**(本家と同じく組み合わせが見える)。
 *   勝ち抜き戦だけの大会: 2^ラウンド数 のクラブで山を組む。自分の山は弱い側、反対の山は強い側(勝ち進むほど強い相手)
 *   グループ戦のある大会(W4・ICC): 自分のグループ(4クラブ)ともう1つのグループ(4クラブ)。グループのあと勝ち抜き戦
 * 自分以外の試合は、自分の試合が終わったときに計算で決める(simCpu)。勝ち上がったクラブが次の相手になる
 * cup.br = { rounds:[[{ a, b, sc:[a,b], w }...]...] }、cup.grp2 = もう1つのグループ、cup.rmap = 試合の番号 → ラウンド(グループは -1)
 */
function drawCup(S,W,id){
  const comp=COMPS[id], cup=S.cups[id], rng=cupRng(S,id,"draw");
  const up=S.grade>=3&&TUNING.club.premCupUp.includes(id)?1:0, tiers=comp.tiers.map(t=>Math.min(5,t+up));   // Premier のときは下の大会も相手の段を上げる(→docs/58 §58.4 C3)
  const pool=W.clubs.filter(c=>tiers.includes(tierOf(c))).sort((a,b)=>tierOf(a)-tierOf(b)||(a<b?-1:1));
  const take=q=>{
    const i=clamp(Math.floor(q*pool.length+(rng()-0.5)*2),0,pool.length-1);
    return pool.length?pool.splice(i,1)[0]:W.clubs[Math.floor(rng()*W.clubs.length)];
  };
  const st=comp.stages, n=st.length, map=[]; let nr=0;
  for(let i=0;i<n;i++){ const t=st[i][0]; map.push(t==="grp"?-1:t==="leg2"?nr-1:nr++); }
  cup.rmap=map; cup.opp=new Array(n).fill(null); cup.br={ rounds:[] };
  const zero=()=>({ p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 });
  if(st[0][0]==="grp"){
    const g=[take(0.3),take(0.5),take(0.7)], table={};
    ["me"].concat(g).forEach(c=>table[c]=zero());
    cup.grp={ clubs:g, table };
    const g2=[take(0.35),take(0.55),take(0.75),take(0.9)], t2={};
    g2.forEach(c=>t2[c]=zero());
    cup.grp2={ clubs:g2, table:t2 };
    for(let i=0;i<n;i++)if(map[i]<0)cup.opp[i]=g[i];
  }else{
    const size=1<<nr, others=[];
    for(let k=0;k<size-1;k++)others.push(take(size>2?0.12+0.85*k/(size-2):0.6));   // 弱い順
    const slots=["me"].concat(others), r0=[];
    for(let k=0;k<size;k+=2)r0.push({ a:slots[k], b:slots[k+1] });
    cup.br.rounds.push(r0);
    brSetOpp(cup,0);
  }
  cup.st="in"; cup.leg=null;
}
/** ラウンド r の自分の相手を、そのラウンドの試合(2試合制なら両方)に入れる */
function brSetOpp(cup,r){
  const P=cup.br.rounds[r]||[], mine=P.find(p=>p.a==="me"||p.b==="me");
  if(!mine)return;
  const o=mine.a==="me"?mine.b:mine.a;
  cup.rmap.forEach((rr,i)=>{ if(rr===r)cup.opp[i]=o; });
}
/** ラウンド r が2試合制か */
const brTwoLeg=(comp,cup,r)=>comp.stages.some((s,i)=>cup.rmap[i]===r&&s[0]==="leg1");
/** 自分以外の1試合(2試合制なら合計)。引き分けは PK 戦の代わりにたねで決める */
function brSim(S,id,r,k,p,two){
  const seed=x=>(S.seed^hashStr("br:"+id+":"+S.term+":"+S.cyc+":"+r+":"+k+":"+x))>>>0;
  let [a,b]=simCpu(p.a,p.b,seed(1));
  if(two){ const s2=simCpu(p.b,p.a,seed(2)); a+=s2[1]; b+=s2[0]; }
  p.sc=[a,b]; p.w=a>b?p.a:b>a?p.b:(mulberry32(seed(3))()<0.5?p.a:p.b);
  if(a===b)p.pk=true;
}
/**
 * 自分のラウンド r が終わった(through … 勝ち抜けたか、sc … 自分から見た [得点, 失点])。ほかの試合を決めて、次のラウンドの組み合わせを作る。
 * 負けたら、残りのラウンドも決めて山を最後まで埋める
 */
function brAdvance(S,id,r,through,sc){
  const comp=COMPS[id], cup=S.cups[id], br=cup.br; if(!br||!br.rounds[r])return;
  for(let rr=r;rr<br.rounds.length;rr++){
    const P=br.rounds[rr], two=brTwoLeg(comp,cup,rr);
    P.forEach((p,k)=>{ if(p.w)return;
      if(p.a==="me"||p.b==="me"){
        if(rr!==r)return;
        const o=p.a==="me"?p.b:p.a; p.w=through?"me":o; p.sc=p.a==="me"?sc.slice():[sc[1],sc[0]];
      }else brSim(S,id,rr,k,p,two);
    });
    if(P.length>1&&!br.rounds[rr+1]){
      const nx=[]; for(let k=0;k<P.length;k+=2)nx.push({ a:P[k].w, b:P[k+1].w });
      br.rounds.push(nx);
    }
    if(rr===r&&through){ brSetOpp(cup,rr+1); break; }    // 勝ち抜けたら、次のラウンドは自分の試合のあとで
    // 負けたら残りも続けて決める(自分の居ない山)
  }
}
/** グループ戦が終わった: もう1つのグループを決め、勝ち抜き戦の組み合わせを作る(W4 = 両組の1位で決勝 / ICC = 1位と相手組の2位で準決勝) */
function brAfterGroups(S,id,meThrough){
  const comp=COMPS[id], cup=S.cups[id], g2=cup.grp2; if(!g2)return;
  const c=g2.clubs, pairs=[[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]];
  pairs.forEach(([i,j],k)=>{ const r=simCpu(c[i],c[j],(S.seed^hashStr("g2:"+id+":"+S.term+":"+S.cyc+":"+k))>>>0); addTable(g2.table,c[i],c[j],r[0],r[1]); });
  const A=sortTable(cup.grp.table), B=sortTable(g2.table);
  cup.br.rounds=[comp.adv===2?[{ a:A[0], b:B[1] },{ a:B[0], b:A[1] }]:[{ a:A[0], b:B[0] }]];
  if(meThrough)brSetOpp(cup,0);
  else brAdvance(S,id,0,false,[0,0]);
}
/**
 * 次の試合。kind: league / cup / friendly
 *   ko  … 同点なら PK 戦で決める / agg … 2試合制の第1試合のスコア [自分, 相手]
 *   canDecline … カップを棄権してフレンドリーにできる
 */
function nextFixture(S,W){
  if(S.termOver)return null;
  const [cid,ix]=SCHED[S.slot], base={ slot:S.slot, no:S.played+1 };
  if(cid==="LG"){
    const pair=leagueRound(S.league.clubs,ix).find(p=>p[0]==="me"||p[1]==="me");
    return Object.assign(base,{ kind:"league", comp:"LG", label:"第"+(ix+1)+"節",
      opp:pair[0]==="me"?pair[1]:pair[0], home:pair[0]==="me", ko:false, agg:null, canDecline:false });
  }
  const cup=S.cups[cid], comp=COMPS[cid];
  if(cup.st==="wait"&&ix===0&&entryOk(S,cid))drawCup(S,W,cid);
  if(cup.st==="in"){
    const type=comp.stages[ix][0];
    return Object.assign(base,{ kind:"cup", comp:cid, label:comp.stages[ix][1], opp:cup.opp[ix],
      home:type!=="leg2", ko:type==="ko"||type==="leg2", agg:type==="leg2"?cup.leg:null,
      type, canDecline:true, ask:ix===0&&!cup.ent });   // ask … 1戦目で、まだエントリーを選んでいない(→docs/20 §20.4)
  }
  // 出られない・負けた・棄権した枠はフレンドリーマッチ
  const rng=mulberry32((S.seed^hashStr("fr:"+S.term+":"+S.played))>>>0);
  const lg=S.league.clubs.filter(c=>c!=="me"), want=clamp(S.grade+TUNING.club.friendlyUp+Math.floor(rng()*3),1,5);   // フレンドリーは格 +1 から(→docs/58 §58.4 C3)
  const cand=W.clubs.filter(c=>tierOf(c)===want);
  const opp=(cand.length?cand:lg)[Math.floor(rng()*(cand.length||lg.length))];
  return Object.assign(base,{ kind:"friendly", comp:"FR", label:"", opp, home:true, ko:false, agg:null,
    canDecline:false, missed:cid, why:cup.st==="wait"?"条件を満たしていない":cup.st==="out"?"敗退":cup.st==="quit"?"棄権":"終了" });
}
/** カップを棄権する。その大会の残りの枠はフレンドリーマッチになる */
function declineCup(S,id){ if(S.cups[id]&&S.cups[id].st==="in")S.cups[id].st="quit"; }
/** カップにエントリーする(1戦目の前に HOME で選ぶ。→docs/20 §20.4) */
function enterCup(S,id){ if(S.cups[id]&&S.cups[id].st==="in")S.cups[id].ent=true; }

/** 自分のクラブの定義。前の試合の最後の配置と KP を引き継ぐ(カードは盤面に置いたまま) */
function playerDef(S,fx){
  // 登録選手(S.sq)から作る。先頭11枚が先発で、並びは陣形の枠の順(→pool.js)
  const def=makeTeamDef("azr",false), f=FORMS[S.form]||FORMS[TEAMS.azr.form], sq=S.sq||startSquad();
  def.xi=sq.slice(0,11).map((id,i)=>({ card:CARDS[id], h:f[i][0], x:f[i][1] }));
  def.bench=sq.slice(11).map(id=>CARDS[id]);
  def.xi.forEach(s=>{ const l=S.layout[s.card.id]; if(l){ s.h=l[0]; s.x=l[1]; } });
  // 育成を反映する: 能力・モチベーション・特殊能力はカードに、連携・グラフ・セットプレイはクラブに
  def.xi.forEach(s=>{ s.card=growCard(S,s.card); });
  def.bench=def.bench.map(c=>growCard(S,c));
  def.links=growLinks(S); def.graph=Object.assign({},S.g.graph,{ gold:Object.assign({},S.g.gold) }); def.setplay=S.g.set;
  if(S.kp&&def.xi.some(s=>s.card.id===S.kp))def.kp=S.kp;
  def.roles=Object.assign({},S.roles||{});      // キャプテンとキッカーの任命(→docs/12)
  def.injK=spBoost(S,"injury")??1;           // スポンサーの効果(医療): ケガの起きやすさ
  if(S.club){ def.name=S.club.name; def.short=S.club.short; def.color=S.club.color; }   // 監督契約で決めたクラブ
  def.mab=mabOf(S);                              // 監督能力(→docs/10 §10.2 C)
  def.titles=myTitleIds(S);                      // チームの称号(→docs/23 §23.3)。能力の上乗せは試合のカードに
  const flow=((S.g&&S.g.tags)||[]).filter(t=>TAGS[t.id]&&TAGS[t.id].kind==="gen"&&TAGS[t.id].stat).map(t=>t.id);   // 段が上がるチームのタグ(破竹の勢い・泥沼など。→docs/23 §23.12)
  for(const t of (S.g&&S.g.tags)||[])def.vrise=(def.vrise||1)*(TUNING.volt.tag.flow[t.id]||1);   // 連敗中は会場が沸きにくい(→docs/78 §78.7)
  return applyTagStats(def,def.titles.concat(flow),S,fx);      // 称号と選手のタグ・特性の能力の上乗せ(→docs/23)
}
/** 試合を作る材料。自分は常にホーム側(右へ攻める)に置く */
function fixtureMatch(S,fx){
  return { home:playerDef(S,fx), away:oppDefOf(S,fx),
    seed:(S.seed^hashStr("m:"+S.term+":"+S.played))>>>0,
    opts:{ ko:fx.ko, agg:fx.agg, final:fx.label==="決勝", heat:voltHeat(S,fx) } };   // 決勝はビッグマッチ(→docs/32)
}

/* ---------- 結果の反映 ---------- */

/**
 * 試合の結果を反映して、次の枠へ進む。
 *   res: { hg, ag, pso:null|[h,a], layout:{id:[h,x]}, kp, played:[id], onPitch:[id],
 *          starters:[id], kpCh:KPを替えた回数, subs:交代の数 }
 * 返り値は「何が起きたか」の行(画面に出す)。
 */
function applyResult(S,W,fx,res){
  const C=TUNING.club, out=[], hg=res.hg, ag=res.ag, t0=S.titles.length;
  const win=hg>ag||(hg===ag&&res.pso&&res.pso[0]>res.pso[1]);
  S.rec.gf+=hg; S.rec.ga+=ag;
  if(hg>ag)S.rec.w++; else if(hg<ag)S.rec.l++; else S.rec.d++;
  if(res.layout)S.layout=res.layout;
  if(res.kp)S.kp=res.kp;
  // 上のリーグほど賞金が大きい(リーグ・カップ。→docs/16 §16.3)。獲得賞金は期待値と比べる
  const grade=COMPS[fx.comp].grade, gk=fx.kind==="friendly"?1:C.prize.gradeK[S.grade-1]||1,
    prize=x=>{ x*=gk*TUNING.biz.incomeK; S.money+=x; S.ts.prize=(S.ts.prize||0)+x; return x; };   // 獲得賞金は期待値と比べる(→docs/16 §16.3)
  let got=0;
  if(fx.kind==="league"){
    const ix=SCHED[fx.slot][1], L=S.league;
    L.round=[];   // この節の他会場の結果(新聞の2面。→docs/34)
    for(const [h,a] of leagueRound(L.clubs,ix)){
      if(h==="me")addTable(L.table,h,a,hg,ag);
      else if(a==="me")addTable(L.table,h,a,ag,hg);
      else{
        const r=simCpu(h,a,(S.seed^hashStr("lg:"+S.term+":"+S.cyc+":"+ix+":"+h))>>>0);
        addTable(L.table,h,a,r[0],r[1]); L.round.push([h,a,r[0],r[1]]);
      }
    }
    L.done=ix+1;
    if(hg>ag)got+=prize(C.prize.league);
    const rank=sortTable(L.table).indexOf("me")+1;
    out.push("リーグ "+rank+"位("+L.table.me.pts+"点)");
    if(L.done===14){
      got+=prize(C.prize.leagueRank[rank-1]||0);
      if(rank===1){ S.titles.push({ term:S.term, cyc:S.cyc, comp:"LG", div:S.grade, at:S.played }); out.push("🏆 "+COMPS.LG.name+" 優勝"); if(typeof storyOnTitle==="function")storyOnTitle(S,"LG",out); }   // レジェンドの軌跡(→docs/50)
      // 昇格・降格(次の周から。最終節の結果で知らせる →docs/19)
      const C2=TUNING.club, top=C2.leagueTiers.length;
      if(rank<=C2.promoteRank&&S.grade<top){ S.divMove=1; out.push("⬆ 昇格！ 次の周から "+divName(S.grade+1)); }
      else if(rank>=C2.relegateRank&&S.grade>1){ S.divMove=-1; out.push("⬇ 降格… 次の周は "+divName(S.grade-1)); }
      else{ S.divMove=0; out.push(S.grade>=top?"🛡 "+divName(S.grade)+" 残留":"➡ "+divName(S.grade)+" に残る"); }
    }
  }else if(fx.kind==="cup"){
    const cup=S.cups[fx.comp], comp=COMPS[fx.comp], ix=SCHED[fx.slot][1], last=ix===comp.stages.length-1;
    const type=fx.type, pw=C.prize.cup[grade];
    let through=false;
    if(type==="grp"){
      const g=cup.grp, me=fx.opp, others=g.clubs.filter(c=>c!==me);
      addTable(g.table,"me",me,hg,ag);
      const r=simCpu(others[0],others[1],(S.seed^hashStr("grp:"+fx.comp+":"+S.term+":"+S.cyc+":"+ix))>>>0);
      addTable(g.table,others[0],others[1],r[0],r[1]);
      if(hg>ag)got+=prize(pw);
      const end=comp.stages[ix+1][0]!=="grp";
      if(end){
        const rank=sortTable(g.table).indexOf("me")+1;
        through=rank<=comp.adv;
        out.push(comp.name+" グループ "+rank+"位 → "+(through?"突破":"敗退"));
        if(!through)cup.st="out";
        if(cup.grp2)brAfterGroups(S,fx.comp,through);      // もう1つのグループと勝ち抜き戦の組み合わせ(→docs/20)
      }else through=true;
    }else if(type==="leg1"){
      cup.leg=[hg,ag]; through=true;
      if(hg>ag)got+=prize(pw);
      out.push(comp.name+" "+fx.label+" 終了(第2試合へ)");
    }else{
      const th=hg+(fx.agg?fx.agg[0]:0), ta=ag+(fx.agg?fx.agg[1]:0);
      through=th>ta||(th===ta&&!!res.pso&&res.pso[0]>res.pso[1]);
      cup.leg=null;
      if(through)got+=prize(pw);
      if(fx.agg)out.push("2試合合計 "+th+" - "+ta+(res.pso?"(PK "+res.pso[0]+"-"+res.pso[1]+")":""));
      if(!through){ cup.st="out"; out.push(comp.name+" 敗退"); }
      else if(!last)out.push(comp.name+" "+fx.label+" 突破");
      if(cup.br&&cup.rmap)brAdvance(S,fx.comp,cup.rmap[ix],through,[th,ta]);   // ほかの試合と次の組み合わせ(→docs/20)
    }
    if(through&&last){
      cup.st="won"; got+=prize(pw*C.prize.titleK);
      S.titles.push({ term:S.term, cyc:S.cyc, comp:fx.comp, at:S.played });
      out.push("🏆 "+comp.name+" 優勝");
      if(typeof lmOnTitle==="function")lmOnTitle(S,fx.comp,out);   // 2大巨頭を獲ったら、伝説からの招待状(→docs/44)
      if(typeof storyOnTitle==="function")storyOnTitle(S,fx.comp,out);   // レジェンドの軌跡の STEP(→docs/50)
    }
  }else if(win||hg>ag)got+=prize(C.prize.friendly);
  if(got)out.push("賞金 +"+got.toFixed(1)+"億");
  const worth=win&&typeof oppWorth==="function"?oppWorth(S,fx):1, foe=win&&typeof oppTags==="function"?(x=>x?[x]:[])(oppStarTag(S,fx)).concat(oppTags(S,fx.opp)):[];   // 相手のタグ(→docs/70)
  if(typeof oppTagAfter==="function")oppTagAfter(S,fx,hg,ag);
  misAfterMatch(S,fx,out);                       // オーナーの指令(→docs/16 §16.3)
  // 育成(→grow.js)。フレンドリーマッチの勝利で、覚醒・★5・黄金線が開花する
  const gr={ played:res.played, onPitch:res.onPitch||res.played, win:hg>ag, lose:hg<ag, inj:res.inj||[], starters:res.starters||[],
    goals:res.goals, rate:res.rate, mvp:res.mvp, kpEnd:res.kpEnd, oppSp:res.oppSp||[], volt:res.volt,   // 選手のタグの判定に(→docs/23)
    fame:{ giant:(hg>ag||win)&&!!fx.opp&&!!TEAMS[fx.opp]&&tierOf(fx.opp)>=S.grade+2, titles:out.filter(x=>/^🏆 /.test(x)).length, promo:out.some(x=>/^⬆ 昇格/.test(x)) } };   // スター選手(→docs/23 §23.11)
  const gl=res.played?afterMatchGrowth(S,fx,gr):[];
  gl.forEach(x=>out.push(x));
  // 経営(→docs/05 §5.13): 入場料・ファン・スタジアム改修の知らせ
  // (昇格のファンと改修の知らせは、1周の終わり endCycle で足す)
  if(S.biz){
    const titles=out.filter(x=>/^🏆 /.test(x)).length;
    bizAfterMatch(S,fx,{ win:hg>ag||win, lose:hg<ag&&!win, titles, prize:got, worth, foe },out);
    S.biz.earn+=spAfterMatch(S,fx,{ hg, ag, winPso:win&&hg===ag, titles },out);
  }
  // 秘書の親密度(→docs/08 §8.7): 試合のたびと大会の優勝で上がる。ときどき監督室で短い会話が起きる
  if(S.sec){
    const n=out.filter(x=>/^🏆 /.test(x)).length, up=secGain(S,TUNING.sec.match+n*TUNING.sec.title);
    if(up)out.push(up);
    if(S.sec.ev==null&&mulberry32((S.seed^hashStr("sev:"+S.term+":"+S.played))>>>0)()<TUNING.sec.eventP)
      secTalkRoll(S,win,mulberry32((S.seed^hashStr("sevk:"+S.term+":"+S.played))>>>0));   // 前と同じ問い・負けたあとの「すごい歓声」は出さない(→docs/69 A10)。段で開く問いと2度目(→docs/71)
  }
  // 監督能力の熟練度: セットして試合をした能力に +1(ランクが上がったら知らせる)
  if(S.mab)for(const k of S.mab.set){ const r0=mabRank(S,k); S.mab.xp[k]=(S.mab.xp[k]||0)+1; const r1=mabRank(S,k);
    if(r1>r0)out.push("🎖 チームスタイル「"+MAB.find(x=>x.id===k).name+"」がランク "+MAB_RANK[r1]+" に"); }
  // カードの払い出し(→pool.js)。試合のたびに1枚
  S.titleNow=S.titles.filter(t=>t.term===S.term&&t.at===S.played);   // この試合のタイトル(隠れた払い出しの率。→pool.js の packLuck)
  const card=payout(S); S.fragLast=card.frag; S.titleNow=null;   // RECRUIT(フラグメント)で引いたら合った数を残す(排出の場面で出す。→docs/48)
  out.unshift("カード: "+RARITY[CARDS[card.id].rar].name+" "+nameOf(CARDS[card.id])+(card.isNew?"(NEW)":"")+(card.frag?"(RECRUIT "+card.frag.hit+"/"+card.frag.of+")":""));

  // カードの通算の記録(→docs/51 §51.12。輝きは廃止 →docs/58 §58.9)
  carAfterMatch(S,res,ag,S.titles.length-t0);
  // 称号の条件に使う記録(→term.js)
  const ts=S.ts;
  ts.kpCh+=res.kpCh||0; ts.subs+=res.subs||0;
  (res.starters||[]).forEach(id=>{ if(!ts.used.includes(id))ts.used.push(id); });
  if(win&&tierOf(fx.opp)>=5)ts.topW++;
  if(res.pso){ if(res.pso[0]>res.pso[1])ts.psoW++; else ts.psoL++; }
  // gl … 育成の行(ロッカールームで出す) / news … 誰に何が起きたか(→grow.js の newsOf)
  S.last={ no:fx.no, comp:fx.comp, label:fx.label, opp:fx.opp, hg, ag, pso:res.pso||null, lines:out,
    gl, news:gr.news||[], card:card.id, cardNew:card.isNew };
  if(typeof scoopAfterMatch==="function")scoopAfterMatch(S,fx,out);   // スクープの報告(→docs/38)。危険が起きた・出資の約束の結果は out に
  if(typeof mentorAfterMatch==="function")mentorAfterMatch(S,out);   // 師弟関係の LESSON(→docs/53 §53.9)
  S.lastPl={ goals:res.goals||{}, rate:res.rate||{}, mvp:res.mvp||null };   // 前の試合の選手ごとの出来事(話しかけの場面。→docs/39 A)
  // 長い期間の賞(→docs/37): リーグ戦の成績と、GK の無失点(任期)。得点王レースの首位に立ったら知らせる
  if(fx.kind==="league"&&res.played){ const l0=awRace(S,"gl",1)[0]; awLeagueAdd(S,res); const l1=awRace(S,"gl",1)[0];
    if(l1&&l1.me&&(!l0||!l0.me||l0.id!==l1.id))out.push("👟 "+nameOf(CARDS[l1.id])+" が得点王レースの首位に("+l1.v+"点)"); }
  if(ag===0&&res.starters&&res.starters[0]){ const T=S.tstat||(S.tstat={}), k=res.starters[0], t=T[k]||(T[k]={ ap:0, gl:0, as:0, mvp:0, rs:0, rn:0 }); t.cs=(t.cs||0)+1; }
  S.history.push([fx.comp,fx.opp,hg,ag,fx.label||"",res.pso||null,fx.no,fx.home===false?0:1]);   // 大会・相手・得点・段・PK・試合番号・ホーム(SEASON の日程)
  if(S.history.length>TUNING.club.historyMax)S.history.shift();
  S.played++; S.slot++;
  if(S.slot>=SCHED.length)endCycle(S,W,out);
  if(S.played>=C.termLen&&!S.termOver){ S.termOver=true; endTerm(S); }
  if(typeof scoopDirect==="function")scoopDirect(S);   // 極秘の情報。次の相手が決まってから(→docs/38 §38.7)
  return out;
}
/**
 * 出ない・出られないカップの枠を飛ばして、節を進める(→docs/22)。試合はしない・任期の試合は減らない。
 * 周の終わりを越えたら、周の切り替え(昇格・降格の反映など)もする。返り値は知らせの行(飛ばせなければ null)
 */
function skipSlot(S,W){
  const fx=nextFixture(S,W); if(!fx||fx.kind!=="friendly"||!fx.missed)return null;
  const out=["⏭ "+COMPS[fx.missed].name+" の枠を休んで、節を進めた"];
  if(typeof loadRestAll==="function")loadRestAll(S,-TUNING.load.skip);   // 休んだ枠で、たまる疲れが抜ける(→docs/72)
  S.slot++;
  if(S.slot>=SCHED.length)endCycle(S,W,out);
  return out;
}
/** 1周(43枠)の終わり。前の周の成績を残し、リーグと大会を作り直す */
function endCycle(S,W,out){
  awCycleEnd(S,out);                             // リーグの1周の賞(→docs/37)
  const rank=sortTable(S.league.table).indexOf("me")+1;
  const won=CUP_IDS.filter(id=>S.cups[id].st==="won");
  if(rank===1)won.push("LG");
  S.prev={ rank, won };
  if(S.divMove<0&&S.grade>1){ S.grade--; if(S.biz)S.biz.fans=Math.max(TUNING.biz.fansMin,S.biz.fans-Math.round(TUNING.biz.fansPromo/2)); }
  if(S.divMove>0&&S.grade<TUNING.club.leagueTiers.length){
    S.grade++; out.push(divName(S.grade)+" に昇格した");
    if(S.biz){ S.biz.fans+=TUNING.biz.fansPromo; const nx=TUNING.biz.stad[S.biz.stad], disc=nx?Math.round(nx.cost*TUNING.biz.chanceK):0;
      if(!S.biz.offer&&nx&&S.money>=disc)S.biz.offer={ lv:S.biz.stad+1, cost:disc, why:"昇格" }; }
  }
  if(S.mis)misEnd(S,false,out);                 // 周をまたいだ指令は失敗(出られなかった・棄権した)
  S.divMove=0; S.cyc++; S.slot=0;
  S.league=newLeague(S,W); S.cups=newCups();
  if(S.biz&&S.played+1<TUNING.club.termLen)spRenew(S);   // リーグの1周ごとにスポンサーを選び直す(任期の最後は除く)
}
/** 任期が終わったあと、次の任期を始める(称号・年俸・引き継ぎは 3c で足す) */
function newTerm(S,W){
  S.term++; S.played=0; S.slot=0; S.cyc=1; S.prev=null; S.termOver=false;
  S.grade=1;                                  // 育成が初めに戻るので、リーグの格も戻す(称号による上積みは 3c)
  S.rec={ w:0, d:0, l:0, gf:0, ga:0 }; S.last=null; S.layout={};
  S.capHist=[];                                 // 任命でやる気が上がるのは任期に1回まで(→docs/12 §12.4)
  S.tgoals={};                                  // この任期の選手ごとの得点(ゴールのアップの「今季N点目」)
  S.tstat={};                                   // この任期の選手ごとの成績(選手の調書。→docs/34 §34.4)
  S.ot=null;                                    // 相手のタグ(→docs/70)
  S.lstat={}; S.awAcc={};                       // 賞の記録(→docs/37)
  if(S.lm)S.lm.inv=null;                        // 使わなかった招待状は任期で消える(→docs/44)
  S.g=newGrowth(S.sq);                        // 育成は任期ごと(絆の深い選手は startNextTerm が引き継ぐ)
  if(S.ht)S.ht.set=S.ht.set.filter(x=>/^b/.test(x));   // ハーフタイムの指示も任期ごと(→docs/26 §26.5)
  // 本家と同じく、任期が終わると別のクラブへ移る(→docs/08 §8.12)。クラブの持ち物(資金・ファン・スタジアム・施設)は元に戻す。
  // 残るのは監督の情報(称号・年俸・監督ランク・歴代)・ついてくる選手・カード・秘書との親密度
  S.money=0; S.ts=newTermStats(); S.money0=0;
  S.league=newLeague(S,W); S.cups=newCups();
  if(S.scoop)Object.assign(S.scoop,{ inv:null, rep:null, weak:null, plan:null, rot:null, invest:null });   // 前のクラブの調べもの・約束は持ち越さない(→docs/69 A13)
  if(S.sec){ S.sec.chosen=false; S.sec.ev=null; }   // 任期の始めに秘書を選び直す(親密度は残る)
  if(S.biz){ S.biz=newBiz(); spRenew(S); }      // クラブの持ち物は元に戻す。スポンサーは選び直す
  S.tsetChosen=false;                           // 任期の始めに称号をセットし直す(→docs/10 §10.2 B)
  S.club=null;                                  // 新しい任期は新しいクラブ。監督契約で決め直す(→docs/10 §10.2 A)
  S.cprof=null; S.coffers=null; S.mis=null;     // その前に、届いたオファーからクラブを選ぶ(→docs/16)
}

/* ---------- 保存 ---------- */

const SAVE_KEY="wcc_f.save.v1";
const SAVE_BAD_KEY="wcc_f.save.bad";        // 読めなかったセーブの退避先(上書きで失わないため)
/** 保存の中身をそのまま返す(読めるかどうかは見ない) */
function rawSave(store){ try{ return store.getItem(SAVE_KEY); }catch(e){ return null; } }
/** 読めなかったセーブを退避する。退避できたら true */
function backupSave(store,raw){
  // 前に退避したものを押し出して、新しいものを先頭に置く(最大3件。SAVE_BAD_KEY が最新)
  try{
    const b1=store.getItem(SAVE_BAD_KEY+".1");
    if(b1!=null)store.setItem(SAVE_BAD_KEY+".2",b1);
    const b0=store.getItem(SAVE_BAD_KEY);
    if(b0!=null&&b0!==raw)store.setItem(SAVE_BAD_KEY+".1",b0);
    store.setItem(SAVE_BAD_KEY,raw); return store.getItem(SAVE_BAD_KEY)===raw;
  }catch(e){ return false; }
}
/** 端末に書かない保存先(保存できない環境・退避できなかったとき) */
function memStore(){ return { m:{}, setItem(k,v){ this.m[k]=v; }, getItem(k){ return k in this.m?this.m[k]:null; }, removeItem(k){ delete this.m[k]; } }; }
/** 保存する。直前のセーブは1つ前の世代(SAVE_KEY.prev)に回してから書く */
function saveCareer(store,S){
  try{
    const old=store.getItem(SAVE_KEY);
    if(old)store.setItem(SAVE_KEY+".prev",old);
    store.setItem(SAVE_KEY,JSON.stringify(S)); return true;
  }catch(e){ return false; }
}
function parseSave(t){ try{ const S=t?JSON.parse(t):null; return S&&S.ver===1?migrate(S):null; }catch(e){ return null; } }
/** 読む。読めなければ1つ前の世代から(S.fromPrev が付く) */
function loadCareer(store){
  let t=null, p=null;
  try{ t=store.getItem(SAVE_KEY); p=store.getItem(SAVE_KEY+".prev"); }catch(e){ return null; }
  const S=parseSave(t);
  if(S||!t)return S;
  const P=parseSave(p);
  if(P)P.fromPrev=true;
  return P;
}
/**
 * 古いセーブに、あとから増えた項目を補う。**項目を足したら、ここにも足す**。
 *   g … 育成(3b で追加)。無ければ任期の途中でも育成なしの状態から始める
 */
function migrate(S){
  if(!S.frag)S.frag={}; if(!S.fragSet)S.fragSet=[];   // フラグメント(→docs/48)
  if(!S.story)S.story={ hero:null, term:0, inv:null, asked:0, step:{}, done:{}, ready:false };   // レジェンドの軌跡(→docs/50)
  if(!S.tut)S.tut={ seen:{}, off:true, match:true };
  if(!S.awards){ S.awards=[]; S.honors={}; S.lstat={}; S.awAcc={}; S.awNext=[]; S.mgrAwards=0; }   // 長い期間の賞(→docs/37)   // チュートリアル(→docs/36)。遊んでいる人には急に出さない(設定からもう一度見られる)
  if(!S.sq)S.sq=startSquad();
  if(!S.coll)S.coll=newCollection();
  if(!S.note)S.note={};                         // COACHING NOTE(→docs/23 §23.10)。任期をまたいで残る
  // カードの一覧が変わって存在しなくなったカードを外す(登録の空きは初めの16枚で埋める)
  for(const id of Object.keys(S.coll))if(!CARDS[id])delete S.coll[id];
  const spare=startSquad().filter(id=>!S.sq.includes(id));
  S.sq=S.sq.map(id=>CARDS[id]?id:spare.shift());
  for(const id of Object.keys(S.layout||{}))if(!CARDS[id])delete S.layout[id];
  if(S.kp&&!CARDS[S.kp])S.kp=null;
  if(S.last&&S.last.card&&!CARDS[S.last.card])S.last.card=null;
  S.g=S.g?migrateGrowth(S.g,S.sq):newGrowth(S.sq);
  // クラブオファー(→docs/16)。途中の任期(クラブを決めたあと)は前の作りのまま続ける
  setLeagueName(S);
  if(S.cprof===undefined){ S.cprof=S.club?{ legacy:true }:null; S.coffers=null; S.mis=null; }
  if(!S.ts)S.ts=newTermStats();
  if(S.ts.awake===undefined){ S.ts.awake=null; S.ts.gold=null; S.ts.pow0=null; }   // 途中の任期は前の数え方のまま
  if(S.money0==null)S.money0=0;
  if(!S.career)S.career=[];
  if(S.salary==null)S.salary=0;
  // 今の年俸(→docs/28)。前のセーブは累計から一度だけ見積もる(累計 ÷ 20、0.3〜40億)。監督ランクも付け直す
  if(S.pay==null){ S.pay=S.salary>0?clamp(Math.round(S.salary/20*10)/10,TUNING.term.pay0,40):TUNING.term.pay0; S.fac=facLevel(S.pay); }
  if(S.fac==null)S.fac=1;
  if(S.tend===undefined)S.tend=null;
  if(S.termOver&&!S.tend)endTerm(S);
  if(!S.layout)S.layout={};
  if(!FORMS[S.form])S.form=TEAMS.azr.form;
  if(!S.history)S.history=[];
  if(!S.sec){ S.sec=newSec(); S.sec.chosen=S.played>0; }   // 途中のセーブは今の秘書のまま
  if(S.tset===undefined){ S.tset=null; S.tsetChosen=true; }
  if(!S.mab)S.mab={ set:[], xp:{} };
  if(!S.mabDef){ if(!S.mab.set.length)S.mab.set=MAB_DEFAULT.slice(); S.mabDef=true; }   // チームスタイルの初期セット(空なら一度だけ。→docs/14 §14.177)
  if(!S.ht)S.ht={ cnt:{}, set:["b1","b2","b3"] };
  // ハーフタイムの指示は任期の中だけになった(→docs/26 §26.5)。前に覚えた指示はリセットし、一度だけ知らせる
  if(!S.htV2){ if(Object.keys(S.ht.cnt||{}).length)S.htNotice=true; S.ht.cnt={}; S.ht.set=S.ht.set.filter(x=>/^b/.test(x)); S.htV2=true; }
  if(!S.roles)S.roles={ cap:null, pk:null, fk:null, ck:null };
  if(!S.capHist)S.capHist=[];
  if(!S.tgoals)S.tgoals={};
  if(!S.tstat)S.tstat={};
  if(!S.car)S.car={};   // カードのキャリア(→docs/51 §51.12)
  delete S.shineNew;   // 輝きは廃止(→docs/58 §58.9)
  if(!S.paper)S.paper=[];
  if(S.mgr===undefined)S.mgr=null;                 // 監督ライセンスは次に開いたときに登録する
  if(S.club===undefined)S.club=S.played>0||S.term>1?defaultClub():null;   // 途中の任期は今までのクラブのまま
  if(!S.biz){ S.biz=newBiz(); S.biz.earn=Math.max(0,S.money-(S.money0||0)); }   // それまでの賞金は稼いだ額に数える
  { const B=newBiz(); S.biz={ ...B, ...S.biz, boostRank:S.biz.boostRank }; S.biz.fac={ ...B.fac, ...S.biz.fac }; if(!TUNING.biz.stad[S.biz.stad-1])S.biz.stad=1; }   // 欠けた項目は初めの値で
  if(S.mrep)S.mrep={ label:"", pso:null, poss:50, sh:[0,0], on:[0,0], pass:[0,0], shots:[], sk:[], best:[], low:null, kpCh:0, ...S.mrep };
  if(!S.biz.boostRank||(S.biz.sp&&!S.biz.sp.ind)){ S.biz.boost={}; S.biz.boostRank={}; S.biz.sp=null; S.biz.offers=null; }   // 前の形のスポンサーは選び直す
  if(!S.biz.sp&&!S.biz.offers&&!S.termOver)spRenew(S);
  if(typeof scoopMigrate==="function")scoopMigrate(S);   // 終わった相手の情報を片づける(→docs/38 §38.7)
  return S;
}
function clearCareer(store){ try{ store.removeItem(SAVE_KEY); }catch(e){} }

/* ---------- クラブの経営(→docs/08 §8.9・docs/05 §5.13) ----------
 * クラブ資金(S.money)には 賞金・入場料(ホームの試合)・スポンサー収入(2回目)が入り、施設とスタジアム改修に使う。
 * 年俸は任期中に**稼いだ額**(S.biz.earn)で決まる(使っても減らない)。
 * ファン数がクラブの格: 勝利・優勝・昇格・スタジアムで増え、負けで少し減る。観客の数を決める。
 * S.biz = { fans, stad:スタジアムの段(1〜), fac:{ train, tact, lounge, med }(各 0〜3), earn, offer:改修の知らせ | null, cool:知らせを出さない残り試合 } */
const FAC_KEYS=["train","tact","lounge","med"];
const FAC_INFO={
  train: { name:"練習場",     eff:"個人能力が育ちやすい" },
  tact:  { name:"戦術室",     eff:"特殊能力が育ちやすい" },
  lounge:{ name:"ラウンジ",   eff:"連携がつながりやすい" },
  med:   { name:"メディカル", eff:"疲労が抜けやすく、ケガが治りやすい" }
};
function newBiz(){ return { fans:TUNING.biz.fans0, stad:1, fac:{ train:0, tact:0, lounge:0, med:0 }, earn:0, offer:null, cool:0, att:0,
  sp:null, offers:null, boost:{}, boostRank:{} }; }
const stadOf=S=>TUNING.biz.stad[(S.biz?S.biz.stad:1)-1];
/** 施設の効き目(育成に掛ける倍率)。建てていなければ 1 */
const facK=(S,k)=>S&&S.biz?TUNING.biz.facK[S.biz.fac[k]||0]:1;
const medFat=S=>S&&S.biz?TUNING.biz.medFat[S.biz.fac.med||0]:1;
const medHeal=S=>S&&S.biz?TUNING.biz.medHeal[S.biz.fac.med||0]:0;
const facCost=(S,k)=>{ const lv=S.biz.fac[k]||0; return lv<TUNING.biz.facCost.length?TUNING.biz.facCost[lv]:null; };
/** 施設を建てる・上げる。資金が足りなければ false */
function buildFac(S,k){
  const c=facCost(S,k);
  if(c==null||S.money<c)return false;
  S.money-=c; S.biz.fac[k]++;
  return true;
}
/** 観客の数。ホームの試合だけ。収容人数が上限 */
function attendanceOf(S,fx,rng){
  const B=TUNING.biz, cap=stadOf(S).cap;
  const big=fx.kind==="friendly"?B.friendlyK:fx.kind==="cup"?(fx.ko&&/決勝/.test(fx.label||"")?B.finalK:B.cupK):1;
  return Math.min(cap,Math.round(S.biz.fans*B.fill*big*(0.9+0.2*rng())/100)*100);
}
/**
 * 試合のあとの経営。入場料・ファン数・改修の知らせ(資金が費用に届いたとき。優勝・昇格のときは割り引いた費用に届けば)。行(画面に出す)を out に足す。
 * res: { win, lose, titles:優勝した数, prize:この試合の賞金 }
 */
function bizAfterMatch(S,fx,res,out){
  const B=TUNING.biz, Z=S.biz, rng=mulberry32((S.seed^hashStr("biz:"+S.term+":"+S.played))>>>0);
  let gate=0;
  if(fx.home){
    Z.att=attendanceOf(S,fx,rng); gate=Math.round(Z.att*B.price*(typeof tagK==="function"?tagK(S,"money"):1)*10)/10;   // スポンサー景気・経営難(→docs/23)
    // スター選手の倍率は資金だけに掛ける(年俸の稼ぎ earn には元の入場料を数える。→docs/23 §23.11)
    const fk=typeof fameK==="function"?fameK(S,"gate"):1, paid=Math.round(gate*fk*B.incomeK*10)/10;
    S.money+=paid;
    out.push("観客 "+(Z.att/10000).toFixed(1)+"万人(入場料 +"+paid.toFixed(1)+"億"+(fk!==1?" ・ スター ×"+fk.toFixed(2):"")+")");
  }else Z.att=0;
  Z.earn+=(res.prize||0)+gate;
  // ファン: 勝てば増え(スタジアムが大きいほど多く)、負ければ少し減る。優勝・昇格で大きく増える
  const f0=Z.fans, sk=1+B.fansStadK*(Z.stad-1);
  const fw=Math.round(B.fansWin*sk*(res.worth||1));
  Z.fans+=res.win?fw:res.lose?B.fansLose:B.fansDraw*sk;
  Z.fans+=(res.titles||0)*B.fansTitle;
  if(res.win&&fx.opp&&TEAMS[fx.opp]){ const nm=teamNameOf(TEAMS[fx.opp]);   // 手ごわい相手に勝った価値を見せる(→docs/70)
    if(res.foe&&res.foe.length)out.push("「"+TAGS[res.foe[0].id].name+"」の "+nm+" を退けた(ファン +"+fw+"人)");
    else if(tierOf(fx.opp)>=S.grade+2)out.push("強豪 "+nm+" を破った(ファン +"+fw+"人)"); }
  Z.fans=Math.max(B.fansMin,Math.round(Z.fans));
  if(Math.floor(Z.fans/10000)>Math.floor(f0/10000))out.push("ファンが "+Math.floor(Z.fans/10000)+"万人を超えた");
  // スタジアム改修の知らせ: 資金が費用に届いたとき、または優勝・昇格のとき(少し安く)
  if(Z.cool>0)Z.cool--;
  const nx=B.stad[Z.stad];
  if(nx&&!Z.offer){
    const disc=Math.round(nx.cost*B.chanceK);
    if((res.titles||0)>0&&S.money>=disc)Z.offer={ lv:Z.stad+1, cost:disc, why:"優勝" };
    else if(Z.cool<=0&&S.money>=nx.cost)Z.offer={ lv:Z.stad+1, cost:nx.cost, why:"資金" };
  }
}
/** 改修の知らせに答える。yes なら払って改修、no なら見送り(しばらく知らせない) */
function answerStadium(S,yes){
  const Z=S.biz, o=Z.offer; if(!o)return null;
  Z.offer=null;
  if(!yes){ Z.cool=TUNING.biz.cool; return { ok:false }; }
  if(S.money<o.cost){ Z.cool=TUNING.biz.cool; return { ok:false, short:true }; }
  S.money-=o.cost; Z.stad=o.lv; Z.fans+=TUNING.biz.fansStad;
  const tl=[]; if(typeof addTeamTag==="function"&&S.money<o.cost*0.5)addTeamTag(S,"broke",tl);   // 大きな出費で資金が細ると経営難(→docs/23)
  return { ok:true, lv:o.lv, tl };
}

/* ---------- スポンサーとミッション(→docs/08 §8.9・docs/05 §5.14) ----------
 * **マスタ**: 業種(11)× ランク(☆1〜5)。業種が報酬の効果の系統を、ランクが 収入・ミッションの難しさ・効果の大きさ・続く試合数 を決める。
 * 任期の始めとリーグの1周の終わりに、3社の候補(すべて架空の企業)から選ぶ。契約はその次の選び直しまで。
 * 報酬は持ち物にしない。ミッションを達成すると、その業種・ランクの報酬の名前で効果が始まり、決まった試合数だけ続く(重なると長い方)。
 * S.biz.sp = { ind:業種, rank:1〜5, name, pay, ms:[ミッション], at } | null、S.biz.offers = [候補] | null、S.biz.boost = { 効果: 残り試合 } */
const SP_IND=[
  { id:"kaden",  name:"家電",       eff:"care",     effName:"メディカルの効果アップ",               dur:[3,7], items:["家電製品","最新家電","高級家電","全自動掃除機","IoT家電"],
    pre:["ミナト","ヒカリ","アオバ","シンセイ","ユメノ"], suf:["電機","家電","エレクトリック"] },
  { id:"car",    name:"自動車",     eff:"careSec",  effName:"メディカルで秘書が手伝う",             dur:[3,7], items:["軽自動車","自動車","高級車","EV車","AI搭載車"],
    pre:["カゼミチ","ハヤブサ","ミライ","アークス","ソウマ"], suf:["自動車","モーターズ","オート"] },
  { id:"food",   name:"食品",       eff:"indExp",   effName:"個人練習の経験アップ",           dur:[3,7], items:["健康食品","サプリメント","プロテイン","最新アスリートフード","専属カリスマ栄養士"],
    pre:["ミノリ","アサヒノ","ユタカ","ハルカ","ミドリ"], suf:["食品","フーズ","ニュートリション"] },
  { id:"sports", name:"スポーツ用品", eff:"indSec", effName:"個人練習で秘書が手伝う",         dur:[3,7], items:["ウォーターボトル","サッカーウェア","サッカーボール","高級サッカーウェア","最高級サッカースパイク"],
    pre:["ストライダ","ハヤテ","ジンバ","アスリオ","トップス"], suf:["スポーツ","アスレチック"] },
  { id:"it",     name:"IT機器",     eff:"loungeOk", effName:"ラウンジが成功しやすい",         dur:[3,7], items:["最新モバイル","高性能PC","次世代ツール","スマートウォッチ","AIスピーカー"],
    pre:["ネクサ","ルミナ","カナタ","ソラ","ゼニス"], suf:["テック","デバイス","システムズ"] },
  { id:"game",   name:"ゲーム",     eff:"loungeExp",effName:"ラウンジの連携の経験アップ",     dur:[3,7], items:["人気ゲーム機","最新ゲーム機","次世代ゲーム機","VRヘッドセット","ARゴーグル"],
    pre:["ピクセル","スターリ","ノヴァ","ワンダ","ミラージュ"], suf:["ゲームス","エンタテインメント"] },
  { id:"travel", name:"旅行・航空", eff:"loungeSec",effName:"ラウンジの失敗に秘書のフォロー", dur:[3,7], items:["往復航空券","国内旅行","海外旅行","世界一周旅行","宇宙旅行"],
    pre:["ツバサ","アオゾラ","セレスタ","オリオン","カモメ"], suf:["トラベル","エアラインズ","ツーリスト"] },
  { id:"drink",  name:"飲料",       eff:"noFat",    effName:"試合の疲労がたまりにくい",       dur:[2,6], items:["スポーツドリンク","エナジードリンク","栄養ドリンク","フレッシュジュース","最高級ミネラルウォーター"],
    pre:["シズク","イズミ","ミナモ","サワ","アクア"], suf:["飲料","ビバレッジ","ウォーター"] },
  { id:"medic",  name:"医療",       eff:"injury",   effName:"ケガに強くなる",                 dur:[2,6], items:["テーピングセット","リハビリグッズ","専属フィジオセラピスト","スポーツ人間ドック","専属スポーツドクター"],
    pre:["ケンセイ","ヤスラギ","ミマモリ","ユウキ","サクラ"], suf:["メディカル","製薬","ヘルスケア"] },
  { id:"finance",name:"金融",       eff:"bench",    effName:"控えの不満がたまりにくい",       dur:[3,7], items:["宝くじ","有価証券","ゴールドバー","プラチナバー","仮想通貨"],
    pre:["ヤマト","コガネ","アストラ","グランデ","ホクト"], suf:["銀行","証券","フィナンシャル"] },
  { id:"media",  name:"放送・芸能", eff:"keepForm", effName:"好調を維持しやすい",             dur:[2,5], items:["ラジオ番組出演オファー","テレビ番組出演オファー","CM出演オファー","ドラマ出演オファー","映画出演オファー"],
    pre:["ステラ","ヒノデ","アカツキ","ミライ","ルクス"], suf:["放送","エンタープライズ","プロダクション"] }
];
/**
 * レアスポンサー(→docs/05 §5.14)。候補を出すたびに TUNING.biz.sp.rareP の率で、3社目と入れ替わって完全にランダムに出る。
 * オイルマネーの王子が投資したメガクラブを模す。契約しているあいだチームに「オイルマネー」のタグ(カードの金パックが出やすい)
 */
const SP_RARE=[
  { id:"oil", name:"王族の投資ファンド", eff:"keepForm", effName:"好調を維持しやすい", dur:[3,6], rare:true,
    items:["王子の差し入れ","王子の専用ジェット","砂漠の宮殿への招待","王子の私設トレーナー","王子の金のトロフィー"],
    pre:["ロイヤル・","サルタン・","オアシス・","デザートローズ・","ゴールデンファルコン・"], suf:["インベストメント","キャピタル","ホールディングス"] } ];
const spIndOf=id=>SP_IND.find(x=>x.id===id)||SP_RARE.find(x=>x.id===id)||SP_IND[0];
const spDur=(ind,rank)=>Math.round(ind.dur[0]+(ind.dur[1]-ind.dur[0])*(rank-1)/4);
const spItem=(ind,rank)=>ind.items[rank-1];
/** 効果の大きさ(☆1〜5)。effTxt は画面の説明 */
const spEffK=(eff,rank)=>TUNING.biz.sp.eff[eff][rank-1];
function spEffTxt(eff,rank){
  const v=spEffK(eff,rank), pc=x=>Math.round(x*100)+"%";
  return eff==="care"?"メディカルで やる気がもう1段上がる率 "+pc(v):eff==="careSec"?"メディカルのあと秘書がもう1人ケアする率 "+pc(v)
    :eff==="indExp"?"個人練習の経験 ×"+v:eff==="indSec"?"個人練習のあと秘書がもう1人に経験の半分を入れる率 "+pc(v)
    :eff==="loungeOk"?"ラウンジの大成功 +"+pc(v):eff==="loungeExp"?"ラウンジの連携の経験 ×"+v:eff==="loungeSec"?"ラウンジの失敗に秘書のフォロー +"+pc(v)
    :eff==="noFat"?"試合の疲労 ×"+v:eff==="injury"?"ケガの起きやすさ ×"+v:eff==="bench"?"控えのやる気が下がる率 ×"+v:"負けてやる気が下がる率 ×"+v;
}
/** いま効いている効果の大きさ(効いていなければ null) */
const spBoost=(S,eff)=>S&&S.biz&&S.biz.boost&&S.biz.boost[eff]>0?spEffK(eff,S.biz.boostRank[eff]||1):null;
/** その時点で届くランク(1〜5)。ファン数と実績(リーグの格・今の任期の優勝) */
function spRankMax(S){
  const B=TUNING.biz.sp, Z=S.biz, t=S.titles.filter(x=>x.term===S.term).length;
  let r=1;
  for(let i=0;i<B.rankFans.length;i++)if(Z.fans>=B.rankFans[i]||(Z.fans>=B.rankFans[i]*0.7&&(S.grade>=B.rankGrade[i]||t>=B.rankTitles[i])))r=i+2;
  return r;
}
/** ミッションを1つ作る。ランクが上がるほど難しい */
function mkMission(rng,rank){
  const k=rank-1, r=rng();
  const m=r<0.3?{ t:"win", n:[3,4,5,6,7][k], m:[8,8,9,10,10][k] }
    :r<0.5?{ t:"cs", n:[1,2,2,3,4][k] }
    :r<0.65?{ t:"goals", n:[10,12,15,18,22][k], m:10 }
    :r<0.8?{ t:"unb", n:[3,4,5,6,8][k] }
    :r<0.9?{ t:"att", n:[6000,10000,18000,30000,45000][k] }
    :{ t:"title" };
  m.p=0; m.st=0; m.done=false; m.fail=false;
  return m;
}
const missionTxt=m=>m.t==="win"?m.m+"試合以内に"+m.n+"勝":m.t==="cs"?"無失点の試合を"+m.n+"回":m.t==="goals"?m.m+"試合以内に"+m.n+"得点"
  :m.t==="unb"?m.n+"試合負けなし":m.t==="att"?"ホームの観客 "+(m.n/10000).toFixed(1)+"万人":"大会で優勝";
const missionProg=m=>m.done?"達成":m.fail?"期限切れ":m.t==="win"||m.t==="goals"?m.p+"/"+m.n+"(残り "+Math.max(0,m.m-m.st)+"試合)"
  :m.t==="att"||m.t==="title"?"まだ":m.p+"/"+m.n;
/** 報酬の説明(例: 最高級ミネラルウォーター — 試合の疲労 ×0.35 を6試合) */
const spRewardTxt=sp=>{ const ind=spIndOf(sp.ind); return spItem(ind,sp.rank)+" — "+spEffTxt(ind.eff,sp.rank)+" を"+spDur(ind,sp.rank)+"試合"; };
/** 3社の候補を作る。業種は重ならない。1社は届くいちばん上のランク、残りはその1つ下まで */
function spOffers(S){
  const top=spRankMax(S), rng=mulberry32((S.seed^hashStr("spo:"+S.term+":"+S.cyc+":"+S.played))>>>0), out=[], used=new Set();
  for(let i=0;i<3;i++){
    let ind; do{ ind=SP_IND[Math.floor(rng()*SP_IND.length)]; }while(used.has(ind.id)); used.add(ind.id);
    const rank=Math.max(1,i===0?Math.min(5,top+(S.biz&&S.biz.spPlus?1:0)):top-(rng()<0.5?1:0));   // 冠スポンサーのスクープでひとつ上の格(→docs/53 §53.2)
    const name=ind.pre[Math.floor(rng()*ind.pre.length)]+ind.suf[Math.floor(rng()*ind.suf.length)];
    const pay=Math.round(TUNING.biz.sp.pay[rank-1]*(0.9+0.2*rng())*100)/100;
    const n=rank>=4?3:2, ms=[]; for(let j=0;j<n;j++)ms.push(mkMission(rng,rank));
    out.push({ ind:ind.id, rank, name, pay, ms });
    if(i===0&&S.biz)S.biz.spPlus=false;
  }
  // レアスポンサー: 完全にランダム(3社目と入れ替わる)。☆5・収入が多い
  if(rng()<TUNING.biz.sp.rareP){
    const R=SP_RARE[Math.floor(rng()*SP_RARE.length)], ms=[]; for(let j=0;j<3;j++)ms.push(mkMission(rng,5));
    out[2]={ ind:R.id, rank:5, rare:true, name:R.pre[Math.floor(rng()*R.pre.length)]+R.suf[Math.floor(rng()*R.suf.length)],
      pay:Math.round(TUNING.biz.sp.pay[4]*TUNING.biz.sp.rarePay*100)/100, ms };
  }
  return out;
}
/** オイルマネー(レアスポンサーと契約中)か */
const oilMoney=S=>!!(S&&S.biz&&S.biz.sp&&S.biz.sp.ind==="oil");
/** 契約する(i = 候補の番号)。keep なら今の社と、ミッションを新しくして続ける */
function signSponsor(S,i,keep){
  const Z=S.biz;
  if(keep&&Z.sp){ const rng=mulberry32((S.seed^hashStr("spk:"+S.term+":"+S.played))>>>0);
    Z.sp.ms=Z.sp.ms.map(()=>mkMission(rng,Z.sp.rank)); Z.sp.at=S.played; Z.offers=null; return true; }
  const o=Z.offers&&Z.offers[i]; if(!o)return false;
  Z.sp=Object.assign({},o,{ at:S.played }); Z.offers=null;
  return true;
}
/** 契約の区切り(任期の始め・リーグの1周の終わり)。終わっていないミッションは期限切れにして、候補を出す */
function spRenew(S){
  const Z=S.biz;
  if(Z.sp)Z.sp.ms.forEach(m=>{ if(!m.done)m.fail=true; });
  Z.offers=spOffers(S);
}
/** 試合のあと: スポンサー収入・ミッションの進み・報酬の効果・効果の残り。行を out に足す。収入を返す */
function spAfterMatch(S,fx,r,out){
  const Z=S.biz, sp=Z.sp;
  for(const k in Z.boost)if(Z.boost[k]>0)Z.boost[k]--;
  if(!sp)return 0;
  // スター・問題児の倍率は資金だけに掛ける(返り値 = 年俸の稼ぎに数える元の額。→docs/23 §23.11)
  const pay=sp.pay, fk=typeof fameK==="function"?fameK(S,"sp"):1, paid=Math.round(pay*fk*TUNING.biz.incomeK*100)/100; S.money+=paid;
  out.push("スポンサー収入 +"+paid.toFixed(2)+"億("+sp.name+(fk!==1?" ・ ×"+fk.toFixed(2):"")+")");
  const won=r.hg>r.ag||r.winPso, lost=r.hg<r.ag&&!r.winPso, ind=spIndOf(sp.ind);
  for(const m of sp.ms){
    if(m.done||m.fail)continue;
    m.st++;
    if(m.t==="win"&&won)m.p++;
    else if(m.t==="cs"&&r.ag===0)m.p++;
    else if(m.t==="goals")m.p+=r.hg;
    else if(m.t==="unb")m.p=lost?0:m.p+1;
    const ok=m.t==="att"?Z.att>=m.n:m.t==="title"?r.titles>0:m.p>=m.n;
    if(ok){
      m.done=true;
      const d=spDur(ind,sp.rank)*(Z.spX2?2:1); Z.spX2=false;   // 社長をもてなしたら、次のミッションの報酬は2倍(→docs/38)
      // 同じ効果が重なったら、残りは長い方・大きさは高い☆の方
      const on=(Z.boost[ind.eff]||0)>0;
      Z.boostRank[ind.eff]=Math.max(on?(Z.boostRank[ind.eff]||1):1,sp.rank); Z.boost[ind.eff]=Math.max(Z.boost[ind.eff]||0,d);
      out.push("📣 ミッション達成「"+missionTxt(m)+"」→ "+spItem(ind,sp.rank)+"("+spEffTxt(ind.eff,sp.rank)+"、"+d+"試合)");
    }else if((m.t==="win"||m.t==="goals")&&m.st>=m.m){ m.fail=true; out.push("ミッション「"+missionTxt(m)+"」は期限切れ"); }
  }
  return pay;
}

/* ---------- 監督ライセンスと監督契約(→docs/10 §10.2 A) ----------
 * 監督ライセンス S.mgr = { name, birth:"YYYY-MM-DD" | null, ani:動物 | null }。初回だけ登録し、**あとから変えられない**(本家と同じ)
 * 監督契約 S.club = { name, short, town, color, emblem:{ shape, field, crest, orn, lay, text, home, away } | null }。初回と新しい任期の始めに決める */
const TOWNS=["ミナト市","ホクト市","アオバ市","カザミ市","セト市","ソラノ市","アカネ市","シラユキ市","ハヤテ市","ミドリ市","コガネ市","ツバサ市"];
/** 監督契約の前の、今までのクラブ(古いセーブ・途中の任期) */
function defaultClub(){ return { name:"アズーロFC", short:"AZR", town:TOWNS[0], color:TEAMS.azr.color, emblem:null }; }
/** 監督ライセンスを登録する。名前は必須、生年月日は任意。登録したら変えられない */
/** 監督名を変える(MANAGER から。→docs/07 §7.9) */
function renameManager(S,name){
  const nm=String(name||"").trim().slice(0,12);
  if(!nm||!S.mgr)return false;
  S.mgr.name=nm; return true;
}
/** 監督のアバターを選ぶ(MGR_ART の番号) */
function setManagerAvatar(S,i){ if(!S.mgr||!(i>=0))return false; S.mgr.av=i|0; return true; }
function registerManager(S,name,birth,av){
  const nm=String(name||"").trim().slice(0,12);
  if(!nm||S.mgr)return false;
  let ani=null;
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birth||"");
  if(m)ani=aniOfDate(+m[1],+m[2],+m[3]);
  S.mgr={ name:nm, birth:m?birth:null, ani, av:av|0 };   // av … 監督のアバター(→docs/14 §14.69)
  return true;
}
/** 監督契約を結ぶ。クラブ名は必須。略称は英字3字(無ければクラブ名から作る) */
function signClub(S,o){
  const name=String(o.name||"").trim().slice(0,10);
  if(!name)return false;
  const short=(String(o.short||"").toUpperCase().replace(/[^A-Z]/g,"")||clubAbbr(name)).slice(0,3).padEnd(3,"X");
  S.club={ name, short, town:TOWNS.includes(o.town)?o.town:TOWNS[0], color:/^#[0-9a-fA-F]{6}$/.test(o.color||"")?o.color:TEAMS.azr.color,
    emblem:o.emblem||null };
  return true;
}
/** 自分のクラブ(試合以外の画面で使う)。監督契約の前はアズーロFC */
const myTeam=S=>Object.assign({},TEAMS.azr,S&&S.club?{ name:S.club.name, short:S.club.short, color:S.club.color }:{});

/* ---------- 監督能力(→docs/10 §10.2 C) ----------
 * S.mab = { set:[セットした能力の id(最大3)], xp:{ id: 使った試合数 } }。監督のデータなので任期をまたいで残る */
function mabRankRaw(S,k){ const t=TUNING.mab.rankAt, x=(S.mab&&S.mab.xp[k])||0; let r=0; while(r+1<t.length&&x>=t[r+1])r++; return r; }
/** チームスタイルのランクの上限は監督ランク(年俸)で決まる(→docs/58 §58.8 C7)。熟練度は上限を超えても積み、年俸が上がると一気に上がる */
const mabCap=S=>{ const c=TUNING.mab.capByRank; return c[Math.min(c.length,Math.max(1,facLevel(S.pay!=null?S.pay:TUNING.term.pay0)))-1]; };
function mabRank(S,k){ return Math.min(mabRankRaw(S,k),mabCap(S)); }
const mabVal=(S,k)=>TUNING.mab.base[k]*TUNING.mab.rankK[mabRank(S,k)];
/** 試合に渡す効き目 { id: 値 } */
function mabOf(S){ const o={}; for(const k of (S.mab&&S.mab.set)||[])if(TUNING.mab.base[k]!=null)o[k]=mabVal(S,k); return o; }
/** セットを入れ替える(最大 max まで。もう一度押すと外す) */
function toggleMab(S,k){
  const set=S.mab.set, i=set.indexOf(k);
  if(i>=0){ set.splice(i,1); return true; }
  if(!MAB.some(x=>x.id===k)||set.length>=TUNING.mab.max)return false;
  set.push(k); return true;
}

/* ---------- クラブオファー(→docs/16) ----------
 * 任期の始め(1任期目も)に3つのクラブからオファーが届き、1つを選ぶ。名前は「地域 × 部 × 規模」のくくり(偽名)。
 * 選んだクラブで、リーグの格・ファン・資金・スタジアム・施設・成長グラフの初めと、期待される獲得賞金が決まる。
 * 選んだあとは、今までどおり監督契約でクラブ名・エンブレムを決める。
 * S.coffers = [オファー] | null、S.cprof = 選んだオファー | null(古いセーブは { legacy:true })
 * オファー = { name, region, size, div, rare, lv:クラブの格, expLv:期待の格, grade, fans, money, stad, fac:{...}, graph:{...}, target:賞金の期待値, misP:指令の率 } */
const OF_REGIONS=[
  { id:"eu", name:"欧州",   fac:"stad",   ax:"O" }, { id:"sa", name:"南米",   fac:"train",  ax:"R" },
  { id:"na", name:"北中米", fac:"med",    ax:"P" }, { id:"as", name:"アジア", fac:"lounge", ax:"S" },
  { id:"af", name:"アフリカ", fac:"tact", ax:"C" } ];
// 地域ごとの国(所属するリーグ。→docs/16 §16.5)。リーグの名前は国名で(実在のリーグ名は使わない)
const OF_COUNTRIES={ eu:["イングランド","スペイン","イタリア","ドイツ","フランス","オランダ","ポルトガル"],
  sa:["ブラジル","アルゼンチン","ウルグアイ","コロンビア"], na:["アメリカ","メキシコ","カナダ"],
  as:["日本","韓国","サウジアラビア","オーストラリア"], af:["エジプト","モロッコ","ナイジェリア","南アフリカ"] };
/** クラブの国(オファーで決まる。前のセーブで無ければ地域と名前から決める) */
function countryOf(cp){
  if(!cp||cp.legacy)return null;
  if(cp.country)return cp.country;
  const L=OF_COUNTRIES[cp.region]; return L?L[hashStr(String(cp.name))%L.length]:null;
}
const leagueOf=cp=>{ const c=countryOf(cp); return c?c+"・リーグ":null; };
const OF_SIZES=[
  { id:"weak", name:"弱小", lv:1, div:[2,3] }, { id:"mid", name:"中堅", lv:2, div:[1,2,3] },
  { id:"big",  name:"ビッグ", lv:3, div:[1,2] }, { id:"mega", name:"メガ", lv:4, div:[1] } ];
const OF_RARES=[
  { id:"galaxy", name:"銀河系軍団",       desc:"すべてがメガのさらに上" },
  { id:"oil",    name:"オイルマネークラブ", desc:"初めから資金がとても多い" },
  { id:"rising", name:"新興クラブ",       desc:"1部リーグ級だが、期待される成績は低い" },
  { id:"noble",  name:"名門クラブ",       desc:"ファンがとても多い" },
  { id:"trad",   name:"伝統的クラブ",     desc:"2〜3部リーグ級だが、期待される成績は高い" } ];
const OF_FAC_NAME={ stad:"スタジアム", train:"練習場", tact:"戦術室", lounge:"ラウンジ", med:"メディカル" };
const divBonus=div=>3-div;                      // 1部 +2・2部 +1・3部 0
/** 監督の格(1〜6)。前の任期の称号の格と、監督ランク(累計の年俸)から。1任期目は 1 */
function mgrLv(S){
  const last=S.career.length?titleOf(S.career[S.career.length-1].title):null;
  return clamp(1+Math.max(0,(last?last.grade:1)-1)+((S.fac||1)-1),1,6);
}
/** 格 lv のクラブを1つ作る(規模と部の組み合わせから。地域は reg) */
function mkOffer(S,rng,lv,reg,rare){
  const O=TUNING.offer, R=OF_REGIONS.find(r=>r.id===reg);
  const pick=a=>a[Math.floor(rng()*a.length)], rnd=(a,b)=>a+(b-a)*rng();
  let size, div;
  if(rare==="galaxy"){ size=OF_SIZES[3]; div=1; }
  else if(rare==="rising"){ size=OF_SIZES[1]; div=1; }
  else if(rare==="trad"){ size=OF_SIZES[1]; div=pick([2,3]); }
  else{
    const combo=[]; for(const z of OF_SIZES)for(const d of z.div)if(z.lv+divBonus(d)===lv)combo.push([z,d]);
    const c=combo.length?pick(combo):[OF_SIZES[0],3]; size=c[0]; div=c[1];
  }
  const Z=O.size[size.id], dk=O.divK[div-1], bon=divBonus(div);
  const o={ region:reg, size:size.id, div, rare:rare||null, lv:size.lv+bon, grade:4-div,
    fans:Math.round(rnd(Z.fans[0],Z.fans[1])*dk/100)*100, money:Math.round(rnd(Z.money[0],Z.money[1])*dk),
    stad:Z.stad, fac:{ train:Z.fac, tact:Z.fac, lounge:Z.fac, med:Z.fac }, graph:{} };
  // 地域の特色: その施設(欧州はスタジアム)が、部に応じて育っている
  if(R.fac==="stad")o.stad+=bon; else o.fac[R.fac]+=bon;
  // 成長グラフの初め: 規模の幅 + 地域(伝統的クラブは DEF)の得意な軸。対の器に収め、MAX には届かせない
  const lean=rare==="trad"?"D":R.ax, G=TUNING.grow.graph;
  for(const a of ["O","D","R","C","S","P"])o.graph[a]=Math.round(rnd(Z.graph[0],Z.graph[1]));
  if(rare==="galaxy")for(const a in o.graph)o.graph[a]+=10;
  o.graph[lean]+=O.lean;
  for(const a of Object.keys(o.graph)){ const b=AXIS_PAIR[a]; o.graph[a]=Math.min(G.max-10,o.graph[a]);
    const over=o.graph[a]+o.graph[b]-G.cap; if(over>0)o.graph[a===lean?b:a]-=over; }
  // レアクラブの特色
  if(rare==="galaxy"){ o.lv=7; o.fans=Math.round(o.fans*1.4/100)*100; o.money=Math.round(o.money*1.4); o.stad+=1; for(const k in o.fac)o.fac[k]+=1; }
  if(rare==="oil")o.money=Math.round(o.money*3+O.oilMoney);
  if(rare==="noble")o.fans=Math.round(o.fans*2/100)*100;
  o.stad=clamp(o.stad,1,TUNING.biz.stad.length); for(const k in o.fac)o.fac[k]=clamp(o.fac[k],0,TUNING.biz.facCost.length);
  o.expLv=clamp(o.lv+(rare==="rising"?-2:rare==="trad"?2:0),1,7);
  o.target=O.target[o.expLv-1];
  o.misP=O.misP[o.expLv-1];
  // 所属するリーグ(国)。乱数の並びを変えないよう、たねと地域と格から決める(→docs/16 §16.5)
  const CL0=OF_COUNTRIES[reg]; o.country=CL0[hashStr((S?S.seed:0)+":"+(S?S.term:0)+":"+reg+":"+lv+":"+(rare||""))%CL0.length];
  o.name=o.country+"の"+(rare?OF_RARES.find(x=>x.id===rare).name:divName(4-div)+" の"+OF_SIZES.find(z=>z.id===size.id).name+"クラブ");
  return o;
}
/** 3つのオファーを作る(同じ任期なら毎回同じ)。だいたい監督の格に見合い、ときどき上下する。地域は重ねない。まれにレアクラブ */
function makeOffers(S){
  const O=TUNING.offer, rng=mulberry32((S.seed^hashStr("offer:"+S.term))>>>0), base=mgrLv(S);
  const regs=OF_REGIONS.map(r=>r.id), pickR=[];
  while(pickR.length<3){ const r=regs[Math.floor(rng()*regs.length)]; if(!pickR.includes(r))pickR.push(r); }
  const rareP=Math.min(O.rareMax,O.rareP+(S.pay||0)*O.rareSal);   // 今の年俸で(→docs/28 §28.4)
  const rareAt=rng()<rareP?Math.floor(rng()*3):-1;
  return pickR.map((reg,i)=>{
    const r=rng(), d=r<O.spread[0]?0:r<O.spread[0]+O.spread[1]?1:2, lv=clamp(base+(d?(rng()<0.5?-d:d):0),1,6);
    const rare=i===rareAt?OF_RARES[Math.floor(rng()*OF_RARES.length)].id:null;
    return mkOffer(S,rng,lv,reg,rare);
  });
}
/** 届いたオファー(無ければ作る) */
function offersOf(S){ if(!S.coffers&&!S.cprof)S.coffers=makeOffers(S); return S.coffers||[]; }
/** オファーを選ぶ。リーグの格・ファン・資金・スタジアム・施設・成長グラフをそのクラブの状態にする */
function pickOffer(S,W,i){
  const o=offersOf(S)[i]; if(!o||S.cprof)return false;
  S.cprof=o; S.coffers=null;
  S.grade=o.grade; S.league=newLeague(S,W); S.cups=newCups();
  S.money=o.money; S.money0=o.money;
  if(S.biz){ S.biz.fans=o.fans; S.biz.stad=o.stad; S.biz.fac=Object.assign({},o.fac); S.biz.sp=null; spRenew(S); }
  if(S.awBonus){ S.money=Math.round((S.money+S.awBonus.money)*100)/100; if(S.biz)S.biz.fans+=S.awBonus.fans; S.awBonus=null; }   // 前の任期の賞の賞金とファン(→docs/69 A12)
  for(const a in o.graph)S.g.graph[a]=o.graph[a];
  return true;
}
/* ---- オーナーの指令(→docs/16 §16.3) ----
 * 大会の初戦(カップの1回戦・リーグの第1節)が終わったとき、期待の格で決まる率で「◯◯で優勝しろ」「リーグで N 位以内に入れ」。
 * S.mis = { kind:"cup"|"lg", comp, n, cyc, st:"on", text }。達成・失敗は任期の評価に入る(pt。S.ts.misLog に残す。→docs/28) */
function misText(m){ return m.kind==="lg"?"リーグで "+m.n+"位以内に入れ":COMPS[m.comp].name+"で優勝しろ"; }
function misEnd(S,ok,out){
  // 指令は任期の終わりに年俸に直接効く(年俸に対する割合。→docs/28 §28.10)
  const m=S.mis, pay=S.pay!=null?S.pay:TUNING.term.pay0, M=TUNING.term.mis, v=Math.round((ok?M.own*misUp(pay):-M.own*misDn(pay))*100);
  (S.ts.misLog||(S.ts.misLog=[])).push({ text:m.text, comp:m.comp, ok, v });
  out.push(ok?"👔 オーナーの指令「"+m.text+"」を達成！ 年俸 +"+v+"%":"👔 オーナーの指令「"+m.text+"」は失敗… 年俸 "+v+"%");
  S.mis=null;
}
function misAfterMatch(S,fx,out){
  const m=S.mis;
  // 進んでいる指令の決着
  if(m){
    if(m.kind==="cup"&&S.cups[m.comp]){ const st=S.cups[m.comp].st; if(st==="won")misEnd(S,true,out); else if(st==="out"||st==="quit")misEnd(S,false,out); }
    else if(m.kind==="lg"&&S.league.done===14)misEnd(S,sortTable(S.league.table).indexOf("me")+1<=m.n,out);
  }
  // 新しい指令: 大会の初戦のあと(勝ち残っているとき)。1つずつ。任期の最後の試合では出さない
  if(S.mis||!S.cprof||S.cprof.legacy||S.played+1>=TUNING.club.termLen)return;
  if(fx.kind!=="league"&&fx.kind!=="cup")return;
  if(SCHED[fx.slot][1]!==0)return;
  { let e=fx.slot; SCHED.forEach((x,i)=>{ if(x[0]===fx.comp)e=i; }); if(S.played+1+e-fx.slot>TUNING.club.termLen)return; }   // 任期のうちに決着しない大会では出さない(→docs/69 A11)
  if(fx.kind==="cup"&&S.cups[fx.comp].st!=="in")return;
  if(mulberry32((S.seed^hashStr("mis:"+S.term+":"+S.played))>>>0)()>=S.cprof.misP)return;
  const lv=S.cprof.expLv, n=lv>=6?1:lv>=4?2:4;
  S.mis=fx.kind==="league"?{ kind:"lg", comp:"LG", n, cyc:S.cyc }:{ kind:"cup", comp:fx.comp, cyc:S.cyc };
  S.mis.text=misText(S.mis);
  out.push("👔 オーナーから指令: 「"+S.mis.text+"」");
}

/* ---------- 日程の見通し(SEASON の日程。→docs/07 §7.16) ----------
 * これからの n 試合の予定を返す(抽選などの副作用は起こさない)。分からないところは opp:null と note で示す。
 * 返り値 [{ no, comp, label, kind:"league"|"cup"|"friendly", opp, home, note, ifWin }] */
function upcoming(S,n){
  const out=[], enter=new Set();
  for(let k=0;k<n;k++){
    const no=0;
    const slot=S.slot+k, wrap=slot>=SCHED.length, sl=slot%SCHED.length, cid=SCHED[sl][0], ix=SCHED[sl][1];
    const comp=COMPS[cid], label=cid==="LG"?"第"+(ix+1)+"節":comp.stages[ix][1];
    if(wrap){ out.push({ no, comp:cid, label, kind:cid==="LG"?"league":"cup", opp:null, home:true, note:"次の周(相手は未定)" }); continue; }
    if(cid==="LG"){
      const p=leagueRound(S.league.clubs,ix).find(x=>x[0]==="me"||x[1]==="me");
      out.push({ no, comp:cid, label, kind:"league", opp:p[0]==="me"?p[1]:p[0], home:p[0]==="me" }); continue;
    }
    const cup=S.cups[cid], type=comp.stages[ix][0];
    if(cup.st==="in"){
      // 前の段を勝ち抜けば(グループの途中と2試合制の第2試合は、勝ち負けにかかわらず戦う)
      const ifWin=k>0&&type!=="grp"&&type!=="leg2"&&ix>0;
      out.push({ no, comp:cid, label, kind:"cup", opp:cup.opp[ix]||null, home:type!=="leg2", ifWin, note:cup.opp[ix]?"":"勝ち上がり次第" }); continue;
    }
    if(cup.st==="wait"&&(ix===0?entryOk(S,cid):enter.has(cid))){ enter.add(cid);   // 出られる大会は、2戦目からも「勝ち進めば」で見せる
      out.push({ no, comp:cid, label, kind:"cup", opp:null, home:type!=="leg2", note:ix===0?"出場可能":"抽選待ち", ifWin:ix>0&&type!=="grp"&&type!=="leg2" }); continue; }
    if(cup.st==="wait"&&ix===0&&!wrap){ out.push({ no, comp:"FR", label:"", kind:"friendly", opp:null, home:true, note:"開催予定："+compNm(cid), cup:cid }); continue; }
    out.push({ no, comp:"FR", label:"", kind:"friendly", opp:null, home:true, slot:cid,
      note:cup.st==="wait"?compNm(cid)+"は条件待ち":cup.st==="in"?"":compNm(cid)+(cup.st==="won"?"は優勝済み":cup.st==="quit"?"は棄権":"は敗退")+"の枠" });
  }
  // 試合番号は、リーグと出場するカップにだけ振る(飛ばせる枠は試合を使わないかもしれない。→docs/22)。任期の終わりを越える分は出さない
  let c=S.played; const res=[];
  for(const r of out){ if(r.kind==="friendly"){ r.no="・"; r.note=r.note||"休んで節を進められる"; } else{ if(++c>TUNING.club.termLen)break; r.no=c; } res.push(r); }
  return res;
}
