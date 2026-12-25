/* 優勝の瞬間(→docs/87)。暗がりで台座の札にクラブ名が刻まれ、引きながら光が当たり、紙吹雪が舞う。TOUCH で光の場面へ飛ぶ */
function winShow(key,H){
  const V=TUNING.view.win, st=SC.el.querySelector(".ts-stage"), W=SC.el.clientWidth, HH=SC.el.clientHeight, d=Math.min(TUNING.view.tro.dpr,devicePixelRatio||1);
  const cv=document.createElement("canvas"); cv.className="wn-cv"; cv.width=Math.round(W*d); cv.height=Math.round(HH*d); const T=T3.stage(cv,key,H.name); if(!T)return null;
  const ph=document.createElement("i"); ph.className="t3-c wn-ph"; st.replaceChildren(ph); SC.el.classList.add("t3-on","wn","wn-dk"); const bk=document.createElement("i"); bk.className="wn-bk"; SC.el.append(bk,cv);
  const fx=document.createElement("canvas"), fd=Math.min(2,d); fx.className="wn-fx"; fx.width=W*fd; fx.height=HH*fd; SC.el.appendChild(fx); const x=fx.getContext("2d");
  const o=SC.el.getBoundingClientRect(), r=ph.getBoundingClientRect(), F={ x:r.left-o.left, y:r.top-o.top, w:r.width, h:r.height }, cl=(v)=>Math.min(1,Math.max(0,v)), ez=k=>k*k*(3-2*k);
  const P=T.tip(.5,0,F.w/F.h), z=Math.min(V.zoom,W*.8/(T.wide(F.w/F.h)*F.w)), n=H.name.length, tE=V.dark+Math.min(V.engrave,.35+n*.13), tP=tE+V.hold, tL=tP+V.pull*V.lightAt, ph0=Math.asin(.12/.42);
  let t0=performance.now(), last=0, lit=false, set=false, cut=-1, ps=[], L0=0;
  const col=[teamColor(H),teamColor(H),"#f0cf75","#c9971f","#ffffff","#fff4c2"];
  const burst=(n,side)=>{ for(let i=0;i<n;i++){ const a=(-90+(side*-1)*(12+Math.random()*34))*Math.PI/180, v=(.75+Math.random()*.75)*HH*1.25; ps.push({ k:1, x:side<0?-6:W+6, y:HH*.8, vx:Math.cos(a)*v*-1*side*(side<0?1:-1), vy:Math.sin(a)*v, w:5+Math.random()*5, h:8+Math.random()*8, r:Math.random()*6, vr:(Math.random()-.5)*9, f:Math.random()*6, vf:5+Math.random()*7, c:col[Math.random()*col.length|0] }); } };
  const light=()=>{ if(lit)return; lit=true; L0=performance.now(); SC.el.classList.remove("wn-dk"); SC.el.classList.add("wn-lt"); burst(V.paper/2|0,-1); burst(V.paper/2|0,1); sndWin("light"); sndFanfare(); setTimeout(()=>{ if(cv.isConnected){ burst(V.paper/4|0,-1); burst(V.paper/4|0,1); } },650); [1150,1650].forEach(m=>setTimeout(()=>{ if(fx.isConnected)sndShutter(); },m)); };
  const f=()=>{ if(!cv.isConnected){ T.end(); return; } const nw=performance.now(), t=(nw-t0)/1000, dt=Math.min(.05,Math.max(.001,t-last)); last=t;
    const e=cl((t-V.dark)/(tE-V.dark)), p=ez(cl((t-tP)/V.pull)), s=Math.pow(z,1-p), a=t<tP?-.3+.42*ez(cl(t/tP)):.12+Math.PI*2*ez(cl((t-tP)/(V.pull*1.7))), sway=Math.max(0,t-tP-V.pull*1.7);
    const an=sway>0?TUNING.view.tro.sway*Math.sin(ph0+sway*.75):a, lt=t<tP?V.dim*ez(cl(t/V.dark)):V.dim+(1-V.dim)*cl((t-tL+.12)/.3);
    if(e<1||cut<1){ cut=e; T.cut(e); }
    // 札が画面の中央に来る寄りから、置き場所まで引く
    const px=F.x+P[0]*F.w, py=F.y+P[1]*F.h, cx=W/2+(px-W/2)*p, cy=HH*.54+(py-HH*.54)*p, R=[cx-P[0]*F.w*s,cy-P[1]*F.h*s,F.w*s,F.h*s];
    if(p>=1&&!set){ set=true; cv.width=Math.round(F.w*d); cv.height=Math.round(F.h*d); cv.className="t3-c wn-in"; ph.replaceWith(cv); }
    const swp=lit?((t-tL)%TUNING.view.tro.sweep)/1.1*3-1.5:9;
    T.draw({ a:an, b:t*.7, lit:lt, sweep:swp, vp:set?null:[R[0]*d,(HH-R[1]-R[3])*d,R[2]*d,R[3]*d], asp:F.w/F.h });
    if(t>=tL)light();
    x.setTransform(fd,0,0,fd,0,0); x.clearRect(0,0,W,HH);
    if(e>0&&e<1&&T.on(e)){ const q=T.tip(T.at(e),an,F.w/F.h), qx=R[0]+q[0]*R[2], qy=R[1]+q[1]*R[3]+Math.sin(t*46)*9; for(let i=0;i<5;i++){ const b=-Math.PI/2+(Math.random()-.35)*2.1, v=120+Math.random()*330; ps.push({ k:0, x:qx, y:qy, vx:Math.cos(b)*v, vy:Math.sin(b)*v, l:.25+Math.random()*.4, m:.6 }); }
      const g=x.createRadialGradient(qx,qy,0,qx,qy,60); g.addColorStop(0,"rgba(255,240,200,.95)"); g.addColorStop(.18,"rgba(255,190,80,.5)"); g.addColorStop(1,"rgba(255,140,30,0)"); x.globalCompositeOperation="lighter"; x.fillStyle=g; x.fillRect(qx-60,qy-60,120,120); x.globalCompositeOperation="source-over"; }
    if(lit&&t<tL+V.rain&&ps.length<V.paper*1.6&&Math.random()<dt*26)ps.push({ k:1, x:Math.random()*W, y:-12, vx:(Math.random()-.5)*50, vy:70, w:4+Math.random()*5, h:7+Math.random()*7, r:Math.random()*6, vr:(Math.random()-.5)*5, f:Math.random()*6, vf:4+Math.random()*6, c:col[Math.random()*col.length|0] });
    ps=ps.filter(q=>q.k?q.y<HH+30:q.l>0);
    for(const q of ps){ if(q.k){ const g=Math.exp(-dt*1.9); q.vx=q.vx*g+Math.sin(q.f)*26*dt; q.vy=q.vy*g+330*dt; q.f+=q.vf*dt; q.r+=q.vr*dt; q.x+=q.vx*dt; q.y+=q.vy*dt; const c=Math.cos(q.f); x.save(); x.translate(q.x,q.y); x.rotate(q.r); x.scale(1,c); x.fillStyle=q.c; x.globalAlpha=.95; x.fillRect(-q.w/2,-q.h/2,q.w,q.h); if(c<0){ x.fillStyle="rgba(0,0,0,.25)"; x.fillRect(-q.w/2,-q.h/2,q.w,q.h); } x.restore(); }
      else { q.l-=dt; q.vy+=620*dt; const ox=q.x, oy=q.y; q.x+=q.vx*dt; q.y+=q.vy*dt; x.strokeStyle="rgba(255,"+(150+q.l*200|0)+",90,"+Math.min(1,q.l*3)+")"; x.lineWidth=2; x.beginPath(); x.moveTo(ox-q.vx*.02,oy-q.vy*.02); x.lineTo(q.x,q.y); x.stroke(); } }
    requestAnimationFrame(f); };
  cv.addEventListener("webglcontextlost",()=>{ if(!cv.isConnected)return; light(); const s=T3.cache[key]; if(s){ const m=new Image(); m.src=s; m.className="t3-c wn-in"; (set?cv:ph).replaceWith(m); cv.remove(); } });   // 描く場所を取り上げられたら、止まった絵で続ける
  const cutSnd=[]; for(let i=0;i<n;i++)cutSnd.push(setTimeout(()=>{ if(cv.isConnected&&!lit)sndWin("cut",i); },(V.dark+(tE-V.dark)*(i+.3)/n)*1000));
  requestAnimationFrame(f);
  return { skip:()=>{ if(lit)return false; cutSnd.forEach(clearTimeout); T.cut(1); cut=1; ps=[]; t0=performance.now()-tL*1000; light(); return true; }, since:()=>performance.now()-L0 };
}
