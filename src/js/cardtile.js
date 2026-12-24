/* =========================================================================
   wcc_f — 盤面の札の顔と名前(→docs/81)。試合の札(.cd)と、SQUAD・準備などの札(.sqc)で同じものを使う。見た目は cardtile.css
   顔は、選手の立ち姿の絵から頭と肩を切り出して覚えておく(絵ごとに1度だけ)。
   ========================================================================= */

const FACE={};   // 絵の src → 切り出した顔(data:)。作っている途中は null
/** 札の顔。まだ切り出していなければ、できたときに画面の札へ入れる */
function faceHtml(c){
  const src=artSrc(c,"stand")||artSrc(c,"play"); if(src&&FACE[src]===undefined)faceMake(src,c.id);
  return '<i class="tl-face" data-fc="'+c.id+'"'+(src&&FACE[src]?' style="background-image:url('+FACE[src]+')"':'')+'></i>';
}
/** いちばん上の行と、頭のあたりの中心から、頭と肩が入る幅で切り出す */
function faceMake(src,id){
  FACE[src]=null; const im=new Image(), K=TUNING.view.tile;
  im.onload=()=>{ const w=im.naturalWidth, h=im.naturalHeight, t=document.createElement("canvas"); t.width=w; t.height=h;
    const g=t.getContext("2d",{ willReadFrequently:true }); g.drawImage(im,0,0); const d=g.getImageData(0,0,w,h).data, on=(x,y)=>d[(y*w+x)*4+3]>150;
    const row=y=>{ let k=0; for(let x=0;x<w;x++)if(on(x,y))k++; return k; }; let top=0, bot=h-1; while(top<h-1&&row(top)<4)top++; while(bot>top&&row(bot)<4)bot--;
    const fh=Math.max(1,bot-top); let sx=0, n=0; for(let y=top;y<top+fh*0.3;y++)for(let x=0;x<w;x++)if(on(x,y)){ sx+=x; n++; }
    const cv=document.createElement("canvas"), k=K.w/(fh*K.see); cv.width=K.w; cv.height=K.h; const q=cv.getContext("2d"); q.imageSmoothingQuality="high";
    q.drawImage(im,K.w/2-(n?sx/n:w/2)*k,K.top-top*k,w*k,h*k); FACE[src]=cv.toDataURL("image/webp",0.9);
    document.querySelectorAll('.tl-face[data-fc="'+id+'"]').forEach(e=>{ e.style.backgroundImage="url("+FACE[src]+")"; }); };
  im.src=src;
}
/** 札の名前: 頭の「J.」などを省き、入りきらなければ幅を縮める */
function tileName(c){
  const K=TUNING.view.tile, s=nameOf(c).replace(/^[A-Za-zＡ-Ｚ]{1,2}[.．]/,""), g=tileName.g||(tileName.g=document.createElement("canvas").getContext("2d")); g.font="800 9px system-ui,sans-serif";
  const k=Math.min(1,Math.max(K.nmMin,K.nmW/g.measureText(s).width)); return '<span class="n"'+(k<1?' style="transform:scaleX('+k.toFixed(3)+')"':'')+'>'+s+'</span>';
}
