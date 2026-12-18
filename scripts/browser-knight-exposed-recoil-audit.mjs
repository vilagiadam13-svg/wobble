import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.KNIGHT_BASE_URL||'http://127.0.0.1:4836'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4837')];
assert.ok(origins.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];await mkdir('audit-results',{recursive:true});
try {
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,base] of origins.entries()){
   const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   p.on('pageerror',e=>errors.push(String(e)));
   await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'75'})));
   await p.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
   });
   await p.goto(new URL('/ragdoll.html',base).href);
   await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
   const act=s=>touch?p.locator(s).tap():p.locator(s).click();
   await p.evaluate(()=>{document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';});
   await act('#reset');
   await p.selectOption('#blood-level','standard');
   for(const [team,kind,z,yaw] of [['red','footman',-7.9,0],['blue','dummy',-5.8,Math.PI]]){
    await act('#team-'+team);await act('#add-'+kind);
    await p.evaluate(({z,yaw})=>{const a=window.__audit,x=0;a.place({x,y:a.lab.groundHeight(x,z),z},yaw);},{z,yaw});
   }
   await p.waitForFunction(()=>window.__audit.lab.dummyCount===2,undefined,{timeout:10000});
   const proof=await p.evaluate(()=>{
    const {view,lab,step,match}=window.__audit,m=match();
    const read=m.physical.read.bind(m.physical);let candidate=null,solved=null,frame=null,trace=[];
    const dot=(d,x)=>d.x*x.x+d.z*x.z;
    const vel=(part,axis)=>dot(axis,part.body.linvel());
    m.physical.read=(...args)=>{
     const hits=read(...args),h=hits.find(x=>x.knightStrike&&x.contactPoint&&x.damage>=18);
     if(h){
      const i=h.part.unit,pelvis=lab.get('pelvis',i),torso=lab.get('torso',i),scale=Math.hypot(h.direction.x,h.direction.z);
      const n={x:h.direction.x/scale,z:h.direction.z/scale};
      candidate={i,n,damage:h.damage,before:vel(torso,n)-vel(pelvis,n),momentum:[...lab.units[i].values()].reduce((s,p)=>s+vel(p,n)*p.body.mass(),0)};
     }
     return hits;
    };
    for(let n=0;n<750;n++){
     candidate=null;step();
     for(const hit of m.frameImpacts)if(trace.length<12)trace.push({tick:lab.simulationTick,kind:hit.flesh?.kind,dam:hit.flesh?.damage,source:hit.sound,candidate:!!candidate});
     if(!candidate)continue;
     const h=m.frameImpacts.find(x=>x.flesh?.kind==='blade'&&x.victim===candidate.i);
     if(!h)continue;
     const {i,n:axis,before,momentum,damage}=candidate,pelvis=lab.get('pelvis',i),torso=lab.get('torso',i);
     solved={tick:lab.simulationTick,damage,health:m.health,tip:vel(torso,axis)-vel(pelvis,axis)-before,momentum:[...lab.units[i].values()].reduce((s,p)=>s+vel(p,axis)*p.body.mass(),0)-momentum,repairs:lab.integrityRepairs};
     for(let k=0;k<6;k++)step();
     const q=h.flesh.point;
     view.camera.position.set(q.x+2.6,q.y+1.6,q.z+2.75);view.controls.target.set(q.x,q.y-.24,q.z);
     view.controls.update();lab.collapse();view.sync(lab,1,null);view.render(performance.now());
     frame=view.renderer.domElement.toDataURL();break;
    }
    return {solved,frame,trace};
   });
   assert.ok(proof.solved&&proof.frame,JSON.stringify({touch,version,trace:proof.trace,solved:proof.solved}));
   assert.equal(proof.solved.repairs,0);
   await writeFile('audit-results/knight-recoil-'+(touch?'touch':'desktop')+(version?'-new':'-old')+'.png',Buffer.from(proof.frame.split(',')[1],'base64'));
   pair.push(proof.solved);await p.close();
  }
  const [before,after]=pair;
  assert.equal(after.tick,before.tick);
  assert.equal(after.damage,before.damage);
  assert.deepEqual(after.health,before.health);
  assert.ok(Math.abs(after.momentum-before.momentum)<.03,JSON.stringify(pair));
  assert.ok(after.tip>before.tip+.55,JSON.stringify(pair));
  console.log('KNIGHT_EXPOSED_RECOIL',JSON.stringify({touch,before,after}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
