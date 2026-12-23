/* =========================================================================
   任期の終わり(→docs/65 §65.29): クラブ新聞の最終号と、次の契約書。契約書に署名すると次の任期が始まる
   ========================================================================= */
const TE_PEN='<svg viewBox="0 0 24 24"><path d="M4 20l1.200-5L16 4.200a2 2 0 0 1 2.800 0l1 1a2 2 0 0 1 0 2.800L9 18.800z" fill="#fff"/><path d="M14 6.200l3.800 3.800" stroke="#d0102f" stroke-width="1.500"/></svg>';
/** 指令の大会。前のセーブの記録は文しか無いので、文から読む */
const teComp=m=>m.comp||Object.keys(COMPS).find(k=>m.text.indexOf(COMPS[k].name)===0)||"LG";
/** 集合写真: 後ろに6人、前に監督と、絆の深い2人 */
function tePhoto(S,e){
  const T=myTeam(S), im=(id,k)=>{ const c=CARDS[id], s=c&&(artSrc(c,k)||artSrc(c,"play")); return s?'<img src="'+s+'" alt="">':''; };
  const all=e.follow.concat(S.sq||[]).filter((id,i,a)=>CARDS[id]&&a.indexOf(id)===i), fr=all.slice(0,2), bk=all.slice(2,8), m=S.mgr?mgrArt(S.mgr.av,"full"):null;
  return '<div class="te-ph" style="--cm:'+((S.club&&S.club.color)||T.color||"#555")+'"><span class="wm">'+emblemSvg(T,200)+'</span><div class="bk">'+bk.map(id=>im(id,"stand")).join("")+'</div><div class="fr">'+
    (fr[1]?im(fr[1],"goal"):'')+(m?'<img class="m" src="'+m+'" alt="">':'')+(fr[0]?im(fr[0],"goal"):'')+'</div></div>';
}
/** 新聞の最終号 */
function teNews(S,e){
  const x=e.facts, t=titleOf(e.title), n={}, short=S.club?S.club.short:myTeam(S).short;
  S.titles.filter(z=>z.term===e.term).forEach(z=>{ const k=trophyKey(z); n[k]=(n[k]||0)+1; });
  const cups=TROPHY_ORDER.filter(k=>n[k]), len=[...t.name].length, cell=(v,l)=>'<span><b>'+v+'</b>'+l+'</span>';
  return '<section class="te-p te-news"><header><em>'+short+' SPORT</em><small>第'+e.term+'任期 最終号</small></header>'+
    '<h2 class="'+(len>5?'s':len>3?'m':'')+'">'+(x.titles?'<small>'+x.titles+'冠</small>':'')+'<span>'+t.name+'</span></h2>'+
    '<div class="te-cols">'+tePhoto(S,e)+'<div class="te-sd">'+cell(x.w,"勝")+cell(x.d,"分")+cell(x.l,"敗")+cell(Math.round(x.money),"億")+'</div></div>'+
    (cups.length?'<span class="te-cups'+(cups.length>6?' s':'')+'">'+cups.map(k=>'<i>'+trophyIconSvg(k,true)+(n[k]>1?'<b>×'+n[k]+'</b>':'')+'</i>').join("")+'</span>':'')+
    '<div class="te-st">'+cell(x.awake,"覚醒")+cell(x.gold,"黄金線")+cell(x.kpCh,"KP変更")+cell(x.used,"先発した人")+'</div>'+(handTermText(S)?'<p class="te-hd">'+handTermText(S)+'</p>':'')+'</section>';
}
/** 次の契約書 */
function teContract(S,e){
  const pc=v=>{ const n=Math.round(v); return (n>0?'+':n<0?'−':'±')+Math.abs(n)+'%'; }, up=e.pay0!=null?e.salary/e.pay0-1:null, f0=e.pay0!=null?facLevel(e.pay0):e.fac;
  const pay='<div class="te-pay">'+(up!=null?'<s>'+payTxt(e.pay0)+'</s><svg viewBox="0 0 40 20"><path d="M2 10h30M24 3l9 7-9 7"/></svg>':'')+'<b>'+payTxt(e.salary)+'<small>億</small></b>'+
    (up!=null?'<em class="'+(Math.round(up*100)>0?'up':Math.round(up*100)<0?'dn':'')+'">'+pc(up*100)+'</em>':'')+'<span><small>監督ランク</small><b>'+(f0!==e.fac?f0+'<i>→</i>':'')+e.fac+'</b></span></div>';
  // 評価: 称号・勝率・優勝を1本に積み、オーナーの求めた線を引く
  let ev=""; if(e.parts&&e.ev!=null){ const P=[["title","称号"],["win","勝率"],["cup","優勝"]].map(([k,l])=>[k,l,Math.max(0,Math.round(e.parts[k]*100))]);
    const sum=P.reduce((a,p)=>a+p[2],0), req=Math.round(e.req*100), max=Math.max(sum,req,1)*1.15;
    ev='<div class="te-ev"><div class="b">'+P.map(p=>'<i class="'+p[0]+'" style="width:'+(p[2]/max*100).toFixed(1)+'%"></i>').join("")+'<u style="left:'+(req/max*100).toFixed(1)+'%"></u></div><div class="k">'+
      P.map(p=>'<span><i class="'+p[0]+'"></i>'+p[1]+' <b>'+p[2]+'</b></span>').join("")+'<em>求め <b>'+req+'</b></em></div></div>'; }
  // 賞金の目標と、決着した指令。途中で終わった指令は年俸に響かないので出さない
  const own=(e.exp?['<span class="'+(e.exp.ok?'ok':'ng')+'"><b class="j">賞金</b><em>'+e.exp.prize+' / '+e.exp.target+'億</em><i>'+(e.misK?pc(e.misK*100):'—')+'</i></span>']:[])
    .concat((e.mis||[]).filter(m=>m.ok!==null).map(m=>{ const c=teComp(m), q=c==="LG"&&/(\d+)位/.exec(m.text); return '<span class="'+(m.ok?'ok':'ng')+'"><q>'+compLogo(c,30,true)+'</q><b>'+TROPHY_SHORT[c]+(q?' '+q[1]+'位':'')+'</b><i>'+pc(m.v)+'</i></span>'; }));
  const fol=e.follow.filter(id=>CARDS[id]).map((id,i)=>{ const g=S.g.pl[id], s=artSrc(CARDS[id],"stand"); return '<span class="r'+i%3+'"><q>'+(s?'<img src="'+s+'" alt="">':'')+'</q><b>'+nameOf(CARDS[id])+'</b>'+(g?'<small>'+stars(g.is)+'</small><small class="s2">'+stars(g.ss)+'</small>':'')+'</span>'; }).join("");
  return '<section class="te-p te-con">'+dkHead("CONTRACT")+pay+ev+(own.length?'<div class="te-own">'+own.join("")+'</div>':'')+
    (fol?'<b class="te-lb">WITH YOU</b><div class="te-fol">'+fol+'</div>':'')+
    '<button class="te-sign" data-act="term" aria-label="署名して第'+(e.term+1)+'任期へ"><small>TERM '+(e.term+1)+'</small><i class="ln">×</i>'+teSignSvg(S)+'<i class="pn">'+TE_PEN+'</i></button></section>';
}
/** 監督の名前から決まる筆跡 */
function teSignSvg(S,who){   // who … 監督の代わりに筆跡を決める名前(クラブの署名。→docs/74)
  const nm=who!=null?who:(S&&S.mgr?S.mgr.name:""), r=mulberry32(hashStr("sign:"+nm)>>>0), n=Math.max(4,Math.min(7,[...nm].length+2)); let x=14, d="M"+x+" 30";
  for(let i=0;i<n;i++){ const w=13+r()*11, h=i===0?27:8+r()*16, y=26+r()*6; d+=" C"+(x+w*0.3).toFixed(0)+" "+(30-h).toFixed(0)+" "+(x+w*1.1).toFixed(0)+" "+(30-h*1.1).toFixed(0)+" "+(x+w*0.75).toFixed(0)+" "+(y-4).toFixed(0)+" S"+(x+w*0.7).toFixed(0)+" "+(y+3).toFixed(0)+" "+(x+w).toFixed(0)+" "+(y-2).toFixed(0); x+=w; }
  d+=" C"+(x+18)+" 14 "+(x+36)+" 20 "+Math.min(206,x+62).toFixed(0)+" 17";
  return '<svg class="sg" viewBox="0 0 210 44"><path pathLength="100" d="'+d+'"/></svg>';
}
function termEndHtml(){ const S=CL.S; return '<div class="te">'+trophyDefs()+teNews(S,S.tend)+storyTileHtml()+teContract(S,S.tend)+'</div>'; }   // 署名の前に、最後の試合で開いた LEGEND STORY に挑める(→docs/69 C5)
/** 署名が書かれてから go(次の任期を始める) */
let TE_ON=false;
function teSign(b,go){
  if(TE_ON)return; const p=b.querySelector(".sg path"), T=TUNING.view.te; if(itlOff()||!p){ go(); return; }
  TE_ON=true; sndPen(T.sign/1000); b.classList.add("on");
  const end=()=>{ TE_ON=false; go(); };
  p.animate([{ strokeDashoffset:100 },{ strokeDashoffset:0 }],{ duration:T.sign, easing:"cubic-bezier(.4,.1,.5,1)", fill:"both" }).finished.then(()=>setTimeout(end,T.hold),end);
}
