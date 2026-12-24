let service=SERVICE_ROOT||(/^https?:$/.test(location.protocol)?location.origin:"");
let online=false,busy=false,checkId=0;
function statusAI(msg){
 $("health").textContent=msg;
 $("connection").textContent=online?"● AI 已连接":"AI 未连接 · 服务设置";
 $("connection").title=msg;
}
async function connect(url){
 const id=++checkId;
 online=false;
 try{
   if(!url){service="";statusAI("仅本地编辑，仍可手动框选或涂抹。");return;}
   const addr=new URL(url);
   if(addr.protocol!=="https:"&&!(addr.protocol==="http:"&&(["localhost","127.0.0.1"].includes(addr.hostname)||addr.origin===location.origin)))throw Error("远程服务请使用 HTTPS");
   service=addr.origin;
   const res=await fetch(service+"/api/health",{signal:AbortSignal.timeout(5000),credentials:"omit"});
   const data=await res.json();
   if(id!==checkId)return;
   if(!res.ok||data.piccraft!==1||!data.ready)throw Error();
   online=true;statusAI("服务可用 · "+service);
 }catch(e){if(id===checkId)statusAI("服务暂不可用，请检查地址、网络和服务端允许的来源。");}
}
$("connection").onclick=()=>{$("address").value=service;$("service").showModal();};
$("connect").onclick=()=>connect($("address").value.trim()||location.origin);
$("offline").onclick=()=>{connect("");$("service").close();};
connect(service);
async function ai(name){
 if(!online){$("connection").click();return;}
 if(busy){toast("上一项识别仍在运行");return;}
 if(name==="subjects"&&!p.regions.length){toast("请先在照片上框选主体");setTool("框选主体");return;}
 const target=p,rev=target.revision||0,server=service;
 busy=true;$("status").textContent="正在识别，请稍候…";
 try{
   const headers={"Content-Type":"image/png"};
   if(name==="subjects")headers["X-Boxes"]=JSON.stringify(p.regions.map(b=>[b.x,b.y,b.w,b.h]));
   const data=await new Promise(resolve=>preview.toBlob(resolve,"image/png"));
   if(!data||target!==p||!online||server!==service)return;
   const response=await fetch(server+"/api/"+name,{method:"POST",headers,body:data,credentials:"omit",redirect:"error",signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error((await response.json()).error||"识别失败");
   if(name==="faces"){
     const {faces}=await response.json();
     if(p!==target||service!==server||!online)return;
     if(!faces.length){toast("未识别到人脸，可手动框选");return;}
     if(mode===4)p.faces=faces;
     else{
       const keep=p.boxes.filter(b=>!b.auto);
       p.boxes=[...keep,...faces.slice(0,Math.max(0,16-keep.length)).map((b,i)=>newBox(b,i,true))];
       p.index=Math.min(keep.length,p.boxes.length-1);setTool("编辑监控框");
     }
     toast("识别到 "+faces.length+" 张人脸");
   }else{
     const bitmap=await createImageBitmap(await response.blob());
     if(p!==target||!online||service!==server||(p.revision||0)!==rev){bitmap.close();return;}
     const m=surface(preview.width,preview.height),c=m.getContext("2d");
     c.drawImage(bitmap,0,0,m.width,m.height);bitmap.close();
     const a=c.getImageData(0,0,m.width,m.height);
     for(let i=0;i<a.data.length;i+=4)a.data[i+3]=a.data[i];
     c.putImageData(a,0,0);saveMask();p.mask=m;p.regions=[];setTool("移动");
     toast("已提取主体，可用涂抹修正边缘");
   }
   changed(true);
 }catch(e){
   if(p===target)toast(e instanceof TypeError?"连接失败，请检查 AI 服务":e.message);
 }finally{busy=false;$("status").textContent="就绪";}
}
