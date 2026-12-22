/**
 * ゴシップの秘密の情報(スクープ。→docs/38)。DOM に触らない。
 * 新聞の号のゴシップの1つが手がかり(art.scoop)になる → 判子を押すと秘書が調べる(S.scoop.inv)→ 次の試合のあとに報告(S.scoop.rep)→ 2択
 * 次の相手の情報(pre)だけは、試合の前にその場で報告する(→docs/38 §38.7)
 */
/** 秘密の種類。pre … 次の相手の情報(その試合の前に報告し、試合が終われば消える) / rumor … ゴシップの文 / truth … 本当だったときの秘書の報告 / ch … [答え, 結果] / need … 作れる条件 */
const SCOOPS={
  ace:{ name:"エースの負傷", pre:true, rumor:"{opp}のエース {a}、練習を途中で切り上げる姿が目撃される", truth:"{opp}の {a}、やはり足を痛めているようです。次の試合、そこを突きますか？",
    ch:[["そこを突く",{ weak:true }],["見なかったことにする",{ fans:"fair" }]] },
  transfer:{ name:"移籍の迷い", rumor:"{p}に国外のビッグクラブが関心か? 関係者は「ノーコメント」", truth:"{p}さん、本当に移籍の話で迷っているようです。",
    ch:[["話を聞く",{ bet:[0.6,"growth","rebel"] }],["放っておく",{ player:"doubt" }]] },
  night:{ name:"深夜の自主練", rumor:"{p}、深夜のクラブハウスでひとり練習 ― 目撃情報", truth:"{p}さん、実は結果が出なくて焦っているみたいです。",
    ch:[["練習に付き合う",{ player:"growth", fat:0.06 }],["休ませる",{ fat:-0.06 }]] },
  pair:{ name:"昔からの仲", rumor:"{p}と{q}、オフに一緒に食事か 連携の秘密はここに?", truth:"{p}さんと{q}さん、昔からの仲だそうです。",
    ch:[["同じ組で練習させる",{ link:true }],["普段どおり",{}]] },
  sponsor:{ name:"社長の思惑", rumor:"{sp}の社長、お忍びでスタジアムに? VIP席に見慣れない姿", truth:"{sp}の社長、協賛を増やすか考えているそうです。おもてなし、しますか？",
    ch:[["もてなす(0.3億)",{ spX2:true }],["普段どおり",{}]] },
  plan:{ name:"新しい布陣", pre:true, rumor:"{opp}の監督、非公開練習で新しい布陣を試しているらしい", truth:"{opp}、次の試合で布陣を変えてくるようです。",
    ch:[["対策を練る",{ plan:true }],["気にしない",{ plan:"raw", fans:"calm" }]] },
  ob:{ name:"伝説の OB", rumor:"{town}の街で、伝説のOBらしき人物を見かけたとの声", truth:"街で見かけたのは、本当にクラブの伝説の OB でした。クラブのことを気にかけているそうです。",
    ch:[["会いに行く",{ ob:true }],["そっとしておく",{}]] },
  // ここから下は秘書が「右腕」(段3)以上のときだけ手がかりになる(lv)。額は TUNING.scoop(→docs/53 §53.2)
  invest:{ name:"投資家", lv:3, rumor:"見慣れない投資家が、{town}のクラブハウスの周りに ― 買収の噂も", truth:"あの投資家、出資先を探しているそうです。お会いになりますか？ ただ、結果が出ないと……",
    ch:[["会う(+{inv}億)",{ invest:true }],["断る",{}]] },
  ledger:{ name:"帳簿の穴", lv:3, danger:true, rumor:"クラブの経理、帳簿が合わない? 関係者は口を閉ざす", truth:"調べたところ、職員の使い込みでした。いまなら手を打てます。",
    ch:[["調べさせる(−{lf}億)",{ ledgerFix:true }],["放っておく",{ ledgerBet:true }]] },
  pain:{ name:"隠した痛み", lv:3, danger:true, rumor:"{p}、練習のあとに足を気にする仕草 ― 関係者は「問題ない」", truth:"{p}さん、痛みを隠しているようです。無理をさせると危ないかもしれません。",
    ch:[["休ませる",{ painRest:true }],["様子を見る",{ painBet:true }]] },
  poach:{ name:"引き抜き", lv:3, rumor:"ライバルクラブが{p}に接触か? 代理人の姿も", truth:"{p}さんに、ライバルクラブから引き抜きの話が来ています。",
    ch:[["引き止める(−{kp}億)",{ keep:true }],["本人に任せる",{ player:"doubt" }]] },
  rest:{ name:"主力の温存", lv:3, pre:true, rumor:"{opp}、過密日程に悲鳴 ― 主力の疲れが限界か", truth:"{opp}、次の試合で主力を休ませるつもりのようです。",
    ch:[["全力で叩く",{ rot:true }],["普段どおり",{ rot:"one", fans:"calm" }]] },
  youth:{ name:"下部組織の逸材", lv:3, rumor:"下部組織のコーチが興奮気味 ―「とんでもないのがいる」", truth:"下部組織に、とんでもない逸材がいるそうです。見に行きますか？",
    ch:[["見に行く(−{yc}億)",{ youth:true }],["今はいい",{}]] },
  bigsp:{ name:"冠スポンサー", lv:3, rumor:"大企業の幹部、スタンドで熱心にメモ ― 冠スポンサーの噂", truth:"大企業が、冠スポンサーになるか考えているそうです。おもてなし、しますか？",
    ch:[["もてなす(−{bc}億)",{ bigSp:true }],["普段どおり",{}]] } };
const scoopOf=S=>S.scoop||(S.scoop={ inv:null, rep:null, weak:null, plan:null, found:{}, readNo:-1 });
/** 名前を当てはめる(額は TUNING.scoop から) */
function scoopFill(t,x){
  const K=TUNING.scoop;
  t=t.replace(/\{inv\}/g,K.invest).replace(/\{lf\}/g,K.ledgerFix).replace(/\{kp\}/g,K.keepCost).replace(/\{yc\}/g,K.youthCost).replace(/\{bc\}/g,K.bigSpCost);
  return t.replace(/\{opp\}/g,x.opp&&TEAMS[x.opp]?teamNameOf(TEAMS[x.opp]):"").replace(/\{a\}/g,x.ace&&CARDS[x.ace]?nameOf(CARDS[x.ace]):"")
    .replace(/\{p\}/g,x.id&&CARDS[x.id]?nameOf(CARDS[x.id]):"").replace(/\{q\}/g,x.id2&&CARDS[x.id2]?nameOf(CARDS[x.id2]):"")
    .replace(/\{sp\}/g,x.sp||"").replace(/\{town\}/g,x.town||"");
}
/** 新聞の号に手がかりを作るか(paper.js の makeArticle から)。作れば { k, id, id2, opp, ace, sp, town, at, txt } */
function scoopLead(S,rng){
  if(S.termOver||rng()>=TUNING.scoop.p)return null;
  return scoopMake(S,rng);
}
/** 手がかりを1つ作る(率は見ない)。同じ種類は任期に1度まで、新しい種類は秘書の段で(→docs/53 §53.2) */
function scoopMake(S,rng){
  const K=TUNING.scoop, Z=scoopOf(S), lv=typeof secLv==="function"?secLv(S):0;
  if(!Z.tk||Z.tk.term!==S.term)Z.tk={ term:S.term, ks:[] };
  const sq=(S.sq||[]).filter(id=>CARDS[id]&&S.g&&S.g.pl[id]), nx=typeof upcoming==="function"?(upcoming(S,1)||[])[0]:null, opp=nx&&nx.opp&&TEAMS[nx.opp]?nx.opp:null;
  const ace=opp?(TEAMS[opp].kp||(TEAMS[opp].xi||[])[9]):null;
  const ok={ ace:!!(opp&&ace&&CARDS[ace]), transfer:sq.length>0, night:sq.length>0, pair:sq.length>1, sponsor:!!(S.biz&&S.biz.sp), plan:!!opp, ob:!S.obSeed,
    invest:!!S.biz&&TUNING.club.termLen-S.played>=K.investN+2, ledger:!!S.biz, pain:sq.length>0, poach:sq.length>0, rest:!!opp, youth:!!S.biz, bigsp:!!S.biz&&TUNING.club.termLen-S.played>SCHED.length-S.slot+1 };   // 約束の判定・次のスポンサー選びが任期の中に来るときだけ(→docs/69 A13)
  const w=Object.keys(SCOOPS).filter(k=>ok[k]&&(SCOOPS[k].lv||0)<=lv&&!Z.tk.ks.includes(k)).map(k=>[k,K.w[k]||1]); if(!w.length)return null;
  let r=rng()*w.reduce((a,x)=>a+x[1],0), k=w[w.length-1][0]; for(const [kk,v] of w){ if(r<v){ k=kk; break; } r-=v; }
  const a=sq[Math.floor(rng()*sq.length)], b=sq.filter(x=>x!==a)[Math.floor(rng()*Math.max(1,sq.length-1))];
  const x={ k, id:a||null, id2:b||null, opp, ace, sp:S.biz&&S.biz.sp?S.biz.sp.name:"", town:S.club?S.club.town:"", at:S.played };
  x.txt="【うわさ】"+scoopFill(SCOOPS[k].rumor,x);
  Z.tk.ks.push(k);
  return x;
}
const scoopPre=x=>!!x&&!!SCOOPS[x.k]&&!!SCOOPS[x.k].pre;
/** 相手の情報が、まだこれからの試合のものか */
const scoopFresh=(S,x)=>!S.termOver&&x.at===S.played&&((upcoming(S,1)||[])[0]||{}).opp===x.opp;
/** その手がかりを今調べられるか(古くない・ほかを調べていない・報告を待っていない)。相手の情報は、その試合の前だけ。ほかを調査中でもよい */
const scoopCanAsk=(S,sc)=>!!sc&&!sc.asked&&!scoopOf(S).rep&&!S.termOver&&(scoopPre(sc)?scoopFresh(S,sc):S.played-sc.at<=TUNING.scoop.life&&!scoopOf(S).inv);
/** 調べた結果(本当か・ただの噂か)。率は秘書の段で決まる */
function scoopReport(S,x){
  const lv=typeof secLv==="function"?secLv(S):0, ok=mulberry32((S.seed^hashStr("scp:"+S.term+":"+S.played))>>>0)()<TUNING.scoop.truth[lv];
  return Object.assign({},x,{ ok });
}
/** 秘書に調べてもらう。相手の情報はその場で報告になる */
function scoopAsk(S,sc){
  if(!scoopCanAsk(S,sc))return false;
  const Z=scoopOf(S), x=Object.assign({},sc,{ askAt:S.played }); sc.asked=true;
  if(scoopPre(sc))Z.rep=scoopReport(S,x); else Z.inv=x;
  return true;
}
/** 前の作りのセーブ: 試合の終わった相手の情報を片づける。まだこれからなら、その場で報告にする(→docs/38 §38.7) */
function scoopMigrate(S){
  const Z=S.scoop; if(!Z)return;
  if(scoopPre(Z.rep)&&!scoopFresh(S,Z.rep))Z.rep=null;
  if(scoopPre(Z.inv)){ if(!Z.rep&&scoopFresh(S,Z.inv))Z.rep=scoopReport(S,Z.inv); Z.inv=null; }
}
/** 相棒(段4)以上: 新聞を読まなくても、秘書が極秘の情報を直接持ってくる。日程を次へ進めたあとに呼ぶ(相手の情報が次の試合を指すように) */
function scoopDirect(S){
  const Z=scoopOf(S), K=TUNING.scoop, lv=typeof secLv==="function"?secLv(S):0;
  if(lv<4||Z.inv||Z.rep||S.termOver)return;
  const rng=mulberry32((S.seed^hashStr("scx:"+S.term+":"+S.played))>>>0);
  if(rng()<K.directP){ const x=scoopMake(S,rng); if(x){ x.asked=true; Z.rep=Object.assign(x,{ ok:rng()<K.truth[lv], direct:true }); } }
}
/** 試合のあと(applyResult から): 調べた結果の報告を作る・相手の弱みと采配の対策を使い終える */
function scoopAfterMatch(S,fx,out){
  const Z=scoopOf(S), K=TUNING.scoop;
  out=out||[];
  Z.weak=Z.plan=Z.rot=null;               // 相手の情報は次の1試合だけ
  if(scoopPre(Z.rep))Z.rep=null;           // 答えないまま試合が終わった相手の情報は消える
  // 出資の約束: 期限までに勝てなければ、ファンが離れる(→docs/53 §53.2)
  if(Z.invest&&S.played-Z.invest.at>=K.investN){ const w=(S.rec?S.rec.w:0)-Z.invest.w0;
    if(w<K.investW&&S.biz){ const d=Math.round(S.biz.fans*K.investFail); S.biz.fans-=d; out.push("📰 出資者が「期待外れ」と語った(ファン −"+d+"人)"); }
    Z.invest=null; }
  // 調べずに古くなった危険の手がかりは、ときどき本当に起きる
  for(const a of (S.paper||[]).slice(-8)){ const sc=a&&a.scoop; if(!sc||sc.asked||sc.dz||!SCOOPS[sc.k]||!SCOOPS[sc.k].danger||S.played-sc.at<=K.life)continue;
    sc.dz=true; const rng=mulberry32((S.seed^hashStr("scd:"+S.term+":"+S.played+":"+sc.k))>>>0);
    if(rng()<K.ignoreP)scoopHarm(S,sc,rng,out); }
  if(Z.inv&&!Z.rep&&S.played>=Z.inv.askAt){ Z.rep=scoopReport(S,Z.inv); Z.inv=null; }   // 調べ始めた次の試合の結果を反映するとき(S.played はまだ増える前)
}
/** その答えで払う額(億) */
const scoopCost=R=>{ const K=TUNING.scoop; return !R?0:R.spX2?K.spCost:R.ledgerFix?K.ledgerFix:R.keep?K.keepCost:R.youth?K.youthCost:R.bigSp?K.bigSpCost:0; };
/** 2択に答える。i = 答えの番号(ただの噂のときは i を見ない)。結果の行を返す */
function scoopAnswer(S,i){
  const Z=scoopOf(S), r=Z.rep; if(!r)return [];
  if(r.ok&&!canPay(S,-scoopCost((SCOOPS[r.k].ch[i]||[])[1])))return [];   // 足りない答えは選べない(→docs/69 A18)
  Z.rep=null; const out=[];
  if(!r.ok){ out.push("ただの噂だった"); return out; }
  Z.found[r.k]=(Z.found[r.k]||0)+1;
  if(typeof noteTag==="function")noteTag(S,"sc:"+r.k);   // COACHING NOTE のスクープ
  const R=(SCOOPS[r.k].ch[i]||[])[1]||{}, K=TUNING.scoop, rng=mulberry32((S.seed^hashStr("sca:"+S.term+":"+S.played+":"+i))>>>0);
  if(R.weak){ Z.weak={ opp:r.opp, id:r.ace }; out.push("🔎 次の試合、"+nameOf(CARDS[r.ace])+" の足を狙う");
    if(rng()<K.cheatP){ if(S.biz)S.biz.fans=Math.max(0,S.biz.fans-K.cheatFans); (S.pnews||(S.pnews=[])).push({ t:"cheat" }); out.push("📰 新聞に「卑怯な采配」と書かれた(ファン −"+K.cheatFans+"人)"); } }
  if(R.fans==="calm"&&S.biz){ S.biz.fans+=K.calmFans; out.push("ファン +"+K.calmFans+"人(どっしり構える采配が評判に)"); }
  if(R.fans==="fair"&&S.biz){ S.biz.fans+=K.fairFans; out.push("ファン +"+K.fairFans+"人(フェアプレーが評判に)"); }
  if(R.bet&&r.id&&S.g.pl[r.id]){ const [p,hit,miss]=R.bet; addPlayerTag(S,r.id,rng()<p?hit:miss,out); }
  if(R.player&&r.id&&S.g.pl[r.id])addPlayerTag(S,r.id,R.player,out);
  if(R.fat&&r.id&&S.g.pl[r.id]){ const g=S.g.pl[r.id]; g.fat=clamp((g.fat||0)+R.fat,0,TUNING.grow.int.fatMax); out.push(R.fat>0?nameOf(CARDS[r.id])+" に疲れが残った":nameOf(CARDS[r.id])+" の疲れが抜けた"); }
  if(R.link&&r.id&&r.id2&&S.g.pl[r.id]&&S.g.pl[r.id2]&&typeof linkExp==="function"){ linkExp(S,r.id,r.id2,K.linkExp); out.push("🔗 "+nameOf(CARDS[r.id])+" と "+nameOf(CARDS[r.id2])+" の連携が深まった"); }
  if(R.spX2&&S.biz){ S.money=Math.round((S.money-K.spCost)*100)/100; S.biz.spX2=true; out.push("📣 次のミッションの報酬は2倍(資金 −"+K.spCost+"億)"); }
  if(R.plan===true){ Z.plan={ opp:r.opp }; out.push("🔎 次の試合、"+teamNameOf(TEAMS[r.opp])+" の布陣の変更に備える"); }
  if(R.plan==="raw")Z.plan={ opp:r.opp, raw:true };   // 備えなくても、相手は布陣を変えてくる(→docs/71 §71.2)
  if(R.invest&&S.biz){ S.money=Math.round((S.money+K.invest)*100)/100; Z.invest={ at:S.played, w0:S.rec?S.rec.w:0 }; out.push("💰 出資を受けた(資金 +"+K.invest+"億)。"+K.investN+"試合で "+K.investW+"勝が約束"); }
  if(R.ledgerFix&&S.biz){ S.money=Math.round((S.money-K.ledgerFix)*100)/100; out.push("🧾 使い込みを止めた(調査費 −"+K.ledgerFix+"億)"); }
  if(R.ledgerBet){ if(rng()<K.ledgerP)scoopHarm(S,r,rng,out); else out.push("帳簿の件は、何も起きなかった"); }
  if(R.painRest&&r.id&&S.g.pl[r.id]){ const g=S.g.pl[r.id]; g.fat=0; if(g.mot>1)g.mot--; out.push(nameOf(CARDS[r.id])+" を休ませた(ケガは防いだが、調子は1段下がった)"); }
  if(R.painBet&&r.id&&S.g.pl[r.id]){ if(rng()<K.painP)scoopHarm(S,r,rng,out); else out.push(nameOf(CARDS[r.id])+" の足は、大事に至らなかった"); }
  if(R.keep&&r.id&&S.g.pl[r.id]){ const g=S.g.pl[r.id]; S.money=Math.round((S.money-K.keepCost)*100)/100; g.mot=Math.min(4,(g.mot||2)+1); g.bond=(g.bond||0)+K.keepBond;
    out.push("🤝 "+nameOf(CARDS[r.id])+" を引き止めた(資金 −"+K.keepCost+"億。調子が上がり、絆が深まった)"); }
  if(R.rot===true){ Z.rot={ opp:r.opp, n:2 }; out.push("🔎 次の試合、"+teamNameOf(TEAMS[r.opp])+" は主力を休ませてくる"); }
  if(R.rot==="one")Z.rot={ opp:r.opp, n:K.rotCalm };   // 叩きにいかなくても、相手は主力を休ませる(→docs/71 §71.2)
  if(R.youth&&S.biz){ S.money=Math.round((S.money-K.youthCost)*100)/100; const id=scoopRookie(S,rng);
    if(id){ S.coll[id]=(S.coll[id]||0)+1; out.push("🌱 下部組織の逸材、"+nameOf(CARDS[id])+" のルーキーカードを手に入れた(資金 −"+K.youthCost+"億)"); } }
  if(R.bigSp&&S.biz){ S.money=Math.round((S.money-K.bigSpCost)*100)/100; S.biz.spPlus=true; out.push("📣 次のスポンサーの候補に、ひとつ上の格の企業が入る(資金 −"+K.bigSpCost+"億)"); }
  if(R.ob){ S.obSeed=true; out.push("🤝 伝説の OB「チャンピオンズトロフィーか、インターナショナルクラブチャンピオンシップ。どちらかを獲ってみせたら、わたしの昔の仲間たちと一戦、どうだろう」"); }   // 2大巨頭のほのめかし(→docs/44)
  if(!out.length)out.push("いつもどおりに戻った");
  return out;
}
/** 危険が本当に起きる(帳簿の穴・隠した痛み。2択で放っておいたとき・調べずに古くなったとき) */
function scoopHarm(S,x,rng,out){
  const K=TUNING.scoop;
  if(x.k==="ledger"&&S.biz){ const d=Math.max(0,Math.round(S.money*K.ledgerLoss*100)/100), f=Math.round(S.biz.fans*K.ledgerFans);
    S.money=Math.round((S.money-d)*100)/100; S.biz.fans-=f; out.push("📰 職員の使い込みが発覚(資金 −"+d+"億・ファン −"+f+"人)"); }
  if(x.k==="pain"&&x.id&&S.g&&S.g.pl[x.id]){ const g=S.g.pl[x.id]; g.mot=0; g.injN=1; out.push("🩹 "+nameOf(CARDS[x.id])+" が足を痛めた(隠していた痛みが悪化)"); }
}
/** 下部組織の逸材: ルーキーカード(RC)から、持っていないものを優先して1枚 */
function scoopRookie(S,rng){
  const rc=Object.keys(CARDS).filter(id=>CARDS[id].rc), nw=rc.filter(id=>!S.coll[id]), L=nw.length?nw:rc;
  return L.length?L[Math.floor(rng()*L.length)]:null;
}
/** 秘書の誘導の言い回し(→docs/38 §38.5) */
const SCOOP_NUDGE=["気になるうわさが載っていますよ。もう新聞は読まれましたか？","たまにはニュースもチェックしてくださいね。ゴシップ欄が少し気になります。",
  "記者さんが何か嗅ぎつけたみたいです。紙面、ご覧になりました？","今朝の新聞、面白い記事がありましたよ。","監督、新聞を読む時間はありますか？ ひとつ、確かめたいうわさがあるんです。"];
/** 相手の定義に、調べた弱みを当てる(oppDefOf の最後)。エースの能力 −weakK、布陣の変更をしない(頑固) */
function scoopOppDef(S,fx,d){
  const Z=S&&S.scoop; if(!Z||!fx)return d;
  if(Z.weak&&Z.weak.opp===fx.opp){ const k=TUNING.scoop.weakK;
    d.xi=d.xi.map(x=>x.card.id!==Z.weak.id?x:Object.assign({},x,{ card:Object.assign({},x.card,{ off:Math.max(1,x.card.off-k), spd:Math.max(1,x.card.spd-k), tec:Math.max(1,x.card.tec-k) }) })); }
  if(Z.plan&&Z.plan.opp===fx.opp)d.pers=Z.plan.raw?"quick":"stubborn";   // 備えた … 変更をしない(頑固) / 備えない … よく動く
  // 主力の温存: 先発の上手な2人(GK を除く)が控えの選手に替わる(→docs/53 §53.2)
  if(Z.rot&&Z.rot.opp===fx.opp&&d.bench&&d.bench.length>=2){ const val=x=>typeof cardTotal==="function"?cardTotal(x.card):0;
    const top=d.xi.map((x,i)=>[i,x]).filter(([i])=>i>0).sort((a,b)=>val(b[1])-val(a[1])).slice(0,Z.rot.n||2).map(([i])=>i), bn=d.bench.slice();
    d.xi=d.xi.map((x,i)=>{ const j=top.indexOf(i); return j<0?x:Object.assign({},x,{ card:(bn[j].card||bn[j]) }); }); }
  return d;
}
