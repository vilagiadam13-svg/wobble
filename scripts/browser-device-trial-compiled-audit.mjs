import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40371');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const expected=process.env.AUDIT_BUILD??'';
assert.ok(!expected||/^[0-9a-f]{7,40}$/.test(expected));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const ready=page=>page.locator('#loading').waitFor({state:'hidden',timeout:45000});
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.goto(new URL('/ragdoll.html',base).href);await ready(page);
  const build=(await page.locator('.version').textContent()).trim();
  assert.match(build,/^v[\d.]+ · Build /);
  if(expected)assert.ok(build.split('Build ')[1].startsWith(expected.slice(0,7)),build);
  assert.equal(await page.locator('#performance-trial').isVisible(),false);
  assert.equal(await page.locator('#quick-battle').isVisible(),true);
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);await ready(page);
  // Real users choose idle vs fight while paused, then start the sample.
  if(touch)await page.locator('#ffa').check();
  else await page.locator('#ffa').uncheck();
  await click('performance-trial');assert.match(await page.locator('#crowd-trial-note').textContent(),/Loaded 20 Wobblers/);
  assert.equal(await page.locator('#red-count').textContent(),'10');assert.equal(await page.locator('#blue-count').textContent(),'10');
  await click('perf-sample');assert.match(await page.locator('#perf-sample-note').textContent(),/Sampling for 10 seconds/);
  await page.waitForFunction(()=>/s sampled/.test(document.querySelector('#perf-sample-note').textContent),undefined,{timeout:35000});
  const sample=await page.locator('#perf-sample-note').textContent(), mode=touch?'on':'off';
  assert.match(sample,/start tick 0/);
  assert.match(sample,new RegExp('Auto fight '+mode+' · \\d+×\\d+ · camera fixed'));
  assert.ok(sample.includes(build),sample);
  assert.match(sample,/20→\d+ active/);
  assert.match(sample,/start tick 0 · [^)]+/);
  await click('reset');
  assert.equal(await page.locator('#red-count').textContent(),'0');assert.equal(await page.locator('#blue-count').textContent(),'0');
  console.log('TIMBER_DEVICE_TRIAL_COMPILED',JSON.stringify({touch,mode,sample,reset:true}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
