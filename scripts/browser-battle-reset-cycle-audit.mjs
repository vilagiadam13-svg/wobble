import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4647');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const cycles=Number(process.env.BATTLE_RESET_CYCLES??6);
assert.ok(Number.isInteger(cycles)&&cycles>=2&&cycles<=12);
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true,'physical-damage':true,'remove-corpses':true})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  const active=await page.evaluate(()=>{window.__audit.clock.advance=()=>0;return document.querySelector('#ffa').checked;});
  assert.equal(active,true);
  async function empty(){
   return page.evaluate(()=>{
    const {view,lab,clock,controllers,match}=window.__audit;
    view.sync(lab,1,null);view.render(performance.now());
    let joints=0;lab.world.impulseJoints.forEach(()=>joints++);
    const m=match(),memory=view.renderer.info.memory;
    return {arena:lab.arena,tick:lab.simulationTick,paused:clock.paused,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),joints,props:lab.props.length,fighters:lab.dummyCount,
     controllers:controllers.length,wear:view.footmen.root.children.length,bat:lab.weapons.size,glove:lab.fists.size,arrow:m.bows.arrows.length,toys:m.powder.toys.length,brace:view.knightParryFX.activeCount,sweep:view.swordSweeps.activeCount,
     render:{draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,geometries:memory.geometries,textures:memory.textures},quality:document.querySelector('#render-quality').value,shadows:view.renderer.shadowMap.enabled};
   });
  }
  const memoryByArena=new Map(),reports=[];
  for(let i=0;i<cycles;i++){
   const arena=(i%2===0)!==touch?'grid':'timber';
   await page.selectOption('#arena',arena);
   await press('#reset');
   const start=await empty();
   assert.equal(start.fighters,0);assert.equal(start.tick,0);
   await press('#crowd-trial');await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   await press('#pause');await page.waitForFunction(()=>!window.__audit.clock.paused);
   const live=await page.evaluate(()=>{
    const a=window.__audit,m=a.match();
    // Native controls loaded and began the match. Step fixed ticks to
    // eliminate browser frame-rate variance during the audit itself.
    a.clock.setPaused(true);
    for(let n=0;n<600;n++)a.clock.singleStep(a.step);
    a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
    return {hits:m.hits,electric:m.electricHits,physical:m.physicalHits,dead:a.lab.limpUnits.size,repairs:a.lab.integrityRepairs,tick:a.lab.simulationTick,props:a.lab.props.length};
   });
   assert.ok(live.hits>0&&live.physical>0&&live.tick>=600&&live.repairs===0,JSON.stringify(live));
   await press('#reset');const ended=await empty();
   for(const k of Object.keys(ended).filter(k=>k!=='render'))assert.deepEqual(ended[k],start[k],`${arena} cycle ${i+1}, reset field ${k}`);
   assert.equal(ended.render.draws,start.render.draws);assert.equal(ended.render.triangles,start.render.triangles);
   const earlier=memoryByArena.get(arena);
   if(earlier){
    // Renderer may warm one-time resources in the other arena, but an
    // identical second reset must not retain old per-fighter geometry.
    assert.equal(ended.render.geometries,earlier.geometries,`${arena} geometry count stable after another battle`);
    assert.equal(ended.render.textures,earlier.textures,`${arena} texture count stable after another battle`);
   }else if(i>=2)memoryByArena.set(arena,ended.render);
   reports.push({i:i+1,arena,live,after:ended.render});
  }
  assert.deepEqual(errors,[]);
  console.log('BATTLE_RESET_CYCLE_BROWSER_OK',JSON.stringify({touch,reports}));
  await page.close();
 }
}finally{await browser.close();}
