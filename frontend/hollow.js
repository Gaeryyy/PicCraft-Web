function defaultPanel(w,h){
 const ratio=w===h?100:clamp(Math.round(100*Math.abs(w-h)/Math.min(w,h)),30,100);
 return {side:w>h?"下":"右",ratio};
}
function geometry(w,h,s){
 const horizontal=["左","右"].includes(s.side),r=s.ratio/100;
 const pw=horizontal?Math.max(1,Math.round(w*r)):w,ph=horizontal?h:Math.max(1,Math.round(h*r));
 return {horizontal,pw,ph,W:w+(horizontal?pw:0),H:h+(horizontal?0:ph),
         ox:s.side==="左"?pw:0,oy:s.side==="上"?ph:0,px:s.side==="右"?w:0,py:s.side==="下"?h:0};
}
const vectorShapes=new Map();
function stencil(spec){
 if(vectorShapes.has(spec.shape))return vectorShapes.get(spec.shape);
 if(["音符","文字"].includes(spec.shape)){
   const font="bold 160px "+spec.font;
   const text=spec.shape==="音符"?"♪":spec.text||"LOVE";
   const ctx=surface(1,1).getContext("2d");ctx.font=font;
   return {font,text,aspect:Math.max(.4,ctx.measureText(text).width/160)};
 }
 const path=new Path2D();
 if(spec.shape==="星星"){
   for(let i=0;i<10;i++){
     const a=Math.PI*i/5,d=i%2?.215:.5;
     path.lineTo(.5+Math.sin(a)*d,.5-Math.cos(a)*d);
   }
   path.closePath();
 }else if(spec.shape==="爱心")return {aspect:1,path:new Path2D("M.5 .96 C-.55 .24 .32 -.27 .5 .21 C.68 -.27 1.55 .24 .5 .96Z")};
 else if(spec.shape==="水滴")return {aspect:.76,path:new Path2D("M.38 0 C.28 .2 0 .44 0 .63 C0 1.12 .76 1.12 .76 .63 C.76 .44 .48 .2 .38 0Z")};
 else path.arc(.5,.5,.5,0,Math.PI*2);
 return {path,aspect:1};
}
function pieces(w,h,s){
 const random=rng(s.seed),shape=stencil(s),arr=[];
 const region=s.distribution==="集中镂空"?(s.region||{x:.18,y:.18,w:.64,h:.64}):full();
 const area=pixelsOf(region,w,h);
 const cols=Math.max(1,Math.ceil(Math.sqrt(s.count*area.w/area.h))),rows=Math.ceil(s.count/cols);
 const order=Array.from({length:cols*rows},(_,i)=>i);
 for(let i=order.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 function put(key,x,y,width,height,mask){
   if(s.deleted.includes(key))return;
   const k=Math.min(width/mask.aspect,height);
   const a=k*mask.aspect;
   const b={key,mask,x:x-a/2,y:y-k/2,w:a,h:k};
   if(!s.overlap&&arr.some(o=>o.x<b.x+b.w&&o.x+o.w>b.x&&o.y<b.y+b.h&&o.y+o.h>b.y))return;
   arr.push(b);
 }
 for(let i=0;i<s.count;i++){
   const size=Math.min(w,h)*.095*s.scale/100*(.55+random()*.65);
   const x=area.w*(order[i]%cols+.08+.84*random())/cols;
   const y=area.h*(Math.floor(order[i]/cols)+.08+.84*random())/rows;
   put("a"+i,area.x+x,area.y+y,Math.min(.3*w,2*x,2*(area.w-x)),Math.min(.3*h,size,2*y,2*(area.h-y)),shape);
 }
 s.manual.forEach((m,i)=>put("m"+i,(m.x+m.w/2)*w,(m.y+m.h/2)*h,m.w*w,m.h*h,shape));
 return arr;
}
function hollow(img,out,s,live){
 const {width:w,height:h}=img,g=geometry(w,h,s);
 const {W,H,ox,oy,px,py,pw,ph,horizontal}=g;
 if(W*H>60000000||Math.max(W,H)>25000)throw Error("拼接画布过大，请减小色块或照片尺寸");
 out.width=W;out.height=H;
 const c=out.getContext("2d");c.fillStyle=s.color;c.fillRect(0,0,W,H);c.drawImage(img,ox,oy);
 if(live){s.geometry=g;hits=[];}
 const placed=[];
 for(const b of pieces(w,h,s)){
   if(b.w<.2||b.h<.2)continue;
   const {mask,key}=b;
   const stamp=surface(Math.ceil(b.w),Math.ceil(b.h)),d=stamp.getContext("2d");
   d.fillStyle=s.color;
   if(mask.path){d.scale(stamp.width/mask.aspect,stamp.height);d.fill(mask.path,"evenodd");}
   else{d.font=mask.font;d.textBaseline="middle";d.scale(stamp.width/(160*mask.aspect),stamp.height/160);d.fillText(mask.text,0,80);}
   d.resetTransform();
   let x,y,flipX=false,flipY=false,scale=1;
   const special=s.symmetry==="文字特殊模式";
   if(s.placement==="对称镂空"){
     x=horizontal?(s.side==="左"?pw:w)-b.x-b.w:b.x;
     y=horizontal?b.y:(s.side==="上"?ph:h)-b.y-b.h;
     flipX=horizontal&&!special;flipY=!horizontal&&!special;
   }else{
     const rand=rng(s.seed+key.charCodeAt(0)*173+Number(key.slice(1))*113);
     const region=pixelsOf(s.target||full(),pw,ph);
     scale=Math.min(1,region.w/b.w,region.h/b.h);
     let ok=false;
     for(let i=0;i<100;i++){
       x=region.x+rand()*(region.w-b.w*scale);y=region.y+rand()*(region.h-b.h*scale);
       if(s.overlap||!placed.some(o=>o.x<x+b.w*scale&&o.x+o.w>x&&o.y<y+b.h*scale&&o.y+o.h>y)){ok=true;break;}
     }
     if(!ok)continue;
     placed.push({x,y,w:b.w*scale,h:b.h*scale});
   }
   c.drawImage(stamp,ox+b.x,oy+b.y,b.w,b.h);
   if(live)hits.push({...b,x:ox+b.x,y:oy+b.y});
   if(s.hidden.includes(key))continue;
   d.globalCompositeOperation="source-in";d.drawImage(img,b.x,b.y,b.w,b.h,0,0,stamp.width,stamp.height);
   const a=b.w*scale,t=b.h*scale;
   c.save();c.beginPath();c.rect(px,py,pw,ph);c.clip();
   c.translate(px+x+(flipX?a:0),py+y+(flipY?t:0));c.scale(flipX?-1:1,flipY?-1:1);
   c.drawImage(stamp,0,0,a,t);c.restore();
   if(live)hits.push({key,x:px+x,y:py+y,w:a,h:t});
 }
}
