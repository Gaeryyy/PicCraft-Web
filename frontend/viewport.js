function layout(){
  if($("studio").hidden)return;
  const s=Math.min((stage.clientWidth-32)/result.width,(stage.clientHeight-32)/result.height)*zoom;
  const w=result.width*s,h=result.height*s;
  tx=clamp(tx,-(stage.clientWidth+w)*.5+32,(stage.clientWidth+w)*.5-32);
  ty=clamp(ty,-(stage.clientHeight+h)*.5+32,(stage.clientHeight+h)*.5-32);
  Object.assign(paper.style,{width:w+"px",height:h+"px",left:((stage.clientWidth-w)/2+tx)+"px",top:((stage.clientHeight-h)/2+ty)+"px"});
  $("fit").textContent=Math.round(zoom*100)+"%";
}
new ResizeObserver(layout).observe(stage);
function fit(){zoom=1;tx=ty=0;layout();}
function scaleBy(factor,x=0,y=0){
  const next=clamp(zoom*factor,.25,8);
  tx=x+(tx-x)*next/zoom;ty=y+(ty-y)*next/zoom;zoom=next;layout();
}
$("minus").onclick=()=>scaleBy(.8);$("plus").onclick=()=>scaleBy(1.25);$("fit").onclick=fit;
stage.onwheel=e=>{
  e.preventDefault();const r=stage.getBoundingClientRect();
  scaleBy(e.deltaY>0?.9:1/.9,e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2);
};
function compareView(){
  original.hidden=!split&&!peek;
  result.style.visibility=peek?"hidden":"visible";
  result.style.clipPath=split?"inset(0 0 0 "+(position*100)+"%)":"none";
  original.style.clipPath=peek?"none":"inset(0 "+((1-position)*100)+"% 0 0)";
  $("divider").hidden=!split||peek;$("divider").style.left=position*100+"%";
  $("compare").classList.toggle("active",split);
  $("peek").classList.toggle("active",peek);updateTool();
}
$("compare").onclick=()=>{split=!split;compareView();};
function showOriginal(value){peek=value;compareView();}
$("peek").onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);showOriginal(true);};
$("peek").onlostpointercapture=()=>showOriginal(false);
window.onkeydown=e=>{
  if(e.code!=="Space"||$("studio").hidden||document.querySelector("dialog[open]")||e.target.matches("input,select,textarea"))return;
  e.preventDefault();showOriginal(true);
};
window.onkeyup=e=>{if(e.code==="Space")showOriginal(false);};
window.onblur=()=>{hidePop();showOriginal(false);};
