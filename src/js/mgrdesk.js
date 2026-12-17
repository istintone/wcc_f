/* =========================================================================
   MANAGER の1ページ(→docs/65 §65.26): 監督証・秘書の写真・ノート・トロフィーの棚・率いたクラブ・下の紙。
   くわしい中身は紙を押して窓で開く(CL.sub.mgr。"pro" が閉じた状態)
   ========================================================================= */
const MD_IC={
  rv:'<path d="M3 4l9 8M21 4l-9 8M5 20l7-8 7 8"/><circle class="r" cx="12" cy="12" r="3.2"/>',
  frag:'<path class="r" d="M12 2l5 6-5 14-5-14z"/><path d="M12 2l5 6-5 14-5-14zM7 8h10"/>',
  leg:'<path d="M6 21V4M6 4h12l-3 4 3 4H6"/><path class="r" d="M10.500 6l.9 1.600 1.800.2-1.300 1.200.4 1.800-1.800-.9-1.600.9.300-1.800-1.300-1.200 1.800-.2z"/>',
  set:'<path d="M4 7h16M4 12h16M4 17h16"/><g class="r"><circle cx="9" cy="7" r="2.4"/><circle cx="15" cy="12" r="2.4"/><circle cx="7" cy="17" r="2.4"/></g>' };
const mdGo=(v,c,h)=>'<button class="'+c+'" data-act="sub" data-k="mgr" data-v="'+v+'">'+h+'</button>';
/** ノートの区分ごとの、見つけた数 */
function mdNoteN(S){
  const N=Object.assign({},S.note||{}), all=noteAll(); for(const c of S.career||[])N["mt:"+c.title]=N["mt:"+c.title]||{};
  return NOTE_CAT.map(([k,l])=>[l,all[k].filter(id=>N[id]).length]);
}
function managerTabHtml(){
  const S=CL.S, m=S.mgr||{ name:"—" }, T=myTeam(S), d=CL.draft||(CL.draft={}), all=S.career.reduce((a,c)=>({ w:a.w+c.w, d:a.d+c.d, l:a.l+c.l }),{ w:0, d:0, l:0 });
  if(!S.termOver){ all.w+=S.rec.w; all.d+=S.rec.d; all.l+=S.rec.l; }
  const full=mgrArt(m.av,"full"), se=secOf(S), sf=secArt(se.id,"full"), lv=secLv(S), n=TUNING.sec.lv.length;
  // 名前と絵の編集は ✎ ひとつ(→docs/14 §14.212)
  const name=CL.mEdit?'<span class="mg-edit"><input data-f="mname" maxlength="12" value="'+embEsc(d.mname!=null?d.mname:m.name)+'"><button class="btn btn-main" data-act="mrename">決定</button></span>':'<b class="nm'+([...m.name].length>7?' s':'')+'">'+embEsc(m.name)+'</b>';
  const id='<section class="md-p md-id"><div class="tp">'+(full?'<img class="fc" src="'+full+'" alt="">':'')+'<div class="bd"><span class="lc">MANAGER</span>'+name+
      (CL.mEdit?'':'<span class="cl">'+emblemSvg(T,24)+'<b>'+embEsc(T.name)+'</b></span>'+mgrTitleChip(S))+'</div>'+(CL.mEdit?'':'<button class="ebtn" data-act="medit" aria-label="名前と絵を変える">✎</button>')+'</div>'+
    (CL.mEdit?mgrAvPickHtml(m.av|0,"mav")+foldBtn("medit",true):'')+
    recRowHtml([[all.w,"勝"],[all.d,"分"],[all.l,"敗"],[S.titles.length,"タイトル"],[payTxt(S.pay!=null?S.pay:0),"年俸(億)"]])+'</section>';
  const sec=mdGo("sec","md-p md-pol",'<span class="im">'+(sf?'<img src="'+sf+'" alt="">':'')+'</span><b>'+se.name+'</b><u>'+Array.from({ length:n },(_,i)=>'<i class="'+(i<lv?'on':'')+'"></i>').join("")+'</u>');
  const note=mdGo("note","md-p md-nt",dkHead("NOTE")+'<span class="g">'+mdNoteN(S).map(([l,c])=>'<span>'+l+'<b'+(c?'':' class="z"')+'>'+c+'</b></span>').join("")+'</span>');
  const has=new Set(S.titles.map(trophyKey)), won=TROPHY_ORDER.filter(k=>has.has(k)).slice(0,7), rest=TROPHY_ORDER.filter(k=>!has.has(k)).slice(0,Math.max(0,7-won.length));
  const tro=mdGo("tro","cshelf tr",'<b class="lbx">TROPHIES</b><span class="rw">'+won.map(k=>trophyIconSvg(k,true)).join("")+rest.map(k=>'<i>'+trophyIconSvg(k,false)+'</i>').join("")+'</span><span class="sh"></span>');
  // 率いたクラブ: 新しい任期から3つ。杯はその任期に獲った大会
  const cr=S.career.slice(-3).reverse().map(c=>{ const ks=[...new Set(S.titles.filter(t=>t.term===c.term).map(trophyKey))].sort((a,b)=>TROPHY_ORDER.indexOf(a)-TROPHY_ORDER.indexOf(b)).slice(0,3);
    return '<span class="r"><i>'+c.term+'</i>'+(c.club?careerEmb(c.club,38):'<em></em>')+'<span><b>'+embEsc(c.club?c.club.name:titleOf(c.title).name)+'</b><small>'+(c.club?titleOf(c.title).name+'　':'')+c.w+'-'+c.d+'-'+c.l+'</small></span><span class="tz">'+ks.map(k=>trophyIconSvg(k,true)).join("")+'</span></span>'; }).join("");
  const low=[["rv","RIVALS"]].concat(fragMgrHtml()?[["frag","FRAGMENTS"]]:[],storyMgrHtml()?[["leg","LEGACY"]]:[],[["set","SETTINGS"]]);
  return '<div class="md">'+trophyDefs()+id+'<div class="md-2">'+sec+note+'</div>'+tro+
    (cr?mdGo("rec","md-p md-cr",dkHead("CAREER")+cr):'')+
    '<div class="md-lw">'+low.map(([k,l])=>mdGo(k,"md-p",'<svg viewBox="0 0 24 24">'+MD_IC[k]+'</svg><b>'+l+'</b>')).join("")+'</div></div>';
}
/** 紙を押して開く中身 */
function mgrSubModalHtml(){
  const X={ sec:["SECRETARY",secClubHtml], note:["COACHING NOTE",noteHtml], tro:["CAREER TROPHIES",()=>trophyShelfHtml()], rec:["CAREER",()=>careerHtml()+hofHtml()], rv:["RIVALS",rvHtml],
    frag:["FRAGMENTS",fragMgrHtml], leg:["LEGACY",storyMgrHtml], set:["SETTINGS",()=>{ CL.set=true; return settingsHtml(); }] }[CL.sub.mgr];
  return X?dkModal(X[0],'data-act="sub" data-k="mgr" data-v="pro"',X[1]()||'<section class="card"><p class="dim">—</p></section>'):"";
}
