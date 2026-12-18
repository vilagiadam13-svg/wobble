import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [seed,yaw,touch] of [[3,Math.PI/2,false],[13,Math.PI/2,true]])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1160,height:800},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__grabAudit={view,lab,clock,reset,step,controllers,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__grabAudit.audio.active&&window.__grabAudit.audio.fixed.ready('impacts'));
  const r=await page.evaluate(async({seed,yaw})=>{
   const a=window.__grabAudit,{view,lab,clock,audio}=a;
   const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value=String(seed);
   document.querySelector('#arena').value='grid';document.querySelector('#ffa').checked=true;
   clock.advance=()=>0;a.reset(true);clock.setPaused(true);
   const m=a.match();
   for(const [i,p] of [{z:-2,yaw:0,seed},{z:8,yaw:Math.PI,seed:seed^0x9e3779b9}].entries()){
    const spot=resolvePlacement(lab,'plain',{x:0,y:0,z:p.z},p.yaw);
    const id=lab.addDummyAt(spot,p.yaw,p.seed,i===0?'red':'blue');
    m.addFighter(id);if(i===0)a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   const x=(seed%3-1)*.27+.25,bat=m.spawnLoose('thunder',{x,y:.12,z:0},yaw),pickupScripts=[];
   const body=bat.body,previousSlot=bat.owner;
   view.camera.position.set(1,2.3,4);view.controls.target.set(.05,.7,0);view.controls.update();
   audio.listener(view.camera.position,view.controls.target);
   const prop=audio.prop.bind(audio),option=audio.option.bind(audio);let activeCue=null;
   audio.option=function(...args){const sample=option(...args);if(activeCue&&sample){activeCue.id=sample.take.id;activeCue.bank=sample.take.bank;}return sample;};
   audio.prop=function(...args){
    if(args[0]!=='pickup'||args[3]!==body.handle)return prop(...args);
    const row={tick:lab.simulationTick,valid:!!bat.joint?.isValid(),owner:bat.owner};
    activeCue=row;try{row.played=prop(...args);}finally{activeCue=null;pickupScripts.push(row);}return row.played;
   };
   let completed=null,first=null,temp=null,maxY=0,falls=0,prior='';
   for(let i=0;i<900;i++){
    a.step();
    const grasp=m.batGrasps.get(0);
    if(grasp&&first===null){first=i+1;temp=grasp.joint;}
    maxY=Math.max(maxY,bat.body.translation().y);
    if(a.controllers[0].state==='fallen'&&prior!=='fallen')falls++;
    prior=a.controllers[0].state;
    if(bat.joint&&completed===null)completed=i+1;
    if(completed&&i+1>=completed+12)break;
   }
   lab.collapse();view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
   return {first,completed,maxY,correctItem:bat.body===body&&lab.weapons.get(0)===bat,oldSlotCleared:!lab.weapons.has(previousSlot),tempRetired:temp?!temp.isValid():null,
    pickups:m.pickups,pickupScripts,falls,integrity:lab.integrityRepairs,draws:view.renderer.info.render.calls};
  },{seed,yaw});
  assert.equal(r.integrity,0);assert.ok(r.draws>0);
  if(version===0){assert.equal(r.completed,null);assert.equal(r.pickups,0);assert.deepEqual(r.pickupScripts,[]);}
  else{
   assert.ok(r.first>0&&r.completed>r.first&&r.maxY>.32&&r.tempRetired,JSON.stringify(r));
   assert.ok(r.correctItem&&r.oldSlotCleared);assert.equal(r.pickups,1);
   assert.equal(r.pickupScripts.length,1);
   const [sound]=r.pickupScripts;
   assert.ok(sound.played&&sound.valid&&sound.owner===0&&sound.id&&sound.bank,JSON.stringify(r));
  }
  console.log('THUNDER_PRE_GRIP_BROWSER',JSON.stringify({seed,touch,version,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
