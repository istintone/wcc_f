/* ゴール前の混雑をほどく(→docs/83)。クロスとシュートを蹴ったあと、競る人を手前に見せ、まわりを空ける。見た目だけで、試合には触らない
   RV.box … { f 効きの濃さ 0〜1, ids 競る人, p 競る場所 } / st.bx・by ずらした量 / st.up 跳んだ高さ */
/** 競る場所までの距離(縦は奥行きのぶん縮めて測る) */
const boxDist=(u,v,p)=>Math.hypot(u-p[0],(v-p[1])*0.65);
/** 今の出来事の競り合い { e, t, p, ids }。蹴る前は null(誰に来るかを先に見せない) */
function boxScene(list){
  const K=TUNING.view.box, e=G.cur;
  if(!K.on||!e||!e.dest||!(e.type==="cross"||e.type==="shot"&&e.sp!=="pk"&&e.sp!=="fk"))return null;
  const t=clamp(G.curT/e.dur,0,1); if(!(RV.kw&&RV.kw.ev===e&&RV.kw.go)||(e.type==="cross"&&t<K.solo))return null;
  const p=scrOf(e.side,e.dest[0],e.dest[1]), near=o=>boxDist(o.st.x,o.st.y,p);
  if(list.filter(o=>near(o)<K.crowdR).length<K.crowd)return null;
  const ids=new Set([e.by,e.to,e.vs].filter(Boolean)), gk=list.find(o=>o.p.gk&&o.T.side!==e.side);
  if(gk&&(e.type==="shot"||near(gk)<K.gkR))ids.add(gk.p.id);
  if(e.type==="cross")for(const s of ["H","A"]){   // 競る人が片方にしかいなければ、近くの1人を足す
    if(list.some(o=>o.T.side===s&&o.p.id!==e.by&&ids.has(o.p.id)))continue;
    const c=list.filter(o=>o.T.side===s&&!o.p.gk&&!ids.has(o.p.id)).sort((a,b)=>near(a)-near(b))[0];
    if(c&&near(c)<K.addR)ids.add(c.p.id); }
  return { e, t, p, ids };
}
/** 描く位置をずらす・跳ぶ・暗さを決める。札の割り振り(tagPlan)の前に呼ぶ */
function boxPlan(list,dt){
  const K=TUNING.view.box, B=RV.box||(RV.box={ f:0, ids:new Set(), p:null }), s=boxScene(list), d=dt*(RV.spd||1), ease1=ms=>1-Math.exp(-d/ms);
  if(s){ B.ids=s.ids; B.p=s.p; }
  B.f=lerp(B.f,s?1:0,ease1(s?K.in:K.out)); if(B.f<0.01)B.f=0;
  const kp=ease1(K.moveMs), ku=ease1(K.jumpMs);
  for(const o of list){ const st=o.st, f=B.ids.has(o.p.id); let bx=0, by=0, up=0;
    if(B.f&&!f&&!o.p.gk){ const dx=o.u-B.p[0], dy=(o.v-B.p[1])*0.65, r=Math.hypot(dx,dy)||0.001, k=clamp(1-r/K.clearR,0,1)*K.push; bx=dx/r*k; by=dy/r*k/0.65; }
    if(s&&f){
      if(s.e.type==="cross"&&o.p.id!==s.e.by)up=Math.sin(clamp((s.t-0.55)/0.45,0,1)*Math.PI*0.62)*(o.p.id===s.e.to&&s.e.ok?1:0.8);   // ボールが届くのに合わせて跳ぶ
      else if(s.e.type==="shot"&&o.p.gk)up=0.35*Math.sin(clamp((s.t-0.45)/0.55,0,1)*Math.PI*0.7); }
    st.bx=lerp(st.bx||0,bx,kp); st.by=lerp(st.by||0,by,kp); st.up=lerp(st.up||0,up,ku);
    o.u=clamp(o.u+st.bx,0,1); o.v=clamp(o.v+st.by,0.01,0.99);
    o.front=B.f>0.05&&f;                                                                         // 競る人は手前に描く
    o.dim=B.f&&!f?K.dim*B.f*clamp((K.near[1]-boxDist(o.u,o.v,B.p))/(K.near[1]-K.near[0]),0,1):0; }   // 暗いのは競る場所の近くだけ
}
/** 競り合いの間は、ほかの人の札を薄くする。tagPlan のあとに呼ぶ */
function boxTags(list,dt){
  if(RV.box&&RV.box.f>0.4)for(const o of list)if(!RV.box.ids.has(o.p.id))o.st.tg=lerp(o.st.tg,0,1-Math.exp(-dt/TUNING.view.box.tagMs));
}
/** 暗い写し。絵ごとに1度だけ作る(Safari は canvas の filter が使えない) */
function darkOf(im){
  if(im.dk)return im.dk;
  const c=document.createElement("canvas"), g=c.getContext("2d"); c.width=im.width; c.height=im.height;
  g.drawImage(im,0,0); g.globalCompositeOperation="source-atop"; g.fillStyle="#0e1610"; g.fillRect(0,0,c.width,c.height);
  return im.dk=c;
}
