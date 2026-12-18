import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir} from 'node:fs/promises';
const u=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4797');
assert.ok(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 for(const [touch,arena] of (process.env.BOW_QUICK==='1'?[[false,'grid']]:[[false,'grid'],[true,'grid'],[false,'timber'],[true,'timber']])){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,ffa:true,'render-quality':'100'})),arena);
  await p.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
  });
  await p.goto(new URL('/ragdoll.html?debug=1',u).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  // Same actual catalog placement flow and fixed-step fight as a user would see.
  for(const [team,z,angle] of [['blue',-3.1,0],['red',3.3,Math.PI]]){
   await press('#team-'+team);await press('#add-bowman');
   await p.evaluate(({x,z,angle})=>{const a=window.__audit;a.place({x,y:a.lab.groundHeight(x,z),z},angle);},{x:arena==='timber'?-4.4:0,z:arena==='timber'?z-5.0:z,angle});
  }
  await p.waitForFunction(()=>window.__audit.lab.dummyCount===2);

  const proof=await p.evaluate(()=>{
   const {view,lab,step,match}=window.__audit,m=match(),frames={};
   const history=new Map();let shots=0,raised=0,samples=0;
   for(let i=1;i<=940;i++){
    step();
    for(const alpha of [0,.5,1]){
     view.sync(lab,alpha,null);
     for(const [unit,bow] of m.bows.units){
     const previous=history.get(unit),kit=view.bowmen.units.get(unit),torso=kit.mounts.get('torso');
     const parts=[kit.weapon,...['left hand','right hand','left forearm','right forearm'].map(name=>kit.mounts.get(name))];
     const t=torso.position.clone(),q=torso.quaternion.clone();
     const poses=parts.map(part=>[torso.worldToLocal(part.getWorldPosition(t.clone())),q.clone().invert().multiply(part.getWorldQuaternion(q.clone()))]);
     const frame={i,alpha,draw:bow.draw,release:!!bow.release,armed:bow.armed,drawFit:kit.visibleDraw,holdFit:kit.supportDraw,poses};
     if(previous&&previous.armed&&frame.armed){
      const label=previous.draw===0&&frame.draw>0?'start':previous.draw>0&&frame.draw===0?(frame.release?'release':'abort'):previous.holdFit!==frame.holdFit?'support fit switch':previous.drawFit!==frame.drawFit?'draw fit switch':frame.draw>0?'drawing':'carry/recovery';
      const names=['bow','support hand','draw hand','support forearm','draw forearm'];
      for(let j=0;j<names.length;j++){
       const meters=poses[j][0].distanceTo(previous.poses[j][0]),degrees=poses[j][1].angleTo(previous.poses[j][1])*180/Math.PI;
       for(const [metric,value] of [['meters',meters],['degrees',degrees]]){
        const key=label+' / '+names[j]+' / '+metric;
        if(!frames[key]||value>frames[key].value)frames[key]={value:+value.toFixed(4),tick:i,alpha,draw:+bow.draw.toFixed(4)};
       }
      }
     }
     history.set(unit,frame);samples++;
     }
    }
    raised+=[...m.bows.units.values()].filter(b=>b.draw>0).length;shots=[...m.bows.units.values()].reduce((sum,b)=>sum+b.shots,0);
   }
   return {samples,raised,shots,repairs:lab.integrityRepairs,frames};
  });
  console.log('BOW_POSE_CONTINUITY',JSON.stringify({touch,arena,...proof}));
  assert.ok(proof.raised>0&&proof.shots>0);assert.equal(proof.repairs,0);
  if(process.env.BOW_CONTINUITY_BASELINE!=='1'){
   const activeSteps=Object.entries(proof.frames).filter(([k])=>!k.startsWith('carry/recovery'));
   assert.ok(activeSteps.some(([k])=>k.startsWith('start'))&&activeSteps.some(([k])=>k.startsWith('release')));
   for(const [key,record] of activeSteps)assert.ok(record.value<=(key.endsWith('/ meters')?.080:17),JSON.stringify({touch,arena,key,...record}));
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
