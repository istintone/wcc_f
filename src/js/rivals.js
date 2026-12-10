/* =========================================================================
   wcc_f — RIVALS(チームコードの非同期対戦。DOM非依存)→docs/49 §49.1
   ・自分のチームを試合に出す形(playerDef。育成・タグ・称号の上乗せ込み)のまま、ビット詰め → base64url のコードにする
   ・カードは番号(RV_IDS の位置)だけ。名前は受けた側のカード表から引く(実名は送らない)
   ・受けた側は、コードから相手チームを組み直し(rvDef)、CPU の監督が操作する。監督の性格は監督の称号から
   ・勝つと1日1回まで、相手の選手の属性のフラグメントを1つ(→docs/48)
   ・サーバは持たない。コードは書き換えられるので、腕試しの場
   ========================================================================= */

const RV_VER=1;
/** コードに使うカードの並び(登録できるのは初めの16人とコレクション)。版の確かめにも使う */
const rvIds=()=>rvIds.v||(rvIds.v=[...new Set(startSquad().concat(POOL))]);
const rvSig=()=>hashStr(rvIds().join(","))&0xffff;
const RV_MAB=()=>Object.keys(TUNING.mab.base);

/* ---- ビット詰め ---- */
function rvW(){ const b=[]; let cur=0, n=0;
  const put=(v,bits)=>{ for(let i=bits-1;i>=0;i--){ cur=(cur<<1)|((v>>>i)&1); n++; if(n===8){ b.push(cur); cur=0; n=0; } } };
  const str=s=>{ const u=new TextEncoder().encode(String(s||"")).slice(0,255); put(u.length,8); for(const x of u)put(x,8); };
  return { put, str, bytes:()=>{ const o=b.slice(); if(n)o.push(cur<<(8-n)); return o; } };
}
function rvR(bytes){ let p=0;
  const get=bits=>{ let v=0; for(let i=0;i<bits;i++){ const by=bytes[p>>3]; if(by==null)throw new Error("short"); v=(v*2)+((by>>(7-(p&7)))&1); p++; } return v; };
  const str=()=>{ const n=get(8), u=new Uint8Array(n); for(let i=0;i<n;i++)u[i]=get(8); return new TextDecoder().decode(u); };
  return { get, str };
}
const rvB64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const rvUnB64=s=>{ s=String(s).trim().replace(/-/g,"+").replace(/_/g,"/"); while(s.length%4)s+="="; return Array.from(atob(s),c=>c.charCodeAt(0)); };

/** 監督の称号(最後の任期の称号 → いま付けている称号) */
const rvTitleOf=S=>{ const last=S.career&&S.career.length?S.career[S.career.length-1].title:null; return last||S.tset||null; };

/** 自分のチームをコードにする */
function rvEncode(S){
  const def=playerDef(S,{ kind:"friendly", opp:null }), ids=rvIds(), w=rvW();
  const all=def.xi.map(s=>s.card).concat(def.bench), slot=id=>{ const i=all.findIndex(c=>c.id===id); return i<0?31:i; };
  w.put(RV_VER,8); w.put(rvSig(),16);
  w.str(def.name); w.str(def.short); w.str(S.mgr?S.mgr.name:""); w.str(S.club&&S.club.emblem?JSON.stringify(S.club.emblem):"");
  w.put(parseInt(String(def.color||"#c8102e").slice(1),16)&0xffffff,24);
  w.put(Math.min(31,(S.mgr&&S.mgr.av)|0),5);
  const ti=TITLES.findIndex(t=>t.id===rvTitleOf(S)); w.put(ti<0?15:ti,4);
  w.put(all.length,5);
  all.forEach((c,i)=>{ const k=ids.indexOf(c.id); w.put(k<0?2047:k,11);
    for(const s of STATS)w.put(Math.max(1,Math.min(STAT_MAX,Math.round(c[s]||1))),5);
    w.put(Math.min(7,c.is|0),3); w.put(Math.min(7,c.ss|0),3);
    if(i<11){ w.put(Math.max(0,Math.min(127,Math.round(def.xi[i].h*100))),7); w.put(Math.max(0,Math.min(127,Math.round(def.xi[i].x))),7); } });   // h は 0〜1、x は 0〜100 の物差し
  const L=(def.links||[]).filter(l=>slot(l[0])<16&&slot(l[1])<16).slice(0,127); w.put(L.length,7);
  for(const l of L){ w.put(slot(l[0]),4); w.put(slot(l[1]),4); w.put(Math.min(3,l[2]),2); }
  const g=def.graph||{}; for(const a of ["O","D","R","C","S","P"])w.put(Math.max(0,Math.min(255,Math.round(g[a]||0))),8);
  for(const a of ["O","D","R","C","S","P"])w.put(g.gold&&g.gold[a]?1:0,1);
  w.put(Math.min(31,Math.round((def.setplay||0)*100)),5);
  w.put(def.kp?slot(def.kp):31,5);
  for(const r of ["cap","pk","fk","ck"])w.put(def.roles&&def.roles[r]?slot(def.roles[r]):31,5);
  const M=RV_MAB(), mk=Object.keys(def.mab||{}).filter(k=>M.includes(k)).slice(0,3); w.put(mk.length,2);
  for(const k of mk){ const K=TUNING.mab.rankK, r=K.reduce((b,v,i)=>Math.abs(v*TUNING.mab.base[k]-def.mab[k])<Math.abs(K[b]*TUNING.mab.base[k]-def.mab[k])?i:b,0); w.put(M.indexOf(k),5); w.put(r,2); }
  w.str(((S.ht&&S.ht.set)||[]).join(","));
  return rvB64(w.bytes());
}
/** コードを読む。読めないときは { err } */
function rvDecode(code){
  try{
    const s=String(code||"").replace(/^.*[#&?]rival=/,"").trim(); if(!s)return { err:"empty" };
    const r=rvR(rvUnB64(s)), ids=rvIds();
    if(r.get(8)!==RV_VER)return { err:"ver" };
    if(r.get(16)!==rvSig())return { err:"ver" };
    const R={ name:r.str(), short:r.str(), mgr:r.str() }, emb=r.str(); R.emblem=emb?JSON.parse(emb):null;
    R.color="#"+r.get(24).toString(16).padStart(6,"0"); R.av=r.get(5); const ti=r.get(4); R.title=TITLES[ti]?TITLES[ti].id:null;
    const n=r.get(5); R.pl=[];
    for(let i=0;i<n;i++){ const k=r.get(11), id=ids[k]; if(!id||!CARDS[id])return { err:"card" };
      const p={ id, st:{} }; for(const s of STATS)p.st[s]=r.get(5); p.is=r.get(3); p.ss=r.get(3);
      if(i<11){ p.h=r.get(7)/100; p.x=r.get(7); } R.pl.push(p); }
    const ln=r.get(7); R.links=[]; for(let i=0;i<ln;i++){ const a=r.get(4), b=r.get(4), lv=r.get(2); if(R.pl[a]&&R.pl[b])R.links.push([R.pl[a].id,R.pl[b].id,lv]); }
    R.graph={ gold:{} }; for(const a of ["O","D","R","C","S","P"])R.graph[a]=r.get(8); for(const a of ["O","D","R","C","S","P"])if(r.get(1))R.graph.gold[a]=true;
    R.setplay=r.get(5)/100;
    const sl=x=>x<R.pl.length?R.pl[x].id:null; R.kp=sl(r.get(5)); R.roles={}; for(const k of ["cap","pk","fk","ck"])R.roles[k]=sl(r.get(5));
    const M=RV_MAB(), mn=r.get(2); R.mab={}; for(let i=0;i<mn;i++){ const k=M[r.get(5)], rk=r.get(2); if(k)R.mab[k]=TUNING.mab.base[k]*TUNING.mab.rankK[rk]; }
    R.ht=r.str().split(",").filter(Boolean);
    R.code=s;
    return R;
  }catch(e){ return { err:"bad" }; }
}
/** 相手の監督の性格(称号から。→docs/13) */
const rvPers=R=>(TUNING.rivals.pers[R.title]||"steady");
/** 読んだコードから相手チームを組み直す(CPU が操作する) */
function rvDef(R){
  const G0=TUNING.grow, mot=G0.mot.start;
  const card=p=>Object.assign({},CARDS[p.id],p.st,{ cond:G0.mot.mul[mot], gs:p.is, gm:mot, buffK:1+G0.sp.buff*p.ss, injK:1, ss:p.ss, is:p.is, fat0:0 });
  return { id:"rv", name:R.name, short:R.short, color:R.color, cpu:true, kp:R.kp, links:R.links, graph:R.graph, setplay:R.setplay, rareOpp:false,
    pers:rvPers(R), roles:R.roles, mab:R.mab, htc:R.ht.length?R.ht:null,
    xi:R.pl.slice(0,11).map(p=>({ card:card(p), h:p.h, x:p.x })), bench:R.pl.slice(11).map(card) };
}
/** 相手の OVR(自分と同じ物差し: 先発11人の6能力の合計の平均 + 成長グラフ) */
const rvOvr=R=>R.pl.slice(0,11).reduce((s,p)=>s+STATS.reduce((a,k)=>a+p.st[k],0),0)/11+graphOvr(R.graph);
/** 相手ごとの戦績の見分け */
const rvKey=R=>hashStr(R.name+"|"+R.short+"|"+R.mgr).toString(36);
const rvOf=S=>S.rv||(S.rv={ rec:{}, day:"" });
/** 試合の結果を残す。勝ったら1日1回まで、相手の選手の属性のフラグメントを1つ。day … "YYYY-MM-DD"(端末の日付) */
function rvResult(S,R,hg,ag,pso,day){
  const Z=rvOf(S), k=rvKey(R), x=Z.rec[k]||(Z.rec[k]={ name:R.name, short:R.short, mgr:R.mgr, color:R.color, w:0, d:0, l:0 });
  const win=hg>ag||(hg===ag&&pso&&pso[0]>pso[1]), lose=hg<ag||(hg===ag&&pso&&pso[0]<pso[1]);
  if(win)x.w++; else if(lose)x.l++; else x.d++;
  x.last=day; x.name=R.name; x.short=R.short; x.color=R.color;
  let frag=null;
  if(win&&Z.day!==day){ Z.day=day;
    const rng=mulberry32((S.seed^hashStr("rv:"+day+":"+k))>>>0), p=R.pl[Math.floor(rng()*R.pl.length)];
    frag=fragGrant(S,p.id,rng); }
  return { win, lose, frag };
}

/* ---- 歴代の自分(→docs/59 §59.5)。任期の終わりに残したチームに挑む。フラグメントは出ず、初めて勝った任期に「超えた」印 ---- */
/** 挑める歴代 [{ term, R, rec }] */
function pastSelves(S){
  const P=rvOf(S).past||{};
  return (S.career||[]).filter(c=>c.rv&&c.rv.pl&&c.rv.pl.length>=11).map(c=>({ term:c.term, c, R:Object.assign({},c.rv,{ name:"TERM "+c.term+" "+c.rv.name, past:c.term }), rec:P[c.term]||null }));
}
/** 歴代の自分との結果を残す */
function pastResult(S,term,hg,ag,pso){
  const Z=rvOf(S), P=Z.past||(Z.past={}), x=P[term]||(P[term]={ w:0, d:0, l:0, beat:false });
  const win=hg>ag||(hg===ag&&pso&&pso[0]>pso[1]), lose=hg<ag||(hg===ag&&pso&&pso[0]<pso[1]);
  if(win)x.w++; else if(lose)x.l++; else x.d++;
  const first=win&&!x.beat; if(win)x.beat=true;
  return { win, lose, first };
}
