// #88 isolate hidden matrix traversal only, on identical real scene states.
// No lower quality, different shadow policy, or altered simulation steps.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={scenes:[],notes:['Matched frozen pose; raw CPU matrix-update timings and GL-finished render timings, not live device FPS.','Only the guard is toggled; shadows remain enabled and cache policy unchanged.','Controlled retained corpses use production defeat helper.']};
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/dormant-pools.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__poolAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(async()=>{
  const a=window.__poolAudit,{view}=a,r=view.renderer,gl=r.getContext();
  const {setPooledMatrixGuard}=await import('/src/pooled-matrix.ts');
  a.roots=[...view.eyes.map(e=>e.root),...view.bars.map(b=>b.group),...view.bats.map(b=>b.group),...view.fists.flatMap(f=>[f.housing,f.glove,f.spring])];
  a.set=enabled=>{for(const root of a.roots)setPooledMatrixGuard(root,enabled);};
  a.render=view.render.bind(view);view.render=()=>{};a.now=performance.now();a.draw=()=>a.render(a.now);
  a.sync=()=>{a.lab.collapse();view.setHealth(a.match().health);view.sync(a.lab,1,null);};
  a.capture=()=>{a.draw();const p=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
  a.parity=()=>{
   a.set(false);const native=a.capture(),nativeInfo={calls:r.info.render.calls,triangles:r.info.render.triangles};
   a.set(true);const guarded=a.capture(),guardedInfo={calls:r.info.render.calls,triangles:r.info.render.triangles};let changed=0,nonuniform=0;
   for(let i=0;i<native.length;i++){if(native[i]!==guarded[i])changed++;if(native[i]!==native[i%4])nonuniform++;}
   return {changed,nonuniform,bytes:native.length,nativeInfo,guardedInfo};
  };
  a.visits=()=>{
   let visits=0,hiddenVisits=0;const originals=[];
   for(const root of a.roots)root.traverse(o=>{if(o===root)return;const original=o.updateMatrixWorld;originals.push([o,original]);o.updateMatrixWorld=function(force){visits++;if(!root.visible)hiddenVisits++;return original.call(this,force);};});
   try{
    const run=enabled=>{a.set(enabled);visits=hiddenVisits=0;view.scene.updateMatrixWorld(true);return {visits,hiddenVisits};};
    return {native:run(false),guarded:run(true),roots:a.roots.length,visibleRoots:a.roots.filter(o=>o.visible).length};
   }finally{for(const [o,original] of originals)o.updateMatrixWorld=original;a.set(true);}
  };
  a.measure=(enabled)=>{
   a.set(enabled);a.draw();gl.finish();const matrix=[],frame=[];
   for(let i=0;i<8;i++){const t=performance.now();for(let j=0;j<100;j++)view.scene.updateMatrixWorld(true);matrix.push((performance.now()-t)/100);}
   for(let i=0;i<12;i++){const t=performance.now();a.draw();gl.finish();frame.push(performance.now()-t);}
   return {enabled,matrix,frame};
  };
 });
 const reset=async arena=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__poolAudit.lab.arena===a&&window.__poolAudit.view.arena===a&&window.__poolAudit.clock.paused,arena);await page.locator('#shadows').check();};
 const checkParity=(p,label)=>{assert.equal(p.changed,0,label+' exact pixels');assert.ok(p.nonuniform>100,label+' nonblank');assert.deepEqual(p.nativeInfo,p.guardedInfo,label+' identical draw workload');};
 for(const arena of ['grid','timber'])for(const [living,dead] of [[1,0],[7,0],[7,8]]){
  await reset(arena);
  const result=await page.evaluate(({arena,living,dead})=>{
   const a=window.__poolAudit,{lab,view,step,Controller,controllers}=a,m=a.match();
   document.getElementById('remove-corpses').checked=false;
   const spawn=(x,z,index,isDead)=>{
    const team=index%2?'blue':'red',id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+index,team);if(id===null)throw Error('spawn');
    controllers[id]=new Controller(lab,id);m.addFighter(id);if(isDead){m.fighters[id].hp=0;m.defeat(id,controllers);}return id;
   };
   for(let i=0;i<dead;i++)spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,true);
   for(let i=0;i<180;i++)step();
   const ids=[];for(let i=0;i<living;i++)ids.push(spawn(living===1?0:i%2?-5:5,(Math.floor(i/2)-1.5)*2,dead+i,false));
   m.equipThunder(ids[0]);if(ids.length>1)m.equipFist(ids[1]);a.sync();view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.controls.update();a.draw();
   const state={units:lab.dummyCount,living:m.living,dead:lab.limpUnits.size,props:lab.props.length,tick:lab.simulationTick,render:[view.renderer.domElement.width,view.renderer.domElement.height]};
   const parity=a.parity(),visits=a.visits(),windows=[false,true,true,false].map(enabled=>a.measure(enabled));a.set(true);
   // Ensure an actual newly visible pooled weapon is updated correctly,
   // then real drop and reset do not retain stale or invisible matrices.
   const w=lab.weapons.get(ids[0]);w.drop();w.body.setLinvel({x:1,y:0,z:0},true);for(let i=0;i<4;i++)step();a.sync();
   const dropped=a.parity();
   return {arena,living,dead,state,parity,visits,windows,dropped};
  },{arena,living,dead});
  assert.equal(result.state.units,living+dead);assert.equal(result.state.living,living);assert.equal(result.state.dead,dead);
  checkParity(result.parity,'scene');checkParity(result.dropped,'drop');assert.ok(result.visits.native.hiddenVisits>0);assert.equal(result.visits.guarded.hiddenVisits,0);assert.equal(result.visits.native.visits-result.visits.guarded.visits,result.visits.native.hiddenVisits);
  report.scenes.push(result);await save();console.log('DORMANT_POOL_WINDOW',JSON.stringify(result));
 }
 await reset('grid');const after=await page.evaluate(()=>{const a=window.__poolAudit;a.sync();return {parity:a.parity(),visits:a.visits(),units:a.lab.dummyCount};});
 checkParity(after.parity,'reset');assert.equal(after.units,0);assert.equal(after.visits.visibleRoots,0);assert.equal(after.visits.guarded.visits,0);
 assert.deepEqual(errors,[]);console.log('DORMANT_POOLS_AUDIT_OK',JSON.stringify(after));
}finally{await save();await browser.close();}
