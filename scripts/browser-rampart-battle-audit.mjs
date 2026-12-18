import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40458');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1440,height:950}});
  page.on('pageerror',err=>errors.push(String(err)));
  const press=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42',ffa:true,'render-quality':'50','physical-damage':true,'remove-corpses':false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__rampart={view,lab,step,clock,match:()=>match}; '+anchor)});
  });
  const ready=async(path)=>{await page.goto(new URL('/ragdoll.html'+path,origin).href);await page.locator('#loading').waitFor({state:'hidden',timeout:45000});};
  await ready('?prototype=frost');assert.equal(await page.locator('#rampart-battle').isVisible(),false);
  await ready('?debug=1');assert.equal(await page.locator('#rampart-battle').isVisible(),false);
  await ready('?debug=1&prototype=frost');assert.equal(await page.locator('#rampart-battle').isVisible(),true);
  // Same real game fixture twice. Only a native button release differs.
  const receipts=[];
  for(const manualRelease of [false,true]){
   await press('rampart-battle');
   const start=await page.evaluate(()=>{
    const {lab,clock,match}=window.__rampart,m=match();
    return {tick:lab.simulationTick,armed:!lab.destruction.logsReleased,paused:clock.paused,counts:m.teamCounts,
     frost:[...m.bows.units].some(([i,w])=>w.kit==='frost'&&lab.team(i)==='red'),knights:lab.footmanWeapons.size};
   });
   assert.deepEqual(start,{tick:0,armed:true,paused:true,counts:{red:4,blue:4,neutral:0},frost:true,knights:4});
   assert.equal(await page.locator('#rampart-battle').isDisabled(),true);
   await press('pause');
   const before=await page.evaluate(()=>{
    const {lab,step,match}=window.__rampart;
    for(let n=0;n<100;n++)step();
    return {tick:lab.simulationTick,health:match().health,armed:!lab.destruction.logsReleased};
   });
   assert.equal(before.armed,true);
   if(manualRelease){
    assert.equal(await page.locator('#release-log-trap').isEnabled(),true);
    await press('release-log-trap');
    assert.equal(await page.locator('#release-log-trap').isDisabled(),true);
   }
   const result=await page.evaluate(()=>{
    const {lab,view,step,match}=window.__rampart,m=match();
    const logs=lab.props.filter(p=>p.def.name==='Log');
    const origins=logs.map(p=>p.body.translation());
    let firstBlast=null,maxLogTravel=0,peakDrops=0,peakGround=0;
    for(let n=0;n<650;n++){
     step();
     if(!firstBlast&&lab.destruction.blastCount)firstBlast=lab.simulationTick;
     for(const [i,p] of logs.entries())if(p.body.isValid()){
      const q=p.body.translation(),o=origins[i];maxLogTravel=Math.max(maxLogTravel,Math.hypot(q.x-o.x,q.z-o.z));
     }
     peakDrops=Math.max(peakDrops,view.bloodFX?.active??0);peakGround=Math.max(peakGround,view.bloodGround?.active??0);
    }
    view.sync(lab,1,null);view.render(performance.now());
    return {firstBlast,maxLogTravel,peakDrops,peakGround,blasts:lab.destruction.blastCount,rolled:lab.destruction.logsReleased,
     hits:m.hits,frostShots:[...m.bows.units.values()][0]?.shots??0,arrowHits:m.arrowHits,powderHits:m.powderHits,knightShoves:m.knightShoveHits,knightParries:m.knightParries,health:m.health,repairs:lab.integrityRepairs};
   });
   assert.ok(result.hits>3&&result.frostShots>0&&result.repairs===0,JSON.stringify(result));
   assert.equal(result.rolled,manualRelease);
   assert.ok(manualRelease?result.maxLogTravel>2:result.maxLogTravel<.1,JSON.stringify(result));
   console.log('RAMPART_NATIVE',JSON.stringify({touch,manualRelease,before,...result}));
   receipts.push({before,result});
   await press('reset');
   assert.equal(await page.locator('#rampart-battle').isEnabled(),true);
   assert.equal(await page.locator('#release-log-trap').isEnabled(),true);
  }
  assert.deepEqual(receipts[0].before,receipts[1].before);
  assert.notDeepEqual(receipts[0].result.health,receipts[1].result.health,'releasing the real rack changes this battle');
  await page.selectOption('#arena','grid');assert.equal(await page.locator('#rampart-battle').isVisible(),false);
  await page.close();
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
