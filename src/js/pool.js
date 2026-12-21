/* =========================================================================
   wcc_f — カード(DOM非依存)→docs/06
   ・カードの一覧(POOL)は実在の16クラブ × 16人(realcards.js。**名前は偽名**。実名はパックで上書き →docs/01 §1.4)
   ・能力は「役割のひな形 + 格 + 特徴」から作る。レアリティは格で決まる
   ・16クラブは相手クラブとしても登場する(強さの段4〜5。→club.js の genWorld)
   ・試合のあとに1枚払い出される。レアリティを抽選してから、その段のカードを1枚選ぶ
   ・持っているカードは S.coll {id: 枚数}。任期をまたいでも残る
   ・登録選手は S.sq(16枚。先頭11枚が先発で、並びは陣形の枠の順)
   ========================================================================= */

/** レアリティ。W 白 / B 黒 / K ワールドクラス / L レジェンド。at=この格以上でその段 */
const RARITY={
  W:{ name:"白",         at:-9 },
  B:{ name:"黒",         at:1.6 },
  K:{ name:"ワールドクラス", at:2.2 },
  L:{ name:"レジェンド", at:2.8 },
  A:{ name:"オールタイムレジェンド", at:99 }   // 格では決まらない。伝説のチームのカードだけ(→docs/43)
};
const RAR_ORDER=["W","B","K","L","A"];
const rarOf=r=>RAR_ORDER.slice().reverse().find(k=>r>=RARITY[k].at);
/** 特徴の文字 → 能力 */
const TRAIT_STAT={ o:"off", d:"def", t:"tec", p:"pow", s:"spd", a:"sta" };
const POOL_SEED=20261117;
/**
 * カードの6能力(→docs/32 §32.8)= 型のひな形 + 特徴(+ / − 1つで traitU。最大 ±3)+ 格。
 * 格の上乗せは平均 gradeMid を境に広げ、上がる分は強い能力から gradeW の比で厚く(低い能力 6 以下は lowK だけ)。下がる分は均等
 */
function cardStats(tpl,grade,traits){
  const C=TUNING.pack, base={};
  STATS.forEach((k,i)=>base[k]=tpl[i]);
  for(const m of String(traits||"").matchAll(/([odtpsa])(\++|-+)/g))base[TRAIT_STAT[m[1]]]+=(m[2][0]==="+"?1:-1)*m[2].length*C.traitU;
  const b=(grade-C.gradeMid)*C.gradeK2+(C.gradeMid-C.gradeBase)*C.gradeK, st={};
  const W=C.gradeW, wm=W.reduce((a,x)=>a+x,0)/W.length, ord=STATS.slice().sort((a,c)=>base[c]-base[a]);
  for(const k of STATS){ const w=b>0?W[ord.indexOf(k)]/wm:1; st[k]=clamp(Math.round(base[k]+b*w*(tpl[STATS.indexOf(k)]<=6?C.lowK:1)),1,STAT_MAX); }
  return st;
}
/** 実在クラブの id(並びは REAL_CLUBS の順) */
const REAL_IDS=REAL_CLUBS.map(c=>c[0]);
const POOL=(()=>{
  const C=TUNING.pack, out=[];
  for(const r of REAL_ROWS){
    const [id,ci,no,name,roles,age,grade,traits,skill,nat,ani,ptype,kp,pers]=r, rl=roles.split("/"), g=GEN_ROLE[baseRole(rl[0])];
    const ty=PTYPES[ptype]?ptype:ptypesOf(rl[0])[0], st=cardStats(ptypeSt(ty),grade,traits);
    CARDS[id]=Object.assign({ id, no, name, pos:g.pos, roles:rl, skill, age, grade, ptype:ty, kp:STYLES[kp]?kp:null,
      rar:rarOf(grade), pers:pers||null, club:REAL_CLUBS[ci][1], team:REAL_CLUBS[ci][0],
      nat:nat||NAT_POOL[hashStr("nat:"+id)%NAT_POOL.length], ani:ani!=null?ani:hashStr("ani:"+id)%ANIMALS.length },st);
    out.push(id);
  }
  // 相手クラブとしての定義。強さの段は先発11人の格の平均で、上位8クラブが5、残りが4
  const avg=REAL_CLUBS.map((c,ci)=>{ const xi=REAL_ROWS.filter(r=>r[1]===ci).slice(0,11);
    return xi.reduce((s,r)=>s+r[6],0)/xi.length; });
  const top=avg.slice().sort((a,b)=>b-a)[7];
  const rng=mulberry32(POOL_SEED);
  REAL_CLUBS.forEach((c,ci)=>{
    const [cid,name,short,color,form,kp]=c, ids=REAL_ROWS.filter(r=>r[1]===ci).map(r=>r[0]);
    const xi=ids.slice(0,11), tier=avg[ci]>=top?5:4, links=[], nLink=TUNING.club.linkBase+TUNING.club.linkTier*tier;
    for(let k=0;k<nLink*3&&links.length<nLink;k++){
      const a=xi[1+Math.floor(rng()*10)], b=xi[1+Math.floor(rng()*10)];
      if(a===b||links.some(l=>(l[0]===a&&l[1]===b)||(l[0]===b&&l[1]===a)))continue;
      links.push([a,b,clamp(Math.round(tier/2+rng()*1.2),1,3)]);
    }
    TEAMS[cid]={ id:cid, name, short, color, form, kp:ids[kp-1], xi, bench:ids.slice(11), links, tier, real:true };
  });
  // オールタイムレジェンド(→docs/43 C)。カードは ALL-TIME LEGENDS(A)。チームは legend の印(通常のリーグ・大会には入らない。課題13の相手)
  if(typeof LEGEND_ROWS!=="undefined")for(const r of LEGEND_ROWS){
    const [id,ci,no,name,roles,age,grade,traits,skill,nat,ani,ptype,kp,pers]=r, rl=roles.split("/"), g=GEN_ROLE[baseRole(rl[0])];
    const ty=PTYPES[ptype]?ptype:ptypesOf(rl[0])[0], st=cardStats(ptypeSt(ty),grade,traits), LC=LEGEND_CLUBS[ci];
    CARDS[id]=Object.assign({ id, no, name, pos:g.pos, roles:rl, skill, age, grade, ptype:ty, kp:STYLES[kp]?kp:null,
      rar:"A", legend:true, season:LC[6]||"", pers:pers||null, club:LC[1], team:LC[0],
      nat:nat||NAT_POOL[hashStr("nat:"+id)%NAT_POOL.length], ani:ani!=null?ani:hashStr("ani:"+id)%ANIMALS.length },st);
    out.push(id);
  }
  // ルーキーカード(RC。→docs/43 B)。プロデビューの年の選手。相手のクラブの16人には入らず、パックからだけ出る
  if(typeof ROOKIE_ROWS!=="undefined")for(const r of ROOKIE_ROWS){
    const [id,ci,no,name,roles,age,grade,traits,skill,nat,ani,ptype,kp,pers]=r, rl=roles.split("/"), g=GEN_ROLE[baseRole(rl[0])];
    const ty=PTYPES[ptype]?ptype:ptypesOf(rl[0])[0], st=cardStats(ptypeSt(ty),grade,traits);
    CARDS[id]=Object.assign({ id, no, name, pos:g.pos, roles:rl, skill, age, grade, ptype:ty, kp:STYLES[kp]?kp:null,
      rar:rarOf(grade), rc:true, pers:pers||null, club:REAL_CLUBS[ci][1], team:REAL_CLUBS[ci][0],
      nat:nat||NAT_POOL[hashStr("nat:"+id)%NAT_POOL.length], ani:ani!=null?ani:hashStr("ani:"+id)%ANIMALS.length },st);
    out.push(id);
  }
  if(typeof LEGEND_CLUBS!=="undefined")LEGEND_CLUBS.forEach((c,ci)=>{
    const [cid,name,short,color,form,kp,season]=c, ids=LEGEND_ROWS.filter(r=>r[1]===ci).map(r=>r[0]), xi=ids.slice(0,11), links=[];
    for(let k=0;k<xi.length;k++)for(let j=k+1;j<xi.length;j++)if((hashStr("lk:"+xi[k]+xi[j])%5)===0)links.push([xi[k],xi[j],3]);   // 伝説のチームは黄金の線が多い
    TEAMS[cid]={ id:cid, name, short, color, form, kp:ids[kp-1], xi, bench:ids.slice(11), links, tier:5, real:true, legend:true, season };
  });
  return out;
})();
/** 最初から持っている16枚(アズーロFC)。レアリティは黒として扱う */
TEAMS.azr.xi.concat(TEAMS.azr.bench).forEach(id=>{ CARDS[id].rar=CARDS[id].rar||"B"; CARDS[id].club=CARDS[id].club||"アズーロFC"; });

/** 最初の状態。持っているのはアズーロFCの16枚で、それがそのまま登録選手 */
function newCollection(){
  const coll={};
  TEAMS.azr.xi.concat(TEAMS.azr.bench).forEach(id=>coll[id]=1);
  return coll;
}
const startSquad=()=>TEAMS.azr.xi.concat(TEAMS.azr.bench);

/** 試合のあとに1枚引く。たねは任期と試合数で決まる(読み込み直しても同じカード) */
/**
 * 隠れた払い出しの率(→docs/58 §58.4 C10。画面には出さない)。Premier にいる間と、A 以上の大会・Premier のリーグの優勝の直後は
 * ワールドクラス以上の率が上がる。title … この試合で獲ったタイトル [{ comp, div }]
 */
function packLuck(S,title){
  const H=TUNING.pack.hid; let k=S&&S.grade>=3?H.premK:1;
  if((title||[]).some(t=>t.comp==="LG"?t.div>=3:H.titleGrades.includes((COMPS[t.comp]||{}).grade)))k*=H.titleK;
  return k;
}
function drawCard(S,salt,gk){
  // salt … 同じ試合で何枚か引くとき(スポンサーの選手パック)に1枚ずつ変える / gk … フラグメントのグレードの倍率(→docs/51 §51.8)
  const P=TUNING.pack, rng=mulberry32((S.seed^hashStr("pack:"+S.term+":"+S.played+(salt?":"+salt:"")))>>>0);
  let r=rng(), rar="W";
  // オイルマネー(レアスポンサーと契約中): 金パック(ワールドクラス・レジェンド)の率を oilK 倍に。ふえたぶんは白から引く(→docs/23)
  const rate=Object.assign({},P.rate);
  if(typeof oilMoney==="function"&&oilMoney(S)){ const add=(rate.K+rate.L)*(P.oilK-1); rate.K*=P.oilK; rate.L*=P.oilK; rate.W=Math.max(0,rate.W-add); }
  // フラグメントのグレード: ワールドクラス以上の率を gk 倍に。ふえたぶんは白から引く
  const lk=salt?1:packLuck(S,S.titleNow);   // 隠れた率(試合のあとの1枚だけ)
  if(lk>1){ const add=(rate.K+rate.L+rate.A)*(lk-1); rate.K*=lk; rate.L*=lk; rate.A*=lk; rate.W=Math.max(0,rate.W-add); }
  if(gk>1){ const add=(rate.K+rate.L+rate.A)*(gk-1); rate.K*=gk; rate.L*=gk; rate.A*=gk; rate.W=Math.max(0,rate.W-add); }
  for(const k of RAR_ORDER){ if(r<rate[k]){ rar=k; break; } r-=rate[k]; }
  const list=POOL.filter(id=>CARDS[id].rar===rar);
  return list[Math.floor(rng()*list.length)];
}
/** 払い出し。コレクションに足して、何を引いたかを返す。フラグメントを組んでいれば、条件に合う選手から引く(→docs/48) */
function payout(S,salt){
  const fr=!salt&&fragActive(S)?fragDraw(S):null;
  const id=fr?fr.id:drawCard(S,salt), isNew=!S.coll[id];
  S.coll[id]=(S.coll[id]||0)+1;
  return { id, isNew, frag:fr?{ hit:fr.hit, of:fr.of }:null };
}

/* ---------- フラグメント(→docs/48) ----------
   重なったカード1枚を、その選手の属性1つのフラグメントに分解する。任期をまたいで残る(S.frag {キー: 数})。
   準備の SCOUTING で最大3つ(リーグの格で 1/2/3)組み、試合のあとのカードを条件に合う選手から引く。引くたびに1つずつ使う
   グレード(→docs/51 §51.8): 交換したカードのレア度。キーの末尾に「@レア度」(白は付けない。RARE と NAME も付けない)。組むとレアの率に倍率 */
const FRAG_ATTRS=["NAME","POS","AGE","KP","SEASON","NAT","CLUB","ERA","RARE"];   // NAME … 選手の固有フラグメント(レジェンドの軌跡の報酬。→docs/50)
const fragAge=a=>a<20?"-19":a<25?"20-24":a<30?"25-29":a<35?"30-34":"35-";
const fragSeason=c=>c.season||TUNING.frag.season;
const fragEra=c=>{ const y=2000+(+String(fragSeason(c)).slice(0,2))-c.age; return y<1980?"-1979":y<2000?"1980-1999":"2000-"; };
/** カードの属性の値。RARE は白のカードには無い */
function fragVals(c){
  const v={ POS:c.roles[0]||c.pos, AGE:fragAge(c.age), KP:(SKILLS[c.skill]||{}).style||null, SEASON:fragSeason(c), NAT:c.nat, CLUB:c.team, ERA:fragEra(c), RARE:c.rar!=="W"?c.rar:null };
  for(const k in v)if(v[k]==null)delete v[k];
  return v;
}
const fragKey=(a,v,g)=>a+":"+v+(g&&g!=="W"&&a!=="RARE"&&a!=="NAME"?"@"+g:"");
/** [属性, 値, グレード]。グレードの無い古いキーは白(RARE はその値) */
const fragSplit=k=>{ const i=k.indexOf(":"), a=k.slice(0,i); let v=k.slice(i+1), g="W"; const j=v.lastIndexOf("@");
  if(j>=0&&RAR_ORDER.includes(v.slice(j+1))){ g=v.slice(j+1); v=v.slice(0,j); } else if(a==="RARE")g=v;
  return [a,v,g]; };
/** 組んだフラグメントのグレードの倍率(RARE・NAME は数えない) */
const fragGradeK=keys=>1+keys.reduce((s,k)=>{ const [a,,g]=fragSplit(k); return s+(a==="RARE"||a==="NAME"?0:TUNING.frag.gradeK[g]||0); },0);
const fragOf=S=>S.frag||(S.frag={});
const fragSlots=S=>TUNING.frag.slots[Math.max(1,Math.min(3,S.grade||1))-1];
/** セットを整える: 数の無いものを外し、組める数まで(後ろから外す) */
function fragFix(S){
  const F=fragOf(S); S.fragSet=(S.fragSet||[]).filter((k,i,a)=>F[k]>0&&a.indexOf(k)===i).slice(0,fragSlots(S));
  return S.fragSet;
}
const fragActive=S=>fragFix(S).length>0;
/** 組む・外す。同じ属性は1つまで(入れ替える) */
function fragToggle(S,key){
  fragFix(S); const i=S.fragSet.indexOf(key);
  if(i>=0){ S.fragSet.splice(i,1); return true; }
  if(!(fragOf(S)[key]>0))return false;
  const a=fragSplit(key)[0], j=S.fragSet.findIndex(k=>fragSplit(k)[0]===a);
  if(j>=0){ S.fragSet[j]=key; return true; }
  if(S.fragSet.length>=fragSlots(S))return false;
  S.fragSet.push(key); return true;
}
/** 重なったカード1枚をフラグメントに。属性は重みで1つ選ぶ。返り値はキー(交換できなければ null) */
function fragExchange(S,id){
  const c=CARDS[id]; if(!c||!(S.coll[id]>=2))return null;
  S.fragN=(S.fragN||0)+1;
  S.coll[id]--;
  return fragGrant(S,id,mulberry32((S.seed^hashStr("frag:"+S.fragN+":"+id))>>>0));
}
/** その選手の属性から、重みで1つ選んでフラグメントを足す(交換・RIVALS の勝ち。→docs/49) */
function fragGrant(S,id,rng){
  // RARE の重みは、交換したカードのレア度で変わる(→docs/51 §51.8)
  const c=CARDS[id], v=fragVals(c), W=Object.assign({},TUNING.frag.w,{ RARE:TUNING.frag.rareW[c.rar]||0 });
  const ks=Object.keys(v).filter(a=>W[a]>0), tot=ks.reduce((s,a)=>s+W[a],0); let r=rng()*tot, a=ks[ks.length-1];
  for(const k of ks){ if(r<W[k]){ a=k; break; } r-=W[k]; }
  const key=fragKey(a,v[a],c.rar), F=fragOf(S); F[key]=(F[key]||0)+1;
  return key;
}
/** 重なりをまとめて交換(どのカードも1枚は残す)。返り値は出たキーの一覧 */
function fragExchangeAll(S){
  const out=[];
  for(const id of Object.keys(S.coll))while(S.coll[id]>=2){ const k=fragExchange(S,id); if(!k)break; out.push(k); }
  return out;
}
/** 条件に合う数(RARE は数えない) */
const fragHits=(c,keys)=>{ const v=fragVals(c); return keys.filter(k=>{ const [a,x]=fragSplit(k); return a!=="RARE"&&String(v[a])===x; }).length; };
/** 組んだ条件で引く。レア度は RARE を組んだときだけ固定(ほかは標準の率)。合う数が多い選手から(全部 → 2つ → 1つ → 空振りで全員)。引いたら1つずつ使う */
function fragDraw(S){
  // 選手の固有フラグメント(NAME)を組んでいれば、その選手が確定。使うのはそのフラグメントだけ(→docs/50)
  const nk=fragFix(S).find(k=>fragSplit(k)[0]==="NAME");
  if(nk&&CARDS[fragSplit(nk)[1]]){ const F=fragOf(S); F[nk]=Math.max(0,(F[nk]||0)-1); if(!F[nk])delete F[nk]; fragFix(S); return { id:fragSplit(nk)[1], hit:1, of:1 }; }
  const set=fragFix(S).slice(), rk=set.find(k=>fragSplit(k)[0]==="RARE"), keys=set.filter(k=>k!==rk);
  const rng=mulberry32((S.seed^hashStr("fragdraw:"+S.term+":"+S.played))>>>0);
  const rar=rk?fragSplit(rk)[1]:CARDS[drawCard(S,null,fragGradeK(keys))].rar;
  const list=POOL.filter(id=>CARDS[id].rar===rar), sc=list.map(id=>fragHits(CARDS[id],keys)), mx=Math.max(0,...sc);
  const pick=list.filter((_,i)=>sc[i]===mx), id=pick[Math.floor(rng()*pick.length)];
  const F=fragOf(S); for(const k of set)F[k]=Math.max(0,(F[k]||0)-1);
  for(const k of Object.keys(F))if(!F[k])delete F[k];
  fragFix(S);
  return { id, hit:mx+(rk?1:0), of:set.length };
}
/** 組んだ条件に合う選手の数(全部合う)。画面の目安 */
function fragCount(S,keys){
  if(keys.some(k=>fragSplit(k)[0]==="NAME"))return { all:1, of:1 };
  const rk=keys.find(k=>fragSplit(k)[0]==="RARE"), ks=keys.filter(k=>k!==rk);
  const L=POOL.filter(id=>!rk||CARDS[id].rar===fragSplit(rk)[1]);
  let all=0; for(const id of L)if(fragHits(CARDS[id],ks)===ks.length)all++;
  return { all, of:L.length };
}

/**
 * 登録選手を入れ替える。out の枠(位置・先発か控えか)に in が入る。
 * **入れ替えられた選手の育成は消える**(本家と同じく、登録を外すと育てたものは残らない)。
 * 入ってきた選手は育成が初めから。
 */
function swapSquad(S,outId,inId){
  const i=S.sq.indexOf(outId);
  if(i<0||S.sq.includes(inId)||!S.coll[inId])return false;
  S.sq[i]=inId;
  if(S.layout[outId]){ S.layout[inId]=S.layout[outId]; delete S.layout[outId]; }
  if(S.kp===outId)S.kp=null;
  if(S.roles)for(const k in S.roles)if(S.roles[k]===outId)S.roles[k]=null;
  delete S.g.pl[outId];
  for(const k of Object.keys(S.g.links))if(k.split("|").includes(outId))delete S.g.links[k];
  // 外した選手あての話を片づける(答えようとして止まらないように。→docs/69 A3)
  if(S.g.tev&&S.g.tev.id===outId)S.g.tev=null;
  if(S.g.prop&&S.g.prop.id===outId)S.g.prop=null;
  if(S.g.pvoice&&S.g.pvoice.id===outId)S.g.pvoice=null;
  if(S.scoop)for(const k of ["inv","rep"]){ const x=S.scoop[k]; if(x&&SCOOPS[x.k]&&!SCOOPS[x.k].pre&&(x.id===outId||x.id2===outId)&&/\{[pq]\}/.test(SCOOPS[x.k].truth))S.scoop[k]=null; }
  S.g.pl[inId]=newPlayerGrowth();
  S.joinLines=[]; if(typeof joinTags==="function")joinTags(S,inId,S.joinLines);   // 加入: 若手は ROOKIE、熟練はベテラン(→docs/23)
  return true;
}
/** 登録選手の中で、先発と控えを入れ替える(育成は消えない) */
/** 先発11人の既定の位置を埋める。置いていない人は陣形の枠、控えの位置は消す(→docs/07 §7.10) */
function fillLayout(S){
  const f=FORMS[S.form]||FORMS[TEAMS.azr.form], on=S.sq.slice(0,11);
  on.forEach((id,i)=>{ if(!S.layout[id])S.layout[id]=[f[i][0],f[i][1]]; });
  for(const id of Object.keys(S.layout))if(!on.includes(id))delete S.layout[id];
  // KP は先発にいる人だけ。いなければクラブの既定、それも控えなら最前線の人
  if(!on.includes(S.kp))S.kp=on.includes(TEAMS.azr.kp)?TEAMS.azr.kp:on.slice().sort((a,b)=>S.layout[b][0]-S.layout[a][0])[0];
  return S.layout;
}
/** 陣形を選び直す。先発の並び順(枠の順)どおりに一括で置き直す */
function setForm(S,form){
  if(!FORMS[form])return false;
  S.form=form; S.layout={};
  fillLayout(S);
  return true;
}
function moveSquad(S,a,b){
  const i=S.sq.indexOf(a), j=S.sq.indexOf(b);
  if(i<0||j<0||i===j)return false;
  S.sq[i]=b; S.sq[j]=a;
  const la=S.layout[a], lb=S.layout[b];
  if(la||lb){ if(lb)S.layout[a]=lb; else delete S.layout[a]; if(la)S.layout[b]=la; else delete S.layout[b]; }
  return true;
}

/* ---- カードNo.(通し番号)とパラメーター合計値(→docs/06) ----
 * カードNo. はカードの id そのもの(mcb01 なら MCB01)。クラブの略号 + クラブ内の番号なので、
 * 選手を足しても既存の番号は変わらず、No.順に並べるとクラブごとにまとまる */
const cardNoOf=c=>c.id.toUpperCase();
const cnoCmp=(a,b)=>a<b?-1:a>b?1:0;
const statTotal=c=>STATS.reduce((s,k)=>s+(c[k]||0),0);
/** カードのクラブ名(実名パックがあれば実名) */
function clubOfCard(c){
  const t=c.team&&TEAMS[c.team]?TEAMS[c.team]:c.id[0]==="h"?TEAMS.azr:c.id[0]==="a"?TEAMS.ros:null;
  return t?teamNameOf(t):(c.club||"");
}

/**
 * キャプテン・キッカーを任命する(→docs/12)。id が null なら任命を解く(キッカーは自動、キャプテンは無し)。
 * キャプテンの任命ではやる気が動く。**上がるのは同じ選手に任期1回まで**(付け替えでやる気を戻せないように)、
 * 外された前のキャプテンは下がることがある。返り値は知らせの行
 */
function setRole(S,kind,id){
  if(!S.roles)S.roles={ cap:null, pk:null, fk:null, ck:null };
  const old=S.roles[kind], out=[];
  if(old===id)return out;
  S.roles[kind]=id;
  if(kind!=="cap")return out;
  const C=TUNING.cap, roll=k=>(hashStr("cap:"+S.term+":"+S.played+":"+k)%1000)/1000;
  if(old&&S.g.pl[old]&&roll("d"+old)<C.drop&&S.g.pl[old].mot>0){ S.g.pl[old].mot--; out.push(nameOf(CARDS[old])+" は腕章を外されて、やる気が下がった"); }
  if(id&&S.g.pl[id]){
    if(!S.capHist)S.capHist=[];
    const a=capApt(CARDS[id]), g=S.g.pl[id];
    if(!S.capHist.includes(id)){
      S.capHist.push(id);
      if(roll("u"+id)<C.up[a]&&g.mot<4){ g.mot++; out.push(nameOf(CARDS[id])+" はキャプテンを任されて、やる気が上がった"); }
      else if(roll("w"+id)<C.down[a]&&g.mot>0){ g.mot--; out.push(nameOf(CARDS[id])+" には腕章が重荷のようだ。やる気が下がった"); }
    }
  }
  return out;
}

/* ---- 最適配置(→docs/14)。いまの陣形の枠ごとに、その役割に合う能力 × 適性が最も高い選手を当てはめる ---- */
/** 役割ごとに重く見る能力 */
const ROLE_W={ GK:{ def:3, pow:1, tec:1 }, CB:{ def:3, pow:2, spd:1 }, SB:{ def:2, spd:2, sta:1 }, DMF:{ def:2, sta:1, tec:1 },
  CMF:{ tec:2, sta:1, off:1 }, SMF:{ spd:2, tec:1, off:1 }, OMF:{ tec:2, off:2 }, WG:{ spd:2, off:2, tec:1 }, CF:{ off:3, pow:1, spd:1 } };
/** その選手をその役割に置いたときの値(育成を入れた能力。ケガの選手はほとんど選ばない) */
function slotValue(S,id,role){
  const c=growCard(S,CARDS[id]), w=ROLE_W[role]||{}, g=S.g.pl[id];
  let v=0, n=0; for(const k in w){ v+=c[k]*w[k]; n+=w[k]; }
  return v/(n||1)*aptOf(c,role)*(g&&g.mot===0?0.3:1);
}
/** 登録16人から、いまの陣形に最適な11人と並びを決める。いちばん値の高い組から順に埋める。KP は先発に残れば引き継ぐ */
function autoSquad(S){
  const f=FORMS[S.form]||FORMS[TEAMS.azr.form], roles=f.map((p,i)=>i===0?"GK":posAt(p[0],p[1]));
  const pairs=[];
  for(const id of S.sq)roles.forEach((r,i)=>pairs.push({ id, i, v:slotValue(S,id,r) }));
  pairs.sort((a,b)=>b.v-a.v);
  const slot=new Array(roles.length).fill(null), used=new Set();
  for(const p of pairs){ if(slot[p.i]||used.has(p.id))continue; slot[p.i]=p.id; used.add(p.id); }
  S.sq=slot.concat(S.sq.filter(id=>!used.has(id)));
  S.layout={}; fillLayout(S);
  return S.sq.slice(0,11);
}
