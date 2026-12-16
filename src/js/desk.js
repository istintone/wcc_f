/* =========================================================================
   監督の机(→docs/65 §65.8)。HOME の紙の重なり・試合のチケット・秘書の端末と、CLUB の1ページ。
   白い土台・ヘッダー・ボタン・フッターは今のまま。ここで作るのは、その上に置く紙と端末だけ
   ========================================================================= */

const dkArt=id=>{ const c=id&&CARDS[id]; return c?artSrc(c,"play"):null; };
/** 紙の見出し: 黒い帯と赤い斜線 */
const dkHead=t=>'<b class="dk-h"><span>'+t+'</span></b>';

/* ---- 後ろに重なった紙: クラブ新聞・MATCH REPORT・CLUB MISSION ---- */
function dkPaperHtml(){
  const S=CL.S, P=S.paper||[], a=P[P.length-1]; if(!a)return "";
  const art=dkArt(a.photo), tp=a.topic||"match", score=(tp==="match"||tp==="cup")&&a.hg!=null;
  return '<button class="dk-p dk-news'+(S.paperSeen!==paperKey(a)?' unread':'')+'" data-act="news"><i class="ph">'+(art?'<img src="'+art+'" alt="">':a.stadLv?stadiumSvg(a.stadLv):'<span class="em">'+emblemSvg(myTeam(S),96)+'</span>')+'</i>'+
    '<b class="mast">'+embEsc(S.club?S.club.short:"AZR")+' SPORT</b><span class="hl">'+a.head+'</span>'+(score?'<b class="sc">'+a.hg+' - '+a.ag+'</b>':'')+'</button>';
}
function dkRepHtml(){
  const S=CL.S, r=S.mrep; if(!r||r.no!==S.played||!TEAMS[r.opp])return "";
  return '<button class="dk-p dk-rep" data-act="mrep">'+dkHead("MATCH REPORT")+'<b class="rs">'+r.hg+' - '+r.ag+'</b></button>';
}
/** 紙を大きく見せるとき(roomy)に下半分へ出す、自分の前後の順位。低い画面では3行か、出さない(→docs/65 §65.14) */
function dkTabHtml(){
  const L=CL.S.league; if(!L||!L.table)return "";
  const o=sortTable(L.table), mi=o.indexOf("me"); if(mi<0)return "";
  const a=clamp(mi-2,0,Math.max(0,o.length-5)), b=clamp(mi-1,a,a+2);
  return '<span class="tb">'+o.slice(a,a+5).map((id,k)=>{ const i=a+k; return '<i class="'+(id==="me"?'me':'')+(i<b||i>b+2?' x':'')+'"><b>'+(i+1)+'</b><span>'+clubName(id)+'</span><b>'+L.table[id].pts+'</b></i>'; }).join("")+'</span>';
}
/** 目標の無い任期(クラブオファーより前のセーブ)で、CLUB MISSION の場所に置く紙。この場所を空けると、後ろの紙の白い所がそのまま見える(→docs/65 §65.14) */
function dkRecHtml(){
  const S=CL.S, R=S.rec||{}, len=TUNING.club.termLen, n=Math.min(len,S.played||0);
  return '<button class="dk-p dk-mis dk-rec" data-act="tab" data-v="season">'+dkHead("TERM RECORD")+
    '<b class="gl">'+(R.w||0)+'勝 '+(R.d||0)+'分 '+(R.l||0)+'敗</b><i class="br"><u style="width:'+(n/len*100).toFixed(1)+'%"></u></i>'+
    '<span class="nm"><b>'+n+'</b> / '+len+'試合 ・ 賞金 '+Math.round((S.ts&&S.ts.prize)||0)+'億</span>'+
    '<span class="l5">得点 <b>'+(R.gf||0)+'</b> ・ 失点 <b>'+(R.ga||0)+'</b></span>'+dkTabHtml()+'</button>';
}
/** クラブからの目標(→docs/14 §14.193)。くわしい数字は押して開いた先の expTileHtml */
function dkMisHtml(){
  const S=CL.S, cp=S.cprof; if(!cp||cp.legacy||!cp.target)return dkRecHtml();
  const got=S.ts.prize||0, ok=got>=cp.target, pay=S.pay!=null?S.pay:TUNING.term.pay0;
  return '<button class="dk-p dk-mis'+(ok?' done':'')+'" data-act="misopen">'+dkHead("CLUB MISSION")+
    '<b class="gl">任期中に賞金 '+cp.target+'億</b><i class="br"><u style="width:'+Math.min(100,got/cp.target*100).toFixed(1)+'%"></u></i>'+
    '<span class="nm"><b>'+Math.round(got)+'</b> / '+cp.target+'億 ・ '+(ok?'達成':'残り '+Math.max(0,TUNING.club.termLen-S.played)+'試合')+'</span>'+
    (S.mis?'<span class="et-mis"><i>OWNER</i>'+S.mis.text+'</span>':'')+
    '<span class="rw">'+(ok?'':'達成で ')+'年俸 +'+Math.round(misUp(pay)*100)+'%'+(ok?'':' / 未達で −'+Math.round(misDn(pay)*100)+'%')+'</span>'+dkTabHtml()+'</button>';
}
/** 机。roomy … 下に何も無いときは、後ろの紙を大きく見せる */
function dkDeskHtml(tickets,now,roomy){
  const n=dkPaperHtml(), r=dkRepHtml(), m=dkMisHtml(), any=n||r||m;
  return '<div class="dk-desk'+(any?'':' bare')+(n?'':' no-n')+(r?' has-r':'')+(CL.S.mis?' has-o':'')+(roomy?' roomy':'')+'"><i class="dk-p dk-blank"></i>'+n+r+m+
    '<div class="nx-row" data-now="'+now+'">'+tickets+'</div></div>';
}
function misModalHtml(){
  const h=expTileHtml(); if(!h)return "";
  return dkModal("CLUB MISSION",'data-act="misclose"',h);
}
const dkModal=(t,close,h)=>'<div class="kmodal" '+close+'><div class="kmod-box dk-box" data-act="none"><header class="km-head"><span></span><b>'+t+'</b><small></small><span></span><button class="km-x" '+close+' aria-label="閉じる">×</button></header>'+h+'</div></div>';

/* ---- 試合のチケット ---- */
/** o … cls / comp / round / no / opp / mid(真ん中)/ info / stub。round は右上の小さな行 */
function dkTicket(o){
  const S=CL.S, me=myTeam(S), t=o.opp&&TEAMS[o.opp], op=t?Object.assign({ id:o.opp },t):null, cm=COMPS[o.comp]||{}, nm=compNm(o.comp);
  const col=op?muColors(S,{ opp:o.opp }):[teamColor(me),"#9b978f"], a=dkArt(S.kp), b=t?dkArt(t.kp):null;
  return '<section class="dk-t '+o.cls+'"><div class="dk-in" style="--cm:'+col[0]+';--co:'+col[1]+'">'+dkBand(cm,o.comp,nm,o.no,o.round)+
    '<div class="dk-mu"><i class="ca"><i class="dk-wm">'+emblemSvg(me,150)+'</i></i><i class="cb">'+(op?'<i class="dk-wm">'+emblemSvg(op,150)+'</i>':'')+'</i>'+(a?'<img class="dk-a" src="'+a+'" alt="">':'')+(b?'<img class="dk-b" src="'+b+'" alt="">':'')+
      '<div class="tm a">'+emblemSvg(me,36)+'<b>'+embEsc(me.short)+'</b></div>'+(op?'<div class="tm b"><b>'+op.short+'</b>'+emblemSvg(op,36)+'</div>':'<i class="qq">?</i>')+
      '<div class="mid">'+o.mid+'</div>'+(o.cls==="now"?teamTagsHtml():'')+'</div>'+
    '<div class="dk-if">'+o.info+'</div><div class="dk-st">'+o.stub+'<i class="bc"></i></div></div>'+'</section>';
}
const dkBand=(cm,id,nm,no,round)=>'<header class="dk-hd"><div class="l'+(nm.length>15?' s':'')+'">'+(cm.grade&&cm.grade!=="-"?gradeTag(cm.grade):'')+compLogo(id,24,true)+'<b>'+nm+'</b></div><div class="r"><b>GAME '+no+'</b>'+(round?'<small>'+round+'</small>':'')+'</div></header>';
const dkStars=id=>'<i class="st">'+"★".repeat(tierOf(id))+'</i>';
const dkHA=(comp,home)=>comp==="FR"?'FRIENDLY':home?'HOME':'AWAY';
/** 過去の試合: スコアと得点者(→docs/45 §45.16) */
function dkPast(h){
  const pso=h[5], w=h[2]>h[3]||(h[2]===h[3]&&pso&&pso[0]>pso[1]), l=h[2]<h[3]||(h[2]===h[3]&&pso&&pso[0]<pso[1]), r=w?'W':l?'L':'D', t=TEAMS[h[1]];
  const ga=nxScorers(h,"H"), gb=nxScorers(h,"A");
  return dkTicket({ cls:"past", comp:h[0], round:h[4]?schedRound(compEn({ comp:h[0], label:h[4] }).round):'', no:h[6]||'', opp:h[1],
    mid:'<b class="sc">'+h[2]+'<i>-</i>'+h[3]+'</b>'+(pso?'<small>PK '+pso[0]+'-'+pso[1]+'</small>':''),
    info:ga||gb?'<div class="gs"><div>'+ga+'</div><div>'+gb+'</div></div>':'<p class="o">'+(t?teamNameOf(t)+' '+dkStars(h[1]):'')+'</p>',
    stub:'<div><small>RESULT</small><span><i class="fm '+r.toLowerCase()+'">'+r+'</i></span></div><div><small>MATCH</small><b>'+dkHA(h[0],h[7]!==0)+'</b></div>' });
}
/** この先の試合 */
function dkFut(r){
  const t=r.opp&&TEAMS[r.opp];
  return dkTicket({ cls:"fut", comp:r.comp, round:r.label?schedRound(compEn(r).round):'', no:r.no, opp:r.opp, mid:'<b class="vs">VS</b>',
    info:'<p class="o">'+(t?teamNameOf(t)+' '+dkStars(r.opp):(r.cup?"開催予定："+(TROPHY_SHORT[r.cup]||compNm(r.cup)):(r.slot?(TROPHY_SHORT[r.slot]||compNm(r.slot))+" の枠":r.note)||'相手は当日に決まる'))+'</p>'+(t&&CARDS[t.kp]?'<p class="m">KP '+nameOf(CARDS[t.kp])+' ・ '+formName(t.form)+'</p>':''),
    stub:'<div><small>MATCH</small><b>'+dkHA(r.comp,r.home)+'</b></div>' });
}
function dkNow(fx){
  const t=TEAMS[fx.opp], kp=CARDS[t.kp], st=styleOfCard(kp), miss=fx.missed?(TROPHY_SHORT[fx.missed]||compNm(fx.missed))+' '+(({ "条件を満たしていない":"条件未達" })[fx.why]||fx.why):'';
  return dkTicket({ cls:"now", comp:fx.comp, round:schedRound(compEn(fx).round)||miss, no:fx.no, opp:fx.opp, mid:'<b class="vs">VS</b>'+(fx.agg?'<small>1ST LEG '+fx.agg[0]+'-'+fx.agg[1]+'</small>':''),
    info:'<p class="o">'+teamNameOf(t)+' '+dkStars(fx.opp)+'</p><p class="m">KP '+nameOf(kp)+(st?' ・ '+st.name:'')+' ・ '+formName(t.form)+
      (fx.kind==="friendly"?"":fx.home?" ・ HOME":" ・ AWAY")+(!fx.agg&&fx.ko?' ・ KNOCK OUT':'')+'</p>', stub:formStripHtml() });
}
/** カップの1戦目の前(→docs/20 §20.4): エントリーの受付のチケット */
function dkEntry(fx){
  const comp=COMPS[fx.comp], st=comp.stages;
  const flow=st.map(x=>compEn({ comp:fx.comp, label:x[1].replace(/ 第\d試合$/,"") }).round).filter((x,i,a)=>a.indexOf(x)===i).join(" → ");
  return '<section class="dk-t now entry"><div class="dk-in">'+dkBand(comp,fx.comp,compNm(fx.comp),fx.no,"ENTRY")+
    '<div class="dk-mu en"><i class="ca"></i><span class="lg">'+compLogo(fx.comp,96,true)+'</span><div class="cup">'+trophyIconSvg(fx.comp,true)+'<div><b>全'+st.length+'試合</b><small>組み合わせは<br>エントリーで発表</small></div></div>'+teamTagsHtml()+'</div>'+
    '<div class="dk-if"><p class="m fl">'+flow+'</p></div><div class="dk-st">'+formStripHtml()+'<i class="bc"></i></div></div></section>';
}
/** 机と、その下の準備のボタン */
function nextTileHtml(roomy){
  const S=CL.S, fx=CL.fx, go=S.g.step==="train"?"準備をはじめる":"準備のつづき", entry=fx.ask&&S.g.step==="train";   // エントリーか棄権を選ぶまで準備に入れない
  const fr=fx.kind==="friendly"&&fx.missed&&S.g.step==="train";   // フレンドリー: 節を飛ばせる(→docs/22)
  const past=(S.history||[]).slice(-4).map(dkPast), fut=upcoming(S,5).slice(1).map(dkFut), two=(a,b)=>'<div class="nx-go2 nx-btm">'+a+b+'</div>';
  return dkDeskHtml(past.join("")+(entry?dkEntry(fx):dkNow(fx))+fut.join(""),past.length,roomy)+'<div class="nx-car nx-acts">'+
    (entry?two('<button class="go" data-act="nxgo" data-v="cupenter">エントリー</button>','<button class="sk" data-act="nxgo" data-v="decline">棄権</button>')
      :fr?two('<button class="go" data-act="nxgo" data-v="go">'+go+'</button>','<button class="sk" data-act="nxgo" data-v="skipslot">スキップ</button>')
      :'<div class="nx-go nx-btm" data-act="nxgo" data-v="go"><span>'+go+'</span></div>')+'</div>';
}

/* ---- 秘書の端末 ----
   伝えることがあるときだけ出す(→secNeeded)。中身は今までの秘書の札と同じもので、並べ方だけチャットにする。いちばん上の札の名前と種類は、端末の上の帯へ移す */
function dkPhoneHtml(h){
  if(!h)return "";
  let bar="";
  h=h.replace(/<b class="sec-nm">([\s\S]*?)<\/b>/,(_,x)=>{ bar=x; return ""; }).replace(/<p>「([^「」]*)」<\/p>/g,"<p>$1</p>");
  return '<div class="dk-ph"><div class="s"><header><b>'+(bar||secOf(CL.S).name)+'</b></header>'+h+'</div></div>';
}

/* ---- CLUB: 1ページ。紙を押すと、くわしい中身が開く ---- */
function clubInfoHtml(){
  const S=CL.S, Z=S.biz, T=myTeam(S), R=S.rec; if(CL.clubEdit)return contractHtml(true);
  const go=(v,c,h)=>'<button class="dk-p '+c+'" data-act="sub" data-k="club" data-v="'+v+'">'+h+'</button>', mx=TUNING.biz.facCost.length, sp=Z&&Z.sp;
  const card='<section class="dk-card"><div class="t"><i class="em">'+emblemSvg(T,72)+'</i><div><b class="n'+([...T.name].length>10?' s':'')+'">'+embEsc(T.name)+'</b><small>'+embEsc(T.short)+' ・ '+(leagueOf(S.cprof)?leagueOf(S.cprof)+' ':'')+divName(S.grade)+'</small></div>'+
    '<button class="ebtn" data-act="cedit" aria-label="クラブを編集する">✎</button></div>'+recRowHtml([[R.w,"勝"],[R.d,"分"],[R.l,"敗"],[R.gf,"得点"],[R.ga,"失点"]])+'</section>';
  if(!Z)return '<div class="dk-club">'+card+'</div>';
  const has=new Set(S.titles.filter(t=>t.term===S.term).map(trophyKey)), won=TROPHY_ORDER.filter(k=>has.has(k)).slice(0,7), rest=TROPHY_ORDER.filter(k=>!has.has(k)).slice(0,Math.max(0,7-won.length));
  return '<div class="dk-club">'+
    go("fac","dk-stad",stadiumSvg(Z.stad)+'<span class="cap"><b>STADIUM</b><span>収容<b>'+(stadOf(S).cap/10000).toFixed(1)+'</b>万人</span><span>ファン<b>'+(Z.fans/10000).toFixed(1)+'</b>万人</span></span>')+card+
    '<div class="dk-2">'+go("fac","dk-fac",dkHead("FACILITIES")+FAC_KEYS.map(k=>'<span class="f">'+FAC_INFO[k].name+'<u>'+Array.from({ length:mx },(_,i)=>'<i class="'+(i<Z.fac[k]?'on':'')+'"></i>').join("")+'</u></span>').join(""))+
      go("sp","dk-sp",'<b class="lb">SPONSOR</b>'+(sp?'<i class="lg" style="background:'+spColors(sp)[0]+'">'+spLogoSvg(sp,true)+'</i><span class="st5">'+spStars(sp.rank)+'</span>':'<i class="lg no">未契約</i>'))+'</div>'+
    '<button class="cshelf tr" data-act="sub" data-k="club" data-v="tro">'+trophyDefs()+'<b class="lbx">TROPHIES</b><span class="rw">'+won.map(k=>trophyIconSvg(k,true)).join("")+rest.map(k=>'<i>'+trophyIconSvg(k,false)+'</i>').join("")+'</span><span class="sh"></span></button></div>';
}
/** 紙を押して開く中身。閉じると CLUB のページへ戻る */
function clubSubModalHtml(){
  const k=CL.sub.club, X={ fac:["FACILITIES",bizClubHtml], sp:["SPONSOR",spTileHtml], tro:["TROPHIES",()=>trophyShelfHtml(true)] }[k]; if(!X)return "";   // クラブのトロフィーはこの任期のぶんだけ
  return dkModal(X[0],'data-act="sub" data-k="club" data-v="club"',X[1]()||'<section class="card"><p class="dim">—</p></section>');
}

/* ---- LEGEND STORY と MENTOR の台紙(→docs/65 §65.9)----
   左に主役のステッカー、右に道のり。道のりは大会のロゴを点線でつなぎ、攻略した所から優勝杯に替わる。押すと物語と条件が開く */
const dkRoute=L=>'<div class="dk-route">'+L.map(x=>'<i class="nd '+x.c+'">'+x.h+'</i>').join("")+'</div>';
const dkSticker=(img,nm,c)=>'<i class="stk '+(c||'')+'"><span>'+(img?'<img src="'+img+'" alt="">':'')+'</span><b>'+nm+'</b></i>';
/** その STEP の大会。2つあるものは、もう勝った方があればそれを優勝杯に */
const stepComp=(S,i)=>{ const C=STORY_STEPS[i].comps; return C.find(k=>S.titles.some(t=>trophyKey(t)===k||t.comp===k))||C[0]; };
function storyRoute(id){
  const S=CL.S, n=storyStep(S,id), Z=S.story, P=CL._rt||(CL._rt={}), was=P[id];   // 進んだ直後の1回だけ、ロゴから優勝杯に替わる動き(場面の裏で描いたときは数えない)
  if(was==null)P[id]=n; else if(was!==n)setTimeout(()=>{ if(document.querySelector("#club.on .dk-route .pop")&&!(typeof SC!=="undefined"&&SC.el&&/\bon\b/.test(SC.el.className)))P[id]=n; },1500);
  return dkRoute(STORY_STEPS.map((st,i)=>{
    const won=i<n||(i===n&&Z.ready), logos=st.comps.map(k=>compLogo(k,st.comps.length>1?24:32,true)).join("");
    return { c:(i<n?'on':i===n?'cur'+(Z.ready?' rdy':''):'')+(st.comps.length>1&&!won?' two':'')+(was!=null&&i<n&&i>=was?' pop':''), h:won?trophyIconSvg(stepComp(S,i),true):logos }; }));
}
function storyTileHtml(){
  const S=CL.S, id=typeof storyHero==="function"?storyHero(S):null; if(!id||S.termOver)return "";
  const c=CARDS[id], i=storyStep(S,id), Z=S.story; if(i>=STORY_STEPS.length)return "";
  return '<section class="dk-rt'+(Z.ready?' ready':'')+'" data-act="rtopen" data-v="story"><div class="pg">'+dkHead("LEGEND STORY")+'<b class="nm">'+nameOf(c)+'<small>'+storyText(id,"label",i)+'</small></b>'+storyRoute(id)+
    (Z.ready?'<button class="btn btn-main" data-act="storygo">挑む</button>':'')+'</div>'+dkSticker(artSrc(c,"play")||artSrc(c,"stand"),nameOf(c))+'</section>';
}
function mentorTileHtml(){
  const S=CL.S, t=typeof mtActive==="function"?mtActive(S):null; if(!t||S.termOver)return "";
  const Z=mtOf(S), M=MENTORS[t], tn=TITLES.find(z=>z.id===t).name, i=Math.min(2,Z.step);
  return '<section class="dk-rt mt" data-act="rtopen" data-v="mentor"><div class="pg">'+dkHead("MENTOR")+'<b class="nm">'+tn+'<small>'+(Z.step>=3?'':M.ls[i][0])+'</small></b>'+
    dkRoute(M.ls.map((_,j)=>({ c:j<Z.step?'on':j===Z.step?'cur':'', h:j<Z.step?'<em>★</em>':'<em>'+(j+1)+'</em>' })))+'</div>'+dkSticker(mgrArt(M.face,"full"),M.name.split("・").pop(),"face")+'</section>';
}
/** 台紙を開いた中身 */
function routeModalHtml(){
  const S=CL.S;
  if(CL.rtOpen==="story"){
    const id=storyHero(S), i=id?storyStep(S,id):9; if(!id||i>=STORY_STEPS.length)return "";
    return dkModal("LEGEND STORY",'data-act="rtclose"','<section class="dk-rd"><b class="nm">'+nameOf(CARDS[id])+'<small>STEP '+(i+1)+' ・ '+storyText(id,"label",i)+'</small></b>'+storyRoute(id)+'<p>'+storyText(id,"pre",i)+'</p>'+
      (S.story.ready?'<p class="nx"><em>MISSION</em>'+storyMisText(id,i)+'</p><button class="btn btn-main" data-act="storygo">挑む</button>':'<p class="nx"><em>NEXT</em>'+storyCond(i)+'</p>')+'</section>');
  }
  const t=mtActive(S); if(!t)return "";
  const Z=mtOf(S), M=MENTORS[t], x=mentorFacts(S), end=Z.step>=3;
  const now={ fighter:Z.step===0?'いま '+x.w+'勝':'いま '+Math.round(x.money)+'億', native:'いま '+x.n+'試合・'+x.used+'人', magic:'いま '+x.kpCh+'回・'+Math.round(x.wr*100)+'%',
    tactician:'いま '+x.koWins+'回', factory:'いま '+x.dual+'人', master:'いま '+x.titles+'つ・'+Math.round(x.wr*100)+'%' }[t];
  return dkModal("MENTOR",'data-act="rtclose"','<section class="dk-rd"><b class="nm">'+M.name+'<small>'+TITLES.find(z=>z.id===t).name+'</small></b>'+(end?'<p>「もう教えることはない。あとは、君の手で掴め」</p>':'')+
    '<ol>'+M.ls.map((L,j)=>j>Z.step?'':'<li class="'+(j<Z.step?'on':'')+'"><b>LESSON '+(j+1)+' ・ '+L[0]+'</b>'+(j===Z.step?'<p>'+L[1]+'</p><p class="nx"><em>NEXT</em>'+L[2]+'('+now+')</p>':'')+'</li>').join("")+'</ol></section>');
}
