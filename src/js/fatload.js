/**
 * 任期を通してたまる疲れ(→docs/72)。DOM に触らない。
 * S.g.pl[id].load(0〜max)。試合に出るとたまり、出なかった試合・休憩・空いた枠を休む・相談で抜ける。
 * 効くのは試合の外(やる気・ケガ・タグ)。試合のスタミナは今の fat(試合の日の疲れ)のまま。
 * 相手は試合の日の疲れの基準(oppFat0)を持ち、過密日程のあいだはときどき主力を休ませる。
 */
/** たまる疲れの段 0〜3 */
function loadLv(g){ const t=TUNING.load.lv, v=(g&&g.load)||0; let i=0; while(i<t.length&&v>=t[i])i++; return i; }
/** 効き目の段。疲れのタグが付いているあいだは、その段(段2・3)のまま(→docs/72 §72.4) */
const loadEff=g=>Math.max(loadLv(g),g&&g.lt?g.lt+1:0);
/** 全員(または1人)のたまる疲れを抜く。v は負の数 */
function loadAdd(g,v){ if(g)g.load=clamp((g.load||0)+v,0,TUNING.load.max); }
const loadRestAll=(S,v)=>{ for(const id in ((S.g&&S.g.pl)||{}))loadAdd(S.g.pl[id],v); };
/** たまる量の倍率: メディカル・飲料のスポンサー・鉄人・ベテラン */
function loadK(S,id){
  const K=TUNING.load;
  let k=(typeof medFat==="function"?medFat(S):1)*((typeof spBoost==="function"&&spBoost(S,"noFat"))||1);
  if(pHas(S,id,"veteran"))k*=K.tagK.veteran; else if(pHas(S,id,"iron"))k*=K.tagK.iron;
  return k;
}
/** 試合のあと(afterMatchGrowth のやる気の前)。先発 +start、途中から +sub、出なかった −bench */
function loadAfterMatch(S,res,played){
  const K=TUNING.load, st=res.starters||[];
  for(const id in S.g.pl){ const g=S.g.pl[id];
    if(st.includes(id))loadAdd(g,K.start*loadK(S,id));
    else if(played.includes(id))loadAdd(g,K.sub*loadK(S,id));
    else loadAdd(g,-K.bench); }
}
/** やる気が下がる率(段ごと)。出た選手の試合のあとに足す */
function loadMotDown(S,id,rng){
  const g=S.g.pl[id], p=TUNING.load.motP[loadEff(g)]||0;
  if(p>0&&g.mot>1&&rng()<p){ g.mot--; return true; }
  return false;
}
/** ケガの倍率(段ごと) */
const loadInjK=g=>TUNING.load.injK[loadEff(g)]||1;
/** 相手: 試合の日の疲れの基準と、過密日程のローテーション。oppDefOf の最後(→docs/72 §72.3・§72.5) */
function oppLoadDef(S,fx,d){
  if(!S||!fx||!d||!d.xi)return d;
  const K=TUNING.load, f0=K.oppFat0;
  d.xi=d.xi.map(x=>Object.assign({},x,{ card:Object.assign({},x.card,{ fat0:Math.max(x.card.fat0||0,f0) }) }));
  if(oppRotates(S,fx)&&d.bench&&d.bench.length){
    const val=x=>typeof cardTotal==="function"?cardTotal(x.card):0;
    const top=d.xi.map((x,i)=>[i,x]).filter(([i])=>i>0).sort((a,b)=>val(b[1])-val(a[1]))[0];
    if(top){ const b=d.bench[0]; d.xi[top[0]]=Object.assign({},d.xi[top[0]],{ card:Object.assign({},(b.card||b),{ fat0:f0 }) }); d.rested=top[1].card.id; }
  }
  return d;
}
/** 過密日程のあいだ、相手が主力を休ませるか(試合ごとに決まる) */
function oppRotates(S,fx){
  if(!S.g||!(S.g.tags||[]).some(t=>t.id==="crowded"))return false;
  return mulberry32((S.seed^hashStr("orot:"+S.term+":"+S.played+":"+fx.opp))>>>0)()<TUNING.load.oppRot;
}
