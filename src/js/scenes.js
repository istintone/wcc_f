/* =========================================================================
   wcc_f — 場面(→docs/07 §7.2)。全画面の場面を順に進む。
     タイトル → (監督室) → 対戦カード → 試合 → 結果 → ロッカールーム(優勝なら撮影) → カード排出 → 監督室
   場面は #scene に描く。進むときは帯が横切る。押せば必ず音が返る。
   ========================================================================= */

const SC={ el:null, timer:0, next:null, busy:false };

function sceneInit(){
  SC.el=document.getElementById("scene");
  SC.el.addEventListener("click",e=>{
    const b=e.target.closest("[data-sc]");
    if(b){ e.stopPropagation(); sceneAct(b.dataset.sc,b); return; }
    if(SC.next&&!SC.busy){ sndUi("tap"); const f=SC.next; SC.next=null; clearTimeout(SC.timer); f(); }
  });
}
/** 場面を出す。tapNext=画面のどこを押しても次へ / auto=自動で次へ(ミリ秒) */
function sceneShow(cls,html,opt){
  opt=opt||{};
  clearTimeout(SC.timer);
  SC.el.className="on "+cls;
  SC.el.innerHTML='<div class="wipe"></div><div class="dots"></div><div class="slab s1"></div><div class="slab s2"></div>'+html;
  SC.next=opt.next||null;
  SC.busy=!!opt.lock;
  // 押しても進まない間は TOUCH を薄く(→docs/14)
  if(opt.lock){ SC.el.classList.add("lk"); setTimeout(()=>{ SC.busy=false; SC.el.classList.remove("lk"); },opt.lock); }
  if(opt.auto&&opt.next)SC.timer=setTimeout(()=>{ if(SC.next){ const f=SC.next; SC.next=null; f(); } },opt.auto);
}
function sceneHide(){ clearTimeout(SC.timer); SC.next=null; SC.el.className=""; SC.el.innerHTML=""; }

/** チームのエンブレムの主色(emblemSvg と同じ引数で)。チャートや線の色に使う */
function teamColor(team){
  const own=team&&team.id==="azr"&&typeof CL!=="undefined"&&CL.S&&CL.S.club, c=own?CL.S.club:null;
  return embMainColor(team.id,c?c.name:(team.name||team.short||""),{ color:c?c.color:team.color, design:c?c.emblem:packEmblem(team) });
}
/** 実名パックのエンブレム(パックで遊ぶときだけ。公開する版のデータには入れない。→docs/27 §27.13) */
const packEmblem=team=>team&&typeof PACK!=="undefined"&&PACK.teams[team.id]&&PACK.teams[team.id].emblem||null;
/* ---- エンブレム(クラブの色と略称から描く盾。独自の意匠) ---- */
function emblemSvg(team,size){
  // pftb のエンブレムメーカーで描く(→docs/10 §10.2 A)。自分のクラブは監督契約で組んだ形と色、ほかは id と名前から決まる
  const own=team&&team.id==="azr"&&typeof CL!=="undefined"&&CL.S&&CL.S.club;
  const c=own?CL.S.club:null;
  return embSvg(team.id,c?c.name:(team.name||team.short||""),Math.round((size||40)*1.1),{ color:c?c.color:team.color, design:c?c.emblem:packEmblem(team), text:c?c.short:null });
}

/* ---- タイトル ---- */
/** 明るい地のテーマ(白 × レッド)か。そのときロゴは反転前の黒い線の版(→docs/14 §14.17) */
const logoLight=()=>document.body.classList.contains("th-wr")&&!document.body.classList.contains("th-bk");
function sceneTitle(onStart){
  // クラブはエンブレムとチーム名だけ(枠・任期と試合数はやめた。→docs/45 §45.11)
  sceneShow("sc-title",
    '<div class="beams"><i></i><i></i><i></i><i></i></div>'+
    '<div class="logo">'+(typeof LOGO_IMG!=="undefined"?'<span class="lg-wrap'+(logoLight()?' lt':'')+'"><img class="lg-img" src="'+(logoLight()?LOGO_IMG.black:LOGO_IMG.white)+'" alt="WCC/F"></span>':logoSvg(true))+'</div>'+   // オーナーが作ったロゴ(白黒反転の版。→docs/14 §14.17)
    '<div class="club">'+emblemSvg(myTeam(CL.S),64)+'<b>'+myTeam(CL.S).name+'</b></div>'+
    '<div class="touch">TOUCH TO START</div>'+
    '<button class="snd" data-sc="snd">'+(SND.on?"🔊 音あり":"🔇 音なし")+'</button>',
    { next:()=>{ sndUnlock(); sndUi("ok"); bgmPlay("club"); onStart(); } });
}

/* ---- 対戦カード ---- */
/** 対戦カードのレーダーの値。自チームは育成を入れた先発と戦力グラフ、相手はクラブの段の上乗せ */
function vsAxes(T,mine){
  // OVR と同じ物差し: 先発11人の能力の平均(→docs/14 §14.110)。成長グラフ(→docs/15)は入れない
  const v={}, cs=vsCards(T,mine), n=cs.length||1;
  for(const a of RADAR_AX){ const f=AXIS_STAT[a]; v[a]=(cs.reduce((s,c)=>s+f(c),0)/n-8)/9; }
  return v;
}
/** 対戦カードの先発11人(自チームは育成込み) */
function vsCards(T,mine){ const S=CL.S; return mine&&S?S.sq.slice(0,11).map(id=>growCard(S,CARDS[id])):T.xiCards||(T.xi||[]).slice(0,11).map(id=>CARDS[id]); }   // xiCards … 相手はこの試合の先発(視察と同じ。→docs/54 A6)
/** OVR = 先発11人の6能力の合計の平均(teamPower と同じ) */
const vsOvr=(T,mine,g)=>{ const cs=vsCards(T,mine); return cs.reduce((s,c)=>s+STATS.reduce((a,k)=>a+c[k],0),0)/(cs.length||1)+graphOvr(g); };   // OVR = 選手 + 成長(→docs/14 §14.129)
function axisBars(T){
  // 戦力(能力の上位6人の平均)を6本の短い帯で
  const t=0;
  return '<div class="ax">'+["O","D","R","C","S","P"].map(a=>{
    const ids=T.xi||[], f=AXIS_STAT[a];
    const v=ids.length?ids.map(id=>f(CARDS[id])).sort((x,y)=>y-x).slice(0,6).reduce((s,x)=>s+x,0)/6:12;
    const w=Math.max(6,Math.min(100,(v+t-9)/9*100));
    return '<span><i>'+AXIS_ABBR[a]+'</i><em><u style="width:'+w+'%"></u></em></span>'; }).join("")+'</div>';
}
function sideHtml(T,side,kpId){
  const kp=kpId?CARDS[kpId]:null, st=kp?styleOfCard(kp):null;
  const art=kp&&typeof artSrc==="function"?artSrc(kp,"play"):null;   // KP の絵を帯の奥に大きく(→docs/14 第3弾)
  // 絵は帯の外(帯は斜めに切り抜くので、中に置くと絵も切れる)。下は帯にそろえ、上にだけ飛び出す(→docs/14 §14.22)
  return '<div class="vs-wrap '+side+'">'+(art?'<img class="vs-art" src="'+art+'" alt="">':'')+'<div class="vs-side '+side+'" style="--tc:'+T.color+'">'+
    '<div class="vs-em">'+emblemSvg(T,74)+'</div>'+
    '<div class="vs-info"><b>'+teamNameOf(T)+'</b>'+
      '<small>'+(T.tier?"★".repeat(T.tier)+"☆".repeat(5-T.tier)+" ・ ":"")+formName(T.form)+'</small>'+
      (kp?'<div class="vs-kp"><i>KP</i>'+nameOf(kp)+'<em>'+(st?st.name:"")+'</em></div>':'')+
      (side==="away"&&T.id?'<div class="vs-coach">相手監督: '+TUNING.coach.pers[T.pers||persOfClub(T.id)].name+'型</div>':'')+   // 性格(→docs/13 §13.5)
      (side==="home"&&CL.S&&CL.S.biz&&CL.S.biz.sp?'<div class="vs-sp" style="--spc:'+spColors(CL.S.biz.sp)[0]+'">'+spLogoSvg(CL.S.biz.sp,true)+'</div>':'')+   // スポンサーのロゴ(→docs/35)
      '</div></div></div>';
}
function sceneMatchup(fx,go){
  const comp=COMPS[fx.comp], S=CL.S, me=Object.assign(myTeam(S),{ xi:(S.sq||startSquad()).slice(0,11) });
  const od=oppDefOf(S,fx)||{}, opp=Object.assign({},TEAMS[fx.opp],od.xi?{ xiCards:od.xi.map(x=>x.card) }:{});
  sceneShow("sc-vs",
    '<div class="vs-band"><i>GAME '+fx.no+'</i>'+(typeof compLogo==="function"?compLogo(fx.comp,30,true):'')+'<b>'+compNm(fx.comp)+'</b><em>'+compEn(fx).round+'</em></div>'+   // 英字(→docs/14 §14.164)
    sideHtml(me,"home",S.kp||TEAMS.azr.kp)+
    // 両チームの戦力グラフ(六角形のレーダー)を VS の横に重ねる(→docs/14 §14.14)
    // VS を挟んで、左に自チーム・右に相手のレーダー
    '<div class="vs-mid"><div class="vs-radar">'+radarSvg([{ v:vsAxes(me,true), color:teamColor(me) }],{ short:true })+'<p><i style="background:'+teamColor(me)+'"></i>'+me.short+'<b class="vs-ovr">OVR '+vsOvr(me,true,S.g&&Object.assign({},S.g.graph,{ gold:S.g.gold })).toFixed(1)+'</b></p></div>'+
      '<div class="vs-mark">VS</div>'+
      '<div class="vs-radar">'+radarSvg([{ v:vsAxes(opp,false), color:teamColor(opp) }],{ short:true })+'<p><i style="background:'+teamColor(opp)+'"></i>'+opp.short+'<b class="vs-ovr">OVR '+vsOvr(opp,false,(oppDefOf(S,fx)||{}).graph).toFixed(1)+'</b></p></div></div>'+
    sideHtml(opp,"away",opp.kp)+
    (fx.agg?'<div class="vs-note">第1試合 '+fx.agg[0]+' - '+fx.agg[1]+'</div>':fx.ko?'<div class="vs-note">KNOCK OUT MATCH</div>':'')+
    '<div class="touch sm">TOUCH</div>',
    { next:go, lock:700 });   // 自動では進まない(相手監督の型やグラフを読めるように →docs/14)
  sndUi("ok"); setTimeout(()=>sndCrowdBurst(),350);
}
/** 対戦カードの「どっ」 */
function sndCrowdBurst(){ if(sndOk())noiseBurst(now(),1.6,0.22,"bandpass",600,900,0.6); }

/* ---- 結果(→docs/07 §7.12): スコア・得点者・チームの数字・採点・MVP ---- */
/**
 * 試合の記録(→docs/07 §7.12): カード(警告・2枚目の警告で退場・一発退場)と交代を、チームごとに時間の順に。
 * 交代は ▲ 入った選手 / ▼ 出た選手。退場した選手の名前には線を引く
 */
const evMin=e=>e.at?(e.half===1?"45+":"90+"):e.min+"'";
const POS_ORD={ GK:0, DF:1, MF:2, FW:3 };
/** 採点の色: 7.5 以上は金、5.5 以下は青 */
const rateCls=r=>r>=7.5?"hi":r<=5.5?"lo":"";
const rateTxt=r=>r.toFixed(1);
const resOf=M=>{ const d=M.pso?M.pso[0]-M.pso[1]:M.home.score-M.away.score; return d>0?"WIN":d<0?"LOSE":"DRAW"; };
/** 試合の数字(シュート・枠内・支配率・パス成功率)を左右の棒で。結果の画面とハーフタイムで共通(→docs/14 §14.178) */
function resStatsHtml(M,ST){
  ST=ST||matchStats(M);
  const rows=[["シュート","shots",""],["枠内","onT",""],["支配率","poss","%"],["パス成功率","pass","%"]];
  return '<div class="res-st" style="--hc:'+teamColor(M.home)+';--ac:'+teamColor(M.away)+'">'+rows.map(([l,k,u])=>{
    const h=ST.H[k], a=ST.A[k], sh=h+a?Math.round(h/(h+a)*100):50;
    return '<div><b>'+h+u+'</b><span><i>'+l+'</i><em style="--p:'+sh+'%"></em></span><b>'+a+u+'</b></div>'; }).join("")+'</div>';
}

/* ---- ロッカールーム(→docs/07 §7.12・docs/08 §8.11): 秘書のまとめ + 目立った選手1〜2人の一言 + 成長 ---- */
const LOCKER_VOICE={
  awake: ["体の奥から力が湧いてくる……これが本当の自分です！","監督、見ていてくれましたか。何かが目覚めました！"],
  star5: ["自分のプレーの型が、ついに完成しました。","もう迷いはありません。この形で戦います。"],
  gold:  ["あいつとは目を合わせるだけで分かるんです。","最高のコンビになれました！"],
  q:     ["何かが変わりそうな予感がします。次のフレンドリーマッチで試させてください。","体が軽いんです。何かが起きそうです。"],
  star:  ["練習の成果が出てきました！","少しずつ上手くなっているのが分かります。"],
  link:  ["あいつとの呼吸が合ってきました。","だんだん息が合ってきた気がします。"],
  mvpW:  ["今日は最高の気分です！","チームのみんなのおかげです。"],
  mvpL:  ["……いい出来でも、勝てなきゃ意味がない。","次は必ず勝ちます。"],
  mvpD:  ["勝ちきれなかったのが悔しいです。","次こそ決めます。"]
};
const NEWS_ORD=["awake","star5","gold","q","star","link"];
/** 話す選手(最大2人)。知らせの重い順。足りなければ自チームでいちばん採点が高い選手 */
function lockerSpeakers(last,RT){
  const S=CL.S, out=[], seen=new Set();
  const news=(last&&last.news||[]).slice().sort((a,b)=>NEWS_ORD.indexOf(a.kind)-NEWS_ORD.indexOf(b.kind));
  for(const n of news){
    const id=n.ids.find(x=>!seen.has(x)&&S.g.pl[x]);
    if(!id)continue;
    seen.add(id); out.push({ id, kind:n.kind, line:n.line });
    if(out.length>=2)return out;
  }
  if(RT){
    const best=RT.list.filter(x=>x.side==="H"&&!seen.has(x.id)&&CARDS[x.id]).sort((a,b)=>b.r-a.r)[0];
    if(best)out.push({ id:best.id, kind:"mvp", r:best.r });
  }
  return out;
}
function lockerSay(sp,res){
  const k=sp.kind==="mvp"?(res==="WIN"?"mvpW":res==="LOSE"?"mvpL":"mvpD"):sp.kind;
  const list=LOCKER_VOICE[k]||LOCKER_VOICE.mvpD, S=CL.S;
  return list[hashStr("lk:"+S.term+":"+S.played+":"+sp.id)%list.length];
}
/**
 * ロッカールームの背景(→docs/14 §14.24)。部屋の絵ではなく「身内だけの場所」の空気を出す:
 * チームの色を沈めた地 / エンブレムを互い違いに敷いた壁(会見の背景板の柄)/ 右に大きな盾 / 斜めのスラッシュ / 縁に「関係者以外立入禁止」のテープ
 */
function emblemTileUri(team){
  const one=(x,y)=>emblemSvg(team,30).replace('<svg class="emb-svg"','<svg x="'+x+'" y="'+y+'"');
  const tile='<svg xmlns="http://www.w3.org/2000/svg" width="116" height="100" viewBox="0 0 116 100">'+one(10,6)+one(68,56)+'</svg>';
  return "url('data:image/svg+xml;charset=utf-8,"+encodeURIComponent(tile).replace(/'/g,"%27")+"')";
}
function lockerBgHtml(team){
  const uri=emblemTileUri(team);
  const ab=String(team.short||"").toUpperCase(), tape=(ab+' · PLAYERS & STAFF ONLY · ').repeat(8);
  return '<div class="lk-room" style="--lk-c:'+teamColor(team)+';--lk-emb:'+uri+'">'+
    '<div class="lk-tile"></div><div class="lk-slash"></div>'+
    '<div class="lk-big">'+emblemSvg(team,240)+'</div>'+
    '<div class="lk-tape l"><span>'+tape+'</span></div>'+
    '<div class="lk-glow"></div></div>';
}
/** タグの増減: 選手の札に貼る・はがれる。1人に何枚も付くときは、下から重ねて貼る(見せるのは3枚まで、残りは +N) */
/** 収入の行を短く。{ money:HTML, rest:ほかの行 } */
function lockerMoney(L){
  const out=[], rest=[]; let m;
  for(const x of L){
    if((m=/^観客 (.+?万人)\(入場料 \+([\d.]+)億/.exec(x)))out.push('<span>観客 '+m[1]+'<b>+'+m[2]+'億</b></span>');
    else if((m=/^スポンサー収入 \+([\d.]+)億/.exec(x)))out.push('<span>スポンサー<b>+'+m[1]+'億</b></span>');
    else rest.push(x);
  }
  return { money:out.length?'<div class="lk-mo">'+out.join("")+'</div>':'', rest };
}

/* ---- 優勝のウイニングショット(→docs/08 §8.11)。大会の優勝すべてで、ロッカールームの代わりに出す ---- */
function sceneTrophy(M,last,go){
  // 黒と金の夜(→docs/14 §14.220): 大会のロゴと名前 → CHAMPIONS → その大会のトロフィー(棚と同じ絵)→ 集合写真 → WINNER の帯
  const S=CL.S, titles=(last&&last.lines||[]).filter(x=>/^🏆 /.test(x)).map(x=>x.replace(/^🏆 | 優勝$/g,""));
  const H=M.home, gl=last&&last.gl||[], hi=gl.filter(x=>/覚醒|黄金|★5/.test(x));
  const t=S&&S.titles.filter(z=>z.term===S.term&&z.comp===last.comp).pop(), key=t?trophyKey(t):last.comp==="LG"?LG_KEY[S&&S.grade||1]:last.comp;
  const logo=s=>typeof cupLogoSvg==="function"?cupLogoSvg(key,s):'';
  const pl=H.players.slice(0,11);
  sceneShow("sc-trophy",
    '<i class="ts-wm">'+logo(400)+'</i>'+
    '<div class="ts-in"><div class="ts-hd"><span class="ts-lg">'+logo(46)+'</span><small>'+titles.join(" ・ ")+'</small><b>CHAMPIONS</b>'+
      (S?'<i>第'+S.term+'任期 ・ GAME '+(last.no!=null?last.no:S.played)+'</i>':'')+'</div>'+
    '<div class="ts-stage">'+trophyIconSvg(key,true).replace('class="tro-ic"','class="ts-cup"')+'</div>'+
    // 集合写真: 後ろの列(6人)と前の列(5人)。トロフィーを囲む。右半分は左右反転して中央を向く
    '<div class="tr-photo">'+[pl.slice(5),pl.slice(0,5)].map((row,ri)=>'<div class="row r'+ri+'">'+row.map((p,k)=>{ const a=artSrc(p.c,"play");
      return a?'<img'+(k>=row.length/2?' class="fl"':'')+' style="animation-delay:'+((ri?1.45:1.2)+Math.abs(k-(row.length-1)/2)*0.08).toFixed(2)+'s" src="'+a+'" alt="">':''; }).join("")+'</div>').join("")+'</div>'+
    '<div class="ts-club">'+emblemSvg(H,38)+'<div><small>WINNER</small><b>'+H.name+'</b></div></div>'+
    (hi.length?'<ul class="ts-hi">'+hi.map(x=>'<li>'+x+'</li>').join("")+'</ul>':'')+'</div>'+
    '<div class="flash"></div><div class="touch sm">TOUCH</div>',
    { next:go, lock:2600 });
  setTimeout(sndFanfare,200);
  [1880,2420].forEach(t=>setTimeout(sndShutter,t));
}
function sndShutter(){ if(sndOk())noiseBurst(now(),0.08,0.35,"highpass",2500,4000,0.5); }

/**
 * 任期の終わりの授賞式(→docs/37 §37.4)。賞ごとに1場面: 賞の名前 → 候補3人が並ぶ → 受賞者の発表。TOUCH で次の賞へ
 */
/** 殿堂入りの式(→docs/56 B)。授賞式のあと、新しく入った選手を1人ずつ */
function sceneHof(list,go){
  const S=CL.S; let i=0;
  const one=()=>{ const id=list[i]; if(!id){ go(); return; } const c=CARDS[id], r=(S.car||{})[id]||{}, f=artSrc(c,"stand"), hon=((S.honors||{})[id]||[]).length;
    sceneShow("sc-award sc-hof",
      '<div class="aw-head"><small>HALL OF FAME</small><b>殿堂入り</b><i>第'+S.term+'任期'+(list.length>1?' ・ '+(i+1)+' / '+list.length:'')+'</i></div>'+
      '<div class="hof-pic">'+(f?'<img src="'+f+'" alt="">':'')+'</div>'+
      '<div class="aw-win me"><small>'+c.pos+'</small><b>'+nameOf(c)+'</b><em>'+(r.ap||0)+' 試合 ・ '+(r.gl||0)+' 得点'+(hon?' ・ 受賞 '+hon:'')+'</em></div>'+
      '<div class="touch sm">TOUCH</div>',
      { next:()=>{ i++; one(); }, lock:1700 });
    setTimeout(sndFanfare,900);
  };
  one();
}
function sceneAwards(list,go){
  const S=CL.S; let i=0;
  const face=x=>x.id==="mgr"?(S.mgr?mgrArt(S.mgr.av,"full"):null):/^mgr:/.test(x.id)?null:(CARDS[x.id]?artSrc(CARDS[x.id],"stand"):null);
  const club=x=>x.club==="me"?myTeam(S):Object.assign({ id:x.club },TEAMS[x.club]);
  const one=()=>{ const a=list[i]; if(!a){ go(); return; } const A=AWARDS[a.key], mine=a.win.club==="me";
    sceneShow("sc-award",
      '<div class="aw-head"><small>'+A.en+'</small><b>'+A.name+'</b><i>第'+S.term+'任期 ・ '+(i+1)+' / '+list.length+'</i></div>'+
      '<div class="aw-noms">'+a.cand.map((x,k)=>{ const f=face(x);
        return '<div class="aw-nom'+(x===a.win?' win':'')+(x.club==="me"?' me':'')+'" style="animation-delay:'+(0.25+k*0.25).toFixed(2)+'s">'+
          '<div class="aw-pic">'+(f?'<img src="'+f+'" alt="">':emblemSvg(club(x),44))+'</div><b>'+awWho(x)+'</b><small>'+teamNameOf(club(x))+'</small></div>'; }).join("")+'</div>'+
      '<div class="aw-win'+(mine?' me':'')+'"><small>WINNER</small><b>'+awWho(a.win)+'</b>'+(mine?'<em>'+myTeam(S).name+'</em>':'<em>'+teamNameOf(club(a.win))+'</em>')+'</div>'+
      '<div class="touch sm">TOUCH</div>',
      { next:()=>{ i++; one(); }, lock:1700 });
    setTimeout(()=>{ if(mine)sndFanfare(); else sndUi("ok"); },1300);
  };
  one();
}
/* ---- カード排出(→docs/07 §7.12) ----
 * めくる前の予兆: 裏の後ろの光(pk-aura)がレア度どおりに光る(W なし / B 銀 / K 虹 / L 金で震える)。
 * TUNING.pack.promo の割合で一段下の光り方から始まり、少しして本来の光り方へ「昇格」する。どちらになるかはたねで決まる */
const OMEN_ORD=["W","B","K","L"];
function sceneCard(id,isNew,go){
  const c=CARDS[id], r=c.rar==="A"?"L":(c.rar||"W"), P=TUNING.pack, S=CL.S;   // オールタイムレジェンドの予兆はレジェンドと同じ金(→docs/43)
  const promo=r!=="W"&&(hashStr("om:"+id+":"+(S?S.term+":"+S.played:0))%1000)/1000<(P.promo[r]||0);
  const shown=promo?OMEN_ORD[OMEN_ORD.indexOf(r)-1]:r;
  // 本家と同じく、上の排出口からパックを引き出し(①)、パックを破って中身を見る(②)。予兆の光は引き出したパックの後ろで
  sceneShow("sc-card",
    '<div class="pk-head call"><b>CALL UP THE PLAYER</b></div>'+   // 見出し(→docs/14 §14.172)
    '<div class="pk-mouth top"><i></i></div>'+
    '<div class="pk-slot st0"><i class="pk-aura"></i>'+   // 金の放射(rays)はやめた。ゴールドパックが予兆の役目(→docs/14 §14.118)
      '<div class="pk-pack" data-sc="flip">'+
        '<div class="pk-cardin r-'+rarCls(c.rar||r)+'">'+k3dHtml(id,"kFlipPk").replace('data-act="none"','')+'</div>'+   // CARDS と同じ大きなカード(はじくと裏返る)
        '<div class="pk-wrap"><div class="pk-top" style="clip-path:'+packClip("top")+'"></div>'+
          '<div class="pk-body" style="clip-path:'+packClip("body")+'">'+(typeof LOGO_IMG!=="undefined"?'<img class="pk-logo" src="'+LOGO_IMG.white+'" alt="WCC/F">':'<b>WCC/F</b>')+'<i></i><em class="pk-crimp"></em></div></div>'+
        '<i class="pk-slash"></i>'+   // レアの閃光(破れ目に沿って走る。→docs/14 §14.173)
      '</div></div>'+
    '<div class="pk-msg"><b class="pk-pull">PULL<i>↓</i></b></div>',   // パックを下へ引き出す(→docs/14 §14.62)
    { lock:500 });
  SC.card={ r, shown, promo, isNew, c, go, stage:0, atle:c.rar==="A" };
  // オールタイムレジェンドは金のあと、もう一段「黒い金」に染まる(→docs/14 §14.231)
  SC.toA=c.rar==="A"?()=>{ clearTimeout(SC.atleT); SC.toA=null; const sl=SC.el.querySelector(".pk-slot"); if(sl)sl.classList.add("om-A"); sndShimmer(true); }:null;
  SC.armA=()=>{ if(SC.toA)SC.atleT=setTimeout(()=>SC.toA&&SC.toA(),P.atleMs); };
  SC.promote=()=>{
    clearTimeout(SC.promoT); SC.promote=null;
    const slot=SC.el.querySelector(".pk-slot");
    if(!slot||slot.classList.contains("om-"+r))return;
    slot.classList.remove("om-"+shown); slot.classList.add("om-"+r,"promo");
    sndShimmer(r==="L");
    SC.armA();
  };
  // 引く・破るは、なぞっても押しても進む(なぞる向き: 引く = 下、破る = 横)
  const pack=SC.el.querySelector(".pk-pack"); let p0=null;
  pack.addEventListener("pointerdown",e=>{ p0={ x:e.clientX, y:e.clientY }; SC.packMoved=false; });   // 前のなぞりの印は押すたびに消す(→docs/14)
  pack.addEventListener("pointermove",e=>{
    if(!p0)return; const dx=e.clientX-p0.x, dy=e.clientY-p0.y, st=SC.card&&SC.card.stage;
    if((st===0&&dy>28)||(st===1&&Math.hypot(dx,dy)>28)){ if(SC.busy)return; p0=null; SC.packMoved=true; packStep(); }   // 待ちの間のなぞりは、明けてから効く
  });
  pack.addEventListener("pointerup",()=>{ p0=null; });
  pack.addEventListener("dragstart",e=>e.preventDefault());
  CL.kFlipPk=false; SC.el.querySelectorAll(".k3d").forEach(k3dBindOne);   // 破ったあとだけ動く(k3dBindOne が .pk-slot.st2 を見る)
  sndUi("tap");
}
/**
 * パックの包みの形(→docs/14 §14.60・§14.172): 上下の端は圧着のギザギザ。上の部分(top)と本体(body)は同じ大きさで重ね、
 * 左の切り込みから右上へ斜めに走る破れ目(ギザギザ)で分ける。破ると top が破れ目からちぎれて飛ぶ
 */
function packClip(part){
  const n=26, d=5, zig=(y0,dir)=>{ const p=[]; for(let i=0;i<=n;i++)p.push((i/n*100).toFixed(2)+"% "+(i%2?(dir>0?"calc("+y0+" + "+d+"px)":"calc("+y0+" - "+d+"px)"):y0)); return p; };
  const L=21, Rr=11, m=14, tear=[];          // 破れ目: 左 L% → 右 Rr%(高さ)。小さくジグザグ
  for(let i=0;i<=m;i++){ const x=i/m, y=L+(Rr-L)*x; tear.push((x*100).toFixed(2)+"% calc("+y.toFixed(2)+"% "+(i%2?"+ 3px":"- 2px")+")"); }
  tear[0]="7px calc("+L+"% + 0px)";          // 左の切り込み(V)の奥から破れ始める
  if(part==="top")return "polygon("+zig("0px",1).join(",")+",100% calc("+Rr+"% - 2px),"+tear.slice().reverse().join(",")+",0 calc("+L+"% - 6px))";
  return "polygon(0 calc("+L+"% + 6px),"+tear.join(",")+",100% calc("+Rr+"% - 2px),"+zig("100%",-1).reverse().join(",")+")";
}
/** パックを1段進める: 0 口から少し出ている → 1 引き出した → 2 破って中身が見えた → 監督室へ */
function packStep(){
  const K=SC.card; if(!K||SC.busy)return;
  const slot=SC.el.querySelector(".pk-slot"), msg=SC.el.querySelector(".pk-msg");
  if(K.stage===0){
    K.stage=1; slot.classList.replace("st0","st1"); slot.classList.add("om-"+K.shown);
    msg.innerHTML='<b class="pk-pull rip">RIP A PACK!<i>↗</i></b>';   // PULL と同じ表し方(→docs/14 §14.172)
    sndPull(); if(K.shown!=="W")setTimeout(()=>sndShimmer(K.shown==="L"),420);
    SC.promoT=K.promo?setTimeout(()=>SC.promote&&SC.promote(),TUNING.pack.promoMs):0;
    if(!K.promo){ SC.promote=null; SC.armA(); }
    SC.busy=true; setTimeout(()=>{ SC.busy=false; },550);
    return;
  }
  if(K.stage===1){
    if(SC.promote)SC.promote();                 // 昇格の前に破ったら、先に昇格させる
    if(SC.toA)SC.toA();
    K.stage=2; slot.classList.replace("st1","st2");
    if(K.r==="K"||K.r==="L")slot.classList.add("rip-"+K.r);   // ワールドクラス・レジェンドは破れ目に閃光(→docs/14 §14.173)
    sndTear();
    if(K.r==="L"){ SC.el.classList.add("glow-L"); setTimeout(sndFanfare,350); setTimeout(()=>sndShimmer(true),500); }
    else if(K.r==="K"){ SC.el.classList.add("glow-K"); setTimeout(()=>sndShimmer(false),350); }
    else setTimeout(()=>sndUi("ok"),300);
    msg.innerHTML='<b class="rar r-'+rarCls(K.c.rar||K.r)+'">'+RAR_TAG[K.c.rar||K.r]+'</b>'+(K.isNew?' <b class="new">NEW</b>':'')+(CL.S&&CL.S.fragLast?' <b class="new frg-hit">RECRUIT '+CL.S.fragLast.hit+'/'+CL.S.fragLast.of+'</b>':'')+   // フラグメントで引いたとき(→docs/48)
      '<br><span>'+nameOf(K.c)+' ・ '+clubOfCard(K.c)+'</span>';
    // 監督室へは、下の「TOUCH HERE」の周りを押したときだけ(カードをつまんで引っ張っても戻らない。→docs/14 §14.118・§14.172)
    const go=document.createElement("button"); go.className="pk-go"; go.dataset.sc="cardgo"; go.innerHTML="<small>TOUCH HERE</small>";
    msg.parentNode.appendChild(go);
    SC.cardGo=K.go; SC.next=null; SC.busy=true; setTimeout(()=>{ SC.busy=false; },700);
    return;
  }
}
/**
 * 排出のあと → 監督室(→docs/33 §33.15)。NEW のカードは「NEW SIGNING」の判子を押してから。
 * 赤い帯が画面を拭き取る間に監督室へ替わり、カードは縮みながら下の CARDS へ飛んで、CARDS が光って +1
 */
function packExit(f){
  const K=SC.card||{}, slot=SC.el.querySelector(".pk-slot"), cin=SC.el.querySelector(".pk-cardin");
  const calm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fly=()=>{
    const r=cin?cin.getBoundingClientRect():null, st=slot&&slot.querySelector(".pk-stamp");
    let gh=null;
    // 飛ぶカードは、いまのカードを丸ごと写す(裏表と傾きの状態ごと)。中の絵の大きさは「場面の中のカード」の指定で決まるので、
    // 写しは場面の中(#scene)に置いて同じ指定を効かせる。監督室へ替わるときに場面は消えるので、その直前に #club へ移す(→docs/33 §33.15)
    if(r&&!calm){ gh=cin.cloneNode(true); gh.classList.add("pk-ghost");
      if(st)gh.appendChild(st.cloneNode(true));
      cin.style.visibility="hidden"; if(st)st.style.visibility="hidden";   // 本物は隠す(写しと2枚に見えないように)
      Object.assign(gh.style,{ right:"auto", bottom:"auto", left:r.left+"px", top:r.top+"px", width:r.width+"px", height:r.height+"px" }); }   // inset を使うと left・top が消える
    const band=document.createElement("div"); band.className="pk-wipe"; band.innerHTML="<i></i><i></i><i></i>";
    document.body.appendChild(band); if(gh)SC.el.appendChild(gh);
    sndPull();
    setTimeout(()=>{
      SC.card=null; SC.busy=false; f();
      if(gh){ const club=document.getElementById("club"); (club||document.body).appendChild(gh); }   // 監督室を描き直したあとに移す(場面の中の写しは、場面が消えても手元にある)
      const tb=document.querySelector('#club .tabbar [data-v="cards"]');
      const got=()=>{ if(!tb)return; tb.classList.add("got"); const pl=document.createElement("b"); pl.className="tb-plus"; pl.textContent="+1"; tb.appendChild(pl);
        sndUi("ok"); setTimeout(()=>{ tb.classList.remove("got"); pl.remove(); },1200); };
      if(!gh){ got(); return; }
      if(!tb){ gh.classList.add("fade"); setTimeout(()=>gh.remove(),400); return; }
      const t=tb.getBoundingClientRect(), dx=t.left+t.width/2-(r.left+r.width/2), dy=t.top+t.height/2-(r.top+r.height/2), k=Math.max(0.06,26/r.width);
      gh.animate([{ transform:"none", opacity:1 },{ transform:"translate("+(dx*0.35).toFixed(0)+"px,"+(dy*0.1-40).toFixed(0)+"px) scale(.62) rotate(-6deg)", opacity:1, offset:.35 },
        { transform:"translate("+dx.toFixed(0)+"px,"+dy.toFixed(0)+"px) scale("+k.toFixed(3)+") rotate(-18deg)", opacity:.8 }],{ id:"pkFly", duration:520, easing:"cubic-bezier(.4,0,.8,.6)", fill:"forwards" });
      setTimeout(()=>{ gh.remove(); got(); },560);
    },300);
    setTimeout(()=>band.remove(),900);
  };
  if(K.isNew&&slot){
    const st=document.createElement("div"); st.className="pk-stamp"; st.innerHTML="<b>NEW SIGNING</b>"; slot.appendChild(st);
    setTimeout(sndStamp,170); setTimeout(fly,calm?300:820);
  } else fly();
}
function sndStamp(){ if(sndOk()){ noiseBurst(now(),0.09,0.55,"lowpass",420,220,0.7); noiseBurst(now()+0.02,0.05,0.25,"bandpass",1400,900,0.5); } }
function sndPull(){ if(sndOk())noiseBurst(now(),0.22,0.25,"bandpass",900,1400,0.4); }
function sndTear(){ if(sndOk()){ noiseBurst(now(),0.12,0.3,"highpass",1800,3200,0.5); noiseBurst(now()+0.08,0.16,0.22,"bandpass",2400,3000,0.45); } }
function sceneAct(act,b){
  if(act==="snd"){ sndUnlock(); sndSetOn(!SND.on); b.textContent=SND.on?"🔊 音あり":"🔇 音なし"; sndUi("ok"); return; }
  if(act==="cardgo"){ if(SC.busy||!SC.cardGo)return; sndUi("tap"); const f=SC.cardGo; SC.cardGo=null; SC.busy=true; packExit(f); return; }
  if(act==="flip"){
    if(SC.packMoved){ SC.packMoved=false; return; }   // なぞった直後のタップは数えない
    packStep();
  }
}

/**
 * 特別なコンビのカットイン(→docs/52 §52.2)。レアKP と同じ帯に、メンバー2〜3人の絵を並べる。試合ごとに1回。タッチで飛ばせる
 *   D … COMBOS の特別なコンビ / side … "A" なら相手
 */
function mateCutIn(D,side,ms,fn){
  const old=document.querySelector(".cutin"); if(old)old.remove();
  const cs=D.ids.map(id=>CARDS[id]).filter(Boolean);
  const el=document.createElement("div");
  el.className="cutin mate"+(side==="A"?" opp":"");
  { const inMatch=typeof G!=="undefined"&&G.M&&typeof bandColor==="function";
    el.style.setProperty("--tc",inMatch?bandColor(side):"#d0102f"); }
  el.innerHTML='<div class="ci-band"><i class="ci-line"></i><div class="ci-mates n'+cs.length+'">'+
    cs.map((c,i)=>{ const img=typeof artSrc==="function"?artSrc(c,"play"):null; return img?'<img src="'+img+'" alt="" style="animation-delay:'+(0.1+i*0.12).toFixed(2)+'s">':''; }).join("")+'</div>'+
    '<div class="ci-tx"><small>'+(side==="A"?"相手の ":"")+'SPECIAL COMBO</small><b>'+D.name+'</b>'+
    '<i>'+cs.map(nameOf).join(' ・ ')+'</i></div></div>';
  let done=false;
  const end=()=>{ if(done)return; done=true; el.classList.add("out"); setTimeout(()=>{ el.remove(); if(fn)fn(); },260); };
  el.addEventListener("pointerdown",end);
  document.body.appendChild(el);
  if(typeof sndShimmer==="function")sndShimmer(false);
  setTimeout(end,ms||TUNING.calls.mateMs);
}
/**
 * レアKP のカットイン(→docs/11 §11.6)。斜めの帯が横切り、選手の絵・固有名・技を見せる。タッチで飛ばせる。
 *   c … カード / side … "A" なら相手(帯が逆から来る) / ms … 長さ / fn … 終わったら
 */
function cutIn(c,side,ms,fn){
  const R=rareOfCard(c); if(!R){ if(fn)fn(); return; }
  const old=document.querySelector(".cutin"); if(old)old.remove();
  const sk=c.skill?SKILLS[c.skill]:null, mv=R.mv?RARE_MOVES[R.mv]:null, img=typeof artSrc==="function"?artSrc(c,"play"):null;
  const el=document.createElement("div");
  el.className="cutin r-"+rarCls(c.rar)+(side==="A"?" opp":"");
  { const inMatch=typeof G!=="undefined"&&G.M&&typeof bandColor==="function"&&!(document.getElementById("club")||{classList:{contains:()=>false}}).classList.contains("on");
    el.style.setProperty("--tc",inMatch?bandColor(side):(typeof CL!=="undefined"&&CL.S&&typeof myTeam==="function"?myTeam(CL.S).color:"#d0102f")); }   // 帯はチームの色(→docs/45 §45.10)
  el.innerHTML='<div class="ci-band"><i class="ci-line"></i>'+(img?'<img src="'+img+'" alt="">':'')+
    '<div class="ci-tx"><small>'+(side==="A"?"相手の ":"")+'RARE KP ・ ★5</small><b>'+R.name+'</b>'+
    '<i>'+nameOf(c)+(sk?' ・ '+sk.label+'の極み':'')+'</i>'+(mv?'<em>技: '+mv.label+'</em>':'')+'</div></div>';
  let done=false;
  const end=()=>{ if(done)return; done=true; el.classList.add("out"); setTimeout(()=>{ el.remove(); if(fn)fn(); },260); };
  el.addEventListener("pointerdown",end);
  document.body.appendChild(el);
  if(typeof sndShimmer==="function")sndShimmer(c.rar==="L");
  setTimeout(end,ms||TUNING.rare.cutMs);
}
