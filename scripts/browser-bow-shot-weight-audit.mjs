import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4843');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['timber',false,42],['grid',true,167]]){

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
   const report=await page.evaluate(()=>{
    const {lab,clock,step,match}=window.__audit,m=match(),launch=m.bows.launch.bind(m.bows),advance=m.bows.advance.bind(m.bows);
    const shots=[],impacts=[];
    m.bows.launch=(owner,point,aim)=>{
     const left=lab.get('left hand',owner).body,right=lab.get('right hand',owner).body,r=right.translation(),o=left.translation();
     const pull=(point.x-r.x)*aim.x+(point.y-r.y)*aim.y+(point.z-r.z)*aim.z;
     const l=left.linvel(),t=lab.get('torso',owner).body.linvel();
     shots.push({owner,pull,sway:Math.hypot(l.x-t.x,l.y-t.y,l.z-t.z),tick:lab.simulationTick,origin:o});
     return launch(owner,point,aim);
    };
    m.bows.advance=cb=>advance((owner,part,p,d,speed)=>{
     const torso=lab.get('torso',part.unit).body,pelvis=lab.get('pelvis',part.unit).body;
     const t=torso.linvel(),v=pelvis.linvel(),before=m.arrowHits;
     cb(owner,part,p,d,speed);
     const projected=(body,start)=>{const a=body.linvel();return (a.x-start.x)*d.x+(a.y-start.y)*d.y+(a.z-start.z)*d.z;};
     if(m.arrowHits>before)impacts.push({owner,victim:part.unit,zone:part.def.name,torso:projected(torso,t),pelvis:projected(pelvis,v),tick:lab.simulationTick,damage:m.lastDamage});
    });
    let lodged=false;
    for(let i=0;i<720;i++){
     clock.singleStep(step);lodged ||= m.bows.arrows.some(a=>a.stuck);
     if(impacts.length>=2&&shots.length>=3)break;
    }
    return {shots,impacts,lodged,repairs:lab.integrityRepairs};
   });
   assert.ok(report.shots.length>=2&&report.impacts.length>0&&report.lodged);
   assert.ok(report.shots.every(x=>x.pull>=.22));
   assert.ok(report.impacts.every(x=>x.torso>.035&&x.pelvis>.015&&x.damage<=24));
   assert.equal(report.repairs,0);
   console.log('REAL_BOW_DRAW_AND_JOLT',JSON.stringify({arena,touch,...report}));
   await page.close();
 }

 assert.deepEqual(errors,[]);
}finally{await browser.close();}
