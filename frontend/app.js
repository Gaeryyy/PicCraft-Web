"use strict";
const $=id=>document.getElementById(id);
const cards=Array.from($("cards").children);
const names=cards.map(card=>card.textContent.trim());
const stage=$("stage"),paper=$("paper"),result=$("result"),original=$("original"),overlay=$("overlay");
const full=()=>({x:0,y:0,w:1,h:1});
let patterns=[],selectionId=0;
const resources=new Map();
function loadLibrary(name){
 if(!resources.has(name)){
   const ready=new Promise((resolve,reject)=>{
     const script=document.createElement("script");
     script.src="assets/"+name+".js";
     script.onload=resolve;
     script.onerror=()=>{resources.delete(name);script.remove();reject(Error(name));};
     document.head.append(script);
   });
   resources.set(name,ready);
 }
 return resources.get(name);
}
async function prepareMode(index){
 if(index===0){
   await loadLibrary("shapes");
   if(!vectorShapes.size)for(const [name,,aspect,d] of SHAPES)
     vectorShapes.set(name,{aspect,path:new Path2D(d)});
 }else if(index===1){
   if(!shader.available())await shader.start().catch(()=>false);
 }else if(index===3)await loadLibrary("patterns");
}
async function loadPattern(index){
 if(patterns[index])return;
 await loadLibrary("patterns/"+index);
 const img=new Image();img.src=patternSources[index];
 await img.decode();
 patterns[index]=img;
}
async function choosePattern(index,replace=false){
 const state=p;
 if(replace)state.pending.clear();
 if(state.pending.has(index)){
   state.pending.delete(index);
 }else if(!replace&&state.patterns.includes(index)){
   state.patterns=state.patterns.filter(i=>i!==index);
 }else{
   const token=Symbol();
   state.pending.set(index,token);
   markPatterns();
   try{
     await loadPattern(index);
     if(state!==p||state.pending.get(index)!==token)return;
     state.patterns=replace?[index]:[...state.patterns,index];
   }catch{
     if(state===p&&state.pending.get(index)===token)toast("图案加载失败，请点按重试");
     return;
   }finally{
     if(state.pending.get(index)===token)state.pending.delete(index);
     if(state===p)markPatterns();
   }
 }
 markPatterns();changed();
}
function markPatterns(){
 document.querySelectorAll("#params .library button").forEach((btn,i)=>{
   btn.classList.toggle("active",p.patterns.includes(i));
   btn.setAttribute("aria-busy",String(p.pending.has(i)));
 });
}
let toastTimer,popTimer,master,filename,preview,loading=0,mode=0,p,raf,tool="移动",drag,dirty=false;
let zoom=1,tx=0,ty=0,split=false,position=.5,peek=false;
let hits=[],maskUndo=[],hollowUndo=[],brush=22;
function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
function filterValues(config){
 const v={...config.fixed_colors};
 for(const [key,,,val] of config.combos)v[key]=val;
 for(const [key,,,,val] of config.sliders)v[key]=val;
 for(const [key] of config.checks||[])v[key]=false;
 for(const [key,,val] of config.colors)v[key]=val;
 return v;
}
function defaults(){
 return [
 {shape:"水滴",font:"Microsoft YaHei",text:"LOVE",scale:100,placement:"对称镂空",symmetry:"严格模式",distribution:"均衡镂空",count:20,overlap:true,seed:1,manual:[],deleted:[],hidden:[]},
 {filter:"dots",...Object.fromEntries(Object.entries(FILTERS).map(([key,c])=>[key,filterValues(c)]))},
 {boxes:[],index:0,color:"#ff3030",line:2,font:"Consolas",fontSize:9,layout:"监控取景器",tone:"冷色",scan:18,camera:"CAMERA 0.2",timestamp:"23:12:07",warning:true,showZoom:true,invert:false,regions:[],style:"方块",block:16,gap:15,bg:"原色",tint:"#93a8c9",blur:30,base:true,grain:true,shade:false},
 {regions:[],patterns:[],pending:new Map(),scale:5,accent:"#20242b",color:"#ffffff",edge:"横竖线",detail:16,margin:0,seed:1},
 {kind:"压缩故障",preset:"块状撕裂",area:"自动天空",regions:[],dir:"横向",strength:70,block:22,rgb:4,streak:30,noise:10,seed:7,faces:[],layout:"bands",density:22,size:14,curve:0,font:"Consolas",bold:false,filter:0,mix:0,dark:"#000000",light:"#ffffff",c1:"#000000",c2:"#444444",opacity:85,glow:0,blur:0,pool:"js",custom:"",combine:true,scan:0,char:0,heavy:0,heavyType:"数据拖影"}
 ][mode];
}
cards.forEach((card,i)=>{
 const name=names[i];
 for(const img of card.querySelectorAll("img")){
   img.onmouseenter=()=>showPop(img,card);img.onmouseleave=()=>hidePop();
 }
 card.disabled=false;
 card.onclick=async()=>{
   hidePop();
   if(!master){toast("请先导入照片，或使用示例图");return;}
   const id=++selectionId;
   $("selection").textContent="正在加载"+name+"…";
   try{await prepareMode(i);}
   catch{
     if(id===selectionId)$("selection").textContent=name+"素材加载失败，请再点一次重试";
     return;
   }
   if(id!==selectionId)return;
   draft.clear();openStudio(i);reset();
 };

});
function openStudio(i){
 mode=i;
 const name=names[i];
 cards.forEach((el,j)=>el.classList.toggle("active",i===j));
 $("selection").textContent="当前模式："+name;$("title").textContent=name;$("status").textContent="已选择"+name;
 $("home").hidden=true;$("studio").hidden=false;
 document.title=name+" · PICCRAFT";window.scrollTo(0,0);
}
let sourceFile=null;
async function loadPhoto(src,name,file=null){
 ++selectionId;
 $("selection").textContent="当前模式：尚未选择";
 const serial=++loading;
 try{
   const img=new Image();img.src=src;await img.decode();
   if(serial!==loading)return;
   const w=img.naturalWidth,h=img.naturalHeight;
   if($("home").hidden)return;
   if(w*h>40000000||Math.max(w,h)>16384)throw Error("照片超过 4000 万像素或边长超过 16384，请缩小后导入");
   const s=Math.min(1,1400/Math.max(w,h));
   preview=surface(Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s)));
   preview.getContext("2d").drawImage(img,0,0,preview.width,preview.height);
   master=img;filename=name;sourceFile=file;
   $("filename").textContent=name;$("print").src=preview.toDataURL();$("print").hidden=false;
   $("import").textContent="更换照片";$("status").textContent="已选择照片 · "+w+" × "+h;
   $("selection").textContent="当前模式：尚未选择";
   for(const el of $("cards").children)el.classList.remove("active");
   return true;
 }catch(e){toast(e.name==="Error"?e.message:"无法读取这张图片");}
}
function reset(){
 p={...defaults(),revision:0,brush:22,termRgb:0,palette:0};dirty=false;drag=null;hits=[];hollowUndo=[];maskUndo=[];
 if(mode===0)Object.assign(p,defaultPanel(master.naturalWidth,master.naturalHeight),{color:recommended()});
 if(mode===4)applyPreset();
 split=peek=false;position=.5;zoom=1;tx=ty=0;
 tool=mode===2?"添加监控框":"移动";$("controls").scrollTop=0;
 controls();compareView();render();draft.save();
}
$("reset").onclick=reset;
function home(){
 draft.clear();
 p=null;cancelAnimationFrame(raf);$("studio").hidden=true;$("home").hidden=false;
 document.title="PicCraft自动视觉设计";$("status").textContent="已选择"+names[mode];window.scrollTo(0,0);
}
$("homeButton").onclick=()=>{if(dirty){$("confirm").returnValue="no";$("confirm").showModal();}else home();};
$("confirm").onclose=()=>{if($("confirm").returnValue==="yes")home();};
function changed(rebuild=false){
 dirty=true;if(rebuild)controls();render();
 if(!drag)draft.save();
}
function render(){
 cancelAnimationFrame(raf);
 raf=requestAnimationFrame(()=>{
   try{
     draw(preview,result,true);
     original.width=overlay.width=result.width;original.height=overlay.height=result.height;
     const c=original.getContext("2d");
     if(mode===0){c.fillStyle=p.color;c.fillRect(0,0,result.width,result.height);}
     c.drawImage(preview,mode===0?p.geometry.ox:0,mode===0?p.geometry.oy:0);
     const size=mode===0?geometry(master.naturalWidth,master.naturalHeight,p):{W:master.naturalWidth,H:master.naturalHeight};
     $("size").textContent="导出 "+size.W+" × "+size.H+" px";
     layout();guides();
   }catch(e){console.error(e);toast("预览失败："+e.message);}
 });
}
function draw(img,out,live){
 const w=img.width,h=img.height;
 if(mode===0)return hollow(img,out,p,live);
 out.width=w;out.height=h;
 const c=out.getContext("2d",{willReadFrequently:mode===4});
 if(mode===1&&shader.available()){
   c.drawImage(shader.draw(img,{width:w,height:h,shader:p.filter,referenceWidth:preview.width,uniforms:uniforms(p)}),0,0);
   return;
 }
 c.drawImage(img,0,0);
 const unit=Math.min(w,h)/800;
 if(mode===1){
   const v=p[p.filter];
   halftone(c,img,w,h,{style:{dots:"单色网点",cmyk:"CMYK 印刷",glass:"条纹玻璃"}[p.filter],ink:v.u_colorFront,paper:v.u_colorBack,pitch:4+v.u_size*.35,angle:v.u_angle||0,contrast:p.filter==="glass"?v.u_distortion*2:v.u_contrast},unit);
 }
 if(mode===2)monitor(c,img,w,h,p,unit,live);
 if(mode===3)collage(c,img,w,h,p);
 if(mode===4)glitch(c,img,w,h,p);
}
function uniforms(p){
 const config=FILTERS[p.filter], v={...p[p.filter]};
 for(const [key,,,,,d] of config.sliders)v[key]/=d;
 for(const key in v)if(key.startsWith("u_color")){
   const channels=v[key].slice(1).match(/../g).map(hex=>parseInt(hex,16)/255);
   if(channels.length===3)channels.push(1);
   v[key]=channels;
 }
 if(p.filter==="cmyk")for(const ch of "CMYK"){
   v["u_color"+ch][3]=v["ink_"+ch];delete v["ink_"+ch];
   v["u_flood"+ch]=v["u_gain"+ch]=0;
 }
 return v;
}
$("save").onclick=async()=>{
 if(p.pending?.size)return toast("图案加载中，请稍后导出");
 const jpg=$("format").value==="JPEG",label=names[mode];
 $("save").disabled=true;
 try{
   const out=surface(1,1);
   draw(master,out,false);
   if(jpg){
     const ctx=out.getContext("2d");ctx.globalCompositeOperation="destination-over";
     ctx.fillStyle="white";ctx.fillRect(0,0,out.width,out.height);
   }
   const blob=await new Promise(resolve=>out.toBlob(resolve,jpg?"image/jpeg":"image/png",.96));
   if(!blob)throw Error("浏览器无法生成此尺寸的图片");
   const a=document.createElement("a");
   a.download=filename.replace(/\.[^.]*$/,"")+"_"+label+(jpg?".jpg":".png");
   a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   toast("已导出 "+a.download);
 }catch(e){toast("导出失败："+e.message);}
 finally{$("save").disabled=false;}
};
