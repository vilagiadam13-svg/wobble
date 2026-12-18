import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const duration=Number(process.env.SAMPLE_MS??10000),touch=process.env.AUDIT_TOUCH==='1';
assert.ok(duration>=4000&&duration<=20000);
const args=['--disable-dev-shm-usage'];
if(process.env.AUDIT_SOFTWARE!=='0')args.push('--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args});
const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
try{
 await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42',ffa:false})));
 await page.route('**/src/ragdoll-main.ts*',async request=>{
  const response=await request.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor)&&source.includes('new PerformanceSample()'));
  await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,addCatalogFighter,admin:()=>({frames,costs,aiCosts,contactCosts,worldCosts,postCosts,syncCosts,renderCosts}),match:()=>match}; '+anchor).replace('new PerformanceSample()',`new PerformanceSample(${duration})`)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const info=await page.evaluate(()=>{
  const {view}=window.__audit,g=view.renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');
  return {renderer:e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),timerQuery:!!g.getExtension('EXT_disjoint_timer_query_webgl2')};
 });
 const cases=[
  {name:'idle-native-shadows',combat:false,quality:'100',shadows:true},
  {name:'fight-native-shadows',combat:true,quality:'100',shadows:true},
  {name:'fight-native-no-shadows',combat:true,quality:'100',shadows:false},
  {name:'fight-balanced-no-shadows',combat:true,quality:'75',shadows:false},
  {name:'fight-depth-first',combat:true,quality:'100',shadows:false,depthFirst:true},
  {name:'fight-performance-no-shadows',combat:true,quality:'50',shadows:false},
  {name:'fight-hide-scenery',combat:true,quality:'100',shadows:false,skipScenery:true},
  {name:'fight-draw-suppressed',combat:true,quality:'100',shadows:false,skipDraw:true}
 ];
 const names=(process.env.AUDIT_CASES??'').split(',').filter(Boolean);
 const selected=names.length?cases.filter(c=>names.includes(c.name)):cases;
 assert.ok(selected.length>0&&(!names.length||selected.length===names.length));
 for(const setup of selected){
  await page.selectOption('#render-quality',setup.quality);
  if(await page.locator('#shadows').isChecked()!==setup.shadows)await page.locator('#shadows').click();
  if(await page.locator('#ffa').isChecked()!==setup.combat)await page.locator('#ffa').click();
  const begin=await page.evaluate(async({combat,skipDraw,skipScenery,depthFirst})=>{
   const a=window.__audit,{view,lab,clock,step,reset,addCatalogFighter}=a;
   a.disposeGpuProbe?.();
   if(a.drawOriginal)view.render=a.drawOriginal;
   else a.drawOriginal=view.render.bind(view);
   reset(true);clock.setPaused(true);
   document.querySelector('#remove-corpses').checked=false;
   const {planCrowdTrial}=await import('/src/demo-battle.ts');
   const plan=planCrowdTrial(lab,20);
   if(plan?.length!==20)throw Error('built-in legal 10v10 anchors were unavailable');
   for(const [i,{kind,point,yaw,team,seed}] of plan.entries())if(addCatalogFighter(kind,point,yaw,team,seed)!==i)throw Error('catalog refused registered anchor '+i);
   view.camera.position.set(13.5,13.2,17.4);view.controls.target.set(0,.8,-1.2);view.controls.update();
   for(let i=0;i<200;i++)step();
   const m=a.match();
   a.gpuSamples=[];a.drawSuppressed=!!skipDraw;
   const gl=view.renderer.getContext(),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
   view.renderer.setOpaqueSort(depthFirst?(a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.material.id-b.material.id||a.id-b.id:null);
   // Do not block on a query; report the real data only when available.
   let query=null,frame=0;
   a.disposeGpuProbe=()=>{if(query){gl.deleteQuery(query);query=null;}};
   if(skipDraw)view.render=()=>{};
   else view.render=(now)=>{
    if(query&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
     const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
     if(!disjoint)a.gpuSamples.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
     gl.deleteQuery(query);query=null;
    }
    const timed=timer&&!query&&++frame%3===0;
    if(timed){query=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,query);}
    const scenery=[view.fort.group,view.referenceGround,view.terrainSurface,view.streamSurface];
    const visible=skipScenery?scenery.map(m=>m.visible):null;
    if(visible)scenery.forEach(m=>{m.visible=false;});
    try{a.drawOriginal(now);}
    finally{
     if(visible)scenery.forEach((m,i)=>{m.visible=visible[i];});
     if(timed)gl.endQuery(timer.TIME_ELAPSED_EXT);
    }
   };
   return {count:lab.dummyCount,living:m.living,hits:m.hits,camera:view.camera.position.toArray(),repair:lab.integrityRepairs,combat,placements:plan.map(({point,kind,seed})=>[point.x,point.z,kind,seed])};
  },setup);
  assert.equal(begin.count,20);
  assert.equal(begin.repair,0);
  await page.locator('#pause').click();
  await page.locator('#perf-sample').click();
  await page.waitForFunction(()=>/FPS average/.test(document.querySelector('#perf-sample-note').textContent),undefined,{timeout:duration+30000});
  const result=await page.evaluate(()=>{
   const {view,lab,clock,match,admin,gpuSamples,drawSuppressed}=window.__audit,m=match();
   clock.setPaused(true);window.__audit.disposeGpuProbe?.();
   const stats=data=>{const sorted=[...data].sort((a,b)=>a-b);return sorted.length?{samples:sorted.length,mean:+(sorted.reduce((s,n)=>s+n,0)/sorted.length).toFixed(2),p95:+sorted[Math.ceil(.95*sorted.length)-1].toFixed(2)}:null;};
   const r=view.renderer.info.render;
   return {summary:document.querySelector('#perf-sample-note').textContent,recent:Object.fromEntries(Object.entries(admin()).map(([k,a])=>[k,stats(a)])),hits:m.hits,living:m.living,
    repairs:lab.integrityRepairs,gpuTime:stats(gpuSamples),draws:drawSuppressed?0:r.calls,triangles:drawSuppressed?0:r.triangles,ticks:clock.ticks,canvas:[view.renderer.domElement.width,view.renderer.domElement.height]};
  });
  assert.equal(result.repairs,0);
  assert.ok(result.ticks>0&&(!setup.combat||result.hits>begin.hits),JSON.stringify({begin,result}));
  console.log('TIMBER_20_BROWSER',JSON.stringify({profile:touch?'touch':'desktop',info,setup,begin,result}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
