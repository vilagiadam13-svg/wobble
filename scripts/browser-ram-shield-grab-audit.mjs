import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const bases=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(bases.every(b=>b.protocol==='http:'&&['127.0.0.1','localhost'].includes(b.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
try{
 for(const base of bases){
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__ramGrab={view,grab,lab,clock,step,reset,addCatalogFighter}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const xy=await page.evaluate(()=>{
   const a=window.__ramGrab,{view,lab,clock}=a;
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#arena').value='grid';document.querySelector('#seed').value='42';
   a.reset(true);clock.setPaused(true);
   const p=(x,y,z)=>({x,y,z});
   if(a.addCatalogFighter('ram',p(-4,0,-2),0,'red',42)!==0)throw Error('catalog');
   const shield=lab.footmanWeapons.get(0).shield;
   if(!shield.ram||!shield.joint)throw Error('not a fitted Ram shield');
   shield.drop();shield.body.setTranslation(p(0,3,0),true);
   shield.body.setRotation({x:0,y:0,z:0,w:1},true);shield.sync();
   lab.collapse();view.sync(lab,1,null);
   view.camera.position.set(1.7,3.8,5.6);view.controls.target.set(0,3,0);view.controls.update();
   view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const box=view.renderer.domElement.getBoundingClientRect();
   const mesh=view.footmen.weapons.get(shield);
   if(!mesh||!mesh.visible)throw Error('Ram shield mesh missing');
   window.__ramShield=shield;
   const project=view.camera.position.clone(),positions=mesh.geometry.attributes.position;
   const points=[];
   for(let i=0;i<positions.count;i+=Math.max(1,Math.floor(positions.count/300))){
    project.set(positions.getX(i),positions.getY(i),positions.getZ(i));mesh.localToWorld(project);project.project(view.camera);
    const x=Math.round(box.left+(project.x+1)*box.width/2),y=Math.round(box.top+(1-project.y)*box.height/2);
    const hit=view.pick(x,y);
    if(hit?.part.body===shield.body&&hit.label==='Ram Shield')points.push({x,y,lever:Math.hypot(hit.point.x,hit.point.y-3,hit.point.z)});
   }
   points.sort((a,b)=>b.lever-a.lever);
   return points[0]??null;
  });
  assert.ok(xy&&xy.lever>.18,'pick the actual off-center Ram shield mesh');
  await page.mouse.move(xy.x,xy.y);await page.mouse.down();
  const grab=await page.evaluate(()=>({name:window.__ramGrab.grab.part?.def.name,body:window.__ramGrab.grab.part?.body===window.__ramShield.body}));
  assert.deepEqual(grab,{name:'Ram Shield',body:true});
  await page.evaluate(()=>{
   const a=window.__ramGrab,body=window.__ramShield.body,oldStep=a.grab.step.bind(a.grab);
   window.__ramLockCalls={center:0,point:0,torque:0};let scoped=false;
   a.grab.step=()=>{scoped=true;try{return oldStep();}finally{scoped=false;}};
   for(const [method,kind] of [['applyImpulse','center'],['applyImpulseAtPoint','point'],['applyTorqueImpulse','torque']]){
    const old=body[method].bind(body);
    body[method]=(...args)=>{if(scoped)window.__ramLockCalls[kind]++;return old(...args);};
   }
  });
  const held=async()=>{
   return page.evaluate(()=>{
    const a=window.__ramGrab,body=window.__ramShield.body;
    if(!a.grab.active.orientation)throw Error('the key did not command held rotation');
    a.clock.setPaused(true);for(let i=0;i<180;i++)a.clock.singleStep(a.step);
    const q=body.rotation(),want=a.grab.active.orientation,[p,t]=a.grab.points;
    const angle=2*Math.acos(Math.min(1,Math.abs(q.x*want.x+q.y*want.y+q.z*want.z+q.w*want.w)));
    return {angle,anchor:Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z),body:body.isValid(),repairs:a.lab.integrityRepairs,forces:{...window.__ramLockCalls}};
   });
  };
  for(let i=0;i<9;i++)await page.keyboard.press('KeyE');
  const first=await held();
  for(let i=0;i<6;i++)await page.keyboard.press('KeyQ');
  await page.mouse.move(xy.x+42,xy.y-14,{steps:2});
  const r={first,second:await held()};
  await page.mouse.up();assert.ok(await page.evaluate(()=>!window.__ramGrab.grab.part));
  assert.deepEqual(errors,[]);results.push({...r,lever:xy.lever});await page.close();
 }
 const [old,next]=results;
 assert.equal(old.first.forces.point,180);assert.equal(old.second.forces.point,360);
 assert.equal(old.second.forces.center,0);
 assert.equal(next.first.forces.center,180);assert.equal(next.second.forces.center,360);
 assert.equal(next.second.forces.point,0);
 assert.ok(next.second.forces.torque>next.first.forces.torque);
 for(const x of [next.first,next.second])assert.ok(x.angle<.23&&x.anchor<.17&&x.body&&!x.repairs,JSON.stringify(next));
 console.log('RAM_SHIELD_GRAB_BROWSER_OK',JSON.stringify({old,next}));
}finally{await browser.close();}
