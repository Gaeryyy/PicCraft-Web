"use strict";
// Reuse small PNGs instead of decoding long SVG data URLs on every controls rebuild.
function shapeIcon(shape){
 if(!shape.icon){
   const scale=128/Math.max(1,shape.aspect);
   const canvas=surface(Math.round(shape.aspect*scale),Math.round(scale));
   const ctx=canvas.getContext("2d");
   ctx.scale(canvas.width/shape.aspect,canvas.height);
   ctx.fillStyle="#20242b";
   ctx.fill(shape.path,"evenodd");
   shape.icon=canvas.toDataURL();
 }
 return shape.icon;
}
function recommended(){
 const t=surface(16,16).getContext("2d");t.drawImage(preview,0,0,16,16);
 const data=t.getImageData(0,0,16,16).data,i=4*Math.floor(Math.random()*256);
 return "#"+Array.from(data.slice(i,i+3),v=>v.toString(16).padStart(2,"0")).join("");
}
function newBox(b,i,auto=false){
 return {...b,label:"TARGET "+String(i+1).padStart(2,"0"),zoom:clamp(Math.round(Math.max(b.w*preview.width,b.h*preview.height)*38/Math.min(preview.width,preview.height)),5,90),auto};
}
function controls(){
 const root=$("params"),top=$("controls").scrollTop;
 root.replaceChildren();let group;
 function section(name,wide=false){
   group=document.createElement("div");group.className="group"+(wide?" wide":"");
   const title=document.createElement("h3");title.textContent=name;group.append(title);root.append(group);
 }
 function info(text){const el=document.createElement("p");el.textContent=text;group.append(el);}
 function row(items){
   const line=document.createElement("div");line.className="row";
   for(const [text,fn] of Object.entries(items)){
     const b=document.createElement("button");b.textContent=text;b.onclick=fn;
     if(tool===text)b.classList.add("active");line.append(b);
   }
   group.append(line);
 }
 function field(key,label,type,list,obj=p,onchange){
   const wrap=document.createElement("label");wrap.className="field";
   const name=document.createElement("span");name.textContent=label;wrap.append(name);
   const el=document.createElement(["select","textarea"].includes(type)?type:"input");
   el.setAttribute("aria-label",label);
   if(type==="select")for(const value of list){
     const [title,id]=Array.isArray(value)?value:[value,value];el.add(new Option(title,id));
   }
   if(el.tagName==="INPUT")el.type=type;
   wrap.append(el);
   if(type==="checkbox")el.checked=!!obj[key];
   else{
     if(type==="text")el.maxLength=64;
     if(type==="textarea"){el.rows=3;el.maxLength=key==="label"?140:1024;}
     if(type==="range"){
       [el.min,el.max]=list;
       const v=document.createElement("output");v.textContent=obj[key];wrap.append(v);
     }
     el.value=type==="color"?obj[key].slice(0,7):obj[key];
   }
   el.oninput=()=>{
     obj[key]=type==="checkbox"?el.checked:type==="range"||typeof obj[key]==="number"?Number(el.value):el.value;
     if(type==="range")wrap.lastElementChild.textContent=el.value;
     if(onchange)onchange(obj[key]);
     changed(type==="select"||type==="checkbox");
   };
   group.append(wrap);
 }
 const range=(k,l,a,b,o)=>field(k,l,"range",[a,b],o);
 const select=(k,l,options,o,callback)=>field(k,l,"select",options,o,callback);
 const check=(k,l,o)=>field(k,l,"checkbox",null,o);
 const color=(k,l,o)=>field(k,l,"color",null,o);
 const text=(k,l,o)=>field(k,l,"text",null,o);
 const edit=fn=>()=>{fn();changed(true);};
 const use=name=>()=>{setTool(name);controls();};
 const fonts=["Consolas","Microsoft YaHei","Arial","SimSun","KaiTi","Georgia","Courier New"];
 function grid(list,active,choose,asyncSelect=false){
   const div=document.createElement("div");div.className="library";
   list.forEach(([title,src],i)=>{
     const btn=document.createElement("button"),im=new Image();im.alt=btn.title=title;im.src=src;
     btn.classList.toggle("active",active(i));
     btn.onclick=asyncSelect?()=>choose(i):()=>{choose(i);changed(false);[...div.children].forEach((el,j)=>el.classList.toggle("active",active(j)));};
     btn.append(im);div.append(btn);
   });
   group.append(div);
 }
 function masks(){
   row({"保留涂抹":use("保留涂抹"),"擦除涂抹":use("擦除涂抹"),"自由描边":use("自由描边"),"撤销涂抹":edit(()=>{
     if(maskUndo.length){p.mask=maskUndo.pop();p.revision=(p.revision||0)+1;}
   })});
   range("brush","笔刷大小",2,100);
   row({"清除选区":edit(()=>{saveMask();p.mask=null;p.regions=[];p.revision=(p.revision||0)+1;setTool("移动");}),"移动":use("移动")});
 }
 switch(mode){
 case 0:{
   section("1 · 镂空图案");
   select("shape","图案",["爱心","圆点","水滴","音符","星星","文字",...SHAPES.map(s=>s[0])]);
   if(p.shape==="文字"){text("text","镂空文字");select("font","字体",fonts);}
   range("scale","图案大小 %",20,300);range("count","自动数量",0,60);
   grid(SHAPES.map(([name])=>[name,shapeIcon(vectorShapes.get(name))]),i=>SHAPES[i][0]===p.shape,i=>{
     const resetText=p.shape==="文字";p.shape=SHAPES[i][0];root.querySelector('select').value=p.shape;
     if(resetText)controls();
   });
   section("2 · 拼接方式与色块");
   select("placement","拼接方式",["对称镂空","随机散落"],p,()=>p.ratio=Math.min(100,p.ratio));
   select("side","色块方向",["右","左","上","下"]);
   if(p.placement==="对称镂空")select("symmetry","对称方式",["严格模式","文字特殊模式"]);
   range("ratio","色块比例 %",30,p.placement==="对称镂空"?100:200);
   color("color","色块颜色");
   row({"恢复等大":edit(()=>p.ratio=100),"随机推荐色":edit(()=>p.color=recommended())});
   section("3 · 图案分布");
   select("distribution","分布方式",["均衡镂空","集中镂空"]);check("overlap","允许重叠");
   row({"重新随机位置":edit(()=>{p.seed+=103;p.deleted=[];p.hidden=[];hollowUndo=[];}),
        "框选分布区域":use("框选分布区域"),"清除区域":edit(()=>{p.region=p.target=null;})});
   if(p.placement==="随机散落")row({"框选色块区域":use("框选色块区域")});
   section("4 · 手动增删");
   row({"添加图案":use("添加图案"),"整对删除":use("整对删除"),"仅删色块侧":use("仅删色块侧"),
        "撤销增删":edit(()=>Object.assign(p,hollowUndo.pop()||{})),"移动":use("移动")});
   break;
 }
 case 1:{
   const f=FILTERS[p.filter],v=p[p.filter];
   section("滤镜与基础参数");
   select("filter","滤镜",Object.entries(FILTERS).map(([k,a])=>[a.name,k]));
   if(!shader.available()){
     info("当前环境不支持 WebGL 2，使用简化预览和导出。");
     range("u_size","大小",0,100,v);
     if(p.filter==="glass"){range("u_angle","角度",0,180,v);range("u_distortion","折射",0,100,v);}
     else{range("u_contrast","对比度",0,200,v);color("u_colorBack","背景色",v);if(p.filter==="dots")color("u_colorFront","网点色",v);}
     break;
   }
   for(const basic of [true,false]){
     if(!basic)section("进阶调整");
     const match=k=>f.basic.includes(k)===basic;
     for(const [k,l,opts] of f.combos)if(match(k))select(k,l,opts,v);
     for(const [k,l,a,b] of f.sliders)if(match(k)&&!k.startsWith("ink_"))range(k,l,a,b,v);
     for(const [k,l] of f.checks||[])if(match(k))check(k,l,v);
   }
   section("配色",true);
   for(const [key,l] of f.colors)if(key!=="u_colorFront"||!v.u_originalColors)color(key,l,v);
   for(const [k,l,a,b] of f.sliders)if(k.startsWith("ink_"))range(k,l,a,b,v);
   row({"随机推荐色":edit(()=>{
     if(p.filter==="cmyk")for(const ch of "CMYK")v["ink_"+ch]=Math.floor(Math.random()*161)+40;
     else{v.u_colorBack=recommended();if(p.filter==="dots")v.u_colorFront=recommended();else v.u_colorShadow=recommended();}
   }),"恢复当前滤镜":edit(()=>p[p.filter]=filterValues(f))});
   break;
 }
 case 2:{
   section("1 · 监控框");
   row({"自动识别人脸":()=>ai("faces"),"添加监控框":use("添加监控框"),"编辑监控框":use("编辑监控框")});
   const b=p.boxes[p.index],opts=p.boxes.map((box,i)=>["框 "+(i+1)+" · "+(box.label.split("\n")[0]||"无标签"),i]);
   if(b){
     select("index","当前监控框",opts);
     field("label","标签（4 行）","textarea",null,b);
     row({"删除当前框":edit(()=>{p.boxes.splice(p.index,1);p.index=Math.max(0,p.index-1);}),"清空监控框":edit(()=>{p.boxes=[];p.index=0;})});
   }else info("请手动添加监控框或自动识别人脸。");
   section("2 · 框线与标签");color("color","框线颜色");
   row({"红":edit(()=>p.color="#ff3030"),"绿":edit(()=>p.color="#19e63c"),"蓝":edit(()=>p.color="#274eff")});
   range("line","框线粗细",1,8);select("font","标签字体",fonts);range("fontSize","标签字号",6,28);
   section("3 · 监控画面");
   select("layout","版式",["监控取景器","监控档案 / 拼贴"]);select("tone","色调",["冷色","原色","黑白"]);
   range("scan","扫描线",0,50);text("timestamp","时间码");text("camera","摄像头编号");
   section("4 · 放大与装饰");check("showZoom","局部放大框");
   if(p.showZoom&&b){
     select("index","调整对象",opts);range("zoom","放大框尺寸 %",4,90,b);
     row({"重置所有放大框位置":edit(()=>p.boxes.forEach((r,i)=>{r.pin=null;r.zoom=newBox(r,i).zoom;}))});
     info("拖动小图固定位置，拖右下角等比缩放。空间不足时自动缩小。");
   }
   check("warning","警告标记");
   section("5 · 主体符号化");check("invert","主体反选");
   if(p.invert){
     row({"框选主体":use("框选主体"),"提取主体":()=>ai("subjects"),"自动识别主体":()=>ai("foreground")});
     if(!p.mask)info("提取主体或手动涂抹后再应用背景模糊。");
     select("style","符号样式",["方块","ASCII 符号","代码"]);range("block","符号大小",6,60);range("gap","符号间距",0,80);
     check("base","主体底色");select("bg","背景颜色",["原色","原色减淡","黑白","随机适配色"],p,v=>{if(v==="随机适配色")p.tint=recommended();});
     range("blur","背景模糊",0,100);check("shade","背景遮罩");check("grain","背景颗粒");
     section("涂抹修正");masks();
   }else if(!["移动","添加监控框","编辑监控框"].includes(tool))setTool("编辑监控框");
   break;
 }
 case 3:{
   section("1 · 主体选区");
   row({"自动识别主体":()=>ai("foreground"),"框选主体":use("框选主体"),"提取主体":()=>ai("subjects"),"矩形保留":use("矩形保留")});
   if(!p.mask)info("先识别主体，或在原图上拖动矩形保留、自由描边。");
   masks();
   section("2 · 边界与填色");
   select("edge","边界方式",["横竖线","曲线"]);
   if(p.edge==="横竖线")range("detail","网格数量",6,70);
   range("margin","填充边界偏移",-20,20);color("color","背景填色");
   row({"白色":edit(()=>p.color="#ffffff"),"推荐色":edit(()=>p.color=recommended())});
   section("3 · 背景图案（可多选）");
   grid(patternIcons.map((v,i)=>["图案 "+(i+1),v]),i=>p.patterns.includes(i),choosePattern,true);
   markPatterns();
   section("4 · 图案排布");color("accent","图案颜色");range("scale","图案密度",1,10);
   row({"清空图案":edit(()=>{p.pending.clear();p.patterns=[];}),"随机图案":()=>choosePattern(Math.floor(Math.random()*patternIcons.length),true),"重新排列":edit(()=>p.seed+=71)});
   break;
 }
 case 4:{
   section("效果与选区");select("kind","故障模式",["压缩故障","终端美学"],p,()=>setTool("移动"));
   if(p.kind==="压缩故障"){
     select("area","选区方式",["自动天空","手动框选","全图"],p,v=>setTool(v==="手动框选"?"框选故障":"移动"));
     row({"框选故障":use("框选故障"),"撤销框选":edit(()=>p.regions.pop()),"清除选区":edit(()=>p.regions=[])});
     select("preset","预设",["块状撕裂","长条拖影","像素漩涡"],p,applyPreset);
     select("dir","方向",["横向","纵向","斜向"]);
     row({"恢复当前预设参数":edit(applyPreset)});
     section("压缩参数");range("strength","强度",0,100);if(p.preset!=="长条拖影")range("block","块大小",4,90);range("rgb","RGB 分离",0,35);
     range("streak","拖影",0,100);range("noise","噪点",0,100);
   }else{
     select("layout","文字排版",Object.entries(LAYOUTS).map(([k,v])=>[v,k]));
     range("density","密度",1,80);range("size","字号",6,50);range("curve","弯曲",0,100);select("font","字体",fonts);check("bold","粗体");
     section("文字内容与样式");
     select("pool","代码库",Object.entries(CODE_POOL_LABELS).map(([k,v])=>[v,k]));
     field("custom","自定义文字","textarea");check("combine","混合代码");
     select("palette","代码配色",CODE_COLORS.map(([name],i)=>[name,i]),p,i=>{[,p.c1,p.c2]=CODE_COLORS[i];});
     color("c1","文字主色");color("c2","文字辅色");
     range("opacity","不透明度",0,100);range("glow","发光",0,30);range("blur","模糊",0,6);
     section("双色调滤镜");
     select("filter","预设",FILTER_PRESETS.map(([name],i)=>[name,i]),p,i=>{[,p.dark,p.light]=FILTER_PRESETS[i];p.mix=i?80:0;});
     range("mix","混合比例",0,100);color("dark","暗部");color("light","亮部");
     section("终端故障");range("termRgb","RGB 偏移",0,40);range("scan","扫描线",0,100);range("char","字符错乱",0,100);
     select("heavyType","重度故障",["数据拖影","块状错位"]);range("heavy","故障强度",0,100);
   }
   row({"人脸保护":()=>ai("faces"),"清除保护":edit(()=>p.faces=[]),"重新随机":edit(()=>p.seed+=53)});
   break;
 }
 }
 $("controls").scrollTop=top;updateTool();
}
