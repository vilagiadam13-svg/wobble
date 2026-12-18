// Sends a repeatable worst-case cue pile through the actual game's audio
// graph, measuring output after the final limiter rather than an input sum.
// This is a mixer stress test, not a substitute for in-match cue coverage.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:980,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
  const make=AudioContext.prototype.createWaveShaper;
  AudioContext.prototype.createWaveShaper=function(){const r=make.call(this);window.__mixerTap=r;return r;};
 });
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const r=await route.fetch(),source=await r.text(),needle='function controls()';
  assert.ok(source.includes(needle));
  await route.fulfill({response:r,body:source.replace(needle,'window.__crowdAudio={audio};'+needle)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__crowdAudio?.audio.active&&window.__mixerTap);
 const measurement=await page.evaluate(async()=>{
  const {audio}=window.__crowdAudio,tap=window.__mixerTap,c=tap.context;
  let admissionArrayCopies=0;
  const map=audio.playing.map;
  Object.defineProperty(audio.playing,'map',{value:function(...args){admissionArrayCopies++;return map.apply(this,args);},configurable:true});
  audio.listener({x:0,y:2,z:2},{x:0,y:1,z:0});
  const source=`class Measure extends AudioWorkletProcessor{
   constructor(){super();this.peak=0;this.ss=0;this.count=0;this.ticks=0;this.port.onmessage=()=>this.port.postMessage({peak:this.peak,rms:Math.sqrt(this.ss/Math.max(1,this.count)),count:this.count});}
   process([inputs]){if(inputs)for(const stream of inputs)for(const s of stream){this.ss+=s*s;this.count++;this.peak=Math.max(this.peak,Math.abs(s));}
   return true;}
  }registerProcessor('measure',Measure);`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{await c.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
  const meter=new AudioWorkletNode(c,'measure',{numberOfInputs:1,numberOfOutputs:0});
  tap.connect(meter);
  audio.setVolume(1);
  const original=audio.play.bind(audio),signature=[];
  audio.play=(kind,...xs)=>{const heard=original(kind,...xs);if(heard)signature.push(kind);return heard;};
  const point={x:0,y:1.55,z:0};
  audio.impactFrame([
   {point:{x:120,y:1,z:120},power:60,sound:'body'},
   {point,power:28,sound:'shield'},
   {point,power:24,sound:'ram-hit'},
   {point,power:20,sound:'spring'},
   {point,power:15,sound:'arrow'},
  ],1);
  audio.impactFrame([{point,power:30,sound:'ram-hit'},{point,power:23,sound:'spring'}],1);
  audio.play=original;
  await new Promise(r=>setTimeout(r,370));
  let live=0,delivered=0;
  const cues=['hurt','effort','idle','steel','shield','plate','thunder-strike','blast','barrelbreak','cratebreak','springfire','footstep-stone','footstep-water','gear','log','rock','body','whoosh','ram-launch','ram-hit','arrow-draw','arrow-release','arrow-metal'];
  for(let burst=0;burst<13;burst++){
   for(let i=0;i<36;i++){
    const cue=cues[i%cues.length],point={x:Math.sin(i*2),y:1.55,z:Math.cos(i*2)*.6};
    if(audio.play(cue,.94,i%4+2,point))delivered++;
    live=Math.max(live,audio.playing.length);
   }
   await new Promise(r=>setTimeout(r,36));
  }
  await new Promise(r=>setTimeout(r,190));
  const stats=await new Promise(r=>{meter.port.onmessage=e=>r(e.data);meter.port.postMessage('get');});
  tap.disconnect(meter);delete audio.playing.map;
  return {...stats,live,delivered,signature,admissionArrayCopies};
 });
 assert.ok(measurement.count>4000&&measurement.delivered>=12&&measurement.rms>.005,JSON.stringify(measurement));
 assert.ok(measurement.peak<=.89&&measurement.live<=18,JSON.stringify(measurement));
 assert.deepEqual(measurement.signature,['shield','ram-hit','spring']);
 if(process.env.AUDIT_VOICE_ADMISSION==='baseline')assert.ok(measurement.admissionArrayCopies>=468);
 if(process.env.AUDIT_VOICE_ADMISSION==='bounded')assert.equal(measurement.admissionArrayCopies,0);
 assert.deepEqual(errors,[]);
 console.log('CROWD_AUDIO_OUTPUT',JSON.stringify(measurement));
} finally {await browser.close();}
