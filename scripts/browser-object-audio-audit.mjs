import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1150,height:850}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const r=await route.fetch(),source=await r.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response:r,body:source.replace('function controls()','window.__soundWorld={lab,clock,view,audio,objectAudio,step,match:()=>match,armor:()=>footmanArmor(lab)};function controls()')});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','timber');await page.selectOption('#render-quality','50');
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__soundWorld?.audio.active&&window.__soundWorld.audio.loops.size>=3&&window.__soundWorld.audio.fixed.ready('timber-contacts')&&window.__soundWorld.audio.fixed.ready('log-blast'));
 const logSync=await page.evaluate(async()=>{
  const {fixed}=window.__soundWorld.audio,rate=48000;
  return Promise.all(['log-05','log-07','log-08'].map(async id=>{
   const clip=fixed.take(id);
   if(!clip)throw Error('missing decoded log take '+id);
   const context=new OfflineAudioContext(1,Math.ceil(rate*(clip.duration+.005)),rate),source=context.createBufferSource();
   source.buffer=clip.buffer;source.connect(context.destination);source.start(0,clip.start,clip.duration);
   const rendered=(await context.startRendering()).getChannelData(0);
   let peak=0;for(let i=1;i<rendered.length;i++)if(Math.abs(rendered[i])>Math.abs(rendered[peak]))peak=i;
   const edge=Math.max(Math.abs(rendered[0]),Math.abs(rendered[Math.floor(rate*clip.duration)-1]));
   return {id,peakMs:1000*peak/rate,edge,peak:Math.abs(rendered[peak])};
  }));
 });
 for(const {peakMs,edge,peak} of logSync)assert.ok(peakMs>5&&peakMs<42&&edge<.02&&peak>.35,JSON.stringify(logSync));
 console.log('NATIVE_LOG_STRIKE_SYNC',JSON.stringify(logSync));
 await page.evaluate(()=>{
  const a=window.__soundWorld.audio, get=a.option.bind(a),play=a.play.bind(a);
  window.__played=[];
  let last=null;
  a.option=(cue,who)=>{const r=get(cue,who);if(r)last=r.take;return r;};
  a.play=(cue,...args)=>{last=null;const ok=play(cue,...args);if(ok&&last)window.__played.push({cue,id:last.id,bank:last.bank});return ok;};
 });
 const overview=await page.evaluate(()=>{
  const a=window.__soundWorld,{audio,view}=a;
  view.resetCamera();audio.listener(view.camera.position,view.controls.target);audio.updateMap();
  const near=view.controls.target.clone();near.y+=1;
  const previous=audio.playing.length,audible=audio.play('hurt',.85,3,near);
  return {audible,m:audio.playing.at(-1)?.gain.gain.value,before:previous,after:audio.playing.length};
 });
 assert.ok(overview.audible&&overview.after>overview.before&&overview.m>.18,JSON.stringify(overview));
 // The action listener follows the viewed play area in wide shots, so
 // use an explicitly inland camera for a real far-water assertion.
 await page.evaluate(()=>{
  const {audio,view}=window.__soundWorld;
  view.camera.position.set(0,4,-9);view.controls.target.set(0,1,-7);view.controls.update();
  audio.listener(view.camera.position,view.controls.target);audio.updateMap();
 });
 await page.waitForTimeout(700);
 const far=await page.evaluate(()=>{
  const a=window.__soundWorld.audio;return {wind:a.loops.get('wind').gain.gain.value,river:a.loops.get('stream').gain.gain.value};
 });
 assert.ok(far.wind<.16&&far.river<.004,JSON.stringify(far));
 const identity=await page.evaluate(()=>{
  const a=window.__soundWorld.audio,{buffer,loopEnd}=a.loops.get('fallwater').body;
  return {unique:buffer!==a.loops.get('stream').body.buffer,channels:buffer.numberOfChannels,duration:buffer.duration,loopEnd};
 });
 assert.ok(identity.unique&&identity.channels===2&&Math.abs(identity.duration-14.4)<.04&&Math.abs(identity.loopEnd-14.4)<.04,JSON.stringify(identity));
 await page.evaluate(async()=>{
  const {audio,view}=window.__soundWorld,{creekCenter}=await import('/src/timber-terrain.ts');const z=creekCenter(-19.1);
  view.camera.position.set(-18.65,1.3,z);view.controls.target.set(-18.0,1.1,z-1);view.controls.update();
  audio.listener(view.camera.position,view.controls.target);audio.updateMap();
 });
 await page.waitForTimeout(850);
 const fallsNear=await page.evaluate(()=>window.__soundWorld.audio.loops.get('fallwater').gain.gain.value);
 assert.ok(fallsNear>.10,JSON.stringify(fallsNear));
 await page.evaluate(async()=>{
  const {audio,view}=window.__soundWorld,{creekCenter}=await import('/src/timber-terrain.ts');const z=creekCenter(-2);
  view.camera.position.set(-2,1.8,z);view.controls.target.set(-2,.4,z-3);view.controls.update();
  audio.listener(view.camera.position,view.controls.target);audio.updateMap();
 });
 await page.waitForTimeout(950);
 const close=await page.evaluate(()=>window.__soundWorld.audio.loops.get('stream').gain.gain.value);
 assert.ok(close>.12&&close>far.river*22,JSON.stringify({far,close}));
 const fallsAway=await page.evaluate(()=>window.__soundWorld.audio.loops.get('fallwater').gain.gain.value);
 assert.ok(fallsAway<.006,JSON.stringify({fallsNear,fallsAway}));
 await page.locator('#audio-ambience').evaluate(x=>{x.value='0';x.dispatchEvent(new Event('input',{bubbles:true}));});
 // The gain is ramped in AudioContext time rather than JS wall time.
 // Preserve the same near-zero tolerance and wait for the real ramp.
 await page.waitForFunction(()=>[...window.__soundWorld.audio.loops.values()].every(r=>r.gain.gain.value<.004),undefined,{timeout:5000});
 await page.locator('#audio-ambience').evaluate(x=>{x.value='25';x.dispatchEvent(new Event('input',{bubbles:true}));});
 // Physical props, bench gear and log effects use the same production
 // step on an actual map, with HP-specific scoring explicitly disabled.
 await page.locator('#physical-damage').uncheck();
 const result=await page.evaluate(async()=>{
  const {lab,clock,step,view,audio}=window.__soundWorld;
  clock.setPaused(true);
  view.camera.position.set(1,5,7);view.controls.target.set(1,1,1);view.controls.update();audio.listener(view.camera.position,view.controls.target);
  const logs=lab.props.filter(p=>p.def.name==='Log'),marked=logs.find(p=>lab.destruction.isImpactLog(p));
  if(!marked||!view.events.releaseTrap())throw new Error('ordinary catalog trap must release');
  clock.setPaused(true);
  marked.body.setGravityScale(0,true);marked.body.setTranslation({x:-10,y:15,z:-3},true);
  const at=(x,z,h)=>({x,y:lab.groundHeight(x,z)+h,z});
  const rock=lab.spawnProp('block',at(0,-1,1.7)),crate=lab.spawnProp('crate',at(1.7,-1,1.7)),barrel=lab.spawnProp('barrel',at(3.2,-1,1.8));
  for(const p of [rock,crate,barrel])p.body.setLinvel({x:0,y:-1.6,z:0},true);
  const ordinary=logs.find(p=>p!==marked);ordinary.body.setTranslation(at(-2,-1,1.0),true);ordinary.body.setLinvel({x:0,y:-2.2,z:0},true);
  async function simulate(n){for(let i=0;i<n;i++){step();if(i%10===9)await new Promise(r=>setTimeout(r,36));}}
  await simulate(75);
  ordinary.body.setLinvel({x:0,y:0,z:3.7},true);ordinary.body.setAngvel({x:8.1,y:0,z:0},true);
  await simulate(46);
  marked.body.setTranslation(at(-2.2,1.9,3.8),true);marked.body.setGravityScale(1,true);marked.body.setLinvel({x:0,y:-15,z:0},true);
  await simulate(90);
  return {cues:[...new Set(window.__played.map(x=>x.cue))],takes:window.__played,actualBlasts:lab.destruction.blastCount,active:audio.active,damage:document.getElementById('physical-damage').checked};
 });
 assert.equal(result.damage,false);
 assert.ok(result.active&&result.actualBlasts>0);
 for(const cue of ['rope','rock','log','log-blast'])assert.ok(result.takes.some(x=>x.cue===cue&&x.id.startsWith(cue+'-')),JSON.stringify(result));
 assert.ok(result.takes.some(x=>x.cue==='logroll'||x.cue==='logslide'),JSON.stringify(result));
 assert.ok(result.takes.some(x=>x.cue==='crate'||x.cue==='cratebreak'),'crate should actually sound: '+JSON.stringify(result));
 assert.ok(result.takes.some(x=>x.cue==='barrel'||x.cue==='barrelbreak'||x.cue==='barrelroll'),'barrel should actually sound: '+JSON.stringify(result));
 const blast=result.takes.find(x=>x.cue==='log-blast');assert.equal(blast.bank,'log-blast');
 const splash=await page.evaluate(async()=>{
  const {lab,clock,step,view,audio}=window.__soundWorld,{creekCenter}=await import('/src/timber-terrain.ts');
  clock.setPaused(true);
  const x=-4,z=creekCenter(x);
  view.camera.position.set(x,5,z+5);view.controls.target.set(x,0,z);view.controls.update();audio.listener(view.camera.position,view.controls.target);
  const before=window.__played.length;
  const rock=lab.spawnProp('block',{x,y:1.55,z});if(!rock)throw new Error('test stone placement failed');
  rock.body.setLinvel({x:0,y:-2.5,z:0},true);
  for(let i=0;i<60;i++){step();if(i%10===9)await new Promise(r=>setTimeout(r,25));}
  return window.__played.slice(before).filter(x=>x.cue==='footstep-water');
 });
 assert.equal(splash.length,1,JSON.stringify(splash));
 assert.ok(splash[0].id.startsWith('footstep-water-'),JSON.stringify(splash));
 const timberParts=await page.evaluate(async()=>{
  const {lab,clock,step,view,audio}=window.__soundWorld,{TIMBER}=await import('/src/arena-layout.ts');
  clock.setPaused(true);audio.setAmbience(0);
  const hits=[];
  for(const name of ['main-gate','waterwheel']){
   const {p}=TIMBER.blocks.find(b=>b.tag===name);
   view.camera.position.set(p.x+1.5,p.y+3,p.z+5);view.controls.target.set(p.x,p.y,p.z);view.controls.update();audio.listener(view.camera.position,view.controls.target);
   for(let pass=0;pass<20;pass++){
    const before=window.__played.length;
    // Drop onto the exposed upper rim, clear of the neighboring rock and axle.
    const from=name==='waterwheel'?{x:p.x+.30,y:p.y+1.6,z:p.z}:{x:p.x+.025*pass,y:p.y+.30,z:p.z+1.1};
    const stone=lab.spawnCustomProp('Test Stone','box',{x:.16,y:.16,z:.16},8,0x82919b,from,{x:0,y:0,z:0,w:1});
    if(!stone)throw new Error('test stone placement failed');
    stone.body.setGravityScale(0,true);stone.body.setLinvel(name==='waterwheel'?{x:0,y:-6,z:0}:{x:0,y:0,z:-6},true);
    for(let i=0;i<20;i++){step();if(i===9)await new Promise(r=>setTimeout(r,46));}
    hits.push(...window.__played.slice(before).filter(x=>x.cue==='gate'||x.cue==='wheel'));
    lab.removeProp(stone);
    const cue=name==='waterwheel'?'wheel':'gate';
    if(hits.some(e=>e.cue===cue&&e.bank==='timber-contacts'))break;
    await new Promise(r=>setTimeout(r,100));
   }
  }
  return hits;
 });
 for(const cue of ['gate','wheel'])assert.ok(timberParts.some(x=>x.cue===cue&&x.bank==='timber-contacts'),JSON.stringify(timberParts));
 const newWater=await page.evaluate(async()=>{
  const {lab,clock,step,view,audio,match}=window.__soundWorld;
  clock.advance=()=>0;clock.setPaused(true);
  view.camera.position.set(-4,3.8,20);view.controls.target.set(-4,0,15.7);view.controls.update();
  audio.listener(view.camera.position,view.controls.target);
  const m=match(),unit=lab.addDummyAt({x:-3,y:0,z:9},0,42);
  if(!m.bows.equip(unit))throw Error('bow fixture missing');
  const bow=m.bows.drop(unit).part,velocity={x:0,y:-2.5,z:0};
  bow.body.setTranslation({x:-4,y:1.42,z:15.7},true);bow.body.setLinvel(velocity,true);
  const toy=m.powder.launch(unit,{x:-3,y:1.42,z:15.7},velocity);
  const bridge=m.powder.launch(-1,{x:-10,y:1.42,z:15},velocity);
  const handles=new Map([[bow.body.handle,'bow'],[toy.body.handle,'toy'],[bridge.body.handle,'bridge']]);
  const answers=[];
  const old=audio.prop.bind(audio);audio.prop=(cue,point,strength,id,material)=>{
   const played=old(cue,point,strength,id,material);
   if(played&&cue==='footstep-water'&&handles.has(id))answers.push(handles.get(id));
   return played;
  };
  for(let i=0;i<80;i++){step();if(i%10===9)await new Promise(r=>setTimeout(r,45));}
  return answers.sort();
 });
 assert.deepEqual(newWater,['bow','toy']);
 // Drop the same stone onto the same map's ground and a real elevated
 // deck, then inspect the filter actually used for each decoded one-shot.
 const tones=await page.evaluate(async()=>{
  const {lab,clock,step,view,audio}=window.__soundWorld;
  clock.advance=()=>0;clock.setPaused(true);
  const hits=[],oldProp=audio.prop.bind(audio),oldFilter=audio.ctx.createBiquadFilter.bind(audio.ctx);
  let filters=[],expected=null,observed=null;
  audio.ctx.createBiquadFilter=()=>{const f=oldFilter();filters.push(f);return f;};
  audio.prop=(cue,point,strength,id,surface)=>{
   if(cue!=='rock'||id!==expected)return oldProp(cue,point,strength,id,surface);
   filters=[];
   const ok=oldProp(cue,point,strength,id,surface);
   if(ok){const clip=window.__played.at(-1);observed={surface,filter:filters[0]?.frequency.value??null,bank:clip?.bank,cue:clip?.cue};}
   return ok;
  };
  try{
   for(const at of [{x:-4,z:5},{x:2.5,z:15}]){
    const y=lab.supportHeight(at.x,at.z,3),p={x:at.x,y:y+1.05,z:at.z};
    view.camera.position.set(p.x+.75,p.y+1.2,p.z+2.35);
    view.controls.target.set(p.x,p.y-.5,p.z);view.controls.update();
    audio.listener(view.camera.position,view.controls.target);
    const stone=lab.spawnCustomProp('Test Stone','box',{x:.16,y:.16,z:.16},8,0x82919b,p,{x:0,y:0,z:0,w:1});
    if(!stone)throw Error('material impact fixture could not spawn');
    expected=stone.body.handle;observed=null;stone.body.setLinvel({x:0,y:-4,z:0},true);
    for(let i=0;i<36&&!observed;i++){step();if(i===7)await new Promise(r=>setTimeout(r,90));}
    hits.push(observed);lab.removeProp(stone);
    await new Promise(r=>setTimeout(r,110));
   }
  }finally{audio.ctx.createBiquadFilter=oldFilter;audio.prop=oldProp;}
  return hits;
 });
 assert.deepEqual(tones.map(x=>x?.surface),['earth','wood'],JSON.stringify(tones));
 assert.deepEqual(tones.map(x=>x?.filter),[3650,7200],JSON.stringify(tones));
 assert.ok(tones.every(x=>x.cue==='rock'&&['impacts','contact-props'].includes(x.bank)),JSON.stringify(tones));
 const errorsFound=[...errors];
 assert.deepEqual(errorsFound,[]);
 console.log('FIGHTER_FIRST_OBJECT_AUDIO_OK',JSON.stringify({overview,far,close,waterfall:{...identity,near:fallsNear,away:fallsAway},timberParts,newWater,tones,cues:result.cues,blast,splash,actualBlasts:result.actualBlasts}));
} finally {await browser.close();}
