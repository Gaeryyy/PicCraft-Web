function toast(text){
  clearTimeout(toastTimer);$("notice").textContent=text;$("notice").hidden=false;
  toastTimer=setTimeout(()=>$("notice").hidden=true,3000);
}
function hidePop(){clearTimeout(popTimer);$("popover").hidden=true;}
function showPop(img,card){
  if(!matchMedia("(hover:hover)").matches)return;
  clearTimeout(popTimer);
  const pop=$("popover");
  popTimer=setTimeout(()=>{
    if(!img.naturalWidth || !img.matches(":hover"))return;
    const r=card.getBoundingClientRect(),left=r.left>innerWidth-r.right;
    const available=(left?r.left:innerWidth-r.right)-44;
    const scale=Math.min(Math.max(available,200)/img.naturalWidth,(innerHeight-50)/img.naturalHeight,620/img.naturalWidth,530/img.naturalHeight);
    const target=pop.firstElementChild;
    target.src=img.src.replace(/\.webp$/,".jpg");target.width=img.naturalWidth*scale;target.height=img.naturalHeight*scale;
    pop.hidden=false;
    pop.style.left=clamp(left?r.left-pop.offsetWidth-12:r.right+12,8,innerWidth-pop.offsetWidth-8)+"px";
    pop.style.top=clamp(r.top+(r.height-pop.offsetHeight)/2,8,innerHeight-pop.offsetHeight-8)+"px";
  },180);
}

for(const btn of document.querySelectorAll(".help"))btn.onclick=()=>{hidePop();$("manual").showModal();};
window.addEventListener("scroll",hidePop);
$("import").onclick=()=>$("file").click();
$("file").onchange=()=>{importFile($("file").files[0]);$("file").value="";};
$("sample").onclick=()=>loadPhoto(SAMPLE,"示例照片.jpg");
$("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("drag");};
$("drop").ondragleave=()=>$("drop").classList.remove("drag");
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{
  e.preventDefault();$("drop").classList.remove("drag");
  if(!$("home").hidden)importFile(e.dataTransfer.files[0]);
};
async function importFile(file){
  if(!file)return;
  if(!/\.(jpg|jpeg|png|webp|bmp)$/i.test(file.name))return toast("请使用 JPG、PNG、WebP 或 BMP 图片");
  const url=URL.createObjectURL(file);
  try{return await loadPhoto(url,file.name,file);}finally{URL.revokeObjectURL(url);}
}
