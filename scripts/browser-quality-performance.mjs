// #55: matched paused rendering measurement through the production #52 selector.
// Start Vite locally. AUDIT_SOFTWARE=1 node scripts/browser-quality-performance.mjs
// Hardware: AUDIT_HEADED=1 (omit AUDIT_SOFTWARE), optionally AUDIT_DPR=2.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const seconds=Number(process.env.AUDIT_RENDER_SECONDS??3),dpr=Number(process.env.AUDIT_DPR??1);
assert.ok(Number.isFinite(seconds)&&seconds>=2&&seconds<=15);
assert.ok(Number.isFinite(dpr)&&dpr>=.5&&dpr<=4);
const software=process.env.AUDIT_SOFTWARE==='1',headed=process.env.AUDIT_HEADED==='1',seed=42,viewport={width:1280,height:800};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:!headed,args:['--disable-dev-shm-usage',...(software?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
const report={schema:1,sha,seed,software,headed,viewport,dpr,seconds,chromium:browser.version(),notes:['Paused fixture with real quality selector. Not live simulation FPS.','Raw RAF intervals include scheduling/compositor costs; render submission is CPU timing, not GPU time.','Low-sample windows (<20 intervals) are not reliable p95 estimates. No claimed FPS threshold.','No geometry visibility or shadows changes within a comparison.'],scenes:[]};
function stats(a){
 if(!a.length)return null;
 assert.ok(a.every(x=>Number.isFinite(x)&&x>=0));
 const s=[...a].sort((a,b)=>a-b),p=q=>s[Math.max(0,Math.ceil(q*s.length)-1)];
 return {n:s.length,mean:s.reduce((n,x)=>n+x,0)/s.length,p50:p(.5),p95:p(.95),max:s.at(-1)};
}
const invariant=s=>{const {ratio,buffer,quality,stored,...rest}=s;return rest;};
async function run(arena,count){
 const page=await browser.newPage({viewport,deviceScaleFactor:dpr});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 try{
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__qualityPerf={view,lab,clock,controllers,match:()=>match,Controller:ActiveRagdollController,reset,frames,renderCosts}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#render-quality','100');
  await page.evaluate(({arena,count,seed})=>{
   const a=window.__qualityPerf,{view,lab,clock,controllers,Controller}=a;
   const set=(id,value)=>{const e=document.getElementById(id);if(typeof value==='boolean')e.checked=value;else e.value=String(value);e.dispatchEvent(new Event('change',{bubbles:true}));};
   set('randomize',false);set('seed',seed);set('arena',arena);
   for(const id of ['colliders','anchors','shadows'])set(id,false);
   a.reset(true);const m=a.match();
   for(let i=0;i<count;i++){
    const team=i%2===0?'red':'blue',x=team==='red'?-4:4,z=(Math.floor(i/2)-2)*2+(team==='blue'?.45:-.45);
    const id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},team==='red'?Math.PI/2:-Math.PI/2,seed+i*997,team);
    if(id===null)throw Error('fixture spawn failed');
    controllers[id]=new Controller(lab,id);m.addFighter(id);
   }
   lab.collapse();view.sync(lab,1,null);view.setHealth(m.health);
   view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.camera.fov=45;view.camera.updateProjectionMatrix();view.controls.update();
   const renderer=view.renderer,canvas=renderer.domElement,gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
   a.device={renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),userAgent:navigator.userAgent,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches};
   a.state=()=>{
    const rect=canvas.getBoundingClientRect(),bodies=[];
    lab.world.forEachRigidBody(b=>{if(b.isDynamic()){const p=b.translation(),q=b.rotation();bodies.push([b.handle,p.x,p.y,p.z,q.x,q.y,q.z,q.w]);}});
    return {tick:lab.simulationTick,clockTicks:clock.ticks,paused:clock.paused,arena:lab.arena,seed:lab.sceneSeed,count:lab.dummyCount,living:a.match().living,bodies,css:[rect.width,rect.height],buffer:[canvas.width,canvas.height],ratio:renderer.getPixelRatio(),camera:view.camera.position.toArray(),quaternion:view.camera.quaternion.toArray(),target:view.controls.target.toArray(),fov:view.camera.fov,aspect:view.camera.aspect,shadows:renderer.shadowMap.enabled,quality:document.getElementById('render-quality').value,stored:JSON.parse(localStorage.getItem('wobble.lab.preferences.v1'))['render-quality']};
   };
   let capture=null;
   for(const [name,arr] of [['intervals',a.frames],['submit',a.renderCosts]]){
    const push=arr.push;
    arr.push=function(...values){
     if(capture){capture[name].push(...values);if(name==='submit'){const info=renderer.info.render;capture.draws.push(info.calls);capture.triangles.push(info.triangles);}}
     return push.apply(this,values);
    };
   }
   a.measure=async(ms)=>{
    const start=a.state(),t0=performance.now(),data={intervals:[],submit:[],draws:[],triangles:[]};capture=data;
    await new Promise(resolve=>setTimeout(resolve,ms));capture=null;
    return {start,end:a.state(),elapsedMs:performance.now()-t0,...data};
   };
  },{arena,count,seed});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const initial=await page.evaluate(()=>({state:window.__qualityPerf.state(),device:window.__qualityPerf.device}));
  const reference=invariant(initial.state);
  assert.equal(reference.arena,arena);assert.equal(reference.count,count);assert.equal(reference.living,count);assert.equal(reference.seed,seed);assert.ok(reference.paused);assert.equal(reference.shadows,false);
  const samples=[];
  for(const [repeat,order] of [[0,['100','75','50']],[1,['50','75','100']]])for(const quality of order){
   await page.selectOption('#render-quality',quality);
   const ratio=Math.min(initial.device.dpr,initial.device.coarse?1:1.5)*Number(quality)/100;
   await page.waitForFunction(({quality,ratio})=>{const s=window.__qualityPerf.state();return s.ratio===ratio&&s.stored===quality;},{quality,ratio});
   // Warm up two actual frames after resize, without changing scene or simulation.
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const raw=await page.evaluate(ms=>window.__qualityPerf.measure(ms),seconds*1000);
   for(const s of [raw.start,raw.end]){
    assert.deepEqual(invariant(s),reference,'quality changed scene/physics/CSS/camera');
    assert.equal(s.ratio,ratio);assert.equal(s.quality,quality);assert.equal(s.stored,quality);
    for(let i=0;i<2;i++)assert.ok(Math.abs(s.buffer[i]-s.css[i]*ratio)<2,'incorrect buffer');
   }
   assert.ok(raw.intervals.length>0&&raw.submit.length>0,'empty frame measurement');
   const frame=stats(raw.intervals.slice(1)),drawCalls=stats(raw.draws),triangles=stats(raw.triangles);
   // Submitted geometry can fluctuate with scene animation; report, don't hide it.
   const sample={quality,ratio,repeat,elapsedMs:raw.elapsedMs,buffer:raw.start.buffer,css:raw.start.css,frame,sampleQuality:(frame?.n??0)<20?'low-sample':'measured',submit:stats(raw.submit),drawCalls,triangles,raw:{intervals:raw.intervals,submit:raw.submit,draws:raw.draws,triangles:raw.triangles}};
   samples.push(sample);
   console.log('QUALITY_PERF_SAMPLE',JSON.stringify({arena,count,...sample,raw:undefined}));
  }
  assert.deepEqual(await page.evaluate(()=>window.__qualityPerf.state()),initial.state,'native setting must be restored');
  let edgeChecks=null;
  if(arena==='grid'&&count===1){
   // Exercise actual import validation, live shadows, and a DPR change after
   // the matched samples. These are separate correctness checks, not timings.
   const getState=()=>page.evaluate(()=>window.__qualityPerf.state());
   await page.locator('#shadows').check();
   const shadowed=await getState();assert.equal(shadowed.shadows,true);
   await page.selectOption('#render-quality','50');
   const half=await getState();assert.equal(half.shadows,true);
   assert.deepEqual(invariant(half),invariant(shadowed),'resolution must not change shadowed scene');
   const cdp=await page.context().newCDPSession(page);
   const newDpr=dpr===1.25?.8:1.25;
   await cdp.send('Emulation.setDeviceMetricsOverride',{width:viewport.width,height:viewport.height,deviceScaleFactor:newDpr,mobile:false});
   await page.waitForFunction(d=>devicePixelRatio===d&&window.__qualityPerf.state().ratio===Math.min(d,1.5)*.5,newDpr);
   const changed=await getState();
   assert.deepEqual(invariant(changed),invariant(half),'DPR-only change must preserve scene, projection and CSS');
   for(let i=0;i<2;i++)assert.ok(Math.abs(changed.buffer[i]-changed.css[i]*changed.ratio)<2);
   const invalid={format:'wobble-config',version:1,settings:{'render-quality':'200',shadows:true}};
   await page.locator('#config-file').setInputFiles({name:'invalid-quality.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});
   await page.waitForFunction(()=>document.getElementById('config-status').textContent.includes('Imported and saved'));
   const validated=await getState();
   assert.equal(validated.quality,'50');assert.equal(validated.stored,'50');assert.equal(validated.ratio,changed.ratio);assert.equal(validated.shadows,true);
   edgeChecks={shadowed,half,changedDpr:newDpr,changed,validated,invalidResolutionIgnored:true};
   console.log('QUALITY_EDGE_CHECKS_OK',JSON.stringify({dpr,newDpr,halfBuffer:half.buffer,changedBuffer:changed.buffer,shadows:true,invalidResolutionIgnored:true}));
   await cdp.detach();
  }
  assert.deepEqual(errors,[]);assert.notEqual(await page.locator('#status').textContent(),'Error');
  return {arena,count,device:initial.device,initial:{...initial.state,bodies:undefined},samples,restored:true,edgeChecks};
 }finally{await page.close();}
}
try{
 for(const arena of ['grid','timber'])for(const count of [1,6,10])report.scenes.push(await run(arena,count));
 assert.equal(report.scenes.length,6);console.log('QUALITY_PERF_OK',report.scenes.length);
}finally{
 await browser.close();await mkdir('audit-results',{recursive:true});await writeFile('audit-results/browser-quality-performance.json',JSON.stringify(report,null,2)+'\n');
}
