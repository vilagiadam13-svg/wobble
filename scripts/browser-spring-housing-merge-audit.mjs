import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4671'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4672')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const result=await page.evaluate(()=>{
    const {view,lab,clock,match}=window.__audit;clock.advance=()=>0;lab.setGravity(0);view.setRenderQuality('50');
    const ws=[];
    for(const [i,x] of [-1.03,-.33,.33,1.03].entries()){
     const w=match().spawnLoose('fist',{x,y:1.55+i%2*.20,z:i%2*.32},i%2?.58:-.58);
     ws.push(w);
    }
    const selected=ws[2];
    view.camera.position.set(1.05,3.8,5.9);view.controls.target.set(0,1.48,.08);view.controls.update();view.camera.updateMatrixWorld(true);
    lab.collapse();view.sync(lab,1,null);view.scene.updateMatrixWorld(true);
    window.__fixture={selected,ws};
    const grabPoint=view.fists[selected.owner].housing.position.clone();
    const r=view.renderer.domElement.getBoundingClientRect(),c=grabPoint.project(view.camera);
    const cx=Math.round(r.left+(c.x+1)*r.width/2),cy=Math.round(r.top+(1-c.y)*r.height/2);
    let pick=null;
    for(const dy of [0,2,-2,4,-4,8,-8,12,-12])for(const dx of [0,2,-2,4,-4,8,-8,12,-12]){
     const x=cx+dx,y=cy+dy,h=view.pick(x,y);
     if(!pick&&h?.part.body===selected.body)pick={x,y,point:h.point.toArray()};
    }
    if(!pick){
     const root=view.fists[selected.owner].housing,temp=grabPoint.clone();
     root.traverse(o=>{
      if(!o.isMesh||pick)return;
      const attr=o.geometry.getAttribute('position');
      for(let i=0;i<attr.count&&!pick;i+=Math.max(1,Math.floor(attr.count/100))){
       const v=o.localToWorld(temp.set(attr.getX(i),attr.getY(i),attr.getZ(i))).project(view.camera);
       const sx=Math.round(r.left+(v.x+1)*r.width/2),sy=Math.round(r.top+(1-v.y)*r.height/2);
       for(const dx of [0,1,-1])for(const dy of [0,1,-1]){
        const x=sx+dx,y=sy+dy,h=view.pick(x,y);
        if(!pick&&h?.part.body===selected.body)pick={x,y,point:h.point.toArray()};
       }
      }
     });
    }
    const renderer=view.renderer,gl=renderer.getContext();
    const states=[];
    for(const shadows of [false,true]){
     view.setShadows(shadows);
     for(const ready of [true,false]){
      for(const w of ws)view.fists[w.owner].showReady(ready);
      renderer.render(view.scene,view.camera);
      const size=renderer.getDrawingBufferSize(view.pointer.clone()),p=new Uint8Array(size.x*size.y*4);
      gl.readPixels(0,0,size.x,size.y,gl.RGBA,gl.UNSIGNED_BYTE,p);
      const data=[];for(let i=0;i<p.length;i+=20000)data.push(String.fromCharCode(...p.subarray(i,i+20000)));
      states.push({shadows,ready,shadowReady:renderer.shadowMap.enabled&&!!view.sunlight.shadow.map?.texture,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,data:btoa(data.join('')),size:[size.x,size.y]});
     }
    }
    return {pick,states};
   });
   assert.ok(result.pick,JSON.stringify({touch,version}));
   const p={x:result.pick.x,y:result.pick.y,id:1},cdp=touch?await page.context().newCDPSession(page):null;
   const gesture=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   if(touch)await gesture('touchStart',[p]);else{await page.mouse.move(p.x,p.y);await page.mouse.down();}
   await page.waitForFunction(()=>window.__audit.grab.part?.body===window.__fixture.selected.body);
   if(touch)await gesture('touchEnd');else await page.mouse.up();
   await page.waitForFunction(()=>!window.__audit.grab.part);
   assert.deepEqual(errors,[]);
   pair.push(result);await page.close();
  }
  assert.equal(pair[0].pick.x,pair[1].pick.x);
  assert.equal(pair[0].pick.y,pair[1].pick.y);
  assert.ok(Math.hypot(...pair[0].pick.point.map((v,i)=>v-pair[1].pick.point[i]))<1e-4);
  for(const image of pair){
   assert.notEqual(image.states[0].data,image.states[2].data,'the shadow change must affect the real buffer');
   assert.notEqual(image.states[0].data,image.states[1].data,'readiness is visible in the real buffer');
  }
  for(let i=0;i<pair[0].states.length;i++){
   const [before,after]=pair.map(r=>r.states[i]);
   assert.deepEqual(before.size,after.size);
   assert.equal(before.shadowReady,before.shadows);assert.equal(after.shadowReady,after.shadows);
   assert.equal(before.tris,after.tris);
   assert.ok(before.calls-after.calls>=12,JSON.stringify({touch,i,before:before.calls,after:after.calls}));
   const a=Buffer.from(before.data,'base64'),b=Buffer.from(after.data,'base64');
   let strong=0,sum=0;
   for(let j=0;j<a.length;j+=4){
    const d=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]);
    sum+=d;if(d>12)strong++;
   }
   const pixels=a.length/4;
   assert.ok(strong<pixels*.001&&sum/pixels<.055,JSON.stringify({touch,i,strong,mean:sum/pixels,pixels}));
   console.log('SPRING_HOUSING_MERGE_BROWSER_OK',JSON.stringify({touch,shadows:before.shadows,ready:before.ready,before:before.calls,after:after.calls,triangles:after.tris,strong,pixels,mean:sum/pixels}));
  }
 }
}finally{await browser.close();}
