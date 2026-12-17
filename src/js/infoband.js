/* =========================================================================
   INFO の帯(→docs/68)。試合の LIVE(#ticker)と同じ位置・高さ・3行で、SQUAD と準備の4段のディスプレイのいちばん下に置く。
   変えたことは、描き直すたびに前の状態(ibSnap)と比べて自分で見つける。変える側の処理からは呼ばなくてよい。
   CL.ib … { S, snap, L:[{ k, from, h }], q:待ちの行, hold:秘書が待つ時刻, off:引っ込めた秘書の言葉 }
   ========================================================================= */
const IB_ROLE={ kp:["KP","kp"], cap:["CAPTAIN","kp"], pk:["PK",""], fk:["FK",""], ck:["CK",""] };
const ibSt=()=>{ const S=CL.S; if(!CL.ib||CL.ib.S!==S)CL.ib={ S, snap:null, L:[], q:[], hold:0, off:null }; return CL.ib; };
/** 比べる相手になる今の状態。試合をまたいだら比べない(n) */
function ibSnap(S){
  const pos={}; S.sq.slice(0,11).forEach((id,i)=>{ const l=(S.layout||{})[id]; pos[id]=i===0?"GK":l?posAt(l[0],l[1]):""; });
  const R=S.roles||{};
  return { n:S.term+":"+S.played, form:S.form, sq:S.sq.slice(), pos, kp:S.kp||null, cap:R.cap||null, pk:R.pk||null, fk:R.fk||null, ck:R.ck||null,
    tset:S.tset||null, mab:S.mab.set.slice(), ht:S.ht.set.slice(), frag:(S.fragSet||[]).slice(), ovr:teamOvr(S) };
}
const ibChip=(t,c)=>'<em'+(c?' class="'+c+'"':'')+'>'+t+'</em>';
/** 前の状態 a から今 b への変わり目を行にする。k が同じ行が続いたら書き換える */
function ibDiff(a,b){
  const out=[], nm=id=>CARDS[id]?nameOf(CARDS[id]):"", ar='<u>→</u>', add=(k,c,h,x)=>out.push(Object.assign({ k, c, h },x));
  const xa=a.sq.slice(0,11), xb=b.sq.slice(0,11), inn=xb.filter(id=>!xa.includes(id)), outs=xa.filter(id=>!xb.includes(id));
  const pn=(s,id)=>(s.pos[id]?'<small>'+s.pos[id]+'</small>':'')+nm(id);
  const inOut=()=>inn.length===1?'<small>IN</small>'+nm(inn[0])+'<small class="ot">OUT</small>'+nm(outs[0]):'<small>IN</small>'+nm(inn[0])+' ほか'+(inn.length-1)+'人';
  if(a.form!==b.form){ if(inn.length)add("order","ORDER",inOut());
    add("form","FORMATION",formName(b.form),{ from:a.form, to:b.form }); }
  else{
    const ch=a.sq.map((id,i)=>i).filter(i=>a.sq[i]!==b.sq[i]);
    if(ch.length===1)add("reg","ORDER",nm(a.sq[ch[0]])+ar+nm(b.sq[ch[0]]));                                   // 登録の入れ替え
    else if(ch.length===2){ const p=a.sq[ch[0]], q=a.sq[ch[1]]; add("sw:"+[p,q].sort().join(),"ORDER",inn.length===1?inOut():pn(b,p)+'<u>⇄</u>'+pn(b,q)); }
    else if(ch.length)add("order","ORDER",inn.length?inOut():'配置を'+ch.length+'人 変更');
    else{ const mv=xb.filter(id=>a.pos[id]!==b.pos[id]); if(mv.length)add("mv:"+mv[0],"ORDER",nm(mv[0])+' <small>'+a.pos[mv[0]]+'</small>'+ar+'<small>'+b.pos[mv[0]]+'</small>'+(mv.length>1?' ほか'+(mv.length-1)+'人':'')); }
  }
  for(const k in IB_ROLE)if(a[k]!==b[k])add(k,IB_ROLE[k][0],b[k]?nm(b[k]):k==="cap"||k==="kp"?"未任命":"自動",{ cc:IB_ROLE[k][1] });
  if(a.tset!==b.tset)add("ttl","TITLE",b.tset?titleOf(b.tset).name:"—",{ cc:"gd" });
  const set=(k,lb,f)=>{ const i=b[k].filter(x=>!a[k].includes(x)), o=a[k].filter(x=>!b[k].includes(x)); if(!i.length&&!o.length)return;
    add(k+":"+(i[0]||o[0]),lb,i.length&&o.length?f(o[0])+ar+f(i[0]):i.length?f(i[0])+" をセット":f(o[0])+" を外した"); };
  set("mab","STYLE",x=>(MAB.find(z=>z.id===x)||{}).name||x); set("ht","HALF-TIME",x=>(htOf(x)||{}).name||x); set("frag","RECRUIT",x=>fragLabel(x));
  return out;
}
/** 行を足す。同じ項目が続いたら最後の行を書き換える(OVR の差は最初から) */
function ibAdd(B,r,base){
  const p=B.L[B.L.length-1], same=p&&p.k===r.k&&r.k!=="msg"&&!p.old;
  if(same){ if(p.base!=null&&base!=null)base=p.base; B.L.pop(); }
  r.base=base; r.id=(B.no=(B.no||0)+1); B.L.push(r); if(B.L.length>3)B.L.splice(0,B.L.length-3);
}
function ibRowHtml(r,now){
  const d=r.base!=null?Math.round((r.ovr-r.base)*10)/10:0;
  const body=r.from?(r.from===r.to?formName(r.to)+" に戻した":formName(r.from)+'<u>→</u><b>'+formName(r.to)+'</b>'):r.h;
  return '<p class="'+(now?'nw':'')+(r.ln?' ln':'')+'">'+(r.c?ibChip(r.c,r.cc||(r.k==="form"?"rd":"")):'')+'<span>'+body+'</span>'+(d?'<s'+(d<0?' class="dn"':'')+'>OVR '+(d>0?'+':'−')+Math.abs(d).toFixed(1)+'</s>':'')+'</p>';
}
/** 帯を出す画面か(マッチアップと試合のあとには出さない) */
const ibHost=()=>{ const d=document.querySelector("#club .cabm.cpaper .cab-disp"); return d&&!CL.am&&!d.querySelector(":scope>.mq-v")?d:null; };
/** 帯がいま見えているか(上に何かかぶさっていれば false。そのときの知らせは画面の横から) */
const ibLive=()=>!!document.querySelector("#club.on .cabm:not(.rep-open) .cab-info")&&!document.querySelector("#club .kmodal")&&!CL.am;
/** 描き直したあと(showClub から): 変わったことを行にして、帯を付ける */
function ibMount(){
  const S=CL.S, host=ibHost(); if(!S||!S.g||S.termOver||!host)return;
  const B=ibSt(), now=ibSnap(S); let a=B.snap; const had=B.L.length?B.L[B.L.length-1].id:0;
  // 布陣を続けて変えているあいだは、最初の布陣からの変わり目にまとめる(行を増やさない)
  const l=B.L[B.L.length-1]; let back="";
  if(a&&a.n===now.n&&a.form!==now.form&&l&&l.k==="form"&&l.a0){ a=l.a0; B.L.pop(); if(B.L.length&&B.L[B.L.length-1].gr===l.id)B.L.pop(); if(a.form===now.form)back=now.form; }
  if(a&&a.n===now.n){ const D=ibDiff(a,now); if(back)D.push({ k:"form", c:"FORMATION", from:back, to:back }); const dO=Math.abs(now.ovr-a.ovr)>=0.05;
    const fi=D.findIndex(r=>r.k==="form"), oi=D.findIndex(r=>r.c==="ORDER"), src=fi>=0?fi:oi>=0?oi:D.length-1;   // OVR の差は原因の行(布陣 → 入れ替え → そのほか)に付ける
    D.forEach((r,i)=>{ r.ovr=now.ovr; ibAdd(B,r,i===src&&(dO||r.k==="form")?a.ovr:null); if(r.k==="form"){ r.a0=a; const q=B.L[B.L.length-2]; if(q&&i>0&&D[i-1]===q&&q.k==="order")q.gr=r.id; } });
    if(D.length){ const w=cabSayOf(); if(w&&B.seen===w.k)B.off=w.k; } }       // 操作の知らせが入ったら、秘書は引っ込む
  else if(a)B.L.forEach(r=>{ r.old=true; });
  B.snap=now;
  host.insertAdjacentHTML("beforeend",'<div class="cab-info" data-act="ibtap" aria-live="polite"></div>');
  ibPaint(B.L.length&&B.L[B.L.length-1].id!==had);
}
/** 帯の中身。秘書に話すことがあれば言葉と、右の端に顔。無ければ直近の3行 */
let ibT=0;
function ibPaint(fresh){
  const el=document.querySelector("#club .cab-info"); if(!el)return; clearTimeout(ibT);
  const S=CL.S, B=ibSt(), t=Date.now(), w=cabSayOf(), say=w&&B.off!==w.k;
  { const tp=tpInfo(); if(tp){ el.dataset.k=""; el.className="cab-info tp-i"; el.innerHTML='<i>INFO</i><div><p>'+tp+'</p></div>'; return; } }   // チームスタイルを選んでいる間は、その説明
  if(B.q.length||(say&&t<B.hold))ibT=setTimeout(()=>{ if(B.q.length)ibNext(B); else ibPaint(true); },B.q.length?TUNING.view.ib.step:B.hold-t+20);
  if(say&&t>=B.hold&&!B.q.length){
    const on=el.dataset.k===w.k; el.dataset.k=w.k; el.className="cab-info say"+(on||B.seen===w.k?"":" in"); B.seen=w.k;
    el.innerHTML='<i>INFO</i><div><small>'+secOf(S).name+'</small><p>'+w.t.replace(/[^。]+。?/g,"<span>$&</span>")+'</p></div>'+secAv(S);   // 文の切れ目で折る
    const d=el.querySelector("div"), p=el.querySelector("p"); if(p.offsetHeight+el.querySelector("small").offsetHeight>d.clientHeight+1)el.classList.add("lg"); return; }   // 2行に入らなければ名前を省いて3行
  el.dataset.k=""; el.className="cab-info"+(fresh?" in":"");
  const L=B.L.length?B.L:[{ k:"now", c:"FORMATION", h:formName(S.form)+'<s>OVR '+teamOvr(S).toFixed(1)+'</s>', old:true }];
  el.innerHTML='<i>INFO</i><div>'+L.map((r,i)=>ibRowHtml(r,i===L.length-1&&!r.old)).join("")+'</div>';
}
/** 知らせを流す(★UP・覚醒・タグ・練習の結果など)。3行より多ければ1行ずつ送る。そのあいだ秘書は待つ */
function ibPush(rows){
  const B=ibSt(), V=TUNING.view.ib; if(!rows.length)return;
  rows.forEach(r=>{ r.k=r.k||"msg"; });
  const n=Math.min(3,rows.length); rows.slice(0,n).forEach(r=>ibAdd(B,r,null)); B.q=B.q.concat(rows.slice(n));
  B.hold=Date.now()+V.hold+B.q.length*V.step; ibPaint(true);
}
function ibNext(B){ ibAdd(B,B.q.shift(),null); ibPaint(true); }
/** 帯を押す: 秘書の言葉を引っ込めて、直近の知らせを見せる */
function ibTap(){ const w=cabSayOf(), B=ibSt(); if(w&&B.off!==w.k&&Date.now()>=B.hold){ B.off=w.k; ibPaint(true); } }
