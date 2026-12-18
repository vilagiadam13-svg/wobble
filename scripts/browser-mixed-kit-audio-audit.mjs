import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40377');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1250,height:850}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',ffa:true,'render-quality':'50',randomize:false,seed:42})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={audio,view,step,lab,clock,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await click('performance-trial');await click('audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.warming===null);
  const receipts=await page.evaluate(async()=>{
   const {audio,view,step,lab,match}=window.__audit;
   view.camera.position.set(6,5,8);view.controls.target.set(0,1.3,-1.2);view.controls.update();
   audio.listener(view.camera.position,view.controls.target);
   const attempts={},played={},peak={maxLive:0},original=audio.play.bind(audio),opt=audio.option.bind(audio);
   let take=null;
   audio.option=(...args)=>{const a=opt(...args);if(a)take=a.take;return a;};
   audio.play=(kind,...args)=>{
    take=null;attempts[kind]=(attempts[kind]??0)+1;
    const ok=original(kind,...args);
    if(ok){
     if(!take)throw Error('played cue without decoded take '+kind);
     const row=played[kind]??={count:0,takes:[],banks:[]};row.count++;
     if(!row.takes.includes(take.id))row.takes.push(take.id);
     if(!row.banks.includes(take.bank))row.banks.push(take.bank);
    }
    peak.maxLive=Math.max(peak.maxLive,audio.playing.length);
    return ok;
   };
   for(let j=0;j<100;j++){
    for(let i=0;i<12;i++)step();
    await new Promise(r=>setTimeout(r,36));
   }
   return {attempts,played,...peak,hits:match().hits,living:match().living,repairs:lab.integrityRepairs};
  });
  assert.ok(receipts.hits>3&&receipts.repairs===0&&receipts.maxLive<=18);
  for(const cue of ['arrow-release','springfire','spring','thunder-strike','powder-thump','body','hurt']){
   assert.ok(receipts.played[cue]?.count>0,'missing audible boxed cue '+cue+': '+JSON.stringify(receipts));
  }
  assert.deepEqual(receipts.played.hurt.banks,['voice-foley']);
  assert.ok(receipts.played['powder-thump'].banks.every(b=>b==='powder-blast'||b==='powder-blast-backup'));
  await click('reset');
  const empty=await page.evaluate(()=>{
   const {audio,lab,step}=window.__audit;
   const played=audio.play.bind(audio),calls=[];
   audio.play=(kind,...args)=>{if(['idle','effort','hurt'].includes(kind))calls.push(kind);return played(kind,...args);};
   for(let i=0;i<180;i++)step();
   return {units:lab.dummyCount,voiceCalls:calls,ambience:[...audio.loops.keys()].sort()};
  });
  assert.deepEqual(empty,{units:0,voiceCalls:[],ambience:['fallwater','stream','wind']});
  console.log('MIXED_KIT_AUDIO',JSON.stringify({touch,empty,...receipts}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
