import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],count=Number(process.env.AUDIT_CROWD_SIZE??16);
assert.ok(count===16||count===20);
const selector=count===20?'#performance-trial':'#crowd-trial';
try{
 for(const [arena,touch] of [['grid',false],['timber',true]]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1280,height:850},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__crowdTrial={view,lab,clock,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await page.locator('#crowd-trial').isVisible(),false);
  assert.equal(await page.locator('#performance-trial').isVisible(),false);
  assert.equal(await page.locator('#quick-battle').isVisible(),true);
  assert.equal(await page.locator('#add-ram').count(),0,'retired fighter has no public tile');
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena',arena);await page.selectOption('#render-quality','50');
  await page.locator('#advanced').evaluate(el=>el.open=true);await page.locator('#randomize').uncheck();
  await page.locator('#seed').fill('42');await click('#reset');
  await page.locator('#ffa').check();
  const expected=await page.evaluate(async count=>{
   const a=window.__crowdTrial,{planCrowdTrial}=await import('/src/demo-battle.ts');
   const p=planCrowdTrial(a.lab,count)[count===20?16:0],spot=p.point;
   const b=a.lab.spawnProp('crate',{x:spot.x,y:spot.y+.45,z:spot.z});
   window.__crowdTrialBlock=b;
   return {props:a.lab.props.length,quality:document.querySelector('#render-quality').value,arena:a.lab.arena,auto:document.querySelector('#ffa').checked};
  },count);
  await click(selector);
  assert.match(await page.locator('#crowd-trial-note').textContent(),/blocked/i);
  assert.equal(await page.evaluate(()=>window.__crowdTrial.lab.dummyCount),0);
  assert.equal(await page.evaluate(()=>window.__crowdTrial.lab.props.length),expected.props);
  await page.evaluate(()=>window.__crowdTrial.lab.removeProp(window.__crowdTrialBlock));
  await click(selector);
  assert.match(await page.locator('#crowd-trial-note').textContent(),new RegExp('Loaded '+count+' Wobblers'));
  for(const s of ['#crowd-trial','#performance-trial'])assert.equal(await page.locator(s).isDisabled(),true);
  const loaded=await page.evaluate(()=>{
   const {lab,clock,match}=window.__crowdTrial,m=match();
   return {count:lab.dummyCount,teams:m.teamCounts,knights:[...lab.footmanWeapons.values()].filter(w=>!w.ram).length,rams:[...lab.footmanWeapons.values()].filter(w=>w.ram).length,
    archers:m.bows.units.size,powder:m.powder.units.size,thunder:lab.weapons.size,springs:lab.fists.size,paused:clock.paused,props:lab.props.length,quality:document.querySelector('#render-quality').value,
    arena:lab.arena,auto:document.querySelector('#ffa').checked};
  });
  assert.deepEqual(loaded,{...expected,props:expected.props-1,count,teams:{red:count/2,blue:count/2,neutral:0},knights:2,rams:0,archers:2,powder:2,thunder:2,springs:2,paused:true});
  if(count===20&&arena==='timber'){
   const camera=await page.evaluate(()=>{const {view}=window.__crowdTrial;return [...view.camera.position.toArray(),...view.controls.target.toArray()].map(n=>+n.toFixed(5));});
   assert.deepEqual(camera,[13.5,13.2,17.4,0,.8,-1.2]);
  }
  await click('#pause');
  await page.waitForFunction(()=>window.__crowdTrial.clock.ticks>=30&&Number(document.querySelector('#fps').textContent)>0,undefined,{timeout:45000});
  const visible=await page.evaluate(()=>({fps:document.querySelector('#fps').textContent,ticks:window.__crowdTrial.clock.ticks,stepMs:document.querySelector('#physics').textContent}));
  assert.ok(Number(visible.fps)>0&&Number(visible.stepMs)>0);
  const runtime=await page.evaluate(()=>{
   const a=window.__crowdTrial,m=a.match();a.clock.setPaused(true);
   for(let i=0;i<540;i++)a.clock.singleStep(a.step);
   return {hits:m.hits,lobs:[...m.powder.units.values()].reduce((s,w)=>s+w.shots,0),arrows:[...m.bows.units.values()].reduce((s,w)=>s+w.shots,0),repairs:a.lab.integrityRepairs};
  });
  assert.ok(runtime.hits>0&&runtime.repairs===0,JSON.stringify(runtime));
  console.log('CROWD_TRIAL_BROWSER_OK',JSON.stringify({touch,arena,loaded,telemetryActive:true,runtime}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
