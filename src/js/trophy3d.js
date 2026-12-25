/* トロフィーの立体(→docs/86)。形を式で作り、金属とガラスの映り込みを付けて描く。画像ファイルは持たない。T3.icon … 棚の絵 / T3.live … 回るトロフィー / T3.warm … 先に絵を作っておく */
const T3=(()=>{
const PI=Math.PI, TAU=PI*2, M={ gold:0, silver:1, bronze:2, stone:3, navy:4, green:5, red:6, globe:7, plate:8, velvet:9, ice:10, blue:11, teal:12, violet:13, amber:14, smoke:15, goldBall:17, silverBall:18, bronzeBall:19 };
/* ---- 形 ---- */
const nz=v=>{ const l=Math.hypot(...v)||1; return v.map(x=>x/l); }, cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], sb=(a,b)=>a.map((x,i)=>x-b[i]);
function mesh(){ return { v:[], i:[] }; }
/** f(u,w) → 点。格子にして、法線は差分で */
function grid(g,f,nu,nw,m,o){ o=o||{}; const b=g.v.length/9, e=1e-3;
  for(let a=0;a<=nu;a++)for(let c=0;c<=nw;c++){ const u=a/nu, w=c/nw, p=f(u,w), u0=Math.max(0,u-e), u1=Math.min(1,u+e), w0=Math.max(0,w-e), w1=Math.min(1,w+e);
    let n=cr(sb(f(u,w1),f(u,w0)),sb(f(u1,w),f(u0,w))); if(Math.hypot(...n)<1e-12)n=o.pole?o.pole(p):[0,1,0]; n=nz(n); if(o.flip)n=n.map(x=>-x); g.v.push(...p,...n,m,u,w); }
  for(let a=0;a<nu;a++)for(let c=0;c<nw;c++){ const q=b+a*(nw+1)+c; g.i.push(q,q+1,q+nw+1,q+1,q+nw+2,q+nw+1); } }
/** なめらかな曲線(点を通る) */
const spline=P=>{ const n=P.length-1; return t=>{ const x=Math.min(n-1e-6,Math.max(0,t*n)), i=Math.floor(x), k=x-i, p=j=>P[Math.max(0,Math.min(n,j))], a=p(i-1), b=p(i), c=p(i+1), d=p(i+2);
  return b.map((_,j)=>0.5*((2*b[j])+(-a[j]+c[j])*k+(2*a[j]-5*b[j]+4*c[j]-d[j])*k*k+(-a[j]+3*b[j]-3*c[j]+d[j])*k*k*k)); }; };
/** ろくろ。P … [半径,高さ] を下から上へ */
function lathe(g,P,m,o){ o=o||{}; const s=o.line?(t=>{ const n=P.length-1, x=Math.min(n-1e-6,t*n), i=Math.floor(x), k=x-i; return [P[i][0]+(P[i+1][0]-P[i][0])*k,P[i][1]+(P[i+1][1]-P[i][1])*k]; }):spline(P);
  grid(g,(u,w)=>{ const [r,y]=s(u), a=w*TAU; return [Math.max(0,r)*Math.cos(a),y,-Math.max(0,r)*Math.sin(a)]; },o.nu||P.length*8,o.nw||96,m,{ flip:o.flip }); }
/** 段のある台(角ごとに面を分ける)。角は少し丸める */
function steps(g,L,m,nw){ for(let i=0;i<L.length-1;i++)lathe(g,[L[i],L[i+1]],m,{ line:true, nu:1, nw }); }
/** 管: 道 c(t) に沿って断面 [横,縦](四角に近い丸) */
function tube(g,c,rx,ry,m,o){ o=o||{}; const pw=o.pw||1, fr=t=>{ const p=c(t), d=nz(sb(c(Math.min(1,t+1e-3)),c(Math.max(0,t-1e-3)))), up=o.up?o.up(t):[0,0,1], s=nz(cr(d,up)), q=cr(s,d); return [p,s,q]; };
  const sg=(x,e)=>Math.sign(x)*Math.pow(Math.abs(x),e), rad=typeof rx==="function"?rx:()=>[rx,ry];
  grid(g,(u,w)=>{ const [p,s,q]=fr(u), a=w*TAU, [x,y]=rad(u), A=sg(Math.cos(a),pw)*x, B=sg(Math.sin(a),pw)*y; return p.map((v,i)=>v+s[i]*A+q[i]*B); },o.n||72,o.k||20,m,{ flip:o.flip }); }
function ball(g,c,r,m,n){ grid(g,(u,w)=>{ const t=u*PI, a=w*TAU; return [c[0]+r*Math.sin(t)*Math.cos(a),c[1]-r*Math.cos(t),c[2]-r*Math.sin(t)*Math.sin(a)]; },n||20,(n||20)*2,m,{ pole:p=>[0,p[1]>c[1]?1:-1,0] }); }
/** 星(厚みと面取り) */
function star(g,c,R,th,m){ const P=[]; for(let i=0;i<10;i++){ const a=PI/2+i*PI/5, r=i%2?R*0.42:R; P.push([Math.cos(a)*r,Math.sin(a)*r]); }
  const tri=(a,b,d)=>{ const n=nz(cr(sb(b,a),sb(d,a))), k=g.v.length/9; for(const p of [a,b,d])g.v.push(p[0]+c[0],p[1]+c[1],p[2]+c[2],...n,m,0,0); g.i.push(k,k+1,k+2); };
  for(let i=0;i<10;i++){ const a=P[i], b=P[(i+1)%10]; tri([0,0,th],[a[0],a[1],0],[b[0],b[1],0]); tri([0,0,-th],[b[0],b[1],0],[a[0],a[1],0]); } }
/** 台座: 黒い石の段 + 金の帯 + 前のプレート */
function base(g,h,r,met,y0){ const y=y0||0, b=0.018;
  steps(g,[[0,y],[r,y],[r+b,y+b],[r+b,y+h*0.42],[r,y+h*0.42+b],[r*0.9,y+h*0.42+b]],M.stone);
  steps(g,[[r*0.9,y+h*0.42+b],[r*0.9+0.012,y+h*0.45+b],[r*0.9+0.012,y+h*0.5+b],[r*0.88,y+h*0.53+b]],met);
  steps(g,[[r*0.88,y+h*0.53+b],[r*0.84,y+h-b],[r*0.84-b,y+h],[0,y+h]],M.stone);
  const a0=0.62, py=y+h*0.07+b, ph=h*0.29, R=r+b+0.006;   // プレート
  grid(g,(u,w)=>{ const a=PI/2+a0-w*2*a0+0, x=Math.cos(a)*R, z=Math.sin(a)*R; return [x,py+u*ph,z]; },2,24,M.plate,{});
  return y+h; }
const S={};
/* INT'L CC: 紺の地球を、傾いた2本の金の輪が回る。頂に星 */
S.ICC=()=>{ const g=mesh(), h=mesh(), t=base(g,0.62,0.62,M.gold);
  lathe(g,[[0.50,t],[0.47,t+0.03],[0.30,t+0.10],[0.15,t+0.26],[0.105,t+0.46],[0.12,t+0.58]],M.gold); lathe(g,[[0.12,t+0.58],[0.185,t+0.61],[0.185,t+0.66],[0.12,t+0.69]],M.gold);
  lathe(g,[[0.115,t+0.68],[0.15,t+0.74],[0.28,t+0.84],[0.40,t+0.96]],M.gold); lathe(g,[[0.40,t+0.96],[0.415,t+0.975],[0.385,t+0.985],[0.30,t+0.93]],M.gold);
  const cy=t+1.40, R=0.52; ball(g,[0,cy,0],R,M.globe,44);
  lathe(g,[[0.12,cy+R-0.035],[0.10,cy+R+0.03],[0.035,cy+R+0.06],[0.03,cy+R+0.11]],M.gold); star(g,[0,cy+R+0.25,0],0.17,0.05,M.gold);
  const ring=(r,tx,tz,a,b)=>tube(h,u=>{ const q=u*TAU, x=Math.cos(q)*r, z=Math.sin(q)*r, y1=-z*Math.sin(tx), z1=z*Math.cos(tx); return [x*Math.cos(tz)-y1*Math.sin(tz),cy+x*Math.sin(tz)+y1*Math.cos(tz),z1]; },a,b,M.gold,{ n:128, k:16, pw:0.6, up:()=>{ const y1=Math.cos(tx), z1=Math.sin(tx); return [-y1*Math.sin(tz),y1*Math.cos(tz),z1]; } });
  ring(0.76,0.30,0.30,0.022,0.055); ring(0.87,-0.34,-0.24,0.016,0.034);
  return { g, h, spin:-1.7, top:cy+R+0.42, cy }; };
/* CONTINENTAL: 大きさの違うアーチを、少しずつ向きを変えて重ねる。中に星 */
S.CONTI=()=>{ const g=mesh(), t=base(g,0.54,0.66,M.gold);
  lathe(g,[[0.52,t],[0.50,t+0.03],[0.34,t+0.09],[0.20,t+0.22],[0.17,t+0.40]],M.gold); lathe(g,[[0.17,t+0.40],[0.24,t+0.43],[0.24,t+0.47],[0.17,t+0.50]],M.gold);
  lathe(g,[[0.17,t+0.50],[0.20,t+0.56],[0.32,t+0.68],[0.56,t+0.79],[0.76,t+0.86]],M.gold); steps(g,[[0.76,t+0.86],[0.785,t+0.875],[0.785,t+0.915],[0.765,t+0.93],[0.70,t+0.93]],M.gold); steps(g,[[0.70,t+0.93],[0.69,t+0.915],[0,t+0.915]],M.gold);
  const y=t+0.90, arch=(R,m,a,b)=>tube(g,u=>{ const q=PI*(1-u); return [Math.cos(q)*R,y+Math.sin(q)*R*1.34,0]; },a,b,m,{ n:96, k:28, pw:0.36, up:()=>[0,0,1] });
  arch(0.655,M.gold,0.036,0.200); arch(0.585,M.green,0.036,0.165); arch(0.515,M.gold,0.036,0.200); arch(0.445,M.green,0.036,0.140); arch(0.380,M.gold,0.032,0.165);
  lathe(g,[[0.13,y+0.01],[0.08,y+0.04],[0.035,y+0.09],[0.03,y+0.15]],M.gold); star(g,[0,y+0.30,0],0.20,0.065,M.gold);
  return { g, top:y+0.94, w:0.82 }; };
/* KING'S: 銀の杯の口が、そのまま王冠になる。赤い帯・玉・両脇の取っ手 */
S.KINGS=()=>{ const g=mesh(), t=base(g,0.50,0.54,M.silver);
  lathe(g,[[0.44,t],[0.42,t+0.03],[0.26,t+0.10],[0.12,t+0.24],[0.085,t+0.42],[0.10,t+0.52]],M.silver); lathe(g,[[0.10,t+0.52],[0.20,t+0.565],[0.20,t+0.605],[0.10,t+0.65]],M.silver);
  lathe(g,[[0.10,t+0.64],[0.22,t+0.70],[0.42,t+0.86],[0.52,t+1.10],[0.545,t+1.30]],M.silver);
  steps(g,[[0.545,t+1.30],[0.575,t+1.31],[0.575,t+1.345],[0.553,t+1.35]],M.silver); steps(g,[[0.553,t+1.35],[0.565,t+1.47]],M.red); steps(g,[[0.565,t+1.47],[0.587,t+1.475],[0.587,t+1.51],[0.57,t+1.515]],M.silver);
  const N=8, y=t+1.51, H=w=>{ const k=(w*N)%1, d=Math.abs(k-0.5)*2; return 0.08+0.30*Math.pow(1-d,1.35); };   // 王冠の山
  const wall=(r,fl,m)=>grid(g,(u,w)=>{ const a=w*TAU, h=H(w)*u, R=r+0.10*h; return [R*Math.cos(a),y+h,-R*Math.sin(a)]; },8,N*24,m,{ flip:fl });
  wall(0.572,false,M.silver); wall(0.545,true,M.silver); grid(g,(u,w)=>{ const a=w*TAU, h=H(w), R=0.545+0.027*u+0.10*h; return [R*Math.cos(a),y+h,-R*Math.sin(a)]; },1,N*24,M.silver);
  for(let i=0;i<N;i++){ const a=(i+0.5)/N*TAU, R=0.558+0.038; ball(g,[R*Math.cos(a),y+0.42,-R*Math.sin(a)],0.052,M.gold,12); const b=i/N*TAU; ball(g,[0.578*Math.cos(b),t+1.41,-0.578*Math.sin(b)],0.036,M.gold,10); }
  lathe(g,[[0.54,y],[0.44,y+0.10],[0.24,y+0.17],[0,y+0.19]],M.velvet);
  for(const s of [-1,1]){ const c=spline([[0.40,t+0.84],[0.66,t+0.80],[0.86,t+0.98],[0.84,t+1.24],[0.68,t+1.36],[0.56,t+1.33]]); tube(g,u=>{ const [x,h]=c(u); return [x*s,h,0]; },u=>{ const k=0.026+0.018*Math.sin(u*PI); return [k,k*1.35]; },0,M.silver,{ n:64, k:16 }); }
  return { g, top:y+0.50 }; };

/* ---- 道具 ---- */
/** 置いた面の from 番目からあとを動かす(点と法線) */
function xf(g,from,f,fn){ for(let k=from*9;k<g.v.length;k+=9){ const p=f(g.v.slice(k,k+3)), n=(fn||f)(g.v.slice(k+3,k+6)); for(let j=0;j<3;j++){ g.v[k+j]=p[j]; g.v[k+3+j]=n[j]; } } }
const cnt=g=>g.v.length/9, ry=a=>p=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
/** 平らな面(角の立った石・ガラス)。c … 中心(外を向ける) */
function face(g,P,m,c){ let n=nz(cr(sb(P[1],P[0]),sb(P[2],P[0]))); const q=P.reduce((a,p)=>a.map((v,i)=>v+p[i]/P.length),[0,0,0]); if(sb(q,c).reduce((a,v,i)=>a+v*n[i],0)<0){ P=P.slice().reverse(); n=n.map(x=>-x); }
  const b=cnt(g); for(const p of P)g.v.push(...p,...n,m,0,0); for(let i=1;i<P.length-1;i++)g.i.push(b,b+i,b+i+1); }
/** 輪を積んだ多面体。L … [[点…]…] 下から上 */
function facet(g,L,m){ const all=L.flat(), c=[0,1,2].map(i=>all.reduce((a,p)=>a+p[i],0)/all.length);
  for(let r=0;r<L.length-1;r++){ const A=L[r], B=L[r+1], n=Math.max(A.length,B.length); for(let i=0;i<n;i++){ const j=(i+1)%n; if(A.length===1)face(g,[A[0],B[i],B[j]],m,c); else if(B.length===1)face(g,[A[i],A[j],B[0]],m,c); else { face(g,[A[i],A[j],B[j]],m,c); face(g,[A[i],B[j],B[i]],m,c); } } }
  if(L[0].length>2)face(g,L[0],m,c); if(L[L.length-1].length>2)face(g,L[L.length-1],m,c); }
const poly=(n,r,y,o)=>Array.from({ length:n },(_,i)=>{ o=o||{}; const a=(i+(o.a||0))/n*TAU, k=o.j?1+o.j*Math.sin(i*12.9+(o.s||0)*7.7):1; return [Math.cos(a)*r*k*(o.x||1)+(o.dx||0),y+(o.jy?o.jy*Math.sin(i*7.3+(o.s||0)*3.1):0),Math.sin(a)*r*k*(o.z||1)+(o.dz||0)]; });
/** 面取りした柱(四角いガラスの板・柱)。q(u,v,w) で好きに傾ける */
function slab(g,x,y,z,b,m,q){ const ring=(yy,i)=>[[-x+i,-z],[x-i,-z],[x,-z+i],[x,z-i],[x-i,z],[-x+i,z],[-x,z-i],[-x,-z+i]].map(p=>q([p[0],yy,p[1]])), sm=(yy)=>[[-x+b,-z+b],[x-b,-z+b],[x-b,-z+b],[x-b,z-b],[x-b,z-b],[-x+b,z-b],[-x+b,z-b],[-x+b,-z+b]].map(p=>q([p[0],yy,p[1]]));
  const A=[sm(-y),ring(-y+b,b),ring(y-b,b),sm(y)], c=q([0,0,0]); for(let r=0;r<3;r++)for(let i=0;i<8;i++){ const j=(i+1)%8, P=[A[r][i],A[r][j],A[r+1][j],A[r+1][i]].filter((p,k,a)=>!k||Math.hypot(...sb(p,a[k-1]))>1e-6); if(P.length>2&&Math.hypot(...sb(P[0],P[P.length-1]))<1e-6)P.pop(); if(P.length>2)face(g,P,m,c); }
  for(const k of [0,3])face(g,[A[k][0],A[k][1],A[k][3],A[k][5]],m,c); }
const RIM=(g,r,y,h,m)=>steps(g,[[r,y],[r+0.02,y+0.012],[r+0.02,y+h-0.012],[r,y+h]],m);
/* CHAMPIONS: 背の高い銀の杯。口から腰まで届く大きな取っ手、胴に縦の溝、金の帯と星 */
S.CT=()=>{ const g=mesh(), t=base(g,0.40,0.50,M.gold);
  lathe(g,[[0.38,t],[0.36,t+0.03],[0.22,t+0.09],[0.12,t+0.19],[0.11,t+0.27]],M.silver); lathe(g,[[0.11,t+0.27],[0.18,t+0.30],[0.18,t+0.335],[0.12,t+0.36]],M.gold);
  const B=spline([[0.12,t+0.36],[0.25,t+0.42],[0.42,t+0.62],[0.475,t+0.90],[0.42,t+1.18],[0.335,t+1.36],[0.335,t+1.48]]);
  grid(g,(u,w)=>{ const [r,y]=B(u), a=w*TAU, k=1-0.020*Math.pow(Math.abs(Math.sin(a*14)),3)*Math.sin(Math.min(1,u*1.35)*PI)*(u<0.74?1:0), q=r*k; return [q*Math.cos(a),y,-q*Math.sin(a)]; },64,224,M.silver);
  RIM(g,0.352,t+1.255,0.05,M.gold); lathe(g,[[0.335,t+1.48],[0.35,t+1.60],[0.42,t+1.71],[0.51,t+1.76]],M.silver); steps(g,[[0.51,t+1.76],[0.53,t+1.77],[0.53,t+1.795],[0.51,t+1.805]],M.gold); lathe(g,[[0.51,t+1.805],[0.40,t+1.73],[0.31,t+1.60],[0.30,t+1.40],[0,t+1.36]],M.gold,{ flip:true });
  for(const q of [-1,1]){ const c=spline([[0.40,t+0.60],[0.62,t+0.66],[0.82,t+0.92],[0.90,t+1.24],[0.84,t+1.54],[0.68,t+1.70],[0.50,t+1.735]]); tube(g,u=>{ const [x,y]=c(u); return [x*q,y,0]; },u=>{ const k=0.030+0.022*Math.sin(u*PI); return [k*0.75,k*2.0]; },0,M.silver,{ n:80, k:20, pw:0.7 }); }
  const n=cnt(g); star(g,[0,0,0],0.13,0.045,M.gold); xf(g,n,p=>[p[0],p[1]+t+0.90,p[2]+0.475],p=>p);
  return { g, top:t+1.82, w:0.96 }; };
/* JAPAN: 透きとおる水晶の山と、その後ろの赤い日輪 */
S.JT=()=>{ const g=mesh(), x=mesh(), t=base(g,0.50,0.66,M.gold), y=t+0.05; lathe(g,[[0.55,t],[0.60,t+0.02],[0.60,t+0.045],[0.56,t+0.06],[0,t+0.06]],M.gold);
  const n=cnt(g), R=0.60; steps(g,[[0,-0.035],[R,-0.035],[R,0.035],[0,0.035]],M.red,128); tube(g,u=>[Math.cos(u*TAU)*(R+0.01),0,Math.sin(u*TAU)*(R+0.01)],0.030,0.055,M.gold,{ n:128, k:16, pw:0.6, up:()=>[0,1,0] });
  xf(g,n,p=>[p[0],p[2]+y+0.80,-p[1]-0.10],p=>[p[0],p[2],-p[1]]);
  const o={ x:1.02, z:0.66, dz:0.06 }; facet(x,[poly(9,0.50,y,{ ...o,j:0.07,s:1 }),poly(9,0.34,y+0.42,{ ...o,j:0.10,s:2,jy:0.05,a:0.5 }),poly(9,0.17,y+0.82,{ ...o,j:0.12,s:3,jy:0.06 }),poly(5,0.05,y+1.05,{ ...o,j:0.1,s:4,jy:0.025 }).concat(poly(5,0.05,y+1.05,{ ...o,j:0.1,s:4,jy:0.025 }).slice(0,4))],M.ice);
  facet(x,[poly(6,0.20,y,{ dx:-0.36, dz:0.24, z:0.8 }),poly(6,0.12,y+0.30,{ dx:-0.35, dz:0.24, jy:0.04, a:0.5 }),[[-0.33,y+0.50,0.23]]],M.ice); facet(x,[poly(6,0.17,y,{ dx:0.38, dz:0.22, z:0.8 }),poly(6,0.10,y+0.22,{ dx:0.37, dz:0.22, jy:0.03, a:0.5 }),[[0.35,y+0.39,0.21]]],M.ice);
  return { g, x, top:y+1.46, w:0.80 }; };
/* リーグ: 帯が巻き上がってボールを抱える。Div が上がるほど帯が増え、銅 → 銀 → 金 */
const league=(n,met,ball_,h,k)=>()=>{ const g=mesh(), t=base(g,h,0.52,met); lathe(g,[[0.42,t],[0.40,t+0.03],[0.27,t+0.08],[0.20,t+0.12],[0,t+0.13]],met);
  const H=1.02*k, cy=t+0.10+H, R=0.33, P=spline([[0.24,0],[0.13,0.26],[0.12,0.46],[0.25,0.68],[0.385,0.86],[0.40,1.0],[0.33,1.16]]);
  for(let i=0;i<n;i++)tube(g,u=>{ const [r,y]=P(u), a=i/n*TAU+u*3.3; return [Math.cos(a)*r,t+0.06+y*H,Math.sin(a)*r]; },u=>[0.020,(0.115-0.04*n/5)*Math.sin(Math.min(1,u*1.0+0.18)*PI*0.94)+0.012],0,met,{ n:96, k:18, pw:0.6, up:u=>{ const a=i/n*TAU+u*3.3; return nz([-Math.sin(a)*0.8,0.55,Math.cos(a)*0.8]); } });
  ball(g,[0,cy,0],R,ball_,48); return { g, top:cy+R+0.03, w:0.72, cy }; };
S.LG2=league(2,M.bronze,M.bronzeBall,0.30,0.86); S.LG1=league(3,M.silver,M.silverBall,0.42,0.95);
S.LGP=()=>{ const o=league(5,M.gold,M.goldBall,0.56,1.05)(), g=o.g, y=o.cy+0.31; lathe(g,[[0.12,y-0.02],[0.13,y+0.02],[0.13,y+0.05]],M.gold); for(let i=0;i<5;i++){ const a=i/5*TAU; tube(g,u=>[Math.cos(a)*(0.125+0.05*u),y+0.04+0.14*u,Math.sin(a)*(0.125+0.05*u)],u=>[0.045*(1-u)+0.004,0.012],0,M.gold,{ n:10, k:10, up:()=>[Math.cos(a),0,Math.sin(a)] }); ball(g,[Math.cos(a)*0.178,y+0.20,Math.sin(a)*0.178],0.026,M.gold,10); } o.top=y+0.24; return o; };
/* CONTI SC: 金の輪と紫の水晶の輪がつながる */
S.CSC=()=>{ const g=mesh(), x=mesh(), t=base(g,0.50,0.60,M.gold); lathe(g,[[0.46,t],[0.44,t+0.03],[0.28,t+0.09],[0.15,t+0.20],[0.13,t+0.30],[0.20,t+0.36],[0.30,t+0.39]],M.gold); steps(g,[[0.30,t+0.39],[0.31,t+0.40],[0.31,t+0.425],[0.30,t+0.435],[0,t+0.435]],M.gold);
  const y=t+0.92, ring=(q,cx,yaw,m,a,b,pw)=>tube(q,u=>{ const e=u*TAU, X=Math.cos(e)*0.47, Y=Math.sin(e)*0.47; return [cx+X*Math.cos(yaw),y+Y,X*Math.sin(yaw)]; },a,b,m,{ n:144, k:pw?8:20, pw:pw||0.6, up:()=>[-Math.sin(yaw),0,Math.cos(yaw)] });
  ring(g,-0.245,0.62,M.gold,0.052,0.095); ring(x,0.245,-0.62,M.violet,0.070,0.085,0.99); star(g,[0,0,0],0,0,M.gold);
  return { g, x, top:y+0.56, w:0.80 }; };
/* W4: 青い水晶の4本の柱が、銀のボールを掲げる */
S.W4=()=>{ const g=mesh(), x=mesh(), t=base(g,0.44,0.62,M.silver); steps(g,[[0.52,t],[0.535,t+0.012],[0.535,t+0.05],[0.52,t+0.062],[0,t+0.062]],M.silver); const y=t+0.062, h=0.46;
  for(let i=0;i<4;i++){ const a=(i+0.5)/4*TAU, f=ry(-a); slab(x,0.075,h,0.075,0.022,M.blue,p=>{ const q=f([p[0]+0.36-0.09*(p[1]+h)/(2*h),p[1]+y+h,p[2]]); return q; });
    const n=cnt(g); steps(g,[[0.10,0],[0.11,0.01],[0.11,0.035],[0.095,0.045]],M.silver,32); xf(g,n,p=>{ const q=f([0.36,0,0]); return [p[0]+q[0],p[1]+y-0.005,p[2]+q[2]]; },p=>p); }
  const u=y+2*h; steps(g,[[0,u-0.005],[0.40,u-0.005],[0.425,u+0.012],[0.425,u+0.045],[0.40,u+0.06],[0.24,u+0.06]],M.silver); lathe(g,[[0.24,u+0.06],[0.17,u+0.09],[0.15,u+0.14],[0.20,u+0.20]],M.silver); const cy=u+0.44; ball(g,[0,cy,0],0.30,M.silverBall,48); return { g, x, top:cy+0.33, w:0.72, cy }; };
/* NATIONAL SC: 銀の大皿。放射の溝と、浮き出た金の星 */
S.NSC=()=>{ const g=mesh(), t=base(g,0.42,0.52,M.silver); lathe(g,[[0.42,t],[0.40,t+0.03],[0.26,t+0.08],[0.16,t+0.16],[0.15,t+0.24],[0.21,t+0.29]],M.silver); const cy=t+0.95, n=cnt(g);
  const D=spline([[0.20,0.075],[0.30,0.035],[0.46,0.030],[0.58,0.062],[0.68,0.085],[0.715,0.07]]); grid(g,(u,w)=>{ const [r,y]=D(u), a=w*TAU; return [r*Math.cos(a),y+0.0045*Math.cos(a*48)*Math.pow(Math.sin(Math.min(1,Math.max(0,(u-0.42)/0.5))*PI),1.5),-r*Math.sin(a)]; },48,288,M.silver,{ });
  steps(g,[[0.715,0.07],[0.735,0.05],[0.735,-0.03],[0.70,-0.05],[0,-0.05]],M.silver,128); steps(g,[[0,0.095],[0.205,0.095],[0.215,0.085],[0.215,0.05]],M.navy); tube(g,u=>[Math.cos(u*TAU)*0.225,0.078,Math.sin(u*TAU)*0.225],0.018,0.018,M.gold,{ n:96, k:12, up:()=>[0,1,0] });
  xf(g,n,p=>[p[0],p[2]*-1+0+cy,p[1]],p=>[p[0],-p[2],p[1]]); star(g,[0,cy,0.10],0.17,0.055,M.gold);
  for(const q of [-1,1])tube(g,u=>[q*(0.16+0.30*u),t+0.27+0.02*u+0.14*u*u,0.02+0.09*Math.sin(u*PI)],0.028,0.05,M.silver,{ n:24, k:14, up:()=>[0,0,1] });
  return { g, top:cy+0.76, w:0.80 }; };
/* ENTERPRISE: 銅の柱から、青緑の水晶の板が3枚伸びる */
S.ENT=()=>{ const g=mesh(), x=mesh(), t=base(g,0.34,0.52,M.bronze); steps(g,[[0.42,t],[0.43,t+0.01],[0.43,t+0.04],[0.42,t+0.05],[0,t+0.05]],M.bronze); const y=t+0.05, sl=0.20;
  slab(g,0.055,0.62,0.11,0.015,M.bronze,p=>[p[0]-0.30+sl*(p[1]+0.62),p[1]+y+0.60,p[2]]);
  [[1.02,0.30],[0.62,0.24],[0.22,0.30]].forEach(([h,w])=>slab(x,w,0.125,0.095,0.024,M.teal,p=>[p[0]-0.26+w+0.035+sl*(p[1]+h),p[1]+y+h,p[2]]));
  return { g, x, top:y+1.27, w:0.70 }; };
/* PRE-SEASON: 銅の波から昇る、琥珀の朝日 */
S.PRE=()=>{ const g=mesh(), x=mesh(), t=base(g,0.32,0.52,M.bronze); lathe(g,[[0.42,t],[0.40,t+0.03],[0.24,t+0.09],[0.16,t+0.18],[0.22,t+0.27],[0.46,t+0.36]],M.bronze); steps(g,[[0.46,t+0.36],[0.475,t+0.37],[0.475,t+0.41],[0.46,t+0.42],[0,t+0.42]],M.bronze); const y=t+0.42;
  facet(x,[poly(16,0.36,y),poly(16,0.345,y+0.12,{ a:0.5 }),poly(16,0.27,y+0.25),poly(16,0.15,y+0.335,{ a:0.5 }),[[0,y+0.365,0]]],M.amber);
  for(let i=0;i<9;i++){ const a=PI*(i+0.5)/9, r0=0.43, r1=i%2?0.66:0.80; tube(g,u=>[Math.cos(a)*(r0+(r1-r0)*u),y+0.02+Math.sin(a)*(r0+(r1-r0)*u),0],u=>[0.044*(1-u)+0.003,0.034*(1-u)+0.003],0,M.bronze,{ n:14, k:12, up:()=>[0,0,1] }); }
  tube(g,u=>[Math.cos(u*PI)*0.42,y+0.02+Math.sin(u*PI)*0.42,0],0.024,0.045,M.bronze,{ n:64, k:14, up:()=>[0,0,1] });
  return { g, x, top:y+0.86, w:0.80 }; };
/* 年間最優秀選手: 煙水晶の岩に載る、金のボール */
S.POY=()=>{ const g=mesh(), x=mesh(), t=base(g,0.30,0.60,M.gold); lathe(g,[[0.50,t],[0.52,t+0.015],[0.52,t+0.035],[0.49,t+0.05],[0,t+0.05]],M.gold); const y=t+0.05;
  facet(x,[poly(8,0.44,y,{ j:0.08,s:1 }),poly(8,0.41,y+0.17,{ j:0.12,s:2,jy:0.05,a:0.5 }),poly(8,0.28,y+0.36,{ j:0.12,s:3,jy:0.05 }),poly(8,0.16,y+0.44,{ j:0.1,s:4,a:0.5 })],M.smoke);
  const cy=y+0.84; lathe(g,[[0.10,y+0.36],[0.13,y+0.42],[0.24,y+0.49]],M.gold); ball(g,[0,cy,0],0.47,M.goldBall,64); return { g, x, top:cy+0.50, w:0.66, cy }; };
/* ---- 描く ---- */
const VS=`#version 300 es
in vec3 p;in vec3 n;in float m;in vec2 t;uniform mat4 vp;uniform mat3 rot;uniform mat3 vr;out vec3 N,P,O;flat out int I;out vec2 T;
void main(){vec3 q=rot*p;N=rot*n;P=q;O=p;I=int(m+.5);T=t;gl_Position=vp*vec4(q,1.);}`;
const FS=`#version 300 es
precision highp float;in vec3 N,P,O;flat in int I;in vec2 T;uniform vec3 eye;uniform float lit,sweep,cy,gr;uniform sampler2D tx;out vec4 C;
float box(vec3 d,vec3 c,vec3 u,vec2 s,float b){float k=dot(d,c);if(k<=0.)return 0.;vec3 q=d/k-c;vec3 v=cross(c,u);vec2 e=abs(vec2(dot(q,v),dot(q,u)));vec2 w=1.-smoothstep(s-b,s+b,e);return w.x*w.y;}
/* 写真スタジオの映り込み: 上の大きな面光源・左右の縦長の面・細い輪郭の光・暗い床 */
vec3 env(vec3 d,float r){float b=.05+r*.7;vec3 up=vec3(0.,1.,0.);
 vec3 c=mix(vec3(.030,.032,.042),vec3(.17,.18,.215),smoothstep(-.25,.95,d.y));
 c+=vec3(1.0,.97,.90)*2.6*box(d,normalize(vec3(-.95,.35,.62)),up,vec2(.30,1.15),b);
 c+=vec3(.86,.92,1.0)*1.7*box(d,normalize(vec3(1.05,.22,.35)),up,vec2(.17,1.2),b);
 c+=vec3(1.)*2.2*box(d,normalize(vec3(.12,1.,.38)),vec3(0.,0.,1.),vec2(.62,.34),b);
 c+=vec3(1.,.95,.88)*.62*box(d,normalize(vec3(.28,.10,1.)),up,vec2(.10,.85),b);
 c+=vec3(1.0,.93,.85)*1.5*box(d,normalize(vec3(-.5,.25,-1.)),up,vec2(.22,1.),b);
 c+=vec3(.40,.34,.30)*.22*smoothstep(-.1,-.9,d.y);
 c+=vec3(1.)*3.2*exp(-pow((d.x*.8+d.y*.45-sweep)/.10,2.))*step(-.2,d.z);
 return c*mix(.05,1.,lit);}
float h1(vec3 p){return fract(sin(dot(floor(p),vec3(12.98,78.23,37.7)))*43758.5);}
/* ボールの継ぎ目: 正二十面体の頂点12(五角形)と面20(六角形)の、いちばん近い2つの差 */
vec2 seam(vec3 q){const float G=1.618034;float a=-1.,b=-1.;float id=0.;for(int i=0;i<32;i++){vec3 c;float s=(i&1)==0?1.:-1.,t=(i&2)==0?1.:-1.;
 if(i<12){int k=i/4;c=k==0?vec3(0.,s,t*G):k==1?vec3(s,t*G,0.):vec3(t*G,0.,s);}
 else if(i<20){c=vec3(s,t,(i&4)==0?1.:-1.);}else{int k=(i-20)/4;c=k==0?vec3(0.,s/G,t*G):k==1?vec3(s/G,t*G,0.):vec3(t*G,0.,s/G);c=k==0?vec3(0.,t*G,s/G):k==1?vec3(t*G,s/G,0.):vec3(s/G,0.,t*G);}
 float d=dot(q,normalize(c))-(i<12?.022:0.);if(d>a){b=a;a=d;id=i<12?1.:0.;}else if(d>b)b=d;}return vec2(a-b,id);}
vec3 glass(int k){return k==10?vec3(.90,.965,1.):k==11?vec3(.10,.34,.95):k==12?vec3(.05,.72,.70):k==13?vec3(.50,.16,.86):k==14?vec3(1.,.46,.05):vec3(.36,.27,.20);}
void main(){vec3 n=normalize(N),v=normalize(eye-P);bool bk=dot(n,v)<0.;if(bk)n=-n;
 if(I>=10&&I<=15){vec3 t=glass(I),r=reflect(-v,n),q=refract(-v,n,.66);float f=.04+.96*pow(1.-max(dot(n,v),0.),5.);
  /* 色ごとに曲がり方を変えて、水晶の虹を出す。中で跳ね返った光も1回ぶん足す */
  vec3 m=normalize(vec3(sin(O.x*9.+O.y*5.),cos(O.y*7.-O.z*6.),sin(O.z*8.+O.x*4.))),qa=refract(-v,n,.70),qb=refract(-v,n,.655),qc=refract(-v,n,.61);
  vec3 tr=vec3(env(normalize(reflect(qa,m)),.03).r,env(normalize(reflect(qb,m)),.03).g,env(normalize(reflect(qc,m)),.03).b)*.55+vec3(env(qa,.05).r,env(qb,.05).g,env(qc,.05).b)*.45;
  tr=tr*t*1.15+t*t*.12*lit;vec3 sp=env(r,.02)*(bk?.45:1.)*max(f,.16);vec3 c=tr*(1.-f)+sp;
  float e=pow(1.-abs(dot(n,v)),2.5),lu=dot(c,vec3(.33));float A=clamp((I==10?.10:I==15?.46:.42)+e*.42+lu*.85,0.,.97);if(bk)A*=.75;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));C=vec4(c*A,A);return;}
 float sm=0.;if(I>=17){vec3 q=normalize(O-vec3(0.,cy,0.));vec2 s0=seam(q);float w=.030;sm=1.-smoothstep(0.,w,s0.x);
  vec3 u=normalize(cross(q,vec3(.31,.9,.2))),b=cross(q,u);float h=.02;vec2 g=vec2(smoothstep(0.,w,seam(normalize(q+u*h)).x)-(1.-sm),smoothstep(0.,w,seam(normalize(q+b*h)).x)-(1.-sm));
  vec3 bmp=(u*g.x+b*g.y)*.55;float ca=n.x*q.x+n.z*q.z,l=max(q.x*q.x+q.z*q.z,1e-4),co=ca/l,si=(q.x*n.z-q.z*n.x)/l;n=normalize(n-vec3(bmp.x*co-bmp.z*si,bmp.y,bmp.x*si+bmp.z*co));sm*=.65;sm+=s0.y*.0;}
 vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),5.);
 vec3 F=vec3(1.,.66,.17),D=vec3(0.);float ro=.10,sp=1.;
 if(I==1||I==18)F=vec3(1.08,1.075,1.06);else if(I==2||I==19)F=vec3(.93,.46,.20);
 else if(I==3){F=vec3(.045);D=vec3(.012,.012,.015)+vec3(.02)*step(.985,h1(O*70.));ro=.05;}
 else if(I==5){F=vec3(.06);D=vec3(.002,.095,.035);ro=.04;}else if(I==6){F=vec3(.06);D=vec3(.26,.002,.012);ro=.04;}
 else if(I==9){F=vec3(.03);D=vec3(.11,.001,.007);ro=.9;sp=.4;}
 else if(I==7){vec3 q=normalize(O-vec3(0.,cy,0.));float la=asin(clamp(q.y,-1.,1.)),lo=atan(q.z,q.x);float w=fwidth(la)*1.2;
  float a=abs(fract(la/.3927+.5)-.5)*.3927,b=abs(fract(lo/.5236+.5)-.5)*.5236*max(cos(la),.06);float g=1.-smoothstep(.013,.013+w,min(a,b));
  F=mix(vec3(.06),F,g);D=mix(vec3(.003,.012,.070),vec3(0.),g);ro=mix(.03,.12,g);}
 else if(I==8){vec4 t=texture(tx,vec2(T.y,T.x));F=mix(gr>.5?vec3(.93,.93,.92):vec3(1.,.76,.36),vec3(.05,.03,.02),t.a);ro=.28;}
 vec3 e=env(r,ro)*(.84+.32*smoothstep(-.6,.9,r.z*.5+r.x*.5));if(I==8)e=mix(e,vec3(.8*mix(.55,1.,lit)),.55);float ao=mix(.55,1.,smoothstep(-.9,.35,n.y))*mix(.62,1.,smoothstep(0.,.9,P.y));
 vec3 L=normalize(vec3(-.55,.75,.6));float dl=max(dot(n,L),0.)*1.7+.32+.3*n.y;
 vec3 c=e*(F+(1.-F)*f)*sp*ao+D*max(dl,.05)*mix(.08,1.,lit)*2.*ao;
 if(I>=17)c*=1.-sm;if(I<3||I>=17)c+=F*.045*lit*(1.+n.y);
 {float l=max(c.r,max(c.g,c.b));float k=l*(2.51*l+.03)/(l*(2.43*l+.59)+.14);vec3 h=c/max(l,1e-4)*min(k,1.);vec3 w=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=mix(h,w,smoothstep(.7,2.6,l));}c=pow(clamp(c,0.,1.),vec3(1./2.2));C=vec4(c,1.);}`;
let G=null;
function ctx(cv){ const gl=cv.getContext("webgl2",{ alpha:true, antialias:true, premultipliedAlpha:true, preserveDrawingBuffer:true }); if(!gl)return null;
  const sh=(k,s)=>{ const o=gl.createShader(k); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o)); return o; }, p=gl.createProgram();
  gl.attachShader(p,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS)); ["p","n","m","t"].forEach((a,i)=>gl.bindAttribLocation(p,i,a)); gl.linkProgram(p); gl.useProgram(p); gl.enable(gl.DEPTH_TEST);
  const U={}; for(const k of ["vp","rot","eye","lit","sweep","cy","gr","tx"])U[k]=gl.getUniformLocation(p,k); return { gl, U, cv, vb:{} }; }
const shapes={}, make=id=>shapes[id]||(shapes[id]=S[id]());
function up(c,id){ if(c.vb[id])return c.vb[id]; const s=make(id), gl=c.gl, one=g=>{ const a=gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.v),gl.STATIC_DRAW);
    [[0,3,0],[1,3,12],[2,1,24],[3,2,28]].forEach(([l,n,o])=>{ gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,n,gl.FLOAT,false,36,o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(g.i),gl.STATIC_DRAW); return { a, n:g.i.length }; };
  return c.vb[id]={ g:one(s.g), h:s.h?one(s.h):null, x:s.x?one(s.x):null, s }; }
function plate(c,text){ const k=document.createElement("canvas"); k.width=512; k.height=96; const x=k.getContext("2d"); x.fillStyle="#000"; x.textAlign="center"; x.textBaseline="middle"; let z=58; do{ x.font="900 "+z+"px 'Barlow Condensed','Noto Sans JP',sans-serif"; z-=2; }while(x.measureText(text).width>470&&z>20); x.fillText(text,256,51);
  const gl=c.gl; gl.bindTexture(gl.TEXTURE_2D,c.tx||(c.tx=gl.createTexture())); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,k); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE); }
/** o … { a 向き, b 輪の向き, lit 明るさ, sweep 走る光, pitch 見下ろす角 } */
function draw(c,id,o){ const gl=c.gl, q=up(c,id), W=c.cv.width, H=c.cv.height, U=c.U, asp=o.asp||W/H; o.vp?gl.viewport(...o.vp):gl.viewport(0,0,W,H); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const top=q.s.top, mid=top/2, fov=0.42, half=Math.max(top/2*1.07,(q.s.w||0.95)*1.06/asp), d=half/Math.tan(fov/2)+0.5, pt=o.pitch==null?0.16:o.pitch, ey=[0,mid+Math.sin(pt)*d,Math.cos(pt)*d];
  const z=nz([ey[0],ey[1]-mid,ey[2]]), x=nz(cr([0,1,0],z)), y=cr(z,x), f=1/Math.tan(fov/2), n=0.5, r=40, dt=(a)=>-(a[0]*ey[0]+a[1]*ey[1]+a[2]*ey[2]);
  const V=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,dt(x),dt(y),dt(z),1], P=[f/asp,0,0,0,0,f,0,0,0,0,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0], m=new Array(16).fill(0); for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)m[i*4+j]+=V[i*4+k]*P[k*4+j];
  c.m=m; gl.uniformMatrix4fv(U.vp,false,m); gl.uniform3fv(U.eye,ey); gl.uniform1f(U.lit,o.lit==null?1:o.lit); gl.uniform1f(U.sweep,o.sweep==null?9:o.sweep); gl.uniform1f(U.cy,q.s.cy||0); gl.uniform1f(U.gr,["KINGS","LG1","W4","NSC"].includes(id)?1:0);
  const R=a=>[Math.cos(a),0,-Math.sin(a),0,1,0,Math.sin(a),0,Math.cos(a)], go=(b,a)=>{ gl.uniformMatrix3fv(U.rot,false,R(a)); gl.bindVertexArray(b.a); gl.drawElements(gl.TRIANGLES,b.n,gl.UNSIGNED_INT,0); }; go(q.g,o.a||0); if(q.h)go(q.h,o.b==null?o.a||0:o.b);
  if(q.x){ gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE); for(const k of [gl.FRONT,gl.BACK]){ gl.cullFace(k); go(q.x,o.a||0); } gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true); } }
const cache={}, blank="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
let ok=null, q=[], tm=0;
/** 立体を出せる端末か。出せなければ前の絵(trophyIconSvg の SVG)を使う */
function able(){ if(ok===null){ try{ G=ctx(document.createElement("canvas")); ok=!!G; }catch(e){ ok=false; } } return ok; }
const drop=c=>{ const x=c&&c.gl.getExtension("WEBGL_lose_context"); if(x)x.loseContext(); };
function still(id){ if(cache[id])return cache[id]; if(!G)G=ctx(document.createElement("canvas")); if(!G)return null; const w=192, h=234; G.cv.width=w*2; G.cv.height=h*2; plate(G,""); draw(G,id,{ a:-0.42, b:-0.2, pitch:0.13 });
  const o=document.createElement("canvas"); o.width=w; o.height=h; const x=o.getContext("2d"); x.imageSmoothingQuality="high"; x.drawImage(G.cv,0,0,w,h); return cache[id]=o.toDataURL("image/png"); }
/** 静止画は1つずつ間を空けて作り、できたものから画面の空きに入れる。作り終えたら描く場所を返す */
function want(id,first){ if(cache[id]||(!first&&q.includes(id)))return; q=q.filter(x=>x!==id); first?q.unshift(id):q.push(id); if(!tm)tm=setTimeout(step,TUNING.view.tro.gap); }
function step(){ tm=0; if(ZT.go){ tm=setTimeout(step,300); return; }   // 照明が点く動きの間は待つ
  const id=q.shift(); if(id){ let s=null; try{ s=still(id); }catch(e){ ok=false; q=[]; return; } if(!s){ ok=false; q=[]; return; } document.querySelectorAll('image[data-t3="'+id+'"]').forEach(e=>{ e.setAttribute("href",s); }); }
  if(q.length)tm=setTimeout(step,TUNING.view.tro.gap); else if(G){ drop(G); G=null; } }
/** 棚・机・新聞に置く絵。前の SVG と同じ比率の svg に包むので、置き場所の CSS はそのまま効く */
function icon(id,won){ if(!S[id]||!able())return null; if(!cache[id])want(id,won); return '<svg class="tro-ic t3-i'+(won?'':' t3-no')+'" viewBox="0 0 64 78"><image data-t3="'+id+'" href="'+(cache[id]||blank)+'" width="64" height="78"/></svg>'; }
/** 回るトロフィー。暗がりから光が当たり、ひと回りして、正面でゆっくり揺れ続ける。画面から外れたら止めて片付ける */
function live(id,w,h,cls,text,wait){ if(!S[id]||!able())return null; const V=TUNING.view.tro, cv=document.createElement("canvas"); let d=Math.min(V.dpr,devicePixelRatio||1), c=null; const size=()=>{ cv.width=Math.round(w*d); cv.height=Math.round(h*d); }; size(); cv.className=cls;
  try{ c=ctx(cv); if(!c)return null; plate(c,text); }catch(e){ return null; }
  const spin=make(id).spin, calm=itlOff(), t0=performance.now()+(wait||0), cl=(x)=>Math.min(1,Math.max(0,x)); let n=0, p=0, sum=0;
  cv.addEventListener("webglcontextlost",()=>{ if(cv.isConnected){ let s=null; try{ s=still(id); }catch(e){} if(s){ const m=new Image(); m.src=s; m.className=cls; cv.replaceWith(m); } } });
  const f=now=>{ if(!cv.isConnected){ drop(c); return; } const t=calm?V.turn/1000+.3:(now-t0)/1000;
    const e=1-Math.pow(1-cl((t-.3)/(V.turn/1000)),3), k=t-V.turn/1000+.2, a=-4.4*(1-e)+(calm?-.3:V.sway*Math.sin(Math.max(0,k)*.75)*cl(k));
    draw(c,id,{ a, b:spin?t*.7:null, lit:cl((t-.35)/.7), sweep:calm||t<1.4?9:((t-1.4)%V.sweep)/1.1*3-1.5 }); if(calm)return;
    if(++n>5&&n<=25){ sum+=now-p; if(n===25&&sum/20>45&&d>1){ d=1; size(); } } p=now; requestAnimationFrame(f); };   // 重い端末では細かさを落とす
  requestAnimationFrame(f); return cv; }
/** 優勝の瞬間(→js/winshow.js)のための台。cut … 札の名前を p まで刻む / tip … 札の上の位置が枠のどこに来るか */
function stage(cv,id,text){ if(!S[id]||!able())return null; let c; try{ c=ctx(cv); if(!c)return null; plate(c,""); }catch(e){ return null; }
  const TW=1024, TH=192, src=document.createElement("canvas"), k=document.createElement("canvas"); for(const q of [src,k]){ q.width=TW; q.height=TH; } const sx=src.getContext("2d"), x=k.getContext("2d"); sx.fillStyle="#000"; sx.textAlign="center"; sx.textBaseline="middle"; let z=116; do{ sx.font="900 "+z+"px 'Barlow Condensed','Noto Sans JP',sans-serif"; z-=4; }while(sx.measureText(text).width>940&&z>40); sx.fillText(text,TW/2,TH*.53); const w=sx.measureText(text).width, x0=(TW-w)/2;
  const A=[...sx.getImageData(0,0,TW,TH).data].filter((_,i)=>i%4===3), ink=[]; for(let i=0;i<TW;i++){ let v=0; for(let j=0;j<TH;j+=3)v|=A[j*TW+i]>99; ink.push(v); }
  const v=make(id).g.v, pt=[]; for(let i=0;i<v.length;i+=9)if(v[i+6]===M.plate)pt.push([v[i],v[i+1],v[i+2],v[i+7],v[i+8]]); const lo=pt.filter(p=>p[3]<.01).sort((a,b)=>a[4]-b[4]), ym=pt.reduce((a,p)=>a+p[1],0)/pt.length;
  const prj=(p,a,asp)=>{ if(!c.m)draw(c,id,{ a:0, lit:0, asp }); const X=Math.cos(a)*p[0]+Math.sin(a)*p[2], Z=-Math.sin(a)*p[0]+Math.cos(a)*p[2], m=c.m, f=j=>m[j]*X+m[4+j]*p[1]+m[8+j]*Z+m[12+j], q=f(3); return [f(0)/q/2+.5,.5-f(1)/q/2]; };
  const tip=(u,a,asp)=>{ const i=Math.min(lo.length-1.001,Math.max(0,u*(lo.length-1))), n=Math.floor(i), g=i-n, L=lo[n], N=lo[n+1]; return prj([L[0]+(N[0]-L[0])*g,ym,L[2]+(N[2]-L[2])*g],a,asp); };
  const gl=c.gl; return { draw:o=>draw(c,id,o), tip, wide:asp=>tip(1,0,asp)[0]-tip(0,0,asp)[0], at:p=>(x0+w*p)/TW, on:p=>!!ink[Math.min(TW-1,Math.floor(x0+w*p))], end:()=>drop(c),
    cut:p=>{ x.clearRect(0,0,TW,TH); if(p>0)x.drawImage(src,0,0,x0+w*p+(p>=1?20:0),TH,0,0,x0+w*p+(p>=1?20:0),TH); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,k); gl.generateMipmap(gl.TEXTURE_2D); } }; }
return { icon, live, stage, warm:()=>{ if(able())TROPHY_ORDER.forEach(id=>want(id)); }, cache };
})();
