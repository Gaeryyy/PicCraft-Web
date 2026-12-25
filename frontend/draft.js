"use strict";
// Only the current tab holds the key. Keep large binary data out of sessionStorage.
const draft=(()=>{
 const key="piccraft.edit.v1",day=86400000;
 let id,lastMask,lastRevision,lastWrite=0,failed=false;
 function warn(){
   if(!failed)toast("浏览器无法保存草稿，刷新前请先导出图片");
   failed=true;
 }
 const db=new Promise((resolve,reject)=>{
   const req=indexedDB.open("piccraft-drafts",1);
   req.onupgradeneeded=()=>req.result.createObjectStore("assets");
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>resolve(req.result);
 });
 function remove(store,k){
   for(const suffix of ["","-mask","-time"])store.delete(k+suffix);
 }
 // Clean abandoned tabs on the next visit. Do not remove data during a reload.
 db.then(conn=>{
   const store=conn.transaction("assets","readwrite").objectStore("assets");
   const req=store.openKeyCursor();
   req.onsuccess=()=>{
     const cursor=req.result;if(!cursor)return;
     const k=cursor.key;
     if(k.endsWith("-time")&&k!==id+"-time"){
       const time=store.get(k);
       time.onsuccess=()=>{if(time.result<Date.now()-day)remove(store,k.slice(0,-5));};
     }
     cursor.continue();
   };
 }).catch(()=>{});
 function write(fn){
   db.then(conn=>{
     const tx=conn.transaction("assets","readwrite");
     tx.onabort=warn;
     fn(tx.objectStore("assets"));
   }).catch(warn);
 }
 function read(k){
   return db.then(conn=>new Promise((resolve,reject)=>{
     const req=conn.transaction("assets").objectStore("assets").get(k);
     req.onerror=()=>reject(req.error);
     req.onsuccess=()=>resolve(req.result);
   }));
 }
 function save(){
   if(!p||drag||$("studio").hidden)return;
   try{
     const first=!id;
     if(first)id=Date.now()+"-"+crypto.getRandomValues(new Uint32Array(2)).join("-");
     const k=id,photo=sourceFile;
     const {mask,geometry,pending,...params}=p;
     const maskChanged=mask!==lastMask||mask&&lastRevision!==p.revision;
     const pixels=maskChanged&&mask?mask.getContext("2d").getImageData(0,0,mask.width,mask.height):null;
     if(first||maskChanged||Date.now()-lastWrite>3600000){
       write(store=>{
         if(first&&photo)store.put(photo,k);
         if(pixels)store.put(pixels,k+"-mask");
         else if(maskChanged)store.delete(k+"-mask");
         store.put(Date.now(),k+"-time");
       });
       lastMask=mask;lastRevision=p.revision;lastWrite=Date.now();
     }
     sessionStorage.setItem(key,JSON.stringify({id,filename,sample:!photo,mode,params,hasMask:!!mask,
       tool,dirty,zoom,tx,ty,split,position,format:$("format").value,scroll:$("controls").scrollTop}));
   }catch{warn();}
 }
 function clear(){
   const k=id;
   try{sessionStorage.removeItem(key);}catch{}
   if(k)write(store=>remove(store,k));
   id=lastMask=null;failed=false;
 }
 async function restore(){
   let data;
   try{data=JSON.parse(sessionStorage.getItem(key));}catch{return;}
   if(!data)return;
   id=data.id;
   $("home").inert=true;
   $("status").textContent="正在恢复上次编辑…";
   try{
     const [file,pixels]=await Promise.all([data.sample?null:read(id),data.hasMask?read(id+"-mask"):null,prepareMode(data.mode)]);
     if(data.hasMask&&!pixels||!data.sample&&!file)throw Error();
     if(data.mode===3){
       data.params.pending=new Map();
       for(const i of data.params.patterns)await loadPattern(i);
     }
     if(!(await (file?importFile(file):loadPhoto(SAMPLE,data.filename))))throw Error();
     if(pixels){
       const mask=surface(pixels.width,pixels.height);
       mask.getContext("2d").putImageData(pixels,0,0);
       data.params.mask=lastMask=mask;lastRevision=data.params.revision;
     }
     openStudio(data.mode);p=data.params;
     ({tool,dirty,zoom,tx,ty,split,position}=data);
     $("format").value=data.format;
     controls();compareView();render();
     $("controls").scrollTop=data.scroll;
     toast("已恢复上次编辑");
   }catch{
     // A transient failure fetching a lazy-loaded library must not erase the draft.
     p=null;$("studio").hidden=true;$("home").hidden=false;
     $("status").textContent="草稿恢复失败。刷新重试，或开始新编辑以替换草稿。";
   }finally{$("home").inert=false;}
 }
 for(const event of ["pointerup","click","change"])document.addEventListener(event,save);
 window.addEventListener("pagehide",save);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)save();});
 restore();
 return {save,clear};
})();
