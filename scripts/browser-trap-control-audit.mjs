import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4667');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const runs=[];
  for(const method of [touch?'button-tap':'button-click',touch?'log-tap':'log-click',...touch?[]:['keyboard']]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50'})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,grab,audio}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const button=page.getByRole('button',{name:'Release log trap',includeHidden:true});
  assert.equal(await button.isVisible(),false,'Grid has no trap');
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  await action('#audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-props')&&window.__audit.audio.fixed.ready('contact-details'));
  await page.locator('#arena').selectOption('timber');
  assert.equal(await button.isVisible(),true);assert.equal(await button.isEnabled(),true);
  if(touch)assert.ok(await button.evaluate(b=>b.getBoundingClientRect().height>=44));
  await action('#spawn-crate');assert.equal(await button.isDisabled(),true,'no trap while placing');
  await action('#place-cancel');assert.equal(await button.isEnabled(),true);
   await action('#reset');
   assert.equal(await button.isEnabled(),true);
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pick=await page.evaluate(()=>{
    const {view,lab,clock,step,audio}=window.__audit;
    for(let i=0;i<120;i++){step();view.timberFX.update(1/60);}
    const logs=lab.props.filter(p=>p.def.name==='Log');
    if(logs.length!==5||lab.destruction.logsReleased||lab.destruction.bindings.length!==5)throw Error('wrong bound fixture');
    const c=logs.reduce((s,p)=>s.add(p.body.translation()),view.camera.position.clone().set(0,0,0)).multiplyScalar(1/logs.length);
    view.controls.target.copy(c);view.camera.position.copy(c).add(view.camera.position.clone().set(3,3,7));view.controls.update();view.camera.updateMatrixWorld(true);
    lab.collapse();view.sync(lab,1,null);audio.listener(view.camera.position,view.controls.target);
    if(!window.__trapCues){
     const prop=audio.prop.bind(audio);audio.prop=(kind,...args)=>{const heard=prop(kind,...args);if(kind==='rope')window.__trapCues.push({kind,heard});return heard;};
    }
    window.__trapCues=[];
    const r=view.renderer.domElement.getBoundingClientRect();
    for(const f of logs){
     const p=f.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(v.x+1)*r.width/2),cy=Math.round(r.top+(1-v.y)*r.height/2);
     for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){
      const x=cx+dx,y=cy+dy;
      if(x>=r.left+5&&x<=r.right-5&&y>=r.top+5&&y<=r.bottom-5&&view.pick(x,y)?.part===f)return {x,y};
     }
    }
    return null;
   });
   assert.ok(pick);
   if(method.startsWith('button'))await action('#release-log-trap');
   else if(method==='keyboard'){await button.focus();await page.keyboard.press('Enter');}
   else if(touch)await page.touchscreen.tap(pick.x,pick.y);
   else await page.mouse.click(pick.x,pick.y);
   assert.equal(await button.isDisabled(),true);
   assert.match(await page.locator('#log-trap-status').textContent(),/Released.*rearm/);
   const report=await page.evaluate(()=>{
    const {view,lab,step,grab}=window.__audit;
    const before={released:lab.destruction.logsReleased,bindings:lab.destruction.bindings.length,held:!!grab.part,cues:window.__trapCues.slice()};
    document.querySelector('#release-log-trap').click(); // disabled activation cannot emit a second rope cue
    const frames=[],effects=[],emit=view.timberImpact.bind(view);
    view.timberImpact=e=>{if(e.kind==='blast')effects.push({tick:lab.simulationTick,point:e.point,strength:e.strength});return emit(e);};
    try{
     for(let i=0;i<260;i++){step();if(i%10===0)frames.push(JSON.stringify(lab.props.filter(p=>p.def.name==='Log').map(p=>[p.current,p.body.linvel()])));}
    }finally{view.timberImpact=emit;}
    return {before,cues:window.__trapCues,frames,effects,repairs:lab.integrityRepairs};
   });
   assert.deepEqual(report.before,{released:true,bindings:0,held:false,cues:[{kind:'rope',heard:true}]},method);
   assert.deepEqual(report.cues,report.before.cues);
   assert.ok(report.effects.length>0&&report.repairs===0,'real simulated log blast, not a UI effect');
   console.log('TRAP_CONTROL_BROWSER',JSON.stringify({touch,method,...report,frames:undefined}));
   runs.push(report);
  await action('#reset');assert.equal(await button.isEnabled(),true);assert.equal(await page.locator('#log-trap-status').textContent(),'');
  await page.locator('#arena').selectOption('grid');assert.equal(await button.isVisible(),false);
  await page.locator('#arena').selectOption('timber');assert.equal(await button.isEnabled(),true);
  await page.close();
  }
  // Compare exact motion through the first two contacts; later chaotic
  // rebounds need not be bit-for-bit between fresh browser instances.
  for(const r of runs){
   assert.ok(r.effects.length>=2&&r.effects.length<=4);
   assert.deepEqual(r.effects.slice(0,2),runs[0].effects.slice(0,2));
   assert.deepEqual(r.frames.slice(0,21),runs[0].frames.slice(0,21));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
