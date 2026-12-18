import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4789');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try {
 for(const touch of [false,true]){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,ffa:true,'render-quality':'75'})));
  await p.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,audio,match:()=>match}; '+anchor)});
  });
  await p.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  await press('#audio-toggle');
  await p.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('voice-foley'));
  await p.evaluate(()=>{
   const {audio,lab,view}=window.__audit;
   view.camera.position.set(1,3.8,1.3);view.controls.target.set(0,1.1,0);view.controls.update();audio.listener(view.camera.position,view.controls.target);
   const play=audio.play.bind(audio),option=audio.option.bind(audio),fighter=audio.fighter.bind(audio);
   let current=null,context=null;
   window.__heard=[];window.__seen=0;window.__pcm=[];
   audio.fighter=(...args)=>{
    const [unit,tick,enemy,windup,serial,point,strike,armed,approach]=args;
    if(enemy&&!window.__seen)window.__seen=tick;
    context={unit,enemy,approach:!!approach,windup,serial};
    fighter(...args);context=null;
   };
   audio.option=(...args)=>{const a=option(...args);if(a)current=a;return a;};
   audio.play=(kind,...args)=>{
    current=null;const ok=play(kind,...args);
    if(ok&&current&&['idle','cry','effort','hurt'].includes(kind)){
     const selected=current,{take,buffer,start,duration}=selected;
     const e={kind,id:take.id,bank:take.bank,performer:take.performer,tick:lab.simulationTick,gain:args[0],...context};
     window.__heard.push(e);
     if(!window.__pcm.some(x=>x.kind===kind)){
      const sample=buffer.getChannelData(0),i=Math.round(start*buffer.sampleRate),n=Math.round(duration*buffer.sampleRate);
      window.__pcm.push({...e,rate:buffer.sampleRate,samples:Array.from(sample.slice(i,i+n))});
     }
    }
    return ok;
   };
  });
  for(const [team,z,angle] of [['red',-6.8,0],['blue',6.8,Math.PI]]){
   await press('#team-'+team);await press('#add-dummy');
   await p.evaluate(({z,angle})=>window.__audit.place({x:0,y:0,z},angle),{z,angle});
  }
  await p.waitForFunction(()=>window.__audit.lab.dummyCount===2);
  let result;
  for(let i=0;i<80;i++){
   result=await p.evaluate(()=>{
    const {view,lab,audio,step,match}=window.__audit;
    view.camera.position.set(1,3.8,1.3);view.controls.target.set(0,1.1,0);view.controls.update();audio.listener(view.camera.position,view.controls.target);
    for(let i=0;i<24;i++)step();
    return {hits:match().hits,tick:lab.simulationTick,heard:window.__heard.slice(),firstSeen:window.__seen,repairs:lab.integrityRepairs};
   });
   if(result.hits>1&&['idle','effort','hurt'].every(kind=>result.heard.some(s=>s.kind===kind)))break;
   await new Promise(resolve=>setTimeout(resolve,125));
  }
  const first=result.heard.find(h=>h.kind==='idle');
  assert.ok(first&&first.approach&&first.enemy,JSON.stringify(result));
  assert.equal(first.gain,.23);
  assert.ok(first.tick-result.firstSeen>=94,JSON.stringify(result));
  assert.ok(result.heard.filter(h=>h.tick-result.firstSeen<94).every(h=>h.kind!=='idle'&&h.kind!=='cry'));
  assert.ok(result.heard.every(h=>h.kind!=='cry')&&result.heard.some(h=>h.kind==='effort')&&result.heard.some(h=>h.kind==='hurt')&&result.hits>1,JSON.stringify(result));
  assert.equal(result.repairs,0);
  assert.deepEqual(errors,[]);
  console.log('APPROACH_VOICE_BROWSER',JSON.stringify({touch,...result}));
  if(!touch){
   const pcm=await p.evaluate(()=>window.__pcm);
   for(const name of ['idle','effort','hurt'])assert.ok(pcm.some(x=>x.kind===name));
   const parts=['idle','effort','hurt'].map(kind=>pcm.find(x=>x.kind===kind));
   const rate=parts[0].rate,quiet=rate*.25,gap=Math.round(rate*.62);
   const count=quiet+parts.reduce((n,x)=>n+x.samples.length+gap,0);
   const waveform=Buffer.alloc(44+count*2);
   waveform.write('RIFF',0);waveform.writeUInt32LE(waveform.length-8,4);waveform.write('WAVEfmt ',8);
   waveform.writeUInt32LE(16,16);waveform.writeUInt16LE(1,20);waveform.writeUInt16LE(1,22);
   waveform.writeUInt32LE(rate,24);waveform.writeUInt32LE(rate*2,28);waveform.writeUInt16LE(2,32);waveform.writeUInt16LE(16,34);
   waveform.write('data',36);waveform.writeUInt32LE(count*2,40);
   let peak=0;for(const x of parts)for(const y of x.samples)peak=Math.max(peak,Math.abs(y*x.gain));
   let i=quiet;
   for(const x of parts){for(const y of x.samples){waveform.writeInt16LE(Math.round(y*x.gain*.76/peak*32767),44+i*2);i++;}i+=gap;}
   await writeFile('audit-results/wobble-approach-voices.wav',waveform);
  }
  await p.close();
 }
}finally{await browser.close();}
