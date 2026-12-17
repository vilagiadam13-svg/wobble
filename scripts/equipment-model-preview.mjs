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
 await page.goto(url+'/prototypes/equipment/',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>!!window.__equipment);
 const stats=await page.evaluate(()=>window.__equipment.stats());
 console.log('EQUIPMENT_MODEL_STATS',JSON.stringify(stats));
 for(const [name,s] of Object.entries({sword:stats.sword,helmet:stats.helmet,damaged:stats.damaged})){
  assert.ok(s.finite,name+' has finite vertices');assert.equal(s.degenerate,0,name+' has no zero-area triangles');
  assert.ok(s.size.every(x=>Number.isFinite(x)&&x>0),name+' has finite positive bounds');
  assert.ok(s.triangles<=150&&s.triangles>0,name+' triangle budget');
 }
 assert.ok(stats.sword.size[1]>1.08&&stats.sword.size[1]<1.16,'sword rig scale');
 assert.ok(stats.helmet.size[0]>.55&&stats.helmet.size[0]<.65,'helmet rig scale');
 assert.ok(stats.faceOpen,'front face ray unobstructed');assert.ok(stats.crownCovered,'crown ray hits shell');
 assert.equal(stats.damaged.triangles,stats.helmet.triangles,'damage variant preserves topology');
 for(const view of ['front','side','three-quarter']){
  await page.locator('#'+view).click();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await page.screenshot({path:'audit-results/equipment-'+view+'.png'});
 }
 await page.locator('#damage').click();await page.locator('#team').click();
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.screenshot({path:'audit-results/equipment-damaged-blue.png'});
 assert.deepEqual(errors,[],'no page or console errors');
 console.log('EQUIPMENT_PREVIEW_OK');
}finally{await browser.close();}
