import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40447');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const cues=['frost-hit','frost-freeze','frost-thaw'];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  const requests=[],errors=[];
  page.on('request',req=>{if(/\/audio\/frost\.wav(?:\?|$)/.test(req.url()))requests.push(req.url());});
  page.on('pageerror',error=>errors.push(String(error)));
  await page.addInitScript(()=>localStorage.removeItem('wobble.sound.enabled.v1'));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__frostAudio={audio,clock,step,match:()=>match}; '+anchor)});
  });
  page.setDefaultTimeout(22000);
  const button=page.locator('#audio-toggle');
  const toggle=()=>touch?button.tap():button.click();
  async function ready(path){
   await page.goto(new URL(path,base).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await toggle();
   await page.waitForFunction(()=>window.__frostAudio.audio.active);
  }
  await ready('/ragdoll.html?debug=1');
  await page.waitForFunction(()=>window.__frostAudio.audio.fixed.warming===null);
  assert.equal(requests.length,0,'ordinary lab does not fetch the Frost bank');
  assert.equal(await page.getByRole('link',{name:'Frost audio credits'}).count(),0);
  await ready('/ragdoll.html?debug=1&prototype=frost');
  await page.waitForFunction(()=>window.__frostAudio.audio.fixed.ready('frost'));
  assert.equal(requests.length,1);
  const credits=await page.getByRole('link',{name:'Frost audio credits'}).getAttribute('href');
  assert.match(await (await page.request.get(credits)).text(),/icebreak3\.wav by Bram[\s\S]+https:\/\/creativecommons\.org\/licenses\/by\/4\.0\//);
  // Controlled delivery fixture: this validates the actual game dispatch and
  // decoded browser mixer on known points, not balance/AI hit frequency.
  const heard=await page.evaluate(cues=>{
   const a=window.__frostAudio,m=a.match(),heard=[],panned=[];
   const world=a.audio.worldPanner.bind(a.audio),play=a.audio.play.bind(a.audio);
   a.audio.worldPanner=(point,precise)=>{
    const node=world(point,precise);
    panned.push({point,headphone:node?.panningModel,actual:[node?.positionX.value,node?.positionY.value,node?.positionZ.value]});
    return node;
   };
   a.audio.play=(cue,gain,rank,point,...rest)=>{
    const result=play(cue,gain,rank,point,...rest);
    if(cues.includes(cue))heard.push({cue,gain,rank,result,point,bus:a.audio.playing.at(-1)?.bus});
    return result;
   };
   const eye=a.audio.listenerPoint;
   const points=(d)=>({x:eye.x+d,y:eye.y,z:eye.z});
   cues.forEach((cue,n)=>m.bows.events.push({cue,point:points(n-1),id:n+1400}));
   // Same event within one audio frame must not repeat; remote ice must be silent.
   m.bows.events.push({cue:'frost-hit',point:points(4),id:1400});
   m.bows.events.push({cue:'frost-thaw',point:points(120),id:1499});
   a.clock.singleStep(a.step);
   return {heard,panned,bank:[a.audio.fixed.decoded.get('frost').numberOfChannels,a.audio.fixed.decoded.get('frost').duration]};
  },cues);
  assert.deepEqual(heard.heard.slice(0,3).map(e=>[e.cue,e.result,e.bus]),cues.map(c=>[c,true,'steel']));
  assert.ok(heard.heard[0].gain<heard.heard[1].gain&&heard.heard[1].gain<heard.heard[2].gain);
  assert.equal(heard.heard.length,4,'same arrow does not repeat the clip');
  assert.equal(heard.heard[3].result,false,'distant frost does not leak into mix');
  assert.equal(heard.panned.length,3);
  assert.deepEqual(heard.panned.map(s=>s.headphone),['equalpower','HRTF','HRTF']);
  for(const s of heard.panned)assert.ok(s.actual.every((v,i)=>Math.abs(v-Object.values(s.point)[i])<.0001),JSON.stringify(s));
  assert.ok(heard.bank[0]===1&&heard.bank[1]>2);
  await toggle();
  assert.equal(await page.evaluate(()=>window.__frostAudio.audio.playing.length),0);
  assert.deepEqual(errors,[]);
  console.log('FROST_SPATIAL_AUDIO',JSON.stringify({touch,...heard}));
  await page.close();
 }
}finally{await browser.close();}
