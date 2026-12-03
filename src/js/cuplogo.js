/**
 * 大会のロゴ(オリジナル。→docs/45 §45.18)。縁取りの枠は使わず、平らな色の面と線を重ねて奥行きを出す。
 * 層: ずらした淡い面(奥)→ 主な面(穏やかなグラデーション)→ 白い細い線の抜き → 差し色 → 文字(下に細い線と色の帯)
 * 拡大しても縮小しても成り立つ SVG。cupLogoSvg(id, size, noWord) … noWord で文字なし(小さく置くとき)
 */
const CUP_INK="#14214d";
function cupLogoSvg(id,size,noWord){
  const sz=size||40, N=CUP_INK, u="cl"+id+Math.random().toString(36).slice(2,7);
  // 絵で差し替えた大会(tools/gen_cup_art.py → art-cups.js)。文字は絵に入っているので noWord でもそのまま
  const A=typeof CUP_ART!=="undefined"&&CUP_ART[id];
  if(A){ const w=100*A.w/A.h; return '<svg class="cup-logo" width="'+sz+'" height="'+sz+'" viewBox="0 0 100 100" aria-hidden="true"><image href="'+A.src+'" x="'+((100-w)/2).toFixed(1)+'" y="0" width="'+w.toFixed(1)+'" height="100"/></svg>'; }
  const gd=[], g=(a,b,ang)=>{ const k=u+gd.length; gd.push('<linearGradient id="'+k+'" x1="0" y1="0" x2="'+(ang==="h"?1:0.35)+'" y2="'+(ang==="h"?0:1)+'"><stop offset="0" stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>'); return 'url(#'+k+')'; };
  const GOLD=()=>g("#f3d98a","#b8862a"), NAVY=()=>g("#2a3c7a","#0f1838");
  const star=(x,y,r,f,rot)=>{ let p=""; for(let i=0;i<10;i++){ const a=-Math.PI/2+(rot||0)+i*Math.PI/5, rr=i%2?r*0.42:r; p+=(i?"L":"M")+(x+Math.cos(a)*rr).toFixed(1)+" "+(y+Math.sin(a)*rr).toFixed(1); } return '<path d="'+p+'Z" fill="'+f+'"/>'; };
  const speed=(x1,y0,n,gap,h,col,len)=>{ let s=""; for(let i=0;i<n;i++){ const y=y0+i*gap, w=len*(1-i/n*0.6); s+='<path d="M'+(x1-w-i*1.6).toFixed(1)+' '+y+' H'+(x1-i*1.6).toFixed(1)+' l-1.2 '+h+' H'+(x1-w-i*1.6-1.2).toFixed(1)+' Z" fill="'+col+'"/>'; } return s; };
  // 文字は長い名前ほど縮めて幅に収める
  const W=(t,col,accent,y)=>noWord?'':'<text x="50" y="'+(y||90)+'" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="900" font-size="'+Math.min(12,86/(t.length*0.66)).toFixed(1)+'" letter-spacing="'+(t.length>9?0.6:1.2)+'" fill="'+col+'">'+t+'</text>'+
    '<rect x="22" y="'+((y||90)+3)+'" width="56" height="1.4" fill="'+col+'"/><rect x="22" y="'+((y||90)+3)+'" width="16" height="1.4" fill="'+accent+'"/>';
  const off=(d,col)=>'<g transform="translate(3 3)"><path d="'+d+'" fill="'+col+'"/></g>';
  let b="";
  switch(id){
    case "PRE": { const sun="M16 64 A34 34 0 0 1 84 64 Z";
      b=off(sun,"#fde2bd")+'<path d="'+sun+'" fill="'+g("#ffc25a","#e8670f")+'"/><path d="M28 64 A22 22 0 0 1 72 64 Z" fill="'+g("#ffe7a8","#ffb03a")+'"/>'+
        [44,51,57].map((y,i)=>'<rect x="10" y="'+y+'" width="80" height="'+(1.6+i*0.9)+'" fill="#fff"/>').join("")+
        '<path d="M6 64 H94 L91 71 H9 Z" fill="'+NAVY()+'"/><rect x="9" y="73" width="82" height="1.4" fill="#e8670f"/>'+W("PRE-SEASON",N,"#e8670f",88); break; }
    case "ENT": { const bars=[["M24 16 H82 L76 32 H18 Z","#16b2bc","#0b7f88"],["M19 39 H70 L64 55 H13 Z","#2a3c7a","#0f1838"],["M14 62 H86 L80 78 H8 Z","#16b2bc","#0b7f88"]];
      b=bars.map(x=>off(x[0],"#cfeef0")).join("")+bars.map(x=>'<path d="'+x[0]+'" fill="'+g(x[1],x[2])+'"/>').join("")+
        '<path d="M26 16 L12 78" stroke="#fff" stroke-width="3.2"/><path d="M72 20 H78" stroke="#fff" stroke-width="1.6" opacity=".8"/>'+W("ENTERPRISE",N,"#16b2bc",93); break; }
    case "KINGS": { const cr="M12 68 L20 26 L36 46 L50 16 L64 46 L80 26 L88 68 Z";
      b=off(cr,"#f6cdd3")+'<path d="'+cr+'" fill="'+g("#e8344f","#8c0920")+'"/><path d="M22 68 L27 40 L39 54 L50 32 L61 54 L73 40 L78 68 Z" fill="'+g("#ff6a7e","#d0102f")+'"/>'+
        '<path d="M50 32 L50 68" stroke="#fff" stroke-width="1.4" opacity=".7"/>'+[[20,24],[50,13],[80,24]].map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4.4" fill="'+GOLD()+'"/>').join("")+
        '<path d="M12 71 H88 L85 80 H15 Z" fill="'+GOLD()+'"/><rect x="18" y="74.5" width="64" height="1.2" fill="#fff" opacity=".8"/>'; break; }
    case "NSC":
      b=speed(58,30,5,7.5,4.2,"#b9c9ee",44)+speed(56,28,5,7.5,4.2,g("#4a74d6","#1d3f9a","h"),44)+star(68,44,27,"#d6dff3",0)+star(66,42,27,NAVY())+star(66,42,16,GOLD())+
        '<path d="M66 26 L66 42 L80 38" fill="none" stroke="#fff" stroke-width="1.2" opacity=".7"/>'+W("SUPER CUP",N,"#2b56b5",90); break;
    case "W4":
      b='<path d="M4 18 H20 L28 56 L36 18 H50 L58 56 L66 18 H82 L68 76 H52 L43 42 L34 76 H18 Z" fill="'+g("#e2edfb","#b6cdef")+'"/>'+
        '<text x="61" y="79" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="900" font-size="74" fill="#d3e3f8">4</text>'+
        '<text x="58" y="76" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="900" font-size="74" fill="'+g("#3a8ae6","#123f86")+'">4</text>'+
        '<path d="M40 58 L76 58" stroke="#fff" stroke-width="1.6" opacity=".85"/><path d="M8 84 H92 L90 89 H6 Z" fill="'+NAVY()+'"/><rect x="8" y="84" width="22" height="5" fill="#3a8ae6"/>'; break;
    case "CONTI":
      b='<path d="M8 70 A42 42 0 0 1 92 70" fill="none" stroke="#c9ecd6" stroke-width="13" transform="translate(2 2)"/>'+
        '<path d="M8 70 A42 42 0 0 1 92 70" fill="none" stroke="'+g("#33c070","#11703d","h")+'" stroke-width="13"/><path d="M21 70 A29 29 0 0 1 79 70" fill="none" stroke="'+NAVY()+'" stroke-width="10"/>'+
        '<path d="M33 70 A17 17 0 0 1 67 70" fill="none" stroke="'+g("#7ee0a4","#2fa862","h")+'" stroke-width="8"/><path d="M8 70 A42 42 0 0 1 92 70" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/>'+
        star(50,63,8,GOLD())+'<rect x="6" y="72" width="88" height="2" fill="'+N+'"/>'+W("CONTINENTAL",N,"#1f9a55",88); break;
    case "CSC":
      b='<circle cx="40" cy="48" r="25" fill="none" stroke="#e3d3f5" stroke-width="10"/><circle cx="37" cy="45" r="25" fill="none" stroke="'+g("#a56ae6","#5a2a8c")+'" stroke-width="10"/>'+
        '<circle cx="63" cy="45" r="25" fill="none" stroke="'+NAVY()+'" stroke-width="10"/><path d="M47.5 22.5 A25 25 0 0 1 52 66" fill="none" stroke="'+g("#a56ae6","#5a2a8c")+'" stroke-width="10"/>'+
        '<circle cx="37" cy="45" r="25" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>'+star(37,45,9,GOLD())+star(63,45,9,GOLD())+W("SUPER CUP",N,"#7b3fc4",90); break;
    case "CT": { const cup="M28 12 H72 V34 C72 54 61 62 50 64 C39 62 28 54 28 34 Z";
      b=off(cup,"#e6e9f2")+'<path d="'+cup+'" fill="'+NAVY()+'"/><path d="M35 12 H65 V32 C65 48 57 55 50 57 C43 55 35 48 35 32 Z" fill="'+GOLD()+'"/>'+
        '<path d="M41 16 V32 C41 42 45 48 49 50" fill="none" stroke="#fff" stroke-width="2" opacity=".75"/>'+
        '<path d="M28 18 C10 18 10 46 33 48 M72 18 C90 18 90 46 67 48" fill="none" stroke="'+N+'" stroke-width="5.5"/><path d="M43 64 H57 V71 H67 V79 H33 V71 H43 Z" fill="'+NAVY()+'"/><rect x="36" y="74" width="28" height="1.4" fill="'+GOLD()+'"/>'+W("CHAMPIONS",N,"#c9971f",93); break; }
    case "JT":
      b='<circle cx="52" cy="45" r="34" fill="#fbd3d9"/><circle cx="50" cy="43" r="34" fill="'+g("#ff4a63","#a80c25")+'"/><path d="M16 62 L42 26 L52 41 L60 30 L84 62 Z" fill="#fff"/>'+
        '<path d="M42 26 L46 40 L52 41" fill="none" stroke="#f2c6cd" stroke-width="2"/>'+[51,57].map(y=>'<rect x="12" y="'+y+'" width="76" height="2.2" fill="#d0102f"/>').join("")+
        '<circle cx="50" cy="43" r="34" fill="none" stroke="#fff" stroke-width="1" opacity=".6"/>'+W("JAPAN","#a80c25",N,93); break;
    case "ICC":
      b='<circle cx="52" cy="47" r="31" fill="#d9deec"/><circle cx="50" cy="45" r="31" fill="'+NAVY()+'"/>'+
        '<path d="M28 34 Q50 26 72 34 M24 47 H76 M28 58 Q50 66 72 58 M50 14 Q34 45 50 76 M50 14 Q66 45 50 76" fill="none" stroke="#fff" stroke-width="1" opacity=".35"/>'+
        '<ellipse cx="50" cy="45" rx="45" ry="13" fill="none" stroke="'+GOLD()+'" stroke-width="5" transform="rotate(-20 50 45)"/><ellipse cx="50" cy="45" rx="45" ry="13" fill="none" stroke="#f3d98a" stroke-width="1.6" transform="rotate(24 50 45)"/>'+
        star(50,45,11,"#fff")+W("WORLD CLUB",N,"#c9971f",93); break;
    default: {
      const t=id==="LGP"?"P":id==="LG1"?"1":"2", c=id==="LGP"?["#f3d98a","#b8862a"]:id==="LG1"?["#5fd36a","#1d7a26"]:["#ffa04a","#d9500f"], w=id==="LGP"?"PREMIER":id==="LG1"?"1ST DIV":"2ND DIV";
      const L="M40 14 H59 L49 60 H80 L76 78 H25 Z";
      b=speed(38,18,7,7,3.4,"#c5cbe0",34)+speed(36,16,7,7,3.4,NAVY(),34)+off(L,"#d8dceb")+'<path d="'+L+'" fill="'+NAVY()+'"/>'+
        '<path d="M45 14 H57 L47 60 H62 L60 70 H33 Z" fill="'+g(c[0],c[1])+'"/><path d="M47 18 L39 56" stroke="#fff" stroke-width="1.4" opacity=".75"/>'+
        '<text x="79" y="63" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="900" font-size="44" fill="#fff" stroke="#fff" stroke-width="5">'+t+'</text>'+
        '<text x="79" y="63" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-style="italic" font-weight="900" font-size="44" fill="'+g(c[0],c[1])+'">'+t+'</text>'+W(w,N,c[1],93);
    }
  }
  return '<svg class="cup-logo" width="'+sz+'" height="'+sz+'" viewBox="0 0 100 100" aria-hidden="true"><defs>'+gd.join("")+'</defs>'+b+'</svg>';
}
