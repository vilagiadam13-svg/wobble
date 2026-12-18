import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1400,height:930}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text();
   assert.ok(source.includes('function controls()'));
   await route.fulfill({response,body:source.replace('function controls()','window.__catalogAudit={view,lab,clock,match:()=>match}; function controls()')});
  });
  await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');
  await page.selectOption('#render-quality','50');
  const help=page.locator('#catalog-detail'),powder=page.locator('#add-powder'),footman=page.locator('#add-footman');
  const activate=tile=>touch?tile.tap():tile.click();
  assert.equal(await help.isVisible(),false);
  await activate(powder);
  assert.match(await help.textContent(),/Bouncing toys/);
  assert.equal(await powder.getAttribute('aria-describedby'),'catalog-detail');
  await activate(footman);
  assert.match(await help.textContent(),/sidestep can parry/);
  assert.equal(await footman.getAttribute('aria-describedby'),'catalog-detail');
  assert.equal(await powder.getAttribute('aria-describedby'),null);
  await activate(page.locator('#place-cancel'));
  assert.equal(await help.isVisible(),false);
  assert.equal(await footman.getAttribute('aria-describedby'),null);
  await activate(powder);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(()=>{
   const {view}=window.__catalogAudit,r=view.renderer.domElement.getBoundingClientRect();
   view.camera.updateMatrixWorld(true);
   const p=view.camera.position.clone().set(0,0,0).project(view.camera);
   return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
  });
  if(touch)await page.touchscreen.tap(point.x,point.y);
  else{await page.mouse.click(point.x,point.y);assert.equal(await page.evaluate(()=>window.__catalogAudit.lab.dummyCount),0);await page.keyboard.press('KeyF');}
  await page.waitForFunction(()=>window.__catalogAudit.lab.dummyCount===1&&window.__catalogAudit.match().powder.units.size===1);
  assert.match(await page.locator('#touch-hint').textContent(),touch?/Tap terrain/:/F \/ tap/);
  assert.deepEqual(errors,[]);
  console.log('CATALOG_HINTS_BROWSER_OK',JSON.stringify({touch,body:'powder',keyboardPlacement:!touch}));
  await page.close();
 }
}finally{await browser.close();}
