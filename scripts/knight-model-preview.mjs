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
 assert.equal(s.armor.length,8);assert.equal(new Set(s.armor.map(p=>p.id)).size,8);
 assert.ok(s.armorTriangles<=1250&&s.armorTriangles>=600,'bounded detailed armor budget');
 for(const p of s.armor){assert.ok(p.finite&&p.mounted,p.id+' finite and body-local mount');assert.equal(p.degenerate,0,p.id+' no zero-area faces');assert.equal(p.duplicate,0,p.id+' no exact duplicate faces');assert.equal(p.nonManifold,0,p.id+' closed indexed shell edges');}
 assert.ok(s.eyeOpen&&s.chinCovered&&s.crownCovered,'actual eye slot, lower face and crown coverage');
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const capture=async name=>{await frame();await page.screenshot({path:'audit-results/knight-'+name+'.png'});};
 for(const view of ['front','quarter','side','rear']){await page.locator('#'+view).click();await capture(view);}
 await page.locator('#quarter').click();await page.locator('#bare').click();
 assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),0);await capture('bare');
 await page.locator('#bare').click();await page.locator('#explode').click();
 assert.ok(await page.evaluate(()=>window.__knight.state().armorOffsets.every(x=>x>0)));await capture('exploded');
 await page.locator('#explode').click();await page.locator('#piece-faceplate').uncheck();
 assert.equal(await page.evaluate(()=>window.__knight.state().visibleArmor),7);await capture('faceplate-off');await page.locator('#piece-faceplate').check();
 await page.locator('#pose').click();assert.ok(await page.evaluate(()=>window.__knight.state().pose));await capture('bent-arms');await page.locator('#pose').click();
 await page.locator('#team').click();assert.equal(await page.evaluate(()=>window.__knight.state().team),'red');await capture('red');
 assert.deepEqual(errors,[],'no page or console errors');
 console.log('KNIGHT_PREVIEW_OK');
}finally{await browser.close();}
