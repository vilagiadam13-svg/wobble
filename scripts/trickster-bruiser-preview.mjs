import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url));
await mkdir('audit-results',{recursive:true});const report=[];
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1250,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(url+'/prototypes/equipment/trickster-bruiser.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__street);
 async function capture(name){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const {s,b,r}=await page.evaluate(()=>({s:window.__street.stats(),b:window.__street.frameBounds(),r:window.__street.renderStats()}));
  assert.ok(b<.98,'all visible geometry fits '+name+' '+b);assert.ok(r.calls>10&&r.triangles>400);
  if(s.kind==='compare'){assert.ok(s.simplified.triangles<s.old.triangles*.7&&s.old.finite&&s.simplified.finite);}
  else{assert.ok(s.finite&&s.eyeVisible&&s.gripError<1e-6);assert.ok(r.calls>20);if(s.kind==='bruiser')assert.equal(s.attachedArmor.length,s.stage==='missing'?3:5);}
  report.push({name,stats:s,frameBounds:b,render:r});console.log('STREET_VIEW',JSON.stringify(report.at(-1)));
  await page.screenshot({path:'audit-results/street-'+name+'.png'});
 }
 for(const kind of ['trickster','bruiser']){
  await page.locator('#'+kind).click();await page.locator('#red').click();await page.locator('#ready').click();
  for(const angle of ['front','quarter','side','rear']){await page.locator('#'+angle).click();await capture(kind+'-red-'+angle);}
  await page.locator('#held').click();await page.locator('#quarter').click();await capture(kind+'-action');
  await page.locator('#blue').click();await capture(kind+'-blue-action');
 }
 await page.locator('#bruiser').click();await page.locator('#red').click();await page.locator('#ready').click();await page.locator('#quarter').click();
 await page.locator('#worn').click();await capture('armor-worn-quarter');await page.locator('#front').click();await capture('armor-worn-front');
 await page.locator('#missing').click();await capture('armor-missing-front');await page.locator('#quarter').click();await capture('armor-missing-quarter');
 await page.locator('#intact').click();
 await page.locator('#compare').click();await page.locator('#front').click();
 for(const c of ['empty','half','full']){await page.locator('#'+c).click();await capture('bat-'+c);}
 await page.locator('#quarter').click();await capture('bat-quarter');
 await page.setViewportSize({width:390,height:844});await page.locator('#trickster').click();await capture('mobile-trickster');
 await page.locator('#bruiser').click();await capture('mobile-bruiser');
 assert.deepEqual(errors,[]);console.log('STREET_PREVIEW_OK',report.length);
}finally{await writeFile('audit-results/street-preview.json',JSON.stringify(report,null,2)+'\n');await browser.close();}
