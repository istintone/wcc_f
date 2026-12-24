/**
 * 相手チームのタグと連携の育ち(→docs/70)。DOM に触らない。
 * 自分より弱い相手ほど、任期の試合が進むほど、相手にタグが付く。何が付くかは実際に起きていることから選ぶ。
 * 弱めのクラブの KP は「覚醒の星」として、任期の間に★5 まで育つ(状態は持たず、たねと任期の進みから決まる)
 * S.ot = { tags:{ クラブ:[{ id, till }] }, beat:{ この任期に勝った数 }, run:{ リーグの連勝(負けは負の数) }, roll:"試合の番号:相手" }。任期ごとに空にする
 */
Object.assign(TAGS,{
  op_revenge:{ name:"雪辱",         st:["off","pow"], why:"前回の借りを返しに来ます",         news:"{opp}、前回の敗戦を忘れていない ― 指揮官「借りは必ず返す」" },
  op_hunt:   { name:"王者狩り",     st:["def","sta"], why:"こちらの勢いを止めることに燃えています", news:"「止めるのは我々だ」 {opp}、{me}対策に一週間" },
  op_relg:   { name:"残留争い",     st:["def","pow"], why:"残留へ、もう後がありません",       news:"{opp}、残留へ背水の陣 ― 全員守備も辞さず" },
  op_form:   { name:"上り調子",     st:["off","spd"], why:"リーグで連勝中です",               news:"{opp}が止まらない 連勝でロッカーは最高の雰囲気" },
  op_free:   { name:"失うものなし", st:["spd","sta"], why:"番狂わせを狙っています",           news:"{opp}、大物食いへ気迫 ―「失うものは何もない」" },
  op_buy:    { name:"補強成功",     st:["off","tec"], why:"新しい戦力が加わりました",         news:"{opp}、即戦力の補強がずばり 別のチームに変貌か" },
  op_coach:  { name:"新監督",       st:["def","tec"], why:"監督が代わり、立て直してきました", news:"{opp}、新監督の下で再出発 ― 守備の規律が一変" }
});
for(const id in TAGS)if(/^op_/.test(id)&&TAGS[id].st){ const T=TAGS[id], n=T.st.map(k=>STAT_LABEL[k]).join("・");
  Object.assign(T,{ scope:"team", kind:"opp", pol:1, dur:TUNING.oppTag.hold, desc:"能力すべて +"+TUNING.oppTag.all+"、"+n+" はさらに +"+TUNING.oppTag.pair }); }

Object.assign(TAGS,{
  op_rise:{ name:"急成長",   scope:"team", kind:"opp", pol:1, desc:"KP が日ごとに伸びている" },
  op_star:{ name:"覚醒の星", scope:"team", kind:"opp", pol:1, desc:"KP が覚醒した" }
});
/** 覚醒の星(→docs/70 §70.10): いまの★(0〜5)。段の高いクラブと、日程の外の試合には居ない */
function oppStarLv(S,fx){
  const Q=TUNING.oppStar, T=TEAMS[fx.opp]; if((fx.slot==null&&!fx.view)||!T||!T.kp||tierOf(fx.opp)>Q.tier)return 0;
  const j=(mulberry32((S.seed^hashStr("os:"+S.term+":"+fx.opp))>>>0)()-0.5)*2*Q.jit, pr=(S.played||0)/TUNING.club.termLen;
  return Q.at.filter(a=>pr>=a+j).length;
}
/** ★ n の星の、能力すべての伸び */
const oppStarUp=n=>Math.round((Math.min(n,4)*TUNING.oppStar.up+(n>=5?TUNING.oppStar.awake:0))*10)/10;
/** 育てたカードの表(oppGrowth)の KP を、覚醒の星の★まで引き上げる */
function oppStar(S,fx,gr){
  const n=oppStarLv(S,fx), id=TEAMS[fx.opp]&&TEAMS[fx.opp].kp, c=gr[id]; if(!n||!c)return;
  const v=oppStarUp(n), up=Object.assign({},c.up);
  for(const k of STATS){ const a=Math.min(STAT_MAX-c[k],v); if(a>0){ c[k]+=a; up[k]=(up[k]||0)+a; } }
  c.up=up; c.is=Math.max(c.is,n); c.ss=Math.max(c.ss,n); c.buffK=1+TUNING.grow.sp.buff*c.ss;
}
/** 札に出す覚醒の星(無ければ null) */
const oppStarTag=(S,fx)=>{ const n=oppStarLv(S,fx); return n>=TUNING.oppStar.show?{ id:n>=5?"op_star":"op_rise", left:null, p:TEAMS[fx.opp].kp }:null; };
const otOf=S=>S.ot||(S.ot={ tags:{}, beat:{}, run:{}, roll:"" });
const oppTags=(S,opp)=>(otOf(S).tags[opp]||[]).filter(t=>TAGS[t.id]&&t.till>S.played);
/** 先発の力(能力の合計の平均 + 成長グラフの上乗せ)。調子は入れない */
function defPower(d){
  const g=graphStatBonus(d.graph); let s=0;
  d.xi.forEach(x=>{ for(const k of STATS)s+=x.card[k]; });
  return s/d.xi.length+STATS.reduce((a,k)=>a+g[k],0);
}
/** いま付く理由のあるタグ。起きていることが先、無ければ補強と新監督 */
function oppTagWhy(S,fx){
  const O=otOf(S), id=fx.opp, L=S.league, lg=L&&L.clubs.includes(id), rk=lg?sortTable(L.table):[], out=[];
  if((O.beat[id]||0)>0)out.push("op_revenge");
  if((O.run.me||0)>=5||(lg&&L.done>=5&&rk[0]==="me"))out.push("op_hunt");
  if(lg&&L.done>=8&&rk.indexOf(id)>=rk.length-2)out.push("op_relg");
  if((O.run[id]||0)>=3)out.push("op_form");
  if(fx.kind==="cup"&&tierOf(id)<=S.grade)out.push("op_free");
  return { real:out, rest:(O.run[id]||0)<=-2?["op_coach","op_buy"]:["op_buy","op_coach"] };
}
/** 次の相手にタグを付ける。同じ試合では1度だけ(準備の間に先発を替えても変わらない) */
function oppTagRoll(S,fx,def){
  const O=otOf(S), Q=TUNING.oppTag, key=S.played+":"+fx.opp; if(O.roll===key)return; O.roll=key;
  const cap=Math.min(S.term===1?Q.first:9,Q.cap.find(c=>S.played<c[0])[1]); if(!cap)return;
  // 覚醒の星のぶんは力の差に数えない(星が育つとタグが減って、打ち消し合うため)
  const gap=defPower(playerDef(S,fx))-defPower(def)+oppStarUp(oppStarLv(S,fx))*STATS.length/11, have=oppTags(S,fx.opp), n=Math.min(cap,Q.gap.filter(g=>gap>=g).length);
  const rng=mulberry32((S.seed^hashStr("ot:"+S.term+":"+key))>>>0), W=oppTagWhy(S,fx), mix=a=>a.map(x=>[rng(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  const can=mix(W.real.filter(id=>id!=="op_revenge"||rng()<Q.revengeP)).concat(W.rest).filter(id=>!have.some(t=>t.id===id));
  for(let i=have.length;i<n;i++)if(rng()<Q.p&&can.length)have.push({ id:can.shift(), till:S.played+Q.hold });
  O.tags[fx.opp]=have;
}
/** 相手の連携の育ち: 任期が進むほど、今の線が太くなり、近い位置どうしに新しい線がつながる(自分と同じく任期の初めは元のまま) */
function oppLinks(S,def){
  const Q=TUNING.oppLink, pr=clamp((S.played||0)/TUNING.club.termLen,0,1); if(!pr)return def.links;
  const u=(a,b)=>mulberry32((S.seed^hashStr("ol:"+S.term+":"+lkey(a,b)))>>>0)(), have=new Set(def.links.map(l=>lkey(l[0],l[1])));
  const ls=def.links.map(l=>[l[0],l[1],Math.min(3,l[2]+(u(l[0],l[1])<pr*Q.up?1:0))]), P=[], X=def.xi;
  for(let i=1;i<X.length;i++)for(let j=i+1;j<X.length;j++){ const a=X[i], b=X[j], A=a.card.id, B=b.card.id;
    if(!have.has(lkey(A,B)))P.push([Math.hypot((a.h-b.h)*100,a.x-b.x)*(0.7+0.6*u(A,B)),A,B]); }
  const n=Math.round(pr*Q.add);
  P.sort((a,b)=>a[0]-b[0]).slice(0,n).forEach((p,i)=>ls.push([p[1],p[2],i<n*Q.thick?2:1]));
  return ls;
}
/** 相手の定義にタグと連携の育ちを入れる(oppDefOf の最後)。日程の試合だけ。fx.view … SEASON から見るとき(付け直さない) */
function oppTagDef(S,fx,d){
  if(fx.slot==null&&!fx.view)return d;
  d.links=oppLinks(S,d);
  if(!fx.view)oppTagRoll(S,fx,d);
  const L=oppTags(S,fx.opp); const star=oppStarTag(S,fx); d.otags=(star?[star]:[]).concat(L.map(t=>({ id:t.id, left:t.till-S.played }))); if(!L.length)return d;
  const Q=TUNING.oppTag, add={}; for(const k of STATS)add[k]=0;
  for(const t of L){ for(const k of STATS)add[k]+=Q.all; for(const k of TAGS[t.id].st)add[k]+=Q.pair; }
  const up=c=>{ const o=Object.assign({},c); for(const k of STATS)o[k]=Math.min(STAT_MAX,o[k]+add[k]); return o; };
  d.xi=d.xi.map(x=>Object.assign({},x,{ card:up(x.card) })); d.bench=d.bench.map(up);
  // 会場の熱(→docs/78 §78.7): 失うものなし … 相手の KP は沸くほど強い / 残留争い … こちらが沸きにくい
  if(L.some(t=>t.id==="op_free"))d.xi.forEach(x=>{ if(x.card.id===d.kp)x.card.blaze=true; });
  if(L.some(t=>t.id==="op_relg"))d.vdamp=TUNING.volt.tag.relg;
  return d;
}
/** 勝ったときのファンの増え方: 強い相手ほど、タグの付いた相手ほど多い */
const oppWorth=(S,fx)=>TUNING.oppTag.fansTier[clamp(tierOf(fx.opp),1,5)-1]+TUNING.oppTag.fansTag*(oppTags(S,fx.opp).length+(oppStarTag(S,fx)?1:0));
/** 試合のあと: 勝った相手と、リーグの連勝・連敗を覚える */
function oppTagAfter(S,fx,hg,ag){
  const R=otOf(S).run, put=(id,w)=>{ const r=R[id]||0; R[id]=w>0?Math.max(1,r+1):w<0?Math.min(-1,r-1):0; };
  put("me",hg-ag);
  if(hg>ag)otOf(S).beat[fx.opp]=(otOf(S).beat[fx.opp]||0)+1;
  if(fx.kind!=="league")return;
  put(fx.opp,ag-hg); for(const [h,a,x,y] of S.league.round||[]){ put(h,x-y); put(a,y-x); }
}
/** 新聞の「次の相手」の1行。無ければ null(号を作るときには、もう次の試合に進んでいる) */
function oppTagNews(S,nx,me){
  const opp=nx.opp; oppDefOf(S,Object.assign({ slot:S.slot },nx));   // ここで付ける(準備の画面と同じ結果になる)
  const st=oppStarTag(S,Object.assign({ slot:S.slot },nx)), t=oppTags(S,opp)[0], o=teamNameOf(TEAMS[opp]);
  const said=otOf(S).said||(otOf(S).said={}), sk=st&&opp+st.id;   // 星の記事は、急成長と覚醒を1クラブに1回ずつ
  if(st&&!said[sk]&&(said[sk]=1))return "【次戦】"+(st.id==="op_star"?o+"の"+nameOf(CARDS[st.p])+"がついに覚醒 ―「誰にも止められない」":o+"の"+nameOf(CARDS[st.p])+"、急成長 各国のスカウトが客席に");
  return t?"【次戦】"+TAGS[t.id].news.replace("{opp}",teamNameOf(TEAMS[opp])).replace("{me}",me):null;
}
