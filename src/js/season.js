/* =========================================================================
   SEASON の1ページ(→docs/65 §65.27): 日程のチケット・大会の一覧・順位表・得点王。
   チケットと得点王を押すと、全部の日程と賞の争いが窓で開く(CL.sub.sea。"top" が閉じた状態)。クラス名は sn- で始める
   ========================================================================= */
const snGo=(v,c,h)=>'<button class="'+c+'" data-act="sub" data-k="sea" data-v="'+v+'">'+h+'</button>';
const snEmb=(c,n)=>emblemSvg(c==="me"?myTeam(CL.S):Object.assign({ id:c },TEAMS[c]),n);
/** 日程のチケット: 終わった2試合はちぎれた半券、次の試合は赤い1枚、その先の2試合 */
function snRoadHtml(){
  const { past, fut }=schedRows(); if(!past.length&&!fut.length)return "";
  const pic=(r,n)=>r.opp&&TEAMS[r.opp]?snEmb(r.opp,n):r.comp!=="FR"?compLogo(r.comp,n,true):r.cup||r.slot?compLogo(r.cup||r.slot,n,true):'';
  const one=r=>{ const nx=r.next, o=nx&&!r.opp&&CL.fx?Object.assign({},r,{ opp:CL.fx.opp, home:CL.fx.home }):r, cp=schedComp(o.comp);
    return '<span class="sb'+(o.res?' past '+o.res:'')+(nx?' nx':'')+(!o.opp&&!o.res?' un':'')+'"><i class="h">'+(nx?'NEXT':cp)+'</i><i class="em">'+pic(o,nx?56:40)+'</i>'+
      (o.res?'<b>'+o.sc.replace(/ /g,"")+'</b>'+(o.pk?'<small>'+o.pk+'</small>':''):'<small>'+(nx?cp+(o.opp?' ':''):'')+(o.opp?(o.home?'H':'A'):o.comp!=="FR"?'?':'')+'</small>')+'</span>'; };
  return snGo("sched","sn-rd",past.slice(-2).concat(fut.slice(0,5-Math.min(2,past.length))).map(one).join(""));
}
/** 大会の一覧(1周の流れ。→docs/45 §45.17・docs/14 §14.222) */
function snCupsHtml(){
  const S=CL.S, stTxt={ wait:"—", in:"出場中", out:"敗退", quit:"棄権", won:"優勝" };
  const firstSlot=id=>SCHED.findIndex(x=>x[0]===id), lastSlot=id=>SCHED.map(x=>x[0]).lastIndexOf(id);
  const cupOrd=CUP_IDS.slice().sort((a,b)=>firstSlot(a)-firstSlot(b)), nextComp=S.termOver?null:cupOrd.find(id=>lastSlot(id)>=S.slot);
  return '<section class="md-p sn-cp">'+dkHead("COMPETITIONS")+'<table class="tbl cups">'+
    cupOrd.map(id=>{ const c=S.cups[id], past=SCHED.findIndex(x=>x[0]===id)<S.slot, ok=entryOk(S,id), fl=id===nextComp?"now":S.termOver||lastSlot(id)<S.slot?"done":"next";
      // 状態は札(→docs/45 §45.17): 出場中 = 赤 / 出場可能 = 赤の線 / 条件達成で出場・出場なし・棄権 = 灰 / 敗退 = 黒 / 優勝 = 金。押すと出場条件を知らせの帯で
      const k=c.st==="wait"?(past?"none":ok?"ok":"need"):c.st, lb={ none:"出場なし", ok:"出場可能", need:"条件達成で出場", in:"出場中", out:"敗退", quit:"棄権", won:"優勝" }[k]||stTxt[c.st];
      const txt='<button class="cp-st k-'+k+'" data-act="cupneed" data-v="'+id+'">'+lb+'</button>';
      return '<tr class="st-'+c.st+(c.st==="wait"&&!past&&ok?' ok':'')+' fl-'+fl+'"><td class="cp-fl"><i></i></td><td class="cp-gl">'+gradeTag(COMPS[id].grade)+compLogo(id,34,true)+'</td><td class="nm2">'+(c.rmap&&c.st!=="quit"?'<button class="lnk oppv" data-act="bracket" data-v="'+id+'">'+compNm(id)+'</button>':compNm(id))+'</td><td>'+txt+'</td></tr>'; }).join("")+
    '</table></section>';
}
/** 順位表。8クラブを全部出し、昇格・降格の境に線。クラブを押すとスカウティングレポート */
function snTableHtml(){
  const S=CL.S, L=S.league, order=sortTable(L.table), U=S.grade<3?TUNING.club.promoteRank:0, D=S.grade>1?TUNING.club.relegateRank:99;
  return '<section class="md-p sn-lt">'+dkHead(compNm("LG"))+order.map((id,i)=>{ const r=L.table[id], me=id==="me", gd=r.gf-r.ga;
    return (U&&i===U?'<hr>':'')+(i+1===D?'<hr class="dn">':'')+'<'+(me?'div':'button data-act="oppview" data-id="'+id+'"')+' class="lr'+(me?' me':'')+(i<U?' up':i+1>=D?' dn':'')+'"><i>'+(i+1)+'</i><span>'+snEmb(id,21)+'</span><span class="n">'+embEsc(clubName(id))+'</span><em>'+r.w+'-'+r.d+'-'+r.l+'</em><em>'+(gd>0?'+':'')+gd+'</em><b>'+r.pts+'</b></'+(me?'div':'button')+'>'; }).join("")+'</section>';
}
/** 得点王の争い。首位の選手の絵。押すとアシスト王・ゴールデンシューも */
function snScorerHtml(){
  const S=CL.S, R=awRace(S,"gl",4); if(!R.length)return "";
  const c=CARDS[R[0].id], a=artSrc(c,"play")||artSrc(c,"stand"), sh=x=>clubShort(x.club);
  return snGo("aw","md-p sn-sc",dkHead("TOP SCORER")+'<span class="ph">'+(a?'<img src="'+a+'" alt="">':'')+'</span><span class="kl">'+
    R.map((x,i)=>'<span class="'+(x.me?'me':'')+'"><i>'+(i+1)+'</i><u>'+nameOf(CARDS[x.id])+'</u><small>'+sh(x)+'</small><b>'+x.v+'</b></span>').join("")+'</span>');
}
const seasonHtml=()=>'<div class="md sn">'+snRoadHtml()+snCupsHtml()+snTableHtml()+snScorerHtml()+'</div>';
function seaSubModalHtml(){
  const X={ sched:["SCHEDULE",scheduleHtml], aw:["AWARDS",awardsHtml] }[CL.sub.sea];
  return X&&!CL.oppView&&!CL.brView?dkModal(X[0],'data-act="sub" data-k="sea" data-v="top"',X[1]()):"";
}
