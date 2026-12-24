/* =========================================================================
   wcc_f — 試合映像(上のモニター)。エンジンが解いた結果を読むだけで、何も書き戻さない。
   画面座標は u(0=左のゴール 〜 1=右のゴール) / v(0=奥のタッチライン 〜 1=手前)。ホームは右へ攻める。
   見え方(→docs/07 §7.11): テレビ中継のように**斜め上の横から見た立体**。奥ほど狭く小さい(遠近)。
   選手は紙の板が地面に立つように描き(ペーパークラフト風)、足元に影。奥から順に描くので手前の選手が重なる。
   奥にはスタンドと観客(高さはスタジアムの段 →club.js の S.biz.stad)。
   ========================================================================= */

const RV={ cv:null, ctx:null, w:0, h:0, vis:new Map(), ball:[0.5,0.5], lift:0, crowd:null, bg:null, bgKey:"" };

const scrOf=(side,h,x)=>side==="H"?[h,x/100]:[1-h,1-x/100];
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;

function initView(){
  RV.cv=document.getElementById("view");
  RV.ctx=RV.cv.getContext("2d");
  resizeView();
  window.addEventListener("resize",resizeView);
}
function resizeView(){
  const r=RV.cv.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,3);
  RV.w=r.width; RV.h=r.height;
  RV.cv.width=Math.round(r.width*dpr); RV.cv.height=Math.round(r.height*dpr);
  RV.ctx.setTransform(dpr,0,0,dpr,0,0);
  RV.crowd=null;                               // 観客の点は大きさが変わったら作り直す
}
/* ---- 遠近(数値は TUNING.view)---- */
/** 奥行き v(0〜1)での縮み(奥のタッチラインで far、手前で 1) */
function depthS(v){ const f=TUNING.view.far; return 1/(1+(1-v)*(1/f-1)); }
/** 地面の点 (u,v) → 画面 [x, y, 縮み] */
function proj(u,v){
  const V=TUNING.view, s=depthS(v), W=RV.w, H=RV.h;
  const yFar=H*V.farY, yNear=H*V.nearY;
  return [W/2+(u-0.5)*W*V.nearW*s, yFar+(s-V.far)/(1-V.far)*(yNear-yFar), s];
}
const pxOf=(u,v)=>{ const p=proj(u,v); return [p[0],p[1]]; };
function quad(c,pts){ c.beginPath(); pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); }
function gline(c,a,b){ const p=proj(a[0],a[1]), q=proj(b[0],b[1]); c.beginPath(); c.moveTo(p[0],p[1]); c.lineTo(q[0],q[1]); c.stroke(); }
function grect(c,u0,v0,u1,v1){ quad(c,[proj(u0,v0),proj(u1,v0),proj(u1,v1),proj(u0,v1)]); c.stroke(); }

/** スタジアムの段(クラブの S.biz.stad。クイック試合は 1) */
const stadLv=()=>(typeof CL!=="undefined"&&CL.S&&CL.S.biz&&CL.S.biz.stad)||1;
/** 奥の壁の下の端(= 広告の帯の下の端 = 芝の始まり)の高さ */
const wallY=()=>proj(0.5,TUNING.view.wallV)[1];
/**
 * 奥のスタンドと広告の帯(→docs/14 §14.152)。上から「スタンドの絵(ぼかし・暗く・もや)→ 広告の帯 → 芝」。
 * 芝より後に描き、壁より上を塗りつぶす(芝が壁より上にはみ出さないように)
 */
function drawStands(c,W,H){
  const V=TUNING.view, lv=stadLv(), yW=wallY(), yB=yW-H*V.boardH;
  const sky=c.createLinearGradient(0,0,0,yW); sky.addColorStop(0,"#16233d"); sky.addColorStop(1,"#2c3f63");
  c.fillStyle=sky; c.fillRect(0,0,W,yW);
  const im=stadImg(lv);
  if(im){ const sc=W/STAD_W, sy1=STAD_TOP[lv-1], sh=Math.min(sy1,yW/sc), sy0=sy1-sh;   // 絵の芝の線を、帯の下の端(帯の裏)に合わせる
    // A: ぼかす … 小さく縮めてから引き伸ばす(ctx.filter はブラウザでばらつくので使わない)
    const k=V.standBlur, tw=Math.max(1,Math.round(W/k)), th=Math.max(1,Math.round(sh*sc/k));
    const t=document.createElement("canvas"); t.width=tw; t.height=th;
    const tc=t.getContext("2d"); tc.imageSmoothingEnabled=true; tc.drawImage(im,0,sy0,STAD_W,sh,0,0,tw,th);
    c.imageSmoothingEnabled=true; c.drawImage(t,0,0,tw,th,0,yW-sh*sc,W,sh*sc);
    // 色を抑えて暗くする(奥を遠くに見せ、選手を前に出す)
    c.globalCompositeOperation="saturation"; c.fillStyle="rgba(128,128,128,"+V.standDesat+")"; c.fillRect(0,0,W,yB);
    c.globalCompositeOperation="source-over"; c.fillStyle="rgba(10,14,26,"+V.standDim+")"; c.fillRect(0,0,W,yB);
    // もや(帯のすぐ上を霞ませる)
    const mh=H*0.05, g=c.createLinearGradient(0,yB-mh,0,yB); g.addColorStop(0,"rgba(180,192,210,0)"); g.addColorStop(1,"rgba(180,192,210,.2)");
    c.fillStyle=g; c.fillRect(0,yB-mh,W,mh);
  } else {
    // 絵が読めないときの描き方(観客の点)
    const top=Math.max(2,yB-H*V.standH[lv-1]);
    c.fillStyle="#3a2430"; c.fillRect(0,top,W,yB-top);
    if(!RV.crowd||RV.crowd.lv!==lv){
      const r=mulberry32(77+lv), pts=[];
      for(let i=0;i<Math.floor(W*(yB-top)/14);i++)pts.push([r()*W,top+r()*(yB-top-3),r()]);
      RV.crowd={ lv, pts };
    }
    for(const [x,y,k] of RV.crowd.pts){ c.fillStyle=k<0.33?"#c8102e":k<0.66?"#e9e2d0":"#5a6a8a"; c.fillRect(x,y,1.6,1.6); }
    c.fillStyle="rgba(0,0,0,.35)"; for(let y=top+6;y<yB;y+=7)c.fillRect(0,y,W,1);
    if(lv>=5){ c.fillStyle="#9aa4b2"; c.fillRect(0,top-4,W,4); }
  }
  drawBoards(c,W,H,yB,yW);
}
/**
 * 広告の枠に出すもの(→docs/35 §35.3)。偶数の枠 = 契約しているスポンサー(会社の色の地に白抜きのロゴ。いなければ WCC F のロゴ)、
 * 奇数の枠 = パートナー企業(架空の他社)。LED の段では slot ごとにパートナーが入れ替わる
 */
function boardAds(n,slot){
  const S=typeof CL!=="undefined"&&CL.S?CL.S:null, sp=S&&S.biz&&S.biz.sp?S.biz.sp:null;
  const own=sp?{ sp, dark:true, bg:spColors(sp)[0] }:{ text:"WCC F", logo:true, white:true, bg:"#c8102e", fg:"#fff" };   // logo … ボール + ロゴの2行の文字(→docs/14 §14.154)
  const pn=spPartners(S,5), out=[];
  pn.splice(2,0,{ wcc:true });   // パートナーに紛れて、ときどきゲームのロゴ(WCC F)も出る(→docs/35 §35.3)
  for(let i=0;i<n;i++){
    if(i%2===0){ out.push(own); continue; }
    const p=pn[((i>>1)+slot)%pn.length];
    out.push(p&&!p.wcc?{ sp:p, dark:p.dark, bg:p.dark?spColors(p)[0]:"#f4f1ea" }:{ text:"WCC F", logo:true, bg:"#f4f1ea", fg:"#111" });
  }
  return out;
}
/** パートナーの枠の番。LED の段は時間で入れ替わり、LED でない段は試合ごとに決まる(試合のたねで) */
const boardSlot=()=>stadLv()>=TUNING.view.boardLed?Math.floor(performance.now()/TUNING.view.boardRot):(typeof G!=="undefined"&&G.M&&G.M.seed?G.M.seed>>>0:0)%6;
/** 広告の枠1つぶんを描く(x・p0 の位置、幅 w・高さ ph) */
function drawAd(c,a,x,p0,w,ph,lg){
  const cx=x+w/2, cy=p0+ph/2;
  c.fillStyle=a.bg; c.fillRect(x,p0,w,ph);
  c.fillStyle="rgba(255,255,255,.14)"; c.fillRect(x,p0,w,ph*0.4);                 // LED の光り(上半分を少し明るく)
  if(a.sp){ spLogoDraw(c,a.sp,a.dark,cx,cy,ph*0.94,w-6); return; }   // スポンサー・パートナーのロゴ(→docs/35)
  c.textAlign="center"; c.textBaseline="middle"; c.font="italic 900 "+Math.max(7,ph*0.74)+"px system-ui,sans-serif";
  c.fillStyle=a.fg;
  const wd=a.logo&&lg?wordsImg(a.white):null;
  if(wd){ let ls=ph*0.82, wh=ph*0.66, ww=wd.naturalWidth*wh/wd.naturalHeight; const k=Math.min(1,(w-8)/(ls+4+ww)); ls*=k; wh*=k; ww*=k;
    const sx=cx-(ls+4+ww)/2; c.drawImage(lg,sx,cy-ls/2,ls,ls); c.drawImage(wd,sx+ls+4,cy-wh/2,ww,wh); }
  else if(a.logo&&lg){ const ls=ph*0.78, tw=c.measureText(a.text).width, sx=cx-(ls+3+tw)/2;
    c.drawImage(lg,sx,cy-ls/2,ls,ls); c.textAlign="left"; c.fillText(a.text,sx+ls+3,cy+0.5); c.textAlign="center"; }
  else c.fillText(a.text,cx,cy+0.5);
}
/**
 * B: 奥の広告の帯(壁)。y0〜y1 の高さで画面の端から端まで。枠ごとに広告を出し、下の芝に影を落とす。
 * flip(0〜1)… LED のパートナーの枠が入れ替わる途中(→docs/35 §35.3)。前の面が下へ倒れ、次の面が上から起き上がる(転がる箱)。
 * flip のときは影を描かない(背景の上に帯だけを描き直すため)
 */
function drawBoards(c,W,H,y0,y1,flip){
  const n=TUNING.view.boardNLv[stadLv()-1]||4, bh=y1-y0, sl=boardSlot(), ads=boardAds(n,sl), cw=W/n, lg=logoImg();
  const prev=flip!=null?boardAds(n,sl-1):null;
  c.fillStyle="#0b0d12"; c.fillRect(0,y0,W,bh);
  c.fillStyle="#c8102e"; c.fillRect(0,y0,W,Math.max(1.5,bh*0.1));                 // 上の縁(赤)
  const p0=y0+bh*0.18, ph=bh*0.7;
  for(let i=0;i<n;i++){ const a=ads[i%ads.length], x=i*cw+1, w=cw-2;
    if(!prev||i%2===0){ drawAd(c,a,x,p0,w,ph,lg); continue; }
    // 回る枠: θ = 0 → 90°。前の面の高さ ph·cosθ(下に寄る)、次の面の高さ ph·sinθ(上から)。回っている面ほど暗く
    const e=flip<0.5?2*flip*flip:1-2*(1-flip)*(1-flip), th=e*Math.PI/2, hO=ph*Math.cos(th), hN=ph*Math.sin(th);
    c.save(); c.beginPath(); c.rect(x,p0,w,ph); c.clip();
    if(hO>0.5){ c.save(); c.translate(0,p0+ph-hO); c.scale(1,hO/ph); c.translate(0,-p0); drawAd(c,prev[i%prev.length],x,p0,w,ph,lg); c.restore();
      c.fillStyle="rgba(0,0,0,"+(0.55*(1-Math.cos(th))).toFixed(3)+")"; c.fillRect(x,p0+ph-hO,w,hO); }
    if(hN>0.5){ c.save(); c.translate(0,p0); c.scale(1,hN/ph); c.translate(0,-p0); drawAd(c,a,x,p0,w,ph,lg); c.restore();
      c.fillStyle="rgba(0,0,0,"+(0.55*(1-Math.sin(th))).toFixed(3)+")"; c.fillRect(x,p0,w,hN); }
    c.restore(); }
  if(flip!=null)return;
  const g=c.createLinearGradient(0,y1,0,y1+bh*0.6); g.addColorStop(0,"rgba(0,0,0,.38)"); g.addColorStop(1,"rgba(0,0,0,0)");
  c.fillStyle=g; c.fillRect(0,y1,W,bh*0.6);                                           // 芝に落ちる影
}
/** スタジアムの絵(Lv ごと)。読み込みが済むまでは null */
const RV_STAD={};
function stadImg(lv){
  if(typeof STAD_ART==="undefined"||!STAD_ART[lv-1])return null;
  if(!RV_STAD[lv]){ RV_STAD[lv]=new Image(); RV_STAD[lv].src=STAD_ART[lv-1]; }
  const im=RV_STAD[lv]; return im.complete&&im.naturalWidth?im:null;
}
/** ロゴの2行の文字 WORLD CHAMPION / CLUBS FOOTBALLERS(LOGO_IMG.words)。読み込みが済むまでは null */
const RV_WORDS={};
function wordsImg(white){
  const k=white?"wordsW":"words";
  if(typeof LOGO_IMG==="undefined"||!LOGO_IMG[k])return null;
  if(!RV_WORDS[k]){ RV_WORDS[k]=new Image(); RV_WORDS[k].src=LOGO_IMG[k]; }
  const im=RV_WORDS[k]; return im.complete&&im.naturalWidth?im:null;
}
/** ロゴのマーク(看板に描く)。TOP のロゴと同じボール(LOGO_IMG.ball。→docs/14 §14.153)。読み込みが済むまでは null */
let RV_LOGO=null;
function logoImg(){
  if(!RV_LOGO&&typeof LOGO_IMG!=="undefined"&&LOGO_IMG.ball){ RV_LOGO=new Image(); RV_LOGO.src=LOGO_IMG.ball; }
  if(typeof ballMarkSvg!=="function"&&!RV_LOGO)return null;
  if(!RV_LOGO){ RV_LOGO=new Image();
    RV_LOGO.src="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'+ballMarkSvg(50,50,46,"rvm")+'</svg>'); }
  return RV_LOGO.complete&&RV_LOGO.naturalWidth?RV_LOGO:null;
}
/** 芝・ライン・スタンドは変わらないので、裏のキャンバスに描いておき毎フレーム貼るだけにする(大きさ・スタジアム・スポンサーが変わったら描き直す) */
function drawPitch(){
  const W=RV.w, H=RV.h, dpr=RV.cv.width/W;
  const lv=(typeof CL!=="undefined"&&CL.S&&CL.S.biz)?CL.S.biz.stad:1, sp=(typeof CL!=="undefined"&&CL.S&&CL.S.biz&&CL.S.biz.sp)?CL.S.biz.sp.name:"";
  const key=RV.cv.width+"x"+RV.cv.height+":"+lv+":"+sp+":"+boardSlot()+":"+(document.fonts?document.fonts.status:"")+":"+!!logoImg()+":"+!!wordsImg()+!!wordsImg(true)+":"+!!stadImg(lv);   // 絵の読み込みが済んだら描き直す
  if(RV.bgKey!==key){
    const off=RV.bg||(RV.bg=document.createElement("canvas"));
    const q=Math.max(1,Math.min(TUNING.view.cam.bg,TUNING.view.cam.bgMax/RV.cv.width));   // カメラが寄ってもぼけないよう、大きめに描いておく(→docs/80)
    off.width=Math.round(RV.cv.width*q); off.height=Math.round(RV.cv.height*q);
    const oc=off.getContext("2d"); oc.setTransform(dpr*q,0,0,dpr*q,0,0);
    drawPitchTo(oc,W,H); RV.bgKey=key;
  }
  const C=RV.cam||{ z:1, tx:0, ty:0 };
  RV.ctx.save(); RV.ctx.setTransform(C.z*dpr,0,0,C.z*dpr,C.tx*dpr,C.ty*dpr); RV.ctx.drawImage(RV.bg,0,0,W,H); RV.ctx.restore();
  // LED のパートナーの枠が回っている間だけ、帯を背景の上に描き直す(→docs/35 §35.3)
  if(lv>=TUNING.view.boardLed){ const ph=performance.now()%TUNING.view.boardRot;
    if(ph<TUNING.view.boardFlip&&boardSlot()>0){ const yW=wallY(), yB=yW-H*TUNING.view.boardH;
      RV.ctx.save(); RV.ctx.setTransform(C.z*dpr,0,0,C.z*dpr,C.tx*dpr,C.ty*dpr); drawBoards(RV.ctx,W,H,yB,yW,ph/TUNING.view.boardFlip); RV.ctx.restore(); } }
}
/**
 * 中継のカメラ(→docs/80 §80.3)。ボールを追い、攻める先を少し広く映す。ゴールに近いほど寄り、長いパスでは引く。画面の外が見えないよう動ける範囲で止める。
 * 背景(drawPitch)と選手・ボール(drawFrame)に同じ拡大・移動をかける
 */
/** 並びをキックオフのときに戻す(試合の始めと、ハーフタイムのあと。→docs/29 §29.6) */
function viewKickoff(){
  RV.ko=null; RV.vis.clear(); RV.ball=[0.5,0.5]; RV.sb=null; RV.hist=[]; RV_MV.clear();
  RV.celeb=null; RV.trail=[]; RV.fx=[]; RV.net=null; RV.cam=null; RV.kick=null;
}
/** 描画の位置の写し(リプレイを始める位置。→docs/29) */
function viewSnap(){
  const v=[]; for(const [id,st] of RV.vis)if(st&&!Array.isArray(st))v.push([id,st.x,st.y,st.face||1]);
  return { v, ball:RV.ball.slice(), cam:RV.cam?Object.assign({},RV.cam):null };
}
/** 写しの位置へ置き直す(動きの途中の勢いは消す) */
function viewRestore(sn){
  if(!sn)return;
  RV.ko=null; RV.koWait=false; RV.vis.clear(); RV_MV.forEach(m=>{ m.run=null; });
  for(const [id,x,y,face] of sn.v)RV.vis.set(id,{ x, y, vx:0, vy:0, ph:Math.random()*6, face });
  RV.ball=sn.ball.slice(); RV.cam=sn.cam?Object.assign({},sn.cam):null;
  RV.celeb=null; RV.trail=[]; RV.net=null; RV.kw=null; RV.box=null; RV.sb=null; RV.hist=[]; RV.lastEv=null;
}
function camUpdate(dt){
  const K=TUNING.view.cam, W=RV.w, H=RV.h, C=RV.cam||(RV.cam={ z:K.z0, tx:(W-W*K.z0)/2, ty:(H-H*K.z0)/2 });
  const ev=G.cur, sd=ev&&ev.side||(G.M.ball&&G.M.ball.side), bu=RV.ball[0];
  const n=clamp((Math.abs(bu-0.5)-(0.5-K.zoneU))/(K.zoneU-0.05),0,1), near=n*n*(3-2*n);
  let len=0;   // 長いパス・クロスほど引く(ゴール前では引かない)
  if(ev&&ev.from&&ev.type!=="carry"){ const a=scrOf(ev.side,ev.from[0],ev.from[1]), b=scrOf(ev.side,ev.dest[0],ev.dest[1]); len=clamp((Math.hypot(a[0]-b[0],(a[1]-b[1])*0.6)-0.2)/0.3,0,1); }
  const z=K.z0+(K.z1-K.z0)*near-K.far*len*(1-near)+(RV.spZoom?TUNING.view.sp.zoom:0)+(G.replay&&G.replay.on?K.replay:0);   // セットプレーの溜めとリプレイはもう少し寄る
  C.z=lerp(C.z,z,1-Math.exp(-dt/K.tauZ));
  const f=proj(clamp(bu+(sd==="H"?1:sd==="A"?-1:0)*K.lead,0,1),RV.ball[1]), k=1-Math.exp(-dt*Math.min(2,RV.spd||1)/K.tau);
  if(C.fx==null){ C.fx=f[0]; C.fy=f[1]; }
  C.fx=lerp(C.fx,f[0],k); C.fy=lerp(C.fy,f[1],k);
  C.tx=clamp(W/2-C.fx*C.z,W-W*C.z,0); C.ty=clamp(lerp((H-H*C.z)/2,H*0.6-C.fy*C.z,K.yFollow),H-H*C.z,0);
}
/** 足元の演出(→docs/29 §29.5): 砂埃・スライディングの跡。芝の上(選手より先)に描く */
function fxAdd(o){ (RV.fx||(RV.fx=[])).push(o); if(RV.fx.length>80)RV.fx.shift(); }
function drawFx(c,now,unit){
  const F=RV.fx||[]; RV.fx=F.filter(o=>now-o.t0<o.life);
  for(const o of RV.fx){ const a=(now-o.t0)/o.life, [x,y,s]=proj(o.u,o.v);
    if(o.kind==="dust"){ const r=unit*s*(0.08+a*0.22); c.fillStyle="rgba(214,196,160,"+(0.5*(1-a)).toFixed(2)+")"; c.beginPath(); c.ellipse(x+o.dx*a*unit*s,y-r*0.3,r,r*0.55,0,0,Math.PI*2); c.fill(); }
    else if(o.kind==="skid"){ const r=unit*s*0.07; c.fillStyle="rgba(40,60,30,"+(0.45*(1-a)).toFixed(2)+")"; c.beginPath(); c.ellipse(x,y,r*1.6,r*0.5,0,0,Math.PI*2); c.fill(); }
  }
}
function drawPitchTo(c,W,H){
  // 毎回、画面全体を塗り直す(遠近で芝が届かない左右の外側に、前の場面のボールや選手が残らないように)
  // 芝の色は下の盤面と同じ(→docs/65 §65.25)。中継なので盤面より少し明るい
  const G2=TUNING.view.grass, rgb=(a,k)=>"rgb("+a.map(v=>Math.round(v*k)).join(",")+")";
  c.fillStyle=rgb(G2[1],0.86); c.fillRect(0,0,W,H);
  // 芝(縦の縞を遠近つきで)。左右の外側まで縞を続け、奥は壁の下の端から
  const sw=(1+2*0.03)/10, wv=TUNING.view.wallV;
  for(let i=-6;i<16;i++){
    const u0=-0.03+i*sw, u1=u0+sw;
    c.fillStyle=rgb(G2[i%2?1:0],1);
    quad(c,[proj(u0,wv),proj(u1,wv),proj(u1,1.06),proj(u0,1.06)]); c.fill();
  }
  drawStands(c,W,H);
  c.strokeStyle="rgba(255,255,255,.7)"; c.lineWidth=1.4;
  grect(c,0,0,1,1);
  gline(c,[0.5,0],[0.5,1]);
  // センターサークル
  c.beginPath();
  for(let i=0;i<=36;i++){ const a=i/36*Math.PI*2, p=proj(0.5+Math.cos(a)*0.087,0.5+Math.sin(a)*0.135); i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]); }
  c.stroke();
  const bx=1-TUNING.rule.boxH, bw=TUNING.rule.boxX*2/100;
  grect(c,0,0.5-bw/2,bx,0.5+bw/2); grect(c,1-bx,0.5-bw/2,1,0.5+bw/2);
  grect(c,0,0.5-0.135,0.052,0.5+0.135); grect(c,1-0.052,0.5-0.135,1,0.5+0.135);
}
/** ゴール(枠に高さを付ける)。奥の柱から描く */
function drawGoal(c,u){
  const gh=TUNING.view.goalH, F=TUNING.view.fx, N=RV.net, age=N&&N.u===u?(RV.t||0)-N.t0:-1;
  // ゴールネットの揺れ(→docs/29 §29.5): 決まった瞬間に奥へふくらみ、揺れながら戻る
  const amp=age>=0&&age<F.netMs?F.netAmp*Math.exp(-age/420)*Math.abs(Math.sin(age/70)):0;
  const d=(u<0.5?-1:1)*(0.025+amp);
  const a=proj(u,0.445), b=proj(u,0.555), a2=proj(u+d,0.445), b2=proj(u+d,0.555);
  c.fillStyle="rgba(255,255,255,"+(amp?0.3:0.18)+")";
  quad(c,[[a2[0],a2[1]-gh*a2[2]*RV.h],[b2[0],b2[1]-gh*b2[2]*RV.h],[b2[0],b2[1]],[a2[0],a2[1]]]); c.fill();
  if(amp){ c.strokeStyle="rgba(255,255,255,.45)"; c.lineWidth=0.8; for(let i=1;i<6;i++){ const q=0.445+0.11*i/6, f=proj(u,q), bk=proj(u+d,q); c.beginPath(); c.moveTo(f[0],f[1]-gh*f[2]*RV.h); c.lineTo(bk[0],bk[1]-gh*bk[2]*RV.h*0.9); c.stroke(); } }
  c.strokeStyle="#fff"; c.lineWidth=2;
  c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(a[0],a[1]-gh*a[2]*RV.h); c.lineTo(b[0],b[1]-gh*b[2]*RV.h); c.lineTo(b[0],b[1]); c.stroke();
}

/* ---- ボールを持たない選手の動き(見た目だけ。→docs/07 §7.15) ----
 * 隊列(blockH)だけで置くと全員が同じ上下動になるので、1人ずつ「ゆらぎ・走り込み・寄せ・追いつく速さ」を持たせる。
 * 試合の結果には触れない(乱数も Math.random。エンジンの乱数は使わない) */
const RV_MV=new Map();
/** 走り込みの向き(スキル)。大きいほどよく走る。SB はオーバーラップ系のスキルで駆け上がる */
const RUN_SKILL={ runner:2.2, sprint:2.2, chase:1.8, hunter:1.5, hunt:1.2, wing:1.6, drib:1.3, fanta:1.2, ace:1.3, over:1.8, allout:1.8, dynamo:1.4,
  post:0.4, target:0.4, tower:0.5, maker:0.6, passer:0.7, stopper:0.3, leader:0.4, libero:0.8 };
function mvOf(p){
  let m=RV_MV.get(p.id);
  if(!m){ const h=hashStr("mv:"+p.id);
    m={ ph:(h%628)/100, ph2:((h>>9)%628)/100, f:0.0006+((h>>4)%50)/100000, f2:0.0004+((h>>14)%50)/100000, run:null,
      delay:TUNING.view.mv.delay0+((h>>6)%100)/100*TUNING.view.mv.delayRnd+(STAT_MAX-p.c.spd)*TUNING.view.mv.delaySpd };
    RV_MV.set(p.id,m); }
  return m;
}
/** 走り込みを始める。dh … 前への深さ(チームのフレーム)、dx … 横 */
function startRun(m,now,V,k){
  const r=()=>Math.random();
  m.run={ t0:now, dur:V.runMs[0]+r()*(V.runMs[1]-V.runMs[0]), dh:(V.runH[0]+r()*(V.runH[1]-V.runH[0]))*(k||1), dx:(r()*2-1)*V.runX };
}
/**
 * 1人の目標の位置(チームのフレーム h・x)。att … 自チームが攻めている / press … ボールへ寄せる1人 / bhx … ボールの位置(チームのフレーム)
 */
function offBallGoal(p,bh,bx,att,press,now,dt){
  const V=TUNING.view.mv, m=mvOf(p);
  // ⓪ 隊列の上下は1人ずつ遅れて、役割ごとの幅で(全員が同じ上下動にならないように)
  const hb=blockH(p,0.5);
  const B=p.bh||{ amp:1, drift:1 };   // 型と特性の動き(→docs/30・docs/32): 上下の幅(ボックス・トゥ・ボックス)・横のゆらぎ(ファンタジスタ・突破)
  let h=hb+(blockH(p,bh)-hb)*(V.amp[p.role]||1)*B.amp*(0.85+((hashStr("amp:"+p.id)%30)/100)), x=p.gk?p.x:p.x+(bx-p.x)*(0.08+((hashStr("bx:"+p.id)%12)/100));
  // ① その場のゆらぎ(1人ずつ周期が違う)
  const g=(p.gk?0.3:1)*B.drift;
  h+=V.driftH*g*Math.sin(now*m.f+m.ph); x+=V.driftX*g*Math.sin(now*m.f2+m.ph2);
  // ② 走り込み(攻めているとき。FW と攻撃的な選手ほど、スキルの向きで増減)
  if(m.run&&now-m.run.t0>m.run.dur)m.run=null;
  if(!p.gk&&att&&!m.run){
    const grp=GROUP_OF[p.role], base=grp==="FW"?1:grp==="MF"?0.45:(p.role==="SB"?0.35:0.05);
    const tend=base*(RUN_SKILL[p.c.skill]||1);
    if(Math.random()<dt/1000*V.runRate*tend)startRun(m,now,V,grp==="DF"?0.8:1);
  }
  if(m.run){ const s=clamp((now-m.run.t0)/m.run.dur,0,1), a=Math.sin(Math.PI*s);
    h+=m.run.dh*a; x+=m.run.dx*a; }
  // ③ 寄せ(守っているとき、ボールに近い人だけ)
  if(press){ h+=(press[0]-h)*V.press; x+=(press[1]-x)*V.press; }
  return [clamp(h,0.02,0.98),clamp(x,2,98)];
}

/* ---- ボールの軌道(→docs/29 §29.3)。プレーの種類で描き分ける ----
 * ground … 地を這うパス(出だしが速く減速)/ through … スルーパス(速く転がり、受け手が後ろから走り込む)/ lowx … グラウンダーのクロス
 * loft … 高い放物線 / drive … 低めの弾道 / shot … 速い直線と残像 / cross … セットプレーの高いボール */
const BALL_KIND={ gkShort:"ground", cbVert:"ground", dmSpray:"ground", cfLay:"ground", cmThru:"through", omLast:"through",
  gkLong:"loft", cbFeed:"loft", dmSwitch:"drive", cmWide:"drive", sbEarly:"drive", gkThrow:"drive", smCross:"cross?", wgCross:"cross?" };
function ballKind(ev){
  if(ev.type==="shot")return "shot";
  if(ev.type==="cross")return "loft";
  if(ev.type==="carry"||ev.type==="kickoff")return "carry";
  let k=BALL_KIND[ev.ch]||"ground";
  if(k==="cross?")k=(hashStr("x:"+ev.by+":"+ev.min+":"+(ev.ix||0))%3===0)?"lowx":"loft";   // クロスは3回に1回グラウンダー
  return k;
}
/** t(0〜1)でのボールの位置と高さ。a・b は画面の [u, v] */
function ballPath(ev,t0,a,b){
  const k=ballKind(ev), far=Math.hypot(b[0]-a[0],b[1]-a[1]), K=TUNING.view.kin;
  // プレーの「間」(→docs/29 §29.4): 蹴る前に溜め(ボールは足元)、届いたらファーストタッチで一瞬止まる
  const w=k==="carry"?0:k==="shot"?K.windShot:K.wind, e=k==="carry"||k==="shot"?1:K.arrive;
  const t=clamp((t0-w)/(e-w),0,1);
  const at=q=>[lerp(a[0],b[0],q),lerp(a[1],b[1],q)];
  switch(k){
    case "ground":  { const q=1-Math.pow(1-t,2.2); return { pos:at(q), lift:0, k }; }               // 転がって減速
    case "through": { const q=1-Math.pow(1-t,1.6); return { pos:at(q), lift:0, k, trail:t<0.7 }; }
    case "lowx":    { const q=1-Math.pow(1-t,1.8); return { pos:at(q), lift:far*0.04*Math.sin(Math.PI*q), k, trail:t<0.8 }; }
    case "loft":    { const q=t; let lift=Math.sin(Math.PI*Math.min(1,q/0.9))*far*0.9; if(q>0.9)lift=Math.sin(Math.PI*(q-0.9)/0.1)*far*0.08; return { pos:at(Math.min(1,q*1.02)), lift:Math.max(0,lift), k }; }
    case "drive":   { const q=t; return { pos:at(q), lift:Math.sin(Math.PI*q)*far*0.42, k }; }
    case "shot":    { const q=Math.min(1,t*1.15); return { pos:at(q), lift:Math.sin(Math.PI*q)*far*0.12, k, trail:true }; }
    default:        { const q=ease(t); return { pos:at(q), lift:0, k }; }
  }
}
/** 速いボールの残像(シュート・スルーパス・グラウンダーのクロス) */
function drawTrail(c,unit){
  const T=RV.trail||[]; if(T.length<2)return;
  const P=T.map(([u,v,l])=>{ const [x,y,s]=proj(u,v), r=unit*TUNING.view.ball.r*s; return [x,y-r-l*RV.h*0.6*s,r]; });
  for(let i=1;i<P.length;i++){ const k=i/P.length; c.strokeStyle="rgba(255,255,255,"+(k*0.5).toFixed(2)+")"; c.lineWidth=P[i][2]*2*k; c.beginPath(); c.moveTo(P[i-1][0],P[i-1][1]); c.lineTo(P[i][0],P[i][1]); c.stroke(); }
}
/**
 * 選手の走り(→docs/29 §29.2)。位置・速度を持ち、目標へ加速して走り、近づくと減速して止まる(最高速はスピードで変わる)。
 * 速度から歩みの位相(ph)・向き(face)を進める。snap … ボールと一緒に動く人(ドリブル)はボールの位置に合わせる
 */
function kinStep(st,goal,p,fast,dt,snap){
  const K=TUNING.view.kin, SX=105, SY=68;
  if(snap){ const nx=goal[0], ny=goal[1], vx=(nx-st.x)*SX/Math.max(1,dt), vy=(ny-st.y)*SY/Math.max(1,dt);
    st.vx=lerp(st.vx,vx,0.5); st.vy=lerp(st.vy,vy,0.5); st.x=nx; st.y=ny; }
  else{
    const dx=(goal[0]-st.x)*SX, dy=(goal[1]-st.y)*SY, d=Math.hypot(dx,dy);
    const vmax=(K.v0+(p.c.spd||10)*K.vSpd)*(fast?K.ball:1), acc=K.acc*(fast?1.6:1), dec=K.dec*(fast?1.6:1);
    const want=d>0.05?Math.min(vmax,Math.sqrt(2*dec*d)):0;
    const tx=d>0.05?dx/d*want:0, ty=d>0.05?dy/d*want:0;
    let ax=tx-st.vx, ay=ty-st.vy; const al=Math.hypot(ax,ay), lim=(want<Math.hypot(st.vx,st.vy)?dec:acc)*dt;
    if(al>lim){ ax*=lim/al; ay*=lim/al; }
    st.vx+=ax; st.vy+=ay;
    st.x+=st.vx*dt/SX; st.y+=st.vy*dt/SY;
  }
  const sp=Math.hypot(st.vx,st.vy);
  st.ph=(st.ph||0)+sp*dt/K.stride*Math.PI;
  st.sp=sp/((K.v0+(p.c.spd||10)*K.vSpd));
  if(Math.abs(st.vx)>K.face)st.face=st.vx>0?1:-1;
  return st;
}

/** いま映すべき場面を G(main.js の状態)から組み立てて描く */
function drawFrame(G,dt){
  const c=RV.ctx, M=G.M;
  if(!M||!RV.w)return;
  // 倍速では試合の時間が速く進むので、描画の動き(走り・反応の間・ボールの滑らかさ)にも同じ倍率を掛ける(→docs/29。2026-12-02 オーナーの指摘)
  // 緩急(→docs/77)でも同じ: 手をゆっくり見せる間は、選手の走りもゆっくりにする
  RV.spd=G.playing&&G.speed>1?G.speed:G.playing&&!G.replay&&G.tmK?1/G.tmK:1;
  camUpdate(dt);                             // 中継のカメラ(前のコマのボールを追う)
  drawPitch(); drawHeat(c,dt);

  // ---- ボールの位置 ----
  const ev=G.cur;
  const pin=new Map();                       // この場面で位置が決まっている選手
  let target, lift=0, holderId=null, snapId=null, trail=false;
  RV.kick=null;
  if(ev&&ev.from){
    const t0=clamp(G.curT/ev.dur,0,1);
    const a=scrOf(ev.side,ev.from[0],ev.from[1]), b=scrOf(ev.side,ev.dest[0],ev.dest[1]);
    // 蹴る人が蹴る位置に着くまで蹴らない(見た目だけ。→docs/29。2026-12-02 オーナーの指摘: 誰も蹴っていないのにボールが飛ぶ)。
    // 待つ間ボールは蹴る位置へ転がり、蹴る人は急ぐ(RV.kw.rush)。着いたら残りの時間で蹴る。出来事の 7 割までには必ず蹴る
    if(!RV.kw||RV.kw.ev!==ev)RV.kw={ ev, go:false, ts:0, rush:null };
    const KW=RV.kw, kst=RV.vis.get(ev.by);
    if(!KW.go){ const far=ev.type!=="carry"&&ev.type!=="kickoff"&&kst?Math.hypot(kst.x-a[0],kst.y-a[1]):0;
      if(far<0.035||t0>=0.7){ KW.go=true; KW.ts=t0; KW.rush=null; } else KW.rush=ev.by; }
    const t=KW.go?clamp((t0-KW.ts)/Math.max(0.05,1-KW.ts),0,1):0;
    const B=ballPath(ev,t,a,b); target=B.pos; lift=B.lift; trail=!!B.trail;
    if(!KW.go){ const k=1-Math.exp(-dt*RV.spd/140); target=[lerp(RV.ball[0],a[0],k),lerp(RV.ball[1],a[1],k)]; lift=0; trail=false; }
    if(B.k==="carry"){   // ドリブル: ボールは足元の少し前で、小さくタッチしながら運ぶ
      const du=b[0]-a[0], dv=b[1]-a[1], dl=Math.hypot(du,dv)||1, tp=0.5+0.5*Math.sin(t*Math.PI*6);
      pin.set(ev.by,target); holderId=ev.by; snapId=ev.by;
      target=[target[0]+du/dl*0.012*tp,target[1]+dv/dl*0.012*tp];
    }
    RV.ball=target;
    // セットプレーの溜め(試合が止まっている間): ボールを置く位置の印と、カメラの寄り
    RV.spZoom=!!((ev.type==="cross"&&ev.sp)||(ev.type==="shot"&&(ev.sp==="fk"||ev.sp==="pk")))&&t<0.05;
    RV.spot=RV.spZoom?a:null;
    if(B.k!=="carry"){
      pin.set(ev.by,a);
      if(t<TUNING.view.kin.wind+0.1)RV.kick={ id:ev.by, dir:Math.sign(b[0]-a[0])||1 };   // 溜めて蹴る瞬間の踏み込み
      if(ev.to&&ev.ok){
        // スルーパスは受け手が後ろから走り込んで追いつく
        if(B.k==="through"){ const back=[b[0]-(b[0]-a[0])*0.28,b[1]+(b[1]>0.5?-0.06:0.06)]; pin.set(ev.to,[lerp(back[0],b[0],Math.min(1,t*1.1)),lerp(back[1],b[1],Math.min(1,t*1.1))]); }
        else pin.set(ev.to,b);
      }
    }
    if(ev.vs){                               // 競った相手は競った場所へ寄る
      const cpt=ev.type==="pass"||ev.type==="cross"?b:a;
      const vg=TUNING.view.tact.on?TUNING.view.tact.duel:0.022;
      pin.set(ev.vs,[lerp(cpt[0],target[0],0.3)+(ev.side==="H"?vg:-vg),cpt[1]]);
    }
  }else if(M.ball&&!RV.ko&&!RV.koWait){
    RV.kw=null;
    RV.spZoom=false; RV.spot=null;
    target=scrOf(M.ball.side,M.ball.h,M.ball.x);
    const k=1-Math.exp(-dt*RV.spd/90);
    RV.ball=[lerp(RV.ball[0],target[0],k),lerp(RV.ball[1],target[1],k)];
    holderId=M.ball.holder.id;
    pin.set(holderId,RV.ball);
  }
else if(RV.ko){   // キックオフの並び: ボールはセンター
    const k=1-Math.exp(-dt/200);
    RV.ball=[lerp(RV.ball[0],0.5,k),lerp(RV.ball[1],0.5,k)];
  }
  // それ以外(ゴールのあとの帯・リプレイの合間など、誰も持っていない間)はボールをその場に止める。
  // 前はセンターへ寄せていたので、リプレイの前に転がっていた(2026-12-07 オーナーの指摘)
  // 速いボールの残像
  RV.trail=RV.trail||[];
  if(trail){ RV.trail.push([RV.ball[0],RV.ball[1],lift]); if(RV.trail.length>6)RV.trail.shift(); } else RV.trail.length=0;

  // ---- 選手の位置(見た目だけ。1人ずつ独立して動く →docs/07 §7.15) ----
  const VM=TUNING.view.mv, now=(RV.t=(RV.t||0)+dt), seen=new Set(), list=[];
  const atkSide=ev&&ev.side?ev.side:M.ball?M.ball.side:null;
  // パスが通ったら、味方の誰か(FW・MF)が走り出す(イベントで動きを起こす)
  if(ev&&ev!==RV.lastEv){
    RV.lastEv=ev;
    if(ev.type==="shot"&&ev.res==="goal"){ RV.celeb={ side:ev.side, id:ev.by, until:now+ev.dur+TUNING.view.kin.celebMs };   // ゴールのあと集まる(→docs/29 §29.4)
      RV.net={ u:ev.side==="H"?1:0, t0:now+ev.dur*0.9 }; }   // ネットが揺れる(→docs/29 §29.5)
    if(ev.type==="pass"&&ev.ok&&Math.random()<VM.evRun){
      const T=teamOf(M,ev.side), c=T.players.filter(p=>!p.gk&&p.id!==ev.by&&p.id!==ev.to&&GROUP_OF[p.role]!=="DF");
      const q=c[Math.floor(Math.random()*c.length)]; if(q)startRun(mvOf(q),now,VM,1.2);
    }
  }
  // ボールの位置の履歴(選手ごとに遅れて反応するため)
  // 隊列はボールのある区域に合わせて動く(なめらかにした位置を履歴に積む)。寄せる人は今のボールを見る
  const ks=1-Math.exp(-dt/VM.shapeTau); RV.sb=RV.sb||RV.ball.slice();
  RV.sb[0]=lerp(RV.sb[0],RV.ball[0],ks); RV.sb[1]=lerp(RV.sb[1],RV.ball[1],ks);
  RV.hist=RV.hist||[]; RV.hist.push([now,RV.sb[0],RV.sb[1]]);
  while(RV.hist.length>2&&now-RV.hist[0][0]>1500)RV.hist.shift();
  const ballAt=d=>{ const H=RV.hist; for(let i=H.length-1;i>=0;i--)if(now-H[i][0]>=d)return H[i]; return H[0]; };
  const GL=new Map(), PR=new Map();   // 全員の目標(両チームぶんを出してから、味方と相手を見て直す。→docs/64)
  for(const T of [M.home,M.away]){
    const bu=RV.ball[0], bh=T.side==="H"?bu:1-bu;
    const bx=(T.side==="H"?RV.ball[1]:1-RV.ball[1])*100, att=atkSide===T.side;
    // 守っているときにボールへ寄せる人(ボールに近い順に pressN 人。GK は除く)
    const pr=att?new Set():new Set(T.players.filter(p=>!p.gk&&!pin.has(p.id))
      .map(p=>({ p, d:Math.hypot(blockH(p,bh)-bh,(p.x-bx)/100)*(p.bh?p.bh.press:1) })).sort((a,b)=>a.d-b.d).slice(0,VM.pressN).map(o=>o.p.id));   // 番犬・ストッパーは寄せ役に選ばれやすい(→docs/30)
    // まず全員の目標を出し、役割の動きで直してから走らせる(→docs/29 §29.4)
    const goals=new Map();
    for(const p of T.players){
      let goal=pin.get(p.id);
      if(!goal){ const bd=ballAt(mvOf(p).delay/RV.spd), dh=T.side==="H"?bd[1]:1-bd[1], dx=(T.side==="H"?bd[2]:1-bd[2])*100;
        const q=offBallGoal(p,dh,dx,att,pr.has(p.id)?[bh,bx]:null,now,dt*RV.spd); goal=scrOf(T.side,q[0],q[1]); }
      goals.set(p.id,goal.slice());
    }
    if(RV.ko&&!ev)for(const p of T.players)goals.set(p.id,koGoal(T,p,now));   // キックオフの前: 自陣の並びへ戻る(→docs/29)
    else roleMoves(T,goals,pin,att,pr,ev,holderId,now);
    GL.set(T,goals); PR.set(T,pr);
  }
  if(TUNING.view.tact.on&&!(RV.ko&&!ev))tactMoves(M,GL,PR,pin,ev,atkSide,holderId,now);
  for(const T of [M.home,M.away]){
    for(const p of T.players){
      seen.add(p.id);
      const goal=GL.get(T).get(p.id);
      let st=RV.vis.get(p.id);
      if(!st||Array.isArray(st)){ st={ x:goal[0], y:goal[1], vx:0, vy:0, ph:Math.random()*6, face:T.side==="H"?1:-1 }; RV.vis.set(p.id,st); }
      // 走る・止まる: 速度と加速度で目標へ(スピードが高いほど速い)。ボールに絡む人(pin)は速く、ドリブルする人はボールに合わせる(→docs/29 §29.2)
      // 倍速では試合の時間が速く進むので、走りにも同じだけの時間を渡す(実時間のままだとボールだけが先に行き、選手が取り残される。
      // とくにセットプレーで目立った。2026-12-02 オーナーの指摘)。大きな時間を一度に渡すと加速が暴れるので 30ms ずつに刻む
      { let rem=Math.min(dt,60)*RV.spd*(RV.kw&&RV.kw.rush===p.id?2.6:1);   // 蹴る位置へ急ぐ人は時間を多めに進める
        while(rem>0){ const s=Math.min(rem,30); kinStep(st,goal,p,pin.has(p.id),s,p.id===snapId); rem-=s; } }
      // 走り出し・蹴った瞬間の砂埃 / スライディングの跡(→docs/29 §29.5)
      const FX=TUNING.view.fx, kicking=RV.kick&&RV.kick.id===p.id;
      if(((st.sp>0.6&&(st.sp0||0)<0.3)||(kicking&&!st.kicked))&&now-(st.dust||0)>FX.dustCd){ st.dust=now;
        for(let j=0;j<3;j++)fxAdd({ kind:"dust", u:st.x-Math.sign(st.vx||1)*0.006, v:st.y+(j-1)*0.012, dx:-(st.face||1)*0.6*(0.5+j*0.3), t0:now+j*40, life:FX.dustMs }); }
      st.kicked=kicking; st.sp0=st.sp;
      if(ev&&ev.mv===RARE_MOVES.sliding.label&&ev.mvBy===p.id)fxAdd({ kind:"skid", u:st.x, v:st.y, t0:now, life:FX.skidMs });
      if(Math.abs(st.vx)*105<0.004){ const bf=RV.ball[0]>st.x?1:-1; if(st.sp<0.15)st.face=bf; }   // 止まっているときはボールの方を向く
      list.push({ p, T, u:st.x, v:st.y, st });
    }
  }
  if(TUNING.view.tact.on&&!(RV.celeb&&now<RV.celeb.until)&&!(ev&&ev.type==="shot"&&ev.sp==="fk"))keepApart(list,pin,Math.min(dt,60)*RV.spd);
  for(const id of RV.vis.keys())if(!seen.has(id))RV.vis.delete(id);

  // ---- 奥から順に: ゴール・選手・ボール(カメラの拡大・移動をかけて描く) ----
  const V=TUNING.view, dpr=RV.cv.width/RV.w, CM=RV.cam||{ z:1, tx:0, ty:0 };
  const unit=RV.h*V.manH*Math.pow(CM.z,-V.cam.shrink);    // 手前での選手の高さ。カメラが寄るほど、選手は少し控えめに(密集で重ならないように。→docs/80)
  boxPlan(list,dt); tagPlan(list,holderId,CM,dt); boxTags(list,dt);   // ゴール前の混雑をほどく(→docs/83)
  c.setTransform(dpr*CM.z,0,0,dpr*CM.z,dpr*CM.tx,dpr*CM.ty);
  drawFx(c,now,unit);
  const star=starOf(G,dt);
  if(RV.spot){ const [sx,sy,ss]=proj(RV.spot[0],RV.spot[1]), r=unit*ss*0.2, pu=0.6+0.4*Math.sin(now/160);   // ボールを置く位置の印(セットプレー)
    c.strokeStyle="rgba(255,226,138,"+pu.toFixed(2)+")"; c.lineWidth=1.6; c.beginPath(); c.ellipse(sx,sy,r*1.3,r*0.5,0,0,Math.PI*2); c.stroke(); }
  const so=star?list.find(o=>o.p.id===star.id):null;   // 光る選手は、周りを暗くしたあとに描く
  const items=list.filter(o=>o!==so).map(o=>({ v:o.v+(o.front?2:0), draw:()=>drawMan(c,o,unit,holderId,0) }));
  items.push({ v:RV.ball[1]+0.001, draw:()=>drawTrail(c,unit) });
  items.push({ v:0.5, draw:()=>{ drawGoal(c,0); drawGoal(c,1); } });
  items.sort((a,b)=>a.v-b.v).forEach(o=>o.draw());
  for(const o of list.slice().sort((a,b)=>(a.own-b.own)||a.v-b.v))if(o!==so)drawTag(c,o);   // 札は全員の体より手前(→docs/64)
  if(so){ drawDim(c,so,unit,star.a); drawMan(c,so,unit,holderId,star.a); drawTag(c,so); drawTrail(c,unit); }
  drawBall(c,unit,lift,holderId);            // ボールは選手にも札にも隠れない(→docs/80 §80.2)
  c.setTransform(dpr,0,0,dpr,0,0);
}
/* ---- 見せ場の光(→docs/77 §77.6): 監督が先に動かして空けた選手へのパスで、その選手の体が光る ---- */
/** 光っている選手と今の濃さ { id, a }。光っていなければ null */
function starOf(G,dt){
  const K=TUNING.view.star, on=G.speed===1&&!G.replay?G.star:null, S=RV.star||(RV.star={ id:null, a:0 });
  if(on&&S.id!==on){ S.id=on; S.a=0; }
  S.a=clamp(S.a+(on?dt/K.in:-dt/K.out),0,1);
  return S.a>0?S:null;
}
/** 会場の熱(→docs/78): 熱い試合のスタンドで、カメラのフラッシュが瞬く。背景の上・選手より奥 */
function drawHeat(c,dt){
  const K=TUNING.volt.flash, v=typeof G!=="undefined"&&G.volt?voltCrowd(G.volt):0, L=RV.flash||(RV.flash=[]), yB=wallY()-RV.h*TUNING.view.boardH;
  if(v>K[0]&&G.playing&&Math.random()<dt/1000*K[1]*(v-K[0])/(1-K[0]))L.push({ x:Math.random()*RV.w, y:yB*(0.15+0.8*Math.random()), t:0, r:1+Math.random()*1.6 });
  if(!L.length)return;
  const dpr=RV.cv.width/RV.w, C=RV.cam||{ z:1, tx:0, ty:0 };
  c.save(); c.setTransform(dpr*C.z,0,0,dpr*C.z,dpr*C.tx,dpr*C.ty); c.globalCompositeOperation="lighter";
  for(const f of L){ f.t+=dt; const a=Math.max(0,1-f.t/220), g=c.createRadialGradient(f.x,f.y,0,f.x,f.y,f.r*4);
    g.addColorStop(0,"rgba(255,255,255,"+a+")"); g.addColorStop(1,"rgba(200,220,255,0)"); c.fillStyle=g; c.fillRect(f.x-f.r*4,f.y-f.r*4,f.r*8,f.r*8); }
  c.restore(); RV.flash=L.filter(f=>f.t<220);
}
/** 光る選手の周りを暗くする。選手の近くは薄く、離れるほど濃い */
function drawDim(c,o,unit,a){
  const K=TUNING.view.star, [x,y,s]=proj(o.u,o.v), h=unit*s, W=Math.max(RV.w,RV.h)*4;
  c.save(); c.globalAlpha=a; c.translate(x,y-h*0.6);
  const g=c.createRadialGradient(0,0,h*0.5,0,0,h*K.dimR); g.addColorStop(0,"rgba(6,8,20,"+K.dark*0.3+")"); g.addColorStop(1,"rgba(6,8,20,"+K.dark+")");
  c.fillStyle=g; c.fillRect(-W,-W,W*2,W*2); c.restore();
}
/** 体のうしろの光(絵より先に描く)。x・y … 足元 / h … 絵の高さ */
function drawAura(c,x,y,h,a){
  const K=TUNING.view.star, R=h*K.r*(1+0.05*Math.sin(performance.now()/90));
  c.save(); c.globalCompositeOperation="lighter"; c.globalAlpha=a; c.translate(x,y-h*0.48);
  const g=c.createRadialGradient(0,0,0,0,0,R); g.addColorStop(0,"rgba(255,226,140,.4)"); g.addColorStop(0.45,"rgba(255,206,90,.2)"); g.addColorStop(1,"rgba(255,190,60,0)");
  c.fillStyle=g; c.beginPath(); c.arc(0,0,R,0,Math.PI*2); c.fill(); c.restore();
}
/** キックオフの並び(→docs/29): ボールがセンターにあるときの隊列を自陣に収める。蹴る側の1人はセンタースポット、相手はサークルの外 */
function koGoal(T,p,now){
  const K=TUNING.view.ko, kick=RV.ko.side===T.side;
  if(kick&&p.id===RV.ko.by)return scrOf(T.side,0.495,50);
  const q=offBallGoal(p,0.5,50,false,null,now,0);
  let h=Math.min(q[0]<K.h0?q[0]:K.h0+(q[0]-K.h0)*K.squeeze,K.ownH);   // 前の選手ほど縮めて、センターラインに固まらないように
  if(!kick&&Math.abs(q[1]-50)<K.circX)h=Math.min(h,K.circH);
  return scrOf(T.side,h,q[1]);
}
/**
 * 役割の動き(→docs/29 §29.4)。goals(画面の [u, v])を直す。ボールに絡む人(pin)は動かさない。
 *   守備: ディフェンスラインをそろえて上げ下げ / いちばん近い人は保持者のすぐ手前まで寄せる
 *   攻撃: 保持者の近くの2人が斜め後ろ・斜め前に動いて三角形 / セットプレー: 両チームがゴール前に集まる / ゴールのあと: 決めたチームは得点者のまわりに集まり、相手は自陣へ
 */
function roleMoves(T,goals,pin,att,pr,ev,holderId,now){
  const K=TUNING.view.kin, dir=T.side==="H"?1:-1, B=RV.ball, free=p=>!pin.has(p.id)&&!p.gk;
  const C=RV.celeb&&now<RV.celeb.until?RV.celeb:null;
  if(C){
    const sc=RV.vis.get(C.id);
    for(const p of T.players){ if(!free(p)||p.id===C.id)continue; const g=goals.get(p.id);
      if(T.side===C.side&&sc){ const h=hashStr("cb:"+p.id), a=(h%628)/100; g[0]=sc.x+Math.cos(a)*0.035; g[1]=sc.y+Math.sin(a)*0.06; }
      else g[0]=lerp(g[0],T.side==="H"?0.3:0.7,0.6); }
    return;
  }
  // PK: キッカー以外はペナルティエリアの外(弧のまわり)。キーパーはゴールライン(→docs/29 §29.6)
  if(ev&&ev.type==="shot"&&ev.sp==="pk"){
    const gu=ev.side==="H"?1:0, d=ev.side==="H"?-1:1;
    for(const p of T.players){ const g=goals.get(p.id), h=hashStr("pk:"+p.id);
      if(p.gk){ if(T.side!==ev.side){ g[0]=gu+d*0.004; g[1]=0.5; } continue; }
      if(!free(p)||p.id===ev.by)continue;
      g[0]=gu+d*(0.18+(h%4)*0.02); g[1]=0.3+((h>>3)%9)*0.05; }
    return;
  }
  // 直接フリーキック: 守る側の数人がボールとゴールの間に壁を作る。ほかはゴール前と、こぼれ球に備える
  if(ev&&ev.type==="shot"&&ev.sp==="fk"){
    const S=TUNING.view.sp, a=scrOf(ev.side,ev.from[0],ev.from[1]), gu=ev.side==="H"?1:0;
    const dx=(gu-a[0])*105, dy=(0.5-a[1])*68, dl=Math.hypot(dx,dy)||1, cx=a[0]+dx/dl*S.wallM/105, cy=a[1]+dy/dl*S.wallM/68;
    if(T.side!==ev.side){
      const W=T.players.filter(p=>free(p)).map(p=>({ p, d:Math.hypot(goals.get(p.id)[0]-cx,goals.get(p.id)[1]-cy) })).sort((x,y)=>x.d-y.d).slice(0,S.wallN);
      W.forEach((o,i)=>{ const g=goals.get(o.p.id), k=i-(W.length-1)/2; g[0]=cx+(-dy/dl)*k*0.8/105; g[1]=cy+(dx/dl)*k*0.8/68; });
    }
    for(const p of T.players){ if(!free(p)||p.id===ev.by)continue; const g=goals.get(p.id), h=hashStr("fk:"+p.id);
      if(T.side===ev.side||Math.hypot(g[0]-cx,g[1]-cy)>0.02){ const d=ev.side==="H"?-1:1; if(Math.abs(g[0]-gu)>0.2){ g[0]=gu+d*(0.05+(h%5)*0.02); g[1]=0.35+((h>>3)%7)*0.045; } } }
    return;
  }
  // セットプレー(コーナー・フリーキックのクロス): ゴール前に集まる
  if(ev&&ev.type==="cross"&&ev.sp){
    const gu=ev.side==="H"?0.93:0.07, d=ev.side==="H"?-1:1;
    for(const p of T.players){ if(!free(p)||p.id===ev.by)continue; const h=hashStr("sp:"+p.id), g=goals.get(p.id);
      g[0]=gu+d*(0.02+(h%5)*0.013); g[1]=0.34+((h>>3)%8)*0.045; }
    return;
  }
  if(!att){
    // ディフェンスラインをそろえる
    const df=T.players.filter(p=>free(p)&&GROUP_OF[p.role]==="DF");
    if(df.length>1){ const m=df.reduce((a,p)=>a+goals.get(p.id)[0],0)/df.length; for(const p of df){ const g=goals.get(p.id); g[0]=lerp(g[0],m,K.line); } }
    // いちばん近い人は保持者のすぐ手前(自陣側)まで寄せて止まる
    const first=[...pr][0], pp=first&&T.players.find(p=>p.id===first);
    if(pp&&free(pp)){ const g=goals.get(pp.id); g[0]=B[0]-dir*K.pressGap; g[1]=B[1]; }
  }else if(holderId){
    // 保持者の近くの2人が三角形を作る(斜め後ろ・斜め前)
    const near=T.players.filter(p=>free(p)&&p.id!==holderId).map(p=>({ p, d:Math.hypot(goals.get(p.id)[0]-B[0],goals.get(p.id)[1]-B[1]) })).sort((a,b)=>a.d-b.d).slice(0,2);
    const side=B[1]<0.5?1:-1, sup=[[B[0]-0.07*dir,B[1]+0.12*side],[B[0]+0.06*dir,B[1]-0.1*side]];
    near.forEach((o,i)=>{ const g=goals.get(o.p.id), s=sup[i]; g[0]=lerp(g[0],clamp(s[0],0.03,0.97),K.sup); g[1]=lerp(g[1],clamp(s[1],0.04,0.96),K.sup); });
  }
}
/* ---- 戦術の動き(見た目だけ。→docs/64)----
 * 両チームの目標が出そろってから、味方と相手を見て直す。エンジンの値は読むだけ。ボールに絡む人(pin)と GK は動かさない。
 * 座標はチームのフレーム: h(0 = 自陣のゴール 〜 1 = 相手のゴール)・y(0〜1)。 */
const tfOf=(T,g)=>T.side==="H"?[g[0],g[1]]:[1-g[0],1-g[1]];
function tactMoves(M,GL,PR,pin,ev,atkSide,holderId,now){
  if(RV.celeb&&now<RV.celeb.until)return;                                   // 得点のあとの集まりはそのまま
  if(ev&&ev.type==="shot"&&(ev.sp==="pk"||ev.sp==="fk"))return;             // PK と直接 FK の並びもそのまま
  const A=atkSide==="A"?M.away:M.home, D=A===M.home?M.away:M.home;
  if(ev&&ev.type==="cross"&&ev.sp)cornerMoves(A,D,GL,pin,ev);
  else if(atkSide){ attackMoves(A,D,GL.get(A),GL.get(D),pin); defendMoves(D,A,GL.get(D),GL.get(A),pin,PR.get(D)); }
  spaceOut(M,GL,PR,pin,holderId);
}
/** 攻撃: 幅を取る・5つのレーン・裏を狙う・ゴール前の分担・残りの守備 */
function attackMoves(T,D,G,GD,pin){
  const K=TUNING.view.tact, L=new Map(), free=p=>!pin.has(p.id)&&!p.gk, fr=T.players.filter(free);
  for(const p of T.players)L.set(p.id,tfOf(T,G.get(p.id)));
  const [bh,by]=tfOf(T,RV.ball);
  // 相手の最後のライン(T のフレーム。GK を除くいちばん深い人)= オフサイドの線
  const line=Math.max(0.5,bh,...D.players.filter(p=>!p.gk).map(p=>tfOf(T,GD.get(p.id))[0]));
  const sup=new Set(fr.map(p=>[p.id,Math.hypot(L.get(p.id)[0]-bh,L.get(p.id)[1]-by)]).sort((a,b)=>a[1]-b[1]).slice(0,2).map(o=>o[0]));   // 三角形を作る2人は roleMoves のまま
  const to=(p,h,y,k)=>{ const g=L.get(p.id); if(h!=null)g[0]=lerp(g[0],h,k); if(y!=null)g[1]=lerp(g[1],y,k); };
  // 幅: 左右それぞれ、いちばん前の外の選手がタッチライン際。後ろの外の選手(SB)は内側のレーンへ。逆サイドの SB は絞って残る
  const wideY=T.ins&&T.ins.center?K.wideIn:K.wide;
  for(const s of [-1,1]){
    const w=T.players.filter(p=>!p.gk&&(p.x-50)*s>K.wideX).sort((a,b)=>b.h-a.h); if(!w.length)continue;
    const edge=0.5+s*wideY, near=(by-0.5)*s>0.1;
    w.forEach((p,i)=>{ if(!free(p)||sup.has(p.id))return;
      if(i===0)to(p,null,near&&w.length>1&&Math.abs(by-0.5)>0.3&&Math.abs(L.get(p.id)[0]-bh)<0.12?0.5+s*K.half:edge,K.wideK);   // ボールが同じ外にあれば内側へ入って道を空ける
      else to(p,near?null:Math.min(L.get(p.id)[0],bh-K.restH),0.5+s*(near?K.half:K.tuck),K.wideK*0.8); });
  }
  // 残りの守備: CB と、いちばん後ろの中盤はボールより後ろ
  const mid=fr.filter(p=>GROUP_OF[p.role]==="MF").sort((a,b)=>a.h-b.h)[0];
  for(const p of fr){ const g=L.get(p.id);
    if(p.role==="CB")g[0]=Math.min(g[0],Math.max(0.12,Math.min(K.restMax,bh-K.restH)));
    else if(p===mid&&!sup.has(p.id))g[0]=Math.min(g[0],Math.max(0.2,bh-K.restH*0.6)); }
  // ゴール前: サイドの深い所にボールがあれば、ニア・中央・ファー・こぼれ球(マイナスのパス)を分担
  if(bh>K.boxH&&Math.abs(by-0.5)>K.boxY){
    const s=by<0.5?-1:1, spots=[[0.945,0.5+s*0.07],[0.9,0.5-s*0.02],[0.935,0.5-s*0.13],[0.82,0.5+s*0.05]];
    const c=fr.filter(p=>!sup.has(p.id)&&p!==mid&&p.role!=="CB"&&p.role!=="SB").sort((a,b)=>b.h-a.h||a.x-b.x);
    for(const q of spots){ if(!c.length)break; let bi=0, bd=9; c.forEach((p,i)=>{ const g=L.get(p.id), d=Math.hypot(g[0]-q[0],(g[1]-q[1])*0.65); if(d<bd){ bd=d; bi=i; } });
      to(c.splice(bi,1)[0],q[0],q[1],K.boxK); }
  }else for(const p of fr)if(p.role==="CF"&&!sup.has(p.id)&&bh>0.35)to(p,line-0.012,null,K.pinK);   // CF は最後のラインに張りついて押し下げる
  for(const p of fr){ const g=L.get(p.id); g[0]=Math.min(g[0],Math.max(line,bh)-0.004); }            // オフサイドの位置で待たない
  for(const p of fr)G.set(p.id,tfOf(T,L.get(p.id)));
}
/** 守備: ボールの側へ全体で寄せる・3つの列の間を詰める・寄せとカバー・ゴール側に立つマーク */
function defendMoves(T,A,G,GA,pin,pr){
  const K=TUNING.view.tact, L=new Map(), fr=T.players.filter(p=>!pin.has(p.id)&&!p.gk), [bh,by]=tfOf(T,RV.ball);
  for(const p of T.players)L.set(p.id,tfOf(T,G.get(p.id)));
  const [first,second]=[...pr], grp=p=>GROUP_OF[p.role];
  const df=fr.filter(p=>grp(p)==="DF"), dl=df.length?df.reduce((a,p)=>a+L.get(p.id)[0],0)/df.length:0.2;
  for(const p of fr){ if(p.id===first)continue; const g=L.get(p.id);
    g[1]=0.5+(g[1]-0.5)*K.narrow+(by-0.5)*K.slide;
    if(p.stayK>=1){ const mx=dl+(grp(p)==="MF"?K.gapMF:grp(p)==="FW"?K.gapFW:9); if(g[0]>mx)g[0]=lerp(g[0],mx,K.compK); } }   // ロングカウンターの前線(stayK < 1)は残る
  // マーク: 自陣では、空いている相手のゴール側に立つ(近い組から順に)
  const mk=[], used=new Set([first,second]), got=new Set();
  for(const q of A.players){ if(q.gk||pin.has(q.id))continue; const a=tfOf(T,GA.get(q.id)); if(a[0]>K.markH)continue;
    for(const p of fr)if(grp(p)!=="FW"&&!used.has(p.id)){ const g=L.get(p.id), d=Math.hypot(g[0]-a[0],(g[1]-a[1])*0.65); if(d<K.markD)mk.push([d,p.id,q.id,a]); } }
  mk.sort((a,b)=>a[0]-b[0]);
  for(const [d,pi,qi,a] of mk){ if(used.has(pi)||got.has(qi))continue; used.add(pi); got.add(qi);
    const g=L.get(pi), k=K.markK*clamp((K.markD-d)/(K.markD*0.5),0,1); g[0]=lerp(g[0],Math.max(0.03,a[0]-K.goalSide),k); g[1]=lerp(g[1],lerp(a[1],0.5,0.08),k); }
  // 寄せ: 1人目は、ボールと自陣のゴールを結ぶ線の上で止まる
  if(first&&fr.some(p=>p.id===first)){ const g=L.get(first), d=Math.hypot(bh,(by-0.5)*0.65)||1; g[0]=bh-bh/d*K.press; g[1]=by-(by-0.5)/d*K.press; }
  // カバー: 2人目は、1人目の斜め後ろ(ボールと自陣のゴールの間)
  if(second&&fr.some(p=>p.id===second)){ const g=L.get(second), d=Math.hypot(bh,(by-0.5)*0.65)||1; g[0]=lerp(g[0],Math.max(0.04,bh-bh/d*K.cover),K.coverK); g[1]=lerp(g[1],by-(by-0.5)/d*K.cover+(by<0.5?0.04:-0.04),K.coverK); }
  // プレスの指示・型: もう1人が、保持者にいちばん近い味方へのパスコースに入る
  if((T.ins&&T.ins.press)||T.style==="T11"||T.style==="T03"){
    const q=A.players.filter(p=>!p.gk&&!pin.has(p.id)).map(p=>{ const a=tfOf(T,GA.get(p.id)); return [Math.hypot(a[0]-bh,(a[1]-by)*0.65),a]; }).sort((a,b)=>a[0]-b[0])[0];
    if(q){ const t=[lerp(q[1][0],bh,0.4),lerp(q[1][1],by,0.4)], p=fr.filter(p=>p.id!==first&&p.id!==second&&grp(p)!=="DF").map(p=>[Math.hypot(L.get(p.id)[0]-t[0],L.get(p.id)[1]-t[1]),p]).sort((a,b)=>a[0]-b[0])[0];
      if(p&&p[0]<0.3){ const g=L.get(p[1].id); g[0]=lerp(g[0],t[0],0.7); g[1]=lerp(g[1],t[1],0.7); } } }
  for(const p of fr)G.set(p.id,tfOf(T,L.get(p.id)));
}
/** CK・FK のクロス: 攻撃はニア・中央・ファー・こぼれ球・カウンターへの備え、守備はゴール前のゾーンとマーク(前に1人残す) */
function cornerMoves(A,D,GL,pin,ev){
  const K=TUNING.view.tact, s=ev.from[1]<50?-1:1, GA=GL.get(A), GD=GL.get(D), pw=p=>(p.c.pow||0)+(p.role==="CB"?6:p.role==="CF"?5:p.role==="SB"?-8:0);
  const at=A.players.filter(p=>!p.gk&&!pin.has(p.id)).sort((a,b)=>pw(b)-pw(a)||(a.id<b.id?-1:1)), spA=[], n=at.length;
  K.ckAtk.forEach((q,i)=>{ const p=at[i]; if(!p)return; const y=0.5+s*q[1]; spA.push([q[0],y]); GA.set(p.id,tfOf(A,[q[0],y])); });
  const df=D.players.filter(p=>!p.gk&&!pin.has(p.id)).sort((a,b)=>pw(b)-pw(a)||(a.id<b.id?-1:1));
  const up=df.slice().sort((a,b)=>b.h-a.h)[0]; let i=0;
  for(const p of df){ if(p===up){ GD.set(p.id,tfOf(D,[0.36,0.5])); continue; }
    let h,y; if(i<K.ckZone.length){ h=K.ckZone[i][0]; y=0.5+s*K.ckZone[i][1]; }        // ゾーン: ゴールエリアの線
    else{ const q=spA[(i-K.ckZone.length)%Math.max(1,Math.min(spA.length,7))]; h=q[0]+0.014; y=q[1]+(q[1]<0.5?0.015:-0.015); }   // マーク: 相手のゴール側
    GD.set(p.id,tfOf(A,[h,y])); i++; }
}
/** 走っている途中のすれ違い: 体が重なる2人を、今の位置のまま少しずつよけさせる(じわっと。ボールに絡む人と GK は動かさない) */
function keepApart(list,pin,dt){
  const K=TUNING.view.tact, r=1-Math.exp(-dt/K.bumpMs), n=list.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const a=list[i], b=list[j], fa=pin.has(a.p.id)||a.p.gk, fb=pin.has(b.p.id)||b.p.gk; if(fa&&fb)continue;
    const su=K.sepU*K.bump, sv=K.sepV*K.bump/depthS(a.st.y); let dx=(b.st.x-a.st.x)/su, dy=(b.st.y-a.st.y)/sv; const d=Math.hypot(dx,dy); if(d>=1)continue;
    if(d<0.05){ dx=0.02; dy=a.p.id<b.p.id?0.05:-0.05; }
    const l=Math.hypot(dx,dy), m=(1-d)*0.5*r, wa=fa?0:fb?2:1, wb=fb?0:fa?2:1;
    a.st.x-=dx/l*m*su*wa; a.st.y-=dy/l*m*sv*wa; b.st.x+=dx/l*m*su*wb; b.st.y+=dy/l*m*sv*wb; }
  for(const o of list){ o.st.x=clamp(o.st.x,0,1); o.st.y=clamp(o.st.y,0,1); o.u=o.st.x; o.v=o.st.y; }
}
/** 重なりをほどく: 近すぎる2人を少しずつ離す。味方どうしは広め、相手とは競り合いが見える近さ。寄せる1人と保持者の間は離さない */
function spaceOut(M,GL,PR,pin,holderId){
  const K=TUNING.view.tact, all=[], firsts=new Set([...PR.values()].map(s=>[...s][0]));
  for(const T of [M.home,M.away])for(const p of T.players)all.push({ id:p.id, T, g:GL.get(T).get(p.id), fix:pin.has(p.id)||p.gk });
  for(let n=0;n<K.sepN;n++)for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=all[i], b=all[j]; if(a.fix&&b.fix)continue;
    if(a.T!==b.T&&((a.id===holderId&&firsts.has(b.id))||(b.id===holderId&&firsts.has(a.id))))continue;
    const k=a.T===b.T?K.sepMate:K.sepOpp; let dx=(b.g[0]-a.g[0])/(K.sepU*k), sv=K.sepV*k/depthS(a.g[1]), dy=(b.g[1]-a.g[1])/sv, d=Math.hypot(dx,dy);   // 奥ほど画面の縦が縮むので広めに
    if(d>=1)continue;
    if(d<0.001){ dx=a.id<b.id?1:-1; dy=0.5; d=Math.hypot(dx,dy); }
    const m=(1-Math.min(1,d))*0.5, wa=a.fix?0:b.fix?2:1, wb=b.fix?0:a.fix?2:1, ux=dx/d*m*K.sepU*k, uy=dy/d*m*sv;
    a.g[0]-=ux*wa; a.g[1]-=uy*wa; b.g[0]+=ux*wb; b.g[1]+=uy*wb; }
  for(const o of all)if(!o.fix){ o.g[0]=clamp(o.g[0],0.03,0.97); o.g[1]=clamp(o.g[1],0.025,0.975); }
}
/** 【仮】選手の立ち姿の絵(pftb の汎用選手。→docs/10 §10.9)。読み込んだ Image を使い回す */
const RV_IMG={};
function standImg(c){
  if(typeof artSrc!=="function")return null;
  const src=artSrc(c,"play"); if(!src)return null;   // カードと同じ動きのある絵
  let im=RV_IMG[src]; if(!im){ im=RV_IMG[src]=new Image(); im.src=src; }
  return im.complete&&im.naturalWidth?manImg(im,c):null;
}
/**
 * 試合用の絵(→docs/80 §80.2): 絵に描き込まれたボールを消し(試合のボールは1つだけ)、足元の高さ(foot)と体の中心(cx)を測る。カードの絵はそのまま。
 * ボールの場所は tools/gen_ball_spots.py が探したもの
 */
function manImg(im,card){
  if(im.man)return im.man;
  const K=TUNING.view.ball, w=im.naturalWidth, h=im.naturalHeight, cv=document.createElement("canvas"); cv.width=w; cv.height=h;
  const g=cv.getContext("2d",{ willReadFrequently:true }); g.drawImage(im,0,0);
  const P=typeof PACK!=="undefined"&&PACK.art&&PACK.art[card.id], b=P&&P.play?P.ball:PLAYER_BALL[artKeyOf(card)+"_play"], d=g.getImageData(0,0,w,h), a=d.data;
  if(b){ const R=b[2]+K.pad;
    for(let y=Math.max(0,Math.floor(b[1]-R));y<=Math.min(h-1,b[1]+R);y++)for(let x=Math.max(0,Math.floor(b[0]-R));x<=Math.min(w-1,b[0]+R);x++){
      const q=Math.hypot(x-b[0],y-b[1]), i=(y*w+x)*4; if(q>R)continue;
      if(q>b[2]*0.45&&Math.max(a[i],a[i+1],a[i+2])-Math.min(a[i],a[i+1],a[i+2])>K.chroma)continue;   // ボールの縁に重なった色のある靴・手は残す
      a[i+3]=0; }
    g.putImageData(d,0,0); }
  let y=h-1, sx=0, n=0;   // 足元 = 砂埃(薄い茶色)を除いた、いちばん下の行
  for(;y>h*0.6;y--){ let k=0; for(let x=0;x<w;x++){ const i=(y*w+x)*4, rb=a[i]-a[i+2]; if(a[i+3]>150&&!(a[i]>150&&a[i+1]>135&&rb>18&&rb<75))k++; } if(k>=5)break; }
  for(let j=0;j<h;j+=2)for(let x=0;x<w;x+=2)if(a[(j*w+x)*4+3]>150){ sx+=x; n++; }
  cv.foot=(y+1)/h; cv.cx=n?sx/n/w:0.5;
  return im.man=cv;
}
/** ボールに絡む度合い(st.hot)と、札を出す人(st.tg)・名前まで出す人(st.nm)を決める。大事な順に、重ならないものだけ(→docs/80 §80.4) */
function tagPlan(list,holderId,C,dt){
  const K=TUNING.view.tag, e=G.cur, k=1-Math.exp(-dt/K.ms), put=[]; let n=0;
  const ownId=!e?holderId:(e.type==="pass"||e.type==="cross")&&e.ok&&G.curT/e.dur>K.pass?e.to:e.by;
  for(const o of list){ const id=o.p.id; o.own=id===ownId?1:0; o.d=Math.hypot(o.u-RV.ball[0],(o.v-RV.ball[1])*0.65);
    o.hot=o.own||(e&&(e.by===id||e.to===id||e.vs===id))?1:clamp(1-(o.d-K.near[0])/(K.near[1]-K.near[0]),0,1); }
  const key=o=>o.own*9+o.hot+(o.st.on?0.25:0)-o.d*4;   // 出ている札は少し優先(ちらつかないように)
  for(const o of list.slice().sort((a,b)=>key(b)-key(a))){
    const st=o.st, [x,y]=proj(o.u,o.v), X=x*C.z, Y=y*C.z, w=o.own?K.w[1]:K.w[0];
    st.on=o.hot>0.3&&n<K.max&&!put.some(r=>Math.abs(r[0]-X)<r[2]+w&&Math.abs(r[1]-Y)<K.h+3);
    if(st.on){ put.push([X,Y,w]); n++; }
    st.hot=lerp(st.hot||0,o.hot,k); st.tg=lerp(st.tg||0,st.on?1:0,k); st.nm=lerp(st.nm||0,o.own,k); }
}
/** 足元の札: 背番号と、ボールを持つ人は名前も。カメラが寄っても画面での大きさは同じ(紙の板は胸に番号を描くので出さない) */
function drawTag(c,o){
  const { p, T, st }=o, K=TUNING.view.tag, C=RV.cam, F="px system-ui,sans-serif"; if(st.tg<0.05||!standImg(p.c))return;
  const [x,y]=proj(o.u,o.v), name=nameOf(p.c);
  c.save(); c.globalAlpha=st.tg; c.translate(x,y+3.5/C.z); c.scale(1/C.z,1/C.z); c.textBaseline="middle"; c.textAlign="left";
  c.font="800 "+K.px+F; const nw=Math.max(K.h+2,c.measureText(p.c.no).width+6);
  c.font="700 "+K.px+F; const mw=st.nm>0.02?(c.measureText(name).width+9)*st.nm:0, W=nw+mw, sx=x*C.z+C.tx;
  c.translate(clamp(sx,W/2+4,RV.w-W/2-4)-sx-W/2,0);   // 画面の端で切れない
  if(mw){ c.save(); c.beginPath(); c.rect(nw,0,mw,K.h); c.clip(); c.fillStyle="rgba(10,12,18,.86)"; c.fillRect(nw,0,mw,K.h); c.fillStyle="#fff"; c.fillText(name,nw+4,K.h/2+0.5); c.restore(); }
  c.fillStyle=p.gk?"#d9a521":T.color; c.fillRect(0,0,nw,K.h);
  c.font="800 "+K.px+F; c.textAlign="center"; noText(c,p,nw/2,K.h/2+0.5);
  if(p.stam<TUNING.stam.tiredAt){ c.fillStyle="#ff7a6b"; c.fillRect(0,K.h+1,nw*p.stam/TUNING.stam.tiredAt,2); }
  c.restore();
}
/** 選手 = 立ち姿の絵(仮)。足元にチームの色の輪(ボールの近くほど濃い)。絵が無いときは地面に立つ紙の板 */
function drawMan(c,o,unit,holderId,glow){      // glow … 見せ場の光の濃さ(0〜1)
  const { p, T }=o, [x,y,s]=proj(o.u,o.v), h=unit*s, w=h*0.62;
  const im=standImg(p.c);
  if(im){
    const col=p.gk?"#d9a521":T.color, ih=h*TUNING.view.artH, iw=ih*im.width/im.height, hot=(o.st&&o.st.hot)||0;
    c.fillStyle="rgba(0,0,0,.34)"; c.beginPath(); c.ellipse(x,y,w*0.72,h*0.15,0,0,Math.PI*2); c.fill();
    c.save(); c.beginPath(); c.ellipse(x,y,w*0.7,h*0.16,0,0,Math.PI*2);
    c.globalAlpha=0.32+0.33*hot; c.fillStyle=col; c.fill();
    c.globalAlpha=0.55+0.45*hot; c.lineWidth=p.id===holderId?2:1.1; c.strokeStyle=p.id===holderId?"#ffd666":col; c.stroke(); c.restore();
    if(p.kp)kpRing(c,x,y,w*0.72,h*0.16);   // KP は足元の輪の外側に金の輪(2重の輪。→docs/14 §14.161)
    // 走り(→docs/29 §29.2): 速さに合わせて上下に揺れ・前に傾く。進む向き(止まっていればボールの方)を向く。蹴る瞬間は踏み込む
    const K=TUNING.view.kin, st=o.st||{ sp:0, ph:0, face:T.side==="H"?1:-1 }, r=Math.min(1.2,st.sp||0);
    const kick=RV.kick&&RV.kick.id===p.id, face=kick?RV.kick.dir:(st.face||1);
    const bob=Math.abs(Math.sin(st.ph||0))*ih*K.bob*Math.min(1,r), lean=(kick?14:K.lean*Math.min(1,r))*face*Math.PI/180;
    const sq=1-0.035*Math.min(1,r)*Math.cos(2*(st.ph||0));
    const up=(st.up||0)*h*TUNING.view.box.jump;   // 跳んでいる高さ。影と輪は地面に残る
    if(glow)drawAura(c,x,y-up,ih,glow);
    c.save(); c.translate(x,y-up); c.rotate(lean); c.scale(face,sq);
    const man=q=>c.drawImage(q||im,-iw*im.cx,-ih*im.foot+h*0.05-bob/sq,iw,ih);
    if(glow){ const S=TUNING.view.star; c.save(); c.globalAlpha=glow; c.shadowColor=S.col; c.shadowBlur=S.blur*RV.cv.width/RV.w; for(let i=0;i<S.pass;i++)man(); c.restore(); }   // 体の輪郭に沿った光
    man();
    if(o.dim>0.02&&!glow){ c.globalAlpha=o.dim; man(darkOf(im)); }
    if(glow){ c.globalCompositeOperation="lighter"; c.globalAlpha=glow*TUNING.view.star.lit; man(); }   // 体そのものも明るく
    c.restore();
    if(p.inj){ c.fillStyle="#c8102e"; c.fillRect(x+iw*0.3,y-ih*0.95,w*0.3,w*0.3); }
    return;
  }
  c.fillStyle="rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(x+w*0.18,y,w*0.62,h*0.12,0,0,Math.PI*2); c.fill();
  const col=p.gk?"#d9a521":T.color, top=y-h;
  // 厚み(右の縁を暗く)→ 表の板
  c.fillStyle="rgba(0,0,0,.45)"; c.fillRect(x-w/2+1.5,top+1,w,h);
  c.fillStyle=col; c.fillRect(x-w/2,top,w,h);
  c.fillStyle="rgba(255,255,255,.18)"; c.fillRect(x-w/2,top,w,h*0.22);  // 肩の光
  c.lineWidth=p.id===holderId?2.2:1;
  c.strokeStyle=p.id===holderId?"#f2c14e":"rgba(255,255,255,.9)"; c.strokeRect(x-w/2,top,w,h);
  c.font="800 "+Math.max(7,Math.round(h*0.5))+"px system-ui,sans-serif";
  c.textAlign="center"; c.textBaseline="middle"; noText(c,p,x,top+h*0.55);
  if(p.kp)kpRing(c,x,y,w*0.62,h*0.12);
  if(p.stam<TUNING.stam.tiredAt){ c.fillStyle="#ff7a6b"; c.fillRect(x-w/2,y+2,w*p.stam/TUNING.stam.tiredAt,2); }
  if(p.inj){ c.fillStyle="#c8102e"; c.fillRect(x+w/2-w*0.3,top-w*0.3,w*0.3,w*0.3); }
}
/**
 * KP の金の光(足元の輪 rx・ry の外側。KP の札と同じ金。→docs/14 §14.161・§14.162)。
 * 足元にぼんやり光る金の輪を置き、そこから光の輪が外へ広がりながら消える(2つの波を交互に。毎フレーム描く)
 */
function kpRing(c,x,y,rx,ry){
  const k=TUNING.view.kpRing, t=(performance.now()%k.ms)/k.ms;
  const ring=(e,lw,col)=>{ c.lineWidth=lw; c.strokeStyle=col; c.beginPath(); c.ellipse(x,y,rx+k.gap+e,ry+(k.gap+e)*0.45,0,0,Math.PI*2); c.stroke(); };
  c.save(); c.shadowColor="rgba(255,214,110,.95)"; c.shadowBlur=k.blur;
  ring(0,k.w,"rgba(240,206,120,.85)");                                   // 足元の光る輪
  for(const off of [0,0.5]){ const u=(t+off)%1;                          // 外へ広がる光の輪
    c.globalAlpha=(1-u)*(1-u)*0.95; ring(u*k.spread,k.w*(1.3-u*0.8),"#ffe08a"); }
  c.restore();
}
/** 背番号。警告(イエロー)を受けた選手は黄色の字(読めるように濃い縁取り。→docs/14 §14.161) */
function noText(c,p,x,y){
  if(p.yc){ c.lineWidth=2; c.strokeStyle="rgba(0,0,0,.75)"; c.strokeText(p.c.no,x,y); c.fillStyle="#ffd84a"; }
  else c.fillStyle="#fff";
  c.fillText(p.c.no,x,y);
}
const BALL_ART=new Image(); BALL_ART.src=BALL_IMG;
/** ボール(→docs/80 §80.2)。影は地面に、球は浮いた高さに。転がる向きに回り、持つ人の足の前に置く(at・rot は RV.bl に覚える) */
function drawBall(c,unit,lift,holderId){
  const K=TUNING.view.ball, L=RV.bl||(RV.bl={ at:0, rot:0, u:RV.ball[0] }), [x0,y,s]=proj(RV.ball[0],RV.ball[1]), r=unit*K.r*s, up=lift*RV.h*0.6*s;
  const st=holderId&&RV.vis.get(holderId); L.at=lerp(L.at,st?(st.face||1)*K.front:0,0.2);
  const x=x0+L.at*unit*s, du=RV.ball[0]-L.u; L.u=RV.ball[0]; if(Math.abs(du)<0.1)L.rot+=du*RV.w*s/r;
  c.fillStyle="rgba(0,0,0,"+(0.42-Math.min(0.2,lift)).toFixed(2)+")"; c.beginPath(); c.ellipse(x,y+0.5,r*1.15*(1+lift),r*0.45*(1+lift),0,0,Math.PI*2); c.fill();
  c.save(); c.translate(x,y-r*0.9-up); c.fillStyle="#fff"; c.shadowColor="rgba(255,255,255,.75)"; c.shadowBlur=5; c.beginPath(); c.arc(0,0,r*0.95,0,Math.PI*2); c.fill(); c.shadowBlur=0;
  if(BALL_ART.complete&&BALL_ART.naturalWidth){ c.rotate(L.rot); c.drawImage(BALL_ART,-r*1.08,-r*1.08,r*2.16,r*2.16); }
  c.restore();
}
