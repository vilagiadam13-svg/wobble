import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4715');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=s=>touch?page.locator(s).tap():page.locator(s).click();
  await page.addInitScript(()=>{
   localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50'}));
   window.__starts=[];
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(at,offset,duration){
    if(offset!==undefined)window.__starts.push({offset,duration,buffer:this.buffer,tick:window.__audit?.lab.simulationTick});
    return start.apply(this,arguments);
   };
  });
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(await page.locator('#arena').inputValue()!=='timber')await page.selectOption('#arena','timber');
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  await action('#audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-props')&&window.__audit.audio.fixed.ready('log-blast'));
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {view,lab,step,audio}=window.__audit;
   for(let i=0;i<120;i++)step();
   const logs=lab.props.filter(p=>p.def.name==='Log');
   if(logs.length!==5||lab.destruction.logsReleased)throw Error('wrong bound fixture');
   const c=logs.reduce((s,p)=>s.add(p.body.translation()),view.camera.position.clone().set(0,0,0)).multiplyScalar(.2);
   view.controls.target.copy(c);view.camera.position.copy(c).add(view.camera.position.clone().set(3,3,7));view.controls.update();view.camera.updateMatrixWorld(true);
   lab.collapse();view.sync(lab,1,null);audio.listener(view.camera.position,view.controls.target);
   const r=view.renderer.domElement.getBoundingClientRect();
   for(const f of logs){const p=f.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(v.x+1)*r.width/2),cy=Math.round(r.top+(1-v.y)*r.height/2);
    for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){
     const x=cx+dx,y=cy+dy;
     if(x>=r.left+5&&x<=r.right-5&&y>=r.top+5&&y<=r.bottom-5&&view.pick(x,y)?.part===f)return {x,y};
    }}
   return null;
  });
  assert.ok(pick);
  if(touch)await page.touchscreen.tap(pick.x,pick.y);else await page.mouse.click(pick.x,pick.y);
  const proof=await page.evaluate(async()=>{
   const {view,lab,step,audio}=window.__audit;
   if(!lab.destruction.logsReleased)throw Error('native input did not release trap');
   const {recordings}=await import('/src/recorded-audio.ts');
   const buffer=audio.fixed.decoded.get('log-blast'),previous=audio.fixed.decoded.get('contact-props'),r=buffer.sampleRate;
   if(!buffer||!previous||buffer===previous)throw Error('new log bank was not independently decoded');
   const matches=()=>window.__starts.flatMap(s=>s.buffer===buffer&&recordings['log-blast'].some(c=>Math.abs(s.offset-c.start)<1e-5&&Math.abs(s.duration-c.duration)<.001)?[s.tick]:[]);
   const previousMatches=()=>window.__starts.flatMap(s=>s.buffer===previous&&recordings.blast.some(c=>Math.abs(s.offset-c.start)<1e-5&&Math.abs(s.duration-c.duration)<.001)?[s.tick]:[]);
   const samples=buffer.getChannelData(0),profiles=recordings['log-blast'].map(c=>{
    const a=samples.subarray(Math.round(c.start*r),Math.round((c.start+c.duration)*r));
    const rms=(lo,hi)=>Math.sqrt(a.subarray(Math.round(lo*r),Math.round(hi*r)).reduce((sum,x)=>sum+x*x,0)/Math.round((hi-lo)*r));
    let peak=0,at=0;for(let i=0;i<a.length;i++)if(Math.abs(a[i])>peak){peak=Math.abs(a[i]);at=i/r;}
    return {duration:c.duration,peak,at,early:rms(0,.05),tail:rms(.18,c.duration)};
   });
   const quiet=matches(),effects=[],emit=view.timberImpact.bind(view);
   view.timberImpact=e=>{if(e.kind==='blast')effects.push(lab.simulationTick);return emit(e);};
   for(let j=0;j<320;j++){step();if(j%12===11)await new Promise(r=>setTimeout(r,45));}
   return {quiet,effects,decoded:matches(),old:previousMatches(),profiles,repairs:lab.integrityRepairs};
  });
  console.log('REAL_LOG_BLAST_FOLEY',JSON.stringify({touch,...proof}));
  assert.deepEqual(proof.quiet,[]);
  assert.ok(proof.effects.length>=2);
  assert.deepEqual(proof.decoded,proof.effects,'one real decoded blast per qualified physics event; no premature booms');
  assert.deepEqual(proof.old,[],'the distant recorded tail is not layered onto the log');
  for(const p of proof.profiles)assert.ok(p.duration<=.35&&p.peak>.44&&p.at<.045&&p.tail/p.early<.12,JSON.stringify(p));
  assert.equal(proof.repairs,0);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
