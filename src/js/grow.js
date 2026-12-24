/* =========================================================================
   wcc_f — 育成(DOM非依存)→docs/05 §5.3〜5.6
   1試合ごとに:
     ① チーム練習  メニューを1つ + 強度(軽め / 普通 / ハード)。強いほど伸びるが、疲労がたまる
     ② コミュニケーション  最大3回。個人練習 / ミーティング / ラウンジ / ケア
     ③ 試合  経験がたまり、**試合のあとに**★の上昇・覚醒・連携の変化が起きる
   ★の上がり方
     個人能力 ★0〜5 … 経験がたまると試合後に上がる。★5(覚醒)は兆しのあとフレンドリーマッチの勝利で
     特殊能力 ★0〜5 … ミーティングで経験をため、★突破の3択に成功すると上がる。★5はフレンドリーマッチの勝利で
     連携     0〜3   … 経験がたまると試合後に太くなる。黄金線はラウンジで兆し → フレンドリーマッチの勝利で
   育成の状態は S.g に素の値だけで持つ(そのまま保存できる)。
   ========================================================================= */

const PARAM_AXIS={ off:"O", def:"D", tec:"R", pow:"P", spd:"S", sta:"C" };
const AXIS_PARAM={ O:"off", D:"def", R:"tec", P:"pow", S:"spd", C:"sta" };
const MOT_LABEL=["ケガ","絶不調","不調","好調","絶好調"];
const LINK_LABEL=["線なし","薄線","太線","黄金線"];
// ラウンジで見せる2人の関係(線の段の物語の言い方。→docs/14 §14.88)。信頼 = 黄金線
const REL_LABEL=["無関心","関心","理解","信頼"];
const INT_LABEL=["軽め","普通","ハード"];
const COMM_LABEL={ ind:"個人練習", meet:"ミーティング", lounge:"ラウンジ", talk:"メディカル" };   // 施設の名前にそろえる(→docs/14 §14.93)
/** ラウンジの3択。相性(2=良い / 1=ふつう / 0=悪い)ごとに、いちばん合う手が違う */
const LOUNGE_CHOICE=["連携の練習をさせる","食事に行かせる","競わせる"];
const LOUNGE_HINT=["ふたりは張り合っているようだ","ふたりはまだよそよそしい","ふたりは気が合うようだ"];
const LOUNGE_BEST=[2,0,1];                   // 相性 0/1/2 のときにいちばん合う手
/** ミーティングの3択。選手の性格ごとに、響く言い方が違う */
const MEET_CHOICE=["褒めて伸ばす","厳しく求める","本人に任せる"];
const PERS_LABEL=["褒められて伸びる","負けず嫌い","マイペース","熱血漢","クール","陽気なムードメーカー","職人肌","繊細","野心家","リーダー気質"];   // →docs/40

const persOf=id=>PERS_IDS.indexOf(persIdOf(id));
/** 性格のささやかな効き目(→docs/40)。無ければ 1 */
function persK(id,key){ const v=(TUNING.pers.fx[persIdOf(id)]||{})[key]; return typeof v==="string"?tagFxK(v):1; }
/** 年齢の区切り(0 = 21歳以下 〜 4 = 32歳以上) */
const ageBand=id=>{ const a=CARDS[id].age||26, b=TUNING.grow.age.band; let i=0; while(i<b.length&&a>b[i])i++; return i; };
/**
 * 伸びやすさ = 年齢 × 能力。若いほど・能力が低いほど育ちやすい(→docs/05 §5.4)。
 * 全員が同じ時期に★4へ揃わないのは、これと「選んだ練習」「個人練習で呼んだ回数」の差による
 */
function growK(id,S){
  const G0=TUNING.grow, c=CARDS[id], A=G0.abil, yk=S&&c.age<=21?(tsetOf(S,"youngK")||1):1;   // 生え抜き: 若手が伸びやすい
  const top=STATS.map(k=>c[k]).sort((a,b)=>b-a), best=(top[0]+top[1])/2;
  return G0.age.grow[ageBand(id)]*clamp(1-(best-A.ref)*A.k,A.lo,A.hi)*yk*(c.rc?TUNING.rc.grow:1);   // ルーキーカードは育ちやすい(→docs/43 B)
}
/** やる気の上下の起きやすさ。若いほどむらがある */
const motSwing=id=>TUNING.grow.age.swing[ageBand(id)];
/**
 * 2人の相性(→docs/08 §8.6)。**動物占いの群れ**で決まる。2=良い(試合に出るだけで太線まで)/ 1=ふつう(薄線まで)/ 0=張り合う(ラウンジでしか育たない)。
 * ラウンジの合う手もこれで決まる
 */
const compatOf=(a,b)=>aniCompat(CARDS[a].ani,CARDS[b].ani);
/** 同じ実在クラブか(アズーロFC の初めの16人には付けない。全員に付くと最初から連携が育ちすぎる) */
const sameClub=(a,b)=>{ const x=CARDS[a], y=CARDS[b]; return !!x.team&&x.team===y.team; };
/** 連携が付きやすくなる理由(画面にも出す): 同じ国籍 / 同じクラブ / 同じ動物 */
function linkBonusOf(a,b){
  const x=CARDS[a], y=CARDS[b], out=[];
  if(x.nat&&x.nat===y.nat)out.push("nat");
  if(sameClub(a,b))out.push("club");
  if(x.ani===y.ani)out.push("ani");
  return out;
}
/** 試合で入る連携の経験の倍率(重なる) */
const linkBonusK=(a,b)=>linkBonusOf(a,b).reduce((k,t)=>k*TUNING.grow.link.bonus[t],1);
/** 試合だけで育つ上限。相性で決まり、国籍かクラブが同じなら少なくとも薄線(1) */
function linkCap(a,b){ const c=compatOf(a,b), bo=linkBonusOf(a,b); return Math.max(c,(bo.includes("nat")||bo.includes("club"))?1:0); }
const lkey=(a,b)=>a<b?a+"|"+b:b+"|"+a;

/* ---------- 状態 ---------- */

/** 1人ぶんの育成の初め */
function newPlayerGrowth(){
  return { ie:0, is:0, se:0, ss:0, tr:{}, up:{}, mot:TUNING.grow.mot.start, fat:0, q:false, sq:false, bond:0 };
}
/** 登録選手(ids)ぶんの育成。ids を省くとアズーロFCの初めの16枚 */
function newGrowth(ids){
  const pl={};
  (ids||TEAMS.azr.xi.concat(TEAMS.azr.bench)).forEach(id=>{ pl[id]=newPlayerGrowth(); });
  return { pl, links:{}, graph:{ O:0, D:0, R:0, C:0, S:0, P:0 }, gold:{}, set:0,
    step:"train", cn:0, done:[], opts:null, tags:[], streak:0 };
}
/** 古いセーブの育成に、あとから増えた項目を補う */
function migrateGrowth(g,sq){
  for(const id in g.pl)if(!CARDS[id]||(sq&&!sq.includes(id)))delete g.pl[id];
  if(sq)sq.forEach(id=>{ if(!g.pl[id])g.pl[id]=newPlayerGrowth(); });
  for(const k of Object.keys(g.links))if(!k.split("|").every(id=>g.pl[id]))delete g.links[k];
  for(const id in g.pl)if(g.pl[id].fat==null)g.pl[id].fat=0;
  if(g.cn==null)g.cn=0;
  if(!g.done)g.done=[];
  if(g.step==="ready")g.step="comm";
  // 成長グラフ(→docs/15)。前の戦力グラフ(−2〜+3 の上乗せ)とは目盛りが違うので 0 から
  if(!g.gold){ g.gold={}; for(const a in g.graph)g.graph[a]=0; }
  if(!g.tags){ g.tags=[]; g.streak=0; }        // タグ(→docs/23)
  if(g.golden>0){ if(!g.tags.some(t=>t.id==="golden"))g.tags.push({ id:"golden", n:g.golden }); }
  delete g.golden;                              // 黄金期はタグ「黄金期到来」に寄せた
  return g;
}
const linkOf=(S,a,b)=>S.g.links[lkey(a,b)]||{ lv:0, exp:0, gold:false };
function linkSet(S,a,b){ const k=lkey(a,b); return S.g.links[k]||(S.g.links[k]={ lv:0, exp:0, gold:false }); }

/** 育成を反映したカード。試合にはこれを渡す(元のカードは書き換えない) */
function growCard(S,card){
  const G0=TUNING.grow, g=S.g.pl[card.id], c=Object.assign({},card);
  if(!g)return c;
  for(const k of STATS){
    const base=card[k]+(card[k]<=G0.startKeep?0:G0.startOff);
    c[k]=clamp(base+(g.up[k]||0),1,STAT_MAX);
  }
  c.cond=G0.mot.mul[g.mot];
  c.gs=g.is; c.gm=g.mot;                     // 盤面に出す★とやる気(見た目だけ)
  c.buffK=(1+G0.sp.buff*g.ss)*playerTagK(S,card.id,"kp");   // 戦略家(→docs/23)
  c.injK=pTagOn(S,card.id,"noInj")?0:playerTagK(S,card.id,"inj")*loadInjK(g);   // たまる疲れの段(→docs/72)   // ケガに強い・ケガがち・MVP
  c.ss=g.ss; c.is=g.is;
  c.fat0=g.fat;                              // 練習の疲れを残したまま試合を始める
  return c;
}

/* ---------- カードのキャリア(→docs/51 §51.12) ----------
   S.car = { カード id: { ap 出場, gl 得点, as アシスト, mvp, cs 無失点(DF・GK), tt タイトル } }。コレクションと同じく任期をまたいで残る。
   記録だけで、カードは強くならない(輝きは廃止。→docs/58 §58.9) */
const carOf=(S,id)=>(S.car||{})[id]||null;
/** 試合のあとに通算の記録を積む */
function carAfterMatch(S,res,ag,titles){
  const Z=S.car||(S.car={}), ids=res.played||[];
  const r=id=>Z[id]||(Z[id]={ ap:0, gl:0, as:0, mvp:0, cs:0, tt:0 });
  for(const id of ids){ if(!CARDS[id])continue; const x=r(id); x.ap++; if(typeof pvMilestone==='function')pvMilestone(S,id,x.ap);
    if(ag===0&&(CARDS[id].pos==="DF"||CARDS[id].pos==="GK"))x.cs++;
    if(titles)x.tt+=titles; }
  for(const id in res.goals||{})if(CARDS[id]&&ids.includes(id))r(id).gl+=res.goals[id];
  for(const id in res.assists||{})if(CARDS[id]&&ids.includes(id))r(id).as+=res.assists[id];
  if(res.mvp&&CARDS[res.mvp]&&ids.includes(res.mvp))r(res.mvp).mvp++;
}
/** 連携の線を、試合に渡す形 [a, b, 段] にする */
function growLinks(S){
  return Object.keys(S.g.links).filter(k=>S.g.links[k].lv>0).map(k=>{ const p=k.split("|"); return [p[0],p[1],S.g.links[k].lv]; });
}
/** 疲労の平均(盤面の11人) */
function teamFatigue(S){
  const xi=squadXi(S);
  return xi.reduce((s,id)=>s+(S.g.pl[id]?S.g.pl[id].fat:0),0)/(xi.length||1);
}

/* ---------- ① チーム練習 ---------- */

/** 今回の練習の候補6つ。基本練習が能力ごとに1つずつ。施設が良いほど特殊練習に差し替わる */
function trainOptions(S){
  if(S.g.opts)return S.g.opts;
  const G0=TUNING.grow, rng=mulberry32((S.seed^hashStr("tr:"+S.term+":"+S.played))>>>0);
  S.g.opts=STATS.map(param=>{
    if(rng()<G0.spChance*(S.fac||1)*(tsetOf(S,"spK")||1)){   // 監督ランク(累計の年俸 →term.js)と、セットした称号(レジェンド)
      // 出るのはセットした称号のレア訓練だけ(→docs/26 §26.3)。同じ回に同じ訓練は2つ出さない
      const used=new Set(), pool=titleTrainPool(S);
      return { param, sp:pool.length?pool[Math.floor(rng()*pool.length)]:-1, used };
    }
    return { param, sp:-1 };
  });
  const seen=new Set(); S.g.opts.forEach(o=>{ delete o.used; if(o.sp>=0){ if(seen.has(o.sp))o.sp=-1; else seen.add(o.sp); } });
  return evTrainOpts(S);
}
/** HOME の出来事で決まったレア訓練(1回だけ)を、練習の枠の1つに差し込む(→docs/26 §26.4) */
function evTrainOpts(S){
  const o=S.g.opts, ev=S.g.evTrain;
  if(ev!=null&&!o.some(x=>x.ev)){ const i=o.findIndex(x=>x.sp<0); o[i>=0?i:0]={ param:o[i>=0?i:0].param, sp:ev, ev:true }; }
  return o;
}
/** レア訓練の指示の ★(任期の中だけ。→docs/26 §26.5)。称号の訓練でなければ null */
function htStars(S,sp){
  if(sp<0||!titleTrainPool(S).includes(sp))return null;
  const n=Math.min(TUNING.ht.unlock,(S.g.htc&&S.g.htc[sp])||0);
  return "★".repeat(n)+"☆".repeat(TUNING.ht.unlock-n);
}
/** 基本の練習の名前(能力ごと) */
const TRAIN_NAME={ off:"攻撃練習", def:"守備練習", spd:"速攻練習", tec:"パス練習", pow:"奪取練習", sta:"走行練習" };
function trainLabel(o){ return o.sp>=0?TRAIN_SP[o.sp].name:TRAIN_NAME[o.param]||STAT_LABEL[o.param]+"の練習"; }
/** 練習の中身を、選ぶ前に見せる文にする */
function trainDesc(o){
  const ax=s=>s.split("").map(a=>AXIS_ABBR[a]).join("・");
  if(o.sp<0)return "個人能力 ・ グラフ: "+AXIS_ABBR[PARAM_AXIS[o.param]]+" ↑";
  const t=TRAIN_SP[o.sp], e=t.eff, nm={ ind:"個人", link:"連携", sp:"特殊", set:"セットプレイ" };
  return Object.keys(e).map(k=>nm[k]+"★".repeat(e[k])).join(" ")+" ・ グラフ: "+
    (t.up?ax(t.up)+" ↑":"")+(t.down?" / "+ax(t.down)+" ↓":"");
}
/* ---------- チームの成長グラフ(→docs/15) ----------
 * 6軸 0〜100。対角の2軸(AXIS_PAIR)は合計が器(graphCap)を超えない。伸ばして超えたぶんは対角が下がる。
 * 100 は MAX。MAX の軸をさらに伸ばす練習で、breakP の率で限界突破 → 金色(固定)。金色の対角は「器 − 100」まで。
 * 金色が3つ(各対に1つ)そろうと黄金期: golden 試合のあいだ全員が絶好調 */
const graphCap=S=>{ const R=TUNING.grow.graph; return R.cap+(S.biz?R.capFac[S.biz.fac.tact||0]||0:0); };
const graphGoldN=S=>Object.keys(S.g.gold).filter(a=>S.g.gold[a]).length;
/** 成長グラフに足す。返すのは実際に動いた量。伸ばす練習で軸が下がることはなく、対角が削られるのは伸びたぶんまで(反作用。→docs/15) */
function graphAdd(S,a,v){
  const R=TUNING.grow.graph, g=S.g.graph, gold=S.g.gold, b=AXIS_PAIR[a], cap=graphCap(S);
  if(gold[a]||!v)return 0;
  if(v<0){ const o=g[a]; g[a]=Math.max(0,g[a]+v); return g[a]-o; }
  const o=g[a]; g[a]=Math.max(o,Math.min(gold[b]?cap-R.max:R.max,g[a]+v));
  const gain=g[a]-o, over=Math.min(gain,g[a]+g[b]-cap);
  if(over>0&&!gold[b])g[b]=Math.max(0,g[b]-over);
  return gain;
}
/** 練習で伸ばした軸のうち、練習の前から MAX だったものが限界突破するか見る。3つそろえば黄金期 */
function graphBreak(S,axes,out){
  const R=TUNING.grow.graph, rng=mulberry32((S.seed^hashStr("gb:"+S.term+":"+S.played))>>>0);
  for(const a of axes){
    if(S.g.gold[a]||S.g.gold[AXIS_PAIR[a]]||rng()>=R.breakP)continue;
    S.g.gold[a]=true; S.g.graph[a]=R.max;
    out.push("🌟 成長グラフの "+AXIS_ABBR[a]+" が限界突破！ 金色に輝いた(もう下がらない)");
    if(graphGoldN(S)>=3&&S.g.goldenAt==null){
      // 黄金期はタグ「黄金期到来」(→docs/23)。付いた時点で全員が絶好調、期限はタグの仕組みで減る
      S.g.goldenAt=S.played;
      out.push("👑 黄金期が到来！ 成長グラフが黄金に。"+R.golden+"試合のあいだ全員が絶好調");
      addTeamTag(S,"golden",out,true);
      // クラブの称号(→docs/23 §23.3): 金色の3軸の組み合わせで1つ。任期の終わりまで
      const ct=clubTitleOf(S.g.gold); addTeamTag(S,ct,out,true);
      out.push("🏷 クラブの称号「"+TAGS[ct].name+"」");   // 効き目はタグを押して見る(→docs/14 §14.182)
    }
  }
}
/** 個人能力の覚醒の兆しを見る(試合のあと・個人練習のあと)。★1〜4 は個人練習の3択で上がる(→docs/14 §14.201) */
function checkInd(S,id,out){
  const I=TUNING.grow.ind, g=S.g.pl[id], card=CARDS[id];
  if(g.is===4&&!g.q&&g.ie>=I.awake){ g.q=true; out.push(nameOf(card)+" に覚醒の兆し(フレンドリーマッチで勝てば覚醒)"); newsOf("q",[id],out); }
}
function checkSp(S,id,out){
  const P=TUNING.grow.sp, g=S.g.pl[id];
  if(g.ss===4&&!g.sq&&g.se>=P.awake){ g.sq=true; out.push(nameOf(CARDS[id])+" の特殊能力が極まりそうだ(フレンドリーマッチで勝てば ★5)"); }
}
/** ミーティングで★突破の3択が出る状態か */
const spReady=(S,id)=>{ const g=S.g.pl[id]; return g.ss<4&&g.se>=TUNING.grow.sp.need[g.ss]; };
/** 個人練習で★突破の3択が出る状態か(→docs/14 §14.201) */
const indReady=(S,id)=>{ const g=S.g.pl[id]; return !!g&&g.is<4&&g.ie>=TUNING.grow.ind.need[g.is]; };
/** 得意な能力(カード + 育成の上乗せがいちばん高く、まだ上限でないもの)。個人練習の3択の正解 */
function indBest(S,id){ const g=S.g.pl[id]; return bestStat(CARDS[id],g?g.up:{}); }
/** 得意な能力(カード + 上乗せがいちばん高く、まだ上限でないもの)。相手クラブの育成でも使う(→docs/31) */
function bestStat(c,up){
  const v=k=>c[k]+((up&&up[k])||0), room=STATS.filter(k=>v(k)<STAT_MAX);
  return (room.length?room:STATS).slice().sort((a,b)=>v(b)-v(a))[0];
}
/** 個人練習の★突破の3択の練習メニュー(能力ごとに2通り) */
const IND_MENU={ off:["シュート練習で決定力を磨く","ゴール前の動き出しを繰り返す"], def:["1対1の守備を叩き込む","守備の位置取りを見直す"],
  tec:["ボールタッチを磨く","パスの精度を上げる"], pow:["当たり負けしない体を作る","空中戦の競り合いを鍛える"],
  spd:["スプリントで走力を上げる","初速と切り返しを磨く"], sta:["走り込みで体力を付ける","90分走りきれる体を作る"] };
/** ★突破の話のときの選手の言葉: 得意な能力をほのめかす(3択の手がかり) */
const IND_VOICE={ off:["点を取る形を、もっと突き詰めたいんです。","ゴール前で、もう一段怖い選手になりたい。"], def:["守備で、誰にも抜かれない自信をつけたいんです。","相手のエースを完全に止めたい。"],
  tec:["ボールを持ったときの精度、まだ上げられる気がします。","足元の技術、もっと磨けると思うんです。"], pow:["競り合いで、もう絶対に負けたくないんです。","体の強さを、自分の武器にしたい。"],
  spd:["スピードなら、まだ伸ばせる気がします。","一歩目の速さで、相手を置き去りにしたい。"], sta:["最後まで走りきれる体が欲しいんです。","90分、誰よりも走れる選手になりたい。"] };
/** ★突破の3択: [{ k:能力, t:メニュー }]。正解(得意な能力)と、ほかの能力から2つ。並びと言い方は試合と選手ごとに変わる */
function indOpts(S,id){
  const h=hashStr("iq:"+S.term+":"+S.played+":"+id), best=indBest(S,id), c=CARDS[id], g=S.g.pl[id];
  const rest=STATS.filter(k=>k!==best&&c[k]+((g&&g.up[k])||0)<STAT_MAX);
  const pool=rest.length>=2?rest:STATS.filter(k=>k!==best);
  const a=pool[h%pool.length], others=pool.filter(k=>k!==a), b=others[(h>>>3)%others.length];
  const ord=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]][(h>>>6)%6], ks=[best,a,b];
  return ord.map(i=>({ k:ks[i], t:IND_MENU[ks[i]][(h>>>(9+i))&1] }));
}
/** 連携の経験を足す。**段は試合のあとに上がる**(settleLinks)。cap は相性で決まる上限 */
function linkExp(S,a,b,v,cap){
  const l=linkSet(S,a,b);
  l.cap=Math.max(l.cap||0,cap);
  if(l.lv<Math.min(l.cap,2))l.exp+=v*facK(S,"lounge")*mtK(S,"link")*playerTagK(S,a,"link")*playerTagK(S,b,"link");
}
/** 試合のあと、たまった経験で連携の段を上げる(黄金線=3 はここでは上がらない) */
function settleLinks(S,out){
  const L=TUNING.grow.link; let thin=0;
  for(const k in S.g.links){
    const l=S.g.links[k], p=k.split("|"), cap=Math.min(l.cap||0,2);
    while(l.lv<cap&&l.exp>=L.need[l.lv]){
      l.exp-=L.need[l.lv]; l.lv++;
      if(l.lv===1){ thin++; continue; }       // 薄線はまとめて1行にする(知らせが埋もれないように)
      out.push(nameOf(CARDS[p[0]])+" と "+nameOf(CARDS[p[1]])+" の連携が"+LINK_LABEL[l.lv]+"に");
      newsOf("link",[p[0],p[1]],out);
    }
  }
  if(thin)out.push("新しい連携(薄線)が "+thin+" 組できた");
}
/** いま盤面に並べている11人(前の試合の最後の配置。無ければクラブの既定) */
function squadXi(S){
  return (S.sq||startSquad()).slice(0,11);
}
/**
 * チーム練習を1つ行う。intensity: 0=軽め / 1=普通 / 2=ハード。
 * 強いほど経験とグラフの伸びが大きく、**全員の疲労がたまる**(試合を消耗した状態で始める)。
 */
function doTraining(S,i,intensity){
  const G0=TUNING.grow, I=G0.ind, R=G0.graph, N=G0.int, o=trainOptions(S)[i], out=[];
  if(S.g.step!=="train"||!o)return out;
  const lv=intensity==null?1:clamp(intensity,0,2), k=N.k[lv]*(o.ev?G0.evTrainK:1);   // イベントのレア訓練は1回きりなので育ちが強い(→docs/26 §26.4)
  if(o.ev)S.g.evTrain=null;
  const ids=Object.keys(S.g.pl);
  const gk=facK(S,"tact"), maxed=Object.keys(S.g.graph).filter(a=>S.g.graph[a]>=R.max-1e-9&&!S.g.gold[a]);   // 練習の前から MAX の軸(戦術室で伸びやすい)
  let ups=[];
  if(o.sp<0){
    for(const id of ids){
      const g=S.g.pl[id], top=STATS.slice().sort((a,b)=>CARDS[id][b]-CARDS[id][a]).slice(0,2);
      g.ie+=(I.train+(top.includes(o.param)?I.trainFit:0))*k*growK(id,S)*facK(S,"train")*tagK(S,"exp")*playerTagK(S,id,"exp");
      g.tr[o.param]=(g.tr[o.param]||0)+1;
    }
    graphAdd(S,PARAM_AXIS[o.param],R.basic*k*gk); ups=[PARAM_AXIS[o.param]];
  }else{
    const t=TRAIN_SP[o.sp], e=t.eff, all=t.up.length===6;
    for(const id of ids){
      const g=S.g.pl[id];
      g.ie+=(I.spTrain+(e.ind||0))*k*growK(id,S)*facK(S,"train")*tagK(S,"exp")*playerTagK(S,id,"exp");
      g.tr[o.param]=(g.tr[o.param]||0)+1;
      // 練習で入る特殊能力の経験は、★突破の話(！)の手前で止める。話はミーティングで経験を足して出す(印が増えすぎないように)
      if(e.sp){ const add=e.sp*G0.sp.train*k*facK(S,"tact")*mtK(S,"sp"); g.se=g.ss<4&&g.se<G0.sp.need[g.ss]?Math.min(g.se+add,G0.sp.need[g.ss]-1):g.se+add; }
    }
    if(e.link){
      const xi=squadXi(S);
      for(let a=0;a<xi.length;a++)for(let b=a+1;b<xi.length;b++)
        linkExp(S,xi[a],xi[b],e.link*k*linkBonusK(xi[a],xi[b]),linkCap(xi[a],xi[b]));
    }
    if(e.set)S.g.set=Math.min(G0.set.max,S.g.set+G0.set.per*e.set*k*(tsetOf(S,"setK")||1)*mtK(S,"set"));
    // 上げてから下げる。下がるのは伸びたぶんの反作用なので、伸びた割合だけ(MAX でもう伸びなければ下がらない)
    const want=t.up.length*(all?R.upAll:R.up)*k*gk, got=[...t.up].reduce((s,a)=>s+graphAdd(S,a,(all?R.upAll:R.up)*k*gk),0);
    const ratio=want>0?Math.max(0,Math.min(1,got/want)):0;
    for(const a of t.down)graphAdd(S,a,-R.down*k*ratio);
    ups=[...t.up];
    // ハーフタイムの指示を身につける(称号のレア訓練を unlock 回。任期の中だけ。→docs/26 §26.5)
    if(!o.ev&&titleTrainPool(S).includes(o.sp)){ const c=S.g.htc||(S.g.htc={}), n=c[o.sp]=(c[o.sp]||0)+1;
      if(n===TUNING.ht.unlock)out.push("📋 ハーフタイムの指示「"+htName(TRAIN_SP[o.sp].name)+"」を身につけた(TACTICS で登録できる。この任期の中だけ)");
      else if(n<TUNING.ht.unlock)out.push("📋 「"+htName(TRAIN_SP[o.sp].name)+"」 "+htStars(S,o.sp)); }
  }
  for(const id of ids){
    const g=S.g.pl[id];
    g.fat=Math.min(N.fatMax,g.fat+N.fat[lv]);
    checkSp(S,id,out);
  }
  graphBreak(S,ups.filter(a=>maxed.includes(a)),out);
  if(N.fat[lv]>0)out.push("疲労 +"+Math.round(N.fat[lv]*100)+"%(試合はそのぶん消耗した状態で始まる)");
  S.g.step="comm"; S.g.cn=0; S.g.done=[]; S.g.scouted=false; S.g.repRead=false;
  return out;
}

/**
 * 休憩。チーム練習の代わりに1手使う。経験は入らないが、疲労が大きく抜け、調子の落ちた選手が戻る
 */
function doRest(S){
  const G0=TUNING.grow, out=[];
  if(S.g.step!=="train")return out;
  S.g.evTrain=null;                             // イベントのレア訓練は、休んだら消える(1回だけ)
  const rng=mulberry32((S.seed^hashStr("rest:"+S.term+":"+S.played))>>>0);
  let up=0;
  for(const id in S.g.pl){
    const g=S.g.pl[id];
    g.fat*=G0.rest.keep; loadAdd(g,-TUNING.load.rest);
    if(g.mot<G0.mot.start&&g.mot>=1&&rng()<G0.rest.motUp){ g.mot++; up++; }
  }
  out.push("休養: 疲労が抜けた"+(up?"("+up+"人の調子が戻った)":""));
  S.g.step="comm"; S.g.cn=0; S.g.done=[]; S.g.scouted=false; S.g.repRead=false;
  return out;
}

/* ---------- 進み具合(見える化) ---------- */

/** 個人能力の次の★までの進み(0〜1)。★4なら覚醒の兆しまで */
function indProgress(g){
  const I=TUNING.grow.ind;
  if(g.is>=5||g.q)return 1;
  return Math.min(1,g.ie/(g.is<4?I.need[g.is]:I.awake));
}
function spProgress(g){
  const P=TUNING.grow.sp;
  if(g.ss>=5||g.sq)return 1;
  return Math.min(1,g.se/(g.ss<4?P.need[g.ss]:P.awake));
}
/** 2人の連携の次の段までの進み(0〜1)。太線なら黄金線の兆しが出ているか */
function linkProgress(S,a,b){
  const L=TUNING.grow.link, l=linkOf(S,a,b);
  if(l.lv>=2)return l.gold?1:0;
  return Math.min(1,l.exp/L.need[l.lv]);
}
/** 信頼度(絆)の段 0〜3 */
const trustLv=g=>{ const t=TUNING.grow.trust; let i=0; while(i<t.length&&(g.bond||0)>=t[i])i++; return i; };
const TRUST_LABEL=["まだ遠い","打ち解けてきた","信頼している","心酔している"];

/* ---------- 選手の言葉(→docs/05 §5.3) ----------
 * 疲労・調子・成長・信頼度・出番から、いま一番言いたいことを1つ選ぶ。
 * 同じ試合の同じ選手なら毎回同じ言葉(たねで選ぶ)。 */
const VOICE={
  ready:  ["監督、少しお話ししたいことがあります。","自分の型がつかめそうなんです。聞いてもらえますか。"],
  awake:  ["体が軽い。次の試合で何かが起きそうです。","今なら何でもできる気がします。フレンドリーマッチで試させてください。"],
  near:   ["もう少しで何かつかめそうです。","練習の手応えが変わってきました。"],
  tired:  ["脚が重いです……少し休みたい。","正直、疲れがたまっています。"],
  low:    ["最近うまくいかなくて……。","自信をなくしかけています。"],
  bench:  ["そろそろ試合に出たいです。","ベンチから見ているだけなのはつらいです。"],
  high:   ["今日は調子がいいです！","絶好調です。任せてください！"],
  young:  ["もっと上手くなりたいです！","先輩たちに追いつきたいです。"],
  vet:    ["若い連中の手本にならないとな。","経験なら負けませんよ。"],
  trust:  ["監督の言うことなら信じてやります。","監督のためなら走れます。"],
  new:    ["よろしくお願いします。","まだ監督のことがよく分からなくて……。"],
  plain:  ["はい、なんでしょう。","次の試合も頑張ります。"]
};
function voiceOf(S,id,kind){
  const g=S.g.pl[id], c=CARDS[id], G0=TUNING.grow;
  if(!g)return "";
  // 個人練習の★突破の話: 得意な能力をほのめかす(→docs/14 §14.201)
  if(kind==="ind"&&indReady(S,id)){ const L=IND_VOICE[indBest(S,id)]; return L[hashStr("vi:"+S.term+":"+S.played+":"+id)%L.length]; }
  // 性格で話し方が変わる。成長期・反抗期などのタグの影響も言葉に出す(→docs/14 §14.108)
  const ck=playerTagK(S,id,"comm"), ek=playerTagK(S,id,"exp");
  const k=(kind!=="ind"&&spReady(S,id))?"ready":(g.q||g.sq)?"awake":g.mot<=1?"low":loadLv(g)>=1?"tired"
    :ck<1?"rebel":(ck>1||ek>1)?"grow"
    :(g.bench||0)>=G0.mot.benchGrace?"bench":(indProgress(g)>=0.8&&g.is<5)?"near":g.mot>=4?"high"
    :c.age<=21?"young":c.age>=31?"vet":"plain";   // 信頼の深さは trustSay で添える(→docs/14 §14.109)
  if(k!=="ready"&&k!=="awake"&&typeof VOICE_SCENE!=="undefined"){ const sc=voiceScene(S,id);   // 試合の出来事とタグの場面(→docs/39 A)
    if(sc){ const L=VOICE_SCENE[sc][persOf(id)]||VOICE_SCENE[sc][0], q=sc==="buddy"?voiceBuddy(S,id):null;
      return L[hashStr("vs:"+S.term+":"+S.played+":"+id)%L.length].split("{q}").join(q?nameOf(CARDS[q]):""); } }
  const list=(VOICE_P[persOf(id)]||{})[k]||VOICE[k]||VOICE.plain, r=hashStr("v:"+S.term+":"+S.played+":"+id)%list.length;
  return list[r];
}
/** 連携の深い仲間(信頼の線)。いなければ null */
const voiceBuddy=(S,id)=>(S.sq||[]).find(x=>x!==id&&S.g.pl[x]&&(S.g.links[lkey(id,x)]||{}).lv>=3)||null;
/**
 * 話しかけの場面(→docs/39 A)。いちばん最近・いちばん大きいことから: ケガ明け > 悩み(迷い・騒動・ゴシップ)> ゾーン > 得点の上の段 > 不発 > 疲れ >
 * 前の試合の MVP > 得点 > ミス > 大一番の前 > スター・受賞者 > 新加入 > 連携の深い仲間
 */
function voiceScene(S,id){
  const g=S.g.pl[id], L=S.lastPl||{}, has=t=>pHas(S,id,t); if(!g)return null;
  if(g.mot>0&&g.healAt!=null&&S.played-g.healAt<=2)return "back";
  if(has("doubt")||has("turmoil")||has("gossip"))return "troubled";
  if(has("zone"))return "zone";
  if(has("sniff")||has("machine"))return "hotshot";
  if(has("dud")||has("dud2"))return "dud";
  if(has("tire1")||has("tire2"))return "tired2";
  if(L.mvp===id)return "mvp";
  if(L.goals&&L.goals[id]>0)return "scored";
  if(L.rate&&L.rate[id]!=null&&L.rate[id]<TUNING.grow.comm.missRate)return "miss";
  const nx=typeof upcoming==="function"?(upcoming(S,1)||[])[0]:null;
  if(nx&&nx.opp&&TEAMS[nx.opp]&&S.sq.indexOf(id)<11&&(tierOf(nx.opp)>=S.grade+2||/^決勝/.test(nx.label||"")))return "bigmatch";
  if(has("star")||has("laureate"))return "star";
  if(has("rookie")||has("veteran"))return "join";
  if(voiceBuddy(S,id))return "buddy";
  return null;
}
/** 相談の悩み(→docs/39 C)。騒動 > 迷い > 不発 > 疲れ > 控え続き > 調子が低い。ケガの選手は手当てが先 */
function worryOf(S,id){
  const g=S.g.pl[id], has=t=>pHas(S,id,t); if(!g||g.mot===0||typeof CONSULT==="undefined")return null;
  if(has("turmoil"))return "turmoil"; if(has("doubt"))return "doubt"; if(has("dud")||has("dud2"))return "dud";
  if(has("tire1")||has("tire2"))return "tire"; if((g.bench||0)>=TUNING.grow.mot.benchGrace)return "bench"; if(g.mot<=1)return "low";
  return null;
}
/** 相談の3つの言い方(並びは試合と選手ごとに入れ替える)。[{ i:0 共感 / 1 背中を押す / 2 助言, t }] */
function consultOpts(S,id){
  const w=worryOf(S,id); if(!w)return [];
  const ord=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]][hashStr("co:"+S.term+":"+S.played+":"+id)%6];
  return ord.map(i=>({ i, t:CONSULT[w].opts[i] }));
}
const consultConfess=(S,id)=>{ const w=worryOf(S,id); return w?CONSULT[w].confess[persOf(id)]||CONSULT[w].confess[0]:""; };
/** 相談に答える。性格に合う言い方なら、やる気がもう1段・悩みのタグが消える(合わなければ、いつものケアと同じ) */
function doConsult(S,id,i){
  const w=worryOf(S,id), good=!!w&&i===CONSULT_BEST[persOf(id)], r=doTalk(S,id); if(r.res<0)return r;
  const g=S.g.pl[id], C=TUNING.grow.comm;
  if(!good){ r.res=1; return r; }
  g.mot=Math.min(4,g.mot+C.consultMot);
  if(w==="turmoil")dropPlayerTag(S,id,"turmoil",r.lines);
  if(w==="doubt")dropPlayerTag(S,id,"doubt",r.lines);
  if(w==="dud"){ dropPlayerTag(S,id,"dud",r.lines); dropPlayerTag(S,id,"dud2",r.lines); }
  if(w==="tire"){ g.fat=Math.max(0,(g.fat||0)-C.consultFat); loadAdd(g,-TUNING.load.consult); dropPlayerTag(S,id,"tire2",r.lines); dropPlayerTag(S,id,"tire1",r.lines); }
  if(w==="bench"){ g.bench=0; dropPlayerTag(S,id,"waiting",r.lines); }
  r.lines.push("💬 "+nameOf(CARDS[id])+" の悩みが晴れた("+MOT_LABEL[g.mot]+")"); r.res=0;
  return r;
}
/** 手を打ったあとの返事。res: 0=大成功 / 1=成功 / 2=失敗(個人練習・ケアは成功) */
const REACT={
  ind:   [["ありがとうございます！手応えがありました。"],["勉強になりました。"],["……はい。"]],
  talk:  [["気持ちが楽になりました！"],["ありがとうございます。切り替えます。"],["……分かりました。"]],
  meet:  [["監督、やってみます！","目が覚めました！"],["分かりました。考えてみます。"],["それは……少し違う気がします。"]],
  lounge:[["あいつとは息が合いそうです！"],["悪くない時間でした。"],["……どうも噛み合わないな。"]]
};
function reactOf(S,id,kind,res){
  const t=(typeof REACT_K!=="undefined"&&REACT_K[kind]&&REACT_K[kind][persOf(id)])||REACT_P[persOf(id)]||REACT[kind]||REACT.ind, list=t[Math.max(0,Math.min(2,res))], r=hashStr("r:"+S.term+":"+S.played+":"+id+":"+kind)%list.length;   // 性格で返事が変わる(→docs/14 §14.108)
  return nameOf(CARDS[id])+"「"+list[r]+"」";
}

/* ---------- ② コミュニケーション(最大3回) ---------- */

const commLeft=S=>S.g.step==="comm"?TUNING.grow.comm.max-S.g.cn:0;
/** コミュニケーションを1回使う。使い切ったら試合へ */
function useComm(S,kind){
  S.g.cn++; S.g.done.push(kind);
  if(S.g.cn>=TUNING.grow.comm.max)S.g.step="ready";
}
const canComm=S=>S.g.step==="comm"&&S.g.cn<TUNING.grow.comm.max;

/**
 * 個人練習。1人を呼び出して個別に指導する。個人能力の経験が入る。
 * 経験が満ちていれば★突破の3択(練習メニュー)が出る(choice = 能力)。得意な能力のメニューほど成功しやすい(→docs/14 §14.201)
 */
function doIndTrain(S,id,choice){
  const C=TUNING.grow.comm, I=TUNING.grow.ind, P=TUNING.grow.sp, g=S.g.pl[id], out=[];
  if(!canComm(S)||!g)return { res:-1, lines:out };
  let res=1;
  if(indReady(S,id)){
    // 成功の率はミーティングと同じ(正解 qOk / 外れ qNg + 信頼度・監督と動物の相性・称号)
    const k=STATS.includes(choice)?choice:indBest(S,id);
    const ma=S.mgr&&S.mgr.ani!=null&&ANIMALS[S.mgr.ani]&&ANIMALS[CARDS[id].ani]?aniCompat(S.mgr.ani,CARDS[id].ani):1;
    const p=clamp(((k===indBest(S,id)?P.qOk:P.qNg)+P.qTrust[trustLv(g)]+P.qAni[ma]+(tsetOf(S,"qOk")||0))*playerTagK(S,id,"comm"),P.qMin,P.qMax);
    const r=mulberry32((S.seed^hashStr("it:"+S.term+":"+S.played+":"+S.g.cn+":"+id+":"+k))>>>0)();
    if(r<p){
      g.ie-=I.need[g.is]; g.is++; res=0;
      const card=CARDS[id], gain=starGain(card), room=gain>0&&card[k]+(g.up[k]||0)<STAT_MAX;
      if(room)g.up[k]=Math.min(STAT_MAX-card[k],(g.up[k]||0)+gain);
      out.push(nameOf(card)+" 個人能力 ★"+g.is+(room?"("+STAT_LABEL[k]+" +"+gain+")":""));
      plHist(S,id,"個人能力 ★"+g.is+(room?"("+STAT_LABEL[k]+" +"+gain+")":""));
      newcomerCheck(S,out);
    }else{
      g.ie=Math.floor(g.ie*P.failKeep); res=2;
      if(g.mot>0)g.mot=Math.max(1,g.mot-1);
      out.push(nameOf(CARDS[id])+" の練習は空回りした…(やる気が下がった)");
    }
  }else{
    // 重なったカード1枚ごとに +10%(→docs/08 §8.12)
    g.ie+=C.ind*growK(id,S)*facK(S,"train")*(spBoost(S,"indExp")||1)*(1+TUNING.grow.dup.indK*dupOf(S,id))*(tsetOf(S,"indK")||1)*playerTagK(S,id,"exp")*persK(id,"indExp")*mtK(S,"ind");
    out.push(nameOf(CARDS[id])+" に個人練習(個人能力の経験 +"+C.ind+")");
  }
  g.bond++;
  // 選手からの提案(→docs/23 §23.2 の 5): 信頼の深い選手が、まれに育成の方針を3択で出す。1人につき任期に1回
  const TP=TUNING.tag.player;
  if(trustLv(g)>=TP.propTrust&&!g.propDone&&!S.g.prop&&mulberry32((S.seed^hashStr("pp:"+S.term+":"+S.played+":"+S.g.cn+":"+id))>>>0)()<TP.propP){
    const opts=traitOptions(S,id);
    if(opts.length){ g.propDone=true; S.g.prop={ id, opts }; out.push("💡 "+nameOf(CARDS[id])+" から、育成の方針の提案があった"); }
  }
  // スポンサーの効果: 秘書がもう1人の先発にも経験の半分を入れる
  const si=spBoost(S,"indSec");
  if(si&&mulberry32((S.seed^hashStr("isec:"+S.term+":"+S.played+":"+S.g.cn))>>>0)()<si){
    const o=S.sq.slice(0,11).filter(x=>x!==id&&S.g.pl[x]&&S.g.pl[x].is<5).sort((a,b)=>S.g.pl[a].is-S.g.pl[b].is)[0];
    if(o){ S.g.pl[o].ie+=C.ind*0.5*growK(o,S)*facK(S,"train"); out.push("💬 "+secOf(S).name+"が "+nameOf(CARDS[o])+" の練習も見てくれた(経験の半分)"); }
  }
  checkInd(S,id,out);
  useComm(S,"ind");
  return { res, lines:out };
}
/** ケア。調子の落ちた選手を立て直す。モチベーションが上がる。**ケガの選手は手当てで「不調」まで戻る**(→docs/08 §8.8) */
function doTalk(S,id){
  const C=TUNING.grow.comm, g=S.g.pl[id], out=[];
  if(!canComm(S)||!g)return { res:-1, lines:out };
  const was=g.mot;
  g.mot=Math.min(4,g.mot+(g.mot<=2?C.talkLow:C.talk));
  g.bond++;
  // スポンサーの効果: もう1段上がることがある / 秘書がもう1人の落ちた先発もケアする
  const rc=mulberry32((S.seed^hashStr("care:"+S.term+":"+S.played+":"+S.g.cn+":"+id))>>>0);
  const ca=spBoost(S,"care"); if(ca&&was>0&&g.mot<4&&rc()<ca)g.mot++;
  const cs=spBoost(S,"careSec");
  if(cs&&rc()<cs){
    const o=S.sq.slice(0,11).filter(x=>x!==id&&S.g.pl[x]&&S.g.pl[x].mot>0&&S.g.pl[x].mot<=2).sort((a,b)=>S.g.pl[a].mot-S.g.pl[b].mot)[0];
    if(o){ const q=S.g.pl[o], w=q.mot; q.mot=Math.min(4,q.mot+1); out.push("💬 "+secOf(S).name+"が "+nameOf(CARDS[o])+" もケアしてくれた("+MOT_LABEL[w]+" → "+MOT_LABEL[q.mot]+")"); }
  }
  if(was===0){ g.injN=0; g.healAt=S.played; }
  out.push(nameOf(CARDS[id])+(was===0?" のケガを手当てした(":" をケアした(")+MOT_LABEL[was]+" → "+MOT_LABEL[g.mot]+")");
  if(++pCnt(g).care>=TUNING.tag.player.careN&&!pHas(S,id,"injRes"))addPlayerTag(S,id,"injRes",out);   // ケアを重ねた選手はケガに強い(→docs/23)
  useComm(S,"talk");
  return { res:1, lines:out };
}
/**
 * ラウンジで見える2人の様子。相性の組そのものは見せない。
 * 様子の文は相性を映すが、hintNoise の率で隣の相性の文になる(見れば答えが決まる当て物にしない)。
 * 同じ試合の同じ2人なら毎回同じ文
 */
function loungeInfo(S,a,b){
  const c=compatOf(a,b), l=linkOf(S,a,b);
  const r=mulberry32((S.seed^hashStr("lh:"+S.term+":"+S.played+":"+lkey(a,b)))>>>0);
  let h=c;
  if(r()<TUNING.grow.link.hintNoise)h=c===0?1:c===2?1:(r()<0.5?0:2);
  return { compat:c, hint:LOUNGE_HINT[h], lv:l.lv, gold:l.gold, choices:LOUNGE_CHOICE };
}
/**
 * ラウンジ。2人を呼び出して3択に答える。結果は 0=大成功 / 1=成功 / 2=失敗。
 * 相性に合う手ほど大成功しやすい。太線の2人が大成功すると、黄金線の兆しが出る。
 */
function doLounge(S,a,b,choice){
  const L=TUNING.grow.link, out=[];
  if(!canComm(S)||a===b||!S.g.pl[a]||!S.g.pl[b])return { res:-1, lines:out };
  const c=compatOf(a,b), best=LOUNGE_BEST[c];
  const p0=choice===best?L.pFit:choice===(best+1)%3?L.pMid:L.pBad, ok=(spBoost(S,"loungeOk")||0)+(tsetOf(S,"loungeOk")||0);
  const ck=playerTagK(S,a,"comm")*playerTagK(S,b,"comm")*persK(a,"lounge")*persK(b,"lounge"), f=Math.min(1,Math.max(0,p0[2]-ok)*(ck>0?1/ck:1));   // 反抗期は失敗しやすく、成長期は失敗しにくい
  const p=[Math.max(0,p0[0]+ok-(f-Math.max(0,p0[2]-ok))),p0[1],f];   // スポンサーの効果: 失敗のぶんが大成功に回る
  const tr=Math.min(p[2],L.trustK*(trustLv(S.g.pl[a])+trustLv(S.g.pl[b]))/2); p[2]-=tr; p[1]+=tr;   // 信頼が深い2人は失敗しにくい(→docs/14 §14.108)
  const r=mulberry32((S.seed^hashStr("lg:"+S.term+":"+S.played+":"+S.g.cn+":"+lkey(a,b)+":"+choice))>>>0)();
  const res=r<p[0]?0:r<p[0]+p[1]?1:2, l=linkSet(S,a,b);
  out.push(["大成功！","成功","失敗…"][res]);
  if(res<2){
    // 太線の2人は、**大成功のときだけ**黄金線の兆しが出る。ラウンジは相性に関係なく太線まで育てられる
    if(l.lv===2){ if(res===0&&!l.gold){ l.gold=true; out.push("フレンドリーマッチで新たな連携が生まれそうだ"); } }
    else{ linkExp(S,a,b,L.lounge[res]*(spBoost(S,"loungeExp")||1),2); out.push("連携の経験 +"+L.lounge[res]+"(試合のあとに太くなる)"); }
    S.g.pl[a].bond++; S.g.pl[b].bond++;
  }else secFollow(S,[],[a,b],out,"lg:"+lkey(a,b),spBoost(S,"loungeSec")||0);
  useComm(S,"lounge");
  return { res, lines:out };
}
/**
 * ミーティングが一緒に効く「周り」の選手(→docs/08 §8.3: 仲のよい選手など)。監督への信頼で増減する(→docs/58 §58.11):
 *   人数の上限は呼んだ選手の信頼の段(near.max)、聞くのは信頼の段が near.trust 以上の選手だけ
 *   ① 呼んだ選手と連携のある登録選手(太い順)
 *   ② 呼んだ選手が先発なら、SQUAD の盤面(S.layout の [h, x])で近い先発(距離 near.r 以内。距離は h と x/100 の直線)
 */
function meetNear(S,id){
  fillLayout(S);                              // 先発の位置が無ければ陣形の枠で埋める(何度呼んでも同じ)
  const N=TUNING.grow.sp.near, on=S.sq.slice(0,11), me=S.layout[id];
  const ok=x=>x!==id&&S.g.pl[x]&&trustLv(S.g.pl[x])>=N.trust;
  const linked=S.sq.filter(x=>ok(x)&&linkOf(S,id,x).lv>0).sort((a,b)=>linkOf(S,id,b).lv-linkOf(S,id,a).lv);
  const close=on.includes(id)&&me?on.filter(x=>ok(x)&&S.layout[x]&&!linked.includes(x))
    .map(x=>({ x, d:Math.hypot(S.layout[x][0]-me[0],(S.layout[x][1]-me[1])/100) }))
    .filter(o=>o.d<=N.r).sort((a,b)=>a.d-b.d).map(o=>o.x):[];
  return linked.concat(close).slice(0,N.max[trustLv(S.g.pl[id])]);
}
function meetInfo(S,id){
  const g=S.g.pl[id];
  return { ready:spReady(S,id), pers:PERS_LABEL[persOf(id)], choices:MEET_CHOICE, mot:g.mot, ss:g.ss, se:g.se,
    need:g.ss<4?TUNING.grow.sp.need[g.ss]:TUNING.grow.sp.awake, near:meetNear(S,id) };
}
/**
 * ミーティング。1人を呼び出す。特殊能力の経験がたまる。
 * 経験が満ちていれば★突破の3択が出る(choice)。性格に合う言い方ほど成功しやすい。
 */
function doMeeting(S,id,choice){
  const P=TUNING.grow.sp, g=S.g.pl[id], out=[];
  if(!canComm(S)||!g)return { res:-1, lines:out };
  const mot0=g.mot;
  let res=1;
  if(spReady(S,id)){
    // 性格に合う言い方は成功しやすいが外れることもある。合わなくても、信頼が深い・監督と動物の相性がよいと通ることがある(→docs/14 §14.108)
    const ma=S.mgr&&S.mgr.ani!=null&&ANIMALS[S.mgr.ani]&&ANIMALS[CARDS[id].ani]?aniCompat(S.mgr.ani,CARDS[id].ani):1;
    const p=clamp(((choice===TUNING.pers.meet[persOf(id)]?P.qOk:P.qNg)+P.qTrust[trustLv(g)]+P.qAni[ma]+(tsetOf(S,"qOk")||0))*playerTagK(S,id,"comm")*persK(id,"meet"),P.qMin,P.qMax);   // 名将 / 反抗期・成長期
    const r=mulberry32((S.seed^hashStr("mt:"+S.term+":"+S.played+":"+S.g.cn+":"+id+":"+choice))>>>0)();
    if(r<p){
      g.se-=P.need[g.ss]; g.ss++; res=0;
      (S.persSeen||(S.persSeen={}))[id]=true;   // 性格が分かった(カードの裏面に載る。任期をまたいで残る。→docs/24 G3)
      out.push(nameOf(CARDS[id])+" 特殊能力 ★"+g.ss); plHist(S,id,"特殊能力 ★"+g.ss);
    }else{
      g.se=Math.floor(g.se*P.failKeep); res=2;
      if(g.mot>0)g.mot=Math.max(1,g.mot-1);
      out.push(nameOf(CARDS[id])+" の心に響かなかった…(やる気が下がった)");
    }
  }else{
    g.se+=P.meet*facK(S,"tact")*(tsetOf(S,"meetK")||1)*mtK(S,"meet")*playerTagK(S,id,"exp");
  }
  g.bond+=2;
  checkSp(S,id,out);
  // 周りにも効く: 話を聞いていた近くの選手にも経験が入る。★突破の成否は周りのやる気にも響く
  const N=P.near, near=meetNear(S,id);
  if(near.length){
    const rn=mulberry32((S.seed^hashStr("mn:"+S.term+":"+S.played+":"+S.g.cn+":"+id))>>>0);
    const add=Math.round(P.meet*N.se), up=[], down=[];
    for(const x of near){
      const q=S.g.pl[x];
      if(q.ss<5){ q.se+=add; checkSp(S,x,out); }
      q.bond++;
      if(res===0&&rn()<N.up&&q.mot>0&&q.mot<4){ q.mot++; up.push(x); }
      else if(res===2&&rn()<N.down&&q.mot>1){ q.mot--; down.push(x); }
    }
    if(res===2)secFollow(S,[[id,mot0]].concat(down.map(x=>[x,S.g.pl[x].mot+1])),[],out,"mt:"+id);
    useComm(S,"meet");
    return { res, lines:out, near, up, down };   // 聞いていた選手は、チャットでひと言ずつ話す(→docs/58 §58.11)
  }else if(res===2)secFollow(S,[[id,mot0]],[],out,"mt:"+id);
  useComm(S,"meet");
  return { res, lines:out, near:[], up:[], down:[] };
}
/** 残りのコミュニケーションを使わずに試合へ */
function skipComm(S){ if(S.g.step==="comm")S.g.step="ready"; }
/**
 * 選手の上に「！」が出るか(★突破の3択が待っている / やる気が絶不調)。
 * **疲労では出さない**(練習のたびに全員に付いて、印の意味が無くなるため。疲労は選手一覧と秘書が伝える)
 */
/** 「！」の印。★突破の話がある選手と、先発で絶不調の選手だけ(控えにまで付けると印の意味が薄れる) */
function hasSign(S,id){ const g=S.g.pl[id]; return spReady(S,id)||indReady(S,id)||(g.mot<=1&&S.sq.indexOf(id)<11); }

/* ---------- ③ 試合のあと ---------- */

/** 重なったカードの枚数(持っている枚数 − 1。数えるのは dup.max まで) */
const dupOf=(S,id)=>Math.min(TUNING.grow.dup.max,Math.max(0,((S.coll&&S.coll[id])||1)-1));
/** 覚醒で上がるポイント(1〜3 = 無地 / ＋ / ＋＋)。重なり n 枚が多いほど大きい値が出やすい(相手クラブは n = 0。→docs/31) */
function awakePts(n,rng){
  const D=TUNING.grow.dup, p=D.awakeP.map((v,i)=>Math.max(0,v+D.awakeStep[i]*n)), t=p.reduce((a,b)=>a+b,0);
  const a=D.awakeAdd||0; let r=rng()*t; for(let i=0;i<3;i++){ if(r<p[i])return i+1+a; r-=p[i]; } return 1+a;
}
const awakeGain=(S,id,rng)=>Math.round(awakePts(dupOf(S,id),rng)*rarK(CARDS[id]));   // 伸び幅はレア度で(→docs/55 案A)
/** レア度の伸び幅の倍率(自分の選手だけ)。ATLE は 0 */
const rarK=c=>{ const R=TUNING.grow.ind.rarK; return c&&R[c.rar]!=null?R[c.rar]:1; };
/** ★1つで上がる値(小数1桁) */
const starGain=c=>Math.round(TUNING.grow.ind.myStarUp*rarK(c)*10)/10;
/** 覚醒のポイントを能力に割り振る(自分の選手と相手クラブで同じ。→docs/14 §14.207・docs/31)。up = いまの上乗せ。返り値は { 能力: 上がる値 } */
function awakeSplit(card,up,pts,rng){
  const add={}, room=k=>STAT_MAX-card[k]-(up[k]||0)-(add[k]||0);
  for(let n=0;n<pts;n++){
    const chosen=Object.keys(add).filter(k=>room(k)>=1), fresh=STATS.filter(k=>!add[k]&&room(k)>=1&&card[k]>TUNING.grow.startKeep);
    const pickNew=!chosen.length||(fresh.length&&rng()<TUNING.grow.ind.awakeNew);
    const list=pickNew?fresh:chosen; if(!list.length)break;
    const k=list[Math.floor(rng()*list.length)]; add[k]=(add[k]||0)+1;
  }
  return add;
}
const GAIN_MARK=["","","＋","＋＋"];
/** 覚醒。能力が最大3項目、各+1〜3(どれが上がるか・いくつ上がるかは不定。1つは必ず上がる。重なりで大きくなりやすい) */
/**
 * 個人能力の覚醒(→docs/14 §14.207)。まず上がるポイント 1〜3 を決め(重なりが多いほど大きい)、それを1〜3つの能力に割り振る。
 * 1つ目のポイントで能力を1つ選び、2つ目からは awakeNew の率で新しい能力に、それ以外はもう選んだ能力に足す
 * 例: 3ポイント → TEC +3 / POW +1・TEC +2 / OFE +1・POW +1・TEC +1
 */
function awaken(S,id,rng,out){
  const g=S.g.pl[id], card=CARDS[id], add=awakeSplit(card,g.up,awakeGain(S,id,rng),rng);
  const got=STATS.filter(k=>add[k]).map(k=>{ g.up[k]=(g.up[k]||0)+add[k]; return STAT_LABEL[k]+" +"+add[k]; });
  const sum=STATS.reduce((a,k)=>a+(add[k]||0),0);
  g.is=5; g.q=false; g.ie=0;
  out.push("⭐ "+nameOf(card)+" が覚醒！"+(got.length?"("+got.join("・")+")":"")+(GAIN_MARK[sum-(TUNING.grow.dup.awakeAdd||0)]||"")); plHist(S,id,"覚醒("+got.join("・")+")");
  if(S.ts&&S.ts.awake!=null)S.ts.awake++;
  newsOf("awake",[id],out);
}
/**
 * 試合の結果を育成に反映する。**★の上昇・覚醒・連携の変化はここで起きる**。
 *   res.played  … その試合に出た選手 / res.onPitch … 最後に盤面に居た選手 / res.win
 * フレンドリーマッチに勝つと、兆しのある選手・連携が開花する(必ずではない)。
 */
/* 試合のあとの知らせ(誰に何が起きたか)。ロッカールームで話す選手を選ぶのに使う(→docs/07 §7.12)。
 * 試合のあとだけ集める(練習・コミュニケーションの最中は集めない) */
let GROW_NEWS=null;
function newsOf(kind,ids,out){ if(GROW_NEWS)GROW_NEWS.push({ kind, ids, line:out[out.length-1] }); }
function afterMatchGrowth(S,fx,res){
  const G0=TUNING.grow, I=G0.ind, L=G0.link, Mo=G0.mot, N=G0.int, out=[];
  GROW_NEWS=res.news=[];
  const rng=mulberry32((S.seed^hashStr("gr:"+S.term+":"+S.played))>>>0);
  const played=res.played.filter(id=>S.g.pl[id]), on=res.onPitch.filter(id=>S.g.pl[id]);
  const st0={}; for(const id in S.g.pl)st0[id]=S.g.pl[id].is+S.g.pl[id].ss;   // 成長期の判定(試合の前の★)
  for(const id of played)S.g.pl[id].ie+=I.match*growK(id,S)*facK(S,"train")*playerTagK(S,id,"exp");
  for(let a=0;a<on.length;a++)for(let b=a+1;b<on.length;b++)
    linkExp(S,on[a],on[b],L.match*linkBonusK(on[a],on[b]),linkCap(on[a],on[b]));
  for(const id in S.g.pl)checkInd(S,id,out);
  newcomerCheck(S,out);
  bondDecay(S,out);
  settleLinks(S,out);
  // フレンドリーマッチの勝利で開花: **その試合に出場していれば**(途中出場・途中交代も可。スーパーサブの KP も。→docs/21 §21.5)
  if(fx.kind==="friendly"&&res.win){
    for(const id of played){
      const g=S.g.pl[id];
      if(g.q&&rng()<I.awakeP)awaken(S,id,rng,out);
      if(g.sq&&rng()<G0.sp.star5P){ g.ss=5; g.sq=false; g.se=0; plHist(S,id,"特殊能力 ★5"); out.push("⭐ "+nameOf(CARDS[id])+" の特殊能力が ★5 に(スタイルが極まる)"); newsOf("star5",[id],out); }
    }
    // 黄金線は1試合に1本まで(兆しのある組のうち、たねで1つ選ぶ)
    const cand=Object.keys(S.g.links).filter(k=>{ const l=S.g.links[k], p=k.split("|");
      return l.gold&&l.lv===2&&played.includes(p[0])&&played.includes(p[1]); });
    if(cand.length&&rng()<L.goldP){
      const k=cand[Math.floor(rng()*cand.length)], l=S.g.links[k], p=k.split("|");
      l.lv=3; l.gold=false;
      out.push("✨ "+nameOf(CARDS[p[0]])+" と "+nameOf(CARDS[p[1]])+" の連携が黄金の輝きに");
      if(S.ts&&S.ts.gold!=null)S.ts.gold++;
      newsOf("gold",[p[0],p[1]],out);
    }
  }
  // 疲労: 出た選手は試合のぶん溜まり、全員が次までに半分ほど抜ける
  for(const id in S.g.pl){
    const g=S.g.pl[id];
    g.fat=Math.min(N.fatMax,(g.fat+(played.includes(id)?N.matchLoad*(spBoost(S,"noFat")||1)*playerTagK(S,id,"fat")*tagK(S,"fat"):0))*N.recover*medFat(S));
  }
  loadAfterMatch(S,res,played);   // たまる疲れ(→docs/72)
  // ケガ(→docs/08 §8.8): 試合の中でケガをした選手は「ケガ」に。前からのケガは確率で治る(続いても maxN 試合で治る)
  const J=TUNING.inj, newInj=(res.inj||[]).filter(id=>S.g.pl[id]);
  for(const id in S.g.pl){
    const g=S.g.pl[id];
    if(newInj.includes(id)){ g.mot=0; g.injN=1; out.push("🩹 "+nameOf(CARDS[id])+" がケガ(治るまで能力が落ちる。メディカルで手当てできる)"); newsOf("inj",[id],out); }
    else if(g.mot===0){
      if((g.injN||0)>=J.maxN||rng()<J.heal+medHeal(S)){ g.mot=J.healTo; g.injN=0; g.healAt=S.played; out.push(nameOf(CARDS[id])+" のケガが治った"); }
      else{ g.injN=(g.injN||0)+1; out.push(nameOf(CARDS[id])+" のケガが続いている"); }
    }
  }
  const giant=tsetOf(S,"giant")&&fx.opp&&TEAMS[fx.opp]&&tierOf(fx.opp)>=S.grade+2?tsetOf(S,"giant"):0;   // 刺客(格上 = 強さの段がリーグの格より2つ以上上)
  // モチベーション(→docs/08 §8.4): 出て勝てば上がり、負ければ下がる。
  // 控えは出番の無い試合が続くと下がり始めるが、ゆるやか。勝てば控えも少し上がる。何も起きなければ普通へ戻る
  for(const id in S.g.pl){
    const g=S.g.pl[id], was=g.mot;
    if(g.mot===0||newInj.includes(id)){ if(!played.includes(id))g.bench=(g.bench||0)+1; else g.bench=0; continue; }
    const sw=motSwing(id);                    // 若いほどむらがある
    if(played.includes(id)){
      g.bench=0;
      if(res.win&&rng()<Mo.winUp*sw*(tsetOf(S,"winUpK")||1)*tagK(S,"motUp")*playerTagK(S,id,"motUp")*persK(id,"motUp"))g.mot=Math.min(4,g.mot+1);
      else if(res.win&&giant&&rng()<giant)g.mot=Math.min(4,g.mot+1);   // 刺客: 格上に勝つと上がりやすい
      else if(res.lose&&rng()<Mo.loseDown*sw*(spBoost(S,"keepForm")??1)*(fx.kind==="cup"?(tsetOf(S,"cupKeep")||1):1)*tagK(S,"motDown")*playerTagK(S,id,"motDown")*persK(id,"motDown"))g.mot=Math.max(1,g.mot-1);
      else if(!res.win&&!res.lose&&rng()<Mo.drawSwing*sw)g.mot=clamp(g.mot+(rng()<0.5?1:-1),1,4);
      if(loadMotDown(S,id,rng)){ if(g.mot<was)continue; }   // たまる疲れ: 出続けるとやる気が下がりやすい(→docs/72)
    }else{
      g.bench=(g.bench||0)+1;
      if(g.bench>=Mo.benchGrace&&rng()<Mo.benchDown*sw*(spBoost(S,"bench")??1)*(tsetOf(S,"benchK")||1)*tagK(S,"motDown")*playerTagK(S,id,"motDown")*persK(id,"motDown"))g.mot=Math.max(1,g.mot-1);
      else if(res.win&&rng()<Mo.teamWinUp)g.mot=Math.min(4,g.mot+1);
    }
    if(g.mot===was&&g.mot!==Mo.start&&rng()<Mo.revert)g.mot+=g.mot<Mo.start?1:-1;
  }
  // タグ(→docs/23)。期限を減らし、付く・消えるを判定する。付いたタグは次の試合から効く。
  // 黄金期(タグ「黄金期到来」。→docs/15 §15.3)の残りのあいだは、ケガ以外の全員が絶好調のまま
  tagsAfterMatch(S,fx,res,out);
  playerTagsAfterMatch(S,fx,res,out,st0);      // 選手のタグ(→docs/23 §23.4)
  fameAfterMatch(S,res,out);                    // スター選手(→docs/23 §23.11)
  motLockApply(S);
  S.g.step="train"; S.g.opts=null; S.g.cn=0; S.g.done=[];
  GROW_NEWS=null;
  return out;
}

/* ---------- 秘書(→docs/08 §8.7・docs/05 §5.12) ----------
 * 4人から選ぶ。**能力の差はなく、口調だけが違う**。親密度は秘書ごとに持つ(替えても消えない)。
 * 親密度: 試合のたびに +1、大会の優勝で +3、監督室の短い会話で +0〜3。段(0〜3)で話し方が少し変わり、フォローが起きやすくなる。
 * フォロー: ミーティングの★突破・ラウンジが失敗したとき、秘書が入ってやる気を戻す(段ごとの率 TUNING.sec.follow)
 * 状態は S.sec = { id, bond:{ 秘書id: 親密度 }, chosen:その任期に選んだか, ev:待っている会話の番号 | null } */
const SECS=[
  { id:"s0", name:"白石 葵",   desc:"丁寧で落ち着いた" },
  { id:"s1", name:"ゾーイ・カーター",   desc:"元気で明るい" },
  { id:"s2", name:"エリカ・ハートマン", desc:"クールで分析的" },
  { id:"s3", name:"フィオナ・オコナー", desc:"おっとりした年上" }
];
const SEC_LV_LABEL=["他人行儀","打ち解けた","信頼","右腕","相棒","最良のパートナー"];   // 右腕から上は 2026-12-09(→docs/53 §53.3)
/** 秘書の言葉。値が [段0〜1, 段2〜3] の組なら親密度で替わる。{n} {c} は差し込み */
const SEC_LINES={
  s0:{ again:"監督、今期もご一緒できてうれしいです。引き続き、よろしくお願いいたします。",
    hello:"白石です。今日から監督の秘書を務めます。よろしくお願いいたします。",
    cupAsk:"{c} の受付が今日までです。どうしますか？", cupIn:"エントリーしてきました。初戦の相手は {o} です。", cupOut:"わかりました。空いた日に、{o} が練習試合を受けてくれました。", restAsk:"空いた日に練習試合を組みました。お休みにすることもできます。", restOk:"承知しました。今週はお休みです。次の相手は {o} です。", restCup:"承知しました。今週はお休みです。",
    welcome:["ようこそ、監督。まずは次の試合に向けて準備を始めましょう。","監督、今日もよろしくお願いします。準備を始めましょうか。"],
    next:["次の試合の準備を始めましょう。","監督、次の試合の準備をいたしましょう。私もお手伝いします。"],
    comm:"練習は済みました。コミュニケーションがあと {n} 回使えます。",
    tired:"選手が疲れています。今日の練習は軽めにしてはいかがでしょう。",
    sign:"監督にお話ししたそうな選手が {n} 人いるみたいです。聞いてあげてください。",
    hof:"{n}選手、このクラブの歴史に名を残しそうですね。",
    omen:"フレンドリーマッチです。兆しのある選手を出して勝てば、開花します。",
    final:"{c}の決勝です。ここで勝てばタイトルです。",
    hurt:"{n} がケガをしています。SQUAD で控えと入れ替えるか、メディカルで手当てしましょう。",
    termOver:"任期が終わりました。お疲れさまでした。",
    win:["お疲れさまでした。見事な勝利です。","お疲れさまでした。監督の采配、見事でした。"],
    lose:["お疲れさまでした。切り替えて次へ行きましょう。","悔しいですね……。でも監督なら大丈夫です。次へ行きましょう。"],
    draw:"お疲れさまでした。引き分けでした。",
    follow:"{n} には私から話しておきました。少し落ち着いたようです。",
    lvup:"監督……これからも、そばで支えさせてください。",
    lvup4:"監督の考えていること、言われる前に分かるようになってきました。……相棒、と呼んでもいいでしょうか。",
    lvup5:"監督の秘書でいられたこと、わたしの誇りです。どこまでも、ご一緒させてください。" },
  s1:{ again:"監督、新しいクラブでも一緒ですね！ 今期も全力でいきます！",
    hello:"ゾーイです！ 秘書として全力でサポートしますね、監督！",
    cupAsk:"監督、{c} の受付、今日までですよ！ どうします？", cupIn:"エントリーしてきました！ 初戦の相手は {o} ですよ！", cupOut:"了解です！ 空いた日は {o} が練習試合を受けてくれました！", restAsk:"空いた日に練習試合を組んじゃいました！ お休みにしてもいいですよ！", restOk:"はーい、今週はお休みですね！ 次の相手は {o} です！", restCup:"はーい、今週はお休みですね！",
    welcome:["監督、はじめましょう！ まずは次の試合の準備から！","監督！ 今日もいっしょに頑張りましょう！"],
    next:["次の試合、準備していきましょう！","よーし監督、次もいっちゃいましょう！"],
    comm:"練習おわりました！ コミュニケーションはあと {n} 回できますよ！",
    tired:"みんなヘトヘトみたいです……。今日は軽めにしませんか？",
    sign:"監督と話したそうにしてる選手が {n} 人いますよ！ 聞いてあげてください！",
    hof:"{n}さんって、なんだかクラブの伝説になりそうな気がしません？",
    omen:"フレンドリーマッチです！ 兆しのある選手を出して勝てば、きっと開花します！",
    final:"{c}の決勝ですよ！ 勝てばタイトルです、ドキドキしますね！",
    hurt:"{n} がケガしちゃってます！ 控えと入れ替えるか、メディカルで手当てしてあげてください！",
    termOver:"任期おわりましたー！ 監督、おつかれさまでした！",
    win:["やりましたね監督！ 勝ちましたー！","さっすがボス！ 最高の試合でした！"],
    lose:["うう、くやしい……。でも次こそ勝ちましょう！","ボス、落ち込まないで！ 次はぜったい勝てます！"],
    draw:"引き分けかぁ……。次は勝ちきりましょう！",
    follow:"{n} にはわたしから声かけときました！ 元気出たみたいです！",
    lvup:"ボス、これからもずーっといっしょに頑張りましょうね！",
    lvup4:"ボスとわたし、もう最強の相棒ですよね！ 次はどこまで行っちゃいます？",
    lvup5:"ボスに出会えて、ほんとによかった！ わたし、世界一の秘書になれた気がします！" },
  s2:{ again:"引き続き担当します。監督のやり方は、もう把握していますので。",
    hello:"ハートマンです。データの整理と報告は任せてください。",
    cupAsk:"{c} の受付は本日までです。ご判断を。", cupIn:"エントリー完了。初戦の相手は {o} です。", cupOut:"了解しました。空いた日程は {o} との練習試合に充てます。", restAsk:"空いた日程に練習試合を入れてあります。休養に充てることも可能です。", restOk:"了解。今週は休養に充てます。次の相手は {o} です。", restCup:"了解。今週は休養に充てます。",
    welcome:["監督。まずは次の試合の準備を。","監督、準備はできています。始めましょう。"],
    next:["次の試合の準備を。","次の相手の資料はまとめてあります。準備を始めましょう。"],
    comm:"練習は完了。コミュニケーションの残りは {n} 回です。",
    tired:"チームの疲労が溜まっています。今日の練習は軽めが合理的です。",
    sign:"監督との面談を希望している選手が {n} 人います。対応を推奨します。",
    hof:"{n}の記録、クラブの歴史に残る水準に近づいています。",
    omen:"フレンドリーマッチです。兆しのある選手を出して勝てば、開花の確率があります。",
    final:"{c}の決勝です。勝てばタイトル。",
    hurt:"{n} が負傷中。控えとの入れ替えか、メディカルでの処置を推奨します。",
    termOver:"任期終了です。お疲れさまでした。",
    win:["勝利です。内容も悪くありません。","勝利です。……監督の判断は、正しかったと思います。"],
    lose:["敗戦です。原因は分析しておきます。","敗戦です。でも、修正点は見えています。監督なら立て直せます。"],
    draw:"引き分けです。決定力に課題が残りました。",
    follow:"{n} の件は処理しておきました。問題ありません。",
    lvup:"……監督の隣で仕事をするのは、悪くないです。",
    lvup4:"監督の判断は、もう説明がなくても読めます。……相棒、ということにしておきましょう。",
    lvup5:"データでは説明できない信頼、というものがあるようです。監督が、わたしの最良のパートナーです。" },
  s3:{ again:"また一緒ね、監督。今期も隣で見ているわ。",
    hello:"フィオナよ。ふふ、監督のお手伝い、のんびりやらせてもらいますね。",
    cupAsk:"{c} の受付、今日までなの。どうしましょうか？", cupIn:"エントリーしてきたわ。初戦のお相手は {o} よ。", cupOut:"ええ、わかったわ。空いた日は {o} が練習試合を受けてくれたの。", restAsk:"空いた日に練習試合を組んでおいたわ。お休みにしてもいいのよ。", restOk:"ふふ、今週はお休みね。次のお相手は {o} よ。", restCup:"ふふ、今週はお休みね。",
    welcome:["あら監督、いらっしゃい。まずは次の試合の準備からね。","監督、今日も来てくれたのね。さ、準備しましょうか。"],
    next:["次の試合の準備、始めましょうか。","次の試合も、監督らしくいきましょうね。"],
    comm:"練習はおしまい。コミュニケーションはあと {n} 回できるわよ。",
    tired:"みんな少しお疲れみたい。今日は軽めにしてあげたら？",
    sign:"監督と話したそうな子が {n} 人いるわ。聞いてあげて。",
    hof:"{n}くん、いつかこのクラブで語り継がれる子になりそうね。",
    omen:"フレンドリーマッチね。兆しのある子を出して勝てば、花が開くかも。",
    final:"{c}の決勝ね。勝てばタイトルよ。",
    hurt:"{n} がケガをしてるの。控えと替えるか、メディカルで手当てしてあげてね。",
    termOver:"任期はおしまい。本当にお疲れさま。",
    win:["お疲れさま。いい試合だったわね。","ふふ、さすが監督。みんな誇らしそうよ。"],
    lose:["お疲れさま。負けた日は、ゆっくり休むのも大事よ。","大丈夫。監督が下を向かなければ、みんなついてくるわ。"],
    draw:"お疲れさま。引き分けね、惜しかったわ。",
    follow:"{n} とは私がお茶でもしながら話しておいたわ。もう大丈夫よ。",
    lvup:"監督と一緒にいると、なんだか楽しいわ。これからもよろしくね。",
    lvup4:"ふふ、もう何も言わなくても分かり合えるわね。いい相棒になったと思わない？",
    lvup5:"長いあいだ一緒に歩いてきたわね。監督は、わたしにとって最良のパートナーよ。" }
};
/** 監督室の短い会話(親密度のイベント)。答えごとに親密度が上がる量 */
const SEC_EVENTS=[
  { q:"差し入れを持ってきました。どれにしますか？", ch:[["コーヒーを頼む",2],["紅茶がいいな",2],["今はいらない",0]] },
  { q:"次の相手の資料、まとめておきましょうか？", ch:[["頼む。助かるよ",3],["自分でやるよ",1]] },
  { win:true, q:"今日のスタジアム、すごい歓声でしたね。", ch:[["君の支えのおかげだ",3],["選手たちのおかげだ",2],["まだまだこれからだ",1]] },
  { q:"お休みの日は、何をしているんですか？", ch:[["試合の研究だ",1],["街を散歩している",2],["それは秘密だ",2]] },
  { q:"選手たちの写真、クラブの広報に使ってもいいですか？", ch:[["いい写真を頼む",2],["任せるよ",3],["試合に集中させたい",1]] }
];
const SEC_EV_REPLY=["……そうですか。","はい！","ふふ、ありがとうございます。","監督……うれしいです。"];
const secOf=S=>SECS.find(x=>x.id===(S.sec&&S.sec.id))||SECS[0];
const secBond=S=>(S.sec&&S.sec.bond[secOf(S).id])||0;
function secLv(S){ const t=TUNING.sec.lv, b=secBond(S); let i=0; while(i<t.length&&b>=t[i])i++; return i; }
function newSec(){ return { id:"s0", bond:{}, chosen:false, ev:null }; }
/** 秘書の言葉。key の言葉を、いまの秘書の口調と親密度で返す */
function secSay(S,key,vars){
  const L=SEC_LINES[secOf(S).id]||SEC_LINES.s0;
  let t=L[key]!=null?L[key]:SEC_LINES.s0[key];
  if(Array.isArray(t))t=t[secLv(S)>=2?1:0];
  t=t||"";
  for(const k in (vars||{}))t=t.split("{"+k+"}").join(vars[k]);
  return t;
}
/** 親密度を上げる。段が上がったら秘書の一言を返す */
function secGain(S,v){
  if(!S.sec||v<=0)return null;
  const id=secOf(S).id, lv0=secLv(S);
  S.sec.bond[id]=(S.sec.bond[id]||0)+v;
  const lv=secLv(S);
  const k=lv>=5?"lvup5":lv===4?"lvup4":lv===3?"lvup":null;   // 右腕・相棒・最良のパートナーで一言(→docs/53 §53.3)
  return lv>lv0?"💬 "+secOf(S).name+"との仲が「"+SEC_LV_LABEL[lv]+"」に"+(k?"。「"+secSay(S,k)+"」":""):null;
}
/** 就任のあいさつ。前の任期から組んでいる秘書は、初対面の言葉を使わない(→docs/69 A17) */
const secHello=(S,id)=>{ const L=SEC_LINES[id]||SEC_LINES.s0; return S.term>1&&((S.sec&&S.sec.bond[id])||0)>=TUNING.sec.lv[0]?L.again:L.hello; };
function chooseSec(S,id){ if(!SECS.some(x=>x.id===id))return false; S.sec.id=id; S.sec.chosen=true; return true; }
/** 監督室の会話に答える。親密度が上がる量を返す */
function answerSecEvent(S,i){
  const ev=SEC_EVENTS[S.sec.ev], cur=secEvCur(S); if(!ev||!cur||!cur.ch[i])return null;
  const v=cur.ch[i][1];
  if(!cur.re&&ev.m){ const M=secMem(S); if(ev.m[i]!=null)M[S.sec.ev]=i; else delete M[S.sec.ev]; }   // 答えを覚える(→docs/71 §71.3)
  S.sec.ev=null; S.sec.evRe=false;
  const up=secGain(S,v);
  const rp=(SEC_LINES[secOf(S).id]||{}).reply||SEC_EV_REPLY;
  return { v, line:secOf(S).name+"「"+rp[Math.min(3,v)]+"」", up };
}
/**
 * 秘書のフォロー。コミュニケーションが失敗したときに呼ぶ。起きたら下がったやる気を戻す(drops: [[id, 元のやる気]])、
 * ups の選手はやる気を1段上げる。起きたかどうかを返す
 */
function secFollow(S,drops,ups,out,salt,plus){
  if(!S.sec)return false;
  const p=TUNING.sec.follow[secLv(S)]+(plus||0);   // plus … スポンサーの効果(旅行・航空)
  const r=mulberry32((S.seed^hashStr("sf:"+S.term+":"+S.played+":"+S.g.cn+":"+salt))>>>0)();
  if(r>=p)return false;
  const names=[];
  for(const [id,was] of drops){ const g=S.g.pl[id]; if(g&&g.mot>0&&g.mot<was){ g.mot=was; names.push(nameOf(CARDS[id])); } }
  for(const id of ups){ const g=S.g.pl[id]; if(g&&g.mot>0&&g.mot<4){ g.mot++; if(!names.includes(nameOf(CARDS[id])))names.push(nameOf(CARDS[id])); } }
  if(!names.length)return false;
  out.push("💬 秘書のフォロー: "+secOf(S).name+"「"+secSay(S,"follow",{ n:names.join("・") })+"」(やる気が戻った)");
  return true;
}

/** チーム力 = 先発11人の、育成を反映した能力の合計の平均(→docs/09 第2弾)。任期の始めからの伸びを見せる */
/* OVR = 選手 + 成長(→docs/14 §14.129)。選手 = 先発11人の6能力の合計の平均(teamPower)、
 * 成長 = 試合で全員の能力に乗る成長グラフの上乗せ(engine.js の graphStatBonus)の6能力の合計(最大 +30)。
 * レーダーの軸の力と同じ数字から出す(→docs/62 §62.6)。gold … 金色の軸(グラフが gold を持たないときに渡す) */
const graphOvr=(g,gold)=>{ if(!g)return 0; const b=graphStatBonus(gold&&!g.gold?Object.assign({},g,{ gold }):g); return STATS.reduce((s,k)=>s+(b[k]||0),0); };
const teamOvr=S=>teamPower(S)+graphOvr(S.g&&S.g.graph,S.g&&S.g.gold);
function teamPower(S){
  const xi=S.sq.slice(0,11); let t=0;
  for(const id of xi){ const c=growCard(S,CARDS[id]); t+=STATS.reduce((a,k)=>a+c[k],0); }
  return t/xi.length;
}

/* ---------- ハーフタイムの指示(→docs/10 §10.8) ----------
 * S.ht = { cnt:{ 特殊練習の番号: した回数 }, set:[登録した指示の id(最大3)] }。監督の覚えた作戦なので任期をまたいで残る。
 * 指示の id: 初めから使えるものは "b1"〜"b3"、特殊練習から覚えたものは "t" + 特殊練習の番号 */
const htName=n=>HT_PHRASE[n]||n+"を思い出せ";
function htOf(id){
  const b=HT_BASIC.find(x=>x.id===id); if(b)return Object.assign({ down:"" },b,{ k:htK(b) });
  const i=/^t(\d+)$/.exec(id||""); const t=i&&TRAIN_SP[+i[1]]; if(!t)return null;
  const sp=HT_SPEC[t.name]||{ up:t.up||"ODRCSP", down:t.down||"", stam:!t.down };   // 指示の中身は練習の軸と別に作り直した(→docs/26 §26.5)
  const h={ id, name:htName(t.name), up:sp.up, down:sp.down||"", stam:!!sp.stam, pos:sp.pos||null, train:t.name };
  h.k=htK(h); return h;
}
/** 使える指示(初めからの3つ + この任期に身につけたもの。→docs/26 §26.5) */
function htAvail(S){ const out=HT_BASIC.map(b=>b.id), c=S&&S.g&&S.g.htc; if(c)for(const i in c)if(c[i]>=TUNING.ht.unlock)out.push("t"+i); return out; }
function toggleHt(S,id){
  const set=S.ht.set, i=set.indexOf(id);
  if(i>=0){ set.splice(i,1); return true; }
  if(!htAvail(S).includes(id)||set.length>=TUNING.ht.max)return false;
  set.push(id); return true;
}

/**
 * コミュニケーションの種類ごとの「！」(→docs/05 §5.3)。その指示を求めている選手だけに付ける
 *   ind   … 個人能力の★が近い(次の★まで commSignK 以上)/ meet … ★突破の話がある / lounge … 黄金線の兆しか、連携の段が近い / talk … ケガか、絶不調の先発
 */
function commSign(S,id,kind){
  const g=S.g.pl[id], K=TUNING.grow.commSignK; if(!g)return false;
  if(kind==="ind")return indReady(S,id);   // ★突破の3択が出る選手(→docs/14 §14.201)
  if(kind==="meet")return spReady(S,id);
  if(kind==="talk")return g.mot===0||(g.mot<=1&&S.sq.indexOf(id)<11);
  if(kind==="lounge")return loungeTop(S).has(id);
  return false;
}
/** ラウンジの吹き出しの印を付ける選手(→docs/47 §47.8)。黄金線の兆しか次の段まで loungeSign.k 以上の組を、兆し → 進みの順に上位 pairs 組まで */
function loungeTop(S){
  const L=TUNING.grow.loungeSign, sc=[];
  for(const k of Object.keys(S.g.links)){ const p=k.split("|"); if(!S.g.pl[p[0]]||!S.g.pl[p[1]])continue;
    const l=linkOf(S,p[0],p[1]), v=l.gold?2:l.lv<2?linkProgress(S,p[0],p[1]):0; if(v>=L.k)sc.push([v,p]); }
  sc.sort((a,b)=>b[0]-a[0]);
  return new Set(sc.slice(0,L.pairs).flatMap(x=>x[1]));
}
/** 2人の連携が強くなる前兆(黄金線の兆しか、次の段が近い)。ラウンジで1人目を選んだあとの「！」はこれで付ける */
function linkSign(S,a,b){
  const l=linkOf(S,a,b);
  return !!l.gold||(l.lv<2&&linkProgress(S,a,b)>=TUNING.grow.commSignK);
}

/*
 * 秘書ごとの口調の続き(→docs/05 §5.12)。視察レポート(sc*)・スタジアム改修の知らせ(stad*)・会話の返事(reply)。
 *   視察レポートの差し込み: {s} チームの色 / {w} 上回る軸 / {a} 勧める動き(言い切りの形)/ {p} 相手監督の人となり /
 *   {g} KP のやること / {n} 選手 / {x} 柱の選手 / {c} まとめ役 / {k} キッカー
 */
Object.assign(SEC_LINES.s0,{
  cmInd:"今日は誰の練習を見ましょうか？",
  cmMeet:"誰とミーティングしましょうか？",
  cmMeetSign:"誰とミーティングしましょうか？ 話をしたそうな選手がいます。",
  cmLounge:"選手同士で話をさせてみましょう。誰と誰にしますか？",
  cmLounge2:"{n} と、もう1人は誰にしますか？",
  cmTalk:"誰の様子を見ましょうか？ 調子を落としている選手ほど効きます。",
  cmTalkHurt:"{n} がケガをしています。手当てしてあげてください。",
  tiredMany:"選手の多くが疲れを訴えています。今日は休憩か、軽めの練習がよさそうです。",
  chProp:"{n} が、これからどんな選手になりたいか相談してきました。",
  chLink:"{a} と {b}、いまは「{l}」です。", chNear:"周りで {n} も聞いています。", nearMany:"皆さんの気持ちが、ひとつになってきましたね。", nearCare:"皆さん、気にかけてくれていますね。", toScout:"コーチングはここまでです。{o}の様子を見に行きましょうか。", recallPrev:"前の任期は{c}で{w}勝{d}分{l}敗。「{t}」と呼ばれましたね。今期もよろしくお願いします。", recallFirst:"最初の{c}のこと、ときどき思い出します。あそこから、ずいぶん遠くまで来ましたね。", recallTotal:"これまでに{n}試合。監督の歩みを、ずっと隣で見てきました。", milestone:"通算{n}試合です。一つひとつの試合が、ここまで積み重なりました。",
  chReady:"大事な話を切り出してきました。性格は「{p}」です。", chMot:"いまは{m}です。",
  scStyle:"{s}が得意なチームです。",
  scAdv:"{w}はこちらのほうが上ですので、{a}のがよいと思います。",
  scNoAdv:"どの面でも相手が一枚上手のようです。KP と指示で揺さぶりましょう。",
  scPers:"相手監督は{p}のようです。",
  scRest:"相手は日程が詰まっていて、{n}を休ませるようです。",
  scKpTeam:"相手はチームで「{g}」戦い方をしてきそうです。",
  scKpOne:"相手の {n} の{g}に警戒しましょう。",
  scRare:"{n} は特別な力を秘めているようです。目を離さないでください。",
  scPillar:"{x} がチームの柱のようです。",
  scRoles:"まとめ役は {c}。セットプレーは {k} が蹴りそうです。",
  scUp:"全体の力はこちらが上回っています。落ち着いていけば勝てるはずです。",
  scDown:"相手は強豪です。粘り強く、チャンスを待ちましょう。",
  scEven:"力は互角です。細かい采配が勝負を分けそうです。",
  stadMoney:"資金がたまりました。", stadRep:"{r}で、クラブの評価が上がっています。",
  stad:"スタジアムを「{nm}」(収容 {cap}万人)に改修しませんか。費用は {c}億です{d}。",
  evSec:"選手を守るご判断、わたしは好きです。外への説明はお任せください。",
  reply:["……そうですか。","はい！","ふふ、ありがとうございます。","監督……うれしいです。"] });
Object.assign(SEC_LINES.s1,{
  cmInd:"今日は誰の練習を見てあげます？",
  cmMeet:"誰を呼び出しますか？",
  cmMeetSign:"誰を呼び出しますか？ 話したそうにしてる子がいますよ！",
  cmLounge:"選手同士でおしゃべりさせちゃいましょう！ 誰と誰にします？",
  cmLounge2:"{n} と、もう1人は誰にします？",
  cmTalk:"誰の様子を見に行きます？ 元気がない子ほど効きますよ！",
  cmTalkHurt:"{n} がケガしてます！ 手当てしてあげてください！",
  tiredMany:"みんなヘトヘトだって言ってます！ 今日は休ませてあげませんか？",
  chProp:"{n} が、これからどんな選手を目指すか相談に来ましたよ！",
  chLink:"{a} と {b}、いまは「{l}」ですよ！", chNear:"周りで {n} も聞き耳たててます！", nearMany:"わぁ、みんな乗ってきました！ いい雰囲気です！", nearCare:"みんな、心配してくれてますよ……！", toScout:"コーチング、おつかれさまです！ 次は{o}の偵察ですよ！", recallPrev:"前の任期は{c}で{w}勝{d}分{l}敗！ 「{t}」ですよ、監督！ 今期もいきましょう！", recallFirst:"最初の{c}、覚えてます？ あのころの監督、ちょっと緊張してましたよね！", recallTotal:"監督、もう{n}試合ですよ！ ずーっと一緒です！", milestone:"やった！ 通算{n}試合です！ お祝いしなきゃ！",
  chReady:"大事な話、切り出してきましたよ！ 性格は「{p}」です！", chMot:"いまは{m}です！",
  scStyle:"{s}が得意なチームみたいです！",
  scAdv:"{w}はこっちが上です！ {a}作戦でいきましょう！",
  scNoAdv:"うーん、どこを見ても相手のほうが上かも……。KP と指示でかき回しちゃいましょう！",
  scPers:"相手の監督は{p}みたいですよ！",
  scRest:"相手も日程がきついみたいで、{n}はお休みらしいです！",
  scKpTeam:"相手はチームで「{g}」戦い方をしてきそうです！",
  scKpOne:"相手の {n} の{g}、要注意です！",
  scRare:"{n}、なんだかただ者じゃない感じがします……！ 目を離さないでくださいね！",
  scPillar:"{x} がチームの柱です！",
  scRoles:"まとめ役は {c}！ セットプレーは {k} が蹴ってきそうです！",
  scUp:"全体の力はこっちが上です！ いつもどおりいけば勝てますよ！",
  scDown:"相手は強豪です！ でも粘ればチャンスは来ます、ファイトです！",
  scEven:"力は互角です！ 監督の采配の見せどころですね！",
  stadMoney:"資金がたまりましたよ！", stadRep:"{r}で、クラブの評判が上がってます！",
  stad:"スタジアムを「{nm}」(収容 {cap}万人)にしちゃいませんか！ 費用は {c}億です{d}！",
  evSec:"選手のこと、ちゃんと守るんですね！ 外の人にはわたしから上手く言っておきます！",
  reply:["そっかぁ……。","はい！","えへへ、ありがとうございます！","監督……すっごくうれしいです！"] });
Object.assign(SEC_LINES.s2,{
  cmInd:"個人練習の対象を指名してください。",
  cmMeet:"面談の対象を指名してください。",
  cmMeetSign:"面談の対象を指名してください。相談を希望する選手がいます。",
  cmLounge:"選手間の交流を設定します。2名を指名してください。",
  cmLounge2:"{n} と組ませる、もう1名を指名してください。",
  cmTalk:"ケアの対象を指名してください。不調の選手ほど効果が高いです。",
  cmTalkHurt:"{n} が負傷中。処置を推奨します。",
  tiredMany:"疲労を訴える選手が多数。休憩か軽めの練習を推奨します。",
  chProp:"{n} から、今後の方向性について相談です。",
  chLink:"{a} と {b}、現在「{l}」。", chNear:"{n} も周りで聞いています。", nearMany:"周囲が自発的に参加。チームの士気が上がっています。", nearCare:"周囲がフォローに回っています。立て直せます。", toScout:"コーチング終了。{o}の分析に移ります。", recallPrev:"前任期は{c}、{w}勝{d}分{l}敗。称号は「{t}」。今期の記録を始めます。", recallFirst:"最初の{c}の記録を見返しました。……監督は、確実に変わっています。", recallTotal:"通算{n}試合。記録は、すべて残してあります。", milestone:"通算{n}試合に到達。……区切りの数字です。記録しておきます。",
  chReady:"重要な相談を切り出してきました。性格は「{p}」。", chMot:"状態は{m}。",
  scStyle:"{s}を得意とするチームです。",
  scAdv:"{w}はこちらが上回っています。{a}のが合理的です。",
  scNoAdv:"すべての面で相手が上回っています。KP と指示で揺さぶる以外に手はありません。",
  scPers:"相手監督は{p}と見ています。",
  scRest:"相手は過密日程のため、{n}を温存する見込みです。",
  scKpTeam:"相手はチームで「{g}」戦い方を選ぶ可能性が高いです。",
  scKpOne:"警戒すべきは {n} の{g}。",
  scRare:"{n} には、データでは測れない力があります。注意を。",
  scPillar:"{x} が相手の軸です。",
  scRoles:"まとめ役は {c}。セットプレーは {k} が担当する見込みです。",
  scUp:"総合力はこちらが上。冷静に進めれば勝てます。",
  scDown:"総合力は相手が上。耐えて、好機を待つべきです。",
  scEven:"総合力は互角。采配の差が結果を分けます。",
  stadMoney:"資金が改修の目安に達しました。", stadRep:"{r}により、クラブの評価が上昇しています。",
  stad:"スタジアムを「{nm}」(収容 {cap}万人)に改修する提案です。費用は {c}億{d}。",
  evSec:"妥当な判断です。対外的な説明は、わたしが引き受けます。",
  reply:["……了解です。","はい。","……ありがとうございます。","……監督。うれしい、です。"] });
Object.assign(SEC_LINES.s3,{
  cmInd:"今日は誰の練習を見てあげる？",
  cmMeet:"誰を呼んで話をする？",
  cmMeetSign:"誰を呼んで話をする？ 話したそうな子がいるわよ。",
  cmLounge:"選手同士で話をさせてみましょ。誰と誰にする？",
  cmLounge2:"{n} と、もう1人は誰にする？",
  cmTalk:"誰の様子を見てあげる？ 元気のない子ほど効くわ。",
  cmTalkHurt:"{n} がケガをしてるの。手当てしてあげて。",
  tiredMany:"みんな疲れたって言ってるわ。今日はゆっくりさせてあげて。",
  chProp:"{n} が、どんな選手になりたいか相談に来たわ。",
  chLink:"{a} と {b}、いまは「{l}」ね。", chNear:"周りで {n} も聞いているわ。", nearMany:"あらあら、みんな集まってきたわね。いい空気よ。", nearCare:"みんな優しいわね。大丈夫よ。", toScout:"コーチングはおしまいね。{o}がどんなチームか、見に行きましょう。", recallPrev:"前の任期は{c}で{w}勝{d}分{l}敗。「{t}」だなんて、立派になったわね。", recallFirst:"最初の{c}のころ、覚えてる？ あのころのあなた、初々しかったわよ。", recallTotal:"もう{n}試合なのね。ずいぶん一緒に歩いてきたわ。", milestone:"通算{n}試合ね。おめでとう。ちゃんと見てたわよ。",
  chReady:"大事な話を切り出してきたわ。性格は「{p}」よ。", chMot:"いまは{m}ね。",
  scStyle:"{s}が得意なチームみたいね。",
  scAdv:"{w}はこちらのほうが上よ。{a}のがいいと思うわ。",
  scNoAdv:"どこを見ても相手のほうが少し上手みたい。KP と指示で揺さぶってみましょうか。",
  scPers:"相手の監督は{p}みたいよ。",
  scRest:"相手も日程が詰まっているのね。{n}は休ませるみたい。",
  scKpTeam:"相手はチームで「{g}」戦い方をしてきそうね。",
  scKpOne:"相手の {n} の{g}には気をつけてね。",
  scRare:"{n} は、何か特別なものを持っている気がするの。よく見ておいてね。",
  scPillar:"{x} がチームの柱みたいね。",
  scRoles:"まとめ役は {c}。セットプレーは {k} が蹴りそうよ。",
  scUp:"全体の力はこちらが上ね。落ち着いていけば大丈夫よ。",
  scDown:"相手は強豪ね。焦らず、チャンスを待ちましょう。",
  scEven:"力は互角ね。監督の采配次第よ。",
  stadMoney:"資金がたまったわね。", stadRep:"{r}で、クラブの評判が上がっているわ。",
  stad:"スタジアムを「{nm}」(収容 {cap}万人)にしてみない？ 費用は {c}億よ{d}。",
  evSec:"選手を守ったのね。外へはわたしが角が立たないように伝えておくわ。",
  reply:["あら、そう。","ええ。","ふふ、ありがとう。","監督……うれしいわ。"] });
/** 監督室の会話の問いかけ(秘書ごと。無ければ SEC_EVENTS の q) */
const SEC_EV_Q=[
  { s1:"差し入れ持ってきました！ どれにします？", s2:"差し入れです。どれにしますか。", s3:"差し入れを持ってきたの。どれがいい？" },
  { s1:"次の相手の資料、まとめちゃいましょうか？", s2:"次の相手の資料、まとめておきますか。", s3:"次の相手の資料、まとめておきましょうか？" },
  { s1:"今日のスタジアム、すっごい歓声でしたね！", s2:"今日の歓声は、今季でいちばん大きかったです。", s3:"今日のスタジアム、すごい歓声だったわね。" },
  { s1:"監督ってお休みの日、なにしてるんですか？", s2:"休日は何をしているんですか。……参考までに。", s3:"お休みの日は、何をしているの？" },
  { s1:"選手たちの写真、広報に使っていいですか？ いいのが撮れたんです！", s2:"選手の写真を広報に使う許可をください。", s3:"選手たちの写真、クラブの広報に使ってもいいかしら？" }
];
const secEvQ=(S,ev)=>{ const i=SEC_EVENTS.indexOf(ev), q=SEC_EV_Q[i]; return (q&&q[secOf(S).id])||ev.q; };

/* ---------- タグ(→docs/23) ----------
 * チームのタグは S.g.tags = [{ id, n:残りの試合 | null }]。育成と同じく任期ごと(newGrowth で空になる = 任期の終わりで全部クリア)
 * 選手のタグは S.g.pl[id].tags(第3段から付く)。効き目は tagK で1か所から読む */
const tagFxK=v=>{ const sg=v[0]==="-"?-1:1, k=TUNING.tag.str[v.slice(1)]||0; return 1+sg*k; };
/** タグの期限(数か、TUNING.grow の項目名 "graph.golden" など) */
const tagDur=T=>typeof T.dur==="string"?T.dur.split(".").reduce((o,k)=>o&&o[k],TUNING.grow):T.dur;
/** オンかオフの効き目(motLock など)を持つタグがあるか */
const tagOn=(S,key)=>((S.g&&S.g.tags)||[]).some(t=>TAGS[t.id]&&TAGS[t.id].fx&&TAGS[t.id].fx[key]==="on");
/** 全員を絶好調に固定するタグ(黄金期)があれば、ケガ以外の全員を絶好調に */
function motLockApply(S){ if(tagOn(S,"motLock"))for(const id in S.g.pl)if(S.g.pl[id].mot>0)S.g.pl[id].mot=4; }
/** チームのタグの効き目(掛け算)。無ければ 1 */
function tagK(S,key){
  let k=1; for(const t of (S.g&&S.g.tags)||[]){ const T=TAGS[t.id]; if(T&&T.fx&&T.fx[key]&&T.fx[key]!=="on")k*=tagFxK(T.fx[key]); }
  let pDone=false;
  for(const id of S.sq||[]){
    for(const t of (S.g&&S.g.pl[id]&&S.g.pl[id].tags)||[]){ const T=TAGS[t.id]; if(T&&T.teamFx&&T.teamFx[key])k*=tagFxK(T.teamFx[key]); }
    const pv=(TUNING.pers.fx[persIdOf(id)]||{})["team"+key[0].toUpperCase()+key.slice(1)]; if(pv&&!pDone){ k*=tagFxK(pv); pDone=true; }   // リーダー気質(→docs/40)。何人いても1人分
    const U=TAGS["u_"+id]; if(U&&U.teamFx&&U.teamFx[key])k*=tagFxK(U.teamFx[key]); }
  return k;
}
/** チームのタグを付ける。反対のタグは消し、同じタグは期限を延ばす。上限を超えたら残りがいちばん短いものを押し出す */
/** 系統の反対(→docs/23 §23.12) */
const TAG_FAM_OPP={ flowUp:"flowDown", flowDown:"flowUp", goalUp:"goalDown", goalDown:"goalUp" };
/** 系統の段(弱い → 強い)。強い段が付いている間は、弱い段で上書きしない(連勝して弱くなるのを防ぐ。→docs/69 A4) */
const TAG_FAM_ORD={ flowUp:["momentum","rush","march"], flowDown:["slump","mire","collapse"], goalUp:["scorer","sniff","machine"], goalDown:["dud","dud2"], tire:["tire1","tire2"] };
const famHas=(L,id)=>{ const T=TAGS[id], O=T&&T.fam&&TAG_FAM_ORD[T.fam]; if(!O)return false; const r=O.indexOf(id); return r>=0&&L.some(t=>O.indexOf(t.id)>r); };
/** 同じ系統の別の段と、反対の系統のタグを外す(段が上がる・入れ替わる) */
function famClear(L,T){ if(!T.fam)return; for(const t of L.slice()){ const U=TAGS[t.id]; if(U&&U!==T&&U.fam&&(U.fam===T.fam||U.fam===TAG_FAM_OPP[T.fam]))L.splice(L.indexOf(t),1); } }
function addTeamTag(S,id,out,quiet){
  const T=TAGS[id], L=S.g.tags||(S.g.tags=[]); if(!T||famHas(L,id))return;
  famClear(L,T);
  if(T.opp){ const j=L.findIndex(t=>t.id===T.opp); if(j>=0){ L.splice(j,1); out.push("🏷 「"+TAGS[T.opp].name+"」が消えた"); } }
  const cur=L.find(t=>t.id===id);
  if(cur){ cur.n=tagDur(T); return; }
  // 上限は keep(黄金期)を除いて数える。押し出すのも keep 以外から
  const cnt=L.filter(t=>!TAGS[t.id].keep);
  if(!T.keep&&cnt.length>=TUNING.tag.teamMax){
    const v=cnt.reduce((b,t)=>(t.n==null?1e9:t.n)<(b.n==null?1e9:b.n)?t:b,cnt[0]);
    out.push("🏷 「"+TAGS[v.id].name+"」が消えた"); L.splice(L.indexOf(v),1);
  }
  L.push({ id, n:tagDur(T) });
  noteTag(S,id);                                // COACHING NOTE(→docs/23 §23.10)
  if(T.fx&&T.fx.motLock==="on")motLockApply(S);
  if(!quiet)out.push("🏷 チームに「"+T.name+"」");
}
function dropTeamTag(S,id,out){
  const L=S.g.tags||[], j=L.findIndex(t=>t.id===id); if(j<0)return;
  L.splice(j,1); out.push(TAGS[id].endMsg||"🏷 「"+TAGS[id].name+"」が消えた");
}
/**
 * 試合のあとのタグ(afterMatchGrowth の最後に呼ぶ。付いたタグは次の試合から効く)
 *   ① 期限を1つ減らす ② 勝ち負けで消えるもの ③ 連勝・連敗で付くもの ④ 昇格・降格(リーグの最終節)
 */
function tagsAfterMatch(S,fx,res,out){
  const L=S.g.tags||(S.g.tags=[]);
  for(const t of L.slice()){
    const T=TAGS[t.id];
    if((T.endOn==="win"&&res.win)||(T.endOn==="lose"&&res.lose)){ dropTeamTag(S,t.id,out); continue; }
    if(T.step&&((T.stepOn==="lose"&&res.lose)||(T.stepOn==="win"&&res.win))){ out.push("🏷 「"+T.name+"」が「"+TAGS[T.step].name+"」に"); L.splice(L.indexOf(t),1); addTeamTag(S,T.step,out,true); continue; }   // 1段戻る(→docs/23 §23.12)
    if(t.n!=null&&--t.n<=0)dropTeamTag(S,t.id,out);
  }
  const st=S.g.streak||0;
  S.g.streak=res.win?Math.max(0,st)+1:res.lose?Math.min(0,st)-1:0;
  S.g.unb=res.lose?0:(S.g.unb||0)+1; S.g.wl=res.win?0:(S.g.wl||0)+1;   // 負けなし・勝ちなしの続き
  const C=TUNING.tag.chain, hasT=x=>(S.g.tags||[]).some(t=>t.id===x);
  if(S.g.unb===C.march&&!hasT("march"))addTeamTag(S,"march",out);
  else if(S.g.streak===C.rush&&!hasT("march"))addTeamTag(S,"rush",out);
  else if(S.g.streak===TUNING.tag.streak)addTeamTag(S,"momentum",out);
  if(S.g.wl===C.collapse&&!hasT("collapse"))addTeamTag(S,"collapse",out);
  else if(S.g.streak===-C.mire&&!hasT("collapse"))addTeamTag(S,"mire",out);
  else if(S.g.streak===-TUNING.tag.streak)addTeamTag(S,"slump",out);
  if(fx&&fx.kind==="league"&&S.league&&S.league.done===14&&S.divMove)addTeamTag(S,S.divMove>0?"promo":"releg",out);
  nationTitleCheck(S,res,out);                  // 国の称号(→docs/23 §23.3)
  comboCheck(S,out,res.oppSp);                  // コンビ(→docs/23 §23.3b)。相手の特別なコンビも手帳に(§23.13 E)
  autoTeamTags(S,fx,res,out);                   // 優勝の余韻・過密日程・サポーターの熱狂
  comboTagCheck(S,out);                         // 組み合わせで変わるタグ(→docs/23 §23.12 ②)
  uniqueCheck(S,out);                           // 条件で付く固有
  tagEventRoll(S);                              // ランダムに起きる出来事(HOME で答える)
  trainEventRoll(S);                            // 練習の出来事(スタジアム・施設の段で。→docs/26 §26.4)
  noteSeen(S);                                  // 見えているタグも手帳に
  playerVoiceRoll(S);                           // 選手の声(→docs/14 §14.79)
}
/** 見せるためのチームのタグ: 保存しているもの + 黄金期 + スポンサーの報酬(施設充実)。{ id, name, pol, desc, left } */
function teamTagsView(S){
  const v=[], g=S.g||{};
  for(const t of g.tags||[]){ const T=TAGS[t.id]; if(!T)continue;
    v.push({ id:t.id, title:T.kind==="title", left:t.n!=null?t.n+"試合":T.endOn==="win"?"勝つまで":T.endOn==="lose"?"負けるまで":"" }); }   // 称号は期限を出さない(任期中 = 実質ずっと。→docs/61 §61.3)
  v.sort((a,b)=>(b.title?1:0)-(a.title?1:0));   // 称号を先に
  const B=S.biz&&S.biz.boost, fac={};
  if(B)for(const e in B)if(B[e]>0&&SP_FAC_TAG[e]){ const id=SP_FAC_TAG[e], f=fac[id]||(fac[id]={ n:0, eff:[] });
    f.n=Math.max(f.n,B[e]); const ind=(typeof SP_IND!=="undefined"?SP_IND:[]).find(x=>x.eff===e); if(ind)f.eff.push(ind.effName); }
  for(const id in fac)v.push({ id, left:fac[id].n+"試合", desc:"スポンサーの報酬: "+fac[id].eff.join("・") });
  if(typeof oilMoney==="function"&&oilMoney(S))v.unshift({ id:"oil", left:"契約中" });   // レアスポンサー(→docs/23)
  const out=v.map(x=>Object.assign({ name:TAGS[x.id].name, pol:TAGS[x.id].pol, desc:TAGS[x.id].desc },x));
  for(const c of activeCombos(S)){ const C=COMBOS[c.id]; if(C)out.splice(out.filter(x=>x.title).length,0,{ id:"cb:"+c.id, name:C.name, pol:1, combo:true, left:"",
    desc:c.ids.map(x=>nameOf(CARDS[x])).join("・")+" の"+comboDesc(C) }); }
  return out;
}
/** 選手のタグ(見せる用)。第3段から付く */
function playerTagsView(S,id){
  const g=S.g&&S.g.pl[id]; if(!g)return [];
  const cb=activeCombos(S).filter(c=>c.ids.includes(id)&&COMBOS[c.id]).map(c=>({ id:"cb:"+c.id, name:COMBOS[c.id].name, pol:1, combo:true,
    desc:c.ids.map(x=>nameOf(CARDS[x])).join("・")+" の"+comboDesc(COMBOS[c.id]), left:"" }));
  const U=TAGS["u_"+id], uq=U?[{ id:"u_"+id, name:U.name, pol:1, unique:true, desc:U.desc, left:"" }]:[];
  for(const c of Object.values(COMBOS))if(c.special&&c.ids.includes(id)){ const k=TAGS["m_"+id]&&TAGS["m_"+id].combo===c.id?"m_"+id:"m_"+id+"~"+c.id, Mt=TAGS[k];
    if(Mt)uq.push({ id:k, name:Mt.name, pol:1, mate:true, desc:Mt.desc, left:"" }); }   // 仲間のタグ(→docs/23 §23.13 D)
  // 覚醒の兆しはタグにしない。5つめの★の点滅で見せる(どちらの兆しか分かるように。→docs/14 §14.202)
  return uq.concat(cb,(g.tags||[]).filter(t=>TAGS[t.id]).map(t=>({ id:t.id, name:TAGS[t.id].name, pol:TAGS[t.id].pol, unique:TAGS[t.id].kind==="unique", desc:TAGS[t.id].desc, left:t.n!=null?t.n+"試合":"", fame:TAGS[t.id].kind==="fame", bad:!!TAGS[t.id].bad })));
}

/* ---- チームの称号(→docs/23 §23.3) ---- */
/** 金色の3軸(または軸の強さ)から、クラブの称号の id */
function clubTitleOf(gold){ return "c_"+(gold.O?"O":"D")+(gold.S?"S":"P")+(gold.R?"R":"C"); }
/** 先発11人が同じ国籍なら、その国(称号のある国だけ)。ids … カードの id */
function nationOf(ids){
  if(!ids||ids.length<11)return null;
  const n=CARDS[ids[0]]&&CARDS[ids[0]].nat;
  return n&&TAGS["n_"+n]&&ids.slice(0,11).every(id=>CARDS[id]&&CARDS[id].nat===n)?n:null;
}
/** 国の称号の判定(試合のあと)。その国の11人で戦った試合を数え、from 試合目から確率で付く */
function nationTitleCheck(S,res,out){
  const nat=nationOf(res.starters); if(!nat)return;
  const N=TUNING.tag.nation, cnt=S.g.natN||(S.g.natN={}); cnt[nat]=(cnt[nat]||0)+1;
  const id="n_"+nat; if((S.g.tags||[]).some(t=>t.id===id)||cnt[nat]<N.from)return;
  const p=Math.min(N.max,N.step*(cnt[nat]-N.from+1))*(res.win?N.winK:1);
  if(mulberry32((S.seed^hashStr("nt:"+S.term+":"+S.played))>>>0)()>=p)return;
  addTeamTag(S,id,out,true);
  const me=typeof myTeam==="function"?myTeam(S).name:"わがクラブ";
  out.push("🏷 "+me+" は代表選手をそろえて起用することで、「"+TAGS[id].name+"」の再現といわれています");
}
/** 称号だけの能力の上乗せ(相手のクラブ。中身は applyTagStats) */
function applyTitleStats(def,tagIds){ return applyTagStats(def,tagIds,null,null); }
/** 自チームの称号の id(いま付いているもの) */
const myTitleIds=S=>((S.g&&S.g.tags)||[]).filter(t=>TAGS[t.id]&&TAGS[t.id].kind==="title").map(t=>t.id);
/**
 * 相手の称号(→docs/23 §23.7 の 4): 段4・5のクラブと Premier Div の相手は、クラブの称号を1つ持つ(先発の能力の強い側を対ごとに選ぶ)。
 * 先発11人が同じ国籍なら国の称号も
 */
function oppTitleIds(def,strong){
  const ids=[], xi=def.xi.map(s=>s.card);
  if(strong){ const av=k=>xi.reduce((a,c)=>a+c[k],0);
    ids.push(clubTitleOf({ O:av("off")>=av("def"), S:av("spd")>=av("pow"), R:av("tec")>=av("sta") })); }
  const nat=nationOf(xi.map(c=>c.id)); if(nat)ids.push("n_"+nat);
  return ids;
}

/* ---- 選手のタグ(→docs/23 §23.4) ---- */
const pTags=(S,id)=>(S.g&&S.g.pl[id]&&S.g.pl[id].tags)||[];
/** 選手のタグの効き目(掛け算) */
function playerTagK(S,id,key){
  let k=1; for(const t of pTags(S,id)){ const T=TAGS[t.id]; if(T&&T.fx&&T.fx[key]&&T.fx[key]!=="on")k*=tagFxK(T.fx[key]); }
  return k;
}
const pTagOn=(S,id,key)=>pTags(S,id).some(t=>TAGS[t.id]&&TAGS[t.id].fx&&TAGS[t.id].fx[key]==="on");
const pHas=(S,id,tid)=>pTags(S,id).some(t=>t.id===tid);
/** 選手のタグを付ける。反対のタグは消す・同じは期限を延ばす。汎用は playerMax まで、特性は1つ(付け替え) */
/** 選手の育成の記録(選手の調書の HISTORY。→docs/34 §34.4)。[試合の番号, 文]。新しいものが後ろで最大 8 件 */
function plHist(S,id,t){ const g=S.g&&S.g.pl[id]; if(!g)return; const L=g.hist||(g.hist=[]); L.push([S.played,t]); if(L.length>8)L.shift(); }
function addPlayerTag(S,id,tid,out){
  const T=TAGS[tid], g=S.g&&S.g.pl[id]; if(!T||!g)return;
  const L=g.tags||(g.tags=[]), nm=nameOf(CARDS[id]); if(famHas(L,tid))return;
  famClear(L,T);
  if(T.opp){ const j=L.findIndex(t=>t.id===T.opp); if(j>=0){ L.splice(j,1); out.push("🏷 "+nm+" の「"+TAGS[T.opp].name+"」が消えた"); } }
  // ゴシップが重なると問題児(→docs/23 §23.11)。付いている間にまた付いても1回と数える
  if(tid==="gossip"&&++pCnt(g).gos>=TUNING.tag.fame.gossipN&&!pHas(S,id,"trouble"))addPlayerTag(S,id,"trouble",out);
  const cur=L.find(t=>t.id===tid);
  if(cur){ cur.n=tagDur(T); return; }
  if(T.kind!=="fame"||!T.bad)plHist(S,id,"タグ「"+T.name+"」");
  if(T.kind==="trait"){ const j=L.findIndex(t=>TAGS[t.id]&&TAGS[t.id].kind==="trait"); if(j>=0){ out.push("🏷 "+nm+" の特性「"+TAGS[L[j].id].name+"」を付け替えた"); L.splice(j,1); } }
  else if(T.kind==="gen"){
    // 汎用は「任期まで続くもの」と「一過性(期限・条件で消える)」で別の枠。続くものは一過性に押し出されない(→docs/23 §23.1)
    const last=x=>x.dur==null&&!x.endOn, mine=L.filter(t=>TAGS[t.id]&&TAGS[t.id].kind==="gen"&&last(TAGS[t.id])===last(T));
    if(mine.length>=TUNING.tag.playerMax){
      if(last(T))return;                        // 続くものが埋まっていれば、新しい続くものは付かない(先に取ったものを残す)
      const v=mine.reduce((b,t)=>(t.n==null?1e9:t.n)<(b.n==null?1e9:b.n)?t:b,mine[0]);
      out.push("🏷 "+nm+" の「"+TAGS[v.id].name+"」が消えた"); L.splice(L.indexOf(v),1); }
  }
  L.push({ id:tid, n:tagDur(T) });
  noteTag(S,tid);                               // COACHING NOTE
  if(T.onAdd==="mot4"&&g.mot>0)g.mot=4;
  if(tid==="rebel"||tid==="gossip"||tid==="waiting")pCnt(g).bad=(pCnt(g).bad||0)+1;   // クライベイビーの判定
  out.push("🏷 "+nm+" に「"+T.name+"」");
}
function dropPlayerTag(S,id,tid,out){
  const L=pTags(S,id), j=L.findIndex(t=>t.id===tid); if(j<0)return;
  L.splice(j,1); out.push("🏷 "+nameOf(CARDS[id])+" の「"+TAGS[tid].name+"」が消えた");
}
/** 選手の数え(この任期): 出場・先発の連続・得点・キャプテン・KP の勝ち・ケガ・ケア・好採点の連続 */
const pCnt=g=>{ const c=g.c||(g.c={ app:0, startRun:0, startGoals:0, subGoals:0, cap:0, kpW:0, inj:0, care:0, rateRun:0, scored:false }); if(c.gos==null)c.gos=0; return c; };
/** 決勝か(大会の最後の段) */
const isFinal=fx=>!!(fx&&fx.kind==="cup"&&/決勝/.test(fx.label||"")&&!/準決勝/.test(fx.label||""));
/**
 * 試合のあとの選手のタグ(afterMatchGrowth の最後)。res に goals:{id:点}・rate:{id:採点}・mvp・kpEnd があれば使う。st0 … 試合の前の★の合計
 */
/* ---- 話題のタグ(→docs/23 §23.11) ---- */
/** お金の倍率。key = "gate"(入場料: スター)/ "sp"(スポンサー収入: スターと問題児)。SQUAD にいる人数ぶん掛け算 */
function fameK(S,key){
  // スターの掛け算は上限 starCap(×4)で止め、そのあとに問題児を掛ける(→docs/24 §24.6)
  const F=TUNING.tag.fame; let k=1, tr=1;
  for(const id of S.sq||[])for(const t of pTags(S,id)){
    if(t.id==="star"||(t.id==="laureate"&&key==="gate"))k*=F.star; else if(t.id==="trouble"&&key==="sp")tr*=F.trouble; }   // 受賞者も入場料に効く(→docs/37)
  return Math.min(F.starCap,k)*tr;
}
/** 大きな試合(ジャイアントキリング・大会の優勝・昇格)で活躍した選手をスターに。fame = { giant, titles, promo } */
function fameAfterMatch(S,res,out){
  const F=TUNING.tag.fame, f=res.fame;
  // スターは週刊誌に追われる: 試合のたびに starGossip の率でゴシップ(同じ任期に2回で問題児。→docs/24 §24.6)
  const rg=mulberry32((S.seed^hashStr("sg:"+S.term+":"+S.played))>>>0);
  for(const id of S.sq)if(pHas(S,id,"star")&&rg()<F.starGossip)addPlayerTag(S,id,"gossip",out);
  if(!f)return;
  const n=Math.max(f.giant?F.giantN:0,f.titles?F.titleN:0,f.promo?F.promoN:0); if(!n)return;
  const why=f.promo?"昇格":f.titles?"優勝":"ジャイアントキリング", goals=res.goals||{}, rate=res.rate||{};
  // 活躍: MVP → 得点 → 採点の順。得点も採点も無ければ(検証の試合など)出場した順
  const sc=id=>(id===res.mvp?100:0)+(goals[id]||0)*10+(rate[id]||0);
  const cand=(res.played||[]).filter(id=>S.sq.includes(id)&&S.g.pl[id]&&!pHas(S,id,"star")).sort((a,b)=>sc(b)-sc(a));
  for(const id of cand.slice(0,n)){ addPlayerTag(S,id,"star",out); out[out.length-1]+="("+why+"の立役者)"; }
}
function playerTagsAfterMatch(S,fx,res,out,st0){
  const P=TUNING.tag.player, played=res.played||[], starters=res.starters||[], goals=res.goals||{}, fin=isFinal(fx);
  const tOff=[];   // 疲れが抜けて消えたタグの知らせ。休養のあとは何人もいるので、2人以上なら1行にまとめる(→docs/72 §72.9)
  for(const id of S.sq){
    const g=S.g.pl[id]; if(!g)continue;
    const c=pCnt(g), was=pTags(S,id).slice(), on=played.includes(id), st=starters.includes(id), gl=goals[id]||0;
    // ① 期限を減らす・出場で消える
    for(const t of was){ const T=TAGS[t.id]; if(!T)continue;
      if(T.endOn==="played"&&on){ dropPlayerTag(S,id,t.id,out); if(t.id==="waiting")addPlayerTag(S,id,"burst",out); continue; }
      if(t.n!=null&&--t.n<=0)dropPlayerTag(S,id,t.id,out); }
    // ② 数える
    if(on)c.app++;
    c.startRun=st?c.startRun+1:0;
    if(st)c.startGoals+=gl; else if(on)c.subGoals+=gl;
    if(st&&S.roles&&S.roles.cap===id)c.cap++;
    if(res.kpEnd===id&&res.win)c.kpW++;
    if((res.inj||[]).includes(id))c.inj++;
    // ③ 付く
    // 任期まで続くタグは、任期に1回だけ(消えたり付かなかったりしても、同じ条件でくり返し付けない)
    const got=c.got||(c.got={}), add=tid=>{ if(!got[tid]&&!pHas(S,id,tid)){ got[tid]=true; addPlayerTag(S,id,tid,out); } };
    if(c.inj>=P.injN)add("injProne");
    if((g.bench||0)===P.rebel)addPlayerTag(S,id,"rebel",out); else if((g.bench||0)===P.wait)addPlayerTag(S,id,"waiting",out);   // 出場なしがちょうどその数になった試合で
    if(st0&&CARDS[id].age<=P.rookieAge&&g.is+g.ss>(g.stL!=null?g.stL:st0[id]))addPlayerTag(S,id,"growth",out);
    g.stL=g.is+g.ss;   // 次の試合のあとに比べる(COACHING で上がった★も数える。→docs/69 A14)
    if(c.app>=P.bandiera&&!S.g.bandiera){ S.g.bandiera=id; add("bandiera"); }   // チームに1人
    if(c.subGoals>=P.superSub)add("supersub");
    if(c.startGoals>=P.ace)add("ace");
    if(c.cap>=P.pillar)add("pillar");
    if(c.kpW>=P.kpWin)add("strat");
    if(c.startRun===P.iron)addPlayerTag(S,id,"iron",out);
    // 段が上がる選手のタグ(→docs/23 §23.12 ①)。得点: 得点感覚 → ゴールの嗅覚 → 量産体制 / 不発 → 決定力不足
    const CH=TUNING.tag.chain;
    c.gRun=gl>0?(c.gRun||0)+1:on?0:(c.gRun||0);
    if(gl>0)addPlayerTag(S,id,c.gRun>=3?"machine":c.gRun===2?"sniff":"scorer",out);
    c.dry=gl>0?0:st&&CARDS[id].pos==="FW"?(c.dry||0)+1:(c.dry||0);
    if(c.dry===CH.dud2)addPlayerTag(S,id,"dud2",out); else if(c.dry===CH.dud)addPlayerTag(S,id,"dud",out);
    c.scored=gl>0;
    // 疲れ: 重い疲れの続き → 疲労の蓄積 → オーバーワーク → そのままケガで ケガがち。疲れが抜けると消える。鉄人・ベテランは付かない
    // 疲れのタグは、たまる疲れの段で付け外し(段2 疲労の蓄積 / 段3 オーバーワーク。→docs/72 §72.4)
    //   消えるのは一つ下の段まで抜けたとき(段の境目で付いたり消えたりしない)
    const lv=loadLv(g), had=pHas(S,id,"tire2")?2:pHas(S,id,"tire1")?1:0, want=lv>=3?2:lv>=2?Math.max(1,had===2&&lv>=2?2:1):lv>=1&&had?Math.min(had,1):0;
    const tid=["","tire1","tire2"][want]; g.lt=want;
    if(want!==had){ const o=want?out:[]; for(const t of pTags(S,id).slice())if(TAGS[t.id]&&TAGS[t.id].endOn==="rested")dropPlayerTag(S,id,t.id,o); if(tid)addPlayerTag(S,id,tid,out); if(!want&&o.length)tOff.push(o); }
    if(pHas(S,id,"tire2")&&(res.inj||[]).includes(id))add("injProne");
    // ゾーン: 絶好調が続く
    c.hot=g.mot===4?(c.hot||0)+1:0;
    if(c.hot===CH.zone)addPlayerTag(S,id,"zone",out);
    if(res.volt){ const V=TUNING.volt.tag;   // 会場の熱のタグ(→docs/78 §78.7)
      if(res.volt.turn.includes(id)&&!S.g.blaze){ S.g.blaze=id; add("blaze"); }
      if(res.volt.hold.includes(id)){ c.hold=(c.hold||0)+1; if(c.hold>=V.need)add("douse"); } }
    if(fin&&gl>0)add("bigstage");
    if(CARDS[id].rc&&g.is>=TUNING.rc.starIs)add("rising");   // ルーキーカードが育った(→docs/43 B)
    if(fin&&res.mvp===id&&fx&&COMPS[fx.comp]&&/^[SA]$/.test(COMPS[fx.comp].grade))addPlayerTag(S,id,"mvp",out);
    // ④ 特性: そのポジションで好採点が続く
    const r=res.rate&&res.rate[id];
    c.rateRun=st&&r!=null&&r>=P.rateMin?c.rateRun+1:st?0:c.rateRun;
    if(c.rateRun>=P.rateN&&!pTags(S,id).some(t=>TAGS[t.id].kind==="trait")){
      const i=S.sq.indexOf(id), f=(FORMS[S.form]||[])[i], l=(S.layout&&S.layout[id])||f, role=i===0?"GK":l?posAt(l[0],l[1]):null;   // 盤面の位置(無ければ陣形の枠)
      // 勝手に付けず、HOME で4択(いちばん合う特性・ほかの2つ・付けない。→docs/23 §23.13 B)。答えるまで次は出ない
      const opts=role&&!S.g.prop?traitOptions(S,id,role):[];
      if(opts.length){ S.g.prop={ id, opts, src:"rate", role }; out.push("🏷 "+nameOf(CARDS[id])+" の "+role+" での動きが評判に"); c.rateRun=0; }
    }
    if(pTagOn(S,id,"motLock")&&g.mot>0)g.mot=4;
  }
  if(tOff.length>=2)out.push("🏷 "+tOff.length+"人の疲れが抜けた"); else for(const o of tOff)out.push(...o);
}
/**
 * 組み合わせで変わるタグ(→docs/23 §23.12 ②)。チーム: ムードメーカー + 流れの上 → 一体感。
 * 選手: スター + 大舞台に強い → スーパースター / 成長期 + 得点の上 → 覚醒の予感 / 反抗期 + ゴシップ → 騒動(元の2つはまとまる)
 */
function comboTagCheck(S,out){
  const L=S.g.tags||[], up=L.some(t=>TAGS[t.id]&&TAGS[t.id].fam==="flowUp");
  if(up&&!L.some(t=>t.id==="unity")&&S.sq.some(id=>pHas(S,id,"mood")))addTeamTag(S,"unity",out);
  for(const id of S.sq){ const g=S.g.pl[id]; if(!g)continue;
    const fam=f=>pTags(S,id).some(t=>TAGS[t.id]&&TAGS[t.id].fam===f), quiet=[];
    if(pHas(S,id,"star")&&pHas(S,id,"bigstage")&&!pHas(S,id,"showman")){ dropPlayerTag(S,id,"bigstage",quiet); addPlayerTag(S,id,"showman",out); }
    if(pHas(S,id,"growth")&&fam("goalUp")&&!pHas(S,id,"awaken")){ dropPlayerTag(S,id,"growth",quiet); addPlayerTag(S,id,"awaken",out); }
    if(pHas(S,id,"rebel")&&pHas(S,id,"gossip")){ dropPlayerTag(S,id,"rebel",quiet); dropPlayerTag(S,id,"gossip",quiet); addPlayerTag(S,id,"turmoil",out); } }
}
/** 加入(SQUAD と交代で入った選手): 若手は ROOKIE、熟練はベテラン */
function joinTags(S,id,out){
  const P=TUNING.tag.player, c=CARDS[id]; if(!c||!S.g||!S.g.pl[id])return;
  if(c.age<=P.rookieAge)addPlayerTag(S,id,"rookie",out);
  else if(c.age>=P.vetAge)addPlayerTag(S,id,"veteran",out);
  if(S.played>=TUNING.grow.join.from&&c.rar!=="A"&&teamStarAvg(S,id)>=1)addPlayerTag(S,id,"newcomer",out);   // 途中加入の伸びしろ(→docs/55 案C)
}
/** 先発の個人能力の★の平均(伸びしろの選手を除く) */
function teamStarAvg(S,skip){ const xs=S.sq.slice(0,11).filter(id=>id!==skip&&S.g.pl[id]&&!pHas(S,id,"newcomer")).map(id=>S.g.pl[id].is); return xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0; }
/** 伸びしろ: チームの★の平均(切り捨て)に届いたら外す */
/**
 * 絆は呼ばないと少しずつ薄れる(→docs/58 §58.8 C12)。COACHING などで絆が上がった試合から数えて、
 * 控えは decay.bench、先発は decay.starter 試合ごとに −1。信頼の段が下がったときだけ知らせる
 */
function bondDecay(S,out){
  const D=TUNING.term.bondDecay, xi=new Set(S.sq.slice(0,11));
  for(const id in S.g.pl){ const g=S.g.pl[id];
    if(g.callAt==null||(g.bond||0)>(g.bondSeen||0))g.callAt=S.played;
    const n=xi.has(id)?D.starter:D.bench;
    if((g.bond||0)>0&&S.played-g.callAt>=n){ const lv=trustLv(g); g.bond--; g.callAt=S.played;
      if(trustLv(g)<lv&&CARDS[id])out.push(nameOf(CARDS[id])+" との距離が、少し離れた"); }
    g.bondSeen=g.bond||0; }
}
function newcomerCheck(S,out){ for(const id in S.g.pl)if(pHas(S,id,"newcomer")&&S.g.pl[id].is>=Math.floor(teamStarAvg(S,id)))dropPlayerTag(S,id,"newcomer",out); }
/** その選手にいちばん合う特性(role … いまのポジション。無ければカードのポジション)。カードの型 → 当たらなければ能力の近さ(→docs/23 §23.13 B) */
function bestTrait(S,id,role){
  const c=CARDS[id], roles=role?[role]:(c.roles||[c.pos]), ok=k=>TAGS[k]&&TAGS[k].kind==="trait"&&TAGS[k].pos.some(p=>roles.includes(p));
  const pt=c.ptype&&PT_TRAIT[c.ptype]?"t_"+PT_TRAIT[c.ptype]:null; if(pt&&ok(pt))return pt;
  const g=growCard(S,c), sc=k=>TAGS[k].stat.reduce((a,x)=>a+x.st.reduce((b,st)=>b+(g[st]||0),0)/x.st.length,0);
  const ks=Object.keys(TAGS).filter(ok); return ks.sort((a,b)=>sc(b)-sc(a))[0]||null;
}
/** 特性の候補3つ: いちばん合う特性 + ほかの2つ(そのポジション → 同じグループ)。今の特性は出さない */
function traitOptions(S,id,role){
  const c=CARDS[id], roles=role?[role]:(c.roles||[c.pos]), have=pTags(S,id).map(t=>t.id), best=bestTrait(S,id,role);
  const ks=Object.keys(TAGS).filter(k=>TAGS[k].kind==="trait"&&!have.includes(k)&&k!==best);
  const own=ks.filter(k=>TAGS[k].pos.some(p=>roles.includes(p))), grp=ks.filter(k=>!own.includes(k)&&TAGS[k].grp.includes(c.pos));
  const rng=mulberry32((S.seed^hashStr("prop:"+S.term+":"+S.played+":"+id))>>>0), sh=a=>a.map(x=>[rng(),x]).sort((p,q)=>p[0]-q[0]).map(x=>x[1]);
  return (best&&!have.includes(best)?[best]:[]).concat(sh(own),sh(grp)).slice(0,3);
}
/** 選手からの提案に答える(i … 候補の番号。null なら見送る) */
function answerProposal(S,i){
  const P=S.g.prop; if(!P)return [];
  const out=[]; S.g.prop=null;
  if(i!=null&&P.opts[i])addPlayerTag(S,P.id,P.opts[i],out);
  else out.push(nameOf(CARDS[P.id])+(P.src==="rate"?" の特性は付けなかった":" の提案は見送った"));
  return out;
}
/**
 * 称号と選手のタグの能力の上乗せを、試合に渡すカードに足す(写しを作る。1つの能力は statCap、MVP がいれば statCapX まで)。
 * S … 自チームのとき(選手のタグ・特性も足す)。fx … 決勝の判定
 */
function applyTagStats(def,tagIds,S,fx,combos){
  const T=TUNING.tag, xiIds=def.xi.map(s=>s.card.id), nat=nationOf(xiIds), fin=isFinal(fx);
  // コンビ: メンバーが全員先発のとき、メンバーに試合の中の倍率を渡す(メンバーがそろってピッチにいるあいだだけ効く。→docs/23 §23.13)
  const cmb={}; for(const c of combos||(S?activeCombos(S):[]))if(COMBOS[c.id]&&c.ids.every(x=>xiIds.includes(x)))c.ids.forEach(x=>{ (cmb[x]=cmb[x]||[]).push({ id:c.id, ids:c.ids, fx:comboFx(COMBOS[c.id]) }); });
  const team=tagIds.map(id=>TAGS[id]).filter(t=>t&&t.stat&&(t.sub!=="nation"||t.nat===nat));
  const hit=(who,pos)=>!who||who==="all"||who===pos||(who==="FM"&&(pos==="FW"||pos==="MF"))||(who==="DM"&&(pos==="DF"||pos==="MF"));
  const boost=(c,start,role)=>{ const add={}; let cap=T.statCap;
    const put=x=>{ for(const k of x.st)add[k]=(add[k]||0)+(x.neg?-1:1)*T.stat[x.k]; };
    // カードが持つ固有(どの任期でも・相手のときも)は裏のパラメータ: 能力の数字は変えず、試合の中の効きに掛ける(→docs/32 §32.10)
    const U=TAGS["u_"+c.id], ufx={}; if(U&&U.ufx)for(const x of U.ufx)for(const k of x.st)ufx[k]=(ufx[k]||1)+T.stat[x.k]*T.uniqK;
    const when=x=>!(x.when==="start"&&!start)&&!(x.when==="sub"&&start)&&!(x.when==="final"&&!fin)&&!(x.when==="hot"&&c.gm!==4)&&!(x.when==="cold"&&!(c.gm<=2));
    // 固有の持ち味(ATLE。→docs/23 §23.14): 能力の上乗せ(決勝・途中出場・好不調)と、特性の上位互換(型の特性がいつも効き、上乗せが一段大きい)
    if(U&&U.ustat)for(const x of U.ustat)if(when(x))put(x);
    const TU=U&&U.traitUp?TAGS["t_"+U.traitUp]:null, tuOn=!!(TU&&start&&role&&TU.pos.includes(role));
    if(tuOn)for(const x of TU.stat)put(Object.assign({},x,{ k:x.k==="s"?"m":"l" }));
    for(const t of team)for(const x of t.stat)if(hit(x.who,c.pos))put(x);
    if(S)for(const tg of pTags(S,c.id)){ const P=TAGS[tg.id]; if(!P||!P.stat)continue;
      if(P.kind==="trait"&&!(start&&role&&P.pos.includes(role)))continue;
      if(tuOn&&P===TU)continue;   // 上位互換が効いているときは、同じ特性を二重に足さない
      if(P.capX)cap=T.statCapX;
      for(const x of P.stat)if(when(x))put(x); }
    // 野心家: 決勝と格上の相手で能力すべて +(→docs/40)
    if(S&&start){ const pf=TUNING.pers.fx[persIdOf(c.id)]; if(pf&&pf.big&&(fin||(fx&&fx.opp&&TEAMS[fx.opp]&&tierOf(fx.opp)>=S.grade+2)))put({ st:ALL6, k:pf.big }); }
    // 効いている特性の印(試合の処理と映像が、特性に合った動きをする。→docs/30)
    const tr=tuOn?TU:S&&start&&role?pTags(S,c.id).map(tg=>TAGS[tg.id]).find(P=>P&&P.kind==="trait"&&P.pos.includes(role)):null;
    const cb=start&&cmb[c.id]||null;
    const lk=!!(U&&U.linkUp), mk=S?pTags(S,c.id).map(tg=>TAGS[tg.id]&&TAGS[tg.id].mark).filter(Boolean):[];   // mk … 会場の熱のタグ(→docs/78)
    if(!Object.keys(add).length&&!tr&&!Object.keys(ufx).length&&!cb&&!lk&&!mk.length)return c;
    const o=Object.assign({},c); for(const k in add)o[k]=clamp(o[k]+Math.max(-cap,Math.min(cap,add[k])),1,STAT_MAX);
    if(Object.keys(ufx).length)o.ufx=ufx;
    if(tr)o.trait=Object.keys(TAGS).find(k=>TAGS[k]===tr).slice(2);
    if(cb)o.cmb=cb;
    for(const k of mk)o[k]=true;
    if(lk)o.linkUp=true;   // つなぎ役(試合の linkLv で1段上に。→docs/23 §23.14)
    return o; };
  def.xi.forEach((s,i)=>{ s.card=boost(s.card,true,i===0?"GK":posAt(s.h,s.x)); });
  def.bench=def.bench.map(c=>boost(c,false,null));
  return def;
}

/* ---- コンビ(→docs/23 §23.13) ---- */
/** 先発のポジション(盤面の位置。無ければ陣形の枠) */
function xiRoles(S){
  const f=FORMS[S.form]||[], r={};
  S.sq.slice(0,11).forEach((id,i)=>{ const l=(S.layout&&S.layout[id])||f[i]; r[id]=i===0?"GK":l?posAt(l[0],l[1]):null; });
  return r;
}
/** 選手の特性(t_ を除いた id)。そのポジションで効いているときだけ */
function trOf(S,id,role){ const t=pTags(S,id).map(x=>x.id).find(k=>TAGS[k]&&TAGS[k].kind==="trait"); return t&&role&&TAGS[t].pos.includes(role)?t.slice(2):null; }
const sideOf=r=>r&&/^[LR]/.test(r)?r[0]:null;
/**
 * コンビを探す。xi … 先発の id、role … id → ポジション、tr(id) … その選手の効いている特性(null は無し。"*" はどの特性にも当たる = 相手)
 * 特別なコンビ(組の全員が先発)と型のコンビ(特性とポジション)。数の上限なし、1つのコンビは1組
 */
function findCombos(xi,role,tr,onlySp){
  const res=[];
  for(const C of Object.values(COMBOS)){
    if(C.special){ if(C.ids.every(x=>xi.includes(x)))res.push({ id:C.id, ids:C.ids.slice() }); continue; }
    if(onlySp)continue;
    const ok=(m,id)=>{ const r=role[id], t=tr(id); if(!r||(m.pos&&!m.pos.includes(r)))return false;
      return t==="*"?m.tr.some(k=>TAGS["t_"+k].pos.includes(r)):!!t&&m.tr.includes(t)&&TAGS["t_"+t].pos.includes(r); };
    const go=(k,cur)=>{
      if(k===C.mem.length){ if(C.side){ const sd=sideOf(role[cur[0]]); if(!sd||cur.some(id=>sideOf(role[id])!==sd))return null; } return cur.slice(); }
      for(const id of xi)if(!cur.includes(id)&&ok(C.mem[k],id)){ cur.push(id); const r=go(k+1,cur); if(r)return r; cur.pop(); }
      return null; };
    const got=go(0,[]); if(got)res.push({ id:C.id, ids:got });
  }
  return res;
}
/** 自チームのいまの先発で発動するコンビ */
/** あと1人でそろう特別なコンビ(SQUAD のタグの一覧。→docs/23 §23.15)。先発に1人だけ足りない組と、その1人 */
function nearCombos(S){
  if(!S||!S.g)return [];
  const xi=new Set(S.sq.slice(0,11)), act=new Set(activeCombos(S).map(c=>c.id)), out=[];
  for(const k in COMBOS){ const C=COMBOS[k]; if(!C.special||act.has(k))continue;
    const miss=C.ids.filter(id=>!xi.has(id)); if(miss.length===1)out.push({ id:k, miss:miss[0] }); }
  return out;
}
/** そのコンビを見たことがあるか(自分で発動した・相手で見た。COACHING NOTE と同じ記録) */
const comboSeen=(S,k)=>!!(S&&S.note&&S.note["cb:"+k]);
function activeCombos(S){
  if(!S||!S.g)return [];
  const role=xiRoles(S), xi=S.sq.slice(0,11).filter(id=>S.g.pl[id]);
  return findCombos(xi,role,id=>trOf(S,id,role[id]));
}
/** 試合のあと: 発動したコンビを手帳に(回数を数える)。初めてのときは知らせる。opp … 相手の先発でそろった特別なコンビ(→docs/23 §23.13 E) */
function comboCheck(S,out,opp){
  for(const c of activeCombos(S)){ const k="cb:"+c.id, first=!(S.note&&S.note[k]); noteTag(S,k);
    if(first)out.push("🏷 "+c.ids.map(x=>nameOf(CARDS[x])).join("・")+" のコンビ「"+COMBOS[c.id].name+"」が発動した"); }
  for(const c of opp||[]){ const C=COMBOS[c.id]; if(!C||!C.special)continue;
    const k="cb:"+c.id, first=!(S.note&&S.note[k]); noteTag(S,k);
    if(first){ S.note[k].opp=true; out.push("🏷 相手の "+C.ids.map(x=>nameOf(CARDS[x])).join("・")+" のコンビ「"+C.name+"」を見た"); } }
}
/** 相手のコンビ: 特別なコンビはカードがそろえば。強い相手(段4以上)は型のコンビを1〜2つ持つとみなす(ポジションが合うもの) */
function oppCombos(def,tier){
  const xi=def.xi.map(s=>s.card.id), role={};
  def.xi.forEach((s,i)=>{ role[s.card.id]=i===0?"GK":posAt(s.h,s.x); });
  const O=TUNING.tag.combo.opp, sp=findCombos(xi,role,()=>null,true);
  if(!(tier>=O.tier))return sp;
  const kinds=findCombos(xi,role,()=>"*").filter(c=>!COMBOS[c.id].special), n=O.n[Math.min(O.n.length-1,tier-O.tier)];
  const rng=mulberry32(hashStr("oc:"+(def.id||"")+":"+xi.join(","))>>>0);
  return sp.concat(kinds.map(c=>[rng(),c]).sort((a,b)=>a[0]-b[0]).slice(0,n).map(x=>x[1]));
}

/* ---- 固有タグ(→docs/23 §23.4)---- */
/** 選手の固有(カードが持つもの → 条件で付いたもの) */
const cardUnique=id=>TAGS["u_"+id]?"u_"+id:null;
/** 条件で付く固有(試合のあと)。チームに1人ずつ。カードの固有を持つ選手には付かない */
function uniqueCheck(S,out){
  const U=TUNING.tag.unique, sq=S.sq.filter(id=>S.g.pl[id]), got=S.g.uq||(S.g.uq={});
  const has=id=>cardUnique(id)||pTags(S,id).some(t=>TAGS[t.id].kind==="unique");
  const give=(tid,id)=>{ if(got[tid]||!id||has(id))return; got[tid]=id; addPlayerTag(S,id,tid,out); };
  // 神の子・イル・プリンチペ・クライベイビーは 2026-12-08 からカードの固有(→docs/23 §23.14)。条件で付くのは下部組織の至宝だけ
  for(const id of sq){
    if(CARDS[id].age<=U.academyAge&&S.g.pl[id].is>=5)give("academy",id); }
}
/* ---- 自動で付くチームのタグ・出来事(→docs/23 §23.2) ---- */
function autoTeamTags(S,fx,res,out){
  // 優勝の余韻: この試合で大会を取った
  const n=(S.titles||[]).length; if(S.g.titleN!=null&&n>S.g.titleN)addTeamTag(S,"afterglow",out); S.g.titleN=n;
  // 過密日程: カップの試合が続いた / カップ以外の試合で消える
  S.g.cupRun=fx&&fx.kind==="cup"?(S.g.cupRun||0)+1:0;
  if(!S.g.cupRun)dropTeamTag(S,"crowded",out);
  else if(S.g.cupRun===TUNING.tag.crowd)addTeamTag(S,"crowded",out);
  // サポーターの熱狂: ファンが節目を越えた
  if(S.biz){ const f=S.biz.fans, i=TUNING.tag.fever.filter(v=>f>=v).length; if(S.g.feverN!=null&&i>S.g.feverN)addTeamTag(S,"fever",out); S.g.feverN=i; }
}
/** 出来事を起こすか(試合のあと)。答えるまで次は起きない */
function tagEventRoll(S){
  if(S.g.tev||S.termOver)return;
  // 出来事の続き(→docs/57): 時が来た種があれば、それを先に。選手が SQUAD にいなければ種は消える
  const sd=S.g.seeds||[], due=sd.findIndex(x=>x.at<=S.played);
  if(due>=0){ const x=sd.splice(due,1)[0], ev=TAG_EVENTS.find(e=>e.k===x.k); if(ev&&(!ev.p||(x.id&&S.sq.includes(x.id)))){ S.g.tev={ k:ev.k, id:ev.p?x.id:null }; return; } }
  const r=mulberry32((S.seed^hashStr("tev:"+S.term+":"+S.played))>>>0);
  if(r()>=TUNING.tag.event.p)return;
  const sq=S.sq.filter(id=>S.g.pl[id]&&S.g.pl[id].mot>0);
  // pick … 選ぶ選手(inj = ケガをしたことがある / cap = キャプテン)。当てはまる選手がいない出来事は選ばない(→docs/23 §23.12 ③)
  const who=e=>e.pick==="inj"?sq.filter(id=>pCnt(S.g.pl[id]).inj>0):e.pick==="cap"?sq.filter(id=>S.roles&&S.roles.cap===id):sq;
  const nx=typeof upcoming==="function"?(upcoming(S,2)||[])[1]:null;   // まだ日程を進める前なので、次の試合は2つ目
  const base=TAG_EVENTS.filter(e=>!e.tr&&!e.chain&&(!e.p||who(e).length)&&(e.k!=="trip"||(nx&&nx.home===false)));   // 遠征の話は、次がアウェイのときだけ
  if(!base.length)return;
  const ev=base[Math.floor(r()*base.length)], pool=who(ev);
  S.g.tev={ k:ev.k, id:ev.p&&pool.length?pool[Math.floor(r()*pool.length)]:null };
}
/** 練習の出来事(→docs/26 §26.4)。スタジアム・施設の段で起きる出来事が変わり、段の高いものほど選ばれやすい */
const trEvOk=(S,e)=>{ const B=S.biz||{ stad:1, fac:{} }; return Object.keys(e.need).every(k=>k==="stad"?(B.stad||1)>=e.need.stad:((B.fac||{})[k]||0)>=e.need[k]); };
function trainEventRoll(S){
  if(S.g.tev||S.termOver||S.g.evTrain!=null)return;
  const r=mulberry32((S.seed^hashStr("trev:"+S.term+":"+S.played))>>>0);
  if(r()>=TUNING.grow.trainEvP)return;
  const c=TAG_EVENTS.filter(e=>e.tr&&trEvOk(S,e)); if(!c.length)return;
  let x=r()*c.reduce((a,e)=>a+e.w,0), ev=c[c.length-1];
  for(const e of c){ if(x<e.w){ ev=e; break; } x-=e.w; }
  const tr=Array.isArray(ev.tr)?ev.tr[Math.floor(r()*ev.tr.length)]:ev.tr;
  S.g.tev={ k:ev.k, id:null, tr };
}
const tagEventOf=S=>S.g&&S.g.tev?TAG_EVENTS.find(e=>e.k===S.g.tev.k):null;
const tagEventText=(S,ev)=>ev.q.split("{n}").join(S.g.tev.id?nameOf(CARDS[S.g.tev.id]):"").split("{t}").join(S.g.tev.tr||"");
/**
 * 会話・出来事の答えへのリアクション(→docs/14 §14.165)。効果は通知で出すので、ここは純粋な会話の言葉だけ。
 * SEC_EV_RX[秘書][会話の番号][答えの番号] / TAG_EV_RX[出来事] = 選手の言葉 [答えごと](sec:true は秘書が答える → [秘書][答え])
 */
const SEC_EV_RX={
  s0:[["かしこまりました。少し濃いめに淹れてきますね。","紅茶ですね。いい茶葉があるんです、すぐにお持ちします。","承知しました。休憩のときは、いつでもお声がけください。"],
      ["お任せください。対戦の傾向も添えておきますね。","さすがです。必要な資料があれば、いつでもおっしゃってください。"],
      ["そんな……。でも、そう言っていただけると励みになります。","ええ、本当に。みんな、いい顔をしていました。","監督らしいですね。私も、もっとお役に立てるよう頑張ります。"],
      ["お休みの日まで……。たまには息抜きもしてくださいね。","いいですね。今度、おすすめの喫茶店をお教えします。","まあ。……少し気になってしまいます。"],
      ["はい。選手たちの一番いい表情を選んでおきます。","ありがとうございます。広報の方にもそうお伝えしますね。","承知しました。撮影は練習の邪魔にならない日にいたします。"]],
  s1:[["了解です！とびきり美味しいの淹れてきますね！","紅茶派なんですね！私もです、えへへ。","わかりました！おなかが空いたら言ってくださいね！"],
      ["はーい！見やすくまとめちゃいます！","さっすが監督！でも、困ったらいつでも呼んでくださいね！"],
      ["わ、私ですか！？ えへへ……照れちゃいます！","ですよね！みんな、ほんとにかっこよかったです！","おおっ、燃えてますね！私も一緒に上を目指します！"],
      ["えーっ、お休みの日もですか！？ 今度は息抜きしましょうよ！","いいなぁ！おすすめのパン屋さん、教えちゃいますね！","えー！ずるいです、いつか教えてくださいね！"],
      ["任せてください！最高の一枚、撮ってきます！","やったぁ！張り切っちゃいますよ！","そうですよね！じゃあ、試合のない日にこっそり撮りますね！"]],
  s2:[["了解です。カフェインは集中に有効です。","紅茶ですね。……実は、私も紅茶派です。","承知しました。水分補給だけは忘れないでください。"],
      ["了解です。直近5試合の傾向まで整理しておきます。","合理的です。気になる点があれば、データはすぐ出せます。"],
      ["……私の支えですか。数字には表れませんが、悪くない評価です。","同意します。今日の走りは見事でした。","ええ。改善の余地はまだ十分にあります。"],
      ["……休養も成績に影響します。適度に休んでください。","散歩ですか。思考の整理には効果的ですね。","……そうですか。追及はしません。今のところは。"],
      ["了解です。構図と光の条件まで確認しておきます。","承知しました。広報の意図に合うものを選びます。","賢明です。撮影は試合のない日に絞ります。"]],
  s3:[["はいはい、コーヒーね。少し甘めにしておくわね。","あら、紅茶？ じゃあクッキーも付けちゃおうかしら。","そう？ 無理しないで、欲しくなったら言ってね。"],
      ["ええ、任せて。ゆっくり読めるように整えておくわ。","ふふ、頼もしいわね。でも、たまには頼ってね。"],
      ["まあ、嬉しいことを言ってくれるのね。","そうね。あの子たち、本当によく頑張ったわ。","ふふ、欲張りさんね。そういうところ、好きよ。"],
      ["あらあら、お休みの日まで？ 少しは体を休めてね。","素敵ね。季節の花がきれいな道、今度教えてあげる。","ふふ、秘密なの？ 大人ね。"],
      ["ええ、みんなのいい顔を撮っておくわ。","任せてちょうだい。いい写真、選んでおくわね。","そうね、あの子たちの集中が一番だものね。"]]
};
const TAG_EV_RX={
  trainee:{ sec:true, s0:["かしこまりました。コーチに伝えて、見守ってもらいます。","承知しました。いまは縁がなかったということで。"], s1:["わぁ、あの子きっと喜びます！","そっかぁ……またいつか、来てくれるといいですね！"], s2:["了解です。成長の記録を取っておきます。","承知しました。名前だけは控えておきます。"], s3:["いい目をしているわね、監督。楽しみだわ。","そうね。焦らなくても、縁があればまた会えるわ。"] },
  event:{ sec:true, s0:["先方にお返事します。無理のない人数で調整しますね。","承知しました。試合を優先とお伝えします。"], s1:["了解です！みんなの写真、いっぱい撮ってきますね！","はい！試合が一番ですもんね！"], s2:["了解です。拘束時間は短めで交渉します。","妥当な判断です。疲労は避けましょう。"], s3:["ふふ、華やかになりそうね。手配しておくわ。","わかったわ。うまくお断りしておくわね。"] },
  c_shoot:{ sec:true, s0:["わかりました。できるだけ早く帰れるよう、お願いしてきます。","先方には、わたしからお詫びしておきます。"], s1:["前の日ですけど……よーし、パパッと終わらせてもらいます！","違約金はちょっと痛いですけど、試合が大事です！"], s2:["了解です。終わりの時刻は厳守してもらいます。","承知しました。契約書の条項も見直しておきます。"], s3:["仕方ないわね。早めに切り上げさせるわ。","それでいいと思うわ。あとの話は任せて。"] },
  c_critic:{ sec:true, s0:["わかりました。会見場の準備をしてまいります。","それがいいと思います。結果が一番の返事ですから。"], s1:["監督、かっこいいです！","黙って勝つ、ですね！"], s2:["了解です。想定される質問をまとめておきます。","賢明です。燃料を与える必要はありません。"], s3:["いい顔をしているわ、監督。行ってらっしゃい。","ふふ、沈黙も立派な返事よ。"] },
  c_youth:{ sec:true, s0:["きっと、いい知らせになります。手続きを進めますね。","……わかりました。丁寧にお伝えします。"], s1:["やったぁ！あの子、絶対伸びますよ！","そうですか……がっかりしないといいな。"], s2:["了解です。登録の手続きに入ります。","承知しました。いまの枠を考えれば仕方ありません。"], s3:["あのときの子ね。覚えていてくれたのね。","そう……。やさしく伝えておくわ。"] },
  c_trip:{ sec:true, s0:["皆さん、きっと喜びます。会場を手配しますね。","お礼の手紙だけ、お送りしておきます。"], s1:["いいですね！わたしも行きます！","はい！ありがとうって伝えておきます！"], s2:["了解です。短い時間で組みます。","承知しました。礼状を出しておきます。"], s3:["素敵ね。きっと忘れられない日になるわ。","ええ、気持ちはちゃんと伝わるわ。"] },
  c_event:{ sec:true, s0:["コーチに伝えます。まずは休ませてあげましょう。","……わかりました。様子は見ておきますね。"], s1:["みんな、ほっとしてました！","よーし、声を出していきましょう！"], s2:["了解です。負荷を落とした内容に差し替えます。","承知しました。数字は注意して見ておきます。"], s3:["そうね、休むのも仕事だもの。","もう、無理はさせすぎないでね。"] },
  c_night:["……処分は受けます。言い訳はしません。","え、いいんですか？ ……すみません、気をつけます。"],
  c_sorry:["ありがとうございます。もう一度、信頼を取り戻します。","……わかりました。プレーで示すしかないですね。"],
  c_spike:["やっぱりこれです。足に吸い付く感じがします。","わかりました。早く慣れるようにします。"],
  c_rehab:["すみません。しっかり治してきます。","……やれます。やらせてください。"],
  c_back:["任せてください。待っていた分、走ります。","わかりました。焦らず、もう少し整えます。"],
  c_intl:["ありがとうございます！次はこのクラブで決めます。","はい。代表は代表、ここではまた一からです。"],
  c_coach:["ありがとうございます。代表でも、恥ずかしくないプレーをします。","……そうですか。監督の考えは、わかりました。"],
  c_extra:["はい。……休むのも練習、ですよね。","ありがとうございます。もう少しで、何かつかめそうなんです。"],
  camp:{ sec:true, s0:["承知しました。先方にお返事しておきます。","かしこまりました。丁重にお断りしておきますね。"],
    s1:["やったぁ！先方に連絡しちゃいますね！","了解です！ちゃんと上手にお断りしておきます！"],
    s2:["了解です。日程を調整します。","承知しました。今の優先順位としては妥当です。"],
    s3:["ええ、先方に伝えておくわ。楽しみね。","わかったわ。角が立たないように伝えておくわね。"] },
  boom:["広告ですか！ちょっと照れますけど、頑張ります！","……正直、ほっとしました。サッカーに集中します。"],
  rumor:["聞いてもらえて、少し楽になりました。ここでやりたい気持ちは本物です。","……そうですか。自分で何とかします。"],
  press:["監督……ありがとうございます。迷惑をかけてすみません。","自分のことは、自分でけじめをつけます。"],
  mood:["任せてください！みんなを笑わせますよ！","あ、ちょっと騒ぎすぎましたかね。へへ。"],
  bday:["うわ、ケーキまで！ 最高の誕生日です！","いつもどおりが一番です。今日も練習、頑張ります。"],
  extra:["監督が見てくれるなら、もう一本いけます！","わかりました。今日はしっかり休みます。"],
  // 第2弾(→docs/23 §23.12 ③)
  callup:["行ってきます！ 代表で学んだことを、チームに持ち帰ります！","……わかりました。クラブのために戦います。"],
  gear:["新しいスパイク、足に吸い付くみたいです！","そうですね。今はプレーで結果を出します。"],
  rally:["ありがとうございます！ 全員で同じ方向を向きましょう！","……そうですね。まずは練習で示します。"],
  night:["……すみません。罰金は払います。ちゃんと反省してます。","ありがとうございます……二度とないようにします。"],
  mentor:["先生に会えて、初心を思い出しました！","わかりました。今は練習が先ですね。"],
  rehab:["ありがとうございます。焦らず、万全で戻ります。","任せてください！ 待ちきれなかったんです！"],
  charity:{ sec:true, s0:["承知しました。病院の方も喜ばれると思います。","かしこまりました。丁重にお断りしておきます。"],
    s1:["わあ、素敵です！ 子どもたちも喜びますね！","了解です！ また機会があればですね！"],
    s2:["了解です。地域の評判にも良い影響が出ます。","承知しました。日程を優先するのは合理的です。"],
    s3:["いいことね。きっと応援が増えるわよ。","そう。先方には、うまく伝えておくわね。"] },
  critic:{ sec:true, s0:["承知しました。会見の準備をいたします。","かしこまりました。結果で黙らせましょう。"],
    s1:["言ってやりましょう、監督！","ですよね！ 勝てば全部ひっくり返ります！"],
    s2:["了解です。反論の要点をまとめておきます。","承知しました。記事への反応は最小限が得策です。"],
    s3:["ふふ、強気ね。嫌いじゃないわ。","大人の対応ね。選手たちも見ているわよ。"] },
  trip:{ sec:true, s0:["承知しました。前日の便とホテルを手配します。","かしこまりました。いつもどおりの日程で参ります。"],
    s1:["了解です！ みんなで前乗りですね！","わかりました！ 当日移動、頑張りましょう！"],
    s2:["了解です。移動の疲れは確実に減ります。","承知しました。費用は抑えられます。"],
    s3:["ええ、手配しておくわ。ゆっくり休めるといいわね。","わかったわ。長旅になるけど、みんな大丈夫よ。"] },
  kids:{ sec:true, s0:["承知しました。選手たちにも声をかけておきます。","かしこまりました。見学の案内をしておきます。"],
    s1:["子どもたち、大喜びですよ！ サインの列ができてます！","了解です！ 静かに見ててもらいますね！"],
    s2:["了解です。地元のファンが増える見込みです。","承知しました。練習の妨げにならないようにします。"],
    s3:["ふふ、みんないい顔してるわ。","ええ、遠くから見てもらいましょう。"] },
  train:{ sec:true, s0:["承知しました。次の練習に組み込んでおきますね。","かしこまりました。今回は見送りましょう。"],
    s1:["了解です！みんな、きっと喜びますよ！","わかりました！また今度ですね！"],
    s2:["了解です。練習メニューを差し替えます。","承知しました。今のメニューを優先します。"],
    s3:["ええ、準備しておくわね。楽しみだわ。","そう、わかったわ。また機会があるわよ。"] }
};
/**
 * 視察レポートの出来(= 親密度の段)をほのめかす秘書の一言(→docs/14 §14.170)。試合ごとに TUNING.sec.repHint の率で、ごくまれに。
 * 同じ試合の中では出るか出ないかは変わらない。最初の試合と任期の終わりは出さない
 */
const SEC_REP_HINT={
  s0:["まだこの仕事に慣れていなくて……視察のレポート、うまく集められずにすみません。",
      "監督とお話しするうちに、相手チームの見方が少し分かってきました。レポートも、前よりはまとめられるはずです。",
      "監督とよくお話ししているおかげで、レポートも上達してきました。次の相手も、しっかり調べておきますね。",
      "次の相手の情報、すべてまとめておきました。監督のお役に立てるのが、何よりうれしいです。"],
  s1:["うぅ、レポートってむずかしいです……。まだ全然集めきれなくて、ごめんなさい！",
      "最近ちょっとコツがわかってきました！レポート、前より書けてる気がします！",
      "監督といっぱい話してるから、相手の見るところがわかってきました！レポート、自信あります！",
      "監督！次の相手の情報も完璧にしあげたよ！"],
  s2:["……情報網の構築がまだ不十分です。レポートの精度が低いことは、自覚しています。",
      "監督の判断の傾向がつかめてきました。必要な情報の優先順位も、整理できつつあります。",
      "監督との対話が、分析の精度に直結しています。レポートの質は確実に上がっています。",
      "次の相手の分析、完了しています。……監督のためなら、手は抜きません。"],
  s3:["ごめんなさいね、まだ勝手がわからなくて。レポート、あまり集められなかったの。",
      "ふふ、少しずつ慣れてきたわ。レポートも前より読みやすくなったでしょう？",
      "監督とよくお話しするから、相手のことも見えてくるのよ。レポート、自信あるわ。",
      "次の相手のこと、ぜんぶ調べておいたわ。監督のためだもの、当然よ。"]
};
/** 秘書が覚えている(→docs/59 §59.6): 任期2以降の幕開けに振り返る。前の任期 / 最初のクラブ(任期3以降・いまと違う) / 通算の試合。どれを話すかは任期ごと */
function secRecall(S){
  const C=S.career||[]; if(!C.length||S.played!==0)return null;
  const p=C[C.length-1], f=C[0], n=C.reduce((a,c)=>a+(c.w||0)+(c.d||0)+(c.l||0),0), opts=[];
  if(p.club)opts.push(["recallPrev",{ c:p.club.name, w:p.w, d:p.d, l:p.l, t:(titleOf(p.title)||{}).name||"" }]);
  if(C.length>=2&&f.club&&S.club&&f.club.name!==S.club.name)opts.push(["recallFirst",{ c:f.club.name }]);
  if(n>0)opts.push(["recallTotal",{ n }]);
  if(!opts.length)return null;
  const o=opts[hashStr("rc:"+S.term)%opts.length]; return secSay(S,o[0],o[1]);
}
/** 通算の試合が節目(TUNING.sec.milestone)に届いた試合のあと、次の試合まで */
function secMilestone(S){
  if(!S.played)return null;
  const n=(S.career||[]).reduce((a,c)=>a+(c.w||0)+(c.d||0)+(c.l||0),0)+S.played;
  return (TUNING.sec.milestone||[]).includes(n)?secSay(S,"milestone",{ n }):null;
}
/** 殿堂のほのめかし(→docs/56 §56.6)。近い選手がいる試合で、試合ごとの乱数。同じ選手は任期に1度 */
function secHofHint(S){
  if(!S.sec||!S.sec.chosen||S.termOver||!S.played||typeof hofNear!=="function")return null;
  const h=S.hofHint||(S.hofHint={});
  if(h.at===S.term+":"+S.played&&CARDS[h.id])return secSay(S,"hof",{ n:nameOf(CARDS[h.id]) });
  const id=hofNear(S); if(!id||h[id]===S.term)return null;
  if(mulberry32((S.seed^hashStr("shh:"+S.term+":"+S.played))>>>0)()>=TUNING.hof.hint)return null;
  h[id]=S.term; h.at=S.term+":"+S.played; h.id=id;
  return secSay(S,"hof",{ n:nameOf(CARDS[id]) });
}
function secRepHint(S){
  if(!S.sec||!S.sec.chosen||S.termOver||!S.played)return null;
  if(mulberry32((S.seed^hashStr("srh:"+S.term+":"+S.played))>>>0)()>=TUNING.sec.repHint)return null;
  return (SEC_REP_HINT[secOf(S).id]||SEC_REP_HINT.s0)[Math.min(3,secLv(S))]||null;   // 右腕から上は今の最上段と同じ言葉
}
/**
 * 戦略方針の画面の秘書の呼びかけ(→docs/14 §14.176)。親密度の段 0〜1 / 2〜3 で3つずつ。{o} は相手の名前。
 * どれが出るかは試合ごとの乱数で、同じ試合の中では変わらない
 */
const SEC_STRAT={
  s0:[["監督、今日はどのような方針でいきましょうか？","相手は{o}です。戦い方を決めておきましょう。","試合前の最後の確認です。方針をお聞かせください。"],
      ["監督、今日はどんな戦い方で{o}に挑みますか？ 私はどんな方針でもついていきます。","{o}戦ですね。監督のお考え、聞かせてください。","いよいよですね。監督の采配、楽しみにしています。"]],
  s1:[["監督！今日はどんな作戦でいきますか？","次は{o}ですね！方針、決めちゃいましょう！","作戦会議です！どうしますか、監督？"],
      ["監督の作戦、いつもワクワクします！今日はどうします？","{o}なんて、監督の作戦でやっつけちゃいましょう！","今日も勝ちにいきましょうね、監督！どの方針にします？"]],
  s2:[["方針の決定をお願いします。","対戦相手は{o}。戦い方を選択してください。","試合前の最終確認です。方針は？"],
      ["{o}の傾向は分析済みです。あとは監督の判断だけです。","監督の判断なら、裏付けは私が取ります。方針をどうぞ。","……監督の采配、信頼しています。今日の方針は？"]],
  s3:[["さて監督、今日はどんな方針でいくの？","次は{o}ね。どう戦うか、決めておきましょう。","ゆっくりでいいわ。方針を聞かせてちょうだい。"],
      ["監督のことだもの、もう考えはまとまってるんでしょう？","{o}が相手ね。監督の好きなようにやってみて。","ふふ、今日の監督はどんな顔を見せてくれるのかしら。方針は？"]]
};
function secStratLine(S,opp){
  const L=(SEC_STRAT[secOf(S).id]||SEC_STRAT.s0)[secLv(S)>=2?1:0];
  const t=L[Math.floor(mulberry32((S.seed^hashStr("sst:"+S.term+":"+S.played))>>>0)()*L.length)];
  return t.split("{o}").join(opp||"相手");
}
/** スタジアムの改修の話への秘書のリアクション(→docs/14 §14.197)。[改修した, 見送った] */
const SEC_STAD_RX={
  s0:["承知しました。改修の手配を進めます。新しいスタジアム、楽しみですね。","承知しました。また良い時期にご提案しますね。"],
  s1:["やったー！新しいスタジアム、早く見たいです！","わかりました！また今度ですね！"],
  s2:["了解です。工事の段取りを組みます。","承知しました。資金は温存します。"],
  s3:["まあ、素敵。完成が楽しみね。","そう。焦らなくていいわ、また機会はあるもの。"]
};
const secStadRx=(S,ok)=>(SEC_STAD_RX[secOf(S).id]||SEC_STAD_RX.s0)[ok?0:1];
/** 秘書の会話のリアクション(言葉だけ) */
function secEvRx(S,ev,i){ const L=SEC_EV_RX[secOf(S).id]||SEC_EV_RX.s0, c=secEvCur(S);
  if(c&&!c.re&&L[ev]&&L[ev][i])return L[ev][i];
  const v=c&&c.ch[i]?c.ch[i][1]:2; return ((SEC_LINES[secOf(S).id]||{}).reply||SEC_EV_REPLY)[Math.min(3,v)]; }   // 新しい問い・2度目の問いは返事の言葉で
/** 出来事のリアクション。{ who:"sec"|"pl", text } */
function tagEvRx(S,k,i){ const X=TAG_EV_RX[k]||(/^tr[A-Z]/.test(k)?TAG_EV_RX.train:null); if(!X)return null;
  if(X.sec)return { who:"sec", text:((X[secOf(S).id]||X.s0)[i])||"" };
  return { who:"pl", text:X[i]||"" }; }
/** 払えるか(m … 負なら払う額)。足りない答えは選べない(→docs/69 A18) */
const canPay=(S,m)=>!(m<0)||S.money+m>=0;
/** 出来事に答える。結果の行を返す */
function answerTagEvent(S,i){
  const ev=tagEventOf(S); if(!ev||!ev.ch[i])return [];
  const id=S.g.tev.id, tr=S.g.tev.tr, R=ev.ch[i][1], out=[]; if(!canPay(S,R.money))return []; S.g.tev=null;
  if(R.train&&tr){ const ix=trainIx(tr); if(ix>=0){ S.g.evTrain=ix; S.g.opts&&evTrainOpts(S); out.push("📋 次のチーム練習に「"+tr+"」が加わる(1回だけ)"); } }
  if(R.team)addTeamTag(S,R.team,out);
  if(R.player&&id)addPlayerTag(S,id,R.player,out);
  if(R.bet&&id){ const [p,hit,miss]=R.bet, ok=mulberry32((S.seed^hashStr("teb:"+S.term+":"+S.played+":"+id))>>>0)()<p, t=ok?hit:miss;
    if(t)addPlayerTag(S,id,t,out); else out.push(nameOf(CARDS[id])+" は落ち着いたようだ"); }
  if(R.fat&&id&&S.g.pl[id]){ const g=S.g.pl[id]; g.fat=clamp(g.fat+R.fat,0,TUNING.grow.int.fatMax); }
  // 第2弾の語彙(→docs/23 §23.12 ③): 資金・ファン・SQUAD 全員の疲労・確率でチームのタグ
  if(R.money){ S.money=Math.round((S.money+R.money)*100)/100; out.push("資金 "+(R.money>0?"+":"")+R.money+"億"); }
  if(R.fans&&S.biz){ S.biz.fans=Math.max(0,S.biz.fans+R.fans); out.push("ファン "+(R.fans>0?"+":"")+R.fans+"人"); }
  // 出来事の続き(→docs/57): drop … 選手のタグを外す / bond … 絆 / youth … ルーキーカード / side … 次の号の2面の記事 / next … 続きの種
  if(R.drop&&id&&pHas(S,id,R.drop))dropPlayerTag(S,id,R.drop,out);
  if(R.bond&&id&&S.g.pl[id]){ const g=S.g.pl[id]; g.bond=Math.max(0,(g.bond||0)+R.bond); out.push(nameOf(CARDS[id])+(R.bond>0?" との絆が深まった":" との距離が離れた")); }   // うかつな答えは絆を下げる(→docs/58 §58.8)
  if(R.youth&&typeof scoopRookie==="function"){ const y=scoopRookie(S,mulberry32((S.seed^hashStr("cy:"+S.term+":"+S.played))>>>0)); if(y){ S.coll[y]=(S.coll[y]||0)+1; out.push("🌱 "+nameOf(CARDS[y])+" のルーキーカードを手に入れた"); } }
  if(R.side)(S.pside||(S.pside=[])).push(R.side.split("{n}").join(id?nameOf(CARDS[id]):""));
  if(R.next){ const n=R.next, r=mulberry32((S.seed^hashStr("cn:"+S.term+":"+S.played+":"+n.k))>>>0);
    if(r()<n.p){ const sd=S.g.seeds||(S.g.seeds=[]); if(sd.length<TUNING.evChain.max)sd.push({ k:n.k, id, at:S.played+n.after[0]+Math.floor(r()*(n.after[1]-n.after[0]+1)) }); } }
  if(R.sec&&S.sec){ const up=secGain(S,R.sec); out.push("💬 "+secOf(S).name+"「"+secSay(S,"evSec")+"」"); if(up)out.push(up); }   // 断る答えの小さな得(→docs/71)
  if(R.teamFat){ for(const x of S.sq){ const g=S.g.pl[x]; if(g)g.fat=clamp((g.fat||0)+R.teamFat,0,TUNING.grow.int.fatMax); } out.push(R.teamFat>0?"チームに疲れが残った":"チームの疲れが抜けた"); }
  if(R.teamBet){ const [p,hit,miss]=R.teamBet, ok=mulberry32((S.seed^hashStr("ttb:"+S.term+":"+S.played))>>>0)()<p; const w0=out.length; addTeamTag(S,ok?hit:miss,out); if(ok&&out.length===w0)out.push("チームの勢いは続いている"); }
  if(!out.length)out.push("いつもどおりに戻った");
  return out;
}

/** 師弟関係の教え(→docs/53 §53.9)。mentor.js が無ければ 1 */
const mtK=(S,k)=>typeof mentorK==="function"?mentorK(S,k):1;

/* ---- COACHING NOTE(→docs/23 §23.10) ---- */
/** 手帳に書く(初めてなら記録する。数も数える)。id … タグの id か "cb:コンビの id" */
function noteTag(S,id){
  if(!S||!id)return;
  const N=S.note||(S.note={});
  if(!N[id])N[id]={ term:S.term, at:S.played, n:0 };
  N[id].n++;
}
/** 手帳の区分 */
function noteCat(id){
  if(/^cb:/.test(id))return COMBOS[id.slice(3)]?"combo":null;   // 作り直しで無くなったコンビ(→docs/23 §23.13)は数えない
  if(/^mt:/.test(id))return typeof TITLES!=="undefined"&&TITLES.some(t=>t.id===id.slice(3))?"mgr":null;   // 監督称号(→docs/14 §14.147)
  if(/^sc:/.test(id))return typeof SCOOPS!=="undefined"&&SCOOPS[id.slice(3)]?"scoop":null;   // スクープ(→docs/38)
  const T=TAGS[id]; if(!T)return null;
  if(T.kind==="mate"||T.kind==="opp")return null;               // 仲間のタグはコンビの欄で見せる(→docs/23 §23.13 D)
  return T.kind==="title"?"title":T.kind==="trait"?"trait":T.kind==="unique"?"unique":T.scope==="team"?"team":"player";
}
/** 付き方の文 */
function noteHow(id){
  if(/^cb:/.test(id)){ const C=COMBOS[id.slice(3)]; if(!C)return "";
    if(C.special)return "仲間のタグ「"+C.name+"」の "+C.n+"人("+C.ids.map(x=>nameOf(CARDS[x])).join("・")+")を全員先発させる";
    const trn=k=>TAGS["t_"+k].name, m=C.mem.map(x=>(x.pos||[...new Set(x.tr.flatMap(k=>TAGS["t_"+k].pos))]).join("/")+" の "+x.tr.map(trn).join(" か "));
    return m.join(" + ")+(C.side?"(同じサイド)":"")+" を先発させる"; }
  if(/^mt:/.test(id)){ const t=TITLES.find(x=>x.id===id.slice(3)); return t?"任期の終わりに: "+t.need:""; }
  if(/^sc:/.test(id)){ const k=id.slice(3), X=typeof SCOOPS!=="undefined"&&SCOOPS[k]; return X?"新聞のうわさ「"+X.rumor.replace(/\{(opp|a|p|q|sp|town)\}/g,"◯◯")+"」を秘書に調べてもらう":""; }
  const T=TAGS[id]; if(!T)return "";
  if(NOTE_HOW[id])return NOTE_HOW[id];
  if(T.sub==="nation")return "先発の11人をすべて "+(NAT_NAME[T.nat]||T.nat)+" の選手にして戦い続ける";
  if(T.sub==="club")return "黄金期に、金色の3軸が "+id.slice(2).split("").map(a=>AXIS_ABBR[a]).join("・");
  if(T.kind==="trait")return "選手からの提案で選ぶ / "+T.pos.join("・")+" で好採点(7.0 以上)が5試合続く";
  if(T.card)return "このカードを手に入れる(初めから持っている)";
  return "";
}
/** 消え方の文(→docs/23 §23.10)。監督称号・スクープは無し("") */
function noteEnd(id){
  if(/^(sc|mt):/.test(id))return "";
  if(/^cb:/.test(id))return "メンバーが1人でも下がると止まる";
  const T=TAGS[id]; if(!T)return "";
  if(T.card)return "消えない";
  if(T.kind==="mate")return "消えない";
  if(T.derived)return NOTE_END[id]||"スポンサーの報酬の期間が終わると消える";
  const p=[], nm=k=>"「"+TAGS[k].name+"」", d=tagDur(T);
  if(T.kind==="trait")p.push("ほかの特性に付け替える");
  const E={ win:"勝つと消える", lose:"負けると消える", rested:"疲れが抜けると消える", nocup:"カップ以外の試合で消える" };
  if(E[T.endOn])p.push(E[T.endOn]);
  if(T.step)p.push((T.stepOn==="win"?"勝つと":"負けると")+nm(T.step)+"に戻る");
  if(typeof d==="number")p.push(d+"試合で消える");
  if(T.opp)p.push(nm(T.opp)+"が付くと消える");
  if(T.fam){ const fs=Object.keys(TAGS).filter(k=>TAGS[k].fam===T.fam), i=fs.indexOf(id);
    if(i<fs.length-1)p.push(nm(fs[i+1])+"に変わる");
    if(!T.endOn&&!T.step&&TAG_FAM_OPP[T.fam]){ const o=Object.keys(TAGS).filter(k=>TAGS[k].fam===TAG_FAM_OPP[T.fam]); if(o.length)p.push(o.map(nm).join("")+"が付くと消える"); } }
  if(NOTE_CONSULT.includes(id))p.push("相談で合う言い方を選ぶと消える");
  if(NOTE_END[id])p.push(NOTE_END[id]);
  if(d==null&&!T.endOn)p.push("任期の終わりまで");
  return p.join(" / ");
}
/** 手帳に載る全部の id(区分ごと) */
function noteAll(){
  const out={}; for(const [k] of NOTE_CAT)out[k]=[];
  for(const id in TAGS){ const c=noteCat(id); if(c)out[c].push(id); }
  for(const id in COMBOS)out.combo.push("cb:"+id);
  if(typeof TITLES!=="undefined")for(const t of TITLES)out.mgr.push("mt:"+t.id);   // 監督称号
  if(typeof SCOOPS!=="undefined")for(const k in SCOOPS)out.scoop.push("sc:"+k);   // スクープ(→docs/38)
  return out;
}
/** 試合のあとに、見えているタグ(施設充実・オイルマネー・カードの固有)も手帳に書く */
function noteSeen(S){
  for(const t of teamTagsView(S))if(TAGS[t.id])noteTag(S,t.id);
  for(const id of S.sq)if(TAGS["u_"+id])noteTag(S,"u_"+id);
}

/* ---- 選手の声(→docs/14 §14.79) ---- */
/** 疲れている先発の数(電池が1つ以上減っている) */
/**
 * 試合の課題を数字で(→docs/63 D1)。重い順に [{ p:練習の軸, lb:数字の名前, a:自分, b:相手, u:単位, say:ロッカーでのひと言 }]。
 * 準備のおすすめ(briefOf)・ロッカールーム・MATCH REPORT で同じ判定を使う。r … S.mrep
 */
function matchIssues(r){
  if(!r)return [];
  const out=[], rate=i=>r.sh[i]?Math.round(r.on[i]/r.sh[i]*100):0;
  if(r.sh[0]>=8&&r.on[0]<=r.sh[0]*0.35)out.push({ p:"off", lb:"枠内率", a:rate(0), b:rate(1), u:"%", say:"シュート"+r.sh[0]+"本のうち、枠に飛んだのは"+r.on[0]+"本でした。" });
  if(r.sh[1]>=r.sh[0]+4)out.push({ p:"def", lb:"シュート", a:r.sh[0], b:r.sh[1], u:"", say:"シュートを"+r.sh[1]+"本打たれました。" });
  if(r.poss<=42)out.push({ p:"tec", lb:"支配率", a:r.poss, b:100-r.poss, u:"%", say:"ボールを持てたのは"+r.poss+"%でした。" });
  return out;
}
/** 負けたあとにロッカーで言う課題と、次の準備のおすすめ。疲れた先発が多いときは休養(準備のおすすめと同じ順)。課題が無ければ null */
function lockerIssue(S){
  const r=S.mrep; if(!r||r.no!==S.played||S.termOver)return null;
  const lost=r.hg<r.ag||(r.hg===r.ag&&!!r.pso&&r.pso[0]<r.pso[1]); if(!lost)return null;
  const L=matchIssues(r); if(!L.length)return null;
  if(tiredStarters(S)>=4)return Object.assign({}, L[0], { rest:true, next:"休養", ask:"疲れもたまっています。次は休養も考えませんか？" });
  // 次の練習の候補をのぞくだけ(ここで決めてしまうと、あとから入る出来事の訓練が差し込めない)
  const keep=S.g.opts, opts=trainOptions(S); S.g.opts=keep;
  const i=L.find(x=>opts.some(o=>o.sp<0&&!o.ev&&o.param===x.p)); if(!i)return null;
  return Object.assign({}, i, { next:TRAIN_NAME[i.p], ask:"次は"+TRAIN_NAME[i.p]+"で備えませんか？" });
}
/**
 * 試合のあとの知らせの行から、タグの増減だけを選手ごとにまとめる(→docs/63 D2)。
 * 返り値 { who:[{ id:選手(チームは null), tags:[{ name, off, bad }] }], rest:ほかの行 }
 */
function tagMoves(S,lines){
  const ids=[...new Set(S.sq.concat(Object.keys(S.g.pl)))], byName=n=>ids.find(id=>CARDS[id]&&nameOf(CARDS[id])===n);
  const bad=n=>Object.keys(TAGS).some(k=>TAGS[k].name===n&&TAGS[k].pol<0), who=[], rest=[];
  const put=(id,name,off)=>{ let w=who.find(x=>x.id===id); if(!w)who.push(w={ id, tags:[] }); w.tags.push({ name, off, bad:bad(name) }); };
  for(const x of lines){
    let m, id;
    if((m=/^🏷 チームに「(.+?)」$/.exec(x)))put(null,m[1],false);
    else if((m=/^🏷 「(.+?)」が消えた$/.exec(x)))put(null,m[1],true);
    else if((m=/^🏷 「(.+?)」が「(.+?)」に$/.exec(x))){ put(null,m[1],true); put(null,m[2],false); }
    else if((m=/^🏷 (.+?) に「(.+?)」$/.exec(x))&&(id=byName(m[1])))put(id,m[2],false);
    else if((m=/^🏷 (.+?) の「(.+?)」が消えた$/.exec(x))&&(id=byName(m[1])))put(id,m[2],true);
    else rest.push(x);
  }
  return { who, rest };
}
const tiredStarters=S=>S.sq.slice(0,11).filter(id=>S.g.pl[id]&&loadLv(S.g.pl[id])>=2).length;   // たまる疲れの段2から(→docs/72)
/** 電池の残り(3 = 満タン 〜 0 = 空)。疲れが深いほど減る(→docs/14 §14.81) */
const batteryOf=g=>!g?3:3-loadEff(g);   // 電池はたまる疲れの段(→docs/72 §72.4)
/** 試合のあとに、誰かが話しかけてくるか決める。S.g.pvoice = { id, text }(次の試合まで HOME に出る) */
function playerVoiceRoll(S){
  const V=TUNING.voice, r=mulberry32((S.seed^hashStr("pv:"+S.term+":"+S.played))>>>0);
  S.g.pvoice=null;
  const sq=S.sq.filter(id=>S.g.pl[id]&&S.g.pl[id].mot>0), pick=a=>a[Math.floor(r()*a.length)];
  // 調子・疲労・出番・★突破の話(前は SQUAD の選手の窓に出ていた)。疲れた先発が多いときは、秘書がまとめて知らせるので個別には言わない
  const G0=TUNING.grow, many=tiredStarters(S)>=V.manyTired;
  const stateK=id=>{ const g=S.g.pl[id]; return spReady(S,id)||indReady(S,id)?"ready":(g.q||g.sq)?"awake":g.mot<=1?"low":(!many&&loadLv(g)>=1)?"tired":(g.bench||0)>=G0.mot.benchGrace?"bench":null; };
  const st=sq.map(id=>[id,stateK(id)]).filter(x=>x[1]);
  // 同じ選手の同じ話は V.again 試合あける。言葉は性格の話し方で、最近出た文は避ける(→docs/69 B7)
  const Q=S.g.pvAt||(S.g.pvAt={}), rec=S.g.pvRec||(S.g.pvRec=[]), st1=st.filter(([id,k])=>k!=="bench"||Q[id+k]==null||S.played-Q[id+k]>=V.again);
  if(st1.length&&r()<V.pState){ const [id,k]=pick(st1), A=(VOICE_P[persOf(id)]||{})[k]||VOICE[k], F=A.filter(t=>!rec.includes(t)), t=pick(F.length?F:A);
    Q[id+k]=S.played; rec.push(t); if(rec.length>V.recent)rec.shift(); S.g.pvoice={ id, text:t, kind:k }; return; }
  if(r()>=V.p)return;
  const near=[];
  for(const id of sq){ const g=S.g.pl[id];
    if(g.is<5&&!g.q&&indProgress(g)>=V.near)near.push([id,"ind"]);
    if(g.ss<5&&!g.sq&&spProgress(g)>=V.near)near.push([id,"sp"]); }
  let id, kind, vars={};
  if(near.length&&r()>=V.ani*0.5){ [id,kind]=pick(near); }
  else if(r()<V.ani/(V.ani+V.comp)){ id=pick(sq); kind="ani"; const A=ANIMALS[CARDS[id].ani]; if(!A)return; vars.a=A.name;
    const ot=sq.filter(x=>x!==id); vars.n=ot.length?nameOf(CARDS[pick(ot)]):"みんな"; }
  else{ id=pick(sq); kind="comp";
    const mates=sq.filter(x=>x!==id&&compatOf(id,x)===2&&linkOf(S,id,x).lv<2); if(!mates.length)return;
    vars.n=nameOf(CARDS[pick(mates)]); }
  vars.me=PV_ME[hashStr("me:"+id)%PV_ME.length];
  let t=pick(PV_LINES[kind]); for(const k in vars)t=t.split("{"+k+"}").join(vars[k]);
  S.g.pvoice={ id, text:t, kind };
  if(kind==="ani")(S.aniSeen||(S.aniSeen={}))[id]=true;   // 選手が動物をほのめかしたら判明(カードの裏に載る。任期をまたいで残る。→docs/14 §14.183)
}
/* ---- 個別指導の会話(→docs/14 §14.108) ----
 * 選手は性格で話し方が変わる(0 褒められて伸びる = 素直でほめてほしい / 1 負けず嫌い = 強気 / 2 マイペース = のんびり)。
 * 性格の名前は出さない。話し方から読み取る(★突破の3択の手がかり)。どの言葉も2通り以上から、たねで選ぶ */
const VOICE_P=[
  { ready:["監督、少しだけお時間いいですか？ 聞いてほしいことがあって……。","最近、何かつかめそうなんです。監督に見てもらえたら、きっと……。"],
    awake:["なんだか体が軽いんです。次の試合、見ててくださいね！","今ならやれる気がします。監督、期待してもらえますか？"],
    near:["練習の手応えが変わってきました。……気づいてもらえてました？","もう少しで何か届きそうなんです。"],
    tired:["すみません、脚が少し重くて……。","正直、ちょっと疲れちゃいました。"],
    low:["最近うまくいかなくて……自信なくしちゃいそうです。","僕、ちゃんとやれてますか……？"],
    bench:["いつか試合に出られるように、頑張ってます。","ベンチから見てて、出たいなって思ってます。"],
    high:["今日は調子いいです！ 見ててください！","絶好調です。監督に褒めてもらえるようにがんばります！"],
    young:["もっと上手くなりたいです。教えてください！","先輩たちみたいになれるように、がんばります！"],
    vet:["若い子たちのお手本になれるよう、がんばります。","経験だけは、少しは役に立てると思います。"],
    trust:["監督の言うことなら、信じてやります。","監督に認めてもらえるのが、一番うれしいです。"],
    new:["よろしくお願いします。……ちゃんと見ててもらえると、うれしいです。","まだ緊張してます。よろしくお願いします。"],
    plain:["はい、なんでしょう？","次の試合もがんばります。見ててくださいね。"],
    rebel:["……別に、話すことなんてないです。","どうせ僕のことなんて、見てないじゃないですか。"],
    grow:["最近、練習が楽しくて仕方ないんです！","教わったこと、どんどん吸収できてる気がします！"] },
  { ready:["監督、話がある。もう一段上に行きたいんだ。","今の自分じゃ満足できない。足りないものを教えてくれ。"],
    awake:["次の試合、俺にボールを集めてくれ。何かが起きる。","今の俺なら誰にも負けない。試させてくれ。"],
    near:["もうすぐだ。あと少しで壁を越えられる。","手応えはある。あとは結果で示すだけだ。"],
    tired:["……疲れてなんかいない、と言いたいところだが、脚が重い。","休みたくはないが、正直きつい。"],
    low:["くそっ、こんなはずじゃない……。","このままで終わるつもりはない。"],
    bench:["なんで俺が出られないんだ。納得いかない。","ベンチなんて俺の居場所じゃない。"],
    high:["今日の俺は止められないぜ。","絶好調だ。全部ぶち抜いてやる。"],
    young:["先輩だろうが関係ない。ポジションは俺が取る。","若いからって甘く見ないでくれ。"],
    vet:["若い連中にはまだ負けん。","経験の差ってやつを見せてやる。"],
    trust:["監督のためなら、最後まで走る。","あんたの采配なら勝てる。信じてる。"],
    new:["実力で認めさせる。それだけだ。","どこで使ってもらっても、結果を出す。"],
    plain:["で、何の話だ？","次も勝つ。それだけだ。"],
    rebel:["話すことなんてない。試合に出せばわかる。","今の扱いには納得してない。"],
    grow:["最近、自分でも驚くくらい伸びてる。もっとやらせてくれ。","まだまだ行ける。限界なんて感じない。"] },
  { ready:["監督、少しいいですか。自分なりに考えてきたことがあります。","自分の型が見えてきました。一度、話を聞いてもらえますか。"],
    awake:["積み重ねてきたものが、形になりそうな感覚があります。","今は迷いがありません。次の試合で確かめさせてください。"],
    near:["焦らず続けてきたことが、少しずつ見えてきました。","あと一歩です。このまま自分のやり方で続けます。"],
    tired:["脚が重いので、今日は整えることを優先させてください。","疲れが残っています。しっかり休んで、また積み上げます。"],
    low:["噛み合わない時期ですが、やるべきことは分かっています。","今は我慢のときです。一つずつ立て直します。"],
    bench:["出番が来たときのために、準備はできています。","ベンチでも、自分のやることは変わりません。"],
    high:["体がよく動いています。いつも通り、自分の仕事をします。","調子はいいです。この流れを崩さずにいきます。"],
    young:["自分のペースで、確実に上手くなります。","先輩たちのいいところを、一つずつ自分のものにしています。"],
    vet:["長くやってきた分、自分の整え方は分かっています。","若い選手には、自分のペースを見つけてほしいですね。"],
    plain:["はい、なんでしょう。","いつも通り、自分のやるべきことをやります。"],
    rebel:["……今は、自分で考える時間をください。","納得できるまで、少し時間が欲しいです。"],
    grow:["最近、練習の一つ一つが身についていく感覚があります。","言われたことが、すっと自分の中に入ってきます。"] }
];
/** 手を打ったあとの返事(性格 × 0=大成功 / 1=成功 / 2=失敗) */
const REACT_P=[
  [["ほんとですか！ うれしいです、がんばります！","監督にそう言ってもらえると、力が出ます！"],["はい、やってみます。","ありがとうございます。考えてみます。"],["……すみません、ちょっとよくわからなくて。","……はい。"]],
  [["当然だ。見てろよ。","火がついた。次で証明してやる。"],["わかった。結果で返す。","悪くない話だ。"],["……納得いかないな。","それは違うだろ。"]],
  [["なるほど、腑に落ちました。自分のやり方に取り入れます。","ありがとうございます。迷いが晴れました。"],["分かりました。自分なりに試してみます。","はい。一度、持ち帰って考えます。"],["……すみません、まだ自分の中で整理がつきません。","……今は、自分のやり方を続けさせてください。"]]
];
/** 監督の言葉(選んだ手を、そのまま貼らずに話し言葉で) */
const MGR_SAY={
  ind:["よし、今日は付きっきりで見てやる。","居残りだ。基礎からもう一度やるぞ。","いい機会だ。じっくり見せてもらおう。"],
  meet:["今日は戦術の話をしよう。","相手の崩し方について、少し話そうか。","次の試合の狙いを共有しておきたい。"],
  talk:["どうした、少し話そうか。","最近どうだ。無理はしてないか。","顔色が気になってな。座れよ。"],
  heal:["まずは治すことだけ考えろ。","焦らなくていい。しっかり治してこい。"],
  lounge:[["二人で合わせてみろ。息が合えば武器になる。","今日の練習は二人一組だ。"],
          ["今日は二人で飯でも行ってこい。","たまには練習を忘れて、ゆっくり話してこい。"],
          ["どっちが上か、勝負してみろ。","負けた方が片付けだ。本気でやれ。"]]
};
/** ★突破の3択(→docs/14 §14.108)。どの型も [褒める, 厳しく, 任せる] の順。並びは毎回入れ替える */
const MEET_Q=[
  ["お前ならできる。俺は信じてるぞ。","甘えるな。壁は自分で越えるものだ。","お前の思うようにやってみろ。"],
  ["ここまでよく頑張ってきたな。自信を持て。","まだ足りない。もっと貪欲になれ。","焦らなくていい。自分のタイミングでいい。"],
  ["最近のプレー、見てるぞ。いい感じだ。","今のままじゃ通用しない。もっと上を目指せ。","答えはお前の中にある。好きにやれ。"],
  ["チームはお前を頼りにしてる。","結果を出せ。話はそれからだ。","型にはまらなくていい。自由にやってみろ。"],
  ["お前の成長が楽しみなんだ。","練習量が足りない。明日から倍だ。","俺は口を出さない。任せるよ。"]
];
/** 秘書が伝える育成の様子(秘書ごとの口調。→docs/14 §14.108)。is・ss … 段階 0〜4 の言葉 / mot … 調子 0〜4 */
const SEC_GROW={
  s0:{ is:[["{n}選手はまだ発展途上にあるようです。","{n}選手は、これからが楽しみな段階ですね。"],["{n}選手は今、成長期にあります。伸びしろですね。","{n}選手は、練習の成果がよく表れている時期です。"],
           ["{n}選手は、ひとつ大きな壁の手前まで来ているようです。","{n}選手は、もう一段上が見えてきました。"],["{n}選手に覚醒の兆しが出ています。フレンドリーマッチで試す好機です。","{n}選手、何かが目覚めかけているようです。"],
           ["{n}選手は、個人の力はもう完成の域にあります。","{n}選手は十分に仕上がっています。"]],
       ss:[["{n}選手は、戦術の理解はまだこれからのようです。","{n}選手には、もう少し戦術の話をしておきたいですね。"],["{n}選手は、戦術の飲み込みが早くなってきました。","{n}選手、ミーティングの内容がよく身についています。"],
           ["{n}選手は、自分の戦い方の壁の手前にいるようです。","{n}選手は、あと一歩で一段上の戦い方ができそうです。"],["{n}選手に覚醒の兆しが出ています。","{n}選手、戦い方に新しい何かが芽生えています。"],
           ["{n}選手は、自分の戦い方を極めています。","{n}選手の戦術理解は、もう申し分ありません。"]],
       ready:["{n}選手が、壁を越える話をしたがっています。言葉を選んであげてください。","{n}選手、一段上へのきっかけを求めているようです。"],
       expUp:"今は吸収の早い時期のようです。", expDn:"ただ、少し伸び悩んでいる様子もあります。", commUp:"今なら素直に話を聞いてくれそうです。", commDn:"最近は反抗的で、言葉が届きにくいかもしれません。",
       mot:["{n}選手はケガをしています。まずは手当てが必要です。","{n}選手はかなり落ち込んでいるようです。","{n}選手は少し元気がないようです。","{n}選手の調子は悪くありません。","{n}選手は絶好調です。"],
       tired:"疲れもたまっているようです。" },
  s1:{ is:[["{n}選手はまだまだ発展途上って感じです！","{n}選手、これからがすっごく楽しみです！"],["{n}選手、いま成長期ですよ！ 伸びしろですね！","{n}選手、練習の成果がどんどん出てます！"],
           ["{n}選手、大きな壁の手前まで来てますよ！","{n}選手、もう一段上が見えてきました！"],["{n}選手に覚醒の兆しです！ フレンドリーマッチで試しましょう！","{n}選手、何かが目覚めそうですよ！"],
           ["{n}選手、もう完成形って感じです！","{n}選手はばっちり仕上がってます！"]],
       ss:[["{n}選手は、戦術はまだまだこれからですね！","{n}選手、もっと戦術のお話が必要かもです！"],["{n}選手、戦術の飲み込みが早くなってきました！","{n}選手、ミーティングの内容しっかり覚えてますよ！"],
           ["{n}選手、戦い方の壁の手前です！","{n}選手、あと一歩で一段上に行けそうです！"],["{n}選手に覚醒の兆しです！","{n}選手、新しい戦い方が芽生えてますよ！"],
           ["{n}選手、自分の戦い方はもう極めてます！","{n}選手の戦術理解、文句なしです！"]],
       ready:["{n}選手が壁を越える話をしたいみたいです！ 言葉選び、大事ですよ！","{n}選手、一段上へのきっかけを探してるみたいです！"],
       expUp:"今は吸収がすっごく早い時期みたいです！", expDn:"でも、ちょっと伸び悩んでるかもです……。", commUp:"今なら素直に聞いてくれそうですよ！", commDn:"最近ちょっと反抗的で、言葉が届きにくいかもです……。",
       mot:["{n}選手、ケガしちゃってます！ まずは手当てを！","{n}選手、かなり落ち込んでるみたいです……。","{n}選手、ちょっと元気ないです。","{n}選手、調子は悪くないですよ！","{n}選手、絶好調です！"],
       tired:"疲れもたまってるみたいです！" },
  s2:{ is:[["{n}、育成段階は初期。発展途上です。","{n}、今後の伸びに期待できる段階です。"],["{n}、現在は成長期。伸びしろは十分です。","{n}、練習の成果が表れています。"],
           ["{n}、ひとつ上の段階の手前に到達しています。","{n}、次の段階が視野に入りました。"],["{n}、覚醒の兆候あり。フレンドリーマッチでの起用を推奨します。","{n}、覚醒の兆候を確認しました。"],
           ["{n}、個人の力は完成段階です。","{n}、仕上がりは十分です。"]],
       ss:[["{n}、戦術理解は初期段階です。","{n}、戦術面の指導を継続してください。"],["{n}、戦術理解が進んでいます。","{n}、ミーティング内容の定着を確認しました。"],
           ["{n}、戦い方の壁の手前です。","{n}、次の段階まであと一歩です。"],["{n}、覚醒の兆候あり。","{n}、新たな戦術適性が見えています。"],
           ["{n}、戦い方は最終段階です。","{n}、戦術理解に不足はありません。"]],
       ready:["{n}から壁を越えるための相談です。言葉の選択が結果を左右します。","{n}、一段上への契機を求めています。"],
       expUp:"現在、吸収の早い時期です。", expDn:"ただし伸び悩みの傾向があります。", commUp:"現在は指導を受け入れやすい状態です。", commDn:"反抗的な傾向あり。指導が届きにくい可能性があります。",
       mot:["{n}、負傷中。処置が必要です。","{n}、精神状態は低調です。","{n}、やや不調です。","{n}、状態は良好です。","{n}、絶好調です。"],
       tired:"疲労の蓄積も見られます。" },
  s3:{ is:[["{n}はまだ発展途上ね。","{n}、これからが楽しみな子よ。"],["{n}は今、成長期よ。伸びしろたっぷりね。","{n}、練習の成果がちゃんと出てるわ。"],
           ["{n}、大きな壁の手前まで来てるわね。","{n}、もう一段上が見えてきたみたい。"],["{n}に覚醒の兆しが出てるわ。フレンドリーマッチで試してみて。","{n}、何かが目覚めかけてるわね。"],
           ["{n}はもう完成の域ね。","{n}はしっかり仕上がってるわ。"]],
       ss:[["{n}は、戦術はまだこれからね。","{n}には、もう少し戦術の話をしてあげて。"],["{n}、戦術の飲み込みが早くなってきたわ。","{n}、ミーティングの話がちゃんと身についてるわね。"],
           ["{n}、自分の戦い方の壁の手前にいるわ。","{n}、あと一歩で一段上に行けそうよ。"],["{n}に覚醒の兆しよ。","{n}、新しい戦い方が芽生えてるわ。"],
           ["{n}は自分の戦い方を極めてるわ。","{n}の戦術理解は、もう申し分ないわね。"]],
       ready:["{n}が壁を越える話をしたがってるわ。言葉は選んであげてね。","{n}、一段上へのきっかけを探してるみたい。"],
       expUp:"今は吸収の早い時期みたいね。", expDn:"でも、少し伸び悩んでるみたい。", commUp:"今なら素直に聞いてくれそうよ。", commDn:"最近ちょっと反抗的で、言葉が届きにくいかも。",
       mot:["{n}、ケガをしてるの。まずは手当てしてあげて。","{n}、かなり落ち込んでるみたい。","{n}、少し元気がないわね。","{n}の調子は悪くないわ。","{n}は絶好調よ。"],
       tired:"疲れもたまってるみたい。" }
};
/** 会話の言葉を選ぶ(同じ試合・同じ選手・同じ回なら同じ言葉) */
const talkPick=(S,a,key)=>a[hashStr("tk:"+key+":"+S.term+":"+S.played+":"+(S.g?S.g.cn:0))%a.length];
/** 段階 0〜4: 0 = ★0〜1 / 1 = ★2〜3 / 2 = ★4(兆しなし)/ 3 = 覚醒の兆し / 4 = ★5 */
const growStage=(st,sign)=>st>=5?4:sign?3:st>=4?2:st>=2?1:0;
/** 秘書が伝える育成の様子。kind = "ind" | "meet" | "talk"。タグの影響(経験・話の通りやすさ)も添える */
function growLine(S,id,kind){
  const g=S.g.pl[id]; if(!g)return "";
  const L=SEC_GROW[secOf(S).id]||SEC_GROW.s0, n=cname0(id), f=t=>t.split("{n}").join(n);
  if(kind==="talk")return f(L.mot[g.mot])+(loadLv(g)>=1?L.tired:"");
  if(kind==="ind"&&indReady(S,id))return f(talkPick(S,SEC_IND_READY[secOf(S).id]||SEC_IND_READY.s0,"ri"+id));
  const tx=kind==="meet"&&spReady(S,id)?talkPick(S,L.ready,"r"+id):talkPick(S,L[kind==="meet"?"ss":"is"][growStage(kind==="meet"?g.ss:g.is,kind==="meet"?g.sq:g.q)],kind+id);
  const ek=playerTagK(S,id,"exp"), ck=playerTagK(S,id,"comm");
  return f(tx)+(ck<1?L.commDn:ck>1?L.commUp:"")+(ek>1&&ck<=1?L.expUp:ek<1?L.expDn:"");
}
const cname0=id=>nameOf(CARDS[id]);
/** 監督の言葉。kind と選んだ手(ラウンジは 0〜2) */
if(typeof MGR_MORE!=="undefined")for(const k in MGR_MORE)if(MGR_SAY[k])MGR_SAY[k]=MGR_SAY[k].concat(MGR_MORE[k]);   // 監督の言葉を足す(→docs/39 B)
function mgrSay(S,kind,choice,id){
  if(kind==="talk"&&id&&typeof worryOf==="function"){ const w=worryOf(S,id); if(w&&MGR_WORRY[w])return talkPick(S,MGR_WORRY[w],"mw"+id); }
  if(kind==="lounge")return talkPick(S,MGR_SAY.lounge[choice]||MGR_SAY.lounge[0],"ml"+choice);
  if(kind==="talk"&&S.g.pl[id]&&S.g.pl[id].mot===0)return talkPick(S,MGR_SAY.heal,"mh"+id);
  return talkPick(S,MGR_SAY[kind]||MGR_SAY.ind,"m"+kind+id);
}
/** ★突破の3択: [{ i:言い方(0 褒める / 1 厳しく / 2 任せる), t:監督の言葉 }]。型と並びは試合と選手ごとに変わる */
function meetOpts(S,id){
  const h=hashStr("mq:"+S.term+":"+S.played+":"+id), q=MEET_Q[h%MEET_Q.length];
  const ord=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]][(h>>>4)%6];
  return ord.map(i=>({ i, t:q[i] }));
}
/* 信頼度は数字や段の名前で見せず、選手の言葉の距離感で伝える(→docs/14 §14.109)。性格 × 段(まだ遠い / 打ち解けてきた / 信頼している / 心酔している) */
const TRUST_SAY=[
  [["……まだ少し緊張しますね。","監督とは、まだあまり話せてないですよね。"],["監督と話すの、だんだん慣れてきました。","最近、話しやすくなってきました。"],
   ["監督になら、なんでも相談できます。","監督のこと、頼りにしてます。"],["監督についていきます。どこまでも！","監督のためなら、なんだってやります！"]],
  [["……まだあんたを認めたわけじゃない。","あんたの実力、見せてもらうぜ。"],["あんたの采配、悪くないと思い始めてる。","少しは話がわかるようだな。"],
   ["あんたの言うことなら聞く。","あんたとなら、上に行ける。"],["あんたのためなら、命がけで走る。","最後まであんたについていく。"]],
  [["監督のことは、これから知っていきたいと思っています。","まずは、自分のプレーで信頼を得たいです。"],["監督の考え方、少しずつ分かってきました。","監督とは、落ち着いて話せる気がします。"],
   ["監督の言うことなら、納得して取り組めます。","監督とは、同じものを見ている気がします。"],["監督となら、自分のペースのまま上を目指せます。","監督のことは、心から信頼しています。"]]
];
function trustSay(S,id){
  const g=S.g.pl[id]; if(!g)return "";
  const a=TRUST_SAY[persOf(id)][trustLv(g)];
  return a[hashStr("ts:"+S.term+":"+S.played+":"+id)%a.length];
}

/** 秘書: 個人練習の★突破の3択が出ている選手のこと(→docs/14 §14.201)。秘書ごとの口調 */
const SEC_IND_READY={
  s0:["{n}選手が、個人の壁を越えようとしています。何を鍛えるか、選んであげてください。","{n}選手、一段上へのきっかけを練習に求めているようです。"],
  s1:["{n}選手、個人の壁を越えたいみたいです！ 練習メニュー、大事ですよ！","{n}選手、一段上に行けそうです！ 何を鍛えましょう？"],
  s2:["{n}、個人の力の壁の手前です。練習の選択が結果を左右します。","{n}、一段上への契機を練習に求めています。"],
  s3:["{n}が個人の壁を越えたがってるわ。何を鍛えるか、選んであげて。","{n}、一段上へのきっかけを探してるみたい。"]
};

/** 新しい7つの性格の言葉(talks2.js の PERS_X)を、性格の番号の位置に差し込む(→docs/40) */
function persMerge(){
  if(typeof PERS_X==="undefined")return;
  for(const pid in PERS_X){ const i=PERS_IDS.indexOf(pid), X=PERS_X[pid]; if(i<0)continue;
    VOICE_P[i]=X.voice; TRUST_SAY[i]=X.trust; REACT_P[i]=X.react.talk;
    for(const sc in X.scene)if(VOICE_SCENE[sc])VOICE_SCENE[sc][i]=X.scene[sc];
    for(const k in X.react)if(REACT_K[k])REACT_K[k][i]=X.react[k];
    for(const w in X.confess)if(CONSULT[w])CONSULT[w].confess[i]=X.confess[w]; }
}
persMerge();
