function applyPreset(){
 const values={"块状撕裂":[22,4,25,10],"长条拖影":[4,2,85,8],"像素漩涡":[12,3,30,12]};
 [p.block,p.rgb,p.streak,p.noise]=values[p.preset];
 p.dir="横向";p.strength=70;
}
function sortBrightRuns(data,row,active,threshold){
 const brightness=x=>.299*data[row+4*x]+.587*data[row+4*x+1]+.114*data[row+4*x+2];
 let first=0;
 while(first<active.length){
   if(!active[first]){first++;continue;}
   let end=first,sum=0;
   while(end<active.length&&active[end])sum+=brightness(end++);
   if(end-first>=8&&sum>=(end-first)*threshold){
     const order=Array.from({length:end-first},(_,i)=>first+i);
     order.sort((a,b)=>brightness(a)-brightness(b));
     const copy=data.slice(row+4*first,row+4*end);
     for(let i=0;i<order.length;i++){
       for(let ch=0;ch<3;ch++)data[row+4*(first+i)+ch]=copy[4*(order[i]-first)+ch];
     }
   }
   first=end;
 }
}
function isSky(r,g,b){
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
 if(hi>190&&d*255<45*hi)return true;
 if(hi<=80||d*255<=20*hi)return false;
 const hue=hi===b?240+60*(r-g)/d:hi===g?120+60*(b-r)/d:0;
 return hue>170&&hue<280;
}
function glitch(c,img,w,h,p){
 const term=p.kind==="终端美学",rand=rng(p.seed),k=Math.min(w,h)/1000;
 const src=c.getImageData(0,0,w,h),data=src.data,out=c.createImageData(w,h);
 const bands=p.preset==="长条拖影",vortex=p.preset==="像素漩涡";
 const power=term?p.heavy/100:p.strength/100;
 const shift=power*k*(term?145:bands?85:vortex?25:45);
 const rgb=Math.round((term?p.termRgb:p.rgb)*k);
 const band=Math.max(2,Math.round(k*(vortex?3:4))),block=Math.max(4,Math.round(k*p.block));
 const manual=p.area==="手动框选", sky=p.area==="自动天空";
 const boxes=p.regions.map(r=>pixelsOf(r,w,h));
 const faces=p.faces.map(r=>pixelsOf(r,w,h));
 const offsets=n=>Array.from({length:Math.ceil(n/band)},()=>({
   move:(rand()*2-1)*shift,smear:rand()<(term?power*.3:p.streak/100*(bands?.85:.12)),start:rand()*.75
 }));
 const xs=offsets(h),ys=offsets(w);
 const dark=rgbOf(p.dark),light=rgbOf(p.light);
 let covered=0;
 const active=!term&&(bands||vortex)?new Uint8Array(w):null;
 out.data.set(data);
 for(let y=0;y<h;y++){
   active?.fill(0);
   const row=xs[Math.floor(y/band)];
   for(let x=0;x<w;x++){
     const i=4*(y*w+x);
     if(!term&&sky&&(y<h*.04||y>h*.72||!isSky(data[i],data[i+1],data[i+2])))continue;
     const rect=manual&&!term?boxes.find(b=>inside(b,x,y)):null;
     if(manual&&!term&&!rect)continue;
     if(!term&&faces.some(b=>((x-b.x-b.w/2)/(.78*b.w))**2+((y-b.y-b.h/2)/(.92*b.h))**2<1))continue;
     covered++;
     if(active)active[x]=1;
     const col=ys[Math.floor(x/band)];
     let u=x,v=y;
     if(!term&&vortex){
       const a=x-(rect?rect.x+rect.w/2:w/2),b=y-(rect?rect.y+rect.h/2:h*.35);
       const t=Math.max(0,1-Math.hypot(a,b)/(k*540))**2*(.9+power*.8);
       u+=a*(Math.cos(t)-1)-b*Math.sin(t);v+=a*Math.sin(t)+b*(Math.cos(t)-1);
     }
     if(term?p.heavyType==="数据拖影":p.dir!=="纵向"){
       u+=row.move;
       if(row.smear&&x>row.start*w&&x<(row.start+.32)*w)u=row.start*w;
     }
     if(!term&&p.dir!=="横向"){
       v+=col.move;
       if(col.smear&&y>col.start*h&&y<(col.start+.32)*h)v=col.start*h;
     }
     if(term?p.heavyType==="块状错位":!bands){
       const id=Math.floor(x/block)+Math.floor(y/block)*191;
       const t=(Math.imul(id+7919*p.seed,1597334677)>>>0)/4294967296;
       if(t<power*.33){u+=Math.sin(id)*block*3;v+=Math.cos(id)*block;}
     }
     const sy=clamp(Math.round(v),0,h-1)*w;
     const noise=term?0:(rand()-.5)*p.noise*.72;
     for(let n=0;n<3;n++){
       const j=4*(sy+clamp(Math.round(u)+(1-n)*rgb,0,w-1));
       let val=data[j+n]+noise;
       if(term&&p.mix){
         const gray=(.299*data[j]+.587*data[j+1]+.114*data[j+2])/255;
         val+=((dark[n]*(1-gray)+light[n]*gray)-val)*p.mix/100;
       }
       out.data[i+n]=val;
     }
   }
   if(active)sortBrightRuns(out.data,4*y*w,active,bands?150:135);
 }
 c.putImageData(out,0,0);
 if(!term&&sky&&c.canvas===result)$("status").textContent=covered?"天空覆盖 "+(100*covered/(w*h)).toFixed(1)+"%":"未找到天空，请手动框选";
 if(term)terminal(c,w,h,p,faces);
}
function rgbOf(color){return color.slice(1,7).match(/../g).map(n=>parseInt(n,16));}
function terminal(c,w,h,p,faces){
 const rand=rng(p.seed),unit=Math.max(.2,w/900),size=p.size*unit;
 const custom=p.custom.split("\n").filter(t=>t.trim());
 let lines=CODE_POOLS[p.pool]||[];
 if(custom.length)lines=p.combine?lines.concat(custom):custom;
 c.save();c.font=(p.bold?"bold ":"")+size+"px "+p.font;
 c.globalAlpha=p.opacity/100;
 c.shadowBlur=p.glow*unit;c.filter=p.blur?"blur("+p.blur*unit+"px)":"none";
 const count=lines.length?p.density:0;
 for(let i=0;i<count;i++){
   let x=rand()*w*.76,y=size+rand()*(h-size);
   if(p.layout==="bands")y=(i+1)*h/(count+1);
   if(p.layout==="block") {x=w*.5;y=h*.5+(i-count/2)*size*1.34;c.textAlign="center";}
   if(/^(top|bottom)/.test(p.layout)){
     const right=p.layout.endsWith("Right");c.textAlign=right?"right":"left";x=w*(right?.95:.05);
     y=p.layout.startsWith("top")?h*.06+i*size*1.32:h*.95-(count-i-1)*size*1.32;
   }
   if(p.layout==="projected"){
     const b=faces[i%faces.length]||{x:w*.22,y:h*.16,w:w*.56,h:h*.68};
     x=b.x;y=b.y+(Math.floor(i/(faces.length||1))+.5)*b.h/Math.ceil(count/(faces.length||1));
   }
   const str=Array.from(lines[i%lines.length],ch=>rand()<p.char/100?String.fromCharCode(33+Math.floor(rand()*93)):ch).join("");
   if(p.layout!=="projected"&&faces.some(b=>y>b.y&&y<b.y+b.h&&x<b.x+b.w&&x+c.measureText(str).width>b.x))continue;
   c.fillStyle=c.shadowColor=rand()<.7?p.c1:p.c2;
   if(!p.curve)c.fillText(str,x,y,w*.95);
   else{
     const width=c.measureText(str).width;
     let left=x-(c.textAlign==="center"?width/2:c.textAlign==="right"?width:0);
     for(const ch of str){c.fillText(ch,left,y+Math.sin((left-x)/w*7)*p.curve*unit);left+=c.measureText(ch).width;}
   }
 }
 c.restore();
 c.fillStyle="rgba(0,0,0,"+(p.scan/200)+")";
 for(let y=0;y<h;y+=Math.max(3,Math.round(3*unit)))c.fillRect(0,y,w,Math.max(1,unit));
}
