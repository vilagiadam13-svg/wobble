import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {minePoint} from '../src/arena-layout.ts';

const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4957');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const mine={outer:minePoint(0,0,5.25),inner:minePoint(0,0,.35)};
const camp={outer:{x:14.75,z:14.3},inner:{x:11.95,z:13.85}};

try{
 for(const [name,route,touch,kind,reverse] of [
  ['mine',mine,false,'plain',false],['mine',mine,true,'footman',false],
  ['mine',mine,false,'plain',true],['mine',mine,true,'footman',true],
  ['camp-east',camp,false,'plain',false],['camp-east',camp,true,'footman',false],
  ['camp-east',camp,true,'plain',false],['camp-east',camp,false,'footman',false],
 ]){
  const scenario={name,kind,touch,reverse};
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:String((42-2654435761)>>>0),'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  await click(kind==='plain'?'add-dummy':'add-footman');
  const start=reverse?route.inner:route.outer,target=reverse?route.outer:route.inner;
  await page.evaluate(async({start,target,kind})=>{
   const {evaluatePlacement}=await import('/src/sandbox-catalog.ts');
   const {view,lab}=window.__audit,p={x:start.x,y:lab.groundHeight(start.x,start.z),z:start.z};
   const heading=Math.atan2(target.x-start.x,target.z-start.z), head=[heading,0,Math.PI,Math.PI/2,-Math.PI/2].find(q=>evaluatePlacement(lab,kind,p,q).point);
   if(head===undefined)throw Error('No catalog-legal orientation at the surveyed spawn');
   view.events.place(p,head);
  },{start,target,kind});
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===1);
  await click('mode-grab');
  await page.evaluate(()=>{for(let i=0;i<45;i++)window.__audit.step();});
  for(const [leg,destination] of (name==='camp-east'?[['under canopy',target],['out of camp',start]]:[['mine',target]])){
   await page.evaluate(({x,z})=>{
    const {view,lab}=window.__audit;
    view.camera.position.set(x-2.7,9.3,z+2.3);view.controls.target.set(x,lab.groundHeight(x,z),z);
    view.controls.update();view.camera.updateMatrixWorld(true);
   },destination);
   await click('mode-goal');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const screen=await page.evaluate(({x,z})=>{
    const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
    const q=view.camera.position.clone().set(x,lab.groundHeight(x,z),z).project(view.camera);
    return {x:r.left+(q.x+1)*r.width/2,y:r.top+(1-q.y)*r.height/2};
   },destination);
   if(touch)await page.touchscreen.tap(screen.x,screen.y);else await page.mouse.click(screen.x,screen.y);
   await page.waitForFunction(({x,z})=>{
    const g=window.__audit.goal();return g&&Math.hypot(g.x-x,g.z-z)<.30;
   },destination);
   const proof=await page.evaluate(({target,underCanopy,kind})=>{
    const {lab,step,controllers,match,goal}=window.__audit,m=match(),actor=controllers[0],g=goal();
    const start=lab.get('pelvis',0).body.translation();
    const targetError=Math.hypot(g.x-target.x,g.z-target.z);
    let dist=Infinity,fallen=0,last=actor.state,ticks=0;
    for(;ticks<1000;ticks++){
     step();const p=lab.get('pelvis',0).body.translation();
     if(actor.state==='fallen'&&last!=='fallen')fallen++;last=actor.state;
     dist=Math.hypot(p.x-target.x,p.z-target.z);
     if(dist<.81&&Math.abs(p.y-lab.groundHeight(target.x,target.z)-1.10)<.48&&(!underCanopy||p.x<12.87&&p.z>=12.1&&p.z<14.29))break;
    }
    const final=lab.get('pelvis',0).body.translation();
    const kit=lab.footmanWeapons.get(0),gearRetained=kind==='plain'||!!(kit?.sword.joint?.isValid()&&kit?.shield.joint?.isValid());
    return {position:final,dist,ticks,fallen,hp:m.health[0],hits:m.physicalHits,repairs:lab.integrityRepairs,gearRetained,goal:g,targetError,travel:Math.hypot(final.x-start.x,final.z-start.z)};
   },{target:destination,underCanopy:leg==='under canopy',kind});
   console.log('TIMBER_ACCESS_BROWSER',JSON.stringify({...scenario,leg,...proof}));
   assert.ok(proof.ticks<1000&&proof.dist<.81&&proof.targetError<.30&&proof.travel>1.1,JSON.stringify(proof));
   assert.deepEqual([proof.fallen,proof.hp,proof.hits,proof.repairs,proof.gearRetained],[0,100,0,0,true]);
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
