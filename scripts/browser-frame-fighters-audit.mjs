import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4651');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['grid',false],['timber',true]]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=sel=>touch?page.locator(sel).tap():page.locator(sel).click();
  await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,match:()=>match,controls}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await page.locator('#frame-fighters').isDisabled(),true);
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  await click('#quick-battle');
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===6);
  assert.equal(await page.locator('#frame-fighters').isDisabled(),false);
  await click('#add-dummy');assert.equal(await page.locator('#frame-fighters').isDisabled(),true);
  await click('#mode-grab');assert.equal(await page.locator('#frame-fighters').isDisabled(),false);
  await page.evaluate(()=>{
   const {view,lab,match,controls}=window.__audit;
   // Actual defeated rig removed from the camera bounds. Its physics
   // remains valid, and still present at a distant point in the world.
   match().fighters[0].hp=0;lab.makeLimp(0);
   for(const p of lab.units[0].values()){
    const q=p.body.translation();p.body.setTranslation({x:q.x+18,y:q.y,z:q.z},true);
   }
   view.controls.target.set(-8,2,6);view.camera.position.set(-11,3.5,11);view.controls.update();
   controls();
  });
  const state=()=>page.evaluate(()=>{
   const {view,lab,clock,match}=window.__audit;
   const box=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);
   const p=view.camera.position.clone(),all=[];
   for(const [i,parts] of lab.units.entries())if(match().alive(i))for(const body of parts.values()){
    const at=body.current.p,pt=p.clone().set(at.x,at.y,at.z).project(view.camera);all.push(pt.toArray());
   }
   return {aim:view.controls.target.toArray(),camera:p.toArray(),maxX:Math.max(...all.map(x=>Math.abs(x[0]))),
    maxY:Math.max(...all.map(x=>Math.abs(x[1]))),p:lab.parts.map(x=>x.body.translation()),
    hp:match().health,count:lab.dummyCount,living:match().living,ticks:clock.ticks,paused:clock.paused,
    repairs:lab.integrityRepairs,width:box.width,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  const displaced=await state();
  await click('#frame-fighters');
  const framed=await state();
  assert.ok(displaced.maxX>1||displaced.maxY>1,'camera starts away from the actual group');
  assert.ok(framed.maxX<.86&&framed.maxY<.86&&!framed.overflow);
  assert.equal(framed.count,6);assert.equal(framed.living,5);assert.equal(framed.repairs,0);
  assert.deepEqual([framed.p,framed.hp,framed.ticks,framed.paused],[displaced.p,displaced.hp,displaced.ticks,displaced.paused]);
  assert.equal(await page.locator('#mode-grab').getAttribute('aria-pressed'),'true');
  await click('#camera');const reset=await state();assert.notDeepEqual(reset.aim,framed.aim);
  assert.deepEqual([reset.p,reset.hp,reset.ticks,reset.paused],[framed.p,framed.hp,framed.ticks,framed.paused]);
  await click('#reset');assert.equal(await page.locator('#frame-fighters').isDisabled(),true);
  console.log('FRAME_FIGHTERS_BROWSER',JSON.stringify({arena,touch,visible:framed.living,width:framed.width,maxX:framed.maxX,maxY:framed.maxY,worldUnchanged:true}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
