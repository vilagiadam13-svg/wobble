import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4645'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4646')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,controllers,match:()=>match,Controller:ActiveRagdollController,armor:()=>footmanArmor(lab),RAPIER}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(async()=>{
    const {view,lab,clock,step,reset,controllers,match,Controller,armor,RAPIER}=window.__audit;
    const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
    const {TIMBER}=await import('/src/arena-layout.ts');
    const run=mode=>{
     const gate=mode==='gate';
     document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
     document.querySelector('#arena').value=gate?'timber':'grid';document.querySelector('#ffa').checked=true;
     clock.advance=()=>0;reset(true);clock.setPaused(true);
     const m=match(),red=gate?-12.61:-1.07,blue=gate?-14.47:1.04;
     const place=(kind,z,yaw,team,i)=>{
      const p=resolvePlacement(lab,kind,{x:0,y:lab.groundHeight(0,z),z},yaw);
      if(!p||lab.addDummyAt(p,yaw,42+i*997,team)!==i)throw Error('real catalog placement failed in '+mode);
      m.addFighter(i);
     };
     place('ram',red,gate?Math.PI:0,'red',0);place('plain',blue,gate?0:Math.PI,'blue',1);
     if(gate&&!lab.staticColliders[TIMBER.blocks.findIndex(b=>b.tag==='main-gate')]?.isValid())throw Error('no real Timber gate');
     controllers[0]=new Controller(lab,0);
     if(!m.equipFootmanWeapons(0,true)||!armor().equip(0,true))throw Error('Ram equipment failed');
     for(const p of lab.units[1].values())p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
     const crate=mode==='crate'?lab.spawnProp('crate',{x:0,y:.4,z:0},0):null;
     if(mode==='crate'&&!crate)throw Error('no moveable control crate');
     let wall=null,started=null,added=null,removed=null,previous=0,wasted=0,firstLaunch=null,afterClear=null;
     const trace=[];
     for(let i=1;i<=360;i++){
      step();
      if(started===null&&m.fighters[0].action==='windup')started=i;
      if(mode==='mid-brace'&&added===null&&started!==null&&i===started+7){
       added=i;wall=lab.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.2,0));
       lab.world.createCollider(RAPIER.ColliderDesc.cuboid(3,1.2,.09),wall);
      }
      if(m.ramCharges>previous){
       if(firstLaunch===null)firstLaunch=i;
       if(gate||wall)wasted++;
       if(removed!==null&&afterClear===null)afterClear=i;
       previous=m.ramCharges;
      }
      if(i===190&&wall){lab.world.removeRigidBody(wall);wall=null;removed=i;}
      if(i%30===0)trace.push([m.ramCharges,m.ramHits,m.health,lab.parts.map(p=>[p.current,p.body.linvel()]),crate?.body.translation()]);
     }
     view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
     return {mode,started,added,removed,wasted,firstLaunch,afterClear,charges:m.ramCharges,hits:m.ramHits,
      health:m.health,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls,trace};
    };
    return ['gate','mid-brace','open','crate'].map(run);
   });
   assert.ok(result.every(x=>x.repairs===0&&x.draws>0));assert.equal(result[0].health[1],100);
   const report=result.map(({trace,...x})=>x);
   console.log('RAM_FIXED_COVER_BROWSER',JSON.stringify({touch,version,result:report}));
   pair.push(result);await page.close();
  }
  const [base,next]=pair;
  assert.ok(base[0].wasted>=2&&base[0].hits===0);assert.equal(next[0].wasted,0);assert.equal(next[0].charges,0);
  assert.ok(base[1].wasted>0&&base[1].charges>0);assert.equal(next[1].wasted,0);
  assert.equal(base[1].started,next[1].started);assert.equal(base[1].added,next[1].added);
  assert.ok(next[1].removed!==null&&next[1].afterClear>next[1].removed);
  for(const i of [2,3]){assert.ok(base[i].charges>0);assert.deepEqual(next[i],base[i]);}
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
