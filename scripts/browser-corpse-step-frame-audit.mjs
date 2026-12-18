import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1280,height:840},deviceScaleFactor:1});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__corpseProof={view,lab,clock,step,controllers,match:()=>match,reset,Controller:ActiveRagdollController}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(arena=>{
    const a=window.__corpseProof,{view,lab,clock,step,controllers,reset,Controller,match}=a;
    const inp=id=>document.querySelector('#'+id);clock.advance=()=>0;
    inp('arena').value=arena;inp('randomize').checked=false;inp('seed').value='42';inp('ffa').checked=false;inp('remove-corpses').checked=false;
    reset(true);clock.setPaused(true);
    const m=match(),dead=new Set();
    const height=(x,z)=>lab.groundHeight(x,z);
    for(let i=0;i<8;i++){
     const x=(i%4-1.5)*2.38,z=-4.15+Math.floor(i/4)*1.95;
     const id=lab.addDummyAt({x,y:height(x,z),z},0,900+i*143,'blue');m.addFighter(id);
     const items=lab.units[id],center=items.get('pelvis').body.translation();
     // Rotate each whole original rig as a rigid transform before the
     // real settling simulation, rather than tearing its joint anchors.
     const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
     for(const part of items.values()){
      const p=part.body.translation();
      part.body.setTranslation({x:x-(p.y-center.y),y:height(x,z)+.63+(p.x-center.x),z:p.z},true);
      part.body.setRotation(q,true);
      dead.add(part.body.handle);
     }
     m.fighters[id].hp=0;lab.makeLimp(id);
    }
    for(let t=0;t<150;t++)step();
    const ids=[];
    for(let i=0;i<7;i++){
     const x=(i-3)*1.19,z=-7.55,id=lab.addDummyAt({x,y:height(x,z),z},0,42+i*137,'red');
     if(id===null)throw Error('missing walker');
     ids.push(id);m.addFighter(id);controllers[id]=new Controller(lab,id);
    }
    for(let t=0;t<90;t++)step();
    view.events.goal({x:0,y:height(0,-.8),z:-.8});
    const body=Object.getPrototypeOf(lab.get('head',ids[0]).body),translation=body.translation;
    let inController=false,reads=0;
    body.translation=function(...args){if(inController&&dead.has(this.handle))reads++;return translation.apply(this,args);};
    for(const i of ids){
     const c=controllers[i],original=c.step.bind(c);
     c.step=opts=>{inController=true;try{return original(opts);}finally{inController=false;}};
    }
    const before=ids.map(i=>lab.get('pelvis',i).body.translation()),trace=[];
    try{
     for(let t=0;t<450;t++){
      step();
      if(t%15===0)trace.push({
       positions:lab.parts.map(p=>[p.current.p,p.current.q]),
       stats:ids.map(i=>[controllers[i].state,controllers[i].walking,controllers[i].hops,controllers[i].footGroundMask]),
       damage:[...m.health],preserved:lab.limpUnits.size,repairs:lab.integrityRepairs
      });
     }
    }finally{body.translation=translation;}
    const end=ids.map(i=>lab.get('pelvis',i).body.translation());
    view.camera.position.set(1,8,11);view.controls.target.set(0,1,-2);view.controls.update();
    lab.collapse();view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    return {reads,before,end,trace,hops:ids.reduce((n,i)=>n+controllers[i].hops,0),bodies:lab.parts.length,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls};
   },arena);
   assert.ok(result.draws>0&&result.bodies===225,JSON.stringify({arena,version,bodies:result.bodies,draws:result.draws,repairs:result.repairs}));pair.push(result);
   console.log('CORPSE_STEP_FRAME_BROWSER',JSON.stringify({arena,touch,version,reads:result.reads,hops:result.hops,repairs:result.repairs,
    walked:result.end.filter((p,i)=>p.z-result.before[i].z>2).length}));
   await page.close();
  }
  assert.deepEqual(pair[0].trace,pair[1].trace);
  assert.deepEqual(pair[0].end,pair[1].end);
  assert.ok(pair[1].reads<.56*pair[0].reads);
  assert.equal(pair[1].repairs,0);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
