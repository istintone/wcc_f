/* =========================================================================
   wcc_f — 設定とデータ(→docs/01 §1.4・§1.5)
   ・実名パック: JSON ファイルを選んで読み込む。**その端末の中だけ**に保存し、表示名を差し替える
     (本体には実名を入れない。fetch で取りに行かない)
   ・セーブの書き出し / 読み込み: 機種変更やブラウザのデータ消去に備える
   ========================================================================= */

const PACK_KEY="wcc_f.pack.v1";
/** テーマ(→docs/07 §7.8)。色は theme.css のトークンで決まる。ここは名前と体のクラスだけ */
// 既定は wr(オーナーのイメージに一番近い。→docs/14 §14.20)。bk は th-wr の形をそのまま使い、色の組だけを暗くする(body に th-wr と th-bk の両方を付ける)
// 2026-11-24: テーマはホワイト × レッドだけにする(オーナー)。ほかのテーマの CSS は残してあるが選べない(→docs/14 §14.145)
const THEMES={ wr:"ホワイト × レッド" };
const THEME_DEFAULT="wr";
const THEME_KEY="wcc_f.theme.v3";            // 既定を wr に戻したので、前の保存(起動のたびに bk が書かれていた)は読まない
function applyTheme(id){
  if(!THEMES[id])id=THEME_DEFAULT;
  Object.keys(THEMES).forEach(k=>document.body.classList.toggle("th-"+k,k===id));
  if(id==="bk")document.body.classList.add("th-wr");
  document.body.classList.toggle("th-wl",id==="wr");   // 白 × レッドだけに掛ける作り込み(white.css。→docs/14 §14.21)
  if(typeof LOGO_IMG!=="undefined"&&LOGO_IMG.wm)document.body.style.setProperty("--logo-wm",'url("'+(id==="wr"?LOGO_IMG.wmk:LOGO_IMG.wm)+'")');   // 監督室の地の透かし(暗い地は白・明るい地は黒。→docs/14 §14.19)
  return id;
}
/** 選んだときだけ保存する(起動のたびには書かない。既定を変えたときに前の既定が残らないように) */
function saveTheme(id){ try{ localStorage.setItem(THEME_KEY,id); }catch(e){} }
function storedTheme(){ try{ return localStorage.getItem(THEME_KEY)||THEME_DEFAULT; }catch(e){ return THEME_DEFAULT; } }

/** 実名パックの形を確かめる。{ names:{カードid:名前}, teams:{クラブid:{name}} } */
function checkPack(d){
  if(!d||typeof d!=="object"||(typeof d.names!=="object"&&typeof d.art!=="object"))return "形が違う(names か art が要る)";
  d.names=d.names||{}; d.teams=d.teams||{};
  const n=Object.keys(d.names).filter(id=>CARDS[id]&&typeof d.names[id]==="string").length+Object.keys(d.art||{}).filter(id=>CARDS[id]).length;   // 絵だけのパックも読める(→docs/41)
  if(!n)return "このゲームのカードに当てはまる名前・絵が1つも無い";
  return null;
}
/** パックを足し合わせる(後ろのものが上書き)。名前・クラブ・生年月日・絵をセットで持つ(→docs/42 §42.3) */
function mergePack(a,b){
  const o={ names:Object.assign({},a&&a.names), teams:Object.assign({},a&&a.teams), births:Object.assign({},a&&a.births), art:Object.assign({},a&&a.art), story:Object.assign({},a&&a.story), uniques:Object.assign({},a&&a.uniques) };
  if(b){ Object.assign(o.names,b.names||{}); Object.assign(o.teams,b.teams||{}); Object.assign(o.births,b.births||{}); Object.assign(o.story,b.story||{}); Object.assign(o.uniques,b.uniques||{});
    for(const id in b.art||{})o.art[id]=Object.assign({},o.art[id],b.art[id]); }
  return o;
}
/* 端末への保存は IndexedDB(数百MB まで入る。localStorage は 5MB ほどで、1000人分の絵は入らない)。使えないときだけ localStorage */
const PACK_DB="wcc_f.pack", PACK_ST="p";
function packDb(){ return new Promise((ok,ng)=>{ setTimeout(()=>ng(new Error("timeout")),4000);   // 返事が無い端末では localStorage へ
  try{ const r=indexedDB.open(PACK_DB,1); r.onupgradeneeded=()=>r.result.createObjectStore(PACK_ST); r.onsuccess=()=>ok(r.result); r.onerror=()=>ng(r.error); }catch(e){ ng(e); } }); }
async function packSave(d){
  try{ const db=await packDb(); await new Promise((ok,ng)=>{ const t=db.transaction(PACK_ST,"readwrite"); d?t.objectStore(PACK_ST).put(d,"pack"):t.objectStore(PACK_ST).delete("pack"); t.oncomplete=ok; t.onerror=()=>ng(t.error); });
    try{ localStorage.removeItem(PACK_KEY); }catch(e){} return true; }
  catch(e){ try{ if(d)localStorage.setItem(PACK_KEY,JSON.stringify(d)); else localStorage.removeItem(PACK_KEY); return true; }catch(e2){ return false; } }
}
async function packLoad(){
  try{ const db=await packDb(); const v=await new Promise((ok,ng)=>{ const r=db.transaction(PACK_ST).objectStore(PACK_ST).get("pack"); r.onsuccess=()=>ok(r.result||null); r.onerror=()=>ng(r.error); }); if(v)return v; }catch(e){}
  try{ const t=localStorage.getItem(PACK_KEY); return t?JSON.parse(t):null; }catch(e){ return null; }
}
/** いま流し込んでいるパック(足し合わせの元) */
let PACK_NOW=null;
/** パックを PACK に流し込む(前のパックの名前は消す) */
function applyPack(d){
  for(const k of Object.keys(PACK.names))delete PACK.names[k];
  for(const k of Object.keys(PACK.teams))delete PACK.teams[k];
  for(const k of Object.keys(PACK.art))delete PACK.art[k];
  for(const k of Object.keys(PACK.story||{}))delete PACK.story[k];
  for(const k of Object.keys(PACK.uniques||{}))delete PACK.uniques[k];
  if(!d){ uniqNames(); return 0; }
  // 固有タグの実在の呼び名(→docs/23 §23.14)。文字だけ受け取る
  for(const id in d.uniques||{})if(CARDS[id]&&TAGS["u_"+id]&&typeof d.uniques[id]==="string")PACK.uniques[id]=d.uniques[id].slice(0,30);
  uniqNames();
  // レジェンドの軌跡の台本(→docs/50)。STEP ごとの文字だけ受け取る
  for(const id in d.story||{}){ const v=d.story[id]; if(!CARDS[id]||!v||!Array.isArray(v.steps))continue;
    PACK.story[id]={ invite:String(v.invite||"").slice(0,200), again:String(v.again||"").slice(0,200),
      steps:v.steps.slice(0,5).map(x=>({ label:String((x&&x.label)||"").slice(0,20), pre:String((x&&x.pre)||"").slice(0,200), post:String((x&&x.post)||"").slice(0,200) })) }; }
  // 実在選手に似せた絵(→docs/41)。data:image の文字だけ受け取る
  for(const id in d.art||{}){ const a=d.art[id]; if(!CARDS[id]||!a||typeof a!=="object")continue; const o={};
    for(const k of ["stand","play","goal"])if(typeof a[k]==="string"&&/^data:image\/(webp|png|jpeg);base64,/.test(a[k]))o[k]=a[k];
    if(o.play&&Array.isArray(a.ball)&&a.ball.length===3&&a.ball.every(Number.isFinite))o.ball=a.ball.slice();   // プレイ絵に描き込まれたボールの場所(→docs/80 §80.2)
    if(Object.keys(o).length)PACK.art[id]=o; }
  let n=0;
  for(const id in d.names)if(CARDS[id]&&typeof d.names[id]==="string"){ PACK.names[id]=d.names[id]; n++; }
  for(const id in d.teams)if(TEAMS[id]&&d.teams[id]&&typeof d.teams[id].name==="string"){
    PACK.teams[id]={ name:d.teams[id].name };
    const e=d.teams[id].emblem; if(e&&typeof e==="object"&&Array.isArray(e.parts))PACK.teams[id].emblem=e;   // エンブレム(→docs/27 §27.13)
  }
  return n;
}
/** 起動時: 端末に保存したパックがあれば流し込む */
function loadStoredPack(){
  if(typeof PACK_EMBED!=="undefined")return 0;   // 手元版(build.py --real)は埋め込んだパックが新しい。前に保存した古いパックで上書きしない
  packLoad().then(d=>{ if(!d||checkPack(d))return; PACK_NOW=d; applyPack(d);
    if(typeof CL!=="undefined"&&CL.S&&document.getElementById("club").classList.contains("on"))showClub(true); });
  return 0;
}
const packActive=()=>Object.keys(PACK.names).length>0||Object.keys(PACK.art).length>0;

/** ファイルを文字列で読む(file:// でも動く。fetch は使わない) */
function readFileText(file){
  return new Promise((ok,ng)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>ng(r.error); r.readAsText(file); });
}
/** 文字列をファイルとして保存させる。保存できない端末(古い iOS など)では、画面に出してコピーしてもらう */
function saveText(name,text){
  try{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([text],{ type:"application/json" }));
    a.download=name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    return true;
  }catch(e){ return false; }
}

/* ---- 画面(クラブハウスの下の「設定・データ」) ---- */

function settingsHtml(){
  if(!CL.set)return '<footer class="cft"><button class="btn btn-lite" data-act="set">設定・データ</button></footer>';
  const S=CL.S, kb=(JSON.stringify(S).length/1024).toFixed(1);
  return '<section class="card set"><h3>SETTINGS <button class="xb" data-act="set" aria-label="閉じる">×</button></h3>'+
    // 音: 効果音と BGM を別々に(→docs/14 第4弾)
    '<h4>音</h4><div class="tabs"><button class="tab'+(SND.on?' on':'')+'" data-act="sndtoggle">効果音 '+(SND.on?'あり':'なし')+'</button>'+
      '<button class="tab'+(BGM.on?' on':'')+'" data-act="bgmtoggle">BGM '+(BGM.on?'あり':'なし')+'</button></div>'+
    // 秘書のおすすめ(準備の ◆ と黄色の ADVICE)。準備の画面から移した(→docs/61 §61.2)
    '<h4>秘書</h4><div class="tabs"><button class="tab'+(S.briefOff?'':' on')+'" data-act="brieftg">おすすめ '+(S.briefOff?'なし':'あり')+'</button></div>'+
    // テーマの選択は出さない(ホワイト × レッドだけ。→docs/14 §14.145)
    '<h4>実名パック</h4>'+
    '<p class="dim">'+(packActive()?'読み込み済み(名前 '+Object.keys(PACK.names).length+'人 ・ 絵 '+Object.keys(PACK.art).length+'人)。この端末の中だけで使っている'
      :'未読み込み(偽名で表示中)。パックのファイル(.json)を選ぶと、この端末の中だけ実名と絵で表示する')+'</p>'+
    '<label class="btn btn-sub file">パックを読み込む(いくつでも足せる)<input type="file" multiple accept=".json,application/json" data-file="pack"></label>'+
    (packActive()?'<button class="btn btn-sub" data-act="unpack">パックを外す(偽名に戻す)</button>':'')+
    '<h4>セーブ</h4>'+
    '<p class="dim">第'+S.term+'任期 '+S.played+'試合目 ・ カード '+Object.keys(S.coll).length+'種 ・ '+kb+' KB。'+
      'ブラウザのデータを消すとセーブも消える。機種変更の前は書き出しておく</p>'+
    '<button class="btn btn-sub" data-act="export">セーブを書き出す(ファイル)</button>'+
    '<button class="btn btn-sub" data-act="copy">セーブをコピーする(テキスト)</button>'+
    '<label class="btn btn-sub file">セーブを読み込む(ファイル)<input type="file" accept=".json,application/json,text/plain" data-file="save"></label>'+
    (CL.setMsg?'<p class="hint">'+CL.setMsg+'</p>':'')+
    (CL.copyText?'<textarea class="cp" readonly>'+CL.copyText.replace(/</g,"&lt;")+'</textarea>':'')+
    (rawBad()?'<h4>退避したセーブ</h4><p class="dim">読めなかった前のセーブを、消さずに取ってある。書き出して保管するか、要らなければ消す</p>'+
      '<button class="btn btn-sub" data-act="exbad">退避したセーブを書き出す</button>'+
      '<button class="btn btn-sub" data-act="rmbad">退避したセーブを消す</button>':'')+
    '<h4>チュートリアル</h4><button class="btn btn-sub" data-act="tutreplay">チュートリアルをもう一度見る</button>'+
      (S&&!(S.tut&&S.tut.off)?'<button class="btn btn-sub" data-act="tutoff">チュートリアルを出さない</button>':'')+   // →docs/36
    '<h4>最初から</h4>'+
    '<button class="btn btn-sub" data-act="reset">'+(CL.armReset?"本当に最初からやり直す(セーブが消える)":"最初からやり直す")+'</button>'+
    '</section>';
}
function rawBad(){ try{ return CL.store.getItem(SAVE_BAD_KEY); }catch(e){ return null; } }
function settingsMsg(t){ CL.setMsg=t; showClub(true); }
function onSettingsClick(act,b){
  const S=CL.S;
  if(act==="tutoff"){ tutState(S).off=true; persist(S); showClub(true); return true; }   // SKIP はその場面だけになったので、全部止めるのはここ(→docs/36 §36.5)
  if(act==="tutreplay"){ tutReplay(S); persist(S); CL.set=false; CL.tab="home"; showClub(); return true; }
  if(act==="sndtoggle"){ sndUnlock(); sndSetOn(!SND.on); showClub(true); return true; }
  if(act==="bgmtoggle"){ sndUnlock(); bgmSetOn(!BGM.on); showClub(true); return true; }
  if(act==="theme"){ saveTheme(applyTheme(b.dataset.v)); showClub(true); return true; }
  if(act==="exbad"){
    settingsMsg(saveText("wcc_f-save-unreadable.json",rawBad()||"")?"書き出した: wcc_f-save-unreadable.json":"この端末ではファイルにできなかった");
    return true;
  }
  if(act==="rmbad"){ try{ [SAVE_BAD_KEY,SAVE_BAD_KEY+".1",SAVE_BAD_KEY+".2"].forEach(k=>CL.store.removeItem(k)); }catch(e){} settingsMsg("退避したセーブを消した"); return true; }
  if(act==="set"){ CL.alert=""; CL.set=!CL.set; CL.setMsg=""; CL.copyText=""; showClub(true); return true; }
  if(act==="unpack"){
    PACK_NOW=null; packSave(null);
    applyPack(null); settingsMsg("パックを外した(偽名に戻した)"); return true;
  }
  if(act==="export"){
    const name="wcc_f-save-t"+S.term+"-"+S.played+".json";
    settingsMsg(saveText(name,JSON.stringify(S))?"書き出した: "+name:"この端末ではファイルにできなかった。「コピーする」を使う");
    return true;
  }
  if(act==="copy"){
    const t=JSON.stringify(S);
    CL.copyText=t;
    settingsMsg("下の欄の文字がセーブ。メモ帳などに貼って保存する");   // 先に欄を出す(許可待ちで止まらない)
    try{ navigator.clipboard.writeText(t).then(()=>settingsMsg("コピーした。メモ帳などに貼って保存する"),
      ()=>settingsMsg("下の欄を長押しして全部選び、コピーする")); }
    catch(e){ settingsMsg("下の欄を長押しして全部選び、コピーする"); }
    return true;
  }
  return false;
}
/** ファイルが選ばれたとき(パック / セーブ) */
async function onSettingsFile(input){
  const f=input.files&&input.files[0], kind=input.dataset.file;
  if(!f)return;
  if(kind==="pack"){
    // 選んだファイルを全部、今のパックに足す(名前・絵をセットで。→docs/42 §42.3)
    let d=PACK_NOW, n=0;
    for(const file of input.files){
      let x=null; try{ x=JSON.parse(await readFileText(file)); }catch(e){}
      const bad=checkPack(x); if(bad){ settingsMsg(file.name+" を読み込めなかった: "+bad); return; }
      d=mergePack(d,x); n++;
    }
    PACK_NOW=d; applyPack(d);
    const ok=await packSave(d);
    settingsMsg("パックを読み込んだ("+n+"ファイル ・ 名前 "+Object.keys(PACK.names).length+"人 ・ 絵 "+Object.keys(PACK.art).length+"人)"+(ok?"":"。端末に保存できなかったので、次に開いたときは読み込み直す"));
    return;
  }
  let text="";
  try{ text=await readFileText(f); }catch(e){ settingsMsg("ファイルを読めなかった"); return; }
  {
    const box={ v:text, getItem(){ return this.v; }, setItem(){}, removeItem(){} };
    const L=loadCareer(box);
    if(!L){ settingsMsg("セーブを読み込めなかった(形が違うか、壊れている)"); return; }
    CL.S=L; CL.W=worldOf(L); CL.msg=[]; CL.sel=null;
    persist(L);
    settingsMsg("セーブを読み込んだ(第"+L.term+"任期 "+L.played+"試合目)");
  }
}
