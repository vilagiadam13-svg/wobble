import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url));
await mkdir('audit-results',{recursive:true});const report=[];
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1250,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url+'/prototypes/equipment/powder-juggler.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__juggler);
 async function capture(name){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const {s,b,r}=await page.evaluate(()=>({s:window.__juggler.stats(),b:window.__juggler.frameBounds(),r:window.__juggler.renderStats()}));
  assert.ok(b<.98,'all visible geometry fits '+name+' '+b);
  assert.ok(s.finite&&s.eyeVisible&&s.gripError<1e-6&&r.calls>25&&r.triangles>2000);
  report.push({name,stats:s,frameBounds:b,render:r});console.log('JUGGLER_VIEW',JSON.stringify(report.at(-1)));
  await page.screenshot({path:'audit-results/juggler-'+name+'.png'});
 }
 for(const pose of ['ready','throw']){
  await page.locator('#'+pose).click();
  for(const angle of ['front','quarter','side','rear']){await page.locator('#'+angle).click();await capture('red-'+pose+'-'+angle);}
 }
 await page.locator('#blue').click();await page.locator('#quarter').click();await capture('blue-throw');
 await page.locator('#ready').click();await capture('blue-ready');
 await page.setViewportSize({width:390,height:844});await capture('mobile-ready');await page.locator('#throw').click();await capture('mobile-throw');
 assert.deepEqual(errors,[]);console.log('JUGGLER_PREVIEW_OK',report.length);
}finally{await writeFile('audit-results/juggler-preview.json',JSON.stringify(report,null,2)+'\n');await browser.close();}
