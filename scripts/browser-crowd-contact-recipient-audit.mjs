import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4891'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4893')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['timber',false,42],['grid',true,167]]){
  const pair=[];
  for(const version of touch?[1,0]:[0,1]){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed,ffa:true,'render-quality':'50','remove-corpses':false})),{arena,seed});
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,lab,step,view,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',urls[version]).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const report=await page.evaluate(async()=>{
    const {clock,lab,step,match}=window.__audit,m=match(),d=lab.destruction;
    if(lab.arena==='grid'&&!lab.spawnProp('crate',{x:10,y:lab.groundHeight(10,-10)+.47,z:-10}))throw Error('real Grid breakable fixture missing');
    const proto=Object.getPrototypeOf(lab.world),pairsWith=proto.contactPairsWith,pair=proto.contactPair;
    const contacts=m.physical,read=contacts.read;
    let active=false,scan=0,manifolds=0,spans=[];
    proto.contactPairsWith=function(...args){if(active)scan++;return pairsWith.apply(this,args);};
    proto.contactPair=function(...args){if(active)manifolds++;return pair.apply(this,args);};
    contacts.read=function(...args){
     const from=performance.now();active=true;
     try{return read.apply(this,args);}
     finally{active=false;spans.push(performance.now()-from);}
    };
    const signature=async()=>{
     const body=[];
     lab.world.forEachRigidBody(b=>{if(b.isDynamic())body.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);});
     const data={tick:lab.simulationTick,body,hits:m.hits,electric:m.electricHits,health:m.health,living:m.living,ko:m.eliminations,corpse:lab.limpUnits.size,physicalHits:m.physicalHits,heavyHits:m.heavyHits,blocks:m.shieldBlocks,arrow:m.arrowHits,powder:m.powderHits,impact:m.impactSerial,blasts:d.blastCount,crates:d.cratesBroken,barrels:d.barrelsBroken,repairs:lab.integrityRepairs};
     const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
     return {...data,body:body.length,score:[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('')};
    };
    const checkpoints=[];
    try{
     for(let i=1;i<=2000;i++){
      clock.singleStep(step);
      if(i===90){scan=manifolds=0;spans=[];}
      if(i===360||i===960||i===1600)checkpoints.push(await signature());
      if(lab.limpUnits.size>=8&&i>=1600){checkpoints.push(await signature());break;}
     }
     if(checkpoints.at(-1)?.tick!==lab.simulationTick)checkpoints.push(await signature());
    }finally{proto.contactPairsWith=pairsWith;proto.contactPair=pair;contacts.read=read;}
    return {scan,manifolds,calls:spans.length,meanMs:spans.reduce((a,b)=>a+b,0)/spans.length,checkpoints};
   });
   assert.ok(report.calls>1000);
   assert.ok(report.checkpoints.every(q=>q.repairs===0));
   assert.ok(report.checkpoints.at(-1).hits>30&&report.checkpoints.at(-1).corpse>=7);
   pair[version]=report;
   console.log('REAL_CROWD_RECIPIENT_BROWSER',JSON.stringify({arena,touch,version,...report}));
   await page.close();
  }
  assert.deepEqual(pair[0].checkpoints,pair[1].checkpoints,'all sampled actual solver states and cage/gear outcomes are exact');
  assert.equal(pair[0].calls,pair[1].calls);
  assert.ok(pair[1].scan<pair[0].scan*.90,'skip victim scans that cannot affect the game');
  assert.ok(pair[1].manifolds<=pair[0].manifolds,'read no more solved manifolds');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
