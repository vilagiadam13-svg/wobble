import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4682'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4683')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const seed=Number(process.env.AUDIT_SEED??841);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(seed=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:String((seed-2654435761)>>>0),'render-quality':'50',ffa:false})),seed);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.locator('#idle-motion').uncheck();
   await page.locator('#remove-corpses').uncheck();
   await page.evaluate(async seed=>{
    const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
    const {lab,clock,match}=window.__audit,m=match();
    clock.advance=()=>0;clock.setPaused(true);
    for(let i=0;i<3;i++){
     const x=(i-1)*.52,z=-4+8*(.40+i*.055),yaw=.4*i;
     const spot=resolvePlacement(lab,'plain',{x,y:0,z},0);
     if(!spot)continue;
     const id=lab.addDummyAt(spot,yaw,seed+191*i,'blue');
     if(id===null)continue;
     m.addFighter(id);m.fighters[id].hp=0;lab.makeLimp(id);
     const angle=(seed%10)*.24+2.1;
     for(const p of lab.units[id].values()){
      const speed=p.def.name==='torso'||p.def.name==='head'?1.25:.32;
      p.body.setLinvel({x:Math.sin(angle)*speed,y:0,z:Math.cos(angle)*speed},true);
     }
    }
    if(lab.limpUnits.size!==2)throw Error('invalid passive fixture');
    for(let i=0;i<230;i++){lab.step();lab.resolveDestruction();}
   },seed);
   const action=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
   await action('#add-footman');
   await page.evaluate(()=>{
    const {clock,place,step,lab}=window.__audit;
    place({x:0,y:0,z:-4},0);
    if(lab.dummyCount!==3||!lab.footmanWeapons.has(2))throw Error('loaded walking fixture placement rejected');
    for(let i=0;i<60;i++)clock.singleStep(step);
   });
   await action('#mode-goal');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const cursor=await page.evaluate(()=>{
    const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
    // Slot 2 deliberately walks .65m left of a shared ground marker.
    view.camera.position.set(.65,8,7.5);view.controls.target.set(.65,0,4);view.controls.update();view.camera.updateMatrixWorld(true);
    return {x:r.left+r.width*.5,y:r.top+r.height*.5};
   });
   if(touch)await page.touchscreen.tap(cursor.x,cursor.y);else await page.mouse.click(cursor.x,cursor.y);
   await page.waitForFunction(()=>window.__audit.goal()!==null);
   const result=await page.evaluate(()=>{
    const {lab,step,controllers,match,goal}=window.__audit,rig=lab.get('pelvis',2).body,c=controllers[2],m=match(),destination={...goal(),x:goal().x-.65};
    const start=rig.translation(),hops=[];let maxCross=0,falls=0,last=c.state;
    let arrival=null,n=0;
    for(;n<1450;n++){
     step();
     const p=rig.translation();maxCross=Math.max(maxCross,Math.abs(p.x));
     if(c.state==='fallen'&&last!=='fallen')falls++;
     last=c.state;
     if(c.hops>hops.length)hops.push({n,x:p.x,z:p.z});
     if(Math.hypot(p.x-destination.x,p.z-destination.z)<.88){arrival=n+1;break;}
    }
    return {destination,start,arrival,end:rig.translation(),maxCross,falls,hops,repairs:lab.integrityRepairs,hp:m.health[2],held:!!(lab.footmanWeapons.get(2).sword.joint&&lab.footmanWeapons.get(2).shield.joint),corpses:lab.limpUnits.size};
   });
   assert.equal(result.corpses,2);assert.equal(result.repairs,0);
   assert.ok(Math.abs(result.destination.x)<.035&&Math.abs(result.destination.z-4)<.035);
   console.log('LOADED_CORPSE_HOP_BROWSER',JSON.stringify({touch,version,seed,...result}));
   pair.push(result);await page.close();
  }
  const [a,b]=pair;
  assert.deepEqual(a.start,b.start);assert.deepEqual(a.destination,b.destination);
  assert.ok(b.arrival!==null&&b.held&&b.hp>=a.hp&&b.falls<=a.falls);
  rows.push(b.arrival<=(a.arrival??1450)-60&&b.maxCross<=.95&&b.hops.length<=a.hops.length);
 }
 assert.deepEqual(errors,[]);
 assert.ok(rows.length===2&&rows.every(Boolean),'both native-input crossings are faster without detouring or extra hops');
}finally{await browser.close();}
