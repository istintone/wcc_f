/* 試合の緩急(→docs/77)。1手を見せる速さと、間だけを決める。試合の計算にも M にも触れない(読むだけ)。
   結果では決めない: 通ったか・入ったかは見ず、狙った受け手の危なさ(盤面の札の赤さと同じ値)だけで決める。
   監督が先に動かして空けた味方(p.hand。→docs/76)へのパスは、低い危なさから拾う = 読みが当たった瞬間を見せる。DOM には触らない */
const newTempo=()=>({ side:null, used:false, hd:0, k:1 });
/** いま計算した1手 L(stepMatch の返り値)の出来事ごとに { k:長さの倍率, pre:蹴る前の溜め, hold:届いたあとの間, hot, star:光を当てる選手(自分が空けた味方だけ) } を返す(見せる動きの無いものは null)。st … newTempo() の続き */
function tempoOf(M,L,st){
  const K=TUNING.tempo, called=L.some(e=>e.type==="shootCall");
  const pd=st.hd, b=M.ball; st.hd=b&&b.holder?dangerOf(b.holder):0;   // 撃つ人の危なさは、撃つ前(前の手の終わり)の値で見る
  return L.map(e=>{
    if(!e.from)return null;
    if(e.side!==st.side){ st.side=e.side; st.used=false; }
    if(e.type==="shot"){ st.k=1; return { k:1, pre:pd>=K.preAt&&!e.sp&&!called?K.pre:0, hold:0, hot:pd>=K.preAt }; }   // 「撃て」の帯があるときは、もう間がある
    if(e.type==="kickoff"||e.sp){ st.k=1; return { k:1, pre:0, hold:0, hot:false }; }
    const to=e.to&&e.type!=="carry"?teamOf(M,e.side).players.find(p=>p.id===e.to):null;
    if(to&&!st.used&&dangerOf(to)>=(to.hand?K.hand:K.hot)){ st.used=true; st.k=1; return { k:K.hotK, pre:0, hold:e.ok?K.hold:0, hot:true, star:to.hand?to.id:null }; }
    const h=e.from[0], brk=M.poss.side===e.side&&M.poss.h0<0.5&&M.poss.n<=K.brkN&&e.dest[0]>h;
    let k=brk?K.brk:h<K.backH?K.back:h<K.midH?K.mid:1;
    if(e.min>=K.lateMin&&Math.abs(M.home.score-M.away.score)<=1)k*=K.late;
    st.k+=(k-st.k)*K.ease;                    // 前の手からなだらかにつなぐ
    return { k:st.k, pre:0, hold:0, hot:false };
  });
}
