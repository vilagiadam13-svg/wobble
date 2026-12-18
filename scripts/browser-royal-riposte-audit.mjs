import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__riposte={view,lab,clock,step,reset,addCatalogFighter,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const data=await page.evaluate(()=>{
  const a=window.__riposte;
  a.clock.advance=()=>0;
  document.querySelector('#randomize').checked=false;
  document.querySelector('#arena').value='grid';
  document.querySelector('#ffa').checked=true;
  const reports=[];
  for(const seed of [841,2654435803,93,19,314159,42,167]){
   document.querySelector('#seed').value=String(seed);
   document.querySelector('#physical-damage').checked=true;
   a.reset(true);a.clock.setPaused(true);
   const p={x:0,y:0,z:-2},q={x:0,y:0,z:2};
   if(a.addCatalogFighter('footman',p,0,'red',seed)!==0||a.addCatalogFighter('footman',q,Math.PI,'blue',(seed^0x9e3779b9)>>>0)!==1)throw Error('catalog');
   const m=a.match(),grants=[],hits=[];
   for(const [owner,{sword}] of a.lab.footmanWeapons){
    const arm=sword.armRiposte.bind(sword),consume=sword.consumeRiposte.bind(sword);
    sword.armRiposte=(target,serial,tick)=>{
     const ok=arm(target,serial,tick);
     if(ok)grants.push({owner,victim:target.unit,serial,tick,item:sword});
     return ok;
    };
    sword.consumeRiposte=(target,serial,tick,damage)=>{
     const bonus=consume(target,serial,tick,damage);
     if(bonus)hits.push({owner,victim:target.unit,serial,tick,damage,bonus});
     return bonus;
    };
   }
   let armedMaterial=null,proof=null;
   for(let i=0;i<1650&&!m.finished&&!hits.length;i++){
    const health=m.health.slice(),before=m.hits;
    a.clock.singleStep(a.step);
    const tick=a.lab.simulationTick,armed=grants.find(g=>tick-g.tick>36&&g.item.hasRiposte(tick));
    if(armed&&!armedMaterial){
     a.lab.collapse();a.view.sync(a.lab,1,null);
     const mesh=a.view.footmen.weapons.get(armed.item),material=mesh.material;
     const s=armed.item.body.translation();a.view.camera.position.set(s.x+1.55,s.y+.65,s.z+2.15);
     a.view.controls.target.set(s.x,s.y,s.z);a.view.controls.update();
     const t=performance.now();a.view.render(t);const on=a.view.renderer.domElement.toDataURL(),draws=a.view.renderer.info.render.calls,level=material.emissiveIntensity;
     material.emissiveIntensity=0;a.view.render(t);const off=a.view.renderer.domElement.toDataURL();material.emissiveIntensity=level;
     armedMaterial={tick,color:material.emissive.getHex(),level,visible:on!==off,sameDraws:draws===a.view.renderer.info.render.calls};
    }
    if(hits.length){
     const x=hits[0],earned=grants.find(g=>g.owner===x.owner&&g.victim===x.victim&&g.tick<x.tick&&x.tick-g.tick<150);
     proof={...x,earned:earned?{tick:earned.tick,serial:earned.serial}:null,applied:health[x.victim]-m.health[x.victim],contacts:m.hits-before,stillArmed:a.lab.footmanWeapons.get(x.owner).sword.hasRiposte(tick)};
    }
   }
   reports.push({seed,grants:grants.length,parries:m.knightParries,ripostes:m.knightRiposteHits,armedMaterial,proof,repairs:a.lab.integrityRepairs});
   if(proof&&armedMaterial?.visible===false&&proof.applied>proof.damage&&m.knightRiposteHits===1&&a.lab.integrityRepairs===0)break;
  }
  return reports;
 });
 const found=data.find(x=>x.proof?.earned&&x.armedMaterial?.visible===false&&x.proof.applied>x.proof.damage&&x.ripostes===1&&!x.repairs);
 assert.ok(found,JSON.stringify(data));
 const {proof,armedMaterial}=found;
 assert.ok(proof.tick-proof.earned.tick<150&&proof.tick>proof.earned.tick);
 assert.notEqual(proof.serial,proof.earned.serial);assert.ok(proof.bonus>0&&proof.bonus<=4);
 assert.ok(Math.abs(proof.applied-proof.damage-proof.bonus)<1e-8);
 assert.equal(proof.contacts,1);assert.equal(proof.stillArmed,false);
 assert.equal(armedMaterial.color,0);assert.ok(armedMaterial.sameDraws);
 assert.deepEqual(errors,[]);
 console.log('ROYAL_RIPOSTE_BROWSER_OK',JSON.stringify(found));
}finally{await browser.close();}
