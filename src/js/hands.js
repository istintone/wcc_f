/* =========================================================================
   決め手の場面(→docs/76): 監督の手が効いた瞬間を、試合の記録から拾って言葉にする。DOM に触らない。
   拾うのは起きたことだけ(空いた・塞いだは engine.js の refreshOpen が残した印、交代と「撃て」は出来事の並び)。
   場面 { k, id:応えた選手, vs:止めた相手, min, goal, as, win:決勝点, tie:同点弾, pt:重さ }
     k … open 空けて待たせた / sub 途中から出した / shoot 「撃て」で決まった / stop 寄せて止めた
   ========================================================================= */
/** この試合の場面を、重い順に(同じ選手は1つ)。相手が人でなければ操作していない試合には出ない */
function handsOf(M){
  const K=TUNING.hand, T=M.home, out=[], subs={}; if(T.cpu)return out;
  const hg=T.score, ag=M.away.score; let h=0, a=0, call=-1;
  for(const e of M.events){
    if(e.type==="sub"&&e.side==="H")subs[e.in]=e.min;
    if(e.type==="shootCall"&&e.side==="H")call=e.ix;
    if(e.type==="shot"&&e.res==="goal"){
      if(e.side!=="H"){ a++; continue; }
      h++;
      const win=hg>ag&&h===ag+1, tie=!win&&hg===ag&&h===hg, add=(k,id,as)=>out.push({ k, id, min:e.min, goal:true, as:!!as, win, tie,
        pt:K.goal+(win?K.win:tie?K.tie:0)+(e.min>=K.lateMin?K.late:0)-(as?K.as:0)-K.ord[k] });
      if(e.hand)add("open",e.by); if(subs[e.by]!=null)add("sub",e.by); if(call===e.ix)add("shoot",e.by);
      if(e.as){ if(e.handAs)add("open",e.as,true); if(subs[e.as]!=null)add("sub",e.as,true); }
    }else if(e.stop&&e.side==="A")out.push({ k:"stop", id:e.vs, vs:e.stop, min:e.min, goal:false, as:false, win:false, tie:false,
      pt:K.stop+(e.type==="shot"?K.block:0)+(e.min>=K.lateMin&&Math.abs(h-a)<=1?K.late:0) });
  }
  const seen=new Set();
  return out.sort((x,y)=>y.pt-x.pt||x.min-y.min).filter(x=>!seen.has(x.id)&&seen.add(x.id));
}
/** ロッカールームと新聞で話す場面を1つ決める(試合のあとに1度だけ。同じ種類は続けて出さない)。負けた試合は得点の場面だけ */
function handChoose(S,M){
  const lost=M.home.score<M.away.score, A=S.handAt||(S.handAt={}), G=TUNING.hand.gap, now=(S.term||1)*1000+S.played;
  const x=handsOf(M).find(y=>(y.goal||!lost)&&(A[y.k]==null||now-A[y.k]>=G[y.k]*(y.win||y.tie?0.5:1)))||null;
  if(x)A[x.k]=now;
  return x;
}
/** この任期でいちばんの場面を残す(任期の最終号に載る) */
function handKeep(S,M,L){
  const b=handsOf(M)[0]; if(!b||!b.goal)return;
  const pt=b.pt+(/^決勝/.test(L.label||"")&&M.home.score>M.away.score?TUNING.hand.final:0);
  if(!S.hand||S.hand.term!==S.term||pt>=S.hand.pt)S.hand={ term:S.term, no:S.played, opp:L.opp, k:b.k, id:b.id, as:b.as, min:b.min, pt };
}
const handPick=(S,key,a)=>a[hashStr("hd:"+S.term+":"+S.played+":"+key)%a.length];

/* ---- 選手の言葉。性格を3つの話し方に分ける: 熱い / 落ち着いた / 明るい ---- */
const HAND_TONE={ hot:"h", compet:"h", ambit:"h", leader:"h", cool:"c", craft:"c", mypace:"c", praise:"b", cheer:"b", sens:"b" };
const HAND_VOICE={
  open:{ h:["あの場所で待てと言われた意味が、受けた瞬間に分かりました。監督、しびれましたよ！","あそこなら誰にも邪魔されない。監督の読みに、応えるだけでした！"],
    c:["あの位置に立ったら、周りに誰もいませんでした。監督には見えていたんですね。","待っていたら、本当にボールが来ました。立つ場所ひとつで変わるものですね。"],
    b:["監督に言われた場所で待ってたら、びっくりするくらい空いてました！","あそこ、最高の場所でした！ また見つけてくださいね！"] },
  openA:{ h:["あの場所で受けたから、最後のパスが通せました。監督のおかげです！"], c:["あの位置だと、前がよく見えました。あとは通すだけでした。"], b:["あそこで受けたら、パスコースが丸見えでした！"] },
  sub:{ h:["ベンチでずっと準備していました。呼ばれた時、絶対に決めると決めていたんです！","途中からでも、試合は変えられる。それを見せたかった！"],
    c:["外から見ていて、狙う場所は決めていました。出してもらえてよかったです。","短い時間でしたが、やることははっきりしていました。"],
    b:["監督、出してくれてありがとうございます！ 最高の気分です！","名前を呼ばれた時から、なんかいける気がしてたんです！"] },
  subA:{ h:["途中から入った自分が流れを変える。その気持ちだけでした！"], c:["相手の足が止まっていたので、あの一本は通ると思いました。"], b:["入ってすぐ、いいパス出せちゃいました！"] },
  shoot:{ h:["「撃て！」の声、はっきり聞こえました。迷いが消えましたよ！","あの声がなかったら、もう一つ持っていたかもしれない。撃ってよかった！"],
    c:["監督の声で、腹が決まりました。あの一瞬を逃さずに済みました。","撃つか迷ったところに声が届きました。いいタイミングでした。"],
    b:["監督の声で、体が勝手に動いちゃいました！","「撃て！」って聞こえて、思いきり振り抜きました！"] },
  stop:{ h:["{vs}には絶対に仕事をさせない。寄せろと言われて、燃えました！","{vs}の前に立った時、ここは通さないと決めていました！"],
    c:["{vs}が浮いていたので、監督の指示は助かりました。間に合いましたね。","{vs}のそばに付いてから、楽に守れました。早めの指示のおかげです。"],
    b:["{vs}、危なかったですよね！ 監督が気づいてくれて助かりました！","{vs}を止めた時、スタンドがすごく沸いてました！"] }
};
function handSay(S,x){
  const V=HAND_VOICE[x.k+(x.as?"A":"")]||HAND_VOICE[x.k];
  return paperFill(handPick(S,x.id,V[HAND_TONE[persOf(x.id)]||"c"]),{ vs:x.vs&&CARDS[x.vs]?nameOf(CARDS[x.vs]):"相手のエース" });
}

/* ---- 新聞の言葉 ---- */
const HAND_PAPER={
  open:["{min}分、{mgr}監督が前もって立たせていた場所で、{p}がフリーになった。相手の守備は最後まで気づかなかった。","{p}がひとりで待っていた場所。{min}分のゴールは、{mgr}監督の読みから生まれた。"],
  openA:["{min}分のゴールは、空いた場所で受けた{p}のパスから。立たせたのは{mgr}監督だ。"],
  sub:["途中から送り出された{p}が、{min}分に答えを出した。{mgr}監督の采配がずばりと当たった。","{mgr}監督が切った交代の札、{p}。{min}分、その足がネットを揺らした。"],
  subA:["途中出場の{p}が{min}分のゴールをお膳立て。{mgr}監督の交代が流れを変えた。"],
  shoot:["{min}分、ベンチから飛んだ「撃て！」の声。{p}は迷わず足を振り抜いた。","{mgr}監督の叫びがピッチに響いた{min}分、{p}のシュートが決まった。"],
  stop:["{min}分、{vs}の前に{p}が立ちはだかった。その少し前、{mgr}監督が寄せるよう手を振っていた。","フリーになりかけた{vs}に、{mgr}監督が{p}を差し向ける。{min}分、その読みが相手の攻撃を断った。"]
};
const HAND_HEAD={
  win:{ open:["{mgr}監督の読み、的中！ {p}が決勝弾","誰もいない場所に{p} ― {me}が{opp}を下す"], sub:["采配ずばり！ 途中出場の{p}が決勝弾","ベンチから来た主役 {p}が{opp}を沈める"], shoot:["「撃て！」{p}の一撃で{me}が勝利","響いた監督の声 {p}が{opp}を撃ち抜く"] },
  tie:{ open:["{p}がフリーで同点弾 {me}を救った監督の読み"], sub:["途中出場の{p}が救った！ {me}、{opp}とドロー"], shoot:["「撃て！」の声に応えた{p} {me}が追いつく"] }
};
/** 選んだ場面 x の、本文の一文と(決勝点・同点弾なら)見出し。v … 記事の言葉 */
function handArticle(S,x,v){
  if(!x||!CARDS[x.id])return null;
  const w=Object.assign({},v,{ p:nameOf(CARDS[x.id]), min:x.min, vs:x.vs&&CARDS[x.vs]?nameOf(CARDS[x.vs]):"", mgr:v.mgr||"" });
  const H=!x.as&&(x.win?HAND_HEAD.win[x.k]:x.tie?HAND_HEAD.tie[x.k]:null);
  return { x, text:paperFill(handPick(S,"pp",HAND_PAPER[x.k+(x.as?"A":"")]||HAND_PAPER[x.k]),w), head:H?paperFill(handPick(S,"hd",H),w):null };
}
/** 任期の最終号の一行 */
function handTermText(S){
  const b=S.hand; if(!b||b.term!==(S.tend?S.tend.term:S.term)||!CARDS[b.id]||!TEAMS[b.opp])return "";
  const p=nameOf(CARDS[b.id]), o=teamNameOf(TEAMS[b.opp]), g=b.as?"アシスト":"ゴール";
  return { open:o+"戦、空いた場所で待っていた"+p+"の"+g, sub:o+"戦、途中から出た"+p+"の"+g, shoot:o+"戦、「撃て！」の声に応えた"+p+"のゴール" }[b.k]||"";
}
