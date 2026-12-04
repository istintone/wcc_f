/* =========================================================================
   wcc_f — レジェンドの軌跡(有名選手の任期イベント。DOM非依存)→docs/50
   ・オールタイムレジェンドの主役がレンタルで来る(条件: カードを持っていない・決めた監督の称号を過去に取った・年俸が決めた額以上)
   ・その任期の中で STEP ごとのタイトルを取ると、課題付きのイベントマッチに挑める。満たせば STEP 完了
   ・失敗したら、もう一度そのタイトルを取るまで挑めない。進んだ STEP は任期をまたいで残る
   ・5つ越えると、その選手の固有フラグメント NAME:<id> を1度だけ(→docs/48)
   ・主役が出るのはイベントマッチだけ。物語の言葉は、実名パック(PACK.story)があればそれを、無ければ架空の型を使う
   ========================================================================= */

/** 主役(はじめの6人)。title … 過去に取っている監督の称号 / pay … いまの年俸(億)がこれ以上 */
const STORY_HEROES=[
  { id:"acm09", title:"magic",     pay:2 },
  { id:"ars11", title:"fighter",   pay:2 },
  { id:"rma10", title:"master",    pay:3 },
  { id:"mun09", title:"native",    pay:3 },
  { id:"int08", title:"tactician", pay:4 },
  { id:"bar10", title:"factory",   pay:5 } ];
/** STEP ごとの起きる条件(タイトル)と相手。tier … 相手の強さの段 / max … 成長グラフを上限に / legend … 主役の元の伝説のチーム */
const STORY_STEPS=[
  { comps:["PRE"],        tier:3 },
  { comps:["LG"],         tier:4 },
  { comps:["KINGS","NSC"],tier:5 },
  { comps:["CONTI","W4"], tier:5, max:true },
  { comps:["CT","ICC"],   legend:true } ];
/** 課題(ポジションのまとまりごと)。FW は得点、MF は得点かアシスト、DF・GK は無失点など */
const STORY_MISSIONS={
  FW:["goal","clean","slump","comeback","lgGoal"],
  MF:["goalAst","clean","slump","comeback","lgGoalAst"],
  DF:["cs","win2","slump","comeback","lgCs"] };
const STORY_MIS_TXT={ goal:"{n} が得点する", goalAst:"{n} が得点かアシストを記録する", clean:"無失点で勝つ", cs:"無失点で終える", win2:"2点差以上で勝つ",
  slump:"{n} は絶不調。それでも勝つ", comeback:"先に失点し、逆転で勝つ", lgGoal:"伝説のチームに、{n} が得点して勝つ",
  lgGoalAst:"伝説のチームに、{n} が得点かアシストして勝つ", lgCs:"伝説のチームに、無失点で勝つ" };
/** 架空の言葉の型(実名パックの台本が無いとき)。{n} … 選手名 */
const STORY_INV=["監督、はじめまして。君のクラブで、もう一度ボールを追いかけてみたいんだ。しばらく、ここに置いてもらえないかな?",
  "また会えたね。物語の続きを、君のクラブで書かせてほしい。"];
const STORY_TPL={ label:["デビュー","頭角","試練","頂点への道","伝説"],
  pre:["{n}、いよいよプロの舞台へ。まずは結果で示したい。","代表にも名前が挙がり始めた。監督の求める勝ち方で、評価を確かなものにしたい。",
    "新しい環境で、思うようにいかない日が続く。それでも結果を出さなければならない。","頂点まで、あと少し。先に失点しても、下を向かない。",
    "物語の最後のページ。伝説と呼ばれたあのチームと、もう一度向き合う。"],
  post:["{n}、鮮烈なデビュー。スカウトの目に留まり、名門への道が開けた。","{n}、チームの柱に。世界がその名を知り始めた。",
    "{n}、苦しみの中でつかんだ勝利。試練は、彼をもう一段強くした。","{n}、頂点に立つ。この日のことを、誰もが語り継ぐ。",
    "{n}、伝説の完結。次の舞台へ、静かに歩き出す。"] };
const storyOf=S=>S.story||(S.story={ hero:null, term:0, inv:null, asked:0, step:{}, done:{}, ready:false });
const storyGroup=c=>c.pos==="FW"?"FW":c.pos==="MF"?"MF":"DF";
/** いまレンタル中の主役(任期が変わったら終わり) */
const storyHero=S=>{ const Z=storyOf(S); return Z.hero&&Z.term===S.term&&CARDS[Z.hero]?Z.hero:null; };
const storyStep=(S,id)=>storyOf(S).step[id]||0;
/** 主役の物語の言葉。k … "label" | "pre" | "post" / i … STEP(0〜4) */
function storyText(id,k,i){
  const P=typeof PACK!=="undefined"&&PACK.story&&PACK.story[id], s=P&&P.steps&&P.steps[i]&&P.steps[i][k];
  return String(s||STORY_TPL[k][i]).split("{n}").join(nameOf(CARDS[id]));
}
/** 招待のときに主役が話す言葉。again … 続きから */
function storyInvText(id,again){
  const P=typeof PACK!=="undefined"&&PACK.story&&PACK.story[id], s=P&&(again?P.again:P.invite);
  return String(s||STORY_INV[again?1:0]).split("{n}").join(nameOf(CARDS[id]));
}
const storyMission=(id,i)=>STORY_MISSIONS[storyGroup(CARDS[id])][i];
const storyMisText=(id,i)=>STORY_MIS_TXT[storyMission(id,i)].split("{n}").join(nameOf(CARDS[id]));
/** 過去の任期で取った監督の称号 */
const storyTitles=S=>(S.career||[]).map(c=>c.title);
/** レンタルの条件を満たす主役(表の上から) */
function storyCandidates(S){
  const Z=storyOf(S), pay=S.pay!=null?S.pay:TUNING.term.pay0, got=storyTitles(S);
  return STORY_HEROES.filter(h=>CARDS[h.id]&&!(S.coll&&S.coll[h.id])&&!Z.done[h.id]&&got.includes(h.title)&&pay>=h.pay);
}
/** 任期に1回、招待を出すか決める(HOME を開いたときに呼ぶ) */
function storyInvite(S){
  const Z=storyOf(S); if(S.termOver||!S.club||Z.asked===S.term||storyHero(S))return null;
  Z.asked=S.term; const c=storyCandidates(S)[0]; Z.inv=c?{ id:c.id, term:S.term }:null;
  return Z.inv;
}
function storyAnswer(S,yes){
  const Z=storyOf(S); if(!Z.inv)return false;
  if(yes&&Z.inv.term===S.term){ Z.hero=Z.inv.id; Z.term=S.term; Z.ready=false; }
  Z.inv=null; return true;
}
/** タイトルを取ったとき(applyResult から)。主役がいて、次の STEP の条件なら挑めるようにする */
function storyOnTitle(S,comp,out){
  const id=storyHero(S); if(!id)return; const Z=storyOf(S), i=storyStep(S,id);
  if(i>=STORY_STEPS.length||Z.ready||!STORY_STEPS[i].comps.includes(comp))return;
  Z.ready=true; out.push("📜 レジェンドの軌跡: "+nameOf(CARDS[id])+" の STEP "+(i+1)+"「"+storyText(id,"label",i)+"」に挑める");
}
/** イベントマッチの両チームを作る */
function storySetup(S){
  const id=storyHero(S), Z=storyOf(S); if(!id||!Z.ready)return null;
  const i=storyStep(S,id), st=STORY_STEPS[i], mis=storyMission(id,i), G0=TUNING.grow;
  const home=playerDef(S,{ kind:"friendly", opp:null }), hc=Object.assign({},CARDS[id],{ cond:G0.mot.mul[G0.mot.start], gm:G0.mot.start, injK:1, fat0:0 });
  if(mis==="slump"){ hc.cond=G0.mot.mul[1]; hc.gm=1; }
  // 主役は同じ役割 → 同じポジション → MF の選手と入れ替わる
  const role=hc.roles[0], k=[s=>s.card.roles&&s.card.roles[0]===role,s=>s.card.pos===hc.pos,s=>s.card.pos==="MF"].map(f=>home.xi.findIndex((s,j)=>j>0&&f(s))).find(j=>j>0);
  const out=home.xi[k].card.id; home.xi[k]=Object.assign({},home.xi[k],{ card:hc });
  if(home.kp===out)home.kp=id; for(const r in home.roles||{})if(home.roles[r]===out)home.roles[r]=null;
  home.links=(home.links||[]).filter(l=>l[0]!==out&&l[1]!==out);
  let away, opp;
  if(st.legend){ opp=CARDS[id].team; away=oppDefOf(S,{ opp, kind:"cup" });
    const j=away.xi.findIndex(s=>s.card.id===id); if(j>=0){ const b=away.bench.find(c=>c.pos===CARDS[id].pos)||away.bench[0]; away.xi[j]=Object.assign({},away.xi[j],{ card:b }); away.bench=away.bench.filter(c=>c!==b); }
    if(away.kp===id)away.kp=null; away.links=(away.links||[]).filter(l=>l[0]!==id&&l[1]!==id); away.rareOpp=true; }
  else{ const W=worldOf(S), L=W.clubs.filter(c=>tierOf(c)===st.tier); opp=L[hashStr("story:"+id+":"+i+":"+S.term)%L.length]; away=oppDefOf(S,{ opp, kind:"cup" }); }
  if(st.max||st.legend){ const mx=TUNING.grow.graph.max; away.graph={ O:mx, D:mx, R:mx, C:mx, S:mx, P:mx, gold:{ O:true, D:true, R:true, C:true, S:true, P:true } }; }
  return { id, step:i, mis, home, away, opp, seed:(S.seed^hashStr("storym:"+id+":"+i+":"+S.term+":"+S.played))>>>0 };
}
/** 課題を満たしたか */
function storyCheck(mis,id,M){
  const hg=M.home.score, ag=M.away.score, win=hg>ag, goals=M.events.filter(e=>e.type==="shot"&&e.res==="goal");
  const g=goals.some(e=>e.side==="H"&&e.by===id), a=goals.some(e=>e.side==="H"&&e.as===id), first=goals[0];
  return { goal:g, goalAst:g||a, clean:win&&ag===0, cs:ag===0, win2:hg-ag>=2, slump:win, comeback:win&&!!first&&first.side==="A",
    lgGoal:win&&g, lgGoalAst:win&&(g||a), lgCs:win&&ag===0 }[mis]||false;
}
/** イベントマッチが終わった。満たせば STEP 完了(5つで固有フラグメント)。どちらでも、次はまたタイトルを取るまで挑めない */
function storyResult(S,M){
  const id=storyHero(S), Z=storyOf(S); if(!id)return null;
  const i=storyStep(S,id), mis=storyMission(id,i), ok=storyCheck(mis,id,M);
  Z.ready=false; let frag=null;
  if(ok){ Z.step[id]=i+1;
    if(i+1>=STORY_STEPS.length){ Z.done[id]=true; const F=fragOf(S), key="NAME:"+id; F[key]=(F[key]||0)+1; frag=key; } }
  return { id, step:i, ok, frag, done:!!Z.done[id] };
}
/** STEP を越えた号の1面(→docs/50 §50.8)。足跡はリード、選手の思いは引用、写真は主役。試合の号と見分けるため ls を付ける */
function storyArticle(S,r,st,M){
  if(!r||!r.ok||typeof addArticle!=="function")return null;
  const id=r.id, i=r.step, nm=nameOf(CARDS[id]), me=S.club?S.club.name:TEAMS.azr.name, T=TEAMS[st.opp], hg=M.home.score, ag=M.away.score;
  const a={ no:S.played, ls:true, term:S.term, comp:"FR", compTxt:"LEGEND STORY ・ STEP "+(i+1), label:"", opp:st.opp, hg, ag, pso:null,
    kind:r.done?"title":hg>ag?"win":hg<ag?"lose":"draw", topic:"story", tag:"LEGEND STORY ・ STEP "+(i+1)+"「"+storyText(id,"label",i)+"」",
    head:nm+"の軌跡 ―「"+storyText(id,"label",i)+"」", sub:"MISSION クリア: "+storyMisText(id,i)+" ・ "+me+" "+hg+" - "+ag+" "+(T?teamNameOf(T):""),
    lead:storyText(id,"post",i), quote:nm+"「"+storyText(id,"pre",i)+"」", side:r.done?["【独占】"+nm+"、伝説の軌跡を完走。その名を刻んだフラグメントが監督の手に"]:[], mvp:null, photo:id };
  addArticle(S,a);
  return a;
}
