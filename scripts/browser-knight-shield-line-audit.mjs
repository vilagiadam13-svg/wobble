import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4695'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4696')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const checks=[];
try{
 for(const [arena,touch,seed] of [['grid',false,42],['timber',true,167]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1440,height:950}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:String((seed-2654435761)>>>0),ffa:true,'render-quality':'75','remove-corpses':false})),{arena,seed});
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
   const result=await page.evaluate(async()=>{
    const {view,lab,step,match,armor}=window.__audit,m=match(),p=armor();
    const {sub,add,v,mul}=await import('/src/ragdoll.ts');
    if(lab.footmanWeapons.size!==2||p.attached(0).length!==10||p.attached(1).length!==10)throw Error('real duel scene setup');
    const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
    const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
    const mag=a=>Math.hypot(a.x,a.y,a.z);
    const median=a=>a.length?[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)/2)]:null;
    const pos=i=>lab.get('torso',i).body.translation();
    const predict=(s,torso,dir,right)=>{
     const h=s.body.translation(),axis=s.axis,vel=s.body.linvel(),omega=s.body.angvel(),ahead=add(torso,mul(dir,.45));
     const pt=t=>{const arm=mul(axis,t),offset=mul(add(vel,cross(omega,arm)),.092),len=mag(offset);return add(add(h,arm),len>.55?mul(offset,.55/len):offset);};
     const lower=pt(.22),upper=pt(.90),delta=sub(upper,lower),a=dot(sub(lower,ahead),dir),b=dot(sub(upper,ahead),dir),len=b-a;
     const t=Math.abs(len)>.08?Math.max(0,Math.min(1,-a/len)):(Math.abs(a)<Math.abs(b)?0:1);
     const projected=sub(add(lower,mul(delta,t)),torso);
     if(dot(projected,dir)<.08||dot(projected,dir)>1.30||mag(projected)>1.70)return null;
     const lateral=Math.max(-.52,Math.min(.26,dot(projected,right)*.82-.06)),vertical=Math.max(-.44,Math.min(.41,projected.y*.77-.04));
     return {point:add(add(torso,mul(dir,.47)),add(mul(right,lateral),v(0,vertical,0))),lateral,vertical};
    };
    const stats={tests:0,tracked:0,forwardPositive:0,left:0,right:0,high:0,errors:[],parryEvents:[],unguarded:0},guards=new Map();
    const pending=[];
    for(const [i,w] of lab.footmanWeapons){
     const doDrive=w.drive.bind(w);
     w.drive=(target,strength,phase,guarded,variant,enemy,sword)=>{
      const f=m.fighters[i],g=f.knightGuard,attack=lab.footmanWeapons.get(1-i).sword;
      const t=pos(i),delta=sub(target,t),d=Math.hypot(delta.x,delta.z),dir=v(delta.x/d,0,delta.z/d),right=v(dir.z,0,-dir.x);
      if(g?.attacker===1-i&&g.expires>=lab.simulationTick&&f.action==='dodge'&&phase===undefined&&attack.joint){
       const key=i+':'+g.serial,known=guards.get(key)??{started:lab.simulationTick,i,minError:Infinity,ticks:0};
       const plan=predict(attack,t,dir,right);
       if(plan){
        pending.push({i,known,w,point:plan.point,before:mag(sub(w.shield.body.translation(),plan.point))});
        known.ticks++;stats.tests++;
        if(sword===attack){stats.tracked++;if(plan.lateral<-.19)stats.left++;if(plan.lateral>.04)stats.right++;if(plan.vertical>.10)stats.high++;}
       }
       guards.set(key,known);
      }else if(sword)stats.unguarded++;
      return doDrive(target,strength,phase,guarded,variant,enemy,sword);
     };
    }
    for(let n=0;n<1380;n++){
     pending.length=0;step();
     for(const q of pending){
      const after=mag(sub(q.w.shield.body.translation(),q.point));
      stats.errors.push(after);q.known.minError=Math.min(q.known.minError,after);
      if(after+.005<q.before)stats.forwardPositive++;
     }
     if(m.knightParries>stats.parryEvents.length){
      const winner=[...lab.footmanWeapons].find(([,w])=>w.sword.lastParryFlashTick===lab.simulationTick);
      if(!winner||!m.frameImpacts.some(h=>h.parry&&h.sound==='knight-parry'))throw Error('parry was not a real recorded contact');
      stats.parryEvents.push({tick:lab.simulationTick,unit:winner[0],x:winner[1].shield.current.p.x,y:winner[1].shield.current.p.y,z:winner[1].shield.current.p.z});
     }
     if(m.finished)break;
    }
    return {hits:m.hits,steel:m.knightSteelHits,parries:m.knightParries,ripostes:m.knightRiposteHits,repairs:lab.integrityRepairs,
     guards:guards.size,...stats,errors:undefined,medianError:median(stats.errors)};
   });
   assert.ok(result.repairs===0&&result.parries>=1&&result.tests>=22&&result.guards>=1);
   assert.equal(result.unguarded,0);
   if(version){assert.ok(result.tracked>=20&&result.forwardPositive>=5);assert.ok(result.left+result.right>=7);}
   else assert.equal(result.tracked,0);
   console.log('KNIGHT_SHIELD_LINE_BROWSER',JSON.stringify({arena,touch,version,...result}));
   pair.push(result);await page.close();
  }
  checks.push(pair);
 }
 assert.ok(checks.reduce((x,[a,b])=>x+b.parries-a.parries,0)>=0,'preserve real parries across paired scenes');
 assert.ok(checks.some(([a,b])=>b.medianError<a.medianError-.018),'physical plate gets closer to the incoming line');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
