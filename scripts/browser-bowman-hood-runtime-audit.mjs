import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {writeFile} from 'node:fs/promises';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4707'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4708')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['timber',false,42],['grid',true,167]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:String((seed-2654435761)>>>0),ffa:true,'render-quality':'50','remove-corpses':false})),{arena,seed});
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   const action=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
   await action('#team-red');await action('#add-bowman');
   await page.evaluate(arena=>{const a=window.__audit,z=(arena==='timber'?-5:0)-3;a.place({x:0,y:a.lab.groundHeight(0,z),z},0);},arena);
   await action('#team-blue');await action('#add-bowman');
   await page.evaluate(arena=>{const a=window.__audit,z=(arena==='timber'?-5:0)+3;a.place({x:0,y:a.lab.groundHeight(0,z),z},Math.PI);},arena);
   const report=await page.evaluate(async()=>{
    const {view,lab,clock,step,match}=window.__audit,m=match();
    const {rotate,inv,sub,v}=await import('/src/ragdoll.ts');
    if(m.bows.units.size!==2)throw Error('real placed Bowman fixture rejected');
    const trace=[],seen=new Set();let shot=null,stuck=null,anyWindup=false,portrait=null,hood=null;
    for(let i=0;i<750;i++){
     clock.singleStep(step);
     const state=m.bows.units.get(0);
     if(state.draw>.65&&!anyWindup){
      anyWindup=true;
      const p=lab.get('torso',0).body.translation();
      view.camera.position.set(p.x+2.6,p.y+.83,p.z+3.1);view.controls.target.set(p.x,p.y-.12,p.z);
      view.controls.update();view.sync(lab,1,null);view.render(1100);
      portrait=view.renderer.domElement.toDataURL();
      const mesh=view.bowmen.units.get(0).root.getObjectByName('hood-crown'),g=mesh.geometry,colors=g.getAttribute('color');
      g.computeBoundingBox();const {min,max}=g.boundingBox;
      const unique=new Set();
      for(let j=0;j<colors.count;j++)unique.add([colors.getX(j),colors.getY(j),colors.getZ(j)].join(','));
      hood={width:max.x-min.x,depth:max.z-min.z,colors:unique.size,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};
     }
     if(!shot&&state.shots===1){
      const arrow=m.bows.arrows.find(x=>x.owner===0);
      if(!arrow)throw Error('must have launched the real arrow');
      shot={tick:lab.simulationTick,point:arrow.point,direction:arrow.direction,velocity:arrow.velocity};
     }
     if(!shot)continue;
     const age=lab.simulationTick-shot.tick;
     const arrow=m.bows.arrows.find(x=>x.owner===0);
     if(arrow?.stuck&&!stuck)stuck={tick:lab.simulationTick,point:arrow.point,direction:arrow.direction};
     if(age<=15){
      const torso=lab.get('torso',0).body,hand=lab.get('right hand',0).body;
      const wrist=rotate(sub(hand.translation(),torso.translation()),inv(torso.rotation()));
      const palm=rotate(v(0,-1,0),hand.rotation());
      view.sync(lab,1,null);
      const kit=view.bowmen.units.get(0),forward=v(0,0,1),bow=kit.weapon.getWorldQuaternion(kit.weapon.quaternion.clone());
      const axis=rotate(forward,bow);
      trace.push({age,wrist,palm,align:axis.x*shot.direction.x+axis.y*shot.direction.y+axis.z*shot.direction.z,nocked:kit.arrow.visible,
       phase:state.release?lab.simulationTick-state.release.tick:null});
     }
     if(stuck&&age>15)break;
    }
    const a=lab.get('torso',0).body.translation();
    view.camera.position.set(a.x+2.9,a.y+1.12,a.z+3.1);view.controls.target.set(a.x,a.y-.12,a.z);
    view.controls.update();view.render(1100);
    return {shot,trace,stuck,repairs:lab.integrityRepairs,anyWindup,hp:m.health,draws:view.renderer.info.render.calls,portrait,hood};
   });
   assert.ok(report.anyWindup&&report.shot&&report.stuck&&report.repairs===0&&report.draws>0);
   assert.ok(report.trace.every(x=>!x.nocked),'follow-through is never a second nocked arrow');
   const file=Buffer.from(report.portrait.split(',')[1],'base64');
   assert.ok(file.length>10000);
   await writeFile('../wobble-bowman-hood-'+arena+'-'+(version?'after':'before')+'.png',file);
   delete report.portrait;
   const middle=report.trace.filter(x=>x.age>=3&&x.age<=8);
   const depth=Math.min(...middle.map(x=>x.wrist.z)),align=middle.reduce((s,x)=>s+x.align,0)/middle.length;
   console.log('BOW_RELEASE_FOLLOW_THROUGH_BROWSER',JSON.stringify({arena,touch,version,depth,align,wristZ:middle.map(x=>+x.wrist.z.toFixed(3)),...report,trace:undefined}));
   pair.push({...report,depth,align});await page.close();
  }
  const [a,b]=pair;
  assert.deepEqual(b.shot,a.shot,'visual port preserves original launch');
  assert.deepEqual(b.trace,a.trace,'visual port preserves all sampled simulated wrist and bow poses');
  assert.deepEqual(b.stuck,a.stuck,'visual port preserves the same physical landing');
  assert.deepEqual(a.hp,b.hp);
  assert.ok(b.hood.width>.64&&b.hood.depth>.70&&b.hood.colors>=10&&b.hood.depth>a.hood.depth);
  assert.ok(b.hood.draws-a.hood.draws<=4,'only new shoe mounts may cost extra draws');

 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
