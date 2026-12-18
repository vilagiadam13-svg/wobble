import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {makeTimberTwentyFixture} from './timber-twenty-fixture.mjs';
const a=new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:40361'),b=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40362');
assert.ok([a,b].every(url=>url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
 args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const origin of [a,b]){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1,reducedMotion:'reduce'}:{viewport:{width:1366,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42',ffa:true,'render-quality':'100'})));
   await page.route('**/src/ragdoll-main.ts*',async request=>{
    const response=await request.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,addCatalogFighter,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const fixture=await page.evaluate(makeTimberTwentyFixture);
   assert.equal(fixture.count,20);assert.equal(fixture.repairs,0);
   const report=await page.evaluate(()=>{
    const {view,lab,step,draw,match}=window.__audit,r=view.renderer,g=r.getContext();
    const [eye,target]=[[16,5.4,-5.7],[14,3,-7.3]],frames=[];
    const width=r.domElement.width,height=r.domElement.height,data=new Uint8Array(width*height*4);
    view.setShadows(true);
    for(let i=0;i<8;i++){
     // Real deterministic active battle steps, then a different follow angle.
     for(let j=0;j<12;j++)step();
     view.camera.position.set(...eye);view.camera.position.x-=i*.135;
     view.controls.target.set(...target);view.controls.target.x-=i*.10;
     view.controls.update();view.camera.updateMatrixWorld(true);
     lab.collapse();view.setHealth(match().health);view.sync(lab,1,null);
     const now=1000+i*16.67;view.lastFrame=now;draw(now);
     g.readPixels(0,0,width,height,g.RGBA,g.UNSIGNED_BYTE,data);
     let hash=0x811c9dc5,sum=0;
     for(const sample of data){hash=Math.imul(hash^sample,0x01000193);sum+=sample;}
     frames.push({pixels:[hash>>>0,sum],triangles:r.info.render.triangles,draws:r.info.render.calls,
      tick:lab.simulationTick,hits:match().hits,health:[...match().health]});
    }
    const parts=lab.parts.map(p=>[p.unit,p.def.name,p.body.translation(),p.body.rotation(),p.body.linvel()]);
    return {frames,parts,repairs:lab.integrityRepairs};
   });
   pair.push(report);await page.close();
  }
  const [before,after]=pair;
  assert.equal(after.repairs,0);
  assert.deepEqual(after.parts,before.parts);
  for(const [i,frame] of after.frames.entries()){
   const original=before.frames[i];
   assert.deepEqual([frame.tick,frame.hits,frame.health,frame.pixels],[original.tick,original.hits,original.health,original.pixels]);
   assert.ok(frame.triangles<original.triangles*.65&&frame.draws<=original.draws);
  }
  console.log('TIMBER_COLOR_MOTION',JSON.stringify({touch,ticks:after.frames.map(f=>f.tick),before:before.frames.map(f=>f.triangles),
   after:after.frames.map(f=>f.triangles),hits:after.frames.at(-1).hits,repairs:after.repairs,samePixels:true,sameSolver:true}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
