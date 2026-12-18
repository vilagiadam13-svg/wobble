import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4735');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=s=>touch?page.locator(s).tap():page.locator(s).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(await page.locator('#arena').inputValue()!=='grid')await page.selectOption('#arena','grid');
  await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  for(const [team,z,heading] of [['red',-.79,0],['blue',.79,Math.PI]]){
   await action('#team-'+team);await action('#add-powder');
   await page.evaluate(([z,heading])=>window.__audit.place({x:0,y:0,z},heading),[z,heading]);
  }
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===2,undefined,{timeout:3500});
  const proof=await page.evaluate(()=>{
   const {lab,step,match}=window.__audit,powder=match().powder,events=[],original=powder.takeEvents.bind(powder);
   const report={firstWind:null,firstRelease:null,distance:null,fuses:[],events,repairs:0};
   const distance=()=>{const a=lab.get('pelvis',0).body.translation(),b=lab.get('pelvis',1).body.translation();return Math.hypot(a.x-b.x,a.z-b.z);};
   powder.takeEvents=()=>{const list=original();for(const e of list){
    if(e.cue==='prepare'||e.cue==='lob'||e.cue==='drop')events.push({event:e.cue,id:e.id,tick:lab.simulationTick,range:distance()});
   }return list;};
   for(let n=0;n<230;n++){
    step();
    if(report.firstWind===null&&[...powder.units.values()].some(s=>s.wind>0))report.firstWind=lab.simulationTick;
    if(powder.toys.length){
     report.firstRelease=lab.simulationTick;report.distance=distance();
     report.fuses=powder.toys.map(t=>t.fuse);break;
    }
   }
   report.repairs=lab.integrityRepairs;return report;
  });
  console.log('POWDER_CLOSE_COMMIT_BROWSER',JSON.stringify({touch,...proof}));
  assert.ok(proof.firstWind!==null&&proof.firstRelease!==null&&proof.firstRelease-proof.firstWind<=39);
  assert.ok(proof.distance<2.65&&proof.fuses.every(t=>t<84),JSON.stringify(proof));
  assert.ok(proof.events.some(e=>e.event==='lob'));assert.ok(!proof.events.some(e=>e.event==='drop'));
  assert.equal(proof.repairs,0);await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
