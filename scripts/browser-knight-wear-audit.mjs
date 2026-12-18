import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4699',process.env.AUDIT_URL||'http://127.0.0.1:4700'].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [rev,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('console',m=>{if(m.type()==='error'&&m.text().includes('THREE.WebGLProgram'))errors.push(m.text());});
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:1640531537,ffa:false,'render-quality':'75'})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,lab,step,view,place,rapier:RAPIER,armor:()=>footmanArmor(lab)}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#add-footman').tap();else await page.locator('#add-footman').click();
   const proof=await page.evaluate(async()=>{
    const {clock,lab,step,view,place,rapier,armor}=window.__audit;
    place({x:0,y:0,z:0},0);if(lab.dummyCount!==1)throw Error('real catalog placement failed');
    const kit=lab.footmanWeapons.get(0);
    for(const p of lab.parts)p.body.setBodyType(rapier.RigidBodyType.Fixed,true);
    for(const w of [kit.sword,kit.shield])w.body.setBodyType(rapier.RigidBodyType.Fixed,true);
    const plates=armor(),visor=plates.pieces(0).find(p=>p.id==='faceplate'),head=lab.get('head'),hp=head.body.translation();
    const aim={x:.075*visor.scale.x,y:-.12*visor.scale.y,z:.36*visor.scale.z};
    const origin={x:hp.x+aim.x,y:hp.y+aim.y,z:hp.z+aim.z};
    const sample=async()=>{
     const cuts=[];
     lab.collapse();view.sync(lab,1,null);view.clearImpacts();
     for(const [name,d] of [['close',1.72],['wide',6.9]]){
      view.camera.position.set(origin.x+.17*d,origin.y+.08*d,origin.z+d);
      view.controls.target.set(origin.x,origin.y,origin.z);view.controls.update();view.lastFrame=1000;view.render(1000);
      const canvas=view.renderer.domElement,url=canvas.toDataURL(),x=.5*canvas.width,y=.5*canvas.height;
      const image=await createImageBitmap(await(await fetch(url)).blob()),copy=document.createElement('canvas');
      copy.width=canvas.width;copy.height=canvas.height;const ctx=copy.getContext('2d');ctx.drawImage(image,0,0);
      const pixels=Array.from(ctx.getImageData(Math.round(x-40),Math.round(y-40),80,80).data);
      cuts.push({name,draws:view.renderer.info.render.calls,pixels});
     }
     return cuts;
    };
    const first=await sample();
    const projectile=lab.world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(origin.x,origin.y,origin.z+.65)
     .setLinvel(0,0,-4.3).setCcdEnabled(true).setGravityScale(0));
    const collider=lab.world.createCollider(rapier.ColliderDesc.ball(.045).setMass(.95).setRestitution(.12),projectile);
    let impact=null;
    for(let i=0;i<100;i++){
     clock.singleStep(step);
     const hit=plates.contacts.find(h=>h.id==='faceplate'&&h.source.handle===collider.handle);
     if(hit&&visor.marks.length){impact={id:hit.id,impulse:hit.impulse,speed:hit.speed};break;}
    }
    lab.world.removeRigidBody(projectile);
    if(!impact||!visor.attached)throw Error('did not solve an actual armor-scuff impact');
    const second=await sample(), worn=view.footmen.armor.get(visor).mesh;
    return {impact,marks:visor.marks,damage:visor.damage,attached:visor.attached,repairs:lab.integrityRepairs,
     wearChild:!!worn.getObjectByName('impact-scuffs'),scenes:first.map((a,i)=>{
      const b=second[i];let changed=0,lightened=0,darkened=0;
      for(let j=0;j<a.pixels.length;j+=4){
       const difference=(b.pixels[j]+b.pixels[j+1]+b.pixels[j+2]-a.pixels[j]-a.pixels[j+1]-a.pixels[j+2])/3;
       if(Math.abs(difference)>3)changed++;
       if(difference>7)lightened++;
       if(difference< -7)darkened++;
      }
      return {name:a.name,pristineDraws:a.draws,wornDraws:b.draws,changed,lightened,darkened};
     })};
   });
   assert.equal(proof.repairs,0);assert.ok(proof.impact.impulse>.8&&proof.marks.length>0&&proof.attached);
   console.log('KNIGHT_WEAR_BROWSER',JSON.stringify({touch,rev,...proof}));pair.push(proof);await page.close();
  }
  const [a,b]=pair;
  assert.deepEqual({impact:a.impact,marks:a.marks,damage:a.damage},{impact:b.impact,marks:b.marks,damage:b.damage});
  assert.equal(b.wearChild,false);
  for(let i=0;i<b.scenes.length;i++){
   const old=a.scenes[i],current=b.scenes[i];
   assert.ok(current.changed>4&&current.lightened>3,'actual camera catches brushed wear');
   assert.ok(current.lightened>old.lightened&&current.darkened<old.darkened,'brighter scuffs without the darkest decal pixels');
   assert.equal(current.wornDraws,current.pristineDraws,'no extra render submission for wear');
   assert.equal(current.wornDraws,old.wornDraws-1,'the former decal added a draw');
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
