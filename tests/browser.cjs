// Run with Playwright installed, from the project directory.
const {chromium}=require("playwright"), {spawn}=require("child_process");
const {pathToFileURL}=require("url"),path=require("path"),assert=require("node:assert/strict");
const root=path.resolve(process.argv[2]||"newweb"),out=process.env.SHOTS;
(async()=>{
 const browser=await chromium.launch({channel:process.env.CHANNEL||"msedge",headless:true,args:["--enable-unsafe-swiftshader"]});
 const server=spawn(process.env.PYTHON||"python",["-B",path.join(root,"server/app.py")],{env:{...process.env,PORT:"18765"},windowsHide:true});
 server.stderr.on("data",chunk=>{if(!chunk.toString().includes("HTTP/1.1"))console.error(chunk.toString())});
 try{
 const page=await browser.newPage({viewport:{width:1080,height:760}});
 const errors=[];
 page.setDefaultTimeout(7000);
 page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
 page.on("console",msg=>{if(msg.type()==="error")console.error(msg.text().slice(0,150))});
 const shot=async name=>{if(out)await page.screenshot({path:path.join(out,name+".png")});};
 const click=async selector=>page.locator(selector).click();
 const btn=async name=>page.getByRole("button",{name,exact:true}).click();
 const wait=async()=>page.waitForTimeout(260);
 const drag=async(a,b,c,d)=>{
  const r=await page.locator("#paper").boundingBox();
  await page.mouse.move(r.x+r.width*a,r.y+r.height*b);
  await page.mouse.down();await page.mouse.move(r.x+r.width*c,r.y+r.height*d,{steps:10});await page.mouse.up();
 };
 async function save(){
  const [d]=await Promise.all([page.waitForEvent("download"),click("#save")]);
  const buf=require("fs").readFileSync(await d.path());
  const dims=await page.evaluate(async data=>{const im=new Image;im.src="data:image/png;base64,"+data;await im.decode();return [im.width,im.height];},buf.toString('base64'));
  console.log(d.suggestedFilename(),dims);
  assert.deepEqual(dims,await page.evaluate(()=>mode===0?[result.width,result.height]:[master.naturalWidth,master.naturalHeight]));
  if(d.suggestedFilename().endsWith(".jpg"))assert.equal(buf.readUInt16BE(0),0xffd8);
 }
 async function back(){
   await click("#homeButton");await wait();if(await page.locator("#confirm").isVisible())await btn("放弃编辑");
 }
 page.on('requestfailed',r=>console.log('failed',r.url().slice(0,100)));
 page.on('response',r=>{if(r.url().includes('/api/'))console.log(r.url(),r.status())});
 if(!process.env.ONLY_API){
 await page.context().setOffline(true);
 await page.goto(pathToFileURL(path.join(process.argv[3]||path.join(root,"frontend"),"index.html")).href);
 assert.equal(await page.locator(".card:enabled").count(),5);
 assert.equal(await page.locator(".cover img").count(),6);
 assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".cover img")).every(img=>img.naturalWidth>0)));
 assert.ok(await page.evaluate(()=>typeof SHAPES==="undefined"&&typeof PATTERNS==="undefined"));
 await wait();await shot("newhome");
 for(const img of await page.locator(".cover img").all()){
   await img.hover();await wait();assert.ok(await page.locator("#popover").isVisible());
   assert.match(await page.locator("#popover img").getAttribute("src"),/\.jpg$/);
 }
 await click("#sample");await page.waitForFunction(()=>!!master);
 for(let i=0;i<5;i++){
   await click(".card:nth-child("+(i+1)+")");await wait();console.log("mode",i);
   await shot("web"+i);
   if(i===0){
    assert.deepEqual(await page.evaluate(()=>[p.side,p.ratio,result.width,result.height]),["下",33,736,735]);
    assert.deepEqual(await page.evaluate(()=>[defaultPanel(400,600),defaultPanel(400,400),defaultPanel(420,400),defaultPanel(300,960)]),
      [{side:"右",ratio:50},{side:"右",ratio:100},{side:"下",ratio:30},{side:"右",ratio:100}]);
    assert.ok(await page.evaluate(()=>{
      const swatch=surface(16,16).getContext("2d");
      swatch.drawImage(preview,0,0,16,16);
      const pixels=swatch.getImageData(0,0,16,16).data;
      for(let i=0;i<pixels.length;i+=4)
        if(p.color==="#"+Array.from(pixels.slice(i,i+3),n=>n.toString(16).padStart(2,"0")).join(""))return true;
      return false;
    }));
    await page.setViewportSize({width:375,height:812});
    const broken=await page.evaluate(async()=>{
      const icons=[...document.querySelectorAll(".library img")];
      if(icons.length!==37)throw Error("图标数量不符");
      const ctx=surface(64,64).getContext("2d",{willReadFrequently:true});
      const failures=[];
      for(const img of icons){
        await img.decode();
        ctx.clearRect(0,0,64,64);ctx.drawImage(img,0,0,64,64);
        if(!ctx.getImageData(0,0,64,64).data.some((v,i)=>i%4===3&&v>80))failures.push(img.alt);
      }
      return failures;
    });
    assert.deepEqual(broken,[]);
    await page.setViewportSize({width:1080,height:760});
    await page.selectOption('[aria-label="色块方向"]',"右");
    await btn("恢复等大");await wait();
    assert.deepEqual(await page.evaluate(()=>{
      const src=surface(120,120),ctx=src.getContext("2d"),out=surface(1,1);
      ctx.fillStyle="red";ctx.fillRect(0,0,60,120);
      ctx.fillStyle="blue";ctx.fillRect(60,0,60,120);
      return [...vectorShapes.keys(),"水滴","爱心","圆点","星星","音符","文字"].filter(shape=>{
        const spec={...p,shape,manual:[{x:0,y:0,w:1,h:1}],count:0,color:"#ffffff",symmetry:"文字特殊模式"};
        hollow(src,out,spec,false);
        const a=out.getContext("2d").getImageData(120,0,120,120).data;
        return !a.some((v,i)=>i%4===1&&v<150)||a.some((v,i)=>i%4===1&&v<150&&
          (Math.floor(i/4)%120<59?a[i-1]<a[i+1]:Math.floor(i/4)%120>60&&a[i+1]<a[i-1]));
      });
    }),[]);
    await page.locator('[aria-label="自动数量"]').fill("0");
    await page.selectOption('[aria-label="图案"]',"圆点");
    await btn("添加图案");await drag(.25,.2,.38,.5);await wait();
    const box=await page.evaluate(()=>p.manual[0]);
    assert.deepEqual(Object.keys(box).sort(),["h","w","x","y"]);
    const pair=()=>page.evaluate(()=>{
     const out=surface(1,1);draw(master,out,false);
     const bytes=c=>c.getContext("2d").getImageData(0,0,c.width,c.height).data;
     const a=bytes(out),b=bytes(result);
     // Canvas 预览与原 JPEG 取样的舍入误差可达两个色阶。
     let max=0;
     for(let i=0;i<a.length;i++){
       const delta=Math.abs(a[i]-b[i]);
       max=Math.max(delta,max);
     }
     if(max>3)throw Error("手动图案预览与导出不匹配，最大色差 "+max);
     return [out,result].flatMap(canvas=>[0,1].map(i=>{
      const half=surface(master.width,master.height);
      half.getContext("2d").drawImage(canvas,-i*master.width,0);
      return half.toDataURL();
     }));
    });
    let previous=await pair();
    for(const change of [
      ()=>page.selectOption('[aria-label="图案"]',"星星"),
      ()=>click(".library button:nth-child(2)"),
      ()=>page.selectOption('[aria-label="图案"]',"文字"),
      ()=>page.locator('[aria-label="镂空文字"]').fill("PIC"),
      ()=>page.selectOption('[aria-label="字体"]',"Georgia")
    ]){
      await change();await wait();
      const next=await pair();
      assert.ok(next.every((v,i)=>v!==previous[i]),"手动镂空或色块碎片未更新");
      assert.deepEqual(await page.evaluate(()=>p.manual[0]),box);
      previous=next;
    }
    await drag(.05,.55,.16,.8);
    await page.selectOption('[aria-label="图案"]',"星星");
    await btn("撤销增删");await wait();
    assert.deepEqual(await page.evaluate(()=>p.manual),[box]);
    assert.ok(await page.evaluate(()=>pieces(preview.width,preview.height,p)[0].mask.path instanceof Path2D));
    await click("#plus");const r=await page.locator("#paper").boundingBox();
    await page.keyboard.down("Space");assert.ok(await page.locator("#original").isVisible());await page.keyboard.up("Space");
    await click("#compare");await drag(.5,.5,.6,.5);assert.deepEqual(await page.locator("#paper").boundingBox(),r);await click("#compare");
    await page.reload();await page.waitForFunction(()=>p?.geometry&&mode===0);
    assert.deepEqual(await page.evaluate(()=>p.manual),[box]);
    assert.equal(await page.evaluate(()=>zoom),1.25);
   }
   if(i===1){
    console.log("webgl",await page.evaluate(()=>shader.available()));
    for(const key of ["glass","cmyk","dots"]){
     await page.locator('[aria-label="滤镜"]').selectOption(key);await wait();await shot("web"+key);
     assert.ok(await page.evaluate(()=>result.toDataURL()!==original.toDataURL()));
    }
   }
   if(i===2){
    await drag(.51,.31,.76,.72);await wait();assert.equal(await page.evaluate(()=>hits.length),1);
    await page.locator('[aria-label="放大框尺寸 %"]').fill("35");await wait();
    assert.equal(await page.evaluate(()=>p.boxes[0].zoom),35);await shot("webmon");
   }
   if(i===3){await btn("矩形保留");await drag(.29,.06,.72,.99);await click(".library button:nth-child(5)");await wait();await shot("webpatt");}
   if(i===4){
    for(const preset of ["像素漩涡","长条拖影","块状撕裂"]){
     await page.locator('[aria-label="预设"]').selectOption(preset);await wait();
     assert.ok(await page.evaluate(()=>result.toDataURL()!==original.toDataURL()));
    }
    await page.locator('[aria-label="故障模式"]').selectOption("终端美学");await wait();await shot("webterm");
    await page.reload();await page.waitForFunction(()=>mode===4&&p?.kind==="终端美学");
   }
   await save();await back();
 }
 const large=await page.evaluate(()=>{const canvas=surface(1671,1540);canvas.getContext("2d").drawImage(master,0,0,1671,1540);return canvas.toDataURL().split(",")[1]});
 await page.setInputFiles("#file",{name:"导入.png",mimeType:"image/png",buffer:Buffer.from(large,"base64")});
 await page.waitForFunction(()=>filename==="导入.png");
 await btn("半调风格");await page.selectOption("#format","JPEG");await wait();
 await page.reload();await page.waitForFunction(()=>!!p&&mode===1&&master.naturalWidth===1671);
 assert.equal(await page.inputValue("#format"),"JPEG");await save();await back();
 await page.context().setOffline(false);
 }else await page.waitForTimeout(2500);
 await page.goto("http://127.0.0.1:18765/");
 await page.waitForFunction(()=>online);
 await click("#sample");await page.waitForFunction(()=>!!master);
 await btn("数码监控");await btn("自动识别人脸");
 await page.waitForFunction(()=>!busy&&p.boxes.length>0);
 await page.locator('[aria-label="主体反选"]').check();await btn("框选主体");await drag(.31,.01,.88,.99);await btn("提取主体");
 await page.waitForFunction(()=>!busy&&p.mask!==undefined&&!!p.mask,null,{timeout:25000});
 await wait();await shot("sam");
 const beforeReload=await page.evaluate(()=>[p.boxes,p.mask.toDataURL()]);
 await page.reload();await page.waitForFunction(()=>mode===2&&p?.mask);
 assert.deepEqual(await page.evaluate(()=>[p.boxes,p.mask.toDataURL()]),beforeReload);
 await back();
 await btn("背景拼贴");await btn("自动识别主体");await page.waitForFunction(()=>!busy&&!!p.mask);
 await click(".library button:nth-child(1)");await page.locator('[aria-label="边界方式"]').selectOption("曲线");
 await wait();await shot("u2net");await btn("擦除涂抹");await drag(.55,.25,.75,.45);
 await btn("撤销涂抹");await save();await back();
 await page.setViewportSize({width:390,height:844});await wait();await shot("newmobile");
 assert.deepEqual((await page.locator("#actions p").first().innerText()).split("\n").slice(0,3),
   ["让你的照片更加有趣吧，","选择一张你喜欢的照片，","随意地开始！"]);
 await btn("背景拼贴");
 await page.waitForFunction(()=>document.querySelectorAll(".library img").length===58&&
   Array.from(document.querySelectorAll(".library img")).every(img=>img.complete&&img.naturalWidth>0&&img.naturalWidth<=112));
 for(const [width,height] of [[390,844],[320,568],[360,800],[844,390]]){
   await page.setViewportSize({width,height});await wait();
   const tools=await page.locator("#peek,#compare,#format,#save").evaluateAll(els=>els.map(el=>el.getBoundingClientRect()));
   const header=await page.locator("#studio header").boundingBox();
   assert.equal(tools.length,4);
   assert.ok(tools.every(t=>Math.abs(t.y+t.height/2-tools[0].y-tools[0].height/2)<1));
   assert.ok(tools[0].x>=header.x-1&&Math.abs(tools[3].right-header.x-header.width)<1);
   const bounds=await page.locator("#stage").boundingBox();
   await page.locator("#controls").evaluate(el=>el.scrollTop=el.scrollHeight);
   await wait();
   assert.deepEqual(await page.locator("#stage").boundingBox(),bounds);
   assert.ok(await page.evaluate(()=>scrollY===0&&$("controls").scrollTop>0&&$("controls").getBoundingClientRect().bottom<=innerHeight));
 }
 await click(".library button:last-child");
 await page.waitForFunction(()=>p.patterns.includes(57)&&patterns[57].naturalWidth>0);
 await btn("清空图案");await btn("随机图案");
 await page.waitForFunction(()=>p.patterns.length===1&&!p.pending.size);
 await page.setViewportSize({width:390,height:844});
 await btn("保留涂抹");await wait();
 const cdp=await page.context().newCDPSession(page);
 const touch=(type,...points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
 const r=await page.locator("#paper").boundingBox();
 const finger=(id,dx)=>({id,x:r.x+r.width/2+dx,y:r.y+r.height/2});
 await touch("touchStart",finger(1,-35));
 await touch("touchStart",finger(1,-35),finger(2,35));
 await touch("touchMove",finger(1,-65),finger(2,85));
 await touch("touchEnd");await wait();
 assert.ok(await page.evaluate(()=>zoom>2&&tx>0&&!p.mask&&!drag&&!fingers.size));
 await click("#compare");await wait();
 const view=await page.evaluate(()=>[p.patterns,zoom,tx,ty,split]);
 await page.reload();await page.waitForFunction(()=>mode===3&&!!p&&patterns[p.patterns[0]]);
 await wait();
 assert.deepEqual(await page.evaluate(()=>[p.patterns,zoom,tx,ty,split]),view);
 await back();
 await page.reload();await wait();assert.ok(await page.isVisible("#home"));
 assert.deepEqual(errors,[]);
 console.log("PASS");
 }finally{server.kill();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
