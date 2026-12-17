import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url),'local preview only');
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1250,height:950},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url+'/prototypes/equipment/knight.html',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>!!window.__knight);
 const s=await page.evaluate(()=>window.__knight.stats());
 console.log('KNIGHT_MODEL_STATS',JSON.stringify(s));
 assert.ok(s.rigMatches,'nominal model rig matches all actual game part centers and sizes');
 assert.equal(s.armor.length,10);assert.equal(new Set(s.armor.map(p=>p.id)).size,10);
 assert.ok(s.armorTriangles<=2400&&s.armorTriangles>=1600,'bounded detailed armor budget');
 for(const p of s.armor){assert.ok(p.finite&&p.mounted,p.id+' finite and body-local mount');assert.equal(p.degenerate,0,p.id+' no zero-area faces');assert.equal(p.duplicate,0,p.id+' no exact duplicate faces');assert.equal(p.nonManifold,0,p.id+' closed indexed shell edges');assert.ok(p.positiveComponents,p.id+' all closed components face outward');}
 assert.ok(s.eyeOpen&&s.ventsOpen&&s.chinCovered&&s.crownCovered,'actual eye slot, lower face and crown coverage');
 assert.ok(s.gripCentered,'sword grip origin coincides with actual hand mount');assert.ok(s.guardMaxY<s.bracerMinY-.005,'crossguard clears forearm bracer in shared hand-local frame');
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const capture=async name=>{await frame();await page.screenshot({path:'audit-results/knight-'+name+'.png'});};
 for(const view of ['front','quarter','side','rear']){await page.locator('#'+view).click();await capture(view);}
 await page.locator('#quarter').click();await page.locator('#bare').click();
 assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),0);await capture('bare');
 await page.locator('#bare').click();await page.locator('#explode').click();
 assert.ok(await page.evaluate(()=>window.__knight.state().armorOffsets.every(x=>x>0)));const expanded=await page.evaluate(()=>window.__knight.frameBounds());console.log('KNIGHT_EXPLODED_FRAME',JSON.stringify(expanded));assert.ok(expanded.max<.95,'all visible mesh bounds in exploded view fit viewport');await capture('exploded');
 await page.locator('#explode').click();assert.equal(await page.evaluate(()=>window.__knight.frameBounds().zoom),1,'normal zoom restored after exploded view');await page.locator('#piece-faceplate').uncheck();
 assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),9);await capture('faceplate-off');await page.locator('#piece-faceplate').check();
 await page.locator('#pose').click();assert.ok(await page.evaluate(()=>window.__knight.state().pose));await capture('bent-arms');await page.locator('#pose').click();
 await page.locator('#team').click();assert.equal(await page.evaluate(()=>window.__knight.state().team),'red');await capture('red');
 await page.locator('#team').click();await page.waitForFunction(()=>window.__knight.impact.ready());
 await page.evaluate(()=>window.__knight.impact.manual(true));
 const impactState=()=>page.evaluate(()=>window.__knight.impact.state());
 const advance=n=>page.evaluate(n=>window.__knight.impact.step(n),n);
 const baseline=await impactState();assert.equal(baseline.bodies,1);assert.equal(baseline.colliders,1);
 await page.selectOption('#hit-target','breastplate');await page.locator('#hit-light').click();await advance(120);
 const light=await impactState();console.log('KNIGHT_LIGHT_IMPACT',JSON.stringify(light));
 assert.equal(light.last?.status,'dented');assert.ok(light.last.impulse>0&&light.last.damage<7);assert.equal(light.detached.length,0);assert.equal(light.bodies,1);await capture('dented');
 await page.locator('#hit-heavy').click();await advance(100);
 const heavy=await impactState();console.log('KNIGHT_HEAVY_IMPACT',JSON.stringify(heavy));
 assert.equal(heavy.last?.status,'detached');assert.ok(heavy.last.impulse>light.last.impulse);
 assert.deepEqual(heavy.detached,['breastplate']);assert.equal(heavy.debris.length,1);assert.equal(heavy.bodies,2);assert.equal(heavy.colliders,2);
 assert.ok(heavy.debris[0].finite&&heavy.debris[0].distance>.10);assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),9);const framePoints=await page.evaluate(()=>window.__knight.impact.frame());assert.ok(framePoints.every(([x,y,z])=>Math.abs(x)<.95&&Math.abs(y)<.95&&Math.abs(z)<1),'detached plate remains framed');await capture('chest-detached');
 await page.selectOption('#hit-target','faceplate');await page.locator('#hit-heavy').click();await advance(90);
 const second=await impactState();console.log('KNIGHT_SECOND_IMPACT',JSON.stringify(second));
 assert.equal(second.last?.status,'detached');assert.deepEqual(second.detached,['breastplate','faceplate']);assert.ok(second.debris.every(d=>d.finite));await capture('two-plates-detached');
 await page.locator('#repair').click();const clean=await impactState();console.log('KNIGHT_REPAIR',JSON.stringify(clean));
 assert.equal(clean.bodies,baseline.bodies);assert.equal(clean.colliders,baseline.colliders);assert.equal(clean.debris.length,0);assert.equal(clean.detached.length,0);assert.equal(clean.sparks,0);assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),10);
 const perPlate=[];
 for(const plate of s.armor){await page.selectOption('#hit-target',plate.id);await page.locator('#hit-heavy').click();await advance(75);
  const x=await impactState();perPlate.push({id:plate.id,status:x.last?.status,impulse:x.last?.impulse,debris:x.debris.length,finite:x.debris.every(d=>d.finite),pointSource:x.last?.pointSource});
  assert.equal(x.last?.status,'detached',plate.id+' heavy contact detaches');assert.deepEqual(x.detached,[plate.id]);assert.equal(x.debris.length,1);assert.ok(x.debris[0].finite);await page.locator('#repair').click();assert.equal((await impactState()).bodies,1);
 }
 console.log('KNIGHT_ALL_PLATES',JSON.stringify(perPlate));
 assert.deepEqual(errors,[],'no page or console errors');
 console.log('KNIGHT_PREVIEW_OK');
}finally{await browser.close();}
