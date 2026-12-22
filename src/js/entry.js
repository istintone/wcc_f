/* =========================================================================
   入口の画面(→docs/74): 秘書の履歴書・監督証・オファーの契約書・クラブの登録書・スポンサーの企画書。
   操作(data-act)は前と同じ。クラス名は en- で始める
   ========================================================================= */
/** 赤い箔のシール(ギザギザの円・リボン・中に略称) */
function enSeal(t){
  let p=""; for(let i=0;i<48;i++){ const a=i*Math.PI/24, r=i%2?26:29; p+=(i?"L":"M")+(30+r*Math.cos(a)).toFixed(1)+" "+(30+r*Math.sin(a)).toFixed(1); }
  return '<svg class="en-seal" viewBox="0 0 60 60"><path d="M22 44 L16 60 L22 56 L26 60 L28 46Z M38 44 L44 60 L38 56 L34 60 L32 46Z" fill="#a50d26"/><path d="'+p+'Z" fill="#d0102f"/>'+
    '<circle cx="30" cy="30" r="21" fill="none" stroke="#fff" stroke-width=".8" stroke-dasharray="1.5 1.5"/><circle cx="30" cy="30" r="17" fill="none" stroke="#fff" stroke-width=".6"/>'+
    '<text x="30" y="34" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-style="italic" font-weight="700" font-size="11">'+embEsc(String(t||"").toUpperCase().slice(0,3))+'</text></svg>';
}
/** 署名欄(左にクラブ、右に監督)。act を押すと監督の署名が書かれる(teSign) */
function enSigs(club,short,act,attrs){
  return '<div class="en-sigs"><div class="en-sg"><i class="ln">'+teSignSvg(null,"club:"+club).replace('class="sg"','class="sg on"')+'</i>'+enSeal(short)+'<small>For the Club</small></div>'+
    '<button class="en-sg me" data-act="'+act+'"'+(attrs||'')+' aria-label="署名する"><i class="ln"><b>×</b>'+teSignSvg(CL.S)+'</i><i class="pn">'+TE_PEN+'</i><small>The Manager</small></button></div>'+
    '<p class="en-dt">Signed on the 1st of April, '+(2025+(CL.S.term||1))+'</p>';
}
/** 契約書の頭(番号・右の札・表題・副題) */
function enDocHead(no,tag,title,sub){
  return '<div class="en-no"><span>'+no+'</span>'+(tag?'<b>'+tag+'</b>':'')+'</div>'+
    '<h4 class="en-t">'+title+'</h4><div class="en-sub">'+sub+'</div>';
}

/* ---- 秘書の履歴書 ---- */
function enSecHtml(title){
  const S=CL.S;
  return '<div class="en">'+dkHead(title)+SECS.map((x,i)=>{
    const b=S.sec.bond[x.id]||0, t=TUNING.sec.lv; let lv=0; while(lv<t.length&&b>=t[lv])lv++;
    const f=secArt(x.id,"full"), on=S.sec.chosen&&S.sec.id===x.id;
    return '<button class="en-pp en-rs" data-act="secpick" data-v="'+x.id+'"><i class="clip"></i><span class="ph">'+(f?'<img src="'+f+'" alt="">':'')+'</span>'+
      '<span class="tx"><small>RESUME No.0'+(i+1)+'</small><b>'+x.name+'</b><i>「'+secHello(S,x.id)+'」</i><u>'+x.desc+'</u>'+(lv?'<u class="lv">'+SEC_LV_LABEL[lv]+'</u>':'')+'</span>'+
      '<span class="en-stamp'+(on?' on':'')+'">採用</span></button>'; }).join("")+'</div>';
}

/* ---- 監督証 ---- */
function enLicHtml(){
  const d=CL.draft||(CL.draft={}), av=d.av|0, f=mgrArt(av,"full");
  const ani=(()=>{ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d.birth||""); return m?aniOfDate(+m[1],+m[2],+m[3]):null; })();
  return '<div class="en">'+dkHead("LICENSE")+'<div class="en-pp en-lic"><div class="bar">MANAGER LICENSE<small>WCC/F ASSOCIATION</small></div>'+
    '<div class="body"><span class="face">'+(f?'<img src="'+f+'" alt="">':'')+'</span><div class="f">'+
      '<label>NAME<input data-f="mname" maxlength="12" value="'+embEsc(d.mname||"")+'" placeholder="山田 太郎"></label>'+
      '<label>BIRTH<input type="date" data-f="birth" value="'+embEsc(d.birth||"")+'"></label>'+
      (ani!=null?'<label>ANIMAL<span class="v">'+ANI_ICON[ani]+' '+ANIMALS[ani].name+'</span></label>':'')+'</div></div>'+
    (typeof MGR_ART==="undefined"?'':'<div class="avs">'+MGR_ART.map((x,i)=>'<button class="'+(i===av?'on':'')+'" data-act="licav" data-v="'+i+'"><img src="'+x.full+'" alt=""></button>').join("")+'</div>')+
    '<div class="no">No. '+String(hashStr("lic:"+(d.mname||""))%1000000).padStart(6,"0")+' ・ ISSUED '+(2025+(CL.S.term||1))+'</div></div>'+
    '<button class="en-issue" data-act="license">交付</button></div>';
}

/* ---- オファー(監督の契約書) ---- */
function enOfferDoc(o,i){
  const S=CL.S, R=OF_REGIONS.find(r=>r.id===o.region), rare=o.rare?OF_RARES.find(x=>x.id===o.rare):null, G=TUNING.grow.graph, v={};
  for(const a in o.graph)v[a]=o.graph[a]/G.max;
  const rw=(k,val,hi)=>'<div class="rw'+(hi?' hi':'')+'"><span>'+k+'</span><u>'+val+'</u></div>';
  const short=(o.short||clubAbbr(o.name||"FC")).toUpperCase().slice(0,3);
  return '<div class="en-doc'+(rare?' rare':'')+'">'+enDocHead('No. '+(2025+(S.term||1))+'/0'+(i+1)+' ・ '+R.name,'GRADE '+o.lv,'CONTRACT','of employment ・ head coach').replace('<h4','<span class="en-mono">'+short+'</span><h4')+
    '<p class="en-pre"><b>'+o.name+'</b> は <b>'+embEsc(S.mgr?S.mgr.name:"")+'</b> を監督として迎え、次の条件で契約を結ぶ。</p>'+
    (rare?'<p class="en-rare">'+rare.desc+'</p>':'')+
    '<div class="en-ar"><i>Art. 1 ― The Club</i>'+radarSvg([{ v, color:"#d0102f" }],{ cls:"en-rad" })+
      rw("所属",(countryOf(o)?countryOf(o)+' ':'')+OF_DIV_LABEL[o.div-1])+rw("ファン",(o.fans/10000).toFixed(1)+'万人')+rw("初めの資金",o.money+'億')+rw("スタジアム",TUNING.biz.stad[o.stad-1].name,R.fac==="stad")+'</div>'+
    '<div class="en-ar"><i>Art. 2 ― Facilities</i><div class="fac">'+["train","tact","lounge","med"].map(k=>'<span'+(R.fac===k?' class="hi"':'')+'>'+OF_FAC_NAME[k]+' <b>'+o.fac[k]+'</b></span>').join("")+'</div></div>'+
    '<div class="en-ar"><i>Art. 3 ― Objectives</i>'+rw("期待される獲得賞金",o.target+'億')+rw("オーナーの指令",misLevelTxt(o.misP))+'</div>'+
    enSigs(o.name,short,"offer",' data-i="'+i+'"')+'</div>';
}
function enOfferHtml(){ return '<div class="en">'+dkHead("OFFER")+offersOf(CL.S).map(enOfferDoc).join("")+'</div>'; }

/* ---- クラブの登録書(edit … CLUB の設定から) ---- */
function enRegHtml(edit){
  const S=CL.S, d=CL.draft||(CL.draft={});
  if(!d.c){ const nm=S.term>1?"":"アズーロFC"; d.c={ name:nm, short:"", town:TOWNS[(S.term-1)%TOWNS.length], color:"#1B4FD8", emb:{} }; }
  const c=d.c, name=c.name||"(クラブ名)", short=(c.short||clubAbbr(name)).toUpperCase().slice(0,3);
  const hues=EMB_CLASSIC.map(id=>embHueById(id));
  return '<div class="en">'+dkHead(edit?"CLUB SETTINGS":"CONTRACT")+'<div class="en-doc reg">'+
    enDocHead('No. '+(2025+(S.term||1))+'/01','TERM '+(S.term||1),'REGISTRATION','of a football club')+
    '<div class="en-ar"><i>Art. 1 ― Name</i><label>CLUB NAME<input data-f="cname" maxlength="10" value="'+embEsc(c.name)+'" placeholder="ミナト・ブルーズ"></label>'+
      '<label>SHORT<input class="en-ab" data-f="cshort" maxlength="3" value="'+embEsc(c.short)+'" placeholder="'+clubAbbr(name)+'"></label></div>'+
    '<div class="en-ar"><i>Art. 2 ― Colours</i><div class="ink">'+hues.map(h=>'<button class="'+(c.color===h.hex?'on':'')+'" data-act="ccolor" data-v="'+h.hex+'" style="--sw:'+h.hex+'" aria-label="'+h.name+'"></button>').join("")+'</div></div>'+
    '<div class="en-ar"><i>Art. 3 ― Crest</i><button class="en-crest" data-act="eeopen">'+embSvg("azr",name,88,{ color:c.color, design:c.emb, text:short })+'</button>'+
      (CL.eeOpen?emblemEditorHtml(c,name)+'<div class="en-auto"><button class="btn btn-sub" data-act="embauto">おまかせ</button></div>':'')+'</div>'+
    (edit?'<div class="ce-acts"><button class="btn btn-sub" data-act="cedit">やめる</button><button class="btn btn-main" data-act="csave">保存する</button></div>'
      :enSigs(name,short,"contract"))+'</div></div>';
}

/* ---- スポンサーの企画書 ---- */
function enSpHtml(first){
  const S=CL.S, Z=S.biz;
  return '<div class="en">'+dkHead("SPONSOR")+Z.offers.map((o,i)=>{ const ind=spIndOf(o.ind);
    return '<div class="en-fd"><div class="lg" style="background:'+spColors(o)[0]+'">'+spLogoSvg(o,true)+(o.rare?'<em>RARE</em>':'')+'<small>'+spStars(o.rank)+'</small></div>'+
      '<div class="sh"><b>'+o.name+'</b><i>'+ind.name+'</i><span>1試合 <u>'+o.pay.toFixed(2)+'億</u></span></div>'+
      '<div class="sh"><span class="rwd"><b>'+spItem(ind,o.rank)+'</b> '+spEffTxt(ind.eff,o.rank)+'('+spDur(ind,o.rank)+'試合)</span>'+
        (o.rare?'<span class="rwd"><b>オイルマネー</b> 金パックの率 ×'+TUNING.pack.oilK+'</span>':'')+'</div>'+
      '<div class="sh ms">'+o.ms.map(m=>'<span>'+missionTxt(m)+'</span>').join("")+'</div>'+
      '<button class="en-stamp" data-act="spsign" data-i="'+i+'">契約</button></div>'; }).join("")+
    (!first&&Z.sp?'<button class="btn btn-sub en-keep" data-act="spkeep">'+Z.sp.name+' との契約を続ける</button>':'')+'</div>';
}
