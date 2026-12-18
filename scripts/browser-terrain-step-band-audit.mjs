import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4588'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4589')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];const trail=process.env.AUDIT_TRAIL==='1';
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__brushAudit={view,lab,clock,reset,step,controllers,match:()=>match,worldAudio,audio,setGoal:p=>goal=p}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__brushAudit.audio.active);
  const data=await page.evaluate(async trail=>{
   const a=window.__brushAudit,{lab,clock,view,audio,worldAudio}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   const inp=id=>document.getElementById(id);
   inp('randomize').checked=false;inp('seed').value='13';inp('arena').value='timber';inp('ffa').checked=false;
   a.reset(true);clock.setPaused(true);
   const m=a.match(),x=trail?-.4:-3.0,z=trail?-8:11.85,i=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},Math.PI/2,13,'red');
   m.addFighter(i);a.controllers[i]=new ActiveRagdollController(lab,i);
   for(let n=0;n<40;n++)clock.singleStep(a.step);
   view.camera.position.set(x+4,3.3,z+2.2);view.controls.target.set(x+1.5,.9,z);view.controls.update();
   audio.listener(view.camera.position,view.controls.target);
   const trace=[],cues={},p0=lab.get('pelvis',i).body.translation();
   let polls=0,hypots=0;
   const getter=worldAudio.foot.bind(worldAudio),orig=Math.hypot,play=audio.play.bind(audio);
   worldAudio.foot=(...args)=>{
    polls++;Math.hypot=(...x)=>{hypots++;return orig(...x);};
    try{const r=getter(...args);trace.push([lab.simulationTick,r.kind,r.brush,r.point]);return r;}
    finally{Math.hypot=orig;}
   };
   audio.play=(kind,...args)=>{const heard=play(kind,...args);if(heard)cues[kind]=(cues[kind]??0)+1;return heard;};
   a.setGoal({x:trail?3.5:.9,y:0,z});
   for(let n=0;n<390;n++){clock.singleStep(a.step);if(n%18===17)await new Promise(r=>setTimeout(r,25));}
   view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
   const p=lab.get('pelvis',i).body.translation();
   return {polls,hypots,cues,trace,positive:trace.filter(r=>r[2]).length,moved:p.x-p0.x,repairs:lab.integrityRepairs};
  },trail);
  assert.equal(data.repairs,0);assert.deepEqual(errors,[]);
  assert.ok(data.moved>2,JSON.stringify({...data,trace:undefined}));
  if(trail)assert.ok(data.cues['footstep-dirt']>0&&data.cues['footstep-gravel']>0&&data.cues['footstep-grass']>0,JSON.stringify(data.cues));
  else assert.ok(data.positive>=2&&data.cues.foliage>0,JSON.stringify({...data,trace:undefined}));
  const {trace,...rest}=data;
  rows.push({index,...rest,trace:createHash('sha256').update(JSON.stringify(trace)).digest('hex')});
  await page.close();
 }
 const [base,next]=rows;
 assert.equal(base.trace,next.trace);assert.ok(next.hypots<base.hypots);
 console.log('TERRAIN_STEP_BAND_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}
