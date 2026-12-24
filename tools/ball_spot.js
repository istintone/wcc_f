// tools/gen_ball_spots.py から呼ばれる。選手の絵(RGBA のまま)から、描き込まれたボールの円 [x, y, 半径] を探す(→docs/80 §80.2)
//   node tools/ball_spot.js <作業フォルダ> <何番目> <いくつに分けるか>    入力 idx.json([キー, 幅, 高さ, 位置, 探すか])・raw.bin / 出力 out<何番目>.json
const fs=require("fs"), [,,D,part,parts]=process.argv, I=JSON.parse(fs.readFileSync(D+"/idx.json","utf8")), B=fs.readFileSync(D+"/raw.bin");
const R=[12,13,14,15];
const lum=(o,w,h,x,y)=>{ x=Math.round(x); y=Math.round(y); if(x<0||y<0||x>=w||y>=h)return -1; const i=o+(y*w+x)*4; if(B[i+3]<100)return -1;
  const r=B[i], g=B[i+1], b=B[i+2]; return Math.max(r,g,b)-Math.min(r,g,b)>60?-1:(r+g+b)/3; };
const pts=[]; for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++)if(x*x+y*y<=81)pts.push([x/9.6,y/9.6]);
const norm=v=>{ let m=0; for(const a of v)m+=a; m/=v.length; let s=0; const o=v.map(a=>{ a-=m; s+=a*a; return a; }); s=Math.sqrt(s)||1; return o.map(a=>a/s); };
/** 体から離れて描かれた丸い塊 = お手本のボール */
function lone([k,w,h,o]){
  const seen=new Uint8Array(w*h), out=[];
  for(let i=0;i<w*h;i++){ if(seen[i]||B[o+i*4+3]<128)continue; const q=[i]; seen[i]=1; let x0=w,x1=0,y0=h,y1=0;
    for(let z=0;z<q.length;z++){ const x=q[z]%w, y=q[z]/w|0; x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
      for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=x+a, Y=y+b; if(X<0||Y<0||X>=w||Y>=h)continue; const t=Y*w+X; if(!seen[t]&&B[o+t*4+3]>=128){ seen[t]=1; q.push(t); } } }
    const W=x1-x0+1, H=y1-y0+1; if(W>22&&W<32&&H>22&&H<32&&Math.abs(W-H)<4&&q.length/W/H>0.72)out.push([k,x0,y0,W,H,o,w,h]); }
  return out;
}
const L=I.flatMap(lone), T=L.filter((_,i)=>i%Math.max(1,Math.ceil(L.length/14))===0)
  .map(([k,x,y,W,H,o,w,h])=>norm(pts.map(p=>Math.max(0,lum(o,w,h,x+(W-1)/2+p[0]*W/2,y+(H-1)/2+p[1]*H/2)))));
/** 円のまわりの透け具合(体の中の見まちがいを落とす) */
const edge=(o,w,h,x,y,r)=>{ let n=0; for(let i=0;i<36;i++){ const X=Math.round(x+Math.cos(i/36*6.283)*(r+4)), Y=Math.round(y+Math.sin(i/36*6.283)*(r+4)); if(X<0||Y<0||X>=w||Y>=h||B[o+(Y*w+X)*4+3]<100)n++; } return n/36; };
const res={};
I.filter(a=>a[4]).forEach(([k,w,h,o],n)=>{ if(n%parts!=part)return; let b=[0,0,0,0];
  for(const r of R)for(let y=r-4;y<h-r+4;y++)for(let x=r-4;x<w-r+4;x++){ let bad=0, ok=true; const v=new Array(pts.length);
    for(let i=0;i<pts.length;i++){ const l=lum(o,w,h,x+pts[i][0]*r,y+pts[i][1]*r); if(l<0){ if(++bad>pts.length*0.3){ ok=false; break; } v[i]=110; } else v[i]=l; }
    if(!ok)continue; const m=norm(v); for(const t of T){ let s=0; for(let i=0;i<m.length;i++)s+=m[i]*t[i]; if(s>b[0])b=[s,x,y,r]; } }
  res[k]=b[0]>=0.65||(b[0]>=0.535&&edge(o,w,h,b[1],b[2],b[3])>0.55)?b.slice(1):null; });
fs.writeFileSync(D+"/out"+part+".json",JSON.stringify({ res, lone:L.map(a=>a.slice(0,5)) }));
