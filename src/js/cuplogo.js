/**
 * 大会のロゴ(→docs/88)。先の細い曲線を大きな流れに、直線を切り口・面・台に使う。色は基調の1色と金の差し色だけで、余白で形を見せる。
 * cupLogoSvg(id, size, noWord) … 60 以上は金属の艶、それより小さいと単色。noWord で文字なし
 * 暗い地の場所は css/cuplogo.css で --cl-ink などを差し替える
 */
const cupLogoDraw=(()=>{
const f=n=>String(Math.round(n*10)/10);
/** 先の細い帯: 曲線の点列に幅を付ける。w(t) … 半分の幅 */
const blade=(P,w,n)=>{ n=n||48; const B=t=>{ let q=P.map(p=>p.slice()); while(q.length>1)q=q.slice(1).map((p,i)=>[q[i][0]+(p[0]-q[i][0])*t,q[i][1]+(p[1]-q[i][1])*t]); return q[0]; }; return band(B,w,n); };
const band=(B,w,n)=>{ n=n||60; const L=[],R=[]; for(let i=0;i<=n;i++){ const t=i/n, a=B(Math.max(0,t-.002)), b=B(Math.min(1,t+.002)), p=B(t), l=Math.hypot(b[0]-a[0],b[1]-a[1])||1, x=-(b[1]-a[1])/l, y=(b[0]-a[0])/l, k=w(t); L.push([p[0]+x*k,p[1]+y*k]); R.push([p[0]-x*k,p[1]-y*k]); } return "M"+L.concat(R.reverse()).map(p=>f(p[0])+" "+f(p[1])).join("L")+"Z"; };
const tp=(m,a,b)=>t=>m*Math.pow(Math.sin(Math.PI*Math.pow(t,a||1)),b||.8);             // 両端が細い
const mir=(d)=>d.replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,x,y)=>f(200-x)+" "+y);
const star=(x,y,r,k,rot)=>{ let d=""; for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5+(rot||0), q=i%2?r*(k||.4):r; d+=(i?"L":"M")+f(x+Math.cos(a)*q)+" "+f(y+Math.sin(a)*q); } return d+"Z"; };
const mer=(cx,cy,R,a,b)=>"M"+cx+" "+(cy-R)+"A"+f(Math.abs(a)*R+.01)+" "+R+" 0 0 "+(a<0?0:1)+" "+cx+" "+(cy+R)+"A"+f(Math.abs(b)*R+.01)+" "+R+" 0 0 "+(b<0?1:0)+" "+cx+" "+(cy-R)+"Z";
const orb=(cx,cy,rx,ry,rot,a0,a1)=>t=>{ const a=a0+(a1-a0)*t, x=Math.cos(a)*rx, y=Math.sin(a)*ry, c=Math.cos(rot), s=Math.sin(rot); return [cx+x*c-y*s,cy+x*s+y*c]; };

const pg=(...P)=>"M"+P.map(q=>f(q[0])+" "+f(q[1])).join("L")+"Z", bar=(x,y,w,h,k)=>pg([x+(k||0),y],[x+w+(k||0),y],[x+w,y+h],[x,y+h]);
const P2=(c,r,a)=>[c[0]+Math.sin(a)*r,c[1]-Math.cos(a)*r], T5=Math.PI*2/5;
/** 弧の帯(両端はまっすぐ切る) */
const arc=(c,r,w,a0,a1)=>{ const A=P2(c,r+w/2,a0),B=P2(c,r+w/2,a1),C=P2(c,r-w/2,a1),E=P2(c,r-w/2,a0),l=a1-a0>Math.PI?1:0; return "M"+f(A[0])+" "+f(A[1])+"A"+(r+w/2)+" "+(r+w/2)+" 0 "+l+" 1 "+f(B[0])+" "+f(B[1])+"L"+f(C[0])+" "+f(C[1])+"A"+(r-w/2)+" "+(r-w/2)+" 0 "+l+" 0 "+f(E[0])+" "+f(E[1])+"Z"; };
const line=(x1,y1,x2,y2,w)=>'<path d="M'+x1+" "+y1+"L"+x2+" "+y2+'" stroke="#000" stroke-width="'+w+'" fill="none"/>';
/** 形。k … { A 基調, B 差し色, R 赤, p, m(抜き) }。曲線は1本の大きな流れに、直線は切り口・面・台に使う */
const D={
  CT:k=>{ const h="M44 24H94L97 116V152L92 160H64L88 140V126C62 112 44 82 44 24Z", H="M38 34V44C26 42 20 50 22 64C25 84 42 96 60 100L68 111C36 108 12 90 10 62C8 42 20 32 38 34Z";
    return '<g'+k.m("a",'<path d="'+star(100,62,31)+'" fill="#000"/>'+line(62,20,90,128,4.5)+line(138,20,110,128,4.5))+'>'+[h,mir2(h),H,mir2(H)].map(d=>k.p(d,k.A)).join("")+'</g>'+k.p(star(100,62,24),k.B)+k.p(bar(56,166,88,7),k.A)+k.p(bar(46,178,108,9),k.A); },
  ICC:k=>{ const o=orb(100,100,95,27,-.36,Math.PI*.95,-.16), w=t=>9.5*Math.pow(Math.sin(Math.PI*Math.pow(t,.72)),1.15), e=o(1);
    return '<g'+k.m("a",k.p(band(o,t=>w(t)+4.5,80),"#000")+'<g transform="rotate(-20 100 100)">'+line(20,68,180,68,4)+line(20,132,180,132,4)+'</g>')+'><g transform="rotate(-20 100 100)">'+[[-1,-.62],[-.52,-.06],[.04,.5],[.6,1]].map(q=>k.p(mer(100,100,66,q[0],q[1]),k.A)).join("")+'</g></g>'+k.p(band(o,w,80),k.B)+k.p(star(e[0]+4,e[1]-9,15),k.B); },
  JT:k=>{ const M="M4 160L84 66H116L196 160Q100 143 4 160Z", sn="M84 66H116L141 95.4L128 91L122 108L110 94L100 116L90 95L80 106L73 90L59 95.4Z";
    return '<g'+k.m("a",'<path d="'+M+'" fill="#000" stroke="#000" stroke-width="7"/><rect x="0" y="150" width="200" height="60" fill="#000"/>'+k.p(pg([20,48],[78,48],[70,53],[20,53]),"#000")+k.p(pg([180,34],[122,34],[132,39],[180,39]),"#000"))+'>'+'<g style="fill:'+k.R+'"><circle cx="100" cy="78" r="65"/></g></g><g'+k.m("b",'<path d="'+sn+'" fill="#000" stroke="#000" stroke-width="4"/>')+'>'+k.p(M,k.A)+'</g>'+k.p(sn,"#fff")+k.p(blade([[28,174],[90,160],[176,172]],tp(3.6,1.2)),k.A)+k.p(blade([[62,187],[110,176],[150,184]],tp(2.5,1.2)),k.A); },
  KINGS:k=>{ const a="M56 36L84 102L79 142H66C66 106 45 88 56 36Z", c="M13 62L62 112L60 142H46C46 118 8 108 13 62Z", ball=(x,y,r)=>pg([x,y-r],[x+r,y],[x,y+r],[x-r,y]);
    return '<g'+k.m("a",k.p(pg([100,78],[105,97],[100,117],[95,97]),"#000"))+'>'+k.p("M100 26L112 94L106 142H94L88 94Z",k.A)+'</g>'+[a,mir2(a),c,mir2(c)].map(d=>k.p(d,k.A)).join("")+k.p("M40 150H160L156 163Q100 157 44 163Z",k.A)+k.p("M48 171Q100 164 152 171L150 177Q100 171 50 177Z",k.B)+[[100,14,8],[55,25,6.5],[145,25,6.5],[11,50,6]].concat([[189,50,6]]).map(q=>k.p(ball(...q),k.B)).join(""); },
  LG:(k,id)=>{ const P=id==="LGP", c=[100,P?98:88], R=P?51:57, pr=R*.56, v=[0,1,2,3,4].map(i=>P2(c,pr,i*T5)), S=blade([[P?24:20,P?50:40],[2,130],[62,178],[130,196]],t=>9.5*Math.pow(Math.sin(Math.PI*(.08+.92*Math.pow(t,.95))),.8)), T=blade([[P?176:180,P?50:40],[198,122],[150,168],[94,177]],t=>8.5*Math.pow(Math.sin(Math.PI*(.08+.92*Math.pow(t,.9))),.8));
    let l=v.map((q,i)=>{ const e=P2(c,R+3,i*T5); return line(f(q[0]),f(q[1]),f(e[0]),f(e[1]),4.5); }).join("")+v.map((_,i)=>k.p(pg(P2(c,R*.84,(i+.5)*T5),P2(c,R*1.04,(i+.5)*T5-.2),P2(c,R*1.04,(i+.5)*T5+.2)),"#000")).join("")+k.p(pg(...v),"#000");
    return '<g'+k.m("a",l)+'><circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+R+'" fill="'+k.A+'"/></g>'+k.p(S,k.A)+k.p(T,k.A)+(P?k.p(star(c[0],c[1]+1,20),k.B)+k.p("M66 12L83 25L100 4L117 25L134 12L127 41Q100 35 73 41Z",k.B):'<text x="'+(c[0]-1)+'" y="'+(c[1]+19)+'" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="800" font-size="54" fill="'+k.B+'">'+(id==="LG1"?1:2)+'</text>'); },
  CONTI:k=>{ const g=(r,w,y)=>"M"+(100-r)+" "+y+"V96A"+r+" "+r+" 0 0 1 "+(100+r)+" 96V"+y+"H"+(100+r-w)+"V96A"+(r-w)+" "+(r-w)+" 0 0 0 "+(100-r+w)+" 96V"+y+"Z";
    return '<g'+k.m("a",line(-6,150,206,34,6))+'>'+k.p(g(84,17,164),k.A)+k.p(g(59,12,164),k.A)+k.p(g(39,8,164),k.A)+'</g>'+k.p(star(100,132,21),k.B)+k.p("M10 172H190L184 182Q100 176 16 182Z",k.A); },
  CSC:k=>{ const L=[70,96], Q=[130,96], r=46, w=17, ring=(c,g)=>arc(c,r,w,g+.13,g+Math.PI*2-.13), cc=(c)=>'<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+r+'" fill="none" stroke="#000" stroke-width="'+(w+9)+'"/>';
    return '<g'+k.m("a",'<g'+k.c("t",'<rect x="70" y="0" width="60" height="96"/>')+'>'+cc(Q)+'</g>')+'>'+k.p(ring(L,-2.2),k.A)+'</g><g'+k.m("b",'<g'+k.c("s",'<rect x="70" y="96" width="60" height="96"/>')+'>'+cc(L)+'</g>')+'>'+k.p(ring(Q,.94),k.B)+'</g>'+k.p(star(100,42,14),k.B)+k.p(bar(44,160,112,5,4),k.A)+k.p(bar(66,171,68,4,3),k.B); },
  W4:k=>{ const F="M166 56H190L180 112H196L193 130H177L173 152H150L154 130H118L122 112ZM159 112L166 78L143 112Z";
    return '<g'+k.m("a",'<path d="'+F+'" fill="#000" stroke="#000" stroke-width="9"/>')+'>'+k.p("M4 32H31L45 106L67 32H89L98 106L120 32H147L108 152H84L74 92L55 152H31Z",k.A)+'</g>'+k.p(F,k.B,' fill-rule="evenodd"')+k.p(blade([[10,178],[92,158],[194,168]],tp(4.6,1.15,.75)),k.A); },
  NSC:k=>{ const c=[100,98]; let t=""; for(let i=0;i<5;i++){ const a=i*T5; t+=k.p(pg(P2(c,76,a),P2(c,30,a+T5/2),c),k.B)+k.p(pg(P2(c,76,a),c,P2(c,30,a-T5/2)),k.A); }
    const cut=[0,1,2,3,4].map(i=>{ const a=P2(c,40,(i+.5)*T5); return line(c[0],c[1],f(a[0]),f(a[1]),4); }).join("");
    return '<g'+k.m("a",cut)+'>'+t+'</g>'+[0,1,2,3,4].map(i=>k.p(arc(c,82,9,i*T5+.2,(i+1)*T5-.2),k.A)).join(""); },
  ENT:k=>'<g transform="translate(-8 6)">'+k.p("M118 22H176L164 48H112C84 48 70 70 68 87H40C44 48 72 22 118 22Z",k.A)+k.p("M40 97H68C68 122 82 140 108 140H146L134 166H100C62 166 40 138 40 97Z",k.A)+k.p("M80 82H160L149 107H77Q76 94 80 82Z",k.B)+'</g>',
  PRE:k=>{ const c=[100,122]; let r=""; for(let i=1;i<8;i++){ const a=-Math.PI/2+i*Math.PI/8, L=i%2?88:106; r+=k.p(pg(P2(c,64,a-.09),P2(c,L,a),P2(c,64,a+.09)),k.B); }
    return '<g'+k.m("b",'<rect x="0" y="118" width="200" height="80" fill="#000"/>')+'>'+r+'</g><g'+k.m("a",[[70,3],[84,5],[99,7]].map(q=>'<rect x="0" y="'+q[0]+'" width="200" height="'+q[1]+'" fill="#000"/>').join(""))+'>'+k.p("M46 118A54 54 0 0 1 154 118Z",k.A)+'</g>'+k.p(bar(12,126,176,9),k.A)+k.p(blade([[34,150],[90,138],[172,148]],tp(4.4,1.15)),k.A)+k.p(blade([[70,166],[112,156],[150,164]],tp(3,1.15)),k.B); }
};
function mir2(d){ return d.replace(/([MLC])([^A-Za-z]*)/g,(m,c,n)=>c+mir(n.trim())).replace(/([HV])(-?[\d.]+)/g,(m,c,n)=>c==="H"?"H"+f(200-n):m).replace(/Q([^A-Za-z]*)/g,(m,n)=>"Q"+mir(n.trim())); }
const N={ CT:["CHAMPIONS","TROPHY"], ICC:["WORLD CLUB","CHAMPIONSHIP"], JT:["JAPAN","TROPHY"], KINGS:["KING'S","CLUB CUP"], LGP:["PREMIER","DIVISION"], LG1:["FIRST","DIVISION"], LG2:["SECOND","DIVISION"], CONTI:["CONTINENTAL","CUP"], CSC:["CONTINENTAL","SUPER CUP"], W4:["W4","TITLE HOLDERS CUP"], NSC:["NATIONAL","SUPER CUP"], ENT:["ENTERPRISE","CUP"], PRE:["PRE-SEASON","CUP"] };
const V=(k,c)=>"var("+k+","+c+")", COL={ KINGS:["#9a1029","#d01c3c"], CONTI:["#0b5e35","#14894e"], CSC:["#43207f","#6a38bd"], W4:["#123f86","#2068cc"], ENT:["#0a5260","#118699"], PRE:["#c2470f","#ee6c1c"] }, col=id=>COL[id]||["#14235c","#2456b8"];
const ACC={ LG1:["#6b7a96","#93a2bd","#c3cede"], LG2:["#a85c26","#c06f33","#dc9358"], X:["#c0902a","#d9a83c","#e9c15c"] };
const mix=(a,b,t)=>"#"+[1,3,5].map(i=>Math.round(parseInt(a.substr(i,2),16)*(1-t)+parseInt(b.substr(i,2),16)*t).toString(16).padStart(2,"0")).join("");
/** metal … 金属の艶 / なければ単色。暗い地の場所は CSS の --cl-ink と --m0〜4 で銀に替わる */
function build(id,metal,noWord){ const u="@@", C=col(id), acc=ACC[id]||ACC.X; let defs="";
  const gr=(c,k,v)=>{ const t=[mix(c,"#ffffff",.5),mix(c,"#ffffff",.12),mix(c,"#000000",.32),mix(c,"#ffffff",.16),mix(c,"#000000",.5)]; defs+='<linearGradient id="'+u+k+'" gradientUnits="userSpaceOnUse" x1="70" y1="10" x2="112" y2="185">'+[0,.32,.57,.68,1].map((o,i)=>'<stop offset="'+o+'" style="stop-color:'+(v?V("--m"+i,t[i]):t[i])+'"/>').join("")+'</linearGradient>'; return "url(#"+u+k+")"; };
  const ink=V("--cl-ink",C[0]), gold=acc===ACC.X?V("--cl-gold",acc[0]):V("--cl-a"+id,acc[0]);
  const k={ A:metal?gr(C[1],"A",1):ink, B:metal?gr(acc[1],"B"):gold, R:V("--cl-red",metal?gr("#e02742","R"):"#d4152f"), p:(d,c,x)=>'<path d="'+d+'" fill="'+c+'"'+(x||'')+'/>',
    m:(n,q)=>{ defs+='<mask id="'+u+n+'" maskUnits="userSpaceOnUse" x="-10" y="-10" width="220" height="230"><rect x="-10" y="-10" width="220" height="230" fill="#fff"/>'+q+'</mask>'; return ' mask="url(#'+u+n+')"'; }, c:(n,q)=>{ defs+='<clipPath id="'+u+n+'">'+q+'</clipPath>'; return ' clip-path="url(#'+u+n+')"'; } };
  let b=(D[id]||D.LG)(k,id); const n=N[id], F='font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" text-anchor="middle"', ls=n[0].length>10?3:n[0].length>7?5:9;
  if(!noWord)b+='<text x="'+(100+ls/2)+'" y="232" '+F+' font-weight="700" font-size="34" letter-spacing="'+ls+'" fill="'+ink+'">'+n[0]+'</text><text x="'+(n[1].length>14?102:104)+'" y="252" '+F+' font-weight="700" font-size="14" letter-spacing="'+(n[1].length>14?4:8)+'" fill="'+gold+'">'+n[1]+'</text>';
  return 'viewBox="'+(noWord?"0 0 200 200":"-30 0 260 260")+'" aria-hidden="true"><defs>'+defs+'</defs>'+b+'</svg>'; }
const cache={}; let no=0;
return (id,size,metal,noWord)=>{ const c=id+(metal?1:0)+(noWord?1:0); return '<svg class="cup-logo" width="'+size+'" height="'+size+'" '+(cache[c]||(cache[c]=build(id,metal,noWord))).replace(/@@/g,"cl"+(++no)+"_"); };
})();
function cupLogoSvg(id,size,noWord){ const s=size||40; return cupLogoDraw(id,s,s>=TUNING.view.logoMetal,noWord); }
