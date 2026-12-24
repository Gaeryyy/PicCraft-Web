function surface(w,h) {
  const canvas = document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  return canvas;
}
function clamp(n,min=0,max=1) { return Math.min(max, Math.max(min,n)); }

function halftone(c,img,w,h,p,k){
  const pitch=Math.max(3,p.pitch*k);
  if(p.style==="条纹玻璃"){
    const src=c.getImageData(0,0,w,h), dst=c.createImageData(w,h);
    const rad=p.angle*Math.PI/180, dx=Math.cos(rad),dy=Math.sin(rad);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const t=(x*dx+y*dy)*Math.PI/pitch;
      const shift=Math.sin(t)*pitch*p.contrast/100;
      const j=(clamp(Math.round(y+dy*shift),0,h-1)*w+clamp(Math.round(x+dx*shift),0,w-1))*4;
      const i=(y*w+x)*4;
      for(let a=0;a<3;a++)dst.data[i+a]=src.data[j+a]+20*Math.cos(t);
      dst.data[i+3]=src.data[j+3];
    }
    c.putImageData(dst,0,0);
    return;
  }
  const sw=Math.max(1,Math.round(w/pitch)), sh=Math.max(1,Math.round(h/pitch));
  const sample=surface(sw,sh).getContext("2d");
  sample.drawImage(img,0,0,sw,sh);
  const pixels=sample.getImageData(0,0,sw,sh).data;
  c.fillStyle=p.paper;c.fillRect(0,0,w,h);
  const inks=p.style==="CMYK 印刷"?["#00ccee","#ff0099","#ffed00","#17171b"]:[p.ink];
  c.globalCompositeOperation="multiply";
  inks.forEach((ink,channel)=>{
    const a=(p.angle+[15,75,0,45][channel]*(inks.length>1))*Math.PI/180;
    const dx=Math.cos(a)*pitch,dy=Math.sin(a)*pitch;
    const maxI=Math.ceil((Math.abs(w*dx)+Math.abs(h*dy))/(2*pitch*pitch))+1;
    const maxJ=Math.ceil((Math.abs(w*dy)+Math.abs(h*dx))/(2*pitch*pitch))+1;
    c.fillStyle=ink;
    for(let j=-maxJ;j<=maxJ;j++){
      c.beginPath();
      for(let i=-maxI;i<=maxI;i++){
        const x=w/2+i*dx-j*dy,y=h/2+i*dy+j*dx;
        if(x < -pitch || y < -pitch || x>w+pitch || y>h+pitch)continue;
        const idx=4*(clamp(Math.floor(y*sh/h),0,sh-1)*sw+clamp(Math.floor(x*sw/w),0,sw-1));
        const black=1-Math.max(pixels[idx],pixels[idx+1],pixels[idx+2])/255;
        let density=1-(pixels[idx]*.299+pixels[idx+1]*.587+pixels[idx+2]*.114)/255;
        if(inks.length>1) density=channel===3?black:(1-pixels[idx+channel]/255-black)/(1-black||1);
        const r=pitch*.68*Math.pow(clamp((density-.5)*p.contrast/100+.5),.65);
        if(r>0){c.moveTo(x+r,y);c.arc(x,y,r,0,Math.PI*2);}
      }
      c.fill();
    }
  });
}

function pixelsOf(b,w,h){return {x:b.x*w,y:b.y*h,w:b.w*w,h:b.h*h};}
