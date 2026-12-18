import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4532'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4533')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__stepPrefs={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async()=>{
   const a=window.__stepPrefs,{view,lab,clock}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   const find=document.getElementById.bind(document);
   find('randomize').checked=false;find('seed').value='42';find('arena').value='grid';
   a.reset(true);clock.setPaused(true);
   const m=a.match();
   for(let i=0;i<16;i++){
    const id=lab.addDummyAt({x:(i%4-1.5)*2.1,y:0,z:(Math.floor(i/4)-1.5)*2.05},i%2?Math.PI/2:-Math.PI/2,42+i,i%2?'blue':'red');
    m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   const ids=['active-balance','auto-recovery','muscle-strength','idle-motion','ffa','physical-damage','remove-corpses'];
   const count=Object.fromEntries(ids.map(k=>[k,0])),frames=[],observed=[];
   document.getElementById=function(id){if(id in count)count[id]++;return find(id);};
   for(const c of a.controllers){const f=c.step.bind(c);c.step=o=>{
    observed.push([c.unit,o.enabled,o.recoveryEnabled,o.strength,o.idle,!!o.combatTarget]);return f(o);
   };}
   const capture=m.capturePhysics.bind(m);m.capturePhysics=(enabled)=>{observed.push(['impact',enabled]);return capture(enabled);};
   const remove=m.removeDefeated.bind(m);m.removeDefeated=(held,enabled)=>{observed.push(['cleanup',enabled]);return remove(held,enabled);};
   const cfg=[[true,true,1,true,true,true,true],[true,false,.55,false,true,false,false],[false,false,1.2,true,false,false,true],[true,true,1.25,true,false,true,false],[true,true,.90,true,true,true,true]];
   const signatures=[];
   for(const chart of cfg){
    for(const [i,id] of ids.entries()){
     const input=find(id);if(typeof chart[i]==='boolean')input.checked=chart[i];else input.value=String(chart[i]);
    }
    const before=observed.length;
    for(let n=0;n<18;n++){
     clock.singleStep(a.step);
     if(n%3===0)frames.push([m.health,m.hits,lab.parts.map(p=>[p.current.p,p.current.q])]);
    }
    signatures.push(observed.slice(before,before+18).filter(r=>r[0]===0||r[0]==='impact'||r[0]==='cleanup'));
   }
   view.setHealth(m.health);view.sync(lab,.71,null);view.renderer.render(view.scene,view.camera);
   return {count,frames,observed,signatures,draws:view.renderer.info.render.calls,repairs:lab.integrityRepairs};
  });
  const expected=[
   [[0,true,true,1,true,true],['impact',true],['cleanup',true]],
   [[0,true,false,.55,false,true],['impact',false],['cleanup',false]],
   [[0,false,false,1.2,true,false],['impact',false],['cleanup',true]],
   [[0,true,true,1.25,true,false],['impact',true],['cleanup',false]],
   [[0,true,true,.90,true,true],['impact',true],['cleanup',true]],
  ];
  assert.deepEqual(data.signatures,expected);assert.deepEqual(errors,[]);assert.equal(data.repairs,0);
  const {frames,observed,...rest}=data;
  rows.push({index,...rest,frames:hash(frames),observed:hash(observed)});
  await page.close();
 }
 const [base,next]=rows;
 assert.equal(base.observed,next.observed);assert.equal(base.frames,next.frames);assert.equal(base.draws,next.draws);
 assert.ok(Object.values(base.count).reduce((a,b)=>a+b,0)>5500);
 assert.ok(Object.values(next.count).every(n=>n===0));
 console.log('STEP_CONTROL_SNAPSHOT_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}
