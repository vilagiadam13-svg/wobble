import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origins=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const origin of origins){
   const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1200,height:800},deviceScaleFactor:1});
   page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__batShellAudit={view,lab,clock,reset,grab,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.selectOption('#render-quality','50');
   pair.push(await page.evaluate(()=>{
    const a=window.__batShellAudit,{lab,view,clock,reset}=a;
    document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
    clock.advance=()=>0;reset(true);clock.setPaused(true);
    const m=a.match(),weapons=[];
    for(const [i,x] of [-3,-2,-1,0,1,2,3,4].entries()){
     const bat=m.spawnLoose('thunder',{x,y:1.04,z:i%2*.68},i*Math.PI/6);if(!bat)throw Error('missing test bat');
     if(i%3){bat.discharge(true);if(i%3===2)bat.remaining=Math.floor(bat.remaining/2);}
     weapons.push(bat);
    }
    lab.collapse();const rows=[];
    for(const [name,eye,target,shadow] of [
     ['crowd',[.9,3.8,8.2],[.4,1.15,.2],false],
     ['close',[1,1.8,3.8],[1,1.1,.2],false],
     ['shadow',[.9,3.8,8.2],[.4,1.15,.2],true],
     ['restored',[.9,3.8,8.2],[.4,1.15,.2],false],
    ]){
     view.camera.position.set(...eye);view.controls.target.set(...target);view.controls.update();
     view.setShadows(shadow);view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
     const gl=view.renderer.getContext(),bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
     gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
     let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
     const data=view.renderer.info.render,charges=view.bats.filter(b=>b.group.visible).map(b=>b.group.children.filter(m=>m.name.startsWith('charge')||m.name==='tip').map(y=>[y.name,y.material.color.getHex(),y.material.emissiveIntensity]));
     rows.push({name,draws:data.calls,triangles:data.triangles,charges,bitmap:btoa(binary),repairs:lab.integrityRepairs});
    }
    const isolated=weapons[4];window.__pickAuditBat=isolated;
    isolated.body.setTranslation({x:0,y:.85,z:4.4},true);isolated.body.setRotation({x:0,y:0,z:0,w:1},true);
    isolated.previous=isolated.current={p:isolated.body.translation(),q:isolated.body.rotation()};
    const p=isolated.body.translation();view.camera.position.set(p.x+.3,p.y+1.3,p.z+4.1);view.controls.target.set(p.x,p.y+.55,p.z);view.controls.update();view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    return rows;
   }));
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const where=await page.evaluate(()=>{
    const {view}=window.__batShellAudit,b=window.__pickAuditBat,r=view.renderer.domElement.getBoundingClientRect(),p=b.body.translation();
    view.camera.updateMatrixWorld(true);
    const center=view.camera.position.clone().set(p.x,p.y+.63,p.z).project(view.camera),x=r.left+(center.x+1)*r.width/2,y=r.top+(1-center.y)*r.height/2;
    for(const dx of [0,4,-4,8,-8,12,-12,16,-16,22,-22])for(const dy of [0,4,-4,8,-8,12,-12,16,-16,22,-22])if(view.pick(x+dx,y+dy)?.part.body===b.body)return {x:x+dx,y:y+dy};
    return null;
   });
   assert.ok(where,JSON.stringify({touch,server:origin.port}));
   if(touch){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...where,id:1}]});
    await page.waitForFunction(()=>window.__batShellAudit.grab.part?.body===window.__pickAuditBat.body);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{
    await page.mouse.move(where.x,where.y);await page.mouse.down();
    await page.waitForFunction(()=>window.__batShellAudit.grab.part?.body===window.__pickAuditBat.body);
    await page.mouse.up();
   }
   await page.waitForFunction(()=>!window.__batShellAudit.grab.part);
   await page.close();
  }
  for(const [i,old] of pair[0].entries()){
   const next=pair[1][i],a=Buffer.from(old.bitmap,'base64'),b=Buffer.from(next.bitmap,'base64');assert.equal(a.length,b.length);
   let count=0,max=0,large=0;
   for(let j=0;j<a.length;j+=4){
    const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]));
    if(d>0)count++;if(d>2)large++;max=Math.max(max,d);
   }
   assert.deepEqual(next.charges,old.charges);
   assert.equal(next.triangles,old.triangles);
   assert.deepEqual([old.repairs,next.repairs],[0,0]);
   assert.ok(large<=8&&count<=300,JSON.stringify({name:old.name,count,max,large}));
   if(old.name==='shadow'){assert.equal(next.draws,old.draws);assert.equal(count,0);}
   else assert.ok(next.draws<old.draws);
   console.log('THUNDER_SHELL_BATCH_FRAME',JSON.stringify({touch,name:old.name,draws:[old.draws,next.draws],triangles:old.triangles,pixelsChanged:count,large,max}));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
