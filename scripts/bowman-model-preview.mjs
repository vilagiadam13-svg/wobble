import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url));
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1250,height:950},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url+'/prototypes/equipment/bowman.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__bowman);
 const stats=()=>page.evaluate(()=>window.__bowman.stats());
 async function capture(name){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const s=await stats(),bounds=await page.evaluate(()=>window.__bowman.frameBounds()),render=await page.evaluate(()=>window.__bowman.renderStats());
  assert.ok(s.rigMatches&&s.finite&&s.eyeVisible&&s.gripError<1e-6);
  assert.ok(bounds<.98,'all model geometry fits '+name+' '+bounds);
  assert.ok(render.calls>30&&render.triangles>2000,'actual WebGL draws');
  console.log('BOWMAN_VIEW',JSON.stringify({name,...s,bounds,render}));
  await page.screenshot({path:'audit-results/bowman-'+name+'.png'});
 }
 for(const v of ['front','quarter','side','rear']){await page.locator('#'+v).click();await capture('ready-'+v);}
 await page.locator('#draw').click();
 for(const v of ['front','quarter','side','rear']){await page.locator('#'+v).click();await capture('draw-'+v);}
 assert.equal((await stats()).hasArrow,true);
 for(const v of ['front','quarter','side']){
  await page.locator('#'+v).click();await page.locator('#grip-close').click();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const s=await stats();assert.ok(s.bowUp>.99999&&s.wristAlignment.left>.99999&&s.wristAlignment.right>.99999&&s.stance==='natural'&&s.fit.left.bendDegrees<20&&s.fit.left.hingeAlignment>.999999&&s.fit.right.hingeAlignment>.999999);
  await page.screenshot({path:'audit-results/bowman-grip-'+v+'.png'});
 }
 await page.locator('#quarter').click();await page.locator('#stance').click();
 assert.equal((await stats()).stance,'original');await capture('old-draw-quarter');
 await page.locator('#grip-close').click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.screenshot({path:'audit-results/bowman-old-grip.png'});
 await page.locator('#stance').click();assert.equal((await stats()).stance,'natural');
 await page.locator('#quarter').click();await page.locator('#team').click();assert.equal((await stats()).team,'red');await capture('red-draw');
 await page.locator('#team').click();await page.locator('#ready').click();await page.locator('#front').click();await page.locator('#compare').click();await capture('footman-comparison');
 await page.locator('#compare').click();await page.setViewportSize({width:390,height:844});await page.locator('#quarter').click();await capture('mobile');
 assert.deepEqual(errors,[]);console.log('BOWMAN_PREVIEW_OK');
}finally{await browser.close();}
