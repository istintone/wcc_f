/* =========================================================================
   カードの束から1枚ずつ盤面に置く(→docs/84)。チケットが裏返って準備のディスプレイになる動き(ticketflip.js)の続き。
   本物の画面と同じ形の写しを重ね、カードだけを見せて動かす。長さは TUNING.view.deal。クラス名は dl- で始める
   ========================================================================= */
/** レールとチケットの動きを始めたすぐあとに呼ぶ */
function dlRun(el){
  const V=TUNING.view.deal, m=rlMain(el), d=m&&m.querySelector(".cab-disp"); if(!V.on||!d||!m.querySelector(".cab-deck .sqc"))return;
  const T=TUNING.view.tk, t0=Math.max(0,T.flip+T.press-V.lead), C=el.getBoundingClientRect(), K=C.width/el.clientWidth||1;
  // 写し: ディスプレイは高さだけ。盤面はそのまま写す(場所と大きさが本物と揃う)
  const vh=rlSizes(m), cp=m.cloneNode(false), ov=document.createElement("div");
  for(const x of m.children)cp.appendChild(x===d?rlShell(d,vh):x.cloneNode(true));
  ov.className="dl-ov"; ov.setAttribute("aria-hidden","true"); ov.appendChild(cp); el.appendChild(ov); el.classList.add("dl-on");
  const L=[...cp.querySelectorAll(".cab-deck .sqc")], R=L.map(e=>e.getBoundingClientRect()), n=L.length, hx=el.clientWidth/2, hy=el.clientHeight-V.hand;
  const at=i=>t0+V.rise+(i<11?i*V.gap:11*V.gap+(i-11)*V.benchGap), D=at(n-1)+V.fly, o=x=>clamp(x/D,0,1), an=[];
  const go=(e,f)=>an.push(e.animate(f,{ duration:D, easing:"linear", fill:"both" })), px=(x,y)=>x.toFixed(1)+"px "+y.toFixed(1)+"px";
  L.forEach((e,i)=>{ const r=R[i], a=at(i), f=k=>o(a+V.fly*k), up=n-i, bk=document.createElement("div");
    const dx=hx-((r.left-C.left)+r.width/2)/K, x=dx+(up-n/2)*0.35, y=hy-((r.top-C.top)+r.height/2)/K-up*0.7;   // 束の中の場所(先に置くカードほど上)
    const rot=(i*37%7-3)*0.9+"deg", tilt=(dx>0?-1:1)*Math.min(14,Math.abs(dx)*0.09)+"deg";
    bk.className="dl-bk"; bk.innerHTML='<img src="'+LOGO_IMG.white+'" alt="">'; e.appendChild(bk); e.style.zIndex=100+up;
    // 束で下から上がる → 順に飛んで途中で表に返る → 少し高いところから置かれる
    go(e,[{ translate:px(x,y+260), offset:0 },{ translate:px(x,y+260), offset:o(t0), easing:"cubic-bezier(.2,.8,.3,1)" },{ translate:px(x,y), offset:o(t0+V.rise*0.85) },{ translate:px(x,y), offset:f(0), easing:"cubic-bezier(.3,.1,.25,1)" },
      { translate:"0px -5px", offset:f(0.8), easing:"ease-in" },{ translate:"0px 0px", offset:f(1) },{ translate:"0px 0px", offset:1 }]);
    go(e,[{ rotate:rot, offset:0 },{ rotate:rot, offset:f(0), easing:"ease-out" },{ rotate:tilt, offset:f(0.45), easing:"ease-out" },{ rotate:"0deg", offset:f(0.9) },{ rotate:"0deg", offset:1 }]);
    go(e,[{ scale:"1.12 1.12", offset:0 },{ scale:"1.12 1.12", offset:f(0), easing:"ease-in" },{ scale:".02 1.24", offset:f(0.36), easing:"ease-out" },{ scale:"1.2 1.2", offset:f(0.72), easing:"ease-in" },{ scale:".97 .97", offset:f(0.93) },{ scale:"1 1", offset:f(1) },{ scale:"1 1", offset:1 }]);
    go(bk,[{ opacity:1, offset:0 },{ opacity:1, offset:f(0.36) },{ opacity:0, offset:f(0.361) },{ opacity:0, offset:1 }]); });
  const S=L.slice(0,11).map((e,i)=>setTimeout(()=>sndCard(i),at(i)+V.fly*0.9)); if(n>11)S.push(setTimeout(()=>sndCard(-1),D-V.fly*0.1));   // 控えはまとめて1つの音
  let done=false; const fin=()=>{ if(done)return; done=true; S.forEach(clearTimeout); an.forEach(a=>a.cancel()); ov.remove(); el.classList.remove("dl-on"); if(RL.deal===fin)RL.deal=null; };
  RL.deal=fin; RL.dlAn=an; Promise.all(an.map(a=>a.finished)).then(fin,fin);
}
