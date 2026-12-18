import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const baseline=process.env.BASELINE_AUDIT_URL;
const urls=[baseline,process.env.AUDIT_URL||'http://127.0.0.1:40425'].filter(Boolean).map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],reference=new Map();
try{
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:true,shadows:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__audit={view,lab,clock,step,metrics,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  assert.match(await page.locator('#fight-status').textContent(),/Add the opposing team/);
  const xgoals=[-1.10,1.10],z=-6;
  for(const [i,x] of xgoals.entries()){
   await action(i?'team-blue':'team-red');
   await action('add-dummy');
   await page.evaluate(({x,z,i})=>{
    const {view,lab}=window.__audit;
    // Use the ordinary catalog's exact point validation, without cursor
    // pixel quantization changing positions across candidate builds.
    view.events.place({x,y:lab.groundHeight(x,z),z},i?Math.PI/2:-Math.PI/2);
   },{x,z,i});
   const status=await page.locator('#placement-status').textContent();
   assert.equal(await page.evaluate(()=>window.__audit.lab.dummyCount),i+1,JSON.stringify({touch,i,status}));
  }
  const proof=await page.evaluate(z=>{
   const {lab,step,metrics,match}=window.__audit,m=match();
   // An authored late-round fixture. Both fighters enter wounded; the
   // actual fused prop, its coverage and both real KOs are solved normally.
   const y=lab.groundHeight(0,z),toy=m.powder.launch(31,{x:0,y:y+.30,z},{x:0,y:0,z:0},true);
   if(!toy)throw Error('missing real physical jar');
   let first=null,last=null,priorPhysicalHits=0;
   for(let i=1;i<=95;i++){
    if(i===56){
     if(m.living!==2)throw Error('fixture must still have both fighters before blast');
     for(const f of m.fighters)f.hp=30;
     priorPhysicalHits=m.physicalHits;
    }
    step();
    if(m.living<2&&first===null)first=i;
    if(m.living===0){last=i;break;}
   }
   metrics(); // ordinary HUD update; no direct text writes from the fixture.
   return {first,last,finished:m.finished,winner:m.winner,team:m.winningTeam,hp:m.health,lastZone:m.lastZone,eliminations:m.eliminations,
    powderHits:m.powderHits,blastTickHits:m.physicalHits-priorPhysicalHits,dead:lab.limpUnits.size,repairs:lab.integrityRepairs,retainedJar:m.powder.toys.includes(toy),
    status:document.querySelector('#fight-status').textContent};
  },z);
  console.log('TIMBER_WIPE_HUD',JSON.stringify({touch,version,...proof}));
  assert.deepEqual([proof.first,proof.last,proof.finished,proof.winner,proof.team,proof.eliminations,proof.dead,proof.retainedJar,proof.repairs],[56,56,true,null,null,2,2,false,0]);
  assert.deepEqual(proof.hp,[0,0]);assert.ok(proof.powderHits>=1&&proof.blastTickHits>=1);assert.equal(proof.lastZone,'Powder blast');
  assert.equal(proof.status,baseline&&version===0?'Add the opposing team · 2 KO':'No survivors · 2 KO');
  // Keep the terminal match receipt exact. A near-simultaneous incidental
  // floor hit can vary in a live rollout and is not part of this HUD fix.
  const {status:ignored,powderHits,blastTickHits,...physical}=proof;
  if(baseline){
   if(version===0)reference.set(touch,physical);else assert.deepEqual(physical,reference.get(touch),'the label cannot change the real match outcome');
  }
  assert.equal(await page.locator('#frame-fighters').isDisabled(),true);
  await action('reset');
  const reset=await page.evaluate(()=>({ko:window.__audit.match().eliminations,bodies:window.__audit.lab.dummyCount,status:document.querySelector('#fight-status').textContent}));
  assert.deepEqual(reset,{ko:0,bodies:0,status:'Add the opposing team · 0 KO'});
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
