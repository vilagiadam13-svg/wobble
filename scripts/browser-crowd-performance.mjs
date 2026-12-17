// Local development benchmark; not a production feature or FPS gate.
// npm run dev -- --port 4173 --strictPort
// node scripts/browser-crowd-performance.mjs
// AUDIT_SMOKE=1 AUDIT_SOFTWARE=1 node scripts/browser-crowd-performance.mjs
// AUDIT_HEADED=1 CHROMIUM_PATH=/path/to/chromium ... for a device run.
// AUDIT_PAUSED_CONTROL=1 adds a separate render-only sample after each live scene.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {cpus,platform,arch,release,totalmem} from 'node:os';
import {execFileSync} from 'node:child_process';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)&&!base.username&&!base.password,'instrument local development server only');
const smoke=process.env.AUDIT_SMOKE==='1',software=process.env.AUDIT_SOFTWARE==='1',headed=process.env.AUDIT_HEADED==='1';
function seconds(name,fallback){const n=Number(process.env[name]??fallback);assert.ok(Number.isFinite(n)&&n>=1&&n<=120,name+' must be 1–120 seconds');return n;}
const warmup=seconds('AUDIT_WARMUP_SECONDS',smoke?2:20),measurement=seconds('AUDIT_SAMPLE_SECONDS',smoke?2:30);
const pausedControl=process.env.AUDIT_PAUSED_CONTROL==='1',controlSeconds=seconds('AUDIT_CONTROL_SECONDS',smoke?2:10);
const arenas=(process.env.AUDIT_ARENAS||(smoke?'timber':'grid,timber')).split(',');
const counts=(process.env.AUDIT_COUNTS||(smoke?'6':'1,6,10')).split(',').map(Number);
assert.ok(arenas.length&&arenas.every(a=>['grid','timber'].includes(a))&&new Set(arenas).size===arenas.length);
assert.ok(counts.length&&counts.every(n=>[1,6,10].includes(n))&&new Set(counts).size===counts.length);
const viewport={width:1280,height:800},seed=42;
const host={platform:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model??null,logicalCpus:cpus().length,memoryBytes:totalmem()};
let sha=null;try{sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA,'wrong checkout');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:!headed,args:['--disable-dev-shm-usage',...(software?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
const report={schema:2,sha,host,chromium:browser.version(),headed,requestedSoftware:software,viewport,seed,warmupSeconds:warmup,sampleSeconds:measurement,pausedControl,controlSeconds:pausedControl?controlSeconds:null,notes:['Production requestAnimationFrame and fixed-step loop; no manual steps or clock speed changes.','Fixture spawns through existing lab/controller/match APIs; not a placement UX test.','1 unit is solo; 6/10 alternate opposing teams. Counts can fall through normal combat/cleanup.','Frame interval includes scheduling and simulation; stage timings are CPU-side; render submission is not GPU completion.','Headless/software render results are not physical-device FPS.','First recorded frame interval straddles the capture boundary; excluded from within-window frame percentiles. Fewer than 20 intervals are explicitly low-sample.','Optional paused control runs the normal rendering loop on the resulting scene, with no simulation ticks. It is not a GPU profiler or a matched identical-pose active control.'],scenes:[]};
function stats(a){if(!a.length)return null;assert.ok(a.every(n=>Number.isFinite(n)&&n>=0),'invalid sample');const s=[...a].sort((a,b)=>a-b),p=q=>s[Math.max(0,Math.ceil(q*s.length)-1)];return {n:s.length,mean:s.reduce((a,b)=>a+b,0)/s.length,p50:p(.5),p95:p(.95),max:s.at(-1)};}
async function save(){await mkdir('audit-results',{recursive:true});await writeFile('audit-results/crowd-performance.json',JSON.stringify(report,null,2)+'\n');}
async function run(arena,count){
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 try{
  // Use the exact production sample arrays; wrap only their push methods in
  // this isolated page. Preserve original rolling means and frame behavior.
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor),'audit source hook not found');
   await route.fulfill({response,body:source.replace(anchor,'window.__crowdAudit={view,lab,clock,controllers,match:()=>match,Controller:ActiveRagdollController,reset,samples:{frame:frames,tick:costs,ai:aiCosts,contact:contactCosts,world:worldCosts,post:postCosts,sync:syncCosts,render:renderCosts}}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
  const setup=await page.evaluate(({arena,count,seed})=>{
   const a=window.__crowdAudit;
   const set=(id,value,event='change')=>{const e=document.getElementById(id);if(typeof value==='boolean')e.checked=value;else e.value=String(value);e.dispatchEvent(new Event(event,{bubbles:true}));};
   set('randomize',false);set('seed',seed);set('arena',arena);
   for(const id of ['ffa','active-balance','auto-recovery','idle-motion','physical-damage','remove-corpses'])set(id,true);
   for(const id of ['colliders','anchors','shadows'])set(id,false);
   set('gravity',9.81,'input');set('solver',4,'input');set('muscle-strength',1,'input');
   a.reset(true);
   const {lab,view,controllers,Controller}=a,m=a.match(),rows=Math.ceil(count/2),spawns=[];
   for(let i=0;i<count;i++){
    const team=i%2===0?'red':'blue',x=count===1?0:team==='red'?-4:4,z=(Math.floor(i/2)-(rows-1)/2)*2+(team==='blue'?.45:-.45);
    const y=lab.groundHeight(x,z),yaw=team==='red'?Math.PI/2:-Math.PI/2;
    const id=lab.addDummyAt({x,y,z},yaw,seed+i*997,team);
    if(id===null)throw Error('fixture spawn failed');
    controllers[id]=new Controller(lab,id);m.addFighter(id);spawns.push({id,team,x,y,z,yaw,variationSeed:seed+i*997});
   }
   lab.collapse();view.sync(lab,1,null);
   // Deliberately identical view for all six cases, rather than arena presets.
   view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.camera.fov=45;view.camera.updateProjectionMatrix();view.controls.update();
   const renderer=view.renderer,gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
   const vector=p=>({x:p.x,y:p.y,z:p.z});
   const cameraState=()=>({camera:vector(view.camera.position),target:vector(view.controls.target),fov:view.camera.fov,pixelRatio:renderer.getPixelRatio(),canvas:{width:renderer.domElement.width,height:renderer.domElement.height}});
   const snapshot=()=>{const {lab,clock,view}=a,m=a.match(),w=lab.world,info=view.renderer.info.render;
    const len=s=>{if(typeof s?.len==='function')return s.len();if(typeof s?.forEach==='function'){let n=0;s.forEach(()=>n++);return n;}return null;};
    return {tick:lab.simulationTick,clockTicks:clock.ticks,lostSeconds:clock.droppedSeconds,paused:clock.paused,speed:clock.speed,units:lab.dummyCount,living:m.living,teams:m.teamCounts,hits:m.hits,physicalHits:m.physicalHits,health:m.health,rigBodies:lab.parts.length,props:lab.props.length,rigJoints:lab.joints.length,worldBodies:len(w.bodies),worldColliders:len(w.colliders),worldImpulseJoints:len(w.impulseJoints),integrityRepairs:lab.integrityRepairs,gap:lab.currentGap,drawCalls:info.calls,triangles:info.triangles,view:cameraState()};
   };
   let captures=null;
   for(const [name,arr] of Object.entries(a.samples)){
    const push=arr.push;
    arr.push=function(...values){
     if(captures){
      captures.samples[name].push(...values);
      if(name==='render'){
       const info=renderer.info.render;
       captures.frames.push({atMs:performance.now()-captures.t0,units:lab.dummyCount,living:a.match().living,drawCalls:info.calls,triangles:info.triangles});
      }
     }
     return push.apply(this,values);
    };
   }
   a.measure=async(ms)=>{
    const start=snapshot(),t0=performance.now();
    const capture={t0,samples:Object.fromEntries(Object.keys(a.samples).map(k=>[k,[]])),frames:[]};
    captures=capture;
    await new Promise(resolve=>setTimeout(resolve,ms));
    captures=null;const elapsedMs=performance.now()-t0,end=snapshot();
    return {elapsedMs,start,end,samples:capture.samples,frames:capture.frames};
   };
   const result={arena:lab.arena,seed:lab.sceneSeed,spawns,initial:snapshot(),settings:{gravity:lab.gravity,solver:lab.iterations,active:document.getElementById('active-balance').checked,physicalDamage:document.getElementById('physical-damage').checked,ffa:document.getElementById('ffa').checked,removeCorpses:document.getElementById('remove-corpses').checked,shadows:renderer.shadowMap.enabled,strength:Number(document.getElementById('muscle-strength').value),...cameraState()},browser:{userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemory:navigator.deviceMemory??null,renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:debug?gl.getParameter(debug.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),webglVersion:gl.getParameter(gl.VERSION)}};
   return result;
  },{arena,count,seed});
  assert.equal(setup.arena,arena);assert.equal(setup.seed,seed);assert.equal(setup.initial.units,count);assert.equal(setup.initial.living,count);assert.equal(setup.initial.teams.red,Math.ceil(count/2));assert.equal(setup.initial.teams.blue,Math.floor(count/2));assert.equal(setup.initial.speed,1);assert.ok(setup.initial.paused);
  assert.equal(setup.settings.gravity,9.81);assert.equal(setup.settings.solver,4);assert.ok(setup.settings.active&&setup.settings.physicalDamage&&setup.settings.ffa);
  await page.locator('#pause').click(); // normal production Run button
  await page.waitForTimeout(warmup*1000);
  const measured=await page.evaluate(ms=>window.__crowdAudit.measure(ms),measurement*1000);
  await page.locator('#pause').click();
  const {start,end,elapsedMs,samples,frames}=measured;
  const summarize=s=>Object.fromEntries(Object.entries(s).map(([k,a])=>[k,stats(k==='frame'?a.slice(1):a)]));
  const stages=summarize(samples);
  assert.ok(!start.paused&&!end.paused&&start.speed===1&&end.speed===1,'production loop must run normally');
  assert.ok(elapsedMs>=measurement*1000-10&&end.tick>start.tick&&samples.frame.length>0&&stages.tick?.n>0,'empty measurement');
  assert.equal(end.tick-start.tick,end.clockTicks-start.clockTicks,'lab and clock ticks must agree');
  assert.equal(frames.length,samples.render.length,'each render sample needs a population/draw observation');
  const near=(a,b)=>Math.abs(a-b)<1e-5;
  const sameView=(a,b)=>a.fov===b.fov&&a.pixelRatio===b.pixelRatio&&a.canvas.width===b.canvas.width&&a.canvas.height===b.canvas.height&&['x','y','z'].every(k=>near(a.camera[k],b.camera[k])&&near(a.target[k],b.target[k]));
  assert.ok(sameView(setup.initial.view,start.view)&&sameView(start.view,end.view),'view changed during measurement');
  const frameStats=f=>Object.fromEntries(['units','living','drawCalls','triangles'].map(k=>{const values=f.map(x=>x[k]);return [k,values.length?{min:Math.min(...values),max:Math.max(...values),mean:values.reduce((s,n)=>s+n,0)/values.length}:null];}));
  assert.equal(await page.locator('#status').textContent(),'Paused');
  assert.deepEqual(errors,[]);
  const rate=s=>s.frame&&s.frame.mean>0?1000/s.frame.mean:null;
  const result={arena,count,...setup,elapsedMs,start,end,stagesMs:stages,frameRateFromIntervals:rate(stages),frameSampleQuality:(stages.frame?.n??0)<20?'low-sample':'measured',frameObservations:frameStats(frames),simulationTicks:end.tick-start.tick,clockTicks:end.clockTicks-start.clockTicks,lostSeconds:end.lostSeconds-start.lostSeconds,hitsDuringSample:end.hits-start.hits,integrityRepairsDuringSample:end.integrityRepairs-start.integrityRepairs,unavailableCounts:['worldBodies','worldColliders','worldImpulseJoints'].filter(k=>start[k]===null||end[k]===null).map(k=>({metric:k,reason:'Rapier collection does not expose len() or forEach()'})),rawSamplesMs:samples,rawFrameObservations:frames};
  if(pausedControl){
   // A separate control, never mixed with live-game samples. The scene
   // remains at the naturally reached pose, while transient VFX can decay.
   await page.waitForTimeout(1000);
   const p=await page.evaluate(ms=>window.__crowdAudit.measure(ms),controlSeconds*1000);
   assert.ok(p.start.paused&&p.end.paused&&p.end.tick===p.start.tick&&p.end.clockTicks===p.start.clockTicks,'paused control advanced simulation');
   assert.ok(p.samples.frame.length>0&&p.samples.tick.length===0,'paused render control must have frames but no simulation samples');
   assert.ok(sameView(end.view,p.start.view)&&sameView(p.start.view,p.end.view),'control camera changed');
   const ps=summarize(p.samples);
   result.pausedRenderControl={elapsedMs:p.elapsedMs,start:p.start,end:p.end,stagesMs:ps,frameRateFromIntervals:rate(ps),frameSampleQuality:(ps.frame?.n??0)<20?'low-sample':'measured',frameObservations:frameStats(p.frames),rawSamplesMs:p.samples,rawFrameObservations:p.frames};
  }
  assert.deepEqual(errors,[]);
  const compact=r=>({...r,rawSamplesMs:undefined,rawFrameObservations:undefined,pausedRenderControl:r.pausedRenderControl?{...r.pausedRenderControl,rawSamplesMs:undefined,rawFrameObservations:undefined}:undefined});
  console.log('CROWD_PERFORMANCE',JSON.stringify(compact(result)));return result;
 }finally{await page.close();}
}
try{for(const arena of arenas)for(const count of counts){report.scenes.push(await run(arena,count));await save();}console.log('CROWD_PERFORMANCE_OK',report.scenes.length);}
finally{await browser.close();await save();}
