import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4677'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4678')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step,addCatalogFighter,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(()=>{
    const {view,lab,clock,step,addCatalogFighter,match}=window.__audit;
    clock.advance=()=>0;
    for(const [i,x] of [-1.4,1.4].entries()){
     if(addCatalogFighter('bowman',{x,y:0,z:-2.5},0,'red',42+i*137)===null||
        addCatalogFighter('plain',{x,y:0,z:2.55},Math.PI,'blue',168+i*137)===null)throw Error('catalog spawn missed');
    }
    const m=match();let nocking=0;
    for(let i=0;i<420;i++){
     step();
     nocking=[...m.bows.units.values()].filter(b=>b.draw>.24).length;
     if(nocking>=2)break;
    }
    if(nocking<2)throw Error('need real simultaneous nocks');
    lab.collapse();view.sync(lab,1,null);view.clearImpacts();
    view.camera.position.set(1.0,4.7,7.3);view.controls.target.set(0,1.15,-1.7);
    view.controls.update();view.camera.updateMatrixWorld(true);
    const kits=[...view.bowmen.units.values()],original=kits.map(k=>k.root.updateMatrixWorld);
    let updates=0;
    for(const [i,k] of kits.entries())k.root.updateMatrixWorld=function(...args){updates++;return original[i].apply(this,args);};
    try{for(let i=0;i<30;i++)view.sync(lab,1,null);}
    finally{for(const [i,k] of kits.entries())k.root.updateMatrixWorld=original[i];}
    view.renderer.render(view.scene,view.camera);
    const gl=view.renderer.getContext(),size=view.renderer.getDrawingBufferSize(view.pointer.clone()),pixels=new Uint8Array(size.x*size.y*4);
    gl.readPixels(0,0,size.x,size.y,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const data=[];for(let i=0;i<pixels.length;i+=20000)data.push(String.fromCharCode(...pixels.subarray(i,i+20000)));
    const poised=kits.map(k=>[k.weapon.matrixWorld.toArray(),k.arrow.matrixWorld.toArray(),...k.strings.map(s=>s.matrixWorld.toArray())]);
    const snapshot={tick:lab.simulationTick,poised,nocking,updates,draws:view.renderer.info.render.calls,tris:view.renderer.info.render.triangles,data:btoa(data.join('')),size:[size.x,size.y]};
    const projectiles=[];
    let maximum=0;
    for(let i=0;i<380;i++){
     step();
     if(i%6===0){
      const samples=m.bows.arrows.map(a=>[a.id,a.point,a.direction,a.lodged]);
      maximum=Math.max(maximum,samples.length);
      projectiles.push([lab.simulationTick,samples]);
     }
    }
    return {snapshot,projectiles,maximum,arrowHits:m.arrowHits,hits:m.hits,repairs:lab.integrityRepairs};
   });
   assert.equal(result.snapshot.nocking,2);
   assert.equal(result.snapshot.updates,version?0:60);
   assert.ok(result.maximum>=2&&result.arrowHits>0);
   assert.equal(result.repairs,0);
   pair.push(result);await page.close();
  }
  const [before,after]=pair;
  assert.equal(before.snapshot.draws-after.snapshot.draws,4);
  assert.equal(before.snapshot.tris,after.snapshot.tris);
  assert.equal(before.snapshot.tick,after.snapshot.tick);
  assert.deepEqual(before.snapshot.poised,after.snapshot.poised);
  assert.deepEqual(before.projectiles,after.projectiles);
  assert.equal(before.arrowHits,after.arrowHits);
  const a=Buffer.from(before.snapshot.data,'base64'),b=Buffer.from(after.snapshot.data,'base64');
  let strong=0,sum=0;
  for(let i=0;i<a.length;i+=4){
   const delta=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
   if(delta>12)strong++;sum+=delta;
  }
  const pixels=a.length/4;
  assert.ok(strong<pixels*.001&&sum/pixels<.055,JSON.stringify({touch,strong,pixels,mean:sum/pixels}));
  console.log('BOWMAN_LEANER_DRAW_BROWSER_OK',JSON.stringify({touch,nockedTick:after.snapshot.tick,rootBefore:before.snapshot.updates,rootAfter:after.snapshot.updates,drawsBefore:before.snapshot.draws,drawsAfter:after.snapshot.draws,triangles:after.snapshot.tris,hits:after.arrowHits,projectiles:after.maximum,repairs:after.repairs,strong,pixels,mean:sum/pixels}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
