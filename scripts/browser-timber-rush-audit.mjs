import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4366'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4367')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const [phone,seed] of [[false,42],[true,167],[false,7]])for(const [version,url] of origins.entries()){
  const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__rushAudit={view,lab,clock,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','timber');await page.selectOption('#render-quality','50');
  await page.locator('#advanced').evaluate(el=>el.open=true);
  await page.locator('#randomize').uncheck();
  await page.locator('#seed').fill(String((seed-2654435761)>>>0));
  await page.locator('#reset').click();await page.locator('#ffa').uncheck();
  await page.locator('#remove-corpses').uncheck();await page.locator('#physical-damage').check();
  await page.evaluate(()=>{
   const a=window.__rushAudit;a.clock.advance=()=>0;a.clock.setPaused(true);
   a.view.camera.position.set(0,12,10);a.view.controls.target.set(0,.1,-4);a.view.controls.update();
  });
  const click=selector=>phone?page.locator(selector).tap():page.locator(selector).click();
  async function spawn(team,x,z,count){
   await click('#team-'+team);await click('#add-dummy');
   for(let j=0;j<6;j++)await click(team==='red'?'#place-right':'#place-left');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const where=await page.evaluate(({x,z})=>{
    const a=window.__rushAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(x,a.lab.groundHeight(x,z),z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },{x,z});
   if(phone)await page.touchscreen.tap(where.x,where.y);else{await page.mouse.click(where.x,where.y);await page.keyboard.press('KeyF');}
   await page.waitForFunction(n=>window.__rushAudit.lab.dummyCount===n,count);
  }
  await spawn('red',-4,-4.45,1);await spawn('blue',4,-3.55,2);await click('#mode-grab');
  await page.evaluate(()=>{const a=window.__rushAudit;for(let i=0;i<120;i++)a.step();});
  await page.locator('#ffa').check();
  const result=await page.evaluate(()=>{
   const a=window.__rushAudit,l=a.lab,m=a.match(),cs=a.controllers,points=()=>cs.map(c=>l.get('pelvis',c.unit).body.translation());
   const from=points(), feet=cs.map(c=>['left foot','right foot'].map(n=>l.get(n,c.unit)));
   function contact(p){
    let grounded=false,impulse=0;
    l.world.contactPair(p.collider,l.ground,(r,f)=>{
     if(r.normal().y*(f?-1:1)>-.48)return;
     for(let k=0;k<r.numSolverContacts();k++)if(r.solverContactDist(k)<.035)grounded=true;
     for(let k=0;k<r.numContacts();k++)if(r.contactDist(k)<.035)impulse+=Math.max(0,r.contactImpulse(k));
    });
    return {grounded,impulse};
   }
   let p1=null,p2=null,taps=0,steps=0,maxGap=0,firstHit=null,fades=[];
   const recent=cs.map(()=>-100),verifiableContact=cs.map(()=>-100),previousImpulse=cs.map(()=>0),state=cs.map(c=>c.state);
   for(let n=0;n<850;n++){
    a.step();
    for(const h of m.frameImpacts)if(h.victim!==undefined)recent[h.victim]=n;
    if(m.hits&&firstHit===null)firstHit=n;
    for(const p of l.parts)l.world.contactPairsWith(p.collider,other=>{
     const q=l.rigPartOfCollider(other.handle);
     if(!q||q.unit===p.unit||other.handle<=p.collider.handle)return;
     let impulse=0;
     l.world.contactPair(p.collider,other,r=>{for(let k=0;k<r.numContacts();k++)impulse+=Math.max(0,r.contactImpulse(k));});
     if(impulse>1){verifiableContact[p.unit]=verifiableContact[q.unit]=n;previousImpulse[p.unit]=previousImpulse[q.unit]=impulse;}
    });
    const valid=cs.map(c=>m.alive(c.unit));
    const q=feet.flatMap((two,i)=>{
     const c=cs[i],phase=Math.floor(c.gait*2),part=(c.gait*2)%1,planned=part>.08&&part<.91;
     if(c.state==='fallen'&&state[i]!=='fallen'&&valid[i])fades.push({unit:i,tick:n,recent:n-recent[i],contact:n-verifiableContact[i],impulse:previousImpulse[i]});
     state[i]=c.state;steps+=Number(c.walking&&valid[i]);
     return two.map((p,j)=>({...contact(p),stance:c.walking&&valid[i]&&(!planned||phase%2!==j)}));
    });
    for(let i=0;i<q.length;i++)if(p1&&p2&&p2[i].stance&&p1[i].stance&&q[i].stance&&p2[i].grounded&&!p1[i].grounded&&q[i].grounded&&q[i].impulse>.2)taps++;
    [p2,p1]=[p1,q];maxGap=Math.max(maxGap,l.currentGap);
   }
   l.collapse();a.view.sync(l,1,null);a.view.render(performance.now());
   return {from,final:points(),steps,taps,firstHit,hits:m.hits,fades,maxGap,repairs:l.integrityRepairs,draws:a.view.renderer.info.render.calls};
  });
  assert.ok(result.repairs===0&&result.draws>0&&result.firstHit!==null&&result.steps>100,JSON.stringify(result));assert.deepEqual(errors,[]);
  console.log('TIMBER_RUSH_BROWSER',JSON.stringify({seed,phone,version,...result}));
  rows.push(result);await page.close();
 }
 for(let i=0;i<rows.length;i+=2){
  const [old,next]=rows.slice(i,i+2);
  assert.deepEqual(old.from,next.from);
  assert.ok(next.taps/next.steps<old.taps/old.steps,JSON.stringify({old,next}));
  assert.ok(next.firstHit-old.firstHit<48,'do not win stability by stalling the approach');
  const unforced=r=>r.fades.filter(f=>f.recent>32&&f.contact>32).length;
  assert.ok(unforced(next)<=unforced(old),'no new unforced falls in the matched browser fight');
 }
 console.log('TIMBER_RUSH_BROWSER_OK');
}finally{await browser.close();}
