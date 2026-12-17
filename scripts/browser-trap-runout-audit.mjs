import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname),'local browser fixture only');
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1});
 const errors=[],consoleErrors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'),'real app audit hook');
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__audit);
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 await page.selectOption('#arena','timber');await page.locator('#reset').click();
 await page.waitForFunction(()=>{const {lab,clock,view}=window.__audit;return lab.arena==='timber'&&lab.sceneSeed===42&&clock.paused&&lab.dummyCount===0&&view.propMeshes.size===lab.props.length;});
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const capture=async (name,position,target)=>{
  await page.evaluate(({position,target})=>{const {view,lab}=window.__audit;view.sync(lab,1,null);view.camera.position.set(...position);view.controls.target.set(...target);view.controls.update();view.render(performance.now());},{position,target});await frame();
  await page.locator('#viewport canvas').screenshot({path:'audit-results/trap-'+name+'.png'});
 };
 const advance=async n=>{for(let i=0;i<n;i+=60)await page.evaluate(n=>{const {lab,step,view}=window.__audit;for(let j=0;j<n;j++)step();lab.collapse();view.sync(lab,1,null);},Math.min(60,n-i));};
 const snapshot=()=>page.evaluate(()=>{const {lab}=window.__audit;return {tick:lab.simulationTick,released:lab.destruction.logsReleased,logs:lab.props.filter(p=>p.def.name==='Log').map(p=>({p:p.body.translation(),v:p.body.linvel(),mass:p.body.mass()}))};});
 await advance(120);const initial=await snapshot();assert.equal(initial.logs.length,5);assert.ok(!initial.released);
 await capture('stair-clearance',[-1.3,7.0,-.8],[-7.6,1.1,-5.7]);
 await capture('before-release',[17.5,12.5,13],[8.0,1.0,4.0]);
 const hit=await page.evaluate(()=>{const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);
  for(const log of lab.props.filter(p=>p.def.name==='Log').reverse()){
   const p=log.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),x=r.left+(v.x+1)*r.width/2,y=r.top+(1-v.y)*r.height/2;
   if(view.pick(x,y)?.part===log)return {x,y};
  }return null;});
 assert.ok(hit,'actual rendered log ray pick');await page.mouse.click(hit.x,hit.y);
 await page.evaluate(()=>{const {clock,lab}=window.__audit;clock.setPaused(true);lab.collapse();});
 const released=await snapshot();assert.ok(released.released,'real pointer released trap');
 await advance(240);const rolled=await snapshot();
 const lane=p=>(p.x-10.65)*-.5+(p.z-.65)*Math.sqrt(3)/2;
 const maxAlong=Math.max(...rolled.logs.map(x=>lane(x.p)));
 console.log('TRAP_RUNOUT_BROWSER',JSON.stringify({initial,released,rolled,maxAlong,elapsed:rolled.tick-released.tick}));
 assert.ok(maxAlong>7.1,'actual rendered logs reach well into yard');
 assert.equal(rolled.logs.length,5);assert.ok(rolled.logs.every(l=>Math.abs(l.mass-250)<.01&&Object.values(l.p).every(Number.isFinite)));
 await capture('after-release',[17.5,12.5,13],[8.0,1.0,4.0]);
 await page.locator('#reset').click();await frame();const reset=await snapshot();assert.equal(reset.logs.length,5);assert.ok(!reset.released);
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);console.log('TRAP_RUNOUT_BROWSER_OK');
}finally{await browser.close();}
