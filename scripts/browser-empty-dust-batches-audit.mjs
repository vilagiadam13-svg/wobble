import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4682'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4683')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50',ffa:false})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(()=>{
    const {view,lab,clock,step}=window.__audit,fx=view.timberFX,meshes=[fx.dust,fx.dirt],renderer=view.renderer;
    clock.advance=()=>0;const advance=fx.update.bind(fx);fx.update=()=>{};
    view.camera.position.set(1,5,3.8);view.controls.target.set(0,.7,-3.6);view.controls.update();view.camera.updateMatrixWorld(true);
    const events=[],effect=view.timberImpact.bind(view);
    view.timberImpact=e=>{events.push([lab.simulationTick,e.kind,e.point,e.strength,e.velocity]);effect(e);};
    const draw=renderer.renderBufferDirect;
    function inspect(label){
     const calls=[0,0],versions=meshes.map(m=>m.instanceMatrix.version);
     for(let i=0;i<8;i++)advance(1/120);
     const changes=meshes.map((m,i)=>m.instanceMatrix.version-versions[i]);
     const batches=meshes.map(m=>({count:m.count,visible:m.visible,ranges:m.instanceMatrix.updateRanges.map(s=>s.count),matrix:Array.from(m.instanceMatrix.array.slice(0,m.count*16)),color:Array.from(m.instanceColor?.array.slice(0,m.count*3)??[])}));
     renderer.renderBufferDirect=function(camera,scene,g,m,o,group){
      const i=meshes.indexOf(o);if(i!==-1)calls[i]++;
      return draw.call(this,camera,scene,g,m,o,group);
     };
     try{renderer.render(view.scene,view.camera);}finally{renderer.renderBufferDirect=draw;}
     return {label,calls,changes,batches,draws:renderer.info.render.calls,tris:renderer.info.render.triangles};
    }
    const empty=inspect('empty');
    const stone=lab.spawnProp('block',{x:0,y:6,z:-3.6});
    for(let i=0;i<240&&!events.some(e=>e[1]==='slam');i++)step();
    if(!events.some(e=>e[1]==='slam'))throw Error('real floor impact never created dust');
    lab.collapse();view.sync(lab,1,null);
    const impact=inspect('real slam');
    for(let i=0;i<160;i++)advance(1/120);
    const retired=inspect('retired');
    fx.clear();const reset=inspect('reset');
    return {empty,impact,retired,reset,events,stone:stone.body.translation(),repairs:lab.integrityRepairs};
   });
   for(const stage of [result.empty,result.retired,result.reset]){
    assert.deepEqual(stage.batches.map(m=>m.count),[0,0]);
    assert.deepEqual(stage.calls,version?[0,0]:[1,1]);
    assert.deepEqual(stage.changes,version?[0,0]:[8,8]);
   }
   assert.deepEqual(result.impact.calls,[1,1]);
   assert.ok(result.impact.batches.every(b=>b.count>0&&(!version||b.ranges[0]===b.count*16)));
   console.log('EMPTY_DUST_BATCH_BROWSER_OK',JSON.stringify({touch,version,impactTick:result.events[0][0],particles:result.impact.batches.map(x=>x.count),shadersAtRest:result.empty.calls,uploadsAtRest:result.empty.changes,afterDecay:result.retired.calls,repairs:result.repairs}));
   pair.push(result);await page.close();
  }
  assert.deepEqual(pair[0].events,pair[1].events);
  assert.deepEqual(pair[0].stone,pair[1].stone);
  assert.equal(pair[0].repairs,pair[1].repairs);
  for(const stage of ['empty','impact','retired','reset']){
   assert.equal(pair[0][stage].draws,pair[1][stage].draws);
   assert.equal(pair[0][stage].tris,pair[1][stage].tris);
   const fields=r=>r[stage].batches.map(({count,matrix,color})=>({count,matrix,color}));
   assert.deepEqual(fields(pair[0]),fields(pair[1]));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
