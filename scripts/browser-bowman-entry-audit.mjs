// Verify the built same-origin workshop link, not only the Vite dev viewer.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.BUILT_AUDIT_URL||'http://127.0.0.1:4174');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:1280,height:850},{width:390,height:844}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const response=await page.goto(new URL('/ragdoll.html',origin).href,{waitUntil:'networkidle'});
  assert.equal(response.status(),200);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const link=page.locator('#bowman-preview');assert.ok(await link.isVisible());
  assert.equal(await link.getAttribute('target'),'_blank');
  const [viewer]=await Promise.all([page.waitForEvent('popup'),link.click()]);
  viewer.on('pageerror',e=>errors.push(String(e)));
  await viewer.waitForLoadState('networkidle');await viewer.waitForFunction(()=>!!window.__bowman);
  assert.equal(new URL(viewer.url()).origin,origin.origin);
  assert.equal(new URL(viewer.url()).pathname,'/prototypes/equipment/bowman.html');
  await viewer.locator('#draw').click();
  const result=await viewer.evaluate(()=>({stats:window.__bowman.stats(),bounds:window.__bowman.frameBounds(),render:window.__bowman.renderStats()}));
  assert.ok(result.stats.hasArrow&&result.stats.rigMatches&&result.stats.finite&&result.bounds<.98&&result.render.calls>30);
  assert.equal(new URL(page.url()).pathname,'/ragdoll.html');
  assert.deepEqual(errors,[]);
  console.log('BUILT_BOWMAN_ENTRY',JSON.stringify({viewport,...result}));
  await viewer.close();await context.close();
 }
 console.log('BUILT_BOWMAN_ENTRY_OK');
}finally{await browser.close();}
