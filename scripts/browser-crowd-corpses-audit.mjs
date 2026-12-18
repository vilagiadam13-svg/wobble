import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4688');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['timber',false,42],['grid',true,42],['grid',false,167],['timber',true,167]]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed,ffa:true,'render-quality':'50','remove-corpses':false})),{arena,seed});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,lab,step,view,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
  assert.equal(await page.locator('#remove-corpses').isChecked(),false);
  const proof=await page.evaluate(()=>{
   const {clock,lab,step,view,match}=window.__audit,m=match();
   function scene(name){
    lab.collapse();view.sync(lab,1,null);view.render(performance.now());
    return {name,tick:lab.simulationTick,alive:m.living,ko:m.eliminations,corpse:lab.limpUnits.size,props:lab.props.length,parts:lab.parts.length,
     hits:m.hits,electric:m.electricHits,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls,tris:view.renderer.info.render.triangles};
   }
   const frames=[scene('fresh')];let becameCrowd=false;
   for(let i=0;i<2700;i++){
    clock.singleStep(step);
    if(i===479||i===959||i===1799)frames.push(scene('checkpoint'));
    if(lab.limpUnits.size>=8&&!becameCrowd){frames.push(scene('eight corpses'));becameCrowd=true;}
    if(m.living===0||m.finished&&becameCrowd)break;
   }
   frames.push(scene('end'));
   return {arena:lab.arena,version:document.querySelector('.version').textContent,frames};
  });
  const crowded=proof.frames.find(f=>f.name==='eight corpses'),end=proof.frames.at(-1);
  // The target stress moment is at least eight physical KOs in view
  // with several living fighters. A defeated body that fell into the
  // void can retire earlier and should not count as a visible corpse.
  assert.ok(crowded&&crowded.alive>=6&&crowded.alive<=8&&crowded.ko>=8&&crowded.corpse>=8&&crowded.hits>=35&&
   crowded.parts===15*(crowded.alive+crowded.corpse),JSON.stringify(proof));
  assert.ok(end.hits>=crowded.hits&&end.ko>=crowded.ko);
  assert.ok(proof.frames.every(f=>f.repairs===0&&f.tris>0));
  console.log('ACTUAL_CROWD_CORPSES',JSON.stringify({touch,seed,...proof}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
