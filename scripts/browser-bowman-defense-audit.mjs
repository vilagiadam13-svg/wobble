import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4929');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const [touch,arena] of [[false,'grid'],[true,'grid'],[false,'timber'],[true,'timber']]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:'1640531537','render-quality':'50',ffa:true})),arena);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,place}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.locator('#ffa').check();await page.locator('#physical-damage').check();
  for(const [count,team,z,angle,kind] of [[1,'red',0,0,'bowman'],[2,'blue',1.30,Math.PI,'dummy']]){
   await press('team-'+team);await press('add-'+kind);
   await page.evaluate(({arena,z,angle})=>{
    const a=window.__audit,x=arena==='timber'?-4.4:0,depth=z+(arena==='timber'?-8:0);
    a.place({x,y:a.lab.groundHeight(x,depth),z:depth},angle);
   },{arena,z,angle});
   await page.waitForFunction(count=>window.__audit.lab.dummyCount===count,count,{timeout:5000});
  }
  const proof=await page.evaluate(()=>{
   const {lab,step,view,match}=window.__audit,m=match(),poses=new Set();
   let landed=null;
   for(let i=0;i<320;i++){
    const before=m.bowDefenseHits;step();view.sync(lab,1,null);poses.add(m.fighters[0].action);
    if(m.bowDefenseHits>before&&!landed){
     const effect=m.frameImpacts.find(x=>x.sound==='body'&&x.victim===1);
     landed={tick:lab.simulationTick,damage:effect?.power,held:m.bows.hasBow(0),bowVisible:view.bowmen.units.get(0)?.weapon.visible,shots:m.bows.units.get(0)?.shots};
    }
    if(landed&&m.fighters[0].action==='recover')break;
   }
   return {attempts:m.bowDefenseAttempts,hits:m.bowDefenseHits,landed,poses:[...poses],repairs:lab.integrityRepairs};
  });
  console.log('BOWMAN_DEFENSE_BROWSER',JSON.stringify({touch,arena,...proof}));
  assert.ok(proof.landed?.held&&proof.landed?.bowVisible&&proof.landed?.shots===0&&proof.landed.damage>0&&proof.landed.damage<=8,JSON.stringify(proof));
  assert.ok(proof.poses.includes('windup')&&proof.poses.includes('strike')&&proof.poses.includes('recover'));
  assert.equal(proof.repairs,0);assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
