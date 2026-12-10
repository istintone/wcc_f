/**
 * 師弟関係(→docs/53 §53.9)。レガシーに要る監督の称号へ導く。
 * 任期の序盤に、まだ取っていない称号を持つ師匠(伝説の監督。絵は MANAGER のアバター、名前はもじり。→docs/58 §58.10)から申し出が来る。受けると3つの LESSON を順に進める。
 * 条件はどれもその任期の記録(termFacts)。LESSON 3 は称号の条件そのもの。任期が終われば師弟関係も終わる。
 * DOM に触らない。画面は clubui.js の mentorInvHtml / mentorTileHtml。
 */
/** 師匠。face … 監督の絵の番号(MGR_ART。pftb のレジェンドチームの監督と同じ顔)/ ls … LESSON ごとの [名前, 師匠の言葉, 条件の文, 条件, ごほうび] */
const MENTORS={
  fighter:{ name:"ジョルジェ・モウリーノ", face:3, ls:[
    ["勝利の味","「まずは勝て。勝ちの味を知らない者に、闘いは語れない」","5勝する",x=>x.w>=5,{ mot:1 }],
    ["勝って稼げ","「勝ちは金になる。金はクラブを強くする。賞金を数えながら戦え」","賞金 50億",x=>x.money>=50,{ money:5 }],
    ["闘う者の証","「勝ち越して、100億を稼いでみせろ。それが闘将の証だ」","勝ち越し・賞金 100億",x=>x.w>x.l&&x.money>=100,null] ] },
  native:{ name:"ビクトル・デル・ボスコ", face:14, ls:[
    ["顔ぶれを信じろ","「選手を替えるのは簡単だ。信じて使い続けるほうが、よほど難しい」","10試合を先発13人以内で",x=>x.n>=10&&x.used<=13,{ boost:"link", k:1.5 }],
    ["同じ仲間で勝て","「同じ仲間で勝つ。それが、いちばん強い」","20試合を先発13人以内・勝ち越し",x=>x.n>=20&&x.used<=13&&x.w>x.l,{ mot:1 }],
    ["生え抜きの誇り","「最後まで、この仲間でやり抜け」","40試合を先発13人以内・勝ち越し",x=>x.n>=40&&x.used<=13&&x.w>x.l,null] ] },
  magic:{ name:"ペペ・ガルディオーネ", face:0, ls:[
    ["手を替えろ","「同じ手ばかりでは見透かされる。相手ごとに KP を替えてみろ」","KP を10回替える",x=>x.kpCh>=10,{ boost:"meet", k:1.5 }],
    ["替えて勝て","「替えるだけなら誰でもできる。替えて、勝て」","KP 20回・勝率 55%",x=>x.kpCh>=20&&x.wr>=0.55,{ mot:1 }],
    ["魔術の完成","「観客が、次は何が出るかと待つ。それが魔術だ」","KP 30回・勝率 55%",x=>x.kpCh>=30&&x.wr>=0.55,null] ] },
  tactician:{ name:"アルセン・ヴァンゲル", face:6, ls:[
    ["一発勝負を獲れ","「リーグは長い。だが勝ち抜き戦は一度きりだ。準備がすべてを決める」","勝ち抜き戦で1回優勝",x=>x.koWins>=1,{ boost:"set", k:1.5 }],
    ["運を味方に","「PK は運ではない。準備した者に運が寄ってくる」","勝ち抜き戦で2回優勝・PK戦で負け越さない",x=>x.koWins>=2&&x.psoW>=x.psoL,{ mot:1 }],
    ["知の冠","「4つの冠。それが、知将と呼ばれる者の条件だ」","勝ち抜き戦で4回優勝・PK戦で負け越さない",x=>x.koWins>=4&&x.psoW>=x.psoL,null] ] },
  factory:{ name:"カルミネ・アンジェロッティ", face:2, ls:[
    ["原石を磨け","「才能は磨かなければ光らない。まずは1人、完成させてみろ」","個人・特殊ともに ★5 を1人",x=>x.dual>=1,{ boost:"ind", k:1.3 }],
    ["工房を回せ","「1人では工場とは呼べない。次々に仕上げろ」","個人・特殊ともに ★5 を3人",x=>x.dual>=3,{ boost:"sp", k:1.3 }],
    ["覚醒の連鎖","「5人。そこまで育てて、ようやく一人前だ」","個人・特殊ともに ★5 を5人",x=>x.dual>=5,null] ] },
  master:{ name:"サー・アラン・ファーグスン", face:15, ls:[
    ["冠を集めろ","「名将とは、勝ち続けた者のことだ。まずは冠を3つ」","タイトル3つ",x=>x.titles>=3,{ boost:"meet", k:1.5 }],
    ["王道を歩め","「奇策はいらない。勝つべき試合に、きちんと勝て」","タイトル5つ・勝率 60%",x=>x.titles>=5&&x.wr>=0.60,{ mot:1 }],
    ["名将の器","「8つの冠と、6割の勝利。君なら届く」","タイトル8つ・勝率 60%",x=>x.titles>=8&&x.wr>=0.60,null] ] } };
const mtOf=S=>S.mt||(S.mt={ asked:0, inv:null, t:null, term:0, step:0, boost:null });
/** 師弟関係の最中か(この任期の師匠の称号) */
const mtActive=S=>{ const Z=mtOf(S); return Z.t&&Z.term===S.term&&MENTORS[Z.t]?Z.t:null; };
/** 申し出の候補: レガシーの主役(まだ持っていない・軌跡を終えていない)に要る称号で、まだ取っていないもの。表の上から */
function mtCandidate(S){
  if(typeof STORY_HEROES==="undefined")return null;
  const D=(S.story&&S.story.done)||{}, got=(S.career||[]).map(c=>c.title);
  const h=STORY_HEROES.find(h=>CARDS[h.id]&&MENTORS[h.title]&&!D[h.id]&&!(S.coll&&S.coll[h.id])&&!got.includes(h.title));
  return h?h.title:null;
}
/** 任期の序盤に申し出を立てる(HOME を描くとき)。1任期に1度 */
function mentorInvite(S){
  const Z=mtOf(S), K=TUNING.mentor;
  if(S.termOver||!S.club||Z.asked===S.term||mtActive(S))return null;
  const n=S.rec?S.rec.w+S.rec.d+S.rec.l:0; if(n>K.until)return null;
  if(!(S.career&&S.career.length)&&n<K.from)return null;   // 1任期目は数試合こなしてから(最初の HOME に詰め込まない。→docs/54 B10)
  const t=mtCandidate(S); if(!t)return null;
  Z.asked=S.term; Z.inv={ t, term:S.term };
  return Z.inv;
}
/** 申し出に答える(true = 弟子になる) */
function mentorAnswer(S,yes){
  const Z=mtOf(S); if(!Z.inv)return false;
  if(yes){ Z.t=Z.inv.t; Z.term=S.term; Z.step=0; Z.boost=null; }
  Z.inv=null; return true;
}
/** いまの LESSON の条件の進み(画面用) */
function mentorFacts(S){ const x=termFacts(S); x.n=x.w+x.d+x.l; return x; }
/** 練習の経験の倍率(k … link / meet / set / ind / sp) */
function mentorK(S,k){ const Z=S&&S.mt, b=Z&&Z.boost; return b&&b.k===k&&b.left>0&&Z.term===S.term?b.x:1; }
/** 試合のあと(applyResult から)。LESSON を越えたらごほうび。経験の倍率の残りを減らす */
function mentorAfterMatch(S,out){
  const Z=mtOf(S), t=mtActive(S);
  if(Z.boost&&Z.boost.left>0&&--Z.boost.left<=0)Z.boost=null;
  if(!t||Z.step>=3)return;
  const M=MENTORS[t], x=mentorFacts(S);
  while(Z.step<3&&M.ls[Z.step][3](x)){
    const [lb,,,,R]=M.ls[Z.step]; Z.step++;
    out.push("🎓 LESSON "+Z.step+"「"+lb+"」をやり遂げた");
    if(R&&R.mot){ for(const id of S.sq.slice(0,11)){ const g=S.g.pl[id]; if(g)g.mot=Math.min(4,(g.mot||2)+R.mot); } out.push(M.name+"「いい顔になった」(先発の調子 +1段)"); }
    if(R&&R.money){ S.money=Math.round((S.money+R.money)*100)/100; out.push(M.name+" の口利きで、資金 +"+R.money+"億"); }
    if(R&&R.boost){ Z.boost={ k:R.boost, x:R.k, left:TUNING.mentor.boostN }; out.push(M.name+" の教え: "+TUNING.mentor.boostN+"試合、"+MT_BOOST_TXT[R.boost]+"の経験 ×"+R.k); }
    if(Z.step>=3){ out.push("🎓 "+M.name+" が、監督を認めた"); if(typeof paperNews==="function")paperNews(S,{ t:"mentor", nm:M.name, ttl:TITLES.find(z=>z.id===t).name }); }
  }
}
const MT_BOOST_TXT={ link:"連携", meet:"ミーティング", set:"セットプレイ", ind:"個人練習", sp:"特殊練習" };
