import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4693'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4694')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const evidence=process.env.AUDIT_KNIGHT_FRAMES;
if(evidence)await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const checks=[];
try{
 for(const [arena,touch,seed] of [['grid',false,42],['timber',true,167]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:String((seed-2654435761)>>>0),ffa:true,'render-quality':'50','remove-corpses':false})),{arena,seed});
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match,armor:()=>footmanArmor(lab)}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   const action=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
   await action('#team-red');await action('#add-footman');
   await page.evaluate(arena=>{const a=window.__audit,z=(arena==='timber'?-5:0)-2;a.place({x:0,y:a.lab.groundHeight(0,z),z},0);},arena);
   await action('#team-blue');await action('#add-footman');
   await page.evaluate(arena=>{const a=window.__audit,z=(arena==='timber'?-5:0)+2;a.place({x:0,y:a.lab.groundHeight(0,z),z},Math.PI);},arena);
   const result=await page.evaluate(async ({e,touch})=>{
    const {view,lab,clock,step,match,armor}=window.__audit,m=match(),p=armor();
    const {rotate,sub,v}=await import('/src/ragdoll.ts');
    if(lab.footmanWeapons.size!==2||p.attached(0).length!==10||p.attached(1).length!==10)throw Error('real duel scene setup');
    const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
    const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
    const median=a=>a.length?[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)/2)]:null;
    const byAttack=new Map(),types=new Map();
    const position=i=>lab.get('torso',i).body.translation();
    let clearContacts=0,oldDraw;
    let clip=null;
    for(let n=0;n<1250;n++){
     step();
     for(const [i,w] of lab.footmanWeapons){
      const f=m.fighters[i],move=f.knightMove;if(!f.striking||!move||move==='shove'||!w.sword.joint||!f.launchDir)continue;
      const t=position(i),line=f.launchDir,s=v(line.z,0,-line.x),side=dot(sub(w.sword.tip,t),s),forward=dot(w.sword.axis,line);
      const blade=rotate(v(1,0,0),w.sword.body.rotation()),want=move==='thrust'?s:move==='overhead'?v(0,-1,0):v(-s.x,0,-s.z),reference=cross(w.sword.axis,cross(want,w.sword.axis));
      const edge=Math.abs(dot(blade,reference))/Math.max(.001,Math.hypot(reference.x,reference.y,reference.z));
      const key=i+':'+f.serial;
      let a=byAttack.get(key);
      if(!a){a={tick:n,t,move,peak:0,depth:0,axis:[],side:[],edge:[],contact:false};byAttack.set(key,a);}
      const age=n-a.tick;
      a.peak=Math.max(a.peak,dot(sub(t,a.t),line));a.depth=Math.max(a.depth,dot(lab.get('torso',i).body.linvel(),line));
      if(age>=3&&age<=10){a.axis.push(forward);a.side.push(Math.abs(side));a.edge.push(edge);}
      const relevant=c=>lab.rigOwnerOfCollider(c.handle)===1-i||p.attached(1-i).some(piece=>piece.colliders.includes(c))||lab.footmanWeapons.get(1-i).shield.colliders.includes(c);
      if(!a.contact)lab.world.contactPairsWith(w.sword.collider,c=>{if(relevant(c))lab.world.contactPair(w.sword.collider,c,man=>{
       for(let k=0;k<man.numContacts();k++)if(man.contactImpulse(k)>=.8){a.contact=true;clearContacts++;}
      });});
      if(e&&!touch&&move==='slash'&&i===0&&!clip&&age===7){
       const b=position(1),center=v((b.x+t.x)/2,(b.y+t.y)/2,(b.z+t.z)/2);
       view.camera.position.set(center.x+3.1,center.y+1.33,center.z+2.6);view.controls.target.set(center.x,center.y,center.z);
       view.controls.update();view.clearImpacts();lab.collapse();view.sync(lab,1,null);view.render(1000);clip=view.renderer.domElement.toDataURL();oldDraw=view.renderer.info.render.calls;
      }
     }
     if(m.finished)break;
    }
    for(const a of byAttack.values()){
     if(!types.has(a.move))types.set(a.move,[]);
     types.get(a.move).push(a);
    }
    const metrics=Object.fromEntries([...types].map(([name,group])=>[name,{
     attempts:group.length,contacts:group.filter(x=>x.contact).length,
     peak:median(group.map(x=>x.peak)),depth:median(group.map(x=>x.depth)),
     axis:median(group.flatMap(x=>x.axis)),side:median(group.flatMap(x=>x.side)),edge:median(group.flatMap(x=>x.edge))
    }]));
    return {hits:m.hits,steel:m.knightSteelHits,parries:m.knightParries,shoves:m.knightShoveHits,clearContacts,repairs:lab.integrityRepairs,metrics,clip,oldDraw};
   },{e:Boolean(evidence),touch});
   if(evidence&&result.clip)await writeFile(join(evidence,'knight-'+arena+(version?'-candidate':'-before')+'.png'),Buffer.from(result.clip.split(',')[1],'base64'));
   assert.ok(result.repairs===0&&result.hits>0&&result.clearContacts>0&&result.parries>0);
   assert.ok(result.metrics.slash?.attempts>=3&&result.metrics.thrust?.attempts>=3&&result.metrics.overhead?.attempts>=3);
   console.log('KNIGHT_COMMITMENT_BROWSER',JSON.stringify({arena,touch,version,...result,clip:undefined}));
   pair.push(result);await page.close();
  }
  checks.push(pair);
 }
 for(const [a,b] of checks){
  assert.ok(b.metrics.slash.axis>a.metrics.slash.axis+.18,'the actual blade faces forward earlier in a committed cut');
  assert.ok(b.metrics.slash.depth>a.metrics.slash.depth+.16,'the fighter, not only the sword, moves into a cut');
  assert.ok(b.metrics.slash.side<a.metrics.slash.side,'tip is less far beside the Knight');
 }
 assert.ok(checks.reduce((x,[a,b])=>x+b.clearContacts-a.clearContacts,0)>=-5,'physical contact is not broadly traded away for a pose');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
