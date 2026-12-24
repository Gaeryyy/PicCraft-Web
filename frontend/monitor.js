function monitor(c,img,w,h,p,k,live){
  k=Math.min(w,h)/600;
  if(p.invert&&p.mask){invert(c,img,w,h,p);img=copyCanvas(c.canvas);}
  else if(!p.invert&&p.tone==="黑白"){c.filter="grayscale(1)";c.drawImage(img,0,0);c.filter="none";img=copyCanvas(c.canvas);}
  else if(!p.invert&&p.tone==="冷色"){c.fillStyle="#1e558c1c";c.fillRect(0,0,w,h);}
  c.fillStyle="rgba(180,220,255,"+p.scan/255+")";
  const step=Math.max(3,Math.round(13*k));
  for(let y=0;y<h;y+=step)c.fillRect(0,y,w,Math.max(1,k));
  const archive=p.layout!=="监控取景器";
  const margin=archive?.045:.022;
  if(archive){
    c.strokeStyle="#ebf0f5ba";c.lineWidth=k;
    c.strokeRect(w*margin,h*.12,w*(1-2*margin),h*.79);
  }
  if(live)hits=[];
  const boxes=p.boxes.map(b=>pixelsOf(b,w,h));
  const occupied=boxes.slice(), gap=8*k;
  c.strokeStyle=p.color;c.lineWidth=Math.max(1,k*p.line);
  const line=p.fontSize*k*1.6; c.font="bold "+line+"px "+p.font;
  const labels=boxes.map((b,i)=>{
    const label=p.boxes[i].label;
    const lines=label.split("\n").slice(0,4);
    const size=label?Math.min(w,Math.max(...lines.map(t=>c.measureText(t).width))+10*k):0;
    const height=lines.length*line*1.25+4*k;
    const r={x:Math.min(b.x,w-size),y:b.y>=height?b.y-height:b.y,w:size,h:height,lines};
    if(label)occupied.push(r);
    return r;
  });
  boxes.map((b,i)=>({b,i})).sort((a,b)=>Number(!!p.boxes[b.i].pin)-Number(!!p.boxes[a.i].pin)).forEach(({b,i})=>{
    const {zoom,pin}=p.boxes[i];
    if(!p.showZoom||!zoom||p.boxes[i].hide)return;
    let best=null,dist=Infinity;
    // 优先选择靠近监控框的空位，逐步减小长边，始终保持选区比例。
    for(let n=zoom;n>=4 && !best;n--){
      const ratio=n*.01*Math.min(w,h)/Math.max(b.w,b.h);
      const tw=b.w*ratio, th=b.h*ratio;
      if(pin){best={x:clamp(pin.x*w,0,w-tw),y:clamp(pin.y*h,0,h-th),w:tw,h:th};break;}
      const cx=b.x+(b.w-tw)/2,cy=b.y+(b.h-th)/2;
      const xs=[gap,w-tw-gap,cx],ys=[gap,h-th-gap,cy];
      occupied.forEach(o=>{xs.push(o.x-tw-gap,o.x+o.w+gap);ys.push(o.y-th-gap,o.y+o.h+gap);});
      for(const x of xs)for(const y of ys){
        if(x<0||y<0||x+tw>w||y+th>h)continue;
        const d=(x-cx)**2+(y-cy)**2;
        if(d>=dist||occupied.some(o=>x<o.x+o.w+gap/2&&x+tw+gap/2>o.x&&y<o.y+o.h+gap/2&&y+th+gap/2>o.y))continue;
        best={x,y,w:tw,h:th};dist=d;
      }
    }
    if(!best)return;
    occupied.push(best);if(live)hits.push({x:best.x/w,y:best.y/h,w:best.w/w,h:best.h/h,i});
    const x=b.x+b.w/2,y=b.y+b.h/2,dx=best.x+best.w/2-x,dy=best.y+best.h/2-y;
    const t=1/Math.max(Math.abs(2*dx/b.w),Math.abs(2*dy/b.h));
    if(t<1){c.beginPath();c.moveTo(x+t*dx,y+t*dy);c.lineTo(x+dx,y+dy);c.stroke();}

    c.drawImage(img,b.x,b.y,b.w,b.h,best.x,best.y,best.w,best.h);
    c.strokeRect(best.x,best.y,best.w,best.h);
  });
  boxes.forEach((b,i)=>{
    const r=labels[i];
    c.strokeRect(b.x,b.y,b.w,b.h);
    if(!r.w)return;
    c.fillStyle=p.color;c.fillRect(r.x,r.y,r.w,r.h);
    c.fillStyle="#fff";r.lines.forEach((txt,n)=>c.fillText(txt,r.x+5*k,r.y+line*(n*1.25+1),r.w));
  });
  c.font="bold "+14*k+"px Consolas";
  c.fillStyle=p.color;c.fillText(p.camera,w*margin,h*(margin+.037),w*.55);
  c.textAlign="right";c.fillText(p.timestamp,w*(1-margin)-24*k,h*(margin+.037),w*.32);
  c.textAlign="left";c.fillStyle="#dce6f0ce";
  c.fillText(archive?"EVIDENCE FILE  /  SUBJECT TRACKING":"CCTV 01  ·  SYSTEM UPDATE",w*margin,h*(1-margin-.014),w*.85);
  if(p.warning){
    c.fillStyle="#ffd21f";c.beginPath();c.moveTo(w-31*k,12*k);c.lineTo(w-6*k,12*k);c.lineTo(w-6*k,36*k);c.fill();
    c.fillStyle="#121212";c.fillText("!",w-16*k,25*k);
  }
}
