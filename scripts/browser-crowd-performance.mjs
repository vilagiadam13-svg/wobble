// Local development benchmark; not a production feature or FPS gate.
// npm run dev -- --port 4173 --strictPort
// node scripts/browser-crowd-performance.mjs
// AUDIT_SMOKE=1 AUDIT_SOFTWARE=1 node scripts/browser-crowd-performance.mjs
// AUDIT_HEADED=1 CHROMIUM_PATH=/path/to/chromium ... for a device run.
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
const arenas=(process.env.AUDIT_ARENAS||(smoke?'timber':'grid,timber')).split(',');
const counts=(process.env.AUDIT_COUNTS||(smoke?'6':'1,6,10')).split(',').map(Number);
assert.ok(arenas.length&&arenas.every(a=>['grid','timber'].includes(a))&&new Set(arenas).size===arenas.length);
assert.ok(counts.length&&counts.every(n=>[1,6,10].includes(n))&&new Set(counts).size===counts.length);
const viewport={width:1280,height:800},seed=42;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:!headed,args:['--disable-dev-shm-usage',...(software?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
const host={platform:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model??null,logicalCpus:cpus().length,memoryBytes:totalmem()};
let sha=null;try{sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA,'wrong checkout');
const report={schema:1,sha,host,chromium:browser.version(),headed,requestedSoftware:software,viewport,seed,warmupSeconds:warmup,sampleSeconds:measurement,notes:['Production requestAnimationFrame and fixed-step loop; no manual steps or clock speed changes.','Fixture spawns through existing lab/controller/match APIs; not a placement UX test.','1 unit is solo; 6/10 alternate opposing teams. Counts can fall through normal combat/cleanup.','Frame interval includes scheduling and simulation; stage timings are CPU-side; render submission is not GPU completion.','Headless/software render results are not physical-device FPS.'],scenes:[]};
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
   const snapshot=()=>{const {lab,clock,view}=a,m=a.match(),w=lab.world,info=view.renderer.info.render;
    const len=s=>typeof s?.len==='function'?s.len():null;
    return {tick:lab.simulationTick,clockTicks:clock.ticks,lostSeconds:clock.droppedSeconds,paused:clock.paused,speed:clock.speed,units:lab.dummyCount,living:m.living,teams:m.teamCounts,hits:m.hits,physicalHits:m.physicalHits,health:m.health,rigBodies:lab.parts.length,props:lab.props.length,rigJoints:lab.joints.length,worldBodies:len(w.bodies),worldColliders:len(w.colliders),worldImpulseJoints:len(w.impulseJoints),integrityRepairs:lab.integrityRepairs,gap:lab.currentGap,drawCalls:info.calls,triangles:info.triangles};
   };
   const captures={};let recording=false;
   for(const [name,arr] of Object.entries(a.samples)){captures[name]=[];const push=arr.push;arr.push=function(...values){if(recording)captures[name].push(...values);return push.apply(this,values);};}
   a.measure=async(ms)=>{
    const start=snapshot(),t0=performance.now();recording=true;
    await new Promise(resolve=>setTimeout(resolve,ms));
    recording=false;const elapsedMs=performance.now()-t0,end=snapshot();
    return {elapsedMs,start,end,samples:captures};
   };
   const result={arena:lab.arena,seed:lab.sceneSeed,spawns,initial:snapshot(),settings:{gravity:lab.gravity,solver:lab.iterations,active:document.getElementById('active-balance').checked,physicalDamage:document.getElementById('physical-damage').checked,ffa:document.getElementById('ffa').checked,removeCorpses:document.getElementById('remove-corpses').checked,shadows:renderer.shadowMap.enabled,strength:Number(document.getElementById('muscle-strength').value),camera:vector(view.camera.position),target:vector(view.controls.target),fov:view.camera.fov,pixelRatio:renderer.getPixelRatio(),canvas:{width:renderer.domElement.width,height:renderer.domElement.height}},browser:{userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemory:navigator.deviceMemory??null,renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:debug?gl.getParameter(debug.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),webglVersion:gl.getParameter(gl.VERSION)}};
   return result;
  },{arena,count,seed});
  assert.equal(setup.arena,arena);assert.equal(setup.seed,seed);assert.equal(setup.initial.units,count);assert.equal(setup.initial.living,count);assert.equal(setup.initial.teams.red,Math.ceil(count/2));assert.equal(setup.initial.teams.blue,Math.floor(count/2));assert.equal(setup.initial.speed,1);assert.ok(setup.initial.paused);
  assert.equal(setup.settings.gravity,9.81);assert.equal(setup.settings.solver,4);assert.ok(setup.settings.active&&setup.settings.physicalDamage&&setup.settings.ffa);
  await page.locator('#pause').click(); // normal production Run button
  await page.waitForTimeout(warmup*1000);
  const measured=await page.evaluate(ms=>window.__crowdAudit.measure(ms),measurement*1000);
  await page.locator('#pause').click();
  const {start,end,elapsedMs,samples}=measured,stages=Object.fromEntries(Object.entries(samples).map(([k,a])=>[k,stats(a)]));
  assert.ok(!start.paused&&!end.paused&&start.speed===1&&end.speed===1,'production loop must run normally');
  assert.ok(elapsedMs>=measurement*1000-10&&end.tick>start.tick&&stages.frame?.n>0&&stages.tick?.n>0,'empty measurement');
  assert.equal(await page.locator('#status').textContent(),'Paused');
  assert.deepEqual(errors,[]);
  const result={arena,count,...setup,elapsedMs,start,end,stagesMs:stages,frameRateFromIntervals:1000/stages.frame.mean,simulationTicks:end.tick-start.tick,clockTicks:end.clockTicks-start.clockTicks,lostSeconds:end.lostSeconds-start.lostSeconds,hitsDuringSample:end.hits-start.hits,integrityRepairsDuringSample:end.integrityRepairs-start.integrityRepairs,rawSamplesMs:samples};
  console.log('CROWD_PERFORMANCE',JSON.stringify({...result,rawSamplesMs:undefined}));return result;
 }finally{await page.close();}
}
try{for(const arena of arenas)for(const count of counts){report.scenes.push(await run(arena,count));await save();}console.log('CROWD_PERFORMANCE_OK',report.scenes.length);}
finally{await browser.close();await save();}
