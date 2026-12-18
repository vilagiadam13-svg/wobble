import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4808');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],baseline=process.env.LEGACY_POWDER==='1';
await mkdir('audit-results',{recursive:true});
try {
 for(const touch of [false,true]){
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
  await page.waitForFunction(()=>__audit.audio.active&&__audit.audio.fixed.ready('powder')&&__audit.audio.fixed.ready('powder-blast')&&window.__audit.audio.fixed.ready('powder-fuse'));
  for(const [team,z,angle] of [['blue',-8.55,0],['red',-3.45,Math.PI]]){
   await press('#team-'+team); await press('#add-powder');
   await page.evaluate(({z,angle})=>{const x=-4.4;__audit.place({x,y:__audit.lab.groundHeight(x,z),z},angle);},{z,angle});
  }
  await press('#mode-camera');
  const proof=await page.evaluate(async()=>{
   const a=window.__audit,m=a.match(),hits=[],mix=[],fuses=[],frames={};
   const photo=(label,p)=>{
    const view=a.view,cam=view.camera.position.clone(),target=view.controls.target.clone();
    view.camera.position.set(p.x+.41,p.y+.59,p.z+1.50);view.controls.target.set(p.x,p.y+.095,p.z);
    view.controls.update();view.render(performance.now());
    frames[label]=view.renderer.domElement.toDataURL();view.camera.position.copy(cam);view.controls.target.copy(target);view.controls.update();
   };
   const pcm=[],ctx=a.audio.ctx,proc=ctx.createScriptProcessor(1024,2,1);
   const zero=ctx.createGain();zero.gain.value=0;
   window.__finalGameMix.connect(proc);proc.connect(zero);zero.connect(ctx.destination);
   proc.onaudioprocess=e=>{
    const f=e.inputBuffer.getChannelData(0),g=e.inputBuffer.getChannelData(1);
    pcm.push({t:e.playbackTime-1024/ctx.sampleRate,data:Float32Array.from(f,(x,i)=>(x+g[i])*.5)});
   };
   const camera=a.view.camera.position.toArray(),target=a.view.controls.target.toArray(),orig=a.audio.powderBlast.bind(a.audio);
   a.audio.listener(a.view.camera.position,a.view.controls.target);
   a.audio.powderBlast=(point,id)=>{const heard=orig(point,id);const voice=heard?a.audio.playing.at(-1):null;
    const spatial=a.audio.spatial(point);
    mix.push({heard,gain:voice?.gain?.gain?.value,bus:voice?.bus,zoom:a.audio.zoomGain,distance:spatial.dist,master:a.audio.master?.gain?.value,at:ctx.currentTime,point});return heard;};
   const origAdvance=m.powder.advance.bind(m.powder);
   m.powder.advance=cb=>origAdvance((i,p,d,damage,impulse)=>{
    const part=a.lab.get('pelvis',i),before=part.body.linvel();cb(i,p,d,damage,impulse);const after=part.body.linvel();
    hits.push({i,damage,impulse,dV:Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z)});
   });
   for(let i=0;i<650;i++){
    a.step();
    if(i%3===0){a.lab.collapse();a.view.sync(a.lab,1,null);}
    const t=m.powder.toys[0];
    if(t?.warned&&[21,12,4].includes(t.fuse-t.age)){
     a.lab.collapse();a.view.sync(a.lab,1,null);
     const group=a.view.powderVisuals.projectiles,cord=group.getObjectByName('flying-powder-cord'),ember=group.getObjectByName('flying-powder-ember');
     if(ember){
      const o=a.view.camera.matrixWorld.clone();ember.getMatrixAt(0,o);
      const q=a.view.camera.position.clone().setFromMatrixPosition(o);
      const local=q.clone().set(q.x-t.current.p.x,q.y-t.current.p.y,q.z-t.current.p.z);
      fuses.push({remaining:t.fuse-t.age,cords:cord.count,embers:ember.count,reach:local.length()});
     }else{
      const o=group.children[0]?.children.at(-1);
      if(o)fuses.push({remaining:t.fuse-t.age,type:o.type,scale:o.scale.toArray(),visibility:o.visible});
     }
     if(!frames['fuse-'+(t.fuse-t.age)])photo('fuse-'+(t.fuse-t.age),t.current.p);

    }
    if(i%12===11)await new Promise(r=>setTimeout(r,36));
   }
   await new Promise(r=>setTimeout(r,350));
   const first=mix.find(e=>e.heard)?.at;
   const data=first===undefined?[]:pcm.flatMap(c=>Array.from(c.data).filter((_,i)=>{const t=c.t+i/ctx.sampleRate;return t>=first-.21&&t<first+.68;}));
   window.__finalGameMix.disconnect(proc);proc.disconnect();zero.disconnect();
   return {camera,target,hits,mix,fuses,frames,wave:{sampleRate:ctx.sampleRate,data},shots:[...m.powder.units.values()].map(s=>s.shots),repairs:a.lab.integrityRepairs,health:m.health};
  });
  const {frames,wave,...parsed}=proof;
  const name=(touch?'touch':'desktop')+(baseline?'-old':'-new');
  for(const [key,img] of Object.entries(frames))await writeFile('audit-results/powder-'+key+'-'+name+'.png',Buffer.from(img.split(',')[1],'base64'));
  const pcm=Buffer.alloc(44+2*wave.data.length);
  pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);
  pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(wave.sampleRate,24);pcm.writeUInt32LE(wave.sampleRate*2,28);
  pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(2*wave.data.length,40);
  for(const [i,n] of wave.data.entries())pcm.writeInt16LE(Math.round(32767*Math.min(1,Math.max(-1,n))),44+2*i);
  if(wave.data.length)await writeFile('audit-results/powder-default-playtest-'+name+'.wav',pcm);
  const peak=wave.data.reduce((x,y)=>Math.max(x,Math.abs(y)),0);
  console.log('POWDER_DEFAULT_MIX',JSON.stringify({touch,...parsed,peak,seconds:wave.data.length/wave.sampleRate}));
  assert.ok(proof.mix.length>0&&proof.hits.length>0);
  assert.equal(proof.repairs,0);
  if(!baseline){
   assert.ok(proof.mix.every(e=>e.heard&&e.bus==='burst'&&e.gain>.35));
   assert.ok(proof.hits.some(e=>e.damage>23&&e.dV>1.10));
   assert.ok(proof.fuses.some(a=>a.remaining===21&&a.embers>0)&&proof.fuses.some(a=>a.remaining===4&&a.cords<=2));
   assert.ok(wave.data.length>16000&&peak>.015&&peak<.85);
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
