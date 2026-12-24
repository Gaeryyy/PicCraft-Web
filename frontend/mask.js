// 蒙版只在预览分辨率编辑。导出时重新采样，照片始终来自原图。
function copyCanvas(src){
 const dest=surface(src.width,src.height);
 dest.getContext("2d").drawImage(src,0,0);return dest;
}
function saveMask(){
 maskUndo.push(p.mask?copyCanvas(p.mask):null);
 if(maskUndo.length>12)maskUndo.shift();
}
function hasMask(mask){
 if(!mask)return false;
 const a=mask.getContext("2d").getImageData(0,0,mask.width,mask.height).data;
 for(let i=3;i<a.length;i+=4)if(a[i]>0)return true;
 return false;
}
function clipping(p,w,h){
 const src=p.mask,m=surface(src.width,src.height),ctx=m.getContext("2d");
 ctx.drawImage(src,0,0);
 if(p.margin){
   const r=Math.ceil(Math.min(m.width,m.height)*Math.abs(p.margin)/500);
   ctx.globalCompositeOperation=p.margin>0?"source-over":"destination-in";
   for(let i=0;i<16;i++)ctx.drawImage(src,Math.cos(i*Math.PI/8)*r,Math.sin(i*Math.PI/8)*r);
 }
 const layer=surface(w,h),d=layer.getContext("2d");
 if(p.edge==="横竖线"){
   const size=Math.min(w,h)/p.detail;
   const low=surface(Math.max(1,Math.round(w/size)),Math.max(1,Math.round(h/size)));
   const a=low.getContext("2d");
   a.imageSmoothingQuality="high";a.drawImage(m,0,0,low.width,low.height);
   const data=a.getImageData(0,0,low.width,low.height);
   for(let i=3;i<data.data.length;i+=4)data.data[i]=data.data[i]>112?255:0;
   a.putImageData(data,0,0);d.imageSmoothingEnabled=false;d.drawImage(low,0,0,w,h);
 }else d.drawImage(m,0,0,w,h);
 return layer;
}
function collage(c,img,w,h,p){
 if(!p.mask)return;
 c.fillStyle=p.color;c.fillRect(0,0,w,h);
 if(p.patterns.length){
   const rand=rng(p.seed),cell=Math.max(12,Math.min(w,h)/(.8+p.scale*.4));
   const tinted=p.patterns.map(index=>{
     const image=patterns[index],s=Math.min(480/Math.max(image.width,image.height),1);
     const tile=surface(Math.max(1,image.width*s),Math.max(1,image.height*s)),d=tile.getContext("2d");
     d.drawImage(image,0,0,tile.width,tile.height);d.globalCompositeOperation="source-in";
     d.fillStyle=p.accent;d.fillRect(0,0,tile.width,tile.height);return tile;
   });
   for(let j=0;j*cell<h;j++)for(let i=0;i*cell<w+cell;i++){
     const tile=tinted[(p.seed+i+3*j)%tinted.length],k=.8*cell/Math.max(tile.width,tile.height);
     const a=tile.width*k,b=tile.height*k;
     c.drawImage(tile,(i-(j%2)*.5+(rand()-.5)*.08)*cell+(cell-a)/2,(j+(rand()-.5)*.08)*cell+(cell-b)/2,a,b);
   }
 }
 const mask=clipping(p,w,h),d=mask.getContext("2d");d.globalCompositeOperation="source-in";
 d.drawImage(img,0,0);c.drawImage(mask,0,0);
}
function invert(c,img,w,h,p){
 const mask=clipping(p,w,h);
 const radius=p.blur*Math.min(w,h)/3200;
 c.save();c.filter="blur("+radius+"px)"+(p.bg==="黑白"?" grayscale(1)":"");
 c.drawImage(img,0,0);c.restore();
 if(p.bg==="随机适配色"||p.bg==="原色减淡"){
   c.fillStyle=(p.bg==="随机适配色"?p.tint:"#ffffff")+"75";c.fillRect(0,0,w,h);
 }
 if(p.shade){c.fillStyle="#11172255";c.fillRect(0,0,w,h);}
 const random=rng(81);
 if(p.grain){
   const a=c.getImageData(0,0,w,h);
   for(let i=0;i<a.data.length;i+=4){const n=(random()-.5)*26;for(let j=0;j<3;j++)a.data[i+j]+=n;}
   c.putImageData(a,0,0);
 }
 const ctx=mask.getContext("2d");
 ctx.globalCompositeOperation="source-in";
 if(p.base){ctx.fillStyle="#faf8f0";ctx.fillRect(0,0,w,h);}else ctx.drawImage(img,0,0);
 c.drawImage(mask,0,0);
 const cell=Math.max(2,Math.min(w,h)*p.block/1000),size=cell*(1-p.gap/100);
 const bits=p.mask.getContext("2d").getImageData(0,0,p.mask.width,p.mask.height).data;
 const symbols=p.style==="代码"?"01{}<>/;=":"@#*+!&%";
 c.fillStyle=p.color;c.font="bold "+size+"px "+p.font;
 for(let y=cell/2;y<h;y+=cell)for(let x=cell/2;x<w;x+=cell){
   const offset=Math.floor(y*p.mask.height/h)*p.mask.width+Math.floor(x*p.mask.width/w);
   if(bits[4*offset+3]<128)continue;
   if(p.style==="方块")c.fillRect(x-size/2,y-size/2,size,size);
   else c.fillText(symbols[Math.floor(random()*symbols.length)],x-size*.34,y+size*.35);
 }
}
