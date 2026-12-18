import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(value=>new URL(value));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const profiles=[
 {touch:false,kind:'plain',start:[13.2,-8.65],end:[14.9,-7.55]},
 {touch:true,kind:'footman',start:[12.35,-8.7],end:[14.1,-8.3]},
 {touch:true,kind:'plain',start:[14.5,-7.55],end:[12.6,-8.55]},
];
try{
 for(const [index,profile] of profiles.entries()){
  if(process.env.AUDIT_PROFILE!==undefined&&Number(process.env.AUDIT_PROFILE)!==index)continue;
  const {touch,kind,start,end}=profile,pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   const action=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:String((42-2654435761)>>>0),'render-quality':'50',ffa:false})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.locator('#remove-corpses').uncheck();
   await page.evaluate(async()=>{
    const {view,lab,clock,match}=window.__audit,{evaluatePlacement}=await import('/src/sandbox-catalog.ts');
    clock.advance=()=>0;clock.setPaused(true);
    for(let i=0;i<2;i++){
     const p=evaluatePlacement(lab,'plain',{x:13.8-.32+i*.64,y:3.25,z:-7.4-.35+i*.7},0).point;
     if(!p)throw Error('legal upper fixture required');
     const id=lab.addDummyAt(p,0,42+i*173,'blue');
     if(id===null)throw Error('no upper fixture slot');
     match().addFighter(id);match().fighters[id].hp=0;lab.makeLimp(id);
    }
    for(let i=0;i<180;i++){lab.step();lab.resolveDestruction();}
    lab.collapse();view.sync(lab,1,null);
   });
   const project=async([x,z])=>{
    await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
    return page.evaluate(({x,z})=>{
     const {view,lab}=window.__audit,y=lab.groundHeight(x,z);
     // A below-deck camera aims at actual terrain, never through the timber overhead.
     view.camera.position.set(x-.12,y+2.35,z+1.2);
     view.controls.target.set(x,y,z);view.controls.update();view.camera.updateMatrixWorld(true);
     const r=view.renderer.domElement.getBoundingClientRect(),p=view.camera.position.clone().set(x,y,z).project(view.camera);
     return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
    },{x,z});
   };
   const at=async point=>{const p=await project(point);if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);};
   await action(kind==='footman'?'add-footman':'add-dummy');
   const turns=Math.round(Math.atan2(end[0]-start[0],end[1]-start[1])/(Math.PI/12));
   for(let i=0;i<Math.abs(turns);i++)await action(turns>0?'place-right':'place-left');
   await at(start);if(!touch)await page.keyboard.press('KeyF');
   const status=await page.locator('#placement-status').textContent();
   assert.equal(await page.evaluate(()=>window.__audit.lab.dummyCount),3,JSON.stringify({touch,version,status}));
   await action('mode-grab');
   await page.evaluate(()=>{for(let i=0;i<45;i++)window.__audit.step();});
   await action('mode-goal');
   const offset=.65;await at([end[0]+offset,end[1]]);
   const result=await page.evaluate(async({end,offset})=>{
    const {lab,step,controllers,match,goal}=window.__audit,{lowObstacleHeightAhead}=await import('/src/arena-navigation.ts');
    const g=goal();if(!g)throw Error('real floor goal required');
    const destination={...g,x:g.x-offset},body=lab.get('pelvis',2).body,c=controllers[2],m=match(),p0=body.translation();
    let arrival=0,above=0,hops=0,fallen=0,last=c.state,ghost=0,peakClear=0,maxCross=0;
    for(let n=1;n<=850;n++){
     step();const p=body.translation(),floor=lab.supportHeight(p.x,p.z,p.y-.4);
     const dx=destination.x-p.x,dz=destination.z-p.z,remaining=Math.hypot(dx,dz);
     if(lab.supportHeight(p.x,p.z,4)>floor+2.25)above++;
     if(c.state==='fallen'&&last!=='fallen')fallen++;last=c.state;
     if(remaining>.25&&lowObstacleHeightAhead(lab,2,p,{x:dx/remaining,y:0,z:dz/remaining})>.1)ghost++;
     peakClear=Math.max(peakClear,c.swingClearance);
     maxCross=Math.max(maxCross,Math.abs((p.x-p0.x)*(destination.z-p0.z)-(p.z-p0.z)*(destination.x-p0.x))/Math.hypot(destination.x-p0.x,destination.z-p0.z));
     if(remaining<.85&&Math.abs(floor-g.y)<.22){arrival=n;break;}
    }
    const e=lab.footmanWeapons.get(2);
    return {walkStart:p0,destination,desired:end,arrival,above,ghost,peakClear,fallen,maxCross,hops:c.hops,repairs:lab.integrityRepairs,hp:m.health[2],hulls:lab.staticColliders.length,corpses:lab.limpUnits.size,gear:e?!!(e.sword.joint?.isValid()&&e.shield.joint?.isValid()):null};
   },{end,offset});
   console.log('TIMBER_UNDER_GALLERY',JSON.stringify({version,...profile,...result}));
   assert.ok(Math.hypot(result.destination.x-end[0],result.destination.z-end[1])<.15&&result.walkStart.y<1.6&&result.corpses===2&&result.hulls===500,JSON.stringify(result));
   pair.push(result);await page.close();
  }
  const [before,after]=pair;
  assert.deepEqual(before.walkStart,after.walkStart);assert.deepEqual(before.destination,after.destination);
  assert.ok(after.arrival>0&&after.arrival<=300&&(before.arrival===0||after.arrival<=before.arrival-100),JSON.stringify({before,after}));
  assert.ok(after.above>=40&&after.ghost>=20&&after.maxCross<.60&&after.peakClear===0,JSON.stringify(after));
  assert.deepEqual([after.fallen,after.hops,after.hp,after.repairs],[0,0,100,0]);
  if(kind==='footman')assert.equal(after.gear,true);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
