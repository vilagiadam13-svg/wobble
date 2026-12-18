import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4534'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4535')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[],hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__barCache={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async()=>{
   const a=window.__barCache,{view,lab,clock}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   const inp=id=>document.getElementById(id);
   inp('randomize').checked=false;inp('seed').value='42';inp('arena').value='grid';inp('remove-corpses').checked=false;
   a.reset(true);clock.setPaused(true);
   const m=a.match();
   for(let i=0;i<16;i++){
    const id=lab.addDummyAt({x:(i%4-1.5)*2.1,y:0,z:(Math.floor(i/4)-1.5)*2.05},i%2?Math.PI/2:-Math.PI/2,42+i,i%2?'blue':'red');
    m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   view.setShadows(false);view.setAnchors(false);view.controls.enableDamping=false;
   view.camera.position.set(1,7,10);view.controls.target.set(0,.65,0);view.controls.update();
   const bars=view.bars,trace=[],screens=[],recordings=[];
   let writes=[0,0,0];
   for(const [mesh,key,i] of [[bars.back,'setMatrixAt',0],[bars.fill,'setMatrixAt',1],[bars.fill,'setColorAt',2]]){
    const original=mesh[key].bind(mesh);
    mesh[key]=(...args)=>{writes[i]++;return original(...args);};
   }
   const frame=()=>{
    view.setHealth(m.health);view.sync(lab,.71,null);view.render(performance.now());
   };
   const capture=()=>{
    const n=bars.back.count;trace.push([n,
     Array.from(bars.back.instanceMatrix.array.subarray(0,n*16)),
     Array.from(bars.fill.instanceMatrix.array.subarray(0,n*16)),
     Array.from(bars.fill.instanceColor.array.subarray(0,n*3))]);
    screens.push(view.renderer.domElement.toDataURL());recordings.push(writes);writes=[0,0,0];
   };
   for(let i=0;i<30;i++){clock.singleStep(a.step);frame();}capture();
   for(let i=0;i<30;i++)frame();capture();
   m.fighters[1].hp=65;frame();capture();
   lab.teams.set(2,'blue');frame();capture();
   view.camera.position.x+=1.3;view.controls.update();frame();capture();
   m.fighters[1].hp=0;frame();capture();
   m.fighters[1].hp=70;frame();capture();
   return {trace,screens,recordings,draws:view.renderer.info.render.calls,repairs:lab.integrityRepairs};
  });
  assert.equal(data.repairs,0);assert.deepEqual(errors,[]);
  const {trace,screens,...rest}=data;
  rows.push({index,...rest,trace:hash(trace),images:screens.map(hash)});
  await page.close();
 }
 const [base,next]=rows;
 assert.equal(base.trace,next.trace);assert.deepEqual(base.images,next.images);assert.equal(base.draws,next.draws);
 assert.deepEqual(base.recordings[1],[480,480,480]);assert.deepEqual(next.recordings[1],[0,0,0]);
 assert.deepEqual(next.recordings[2],[0,1,0]);
 assert.deepEqual(next.recordings[3],[0,0,1]);
 assert.deepEqual(next.recordings[4],[16,16,0]);
 console.log('HEALTH_BAR_CACHE_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}
