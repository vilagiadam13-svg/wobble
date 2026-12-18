import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4820');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 await mkdir('audit-results',{recursive:true});
 for(const [touch,fallback] of [[false,false],[true,false],[true,true]]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,ffa:true}));
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(node,...args){
    if(node instanceof AudioDestinationNode&&this instanceof WaveShaperNode)window.__finalGameMix=this;
    return connect.call(this,node,...args);
   };
  });
  let blocked=0;
  if(fallback)await page.route('**/audio/powder-blast.wav*',route=>{blocked++;return route.fulfill({status:503,body:'QA primary unavailable'});});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{__audit.clock.advance=()=>0;__audit.clock.setPaused(true);});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  await press('#audio-toggle');
  await page.waitForFunction(f=>__audit.audio.active&&__audit.audio.fixed.ready(f?'powder-blast-backup':'powder-blast')&&__audit.audio.fixed.ready('powder-fuse'),fallback);
  for(const [team,z,angle] of [['blue',-8.55,0],['red',-3.45,Math.PI]]){
   await press('#team-'+team); await press('#add-powder');
   await page.evaluate(({z,angle})=>{const x=-4.4;__audit.place({x,y:__audit.lab.groundHeight(x,z),z},angle);},{z,angle});
  }
  await press('#mode-camera');
  const proof=await page.evaluate(async(fallback)=>{
   const a=window.__audit,m=a.match(),ctx=a.audio.ctx,rate=ctx.sampleRate;
   const source=`class MixTap extends AudioWorkletProcessor{
    constructor(){super();this.p=new Float32Array(4096);this.used=0;this.start=0;}
    process(input){const channels=input[0];if(!channels?.length)return true;
     if(!this.used)this.start=currentFrame;
     const a=channels[0],b=channels[1]??a;
     for(let i=0;i<a.length;i++)this.p[this.used++]=(a[i]+b[i])*.5;
     if(this.used===this.p.length){this.port.postMessage({frame:this.start,data:this.p},[this.p.buffer]);this.p=new Float32Array(4096);this.used=0;}
     return true;}
   }registerProcessor('mix-tap',MixTap);`;
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
   await ctx.audioWorklet.addModule(url);URL.revokeObjectURL(url);
   const monitor=new AudioWorkletNode(ctx,'mix-tap'),zero=ctx.createGain();zero.gain.value=0;
   window.__finalGameMix.connect(monitor);monitor.connect(zero);zero.connect(ctx.destination);
   const blocks=[];
   monitor.port.onmessage=e=>{blocks.push(e.data);if(blocks.length>75)blocks.shift();};
   a.audio.listener(a.view.camera.position,a.view.controls.target);
   const mixes=[],warnings=[],powder=a.audio.powderBlast.bind(a.audio),prop=a.audio.prop.bind(a.audio);
   a.audio.powderBlast=(point,id)=>{const heard=powder(point,id),v=heard?a.audio.playing.at(-1):null;
    const bank=[...a.audio.fixed.decoded.entries()].find(([,b])=>b===v?.body.buffer)?.[0];
    mixes.push({id,heard,bank,gain:v?.gain.gain.value,rank:v?.score,at:ctx.currentTime,max:a.audio.playing.length});return heard;};
   a.audio.prop=(cue,...args)=>{const yes=prop(cue,...args);if(yes&&cue==='powder-warning'){
    const v=a.audio.playing.at(-1),bank=[...a.audio.fixed.decoded.entries()].find(([,b])=>b===v?.body.buffer)?.[0];warnings.push(bank);
   }return yes;};
   for(let i=0;i<850&&!mixes.length;i++){
    a.step();
    if(i%8===7)await new Promise(r=>setTimeout(r,24));
    // Let first isolated fuse and blast play in real time near release.
    if(m.powder.toys.some(t=>t.warned))await new Promise(r=>setTimeout(r,16));
   }
   const at=mixes[0]?.at,until=performance.now()+8500;
   while(ctx.currentTime<at+.86&&performance.now()<until)await new Promise(r=>setTimeout(r,34));
   await new Promise(r=>setTimeout(r,100));
   const start=Math.round((at-.15)*rate),data=new Float32Array(Math.round(.78*rate));
   let copied=0;
   for(const {frame,data:d} of blocks){
    const from=Math.max(start,frame),to=Math.min(start+data.length,frame+d.length);
    if(from<to){data.set(d.subarray(from-frame,to-frame),from-start);copied+=to-from;}
   }
   window.__finalGameMix.disconnect(monitor);monitor.disconnect();zero.disconnect();
   const peak=data.reduce((p,x)=>Math.max(p,Math.abs(x)),0),attack=data.slice(Math.floor(.15*rate),Math.floor(.20*rate)).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
   return {fallback,warnings,mixes,peak,attack,covered:copied/data.length,rate,data:Array.from(data),repairs:a.lab.integrityRepairs};
  },fallback);
  const {data,...r}=proof;
  assert.ok(r.mixes[0]?.heard&&r.mixes[0].bank===(fallback?'powder-blast-backup':'powder-blast'),JSON.stringify(r));
  assert.ok(r.warnings.includes('powder-fuse')&&r.mixes[0].max<=18&&r.mixes[0].gain>.34,JSON.stringify(r));
  assert.ok(r.covered>.99&&r.attack>.055&&r.peak<.85,JSON.stringify(r));
  assert.equal(r.repairs,0);
  assert.equal(blocked>0,fallback);
  const file=Buffer.alloc(44+2*data.length);
  file.write('RIFF',0);file.writeUInt32LE(file.length-8,4);file.write('WAVEfmt ',8);file.writeUInt32LE(16,16);
  file.writeUInt16LE(1,20);file.writeUInt16LE(1,22);file.writeUInt32LE(proof.rate,24);file.writeUInt32LE(proof.rate*2,28);
  file.writeUInt16LE(2,32);file.writeUInt16LE(16,34);file.write('data',36);file.writeUInt32LE(2*data.length,40);
  for(const [i,n] of data.entries())file.writeInt16LE(Math.round(32767*Math.min(1,Math.max(-1,n))),44+2*i);
  await writeFile('audit-results/powder-clean-'+(fallback?'fallback':touch?'touch':'desktop')+'.wav',file);
  console.log('POWDER_CLEAN_REAL_MIX',JSON.stringify({touch,blocked,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
