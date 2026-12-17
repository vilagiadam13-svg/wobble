import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url),'local preview only');
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:850},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url+'/prototypes/equipment/field-kit.html',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>!!window.__fieldKit);
 const stats=await page.evaluate(()=>window.__fieldKit.stats());
 console.log('FIELD_KIT_MODEL_STATS',JSON.stringify(stats));
 for(const [name,s] of Object.entries({spear:stats.spear,shield:stats.shield})){
  assert.ok(s.finite,name+' has finite vertices');assert.equal(s.degenerate,0,name+' has no zero-area triangles');assert.equal(s.duplicate,0,name+' has no duplicate coincident triangles');
  assert.ok(s.size.every(x=>Number.isFinite(x)&&x>0),name+' has finite positive bounds');assert.ok(s.triangles<=150&&s.triangles>0,name+' triangle budget');
 }
 assert.ok(Math.abs(stats.spear.size[1]-2.05)<.01,'spear length');assert.ok(stats.spear.size[0]>.13&&stats.spear.size[0]<.16,'readable spearhead width');
 assert.ok(stats.shaftHeadOverlap>.001&&stats.shaftHeadOverlap<.02,'shaft and head connected without large overlap');
 assert.ok(Math.abs(stats.shield.size[0]-.78)<.01&&Math.abs(stats.shield.size[1]-.92)<.01,'shield face size');
 assert.ok(Math.abs(stats.boardThickness-.09)<.005,'shield board thickness');
 assert.ok(stats.gripRearExtension>.1&&stats.gripRearExtension<.15,'rear grip has hand clearance');
 assert.ok(stats.frontHit);assert.equal(stats.rearFirst,'rear hand grip','rear grip accessible before shield face');
 for(const view of ['front','side','rear','three-quarter']){
  await page.locator('#'+view).click();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await page.screenshot({path:'audit-results/field-kit-'+view+'.png'});
 }
 await page.locator('#team').click();
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.screenshot({path:'audit-results/field-kit-blue.png'});
 assert.deepEqual(errors,[],'no page or console errors');
 console.log('FIELD_KIT_PREVIEW_OK');
}finally{await browser.close();}
