/* 会場の熱(→docs/78)。両チームが1つずつ持つ隠れた値(0〜100)。画面に数字は出さず、歓声・実況・スタンドだけで伝える。
   値は2つ持つ: 試合の計算が使う M.volt(選手への影響)と、画面が見せ終わった出来事で動かす G.volt(歓声・実況)。同じ式なので、同じ所を通る。
   DOM には触らない。実況に「ボルテージ」とは言わせない */
/** この試合の熱さ(上がる量と元の温度に掛ける)。大会の格・決勝・リーグの終盤の上位争い */
function voltHeat(S,fx){
  const K=TUNING.volt.heat, C=COMPS[fx.comp];
  if(fx.kind==="friendly"||fx.comp==="FR")return K.FR;
  if(fx.kind==="league"){ const L=S.league; return L&&L.done>=K.lgFrom&&sortTable(L.table).indexOf("me")<K.lgTop?K.LGL:K.LG; }
  return (K[C&&C.grade]||K.C)*(/決勝/.test(fx.label||"")&&!/準決勝/.test(fx.label||"")?K.final:1);
}
/** 試合の始めの熱。heat … voltHeat の値。gap … 力の差(+ なら格下) */
function newVolt(M,heat){
  const K=TUNING.volt, avg=T=>T.players.reduce((s,p)=>s+STATS.reduce((a,k)=>a+p.c[k],0),0)/Math.max(1,T.players.length);
  const g=clamp((avg(M.away)-avg(M.home))/K.gap,-1,1), b=K.base*heat;
  // タグ(→docs/78 §78.7): rise … 熱の上がり方(自分の連敗タグ × 相手の「残留争い」)/ dz … 火消しでピッチにいる選手 / dzB … 控えの火消し / bz … 熱狂を力に
  const rise=(T,O)=>(T.vrise||1)*(O.vdamp||1), ids=(L,k)=>L.filter(c=>c[k]).map(c=>c.id), on=T=>T.players.map(p=>p.c);
  return { rise:{ H:rise(M.home,M.away), A:rise(M.away,M.home) }, mx:{ H:b, A:b },
    dz:{ H:ids(on(M.home),"douse"), A:ids(on(M.away),"douse") }, dzB:{ H:ids(M.home.bench,"douse"), A:ids(M.away.bench,"douse") },
    bz:{ H:ids(on(M.home).concat(M.home.bench),"blaze"), A:ids(on(M.away).concat(M.away.bench),"blaze") }, bzN:false, dzN:false,
    H:b, A:b, base:b, heat, gap:{ H:g, A:-g }, sc:{ H:0, A:0 }, tr:{ H:false, A:false }, lv:0, sayN:0, sayAt:-99, duel:false, hush:false };
}
/** 熱を x 上げる。格下ほど上がりやすく、高いほど上がりにくい。相手は少し冷める */
function voltAdd(V,s,x){
  const K=TUNING.volt, o=s==="H"?"A":"H", d=x*V.heat*(1+V.gap[s]*K.under)*V.rise[s]*(V.dz[o].length?K.tag.douse:1);
  V[s]=clamp(V[s]+d*(1-V[s]/K.soft),0,100); V[o]=clamp(V[o]-d*K.pull,0,100); V.mx[s]=Math.max(V.mx[s],V[s]);
}
/** 会場の沸き方(0〜1)。手元のチームの本拠地なので、自分の側を重く見る */
const voltCrowd=V=>clamp((V.H*0.65+V.A*0.35)/TUNING.volt.full,0,1);
/** 出来事 ev が見せ終わった。熱を動かし、実況に足す物語があれば { k, side } を返す(無ければ null) */
function voltEvent(V,ev){
  const K=TUNING.volt, A=K.add;
  if(ev.type==="sub"){ const L=V.dz[ev.side], B=V.dzB[ev.side]; if(L.includes(ev.out))L.splice(L.indexOf(ev.out),1); if(B.includes(ev.in))L.push(ev.in); return null; }
  if(ev.type==="foul"&&(ev.card==="r"||ev.card==="yr")){ const L=V.dz[ev.side]; if(L.includes(ev.by))L.splice(L.indexOf(ev.by),1); return null; }
  if(!ev.from||ev.type==="kickoff")return null;
  const s=ev.side, o=s==="H"?"A":"H";
  for(const t of ["H","A"])V[t]+=(V.base-V[t])*K.cool;
  if(ev.sk)voltAdd(V,s,A.skill);
  if(ev.dsk)voltAdd(V,o,A.skill);
  if(ev.type==="shot"){
    voltAdd(V,s,A.shot);
    if(ev.res==="save")voltAdd(V,o,A.save);
    else if(ev.res==="block")voltAdd(V,o,A.block);
    else if(ev.res==="goal"){
      const was=V.sc[s]-V.sc[o], first=V.sc.H+V.sc.A===0, turn=was===0&&V.tr[s], up=V.gap[s]>=K.upset, late=ev.min>=K.lateMin;
      V.sc[s]++; if(was===0){ V.tr[s]=false; V.tr[o]=true; }
      voltAdd(V,s,was===-1?A.tie:was===0?A.lead:was<-1?A.back:A.more);
      const k=turn?(up?"upTurn":"turn"):was===-1?(late?"tieLate":up?"upTie":"tie"):was<-1?"back":was===0&&late?"lateWin":first&&up?"upLead":null;
      V.lv=voltLv(V); if(k){ V.sayAt=ev.min; return { k, side:s }; }
      return null;
    }
  }
  // 空気の一言: 段が上がったとき・終盤の競り合い・追う側が静まったとき。間をあけて、1試合に数本まで
  const lv=voltLv(V), was=V.lv; V.lv=lv;
  if(V.sayN>=K.sayMax||ev.min-V.sayAt<K.sayGap)return null;
  const d=V.sc.H-V.sc.A, out=(k,side,id)=>{ V.sayN++; V.sayAt=ev.min; return { k, side, id }; };
  if(!V.bzN&&lv>0&&ev.ok&&V[s]>V[o]&&V.bz[s].includes(ev.by)){ V.bzN=true; return out("blaze",s,ev.by); }
  if(!V.dzN&&!ev.ok&&ev.min>=K.hushMin&&V.dz[o].includes(ev.vs)&&V.sc[o]>=V.sc[s]){ V.dzN=true; return out("douse",o,ev.vs); }
  if(lv>was)return out(lv===2?"peak":"hot",null);
  if(!V.duel&&ev.min>=K.duelMin&&Math.abs(d)<=1&&Math.min(V.H,V.A)>=K.duelV){ V.duel=true; return out("duel",null); }
  if(!V.hush&&d<0&&ev.min>=K.hushMin&&V.H<V.base+K.hushV){ V.hush=true; return out("hush",null); }
  return null;
}
/** 熱の段: 0 静か / 1 熱い / 2 最高潮。熱いほうのチームで見る */
const voltLv=V=>{ const x=Math.max(V.H,V.A), L=TUNING.volt.lv; return x>=L[1]?2:x>=L[0]?1:0; };

/** 熱の受けやすさ: 年齢 × 性格。若いほど・熱血漢ほどあてられ、熟練とクールな選手は動じない */
function heatSens(c){
  const K=TUNING.volt.on, a=c.age||26; let i=0; while(i<K.band.length&&a>K.band[i])i++;
  return K.age[i]*(K.pers[persIdOf(c.id)]||1);
}
/** 1手の始め: 前の手までの出来事で熱を動かし、選手ごとの熱(heat)と能力への掛け率(hk)を出す。乱数は使わない */
function refreshVolt(M){
  const V=M.volt, K=TUNING.volt.on;
  while(M.vi<M.events.length)voltEvent(V,M.events[M.vi++]);
  for(const T of [M.home,M.away]){ const v=V[T.side]/100, up=K.eff*(1+K.tail*Math.max(0,(V.gap[T.side]-K.tailFrom)/(1-K.tailFrom)));   // はっきり力が下のチームにだけ追い風
    for(const p of T.players){ if(p.hs==null)p.hs=heatSens(p.c); p.heat=v*p.hs; p.hk=(1+up*p.heat)*(p.c.blaze&&V[T.side]>V[T.side==="H"?"A":"H"]?1+TUNING.volt.tag.blaze:1); } }
}

/**
 * 試合のあとの、熱のタグの材料(自分のチームだけ)。turn … 逆転勝ちで同点弾か勝ち越し点を決めた選手 / hold … 熱くなった相手から、少ない点差を守り切った熟練の守り手
 */
function voltTagRes(M){
  const K=TUNING.volt.tag, w=M.home.score-M.away.score, r={ turn:[], hold:[] }; if(w<=0)return r;
  let d=0, tr=false; for(const e of M.events)if(e.type==="shot"&&e.res==="goal"){ const was=d; d+=e.side==="H"?1:-1; if(d<0)tr=true;
    if(e.side==="H"&&tr&&(was===-1||was===0)&&!r.turn.includes(e.by))r.turn.push(e.by); }
  if(!tr)r.turn=[];
  while(M.vi<M.events.length)voltEvent(M.volt,M.events[M.vi++]);
  if(w<=K.by&&M.volt.mx.A>=K.hot)r.hold=M.home.players.filter(p=>(p.gk||GROUP_OF[p.role]==="DF"||p.role==="DMF")&&(p.c.age||26)>=K.age).map(p=>p.id);
  return r;
}

/* 物語の一言(実況の帯は1行なので 20 字まで) */
const VOLT_STORY={
  upLead:["なんと先制！ 番狂わせの予感です！","格上から先に奪いました！","先に動いた！ 会場がざわついています！"],
  upTie:["追いついた！ 格上を捕まえました！","同点！ 分からなくなってきた！"],
  upTurn:["ひっくり返したーっ！ 大番狂わせか！","逆転！ 誰が予想したでしょうか！"],
  turn:["逆転！ 試合をひっくり返しました！","ついに前に出た！ 逆転です！"],
  tie:["追いついた！ 振り出しです！","同点！ 空気が変わりました！"],
  tieLate:["土壇場で追いついたーっ！！","終わらせない！ 同点です！！"],
  back:["1点返した！ まだ終わりません！","反撃の1点！ 諦めていません！"],
  lateWin:["この時間に勝ち越しーっ！！","大きな、大きな1点です！！"],
  hot:["スタンドが立ち上がりました！","声援が一段と大きくなります！","手拍子が鳴りやみません！"],
  peak:["もう何も聞こえない！ 大歓声です！","スタジアムが揺れています！！"],
  duel:["両チーム、一歩も引きません！","息をするのも忘れる展開です！"],
  blaze:["{a}、大歓声を背に前を向く！","声援が{a}の背中を押します！"],
  douse:["{a}が、すっと試合を落ち着かせます","{a}、慌てません。流れを渡しません"],
  over:["{a}、熱くなりすぎたか！","{a}、気持ちが前に出すぎた！"],   // 熱くなった選手の反則
  hush:["スタンドが静まりかえっています","重たい空気が流れています"],
};
/* 熱い試合のときだけ、ふつうの文に代わる言葉。{a} 撃った選手 / {b} 止めた選手 */
const VOLT_SAY={
  shot:["{a}、撃ったーっ！","{a}が狙う！！","さあ{a}、シュートだ！"],
  save:["{b}が止めたーっ！！","{b}、意地のセーブ！！"],
  miss:["ああーっ！ {a}、枠の外！","{a}、惜しい！！ 外れました！"],
  goal:["{a}、決めたーっ！！","{a}だーっ！！"],
};
/** 熱い段なら言葉を返す。静かなら null */
const voltSay=(V,k,ev)=>V&&voltLv(V)>0&&VOLT_SAY[k]?VOLT_SAY[k][ev.ix%VOLT_SAY[k].length]:null;
const voltLine=(r,ev)=>VOLT_STORY[r.k][(ev.ix+ev.min)%VOLT_STORY[r.k].length];
