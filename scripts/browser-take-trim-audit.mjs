import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async request=>{
   const response=await request.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await request.fulfill({response,body:source.replace(anchor,'window.__audit={audio,view,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__audit.audio.active&&['steps','impacts','contact-props','timber-contacts','powder-blast'].every(bank=>window.__audit.audio.fixed.ready(bank)));
  const proof=await page.evaluate(async()=>{
   const {audio,lab,clock}=window.__audit,{recordings}=await import('/src/recorded-audio.ts');
   clock.advance=()=>0;audio.setAmbience(0);audio.setVolume(0);
   const idle={x:0,y:2,z:5};audio.listener(idle,{x:0,y:2,z:0});
   const rms=clip=>{
    const a=Math.round(clip.start*clip.buffer.sampleRate),b=Math.round((clip.start+clip.duration)*clip.buffer.sampleRate);
    let ss=0,ct=0,peak=0;
    for(let i=0;i<clip.buffer.numberOfChannels;i++){
     const samples=clip.buffer.getChannelData(i);
     for(const x of samples.subarray(a,b)){ss+=x*x;ct++;peak=Math.max(peak,Math.abs(x));}
    }
    return {rms:Math.sqrt(ss/Math.max(1,ct)),peak};
   };
   const rows=[],normal=audio.option.bind(audio);
   const cues=['gate','gear','footstep-grass','rock','powder-thump'];
   for(const cue of cues){
    for(const t of recordings[cue]){
     const clip=audio.fixed.take(t.id);if(!clip)throw Error('Missing decoded '+t.id);
     audio.option=(request,...tail)=>request===cue?clip:normal(request,...tail);
     const dry=rms(clip);
     const ok=audio.play(cue,.6,3,{x:0,y:2,z:4});
     if(!ok)throw Error('Live mixer rejected '+t.id);
     const v=audio.playing.at(-1),ratio=v.gain.gain.value/.6;
     rows.push({cue,id:t.id,ratio,score:v.score,bus:v.bus,rawDb:20*Math.log10(dry.rms),resultDb:20*Math.log10(dry.rms*ratio),peak:dry.peak*ratio});
     audio.clearTransient();
    }
   }
   audio.option=normal;
   return {rows,repairs:lab.integrityRepairs,transients:audio.playing.length};
  });
  const p=(a,t)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*t)];
  for(const cue of ['gate','gear','footstep-grass','rock']){
   const rows=proof.rows.filter(r=>r.cue===cue);
   const width=key=>p(rows.map(r=>r[key]),.9)-p(rows.map(r=>r[key]),.1);
   const before=width('rawDb'),after=width('resultDb');
   assert.ok(rows.length>=9&&after<before*.72);
   assert.ok(rows.every(r=>Math.abs(r.score-.6*(.65+3*.40))<1e-6&&r.peak<.63),JSON.stringify(rows));
   console.log('TIMBER_MIX_CALIBRATION',JSON.stringify({touch,cue,variants:rows.length,before,after,peak:Math.max(...rows.map(r=>r.peak))}));
  }
  assert.ok(proof.rows.some(r=>r.cue==='powder-thump')&&proof.rows.filter(r=>r.cue==='powder-thump').every(r=>Math.abs(r.ratio-1)<1e-6&&r.bus==='burst'));
  assert.deepEqual([proof.repairs,proof.transients,errors],[0,0,[]]);
  await page.close();
 }
}finally{await browser.close();}
