/* =========================================================================
   盤面の芝(→docs/65 §65.15)。SQUAD・準備の4段・マッチアップ・試合で、置き場所も絵もここの1つだけを使う。
   deckBox … 盤面と控えの場所 / deckTurf … 台いっぱいの芝・ライン・ポジションの字・ゲーム名の絵
   ========================================================================= */

/** 台の大きさから、ピッチ(x・y・w・h)と控え(幅 bw)の場所を決める。**ピッチの中心を画面の中心に**(操作盤の十字とボタンのあいだ)。控えは右の余白に入れる */
function deckBox(dw,dh){
  const P=TUNING.play, bw=TUNING.view.cabBench, y=TUNING.view.cabTop, ah=dh-y-P.boardFoot;
  const w=Math.min(dw-2*bw,Math.round(ah*P.boardAspect)), h=Math.min(ah,Math.round(w/P.boardAspect));
  return { x:Math.round((dw-w)/2), y, w, h, bw, dw, dh };
}
/**
 * 控えの札を、右の操作盤の上端までに必ず5枚とも収める(→docs/69 A1)。背の高い画面ではふだんの大きさと間のまま。
 * 足りなければ、間を詰める → 札の下の余白を切る(crop: 体力のゲージが無い試合だけ)→ 札を縮める、の順
 */
function benchFit(el,sel,pad,crop){
  const L=el?[...el.querySelectorAll(sel)]:[]; if(!L.length||!pad)return;
  const V=TUNING.view.bench, n=L.length, P=(e,o)=>{ for(const k in o)o[k]==null?e.style.removeProperty(k):e.style.setProperty(k,o[k],"important"); };
  const top=el.getBoundingClientRect().top, end=pad.getBoundingClientRect().top-V.foot, full=n*V.h+(n-1)*V.gap;
  if(top+V.top+full<=end){ P(el,{ "padding-top":null, gap:null }); L.forEach(e=>P(e,{ transform:null, "transform-origin":null, "margin-bottom":null, height:null, "min-height":null, "flex-basis":null, overflow:null })); return; }
  const room=Math.max(60,end-top-V.topMin), h=crop?Math.max(V.hMin,Math.min(V.h,(room-(n-1)*V.gapMin)/n)):V.h;
  const k=Math.min(1,(room-(n-1)*V.gapMin)/(n*h)), g=Math.max(V.gapMin,Math.min(V.gap,(room-n*h*k)/Math.max(1,n-1)));
  P(el,{ "padding-top":V.topMin+"px", gap:g+"px" });
  L.forEach(e=>P(e,{ height:h+"px", "min-height":"0", "flex-basis":h+"px", overflow:h<V.h?"hidden":null, transform:k<1?"scale("+k.toFixed(3)+")":"none", "transform-origin":"50% 0", "margin-bottom":(-h*(1-k)).toFixed(1)+"px" }));
}
/** 台の芝の絵。縞はタッチラインの外までそのまま続く。帯の境目はポジションの判定、ペナルティエリアは反則の判定と同じ値。id … 絵の中の名前の頭(2つの台が同時に文書にあるため) */
function deckTurfSvg(B,id){
  const Z=TUNING.zone, O=TUNING.rule, n=v=>v.toFixed(1), u=B.h/100, W=B.w, cx=B.x+W/2, m=1.8*u;
  const L=B.x+m, R=B.x+W-m, T=B.y+m, E=B.y+B.h-m, Y=p=>B.y+p*u;
  const band=[sqT(Z.fwH),sqT(Z.dfH)], sw=(R-L)/14;
  let g='';
  for(let i=-Math.ceil(L/sw);L+i*sw<B.dw;i++)if(i&1)g+='<rect class="s" x="'+n(L+i*sw)+'" y="0" width="'+n(sw)+'" height="'+B.dh+'"/>';
  // 帯の濃淡: FW と DF は暗く、MF は明るく。いちばん外はさらに一段暗く
  g+='<rect class="z" x="'+n(L)+'" y="'+n(T)+'" width="'+n(R-L)+'" height="'+n(Y(band[0])-T)+'"/><rect class="z" x="'+n(L)+'" y="'+n(Y(band[1]))+'" width="'+n(R-L)+'" height="'+n(E-Y(band[1]))+'"/>';
  g+='<path class="o" fill-rule="evenodd" d="M0 0H'+B.dw+'V'+B.dh+'H0ZM'+n(L)+' '+n(T)+'V'+n(E)+'H'+n(R)+'V'+n(T)+'Z"/>';
  // 実寸の比: ゴールエリアはペナルティエリアの 0.455 の幅・1/3 の奥行き、円の半径は 9.15m
  const hw=(50-bdPos(0,50-O.boxX)[0])/100*W, top=Y(bdPos(O.boxH,0)[1]), bot=Y(SQ_GK[1][1]), r=hw*9.15/20.16, ga=hw*0.455, c=1.6*u;
  const arc=(y,edge,s)=>{ const sp=edge+(y-edge)*11/16.5, dx=Math.sqrt(Math.max(0,r*r-(y-sp)*(y-sp))); return 'M'+n(cx-dx)+' '+n(y)+'A'+n(r)+' '+n(r)+' 0 0 '+s+' '+n(cx+dx)+' '+n(y); };
  const box=(y0,y1,h)=>'M'+n(cx-h)+' '+n(y0)+'V'+n(y1)+'H'+n(cx+h)+'V'+n(y0);
  const gw=ga*0.62, gl=(x,y,s)=>'<rect class="g" x="'+n(cx-gw)+'" y="'+n(y)+'" width="'+n(gw*2)+'" height="'+n(s)+'"/>';
  const ln='<rect x="'+n(L)+'" y="'+n(T)+'" width="'+n(R-L)+'" height="'+n(E-T)+'"/><path d="M'+n(L)+' '+n(Y(50))+'H'+n(R)+box(T,top,hw)+box(T,T+(top-T)/3,ga)+arc(top,T,0)+box(E,bot,hw)+box(E,E-(E-bot)/3,ga)+arc(bot,E,1)+
    'M'+n(L)+' '+n(T+c)+'A'+n(c)+' '+n(c)+' 0 0 0 '+n(L+c)+' '+n(T)+'M'+n(R-c)+' '+n(T)+'A'+n(c)+' '+n(c)+' 0 0 0 '+n(R)+' '+n(T+c)+
    'M'+n(L)+' '+n(E-c)+'A'+n(c)+' '+n(c)+' 0 0 1 '+n(L+c)+' '+n(E)+'M'+n(R-c)+' '+n(E)+'A'+n(c)+' '+n(c)+' 0 0 1 '+n(R)+' '+n(E-c)+'"/><circle cx="'+n(cx)+'" cy="'+n(Y(50))+'" r="'+n(r)+'"/>';
  const tx=[["FW",0],["MF",band[0]],["DF",band[1]]].map(([t,p])=>'<text class="p" x="'+n(cx)+'" y="'+n(Math.max(T,Y(p))+5.2*u)+'" font-size="'+n(4.2*u)+'">'+t+'</text>').join("");
  // ゲーム名: 左のタッチラインのすぐ外の上寄り。上から下へ読む
  const fs=Math.min(3.5*u,L*0.5), nx=L-fs*0.72-4;
  const nm='<text class="n" transform="translate('+n(nx)+' '+n(T)+') rotate(90)" font-size="'+n(fs)+'" textLength="'+n(52*u)+'" lengthAdjust="spacing">WORLD CHAMPION CLUBS FOOTBALLERS</text>';
  const bx=B.x+W+1, by=B.y+18, bh=B.h-20;
  return '<svg class="turf" width="'+B.dw+'" height="'+B.dh+'" viewBox="0 0 '+B.dw+' '+B.dh+'" aria-hidden="true"><defs>'+
    '<pattern id="'+id+'b" width="9" height="11" patternUnits="userSpaceOnUse"><path d="M1 3v-2M4 8v-2.4M7 5v-2M2.6 10.6v-1.8M8 10v-2" stroke="#fff" stroke-opacity=".05" stroke-width=".9"/><path d="M2.5 5.5v-2M5.6 3v-2M6.4 10.4v-2" stroke="#000" stroke-opacity=".09" stroke-width=".9"/></pattern>'+
    '<linearGradient id="'+id+'s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".09" stop-color="#000" stop-opacity=".14"/><stop offset=".3" stop-color="#000" stop-opacity="0"/></linearGradient></defs>'+
    '<rect class="f" width="'+B.dw+'" height="'+B.dh+'"/>'+g+'<rect width="'+B.dw+'" height="'+B.dh+'" fill="url(#'+id+'b)"/>'+gl(0,T-1.5*u,1.5*u)+gl(0,E,1.5*u)+
    '<g class="l">'+ln+'<rect class="t" x="'+n(bx)+'" y="'+n(by)+'" width="'+n(B.bw-8)+'" height="'+n(bh)+'"/></g>'+tx+nm+'<rect width="'+B.dw+'" height="'+B.dh+'" fill="url(#'+id+'s)"/></svg>';
}
/** 台に芝を敷く。大きさが変わったときだけ描き直す */
const TURF_C={};
function deckTurf(deck,B,id){
  const k=[B.dw,B.dh].join("x"), old=deck.querySelector(":scope>.turf"); if(old&&old.dataset.k===k)return;
  const c=TURF_C[id]&&TURF_C[id].k===k?TURF_C[id]:(TURF_C[id]={ k, h:deckTurfSvg(B,id) });
  if(old)old.remove();
  deck.insertAdjacentHTML("afterbegin",c.h); deck.firstElementChild.dataset.k=k;
}
