function inside(b,x,y){return x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h;}
function point(e){
 const r=paper.getBoundingClientRect();
 return [clamp((e.clientX-r.x)/r.width),clamp((e.clientY-r.y)/r.height)];
}
function rectBetween([x,y],[u,v]){return {x:Math.min(x,u),y:Math.min(y,v),w:Math.abs(u-x),h:Math.abs(v-y)};}
function setTool(name){
 tool=name;split=peek=false;compareView();
}
function updateTool(){
 const tips=["在照片上添加镂空图案，碎片会拼接到旁边的色块。","滚轮缩放，拖动画布查看细节。按住空格可临时查看原图。",
 "拖动添加监控框，切换编辑监控框可移动或拖角缩放。","自动识别或手动保留主体，再选择背景素材。","选择压缩故障或终端美学。手动框选支持多个区域。"];
 if(matchMedia("(pointer:coarse)").matches)tips[1]="双指缩放和平移，按住看原图。";
 $("tip").textContent=split?"左右拖动分割线，左侧为原图，右侧为编辑效果。":tips[mode]+"　当前工具："+tool;
 stage.style.cursor=split?"ew-resize":tool==="移动"?"grab":"crosshair";
 $("pan").classList.toggle("active",tool==="移动");
 overlay.hidden=peek||split;
}
$("pan").onclick=()=>{setTool("移动");controls();};
function guides(){
 if(!p)return;
 const c=overlay.getContext("2d"),w=overlay.width,h=overlay.height;
 c.clearRect(0,0,w,h);c.lineWidth=Math.max(1,w/paper.clientWidth*1.4);c.strokeStyle="#377aff";
 c.setLineDash([6,4]);c.shadowBlur=3;c.shadowColor="white";
 function box(b){c.strokeRect(b.x*w,b.y*h,b.w*w,b.h*h);}
 if((mode===2&&p.invert)||mode===3||(mode===4&&p.area==="手动框选"&&p.kind==="压缩故障"))p.regions.forEach(box);
 if(mode===2&&tool==="编辑监控框"&&p.boxes[p.index]){
   const b=p.boxes[p.index],r=4*w/paper.clientWidth;c.fillStyle="white";
   for(const x of [b.x,b.x+b.w])for(const y of [b.y,b.y+b.h])c.fillRect(x*w-r,y*h-r,2*r,2*r);
 }
 if(drag?.rect)box(drag.rect);
 if(drag?.path){
   c.setLineDash([]);c.beginPath();for(const [x,y] of drag.path)c.lineTo(x*w,y*h);
   c.stroke();
 }
}
function brushLine(a,b,erase){
 if(!p.mask)p.mask=surface(preview.width,preview.height);
 const {width:w,height:h}=p.mask;
 const c=p.mask.getContext("2d");
 c.globalCompositeOperation=erase?"destination-out":"source-over";
 c.lineWidth=p.brush*w/paper.clientWidth;c.lineCap="round";c.strokeStyle="#fff";
 c.beginPath();c.moveTo(a[0]*w,a[1]*h);c.lineTo(b[0]*w+.001,b[1]*h);c.stroke();
 render();
}
function setRegion(r){
 saveMask();p.mask=surface(preview.width,preview.height);
 const ctx=p.mask.getContext("2d");ctx.scale(preview.width,preview.height);
 if(Array.isArray(r)){ctx.beginPath();for(const [x,y] of r)ctx.lineTo(x,y);ctx.closePath();ctx.fill();}
 else ctx.fillRect(r.x,r.y,r.w,r.h);
 p.regions=[];p.revision++;
}
const fingers=new Map();
let pinch=null;
function pinchStart(){
 const [a,b]=fingers.values(),r=stage.getBoundingClientRect();
 return {x:(a.x+b.x-r.left-r.right)/2,y:(a.y+b.y-r.top-r.bottom)/2,
   distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom,tx,ty};
}
function cancelStroke(){
 if(!drag)return;
 const d=drag;drag=null;
 if(d.prev){
   p.mask=maskUndo.pop();p.revision--;
   if(d.oldest!==undefined)maskUndo.unshift(d.oldest);
 }
 if(d.type==="调整框"){
   p.boxes[p.index]=d.originalBox;p.index=d.previousIndex;dirty=d.wasDirty;controls();
 }
 if(d.type==="对比"){position=d.position;compareView();}
 render();
}
function endTouch(e){
 if(!fingers.delete(e.pointerId))return;
 if(pinch){
   // Ignore the remaining finger until it lifts, even over a drawing tool.
   pinch=fingers.size>=2?pinchStart():fingers.size?pinch:null;
 }else if(e.type!=="pointerup"&&drag?.id===e.pointerId)cancelStroke();
}
for(const type of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(type,endTouch,true);
stage.onpointerdown=e=>{
 if(e.pointerType==="touch"&&!peek&&!e.target.closest("#zoom")){
   stage.setPointerCapture(e.pointerId);
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(fingers.size>=2){cancelStroke();pinch=pinchStart();return;}
 }
 if(drag||peek||e.button!==0||e.target.closest("#zoom"))return;
 const start=point(e),[x,y]=start;
 let type=split?"对比":e.altKey?"移动":tool;
 if(!paper.contains(e.target)&&!split)type="移动";
 stage.setPointerCapture(e.pointerId);
 drag={type,id:e.pointerId,start,x:e.clientX,y:e.clientY,tx,ty,position};
 if(type==="对比"){position=x;compareView();return;}
 if(type==="自由描边"){drag.path=[start];return;}
 if(type.endsWith("涂抹")){
   if(maskUndo.length===12)drag.oldest=maskUndo[0];
   saveMask();p.revision++;drag.prev=start;brushLine(start,start,type==="擦除涂抹");return;
 }
 if(mode===2&&["添加监控框","编辑监控框"].includes(type)){
   const inset=hits.find(b=>inside(b,x,y));
   const idx=inset?inset.i:p.boxes.findIndex(b=>inside(b,x,y));
   if(idx<0){if(type==="编辑监控框")drag.type="移动";return;}
   drag.previousIndex=p.index;drag.originalBox={...p.boxes[idx]};drag.wasDirty=dirty;
   p.index=idx;
   const b=inset||p.boxes[idx],rx=12/paper.clientWidth,ry=12/paper.clientHeight;
   const left=!inset&&x-b.x<rx,top=!inset&&y-b.y<ry;
   const resize=(left||b.x+b.w-x<rx)&&(top||b.y+b.h-y<ry);
   Object.assign(drag,{type:"调整框",inset,resize,base:{...b},anchor:[b.x+(left?b.w:0),b.y+(top?b.h:0)]});
   controls();guides();
 }
};
stage.onpointermove=e=>{
 if(fingers.has(e.pointerId)){
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(pinch){
     if(fingers.size<2)return;
     const now=pinchStart();
     zoom=clamp(pinch.zoom*now.distance/pinch.distance,.25,8);
     tx=now.x+(pinch.tx-pinch.x)*zoom/pinch.zoom;
     ty=now.y+(pinch.ty-pinch.y)*zoom/pinch.zoom;
     layout();return;
   }
 }
 if(!drag||drag.id!==e.pointerId)return;
 const end=point(e),[x,y]=end,d=drag;
 if(d.type==="移动"){tx=d.tx+e.clientX-d.x;ty=d.ty+e.clientY-d.y;layout();return;}
 if(d.type==="对比"){position=x;compareView();return;}
 if(d.type==="调整框"){
   const b=p.boxes[p.index],o=d.base;
   if(d.resize){
     if(d.inset){
       const w=preview.width,h=preview.height,aspect=b.w*w/(b.h*h);
       const length=Math.max((x-o.x)*w,(y-o.y)*h);
       b.zoom=clamp(Math.round(100*length/Math.min(w,h)),4,90);
       b.pin={x:o.x,y:o.y};
     }else{
       const r=rectBetween(d.anchor,end);
       if(r.w>.01&&r.h>.01)Object.assign(b,r);
     }
   }else{
     const pos={x:clamp(o.x+x-d.start[0],0,1-o.w),y:clamp(o.y+y-d.start[1],0,1-o.h)};
     if(d.inset)b.pin=pos;else Object.assign(b,pos);
   }
   changed();return;
 }
 if(d.path)d.path.push(end);
 else if(d.prev){brushLine(d.prev,end,d.type==="擦除涂抹");d.prev=end;return;}
 else d.rect=rectBetween(d.start,end);
 guides();
};
function hollowEdit(d,r){
 const g=p.geometry;
 const before={manual:p.manual.slice(),hidden:p.hidden.slice(),deleted:p.deleted.slice()};
 if(["整对删除","仅删色块侧"].includes(d.type)){
   const hit=hits.slice().reverse().find(b=>inside(b,d.start[0]*g.W,d.start[1]*g.H));
   if(!hit){toast("请点击现有图案");return;}
   (d.type==="整对删除"?p.deleted:p.hidden).push(hit.key);
 }else{
   const target=d.type==="框选色块区域";
   const x=target?g.px:g.ox,y=target?g.py:g.oy,w=target?g.pw:preview.width,h=target?g.ph:preview.height;
   const left=clamp((r.x*g.W-x)/w),top=clamp((r.y*g.H-y)/h);
   const b={x:left,y:top,w:clamp(((r.x+r.w)*g.W-x)/w)-left,h:clamp(((r.y+r.h)*g.H-y)/h)-top};
   if(b.w<.005||b.h<.005){toast(target?"请在色块上拖出范围":"请在照片上拖出范围");return;}
   if(target){p.target=b;return;}
   if(d.type==="框选分布区域"){p.region=b;p.distribution="集中镂空";return;}
   // 手动框只记录范围，切换图案、文字或字体时与自动图案共用当前样式。
   p.manual.push(b);
 }
 hollowUndo.push(before);
}
stage.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const d=drag,r=rectBetween(d.start,point(e));drag=null;guides();
 if(["移动","对比"].includes(d.type))return;
 if(mode===0)hollowEdit(d,r);
 else if(d.prev){if(!hasMask(p.mask))p.mask=null;}
 else if(d.path){if(d.path.length>3)setRegion(d.path);}
 else if(d.type!=="调整框"&&r.w>.006&&r.h>.006){
   if(d.type==="添加监控框"){
     if(p.boxes.length>=16)return toast("最多添加 16 个监控框");
     p.index=p.boxes.length;p.boxes.push(newBox(r,p.index));
   }else if(d.type==="矩形保留")setRegion(r);
   else if(d.type==="框选故障"){p.area="手动框选";p.regions.push(r);}
   else if(d.type==="框选主体"){
     if(p.regions.length>=8)return toast("最多同时提取 8 个主体");
     p.regions.push(r);p.revision++;
   }
 }
 changed(true);
};
stage.onlostpointercapture=e=>{if(drag&&drag.id===e.pointerId){drag=null;render();}};
