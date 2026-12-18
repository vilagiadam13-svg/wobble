import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:38229'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [release,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>{
    localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:false}));
    localStorage.setItem('wobble.sound.volume.v1','66');localStorage.setItem('wobble.sound.ambience.v1','25');
    const start=AudioBufferSourceNode.prototype.start;
    window.__started=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      window.__started.push({buffer:this.buffer,loop:this.loop,offset:args[1],duration:args[2]});return start.apply(this,args);
    };
   });
   await page.route('**/src/ragdoll-main.ts*',async request=>{
    const response=await request.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.loops.size===3);
   const report=await page.evaluate(async()=>{
    const {audio,lab,clock}=window.__audit;
    if(lab.dummyCount!==0)throw Error('expected an empty Timber arena');
    clock.advance=()=>0;clock.setPaused(true);
    const {creekCenter}=await import('/src/timber-terrain.ts');
    const want=audio.listener.bind(audio);audio.listener=()=>{};
    const update=audio.updateMap.bind(audio);audio.updateMap=()=>{};
    const start=audio.play.bind(audio),events=[];
    audio.play=(kind,...args)=>{const heard=start(kind,...args);events.push({kind,heard});return heard;};
    const ctx=audio.ctx;
    function place(camera,focus){want(camera,focus);update();}
    const pause=ms=>new Promise(r=>setTimeout(r,ms));
    const measure=async node=>{
     const split=ctx.createChannelSplitter(2),silent=ctx.createGain(),meters=[ctx.createAnalyser(),ctx.createAnalyser()];
     node.connect(split);silent.gain.value=0;silent.connect(ctx.destination);
     meters.forEach((meter,i)=>{meter.fftSize=2048;split.connect(meter,i);meter.connect(silent);});
     const data=new Float32Array(2048),total=[0,0];
     await pause(950);
     for(let n=0;n<8;n++){
      meters.forEach((meter,i)=>{meter.getFloatTimeDomainData(data);total[i]+=data.reduce((s,x)=>s+x*x,0)/data.length;});
      await pause(47);
     }
     node.disconnect(split);split.disconnect();meters.forEach(m=>m.disconnect());silent.disconnect();
     return total.map(x=>Math.sqrt(x/8));
    };
    const stream=audio.loops.get('stream'),fall=audio.loops.get('fallwater');
    const z=creekCenter(2.5),nearCam={x:2.5,y:2.4,z:z-1.6};
    place(nearCam,{x:2.5,y:.1,z});
    const near=await measure(stream.position??stream.pan??stream.filter),sourceNear=audio.creekStation;
    place({x:2.75,y:2.4,z:z-1.6},{x:2.75,y:.1,z});const sourceShift=audio.creekStation;
    place({x:2.5,y:5.5,z:z-9},{x:2.5,y:2,z:z-12});
    const distant=await measure(stream.position??stream.pan??stream.filter);
    place({x:2.5,y:5.1,z:z-18},{x:2.5,y:0,z:z-20});
    const far=await measure(stream.position??stream.pan??stream.filter);
    const waterfallZ=creekCenter(-19.1),sideCam={x:-15.95,y:2.0,z:waterfallZ};
    place(sideCam,{x:sideCam.x,y:sideCam.y,z:sideCam.z-4});
    const facingNorth=await measure(fall.position??fall.pan??fall.filter);
    place(sideCam,{x:sideCam.x,y:sideCam.y,z:sideCam.z+4});
    const facingSouth=await measure(fall.position??fall.pan??fall.filter);
    // Exercise every possible ambient dispatch without waiting minutes.
    for(let i=0;i<16;i++){
     want({x:0,y:3,z:4},{x:0,y:1,z:0});audio.nextBird=ctx.currentTime-.01;update();
    }
    const names=new Map([...audio.fixed.decoded].map(([name,buffer])=>[buffer,name]));
    const starts=window.__started.map(({buffer,loop,offset})=>({bank:names.get(buffer)??'unknown',loop,offset}));
    return {near,distant,far,facingNorth,facingSouth,events,starts,sourceNear,sourceShift,
     panner:stream.position?.panningModel??'stereo',oldWindLoaded:audio.fixed.ready('wind'),birdBankLoaded:audio.fixed.ready('birds'),
     streamGain:stream.gain.gain.value,actors:lab.dummyCount,repairs:lab.integrityRepairs};
   });
   console.log('TIMBER_AMBIENCE_BROWSER',JSON.stringify({touch,release,...report}));
   assert.equal(report.actors,0);assert.equal(report.repairs,0);
   if(release){
    assert.deepEqual(report.events,[]);
    assert.deepEqual(report.starts.map(r=>r.bank).sort(),['stream','timber-wind-clean','waterfall']);
    assert.ok(report.starts.every(r=>r.loop));
    assert.equal(report.starts.find(s=>s.bank==='stream').offset,.07);
    assert.ok(!report.oldWindLoaded&&!report.birdBankLoaded);
    assert.equal(report.panner,'HRTF');
    assert.ok(Math.abs(report.sourceShift.x-report.sourceNear.x)>.04&&Math.abs(report.sourceShift.x-report.sourceNear.x)<.45);
    const energy=channels=>Math.hypot(...channels);
    assert.ok(energy(report.near)>1.8*energy(pair[0].near),'running creek materially louder at the bank');
    assert.ok(energy(report.near)>3*energy(report.distant)&&energy(report.far)<energy(report.near)*.05);
    assert.ok(report.facingNorth[0]>report.facingNorth[1]&&report.facingSouth[1]>report.facingSouth[0],'turning reverses the fixed waterfall in stereo');
   }else{
    assert.ok(report.events.some(e=>e.kind==='bird'&&e.heard),'the old empty arena schedules calls');
   }
   await page.close();
   pair.push(report);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
