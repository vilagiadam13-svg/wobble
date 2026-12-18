import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1250,height:850}}),errors=[];
 let thunder=0,latch=0,legacyVoice=0;
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route(/\/audio\/voices\.mp3(?:\?.*)?$/,async route=>{legacyVoice++;await route.abort('failed');});
 await page.route(/\/audio\/thunder\.mp3(?:\?.*)?$/,async route=>{thunder++;await route.abort('failed');});
 await page.route(/\/audio\/spring-ready\.mp3(?:\?.*)?$/,async route=>{latch++;if(latch===1)await route.abort('failed');else await route.continue();});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__bankAudit={audio,view}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__bankAudit.audio.active&&window.__bankAudit.audio.fixed.ready('voice-foley'));
 const state=await page.evaluate(()=>{
  const {audio,view}=window.__bankAudit;
  view.camera.position.set(1,2.4,4);view.controls.target.set(0,1.3,0);view.controls.update();
  audio.listener(view.camera.position,view.controls.target);
  const old=audio.option.bind(audio),taken=[];
  audio.option=(...args)=>{const take=old(...args);if(take)taken.push(take.take.id);return take;};
  const hit=audio.thunderDischarge({x:0,y:1.3,z:0},20),hurt=audio.play('hurt',.65,2,{x:0,y:1.3,z:0});
  return {hit,hurt,taken,missing:!audio.fixed.ready('thunder'),voices:audio.fixed.ready('voice-foley'),legacy:audio.fixed.ready('voices')};
 });
 assert.ok(state.hit&&state.hurt&&state.missing&&state.voices&&!state.legacy,JSON.stringify(state));
 assert.ok(state.taken.some(id=>id.startsWith('electric-'))&&state.taken.some(id=>id.startsWith('hurt-')),JSON.stringify(state));
 assert.equal(state.taken.filter(id=>/^(electric|thunder-strike)-/.test(id)).length,1);
 await page.waitForFunction(()=>window.__bankAudit.audio.fixed.ready('spring-ready'));
 await page.waitForFunction(()=>window.__bankAudit.audio.fixed.warming===null);
 assert.equal(thunder,2);assert.equal(latch,2);assert.equal(legacyVoice,0);assert.deepEqual(errors,[]);
 console.log('AUDIO_BANK_RECOVERY_BROWSER_OK',JSON.stringify({thunderRequests:thunder,latchRequests:latch,...state}));
 await page.close();

 // Male-only contract: if the approved bank never loads, no legacy
 // voices should return. The rest of the physical mix must still play.
 const silent=await browser.newPage({viewport:{width:1250,height:850}});
 silent.on('pageerror',e=>errors.push(String(e)));
 let approvedRequests=0;
 await silent.route(/\/audio\/voice-foley\.wav(?:\?.*)?$/,async route=>{approvedRequests++;await route.abort('failed');});
 await silent.route(/\/audio\/voices\.mp3(?:\?.*)?$/,async route=>{legacyVoice++;await route.abort('failed');});
 await silent.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__bankAudit={audio,view}; '+anchor)});
 });
 await silent.goto(new URL('/ragdoll.html',base).href);
 await silent.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await silent.locator('#audio-toggle').click();
 await silent.waitForFunction(()=>window.__bankAudit.audio.active&&window.__bankAudit.audio.fixed.warming===null);
 const failClosed=await silent.evaluate(()=>{
  const {audio}=window.__bankAudit,point={x:0,y:1,z:0};
  audio.listener({x:0,y:2,z:3},point);
  return {voices:['idle','effort','hurt'].map(cue=>audio.play(cue,.8,4,point)),
   ordinaryHit:audio.play('body',.8,4,point),steps:audio.fixed.ready('steps'),active:audio.active};
 });
 assert.deepEqual(failClosed,{voices:[false,false,false],ordinaryHit:true,steps:true,active:true});
 assert.equal(approvedRequests,2);assert.equal(legacyVoice,0);assert.deepEqual(errors,[]);
 console.log('AUDIO_VOICE_FAIL_CLOSED_OK',JSON.stringify({approvedRequests,legacyVoice,...failClosed}));
 await silent.close();
}finally{await browser.close();}
