import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1250,height:850}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=()=>touch?page.locator('#audio-toggle').tap():page.locator('#audio-toggle').click();
  let unhold,requested;
  const gate=new Promise(resolve=>unhold=resolve),fetchStarted=new Promise(resolve=>requested=resolve);
  await page.route(/\/audio\/steps\.mp3(?:\?.*)?$/,async route=>{requested();await gate;await route.continue();});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={audio,AUDIO_PREFERENCE}; '+anchor)});
  });
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber','render-quality':'50'})));
  await page.goto(new URL('/ragdoll.html',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  try{
   await click();await Promise.race([fetchStarted,new Promise((_,reject)=>setTimeout(()=>reject(Error('input did not request the bank')),5000))]);
   assert.equal(await page.locator('#audio-toggle').textContent(),'Cancel sound loading');
   await click();
   assert.equal(await page.locator('#audio-toggle').textContent(),'Enable sound');
  } finally {unhold();}
  await page.waitForFunction(()=>window.__audit.audio.fixed.ready('steps')&&window.__audit.audio.fixed.warming===null);
  const silence=await page.evaluate(()=>{
   const {audio,AUDIO_PREFERENCE}=window.__audit;
   return {active:audio.active,requested:audio.requested,loops:audio.loops.size,playing:audio.playing.length,saved:localStorage.getItem(AUDIO_PREFERENCE)};
  });
  assert.deepEqual(silence,{active:false,requested:false,loops:0,playing:0,saved:'off'});
  await click();
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.loops.size===3);
  assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'),'true');
  await click();
  await page.waitForFunction(()=>!window.__audit.audio.active&&window.__audit.audio.loops.size===0);
  assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'),'false');
  await page.reload();await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await page.locator('#audio-toggle').textContent(),'Enable sound');
  console.log('AUDIO_LOADING_CANCEL_OK',JSON.stringify({touch,silence,resumedAllAmbience:true,reloadedMuted:true}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
