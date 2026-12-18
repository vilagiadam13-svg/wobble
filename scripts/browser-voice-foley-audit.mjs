import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4787');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 for(const [touch,omit] of [[false,false],[true,false],[true,true]]){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  p.on('pageerror',e=>errors.push(String(e)));
  const statuses=[],legacy=[];
  p.on('request',r=>{if(/\/voices(?:-[^/]+)?\.mp3(?:\?|$)/.test(r.url()))legacy.push(r.url());});
  p.on('response',r=>{if(/voice-foley(?:-[^/]+)?\.wav/.test(r.url()))statuses.push(r.status());});
  if(omit)await p.route('**/voice-foley.wav*',r=>r.fulfill({status:503,body:'Intentional optional voice outage'}));
  await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,ffa:true,'render-quality':'75'})));
  await p.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await p.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  await press('#audio-toggle');
  await p.waitForFunction(()=>window.__audit.audio.active);
  if(!omit)await p.waitForFunction(()=>window.__audit.audio.fixed.ready('voice-foley'));
  const check=await p.evaluate(async omit=>{
   const {audio}=window.__audit,{recordings}=await import('/src/recorded-audio.ts');
   const groups={},newIds=[];
   for(const cue of ['idle','effort','hurt'])for(const tag of ['grounded']){
    const expected=recordings[cue].filter(t=>t.performer===tag&&audio.fixed.ready(t.bank)).length;
    const set=new Set(),banks=new Set();
    for(let i=0;i<expected;i++){
     const x=audio.option(cue,tag);
     if(!x||x.take.performer!==tag)throw Error('Missing or changed tone group '+cue+'/'+tag);
     set.add(x.take.id);banks.add(x.take.bank);
     if(x.take.bank==='voice-foley'){
      const d=x.buffer.getChannelData(0),start=Math.round(x.start*x.buffer.sampleRate),n=Math.round(x.duration*x.buffer.sampleRate);
      let peak=0;for(let j=start;j<start+n;j++)peak=Math.max(peak,Math.abs(d[j]));
      if(peak<.24||peak>.71)throw Error('Decoded signal outside bounds '+x.take.id+': '+peak);
      newIds.push(x.take.id);
     }
    }
    if(omit&&audio.option(cue,tag)!==null)throw Error('Unapproved voice fallback '+cue);
    groups[cue+'-'+tag]={expected,selected:set.size,banks:[...banks]};
   }
   if(omit&&audio.fixed.ready('voice-foley'))throw Error('Blocked bank unexpectedly loaded');
   audio.bags.clear();
   const play=audio.play.bind(audio),option=audio.option.bind(audio);
   let current=null;window.__heard=[];
   audio.option=(...args)=>{const a=option(...args);if(a)current=a.take;return a;};
   audio.play=(kind,...args)=>{current=null;const ok=play(kind,...args);if(ok&&current&&['idle','effort','hurt'].includes(kind))window.__heard.push({kind,id:current.id,bank:current.bank,actor:current.performer});return ok;};
   return {groups,newIds};
  },omit);
  assert.ok(Object.values(check.groups).every(g=>(omit||g.expected>0)&&g.expected===g.selected),JSON.stringify(check));
  assert.equal(new Set(check.newIds).size,omit?0:10);
  await press('#crowd-trial');
  await p.waitForFunction(()=>window.__audit.lab.dummyCount===16);
  let result;
  for(let i=0;i<44;i++){
   result=await p.evaluate(()=>{
    const {view,lab,audio,step,match}=window.__audit;
    view.camera.position.set(1,3.8,5);view.controls.target.set(0,1.1,0);view.controls.update();
    for(let i=0;i<35;i++)step();
    return {hits:match().hits,tick:lab.simulationTick,heard:window.__heard.slice(),playing:audio.playing.length,repairs:lab.integrityRepairs};
   });
   if(result.hits>3&&(omit?statuses.length>=2:result.heard.some(s=>s.kind==='effort')&&result.heard.some(s=>s.kind==='hurt')))break;
   // Let actual one-shots retire on the real browser audio clock.
   await new Promise(resolve=>setTimeout(resolve,135));
  }
  assert.ok(result.hits>3,JSON.stringify(result));
  if(omit)assert.equal(result.heard.length,0);else assert.ok(result.heard.some(s=>s.kind==='effort')&&result.heard.some(s=>s.kind==='hurt')&&result.heard.every(s=>s.bank==='voice-foley'));
  assert.deepEqual(legacy,[]);
  assert.equal(result.heard.some(s=>s.bank==='voice-foley'),!omit,JSON.stringify(result));
  assert.ok(result.playing<=18);assert.equal(result.repairs,0);
  assert.deepEqual(statuses,omit?[503,503]:[200]);
  assert.deepEqual(errors,[]);
  console.log('RECORDED_VOICE_BROWSER',JSON.stringify({touch,omit,statuses,...check,...result}));
  await p.close();
 }
}finally{await browser.close();}
