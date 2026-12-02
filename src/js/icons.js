/**
 * 線のアイコン(→docs/45 §45.7)。下のメニュー(TAB_ICON)と同じ描き方: 24 の枠・線 1.8・角は丸め。
 * 画面の中の絵文字は、画面に出た瞬間にこの線のアイコンへ差し替える(icoWatch)。文の中身(試合の外の仕組みが作る文)は絵文字のまま。
 * 動物占いの動物と ★☆ は差し替えない(内容そのもの・評価の星)
 */
const ICO={
  trophy:'<path d="M7 4h10v4a5 5 0 01-10 0z"/><path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  medal:'<path d="M8 3h8l-2 6h-4z"/><circle cx="12" cy="15" r="5.5"/><path d="M12 12.4l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/>',
  crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/><path d="M5 21h14"/>',
  tag:'<path d="M3 12V5a1 1 0 011-1h7l9 9-7 7-9-9z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
  chat:'<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  mega:'<path d="M4 10v4h3l7 4V6l-7 4z"/><path d="M17 9a4 4 0 010 6M19.5 7a7 7 0 010 10"/>',
  report:'<path d="M9 3h6l1 3H8z"/><path d="M7 5H5v16h14V5h-2"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  mail:'<path d="M3 6h18v12H3z"/><path d="M3 7l9 6 9-6"/>',
  shield:'<path d="M12 3l7 3v6c0 4.2-3 7.5-7 9-4-1.5-7-4.8-7-9V6z"/>',
  ball:'<circle cx="12" cy="12" r="9"/><path d="M12 8l3.8 2.8-1.5 4.4H9.7L8.2 10.8z"/><path d="M12 3v5M15.8 10.8l4.6-1.5M14.3 15.2l2.8 4M9.7 15.2l-2.8 4M8.2 10.8L3.6 9.3"/>',
  boot:'<path d="M6 4l5 2-4 8-3-2z"/><path d="M8 10l9 4c2 1 3 3 2 5H7z"/>',
  injury:'<path d="M12 7v10M7 12h10"/><rect x="3.5" y="3.5" width="17" height="17"/>',
  pen:'<path d="M15 4l5 5L9 20H4v-5z"/><path d="M13 6l5 5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  sndOn:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9.5a3.5 3.5 0 010 5M19 7a7 7 0 010 10"/>',
  sndOff:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l4 5M21 9.5l-4 5"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>',
  down:'<path d="M12 5v14M6 13l6 6 6-6"/>',
  right:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  star:'<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.4 9.3l6-.7z"/>',
  spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>',
  person:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20.5c.8-4.2 3.6-6.5 7-6.5s6.2 2.3 7 6.5"/>',
  mgr:'<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.8-4.2 3.6-6.5 7-6.5s6.2 2.3 7 6.5"/><path d="M12 14l-1.3 2.2L12 20l1.3-3.8z"/>',
  tap:'<path d="M9 11V5a1.5 1.5 0 013 0v6"/><path d="M12 10.5a1.5 1.5 0 013 0V12a1.5 1.5 0 013 0v3c0 3-2 6-6 6s-5-2-6.5-4.5L4 13.5a1.4 1.4 0 012.3-1.6L9 14.5"/>',
  paper:'<path d="M4 5h13v14H6a2 2 0 01-2-2z"/><path d="M17 8h3v9a2 2 0 01-2 2"/><path d="M7 9h7M7 12h7M7 15h4"/>',
  link:'<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  deal:'<path d="M3 11l4-4 4 2 3-2 4 1 3 3"/><path d="M7 7l-1 6 5 5 2-1 2 1 3-4"/><path d="M11 9l-2 4 2 1"/>',
  ycard:'<rect x="7" y="4" width="10" height="16" rx="1" fill="#e0a21b" stroke="none"/>',
  rcard:'<rect x="7" y="4" width="10" height="16" rx="1" fill="#d0102f" stroke="none"/>'
};
/** アイコン1つ(svg の文字列)。tone … ""(黒・文字の色)/ "g"(金)/ "r"(赤) */
const ico=(name,tone)=>ICO[name]?'<svg class="ei'+(tone?" ei-"+tone:"")+'" viewBox="0 0 24 24" aria-hidden="true">'+ICO[name]+'</svg>':"";
/** 絵文字 → [アイコン, 色]。差し替えるのはこの表にあるものだけ */
const EMO_ICO={ "🏆":["trophy","g"],"🏅":["medal","g"],"🎖":["medal","g"],"👑":["crown","g"],"⭐":["star","g"],"🌟":["star","g"],"✨":["spark","g"],
  "🏷":["tag"],"💬":["chat"],"📣":["mega"],"📋":["report"],"🔎":["search"],"✉":["mail"],"🛡":["shield"],"⚽":["ball"],"👟":["boot"],
  "🩹":["injury","r"],"✚":["injury","r"],"✎":["pen"],"☰":["menu"],"🔊":["sndOn"],"🔇":["sndOff"],"⬆":["up","r"],"⬇":["down"],"➡":["right"],
  "👤":["person"],"👔":["mgr"],"👆":["tap"],"📰":["paper"],"🔗":["link"],"🤝":["deal"],"🟨":["ycard"],"🟥":["rcard"] };
const EMO_RE=new RegExp("("+Object.keys(EMO_ICO).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")\uFE0F?","gu");
/** 要素の下の文字のうち、表にある絵文字を線のアイコンに差し替える(属性・入力欄・svg の中は触らない) */
function icoize(root){
  if(!root||!root.ownerDocument&&root!==document)return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{ acceptNode:n=>{
    const p=n.parentNode; if(!p||/^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE)$/.test(p.nodeName)||p.closest&&p.closest("svg"))return NodeFilter.FILTER_REJECT;
    EMO_RE.lastIndex=0; return EMO_RE.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP; } });
  const hit=[]; while(w.nextNode())hit.push(w.currentNode);
  for(const n of hit){
    const span=document.createElement("span"); span.className="ei-t";
    span.innerHTML=n.nodeValue.replace(/[&<>]/g,c=>({ "&":"&amp;","<":"&lt;",">":"&gt;" })[c]).replace(EMO_RE,(m,k)=>ico(EMO_ICO[k][0],EMO_ICO[k][1]));
    n.parentNode.replaceChild(span,n);
  }
}
/** 画面に足された所を見張って差し替える(監督室・場面・知らせ・試合の実況) */
function icoWatch(){
  if(typeof MutationObserver==="undefined"||icoWatch.on)return; icoWatch.on=true;
  icoize(document.body);
  new MutationObserver(ms=>{ for(const m of ms){
    if(m.type==="characterData"){ const p=m.target.parentNode; if(p&&p.nodeType===1)icoize(p); continue; }
    for(const n of m.addedNodes){ if(n.nodeType===1)icoize(n); else if(n.nodeType===3&&n.parentNode)icoize(n.parentNode); } } })
    .observe(document.body,{ childList:true, subtree:true, characterData:true });
}
if(typeof document!=="undefined"){ if(document.body)icoWatch(); else document.addEventListener("DOMContentLoaded",icoWatch); }
