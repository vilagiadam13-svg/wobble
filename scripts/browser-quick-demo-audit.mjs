import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1400,height:930}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text();
   assert.ok(source.includes('function controls()'));
   await route.fulfill({response,body:source.replace('function controls()','window.__demoAudit={view,lab,clock,step,match:()=>match}; function controls()')});
  });
  await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const arena=touch?'timber':'grid';
  await page.selectOption('#arena',arena);await page.selectOption('#render-quality','50');
  await page.evaluate(()=>{window.__demoAudit.clock.advance=()=>0;});
  await (touch?page.locator('#team-blue').tap():page.locator('#team-blue').click());
  const demo=page.locator('#quick-battle'),activate=()=>touch?demo.tap():demo.click();
  const preferences=await page.evaluate(()=>localStorage.getItem('wobble.lab.preferences.v1'));
  if(!touch){
   await page.evaluate(()=>{const a=window.__demoAudit;a.blocker=a.lab.spawnProp('crate',{x:0,y:.40,z:-2.5});});
   await activate();
   assert.match(await page.locator('#quick-battle-note').textContent(),/blocked/);
   assert.equal(await page.evaluate(()=>window.__demoAudit.lab.dummyCount),0);
   await page.evaluate(()=>{const a=window.__demoAudit;a.lab.removeProp(a.blocker);});
  }
  await activate();
  const start=await page.evaluate(()=>{
   const {lab,match}=window.__demoAudit,m=match();
   return {count:lab.dummyCount,teams:m.teamCounts,knights:lab.footmanWeapons.size,powder:m.powder.units.size,archers:m.bows.units.size,springs:lab.fists.size,thunder:lab.weapons.size};
  });
  assert.deepEqual(start,{count:6,teams:{red:3,blue:3,neutral:0},knights:2,powder:1,archers:1,springs:1,thunder:1});
  assert.equal(await demo.isEnabled(),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem('wobble.lab.preferences.v1')),preferences);
  assert.equal(await page.locator('#spawn-team').inputValue(),'blue');
  const end=await page.evaluate(()=>{
   const a=window.__demoAudit,m=a.match();
   for(let i=0;i<580;i++)a.step();
   a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
   return {hits:m.hits,lobs:[...m.powder.units.values()].reduce((s,u)=>s+u.shots,0),arrows:m.arrowHits,repairs:a.lab.integrityRepairs};
  });
  assert.ok(end.hits>0,JSON.stringify(end));assert.equal(end.repairs,0);
  assert.deepEqual(errors,[]);
  console.log('QUICK_DEMO_BROWSER_OK',JSON.stringify({arena,touch,...start,...end}));
  await page.close();
 }
}finally{await browser.close();}
