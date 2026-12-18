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
   await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('voice-foley'));
  const r=await page.evaluate(async()=>{
   const {lab,clock,step,audio}=window.__audit;
   clock.advance=()=>0;step();
   const ctx=audio.ctx,make=ctx.createBiquadFilter,filters=[],normal=audio.option;
   const {recordings}=await import('/src/recorded-audio.ts');
   const source=audio.fixed.take(recordings.hurt[0].id);
   const listener={x:0,y:1.55,z:-15.5};
   audio.listener(listener,{x:0,y:1.55,z:-12.7});
   if(!source)throw Error('Missing voiced reference bank');
   ctx.createBiquadFilter=function(){const filter=make.call(ctx);filters.push(filter);return filter;};
   audio.option=(cue)=>cue==='hurt'?source:null;
   function sample(tag,z){
    filters.length=0;
    const played=audio.play('hurt',.60,3,{x:0,y:1.55,z});
    if(!played)throw Error('production sound did not play');
    const voice=audio.playing.at(-1),result={tag,gain:voice.gain.gain.value,score:voice.score,filter:filters[0]?.frequency.value??null,buffer:voice.body.buffer===source.buffer};
    audio.clearTransient();
    return result;
   }
   const a=sample('open',-18.3),b=sample('behind real gate',-12.7);
   // Near-face contact must be heard without its own detector counting the wall.
   audio.listener({x:0,y:1.55,z:-10.57},{x:0,y:1.55,z:-14});
   const face=sample('near gate face',-13.37);
   ctx.createBiquadFilter=make;audio.option=normal;
   return {a,b,face,arena:lab.arena,count:lab.dummyCount,repairs:lab.integrityRepairs,queries:audio.coverQueries};
  });
  console.log('TIMBER_HARD_COVER_AUDIO',JSON.stringify({touch,...r}));
  assert.ok(Math.abs(r.b.gain/r.a.gain-.70)<.001,JSON.stringify(r));
  assert.ok(Math.abs(r.face.gain-r.a.gain)<.001);
  assert.deepEqual([r.a.filter,r.b.filter,r.face.filter],[null,2950,null]);
  assert.deepEqual([r.b.score,r.face.score],[r.a.score,r.a.score]);
  assert.ok(r.a.buffer&&r.b.buffer&&r.face.buffer&&r.queries<=3);
  assert.deepEqual([r.arena,r.count,r.repairs,errors],['timber',0,0,[]]);
  await page.close();
 }
}finally{await browser.close();}
