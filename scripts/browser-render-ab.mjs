// Diagnostic only. Existing game renderer and paused physics, no production changes.
// npm run dev -- --port 4173 --strictPort
// AUDIT_SOFTWARE=1 node scripts/browser-render-ab.mjs
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const seconds=Number(process.env.AUDIT_RENDER_SECONDS??4);
assert.ok(Number.isFinite(seconds)&&seconds>=2&&seconds<=30);
const seed=42,software=process.env.AUDIT_SOFTWARE==='1',headed=process.env.AUDIT_HEADED==='1',viewport={width:1280,height:800};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:!headed,args:['--disable-dev-shm-usage',...(software?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
const report={schema:1,sha,seed,software,headed,viewport,seconds,chromium:browser.version(),notes:['Paused production scene; no simulation ticks, identical camera and transforms.','Resolution changes only drawing buffer pixel ratio, not CSS viewport or physics.','Hidden-group samples are diagnostic, not proposed visual changes; draw/triangle counts are submitted renderer statistics, not GPU time.','Frame intervals include compositor/scheduler stalls; software results are not owner-device FPS.','Low-sample intervals (<20) are not reliable p95 estimates.'],scenes:[]};
const stats=a=>{if(!a.length)return null;assert.ok(a.every(x=>Number.isFinite(x)&&x>=0));const s=[...a].sort((a,b)=>a-b),p=q=>s[Math.max(0,Math.ceil(q*s.length)-1)];return {n:s.length,mean:s.reduce((n,x)=>n+x,0)/s.length,p50:p(.5),p95:p(.95),max:s.at(-1)};};
async function run(arena){
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 try{
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__renderAB={view,lab,clock,controllers,match:()=>match,Controller:ActiveRagdollController,reset,frames,renderCosts}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
  const initial=await page.evaluate(({arena,seed})=>{
   const a=window.__renderAB,{view,lab,clock,controllers,Controller}=a;
   const set=(id,value,event='change')=>{const el=document.getElementById(id);if(typeof value==='boolean')el.checked=value;else el.value=String(value);el.dispatchEvent(new Event(event,{bubbles:true}));};
   set('randomize',false);set('seed',seed);set('arena',arena);
   for(const id of ['colliders','anchors','shadows'])set(id,false);
   a.reset(true);const m=a.match();
   for(let i=0;i<10;i++){
    const team=i%2===0?'red':'blue',x=team==='red'?-4:4,z=(Math.floor(i/2)-2)*2+(team==='blue'?.45:-.45);
    const id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},team==='red'?Math.PI/2:-Math.PI/2,seed+i*997,team);
    if(id===null)throw Error('spawn failed');controllers[id]=new Controller(lab,id);m.addFighter(id);
   }
   lab.collapse();view.sync(lab,1,null);view.setHealth(m.health);
   view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.camera.fov=45;view.camera.updateProjectionMatrix();view.controls.update();
   const renderer=view.renderer,canvas=renderer.domElement,gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
   const groups={fort:[view.fort.group],ground:[view.referenceGround,view.terrainSurface,view.streamSurface],props:[...view.propMeshes.values()],rig:[...Object.values(view.batches),view.armJoints,...view.eyes.map(e=>e.root),...view.bars.map(b=>b.group)]};
   const visible=new Map(Object.values(groups).flat().map(o=>[o,o.visible]));
   const vector=p=>({x:p.x,y:p.y,z:p.z});
   const state=()=>{
    const rect=canvas.getBoundingClientRect(),bodies=[];
    lab.world.forEachRigidBody(b=>{if(b.isDynamic()){const p=b.translation(),q=b.rotation();bodies.push([b.handle,p.x,p.y,p.z,q.x,q.y,q.z,q.w]);}});
    return {tick:lab.simulationTick,clockTicks:clock.ticks,paused:clock.paused,arena:lab.arena,seed:lab.sceneSeed,units:lab.dummyCount,living:a.match().living,bodies,css:{width:rect.width,height:rect.height},buffer:{width:canvas.width,height:canvas.height},ratio:renderer.getPixelRatio(),camera:vector(view.camera.position),target:vector(view.controls.target),fov:view.camera.fov,aspect:view.camera.aspect};
   };
   const census=()=>{
    const result={};for(const [name,roots] of Object.entries(groups)){
     let triangles=0,meshes=0;
     for(const root of roots)root.traverseVisible(o=>{if(!o.isMesh||!o.geometry)return;const g=o.geometry,n=(g.index?.count??g.getAttribute('position')?.count??0)/3;meshes++;triangles+=n*(o.isInstancedMesh?o.count:1);});
     result[name]={meshes,triangles};
    }return result;
   };
   let capture=null;
   for(const [name,arr] of [['intervals',a.frames],['submit',a.renderCosts]]){
    const push=arr.push;arr.push=function(...values){
     if(capture){capture[name].push(...values);if(name==='submit'){const info=renderer.info.render;capture.draws.push(info.calls);capture.triangles.push(info.triangles);}}
     return push.apply(this,values);
    };
   }
   a.configure=(ratio,hidden)=>{
    for(const [obj,was] of visible)obj.visible=was;
    if(hidden)for(const obj of groups[hidden])obj.visible=false;
    // setPixelRatio reuses renderer's current logical size and doesn't alter
    // CSS or camera; don't call view.resize (which would reset the FOV).
    renderer.setPixelRatio(ratio);
    return state();
   };
   a.measure=async(ms)=>{
    const start=state(),t0=performance.now(),data={intervals:[],submit:[],draws:[],triangles:[]};capture=data;
    await new Promise(resolve=>setTimeout(resolve,ms));capture=null;
    return {start,end:state(),elapsedMs:performance.now()-t0,...data};
   };
   return {state:state(),census:census(),renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),userAgent:navigator.userAgent};
  },{arena,seed});
  assert.equal(initial.state.seed,seed);assert.equal(initial.state.arena,arena);assert.equal(initial.state.units,10);assert.equal(initial.state.living,10);assert.ok(initial.state.paused);assert.equal(initial.state.ratio,1);
  const invariant=s=>{const {ratio,buffer,...rest}=s;return rest;};
  const reference=invariant(initial.state);
  const samples=[];
  async function measure(ratio,hidden=null,repeat=0){
   const configured=await page.evaluate(({ratio,hidden})=>window.__renderAB.configure(ratio,hidden),{ratio,hidden});
   assert.deepEqual(invariant(configured),reference,'configuration changed pose, CSS or camera');
   assert.equal(configured.ratio,ratio);
   assert.ok(Math.abs(configured.buffer.width-configured.css.width*ratio)<2&&Math.abs(configured.buffer.height-configured.css.height*ratio)<2,'incorrect drawing-buffer dimensions');
   await page.waitForTimeout(1000);
   const raw=await page.evaluate(ms=>window.__renderAB.measure(ms),seconds*1000);
   assert.deepEqual(invariant(raw.start),reference);assert.deepEqual(invariant(raw.end),reference);
   assert.equal(raw.start.ratio,ratio);assert.equal(raw.end.ratio,ratio);
   assert.ok(raw.intervals.length>0&&raw.submit.length>0,'empty frame measurement');
   const frame=stats(raw.intervals.slice(1)); // first interval crosses sampling boundary
   const result={ratio,hidden,repeat,elapsedMs:raw.elapsedMs,buffer:raw.start.buffer,css:raw.start.css,frame,quality:(frame?.n??0)<20?'low-sample':'measured',submit:stats(raw.submit),drawCalls:stats(raw.draws),triangles:stats(raw.triangles),raw:{intervals:raw.intervals,submit:raw.submit,draws:raw.draws,triangles:raw.triangles}};
   samples.push(result);console.log('RENDER_AB_SAMPLE',JSON.stringify({arena,...result,raw:undefined}));
   return result;
  }
  // Alternate ascending/descending order to reduce thermal/time-order bias.
  for(const [repeat,order] of [[0,[1,.75,.5]],[1,[.5,.75,1]]])for(const ratio of order){
   await measure(ratio,null,repeat);
   if(repeat===0)await page.locator('#viewport canvas').screenshot({path:'audit-results/render-'+arena+'-'+ratio+'.png',timeout:45000});
  }
  if(arena==='timber')for(const hidden of ['fort','ground','props','rig'])await measure(1,hidden,0);
  const restored=await page.evaluate(()=>window.__renderAB.configure(1,null));
  assert.deepEqual(restored,initial.state,'restore native buffer and unchanged scene');
  await page.waitForTimeout(1000);
  assert.deepEqual(errors,[]);assert.notEqual(await page.locator('#status').textContent(),'Error');
  return {arena,initial:{...initial,state:{...initial.state,bodies:undefined}},samples,restored:true};
 }finally{await page.close();}
}
try{await mkdir('audit-results',{recursive:true});for(const arena of ['grid','timber'])report.scenes.push(await run(arena));assert.equal(report.scenes.length,2);console.log('RENDER_AB_OK',report.scenes.length);}
finally{await browser.close();await mkdir('audit-results',{recursive:true});await writeFile('audit-results/browser-render-ab.json',JSON.stringify(report,null,2)+'\n');}
