import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origins=[new URL(process.env.PERF_BASE_URL||'http://127.0.0.1:4838'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4839')];
assert.ok(origins.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 for(const touch of [false,true]){
  const pair=[];
  for(const base of origins){
   const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   p.on('pageerror',e=>errors.push(String(e)));
   await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,ffa:true,'render-quality':'50',shadows:false})));
   await p.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,match:()=>match}; '+anchor)});
   });
   await p.goto(new URL('/ragdoll.html?debug=1',base).href);
   await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
   if(touch)await p.locator('#crowd-trial').tap();else await p.locator('#crowd-trial').click();
   await p.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const report=await p.evaluate(async()=>{
    const {view,lab,clock,step,match}=window.__audit,m=match();
    const poses=[];
    const digest=async()=>{
     const bodies=[],seen=new Set();
     lab.world.forEachRigidBody(b=>{if(b.isDynamic()&&!seen.has(b.handle)){seen.add(b.handle);bodies.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);}});
     const arr=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({bodies,hp:m.health,hits:m.hits}))));
     return Array.from(arr).map(x=>x.toString(16).padStart(2,'0')).join('');
    };
    for(let i=0;i<600;i++){
     clock.singleStep(step);if(i===239||i===479)poses.push(await digest());
    }
    view.sync(lab,1,null);view.frameFighters(lab,i=>m.alive(i));view.controls.update();
    const original=Object.values(view.batches).map(mesh=>mesh.geometry);
    const gl=view.renderer.getContext(),buffer=new Uint8Array(4),rows={};
    const med=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
    for(const [quality,shadows] of [['50',false],['75',false],['75',true],['50',true],['50',true],['75',true],['75',false],['50',false]]){
     view.setRenderQuality(quality);view.setShadows(shadows);
     const summary=rows[quality+'-'+shadows]??={tri:0,calls:0,flush:[]};
     for(let i=0;i<5;i++){
      if(shadows)view.sunlight.shadow.needsUpdate=true;
      view.sync(lab,1,null);view.render(1800+i*16.67);
      const start=performance.now();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
      if(i>1)summary.flush.push(performance.now()-start);
      summary.tri=view.renderer.info.render.triangles;summary.calls=view.renderer.info.render.calls;
     }
    }
    if(Object.values(view.batches).some((mesh,i)=>mesh.geometry!==original[i]))throw Error('left a reduced mesh on the pick geometry');
    for(const v of Object.values(rows))v.flush=med(v.flush);
    return {poses,after:await digest(),hits:m.hits,alive:m.living,repairs:lab.integrityRepairs,sample:rows};
   });
   assert.ok(report.hits>0&&report.repairs===0);
   pair.push(report);await p.close();
  }
  const [before,after]=pair;
  assert.deepEqual(after.poses,before.poses);assert.equal(after.after,before.after);
  for(const shadow of [false,true]){
   assert.equal(after.sample['75-'+shadow].tri,before.sample['75-'+shadow].tri);
   assert.ok(after.sample['50-'+shadow].tri<before.sample['50-'+shadow].tri*.86,JSON.stringify(pair));
   assert.ok(after.sample['50-'+shadow].calls<=before.sample['50-'+shadow].calls);
  }
  console.log('TIMBER_PERFORMANCE_RENDER_COMPARE',JSON.stringify({touch,before,after}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
