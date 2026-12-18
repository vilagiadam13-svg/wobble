import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40392');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],results=[];
const kits={plain:'add-dummy',footman:'add-footman',bowman:'add-bowman',powder:'add-powder'};
const cases=[
  [false,'plain',42,'left stair'],[true,'plain',42,'left front'],[false,'plain',42,'right stair'],
  [false,'footman',927,'left stair'],[true,'footman',71,'left front'],[true,'footman',71,'right stair'],
  [false,'bowman',167,'left stair'],[false,'powder',167,'right stair'],
  [true,'footman',71,'right stair',true],[false,'powder',167,'right stair',true]
 ].filter(([,kind,,name,deep])=>!process.env.AUDIT_CASE||process.env.AUDIT_CASE===kind+':'+name+(deep?':deep':''));
try{
 for(const [touch,kind,seed,name,deep=false] of cases){
  const scenario={name,kind,touch,seed,deep};
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(seed=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:String((seed-2654435761)>>>0),'render-quality':'50',ffa:false})),seed);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  const grade=GALLERY_GRADES.find(g=>g.name===name);
  const a=gradePoint(grade,1.15),b=gradePoint(grade,-.09),start={...a,y:0},top={...b,y:grade.high.y};
  const heading=Math.atan2(top.x-start.x,top.z-start.z);
  if(deep)Object.assign(top,{x:16.1,z:-3.9});
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  const project=async(point)=>{
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   return page.evaluate(({x,y,z})=>{
    const {view}=window.__audit;
    view.camera.position.set(x+.38,y+9.4,z+.55);view.controls.target.set(x,y,z);view.controls.update();view.camera.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect(),q=view.camera.position.clone().set(x,y,z).project(view.camera);
    return {x:r.left+(q.x+1)*r.width/2,y:r.top+(1-q.y)*r.height/2};
   },point);
  };
  const canvas=async point=>{const p=await project(point); if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);};
  await click(kits[kind]);
  const turns=Math.round(heading/(Math.PI/12));for(let i=0;i<Math.abs(turns);i++)await click(turns>0?'place-right':'place-left');
  await canvas(start);if(!touch)await page.keyboard.press('KeyF');
  const status=await page.locator('#placement-status').textContent();
  if(!await page.evaluate(()=>window.__audit.lab.dummyCount===1)){
   console.log('GALLERY_PLACE_FAILED',JSON.stringify({...scenario,start,top,status,turns}));
   results.push(false);await page.close();continue;
  }
  await click('mode-grab');
  await page.evaluate(()=>{for(let i=0;i<45;i++)window.__audit.step();});
  for(const [leg,destination] of [['up',top],['down',start]]){
   await click('mode-goal');
   await canvas(destination);
   const g=await page.evaluate(()=>window.__audit.goal());
   if(!g||Math.hypot(g.x-destination.x,g.z-destination.z)>.25||Math.abs(g.y-destination.y)>.45){
    console.log('GALLERY_GOAL_FAILED',JSON.stringify({...scenario,leg,destination,g}));results.push(false);break;
   }
   const proof=await page.evaluate(async({leg,grade})=>{
    const {lab,step,controllers,match,goal}=window.__audit,m=match(),actor=controllers[0],g=goal();
    const start=lab.get('pelvis',0).body.translation(),knight=lab.footmanWeapons.get(0);
    let arrival=0,dist=Infinity,fallen=0,last=actor.state,grounded=0,gap=Infinity,maxCross=0,mid=0;
    const dx=grade.low.x-grade.high.x,dz=grade.low.z-grade.high.z,len=Math.hypot(dx,dz);
    const {TIMBER,RIGHT_LOOKOUT}=await import('/src/arena-layout.ts');
    const eave=grade.name==='right stair'?TIMBER.blocks.flatMap((b,i)=>
     b.p.x===RIGHT_LOOKOUT.x&&b.p.z===RIGHT_LOOKOUT.z&&['tower-roof-base','tower-roof'].includes(b.tag)?[lab.staticColliders[i]]:[]):[];
    if(grade.name==='right stair'&&eave.length!==2)throw Error('Two right roof colliders required');
    const head=lab.get('head',0).body;
    const contacts=Object.create(null);let maxEaveRun=0,eaveRun=0,stoppedAtEave=0,maxDuck=0,maxRoofDepth=0;
    for(let i=1;i<=1800;i++){
     step();const p=lab.get('pelvis',0).body.translation();
     if(actor.state==='fallen'&&last!=='fallen')fallen++;if(actor.footGroundMask)grounded++;last=actor.state;
     dist=Math.hypot(p.x-g.x,p.z-g.z);gap=Math.abs(p.y-g.y-1.10);
     const along=((p.x-grade.high.x)*dx+(p.z-grade.high.z)*dz)/len;
     const nearEave=eave.length&&p.y>3.5&&p.x>13.7&&p.z>-6.7;
     let atEave=false;
     if(nearEave)for(let j=0;j<head.numColliders();j++)for(const [k,roof] of eave.entries()){
      let touching=false;
      lab.world.contactPair(head.collider(j),roof,m=>{
       for(let n=0;n<m.numSolverContacts();n++){
        const d=m.solverContactDist(n);
        if(d<=0){touching=true;maxRoofDepth=Math.max(maxRoofDepth,-d);}
       }
      });
      if(touching){contacts[k]=(contacts[k]||0)+1;atEave=true;}
     }
     eaveRun=atEave?eaveRun+1:0;maxEaveRun=Math.max(maxEaveRun,eaveRun);
     if(atEave&&!actor.walking)stoppedAtEave++;
     maxDuck=Math.max(maxDuck,actor.duckDepth??0);
     if(along>=grade.flat+.2&&along<len-.4&&(leg==='up'?p.y>1.45:p.y>g.y+.35&&p.y<grade.high.y+1.15)){
      mid++;maxCross=Math.max(maxCross,Math.abs((p.x-grade.high.x)*dz-(p.z-grade.high.z)*dx)/len);
     }
     const inLowPassage=leg==='up'&&eave.length&&actor.duckDepth>.25&&actor.footGroundMask!==0&&p.y-g.y>.47&&
      Math.abs(lab.supportHeight(p.x,p.z,p.y-.18)-g.y)<.18;
     if(dist<.9&&(gap<.47||inLowPassage)){arrival=i;break;}
    }
    const p=lab.get('pelvis',0).body.translation();
    return {g,start,p,arrival,dist,gap,mid,maxCross,fallen,grounded,contacts,maxEaveRun,stoppedAtEave,maxDuck,maxRoofDepth,hp:m.health[0],hits:m.physicalHits,repairs:lab.integrityRepairs,knightGear:knight?!!(knight.sword.joint?.isValid()&&knight.shield.joint?.isValid()):null};
   },{leg,grade});
   const promptFinish=name!=='right stair'||leg!=='up'||proof.arrival<=900;
   const duckUsed=name!=='right stair'||leg!=='up'||proof.maxDuck>.25;
   // Short sliding contact is a real solid eave, not a snag. Require
   // timely passage, shallow manifold depth and no sustained pinning.
   const clearedRoof=duckUsed&&proof.maxRoofDepth<.085&&proof.stoppedAtEave<12;
   const ok=!!proof.arrival&&promptFinish&&clearedRoof&&proof.mid>25&&proof.maxCross<grade.width/2+.3&&proof.fallen===0&&proof.hp===100&&proof.hits===0&&proof.repairs===0&&(kind!=='footman'||proof.knightGear);
   console.log('TIMBER_GALLERY_ROUNDTRIP',JSON.stringify({...scenario,leg,ok,...proof}));
   results.push(ok);if(!proof.arrival)break;
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
 assert.ok(cases.length,'at least one known scenario required');
 assert.equal(results.length,cases.length*2,'all grades, both directions, must finish');
 assert.ok(results.every(Boolean));
}finally{await browser.close();}
