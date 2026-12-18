import RAPIER from '@dimforge/rapier3d-compat';
import {RIGHT_LOOKOUT,TIMBER} from './arena-layout.ts';
import {surfaceFrame,terrainLanding,terrainDrive,TERRAIN_GAIT} from './terrain-locomotion.ts';
import {FIXED_DT} from './clock.ts';
import {ArenaNavigation,lowObstacleAhead,lowObstacleHeightAhead} from './arena-navigation.ts';
import {add,inv,mul,rotate,sub,v,type Connection,type Part,type RagdollLab,type V} from './ragdoll.ts';

type ControllerHeadPhase={world:RagdollLab['world'];tick:number;active:boolean;positions:(V|undefined)[]};
const controllerHeadPhases=new WeakMap<RagdollLab,ControllerHeadPhase>();
// A controller applies loads and joint targets, but does not solve or
// move a rig. Only share these original Rapier samples across that loop.
export function withControllerHeadPositions<T>(lab:RagdollLab,stepControllers:()=>T):T{
 let phase=controllerHeadPhases.get(lab);
 if(!phase||phase.world!==lab.world){
  phase={world:lab.world,tick:lab.simulationTick,active:false,positions:[]};
  controllerHeadPhases.set(lab,phase);
 }
 if(phase.active)return stepControllers();
 phase.active=true;phase.tick=lab.simulationTick;
 try{return stepControllers();}finally{phase.active=false;phase.positions.length=0;}
}
function controllerHeadPosition(lab:RagdollLab,head:Part){
 const phase=controllerHeadPhases.get(lab);
 if(!phase?.active||phase.world!==lab.world||phase.tick!==lab.simulationTick)return head.body.translation();
 return phase.positions[head.unit]??(phase.positions[head.unit]=head.body.translation());
}
export type BalanceState='passive'|'balancing'|'fallen'|'recovering';
type Phase='stand'|'tuck'|'rise';
type Options={combatFootSupport?:boolean;enabled?:boolean;recoveryEnabled?:boolean;strength?:number;walkPace?:number;grabbed?:boolean;grabbedPart?:Part|null;idle?:boolean;goal?:V|null;manualGoal?:boolean;combatTarget?:V|null;defensiveLean?:V|null;pickup?:V|null;brawlPose?:'ready'|'engaged'|'stagger'|null};
type MotorBinding={jointConfigureMotorPosition:(h:number,axis:number,pos:number,stiffness:number,damping:number)=>void;jointConfigureMotorModel:(h:number,axis:number,model:number)=>void};
type LegMotor='hip'|'knee'|'ankle';
const HINGE_AXES=[3] as const,SPHERICAL_AXES=[3,4,5] as const;
type Motor={joint:Connection;role:string;raw:MotorBinding;axes:readonly number[];side:number;onRight:boolean;chain:string;leg:LegMotor|undefined;arm:boolean;rightWrist:boolean;kp:number;kd:number;lastTargets:number[];lastGain:number;yieldGain:number};
const PROFILES:Record<string,[number,number]>={
 spine:[240,28],hip:[300,30],knee:[330,32],ankle:[160,20],
 shoulder:[65,12],elbow:[65,12],wrist:[28,7],neck:[32,9]
};
const POSE:Record<Phase,Record<string,number>>={
 stand:{spine:0,hip:-.055,knee:.11,ankle:-.055,shoulder:.04,elbow:-.17,wrist:0},
 tuck:{spine:.16,hip:-1.05,knee:1.7,ankle:-.4,shoulder:-.85,elbow:-1.0,wrist:0},
 rise:{spine:.03,hip:-.20,knee:.4,ankle:-.20,shoulder:-.28,elbow:-.35,wrist:0}
};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b));
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const bound=(a:V,max:number)=>{const n=norm(a);return n>max?mul(a,max/n):a;};
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const normalized=(a:V)=>{const n=norm(a);return n>1e-8?mul(a,1/n):v(0,1,0);};
const up=(p:Part)=>rotate(v(0,1,0),p.body.rotation());

// Right lookout's standing eave crosses the corner of the elevated route.
// Sample the actual fascia and roof hull ahead of the head, not an imaginary
// floor and not a collision exemption. The original deck/roof stay solid.
const rightRoofIndex=(tag:string)=>TIMBER.blocks.findIndex(b=>b.p.x===RIGHT_LOOKOUT.x&&b.p.z===RIGHT_LOOKOUT.z&&b.tag===tag);
const lookoutFascia=rightRoofIndex('tower-roof-base'),lookoutRoof=rightRoofIndex('tower-roof');
const LOOKOUT_MAX_DUCK=.54;
const lookoutSamples=[[0,0],[-.43,0],[.43,0],[0,-.43],[0,.43],[-.31,-.31],[.31,-.31],[-.31,.31],[.31,.31]] as const;
function lookoutDuck(lab:RagdollLab,p:V,head:V,floor:number,loaded:boolean){
 const origin=v(p.x,floor+.14,p.z),ray=new RAPIER.Ray(origin,v(0,1,0));
 const fascia=lab.staticColliders[lookoutFascia],roof=lab.staticColliders[lookoutRoof],standingCrown=loaded?2.54:2.40;
 let bottom=Infinity;
 for(let i=0;i<=lookoutSamples.length;i++){
  const sample=lookoutSamples[i];
  // The head centre also moves fore and aft during a loaded stride.
  origin.x=sample?p.x+sample[0]:head.x;origin.z=sample?p.z+sample[1]:head.z;
  // This flat fascia is lower than the roof hull everywhere. Once one
  // probe finds its underside there is no tighter overhead limit.
  const eave=fascia?.castRay(ray,2.54,true)??-1;
  if(eave>=0)return clamp(standingCrown-(eave+.14),0,LOOKOUT_MAX_DUCK);
  const t=roof?.castRay(ray,2.54,true)??-1;
  if(t>=0)bottom=Math.min(bottom,t+.14);
 }
 return clamp(standingCrown-bottom,0,LOOKOUT_MAX_DUCK);
}

export class ActiveRagdollController{
 readonly unit:number;
 state:BalanceState='balancing';strength=1;supportCount=0;footGroundMask=0;bracing=false;
 private navigation=new ArenaNavigation();private lastGridLowHop:{point:V;goal:V;tick:number}|null=null;private hopCooldown=0;private longLoadedApproach=false;private duckDepth=0;hops=0;private lab:RagdollLab;private pelvis:Part;private torso:Part;private head:Part;private feet:Part[];private hands:Part[];private members:Part[];
 private motors:Motor[];private downTime=0;private phaseTime=0;private stableTime=0;private lastGain=-1;private age=0;private idleWeight=0;private gaze=0;private gazePitch=0;private held:Part|null=null;private reaching=false;handSupportCount=0;private idleEnabled=true;walking=false;catchingStep=false;private catchTime=0;private catchGoal:V|null=null;private gait=0;private walkWeight=0;private swingIndex=-1;private heading=0;private walkSpeed=0;private boxing=false;private brawlPose:Options['brawlPose']=null;private swingNormal:V=v(0,1,0);private swingStart:V|null=null;private swingEnd:V|null=null;private stepFoot:V|null=null;private stepPhase=0;private swingClearance=0;private swingPlanPhase=-1;private swingSupportLost=0;private settleFoot=-1;private settleTime=0;
 constructor(lab:RagdollLab,unitIndex=0){
  this.lab=lab;this.unit=unitIndex;
  this.pelvis=lab.get('pelvis',unitIndex);this.torso=lab.get('torso',unitIndex);this.head=lab.get('head',unitIndex);
  this.feet=[lab.get('left foot',unitIndex),lab.get('right foot',unitIndex)];
  this.hands=[lab.get('left hand',unitIndex),lab.get('right hand',unitIndex)];
  this.members=lab.parts.filter(p=>p.unit===unitIndex);
  this.motors=[];
  for(const j of lab.joints){
   if(j.a.unit!==unitIndex)continue;
   const role=j.def.name.split(' ').pop()!,profile=PROFILES[role];if(!profile)continue;
   const raw=(j.joint as unknown as {rawSet:MotorBinding}).rawSet;
   const axes=j.def.limits?HINGE_AXES:SPHERICAL_AXES;
   const name=j.def.name,onLeft=name.startsWith('left'),onRight=name.startsWith('right ');
   const leg=/^(hip|knee|ankle)$/.test(role)?role as LegMotor:undefined;
   const arm=/^(shoulder|elbow|wrist)$/.test(role);
   const chain=onLeft||onRight?name.split(' ')[0]+' '+(leg?'leg':'arm'):role==='neck'?'head':'torso';
   for(const axis of axes)raw.jointConfigureMotorModel(j.joint.handle,axis,0);
   this.motors.push({joint:j,role,raw,axes,side:onLeft?-1:1,onRight,chain,leg,arm,rightWrist:name==='right wrist',kp:profile[0],kd:profile[1],lastTargets:[],lastGain:Infinity,yieldGain:1});
  }
 }
 get label(){if(this.bracing)return 'Bracing';if(this.catchingStep)return 'Catching balance';return this.state==='passive'?'Passive':this.state==='fallen'?'Down':this.state==='recovering'?'Trying to stand':this.supportCount?'Balancing':'Airborne';}
 get tiltDegrees(){return Math.acos(clamp(Math.min(up(this.pelvis).y,up(this.torso).y),-1,1))*180/Math.PI;}
 reset(){this.navigation.reset();this.lastGridLowHop=null;this.hopCooldown=0;this.longLoadedApproach=false;this.duckDepth=0;this.settleFoot=-1;this.settleTime=0;this.bracing=false;this.catchingStep=false;this.catchTime=0;this.catchGoal=null;this.state='balancing';this.downTime=this.phaseTime=this.stableTime=0;this.supportCount=0;this.footGroundMask=0;this.walking=false;this.gait=0;this.walkWeight=0;this.swingIndex=-1;}
 // Switch permanently to passive anatomical constraints on defeat.
 goLimp(){
  this.bracing=false;this.duckDepth=0;this.catchingStep=false;this.catchTime=0;this.catchGoal=null;
  this.boxing=false;this.brawlPose=null;this.walking=false;this.walkWeight=0;this.walkSpeed=0;this.swingIndex=-1;this.idleWeight=0;
  this.lab.makeLimp(this.unit);
  this.lastGain=0;this.state='passive';this.supportCount=0;this.footGroundMask=0;this.handSupportCount=0;this.reaching=false;this.held=null;this.settleFoot=-1;this.settleTime=0;this.navigation.reset();
 }
 private contact(p:Part){
  const g=this.lab.ground;if(!g)return false;
  let grounded=false;
  if(this.lab.arena!=='timber'){
   this.lab.world.contactPair(p.collider,g,m=>{for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<.035)grounded=true;});
   if(grounded)return true;
  }
  // Ground and elevated surfaces use the same upward-normal test. An
  // underside/side contact must never receive the pelvis' downward load.
  this.lab.world.contactPairsWith(p.collider,other=>{
   if(grounded)return;
   const body=other.parent();if(!body)return;
   if(!body.isFixed()){
    // A settled, low corpse can provide real upward shoe support just
    // like a small movable obstacle. Do not treat other living rigs,
    // carried corpses, wall-side contacts or airborne feet as ground.
    if(!p.def.name.endsWith('foot')||!this.lab.limpUnits.size)return;
    const owner=this.lab.rigOwnerOfCollider(other.handle);
    if(owner===undefined||owner===this.unit||!this.lab.limpUnits.has(owner)||this.lab.sinkingUnits.has(owner))return;
    const pos=p.body.translation(),floor=this.lab.supportHeight(pos.x,pos.z,pos.y+.12);
    if(pos.y-floor>.80)return;
   }else if(this.lab.arena!=='timber')return;
   this.lab.world.contactPair(p.collider,other,(m,flip)=>{
    const normal=m.normal();if(normal.y*(flip?-1:1)>-.48)return;
    for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<.035)grounded=true;
   });
  });
  return grounded;
 }
 private chain(p:Part|null){if(!p)return '';const n=p.def.name,side=n.split(' ')[0];if(side!=='left'&&side!=='right')return n;return side+' '+(/foot|shin|thigh/.test(n)?'leg':'arm');}
 private updateGaze(goal?:V|null){
  const q=this.torso.body.rotation(),time=this.age+this.unit*1.73;
  let yaw=.43*Math.sin(time*.49)+.12*Math.sin(time*.19+1.1),pitch=.065*Math.sin(time*.71);
  if((this.walking||this.boxing)&&goal){
   // During directed movement the goal completely overrides idle glances.
   const head=controllerHeadPosition(this.lab,this.head),d=rotate(v(goal.x-head.x,0,goal.z-head.z),inv(q));
   yaw=clamp(Math.atan2(d.x,d.z),-.94,.94);
   pitch=clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z))+.045,-.38,.38);
  }else{
   const p=this.torso.body.translation();
   let nearest:V|null=null,best=36;
   for(const map of this.lab.units){
    const other=map.get('head');if(!other||other.unit===this.unit)continue;
    const position=controllerHeadPosition(this.lab,other),x=position.x-p.x,y=position.y-p.y,z=position.z-p.z,dist=x*x+y*y+z*z;
    if(dist<best){best=dist;nearest=position;}
   }
   if(nearest){
    const head=controllerHeadPosition(this.lab,this.head),d=rotate(sub(nearest,head),inv(q));
    const glance=.85+.15*Math.sin(time*.31);
    yaw=clamp(Math.atan2(d.x,d.z),-.82,.82)*glance;
    pitch=clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),-.24,.24);
   }
  }
  const follow=(this.walking||this.boxing)?.14:.055;this.gaze+=(yaw-this.gaze)*follow;this.gazePitch+=(pitch-this.gazePitch)*follow;
 }
 // The three joint motors in one leg all consume the same inverse
 // kinematics pose and surface query. Joint motor configuration does not
 // move the bodies until the solver runs, after this controller step.
 private walkingLegPose(i:number,side:number,swing:boolean){
  const foot=this.feet[i],p=this.pelvis.body.translation(),pelvisRotation=this.pelvis.body.rotation(),terrain=this.lab.arena==='timber';
  const point=swing&&this.stepFoot?this.stepFoot:foot.body.translation();
  const ankleOffset=terrain?rotate(v(0,.10,-.075),foot.body.rotation()):v(0,.10,-.075);
  const local=rotate(sub(add(point,ankleOffset),p),inv(pelvisRotation));
  const y=Math.max(.24,-local.y-.02),z=this.brawlPose?clamp(local.z,-.56,.56):local.z;
  const a=.55,b=.45,d=clamp(Math.hypot(y,z),.24,a+b-.005);
  const knee=Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1));
  const hip=-Math.atan2(z,y)-Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
  const groundNormal=terrain?(swing?this.swingNormal:surfaceFrame(this.lab,point.x,point.z,point.y+.13).normal):v(0,1,0);
  const localNormal=rotate(groundNormal,inv(pelvisRotation));
  const solePitch=terrain?Math.atan2(localNormal.z,localNormal.y):0;
  return {hip:clamp(hip,-1.25,.65),knee:clamp(knee,.10,1.7),ankle:clamp(-hip-knee+solePitch,-.69,.69),roll:terrain?clamp(Math.atan2(local.x-(side*.16),y),-.32,.32):0};
 }
 private pose(phase:Phase,gain:number,blend=0,airborneStagger=false,duckLean=0){
  let leftLeg:ReturnType<ActiveRagdollController['walkingLegPose']>|undefined,rightLeg:typeof leftLeg;
  const chain=this.chain(this.held),time=this.age+this.unit*1.73;
  const standing=phase==='stand',w=standing?this.idleWeight:0,gaitWeight=standing?this.walkWeight:0;
  // These values do not change while configuring this rig's motors.
  const knight=this.lab.footmanWeapons.get(this.unit),bat=!!this.lab.weapons.get(this.unit)?.joint;
  const fist=!!this.lab.fists.get(this.unit)?.joint;
  const leftSwing=Math.sin(time*1.33-1.4),rightSwing=Math.sin(time*1.33+1.4);
  const leftSlow=Math.sin(time*.53-2),rightSlow=Math.sin(time*.53+2);
  const gaitWave=gaitWeight>.001||this.brawlPose&&standing&&this.walking?Math.sin(this.gait*Math.PI*2):0;
  for(const m of this.motors){
   const side=m.side;
   // Equipping and dropping weapons can rebuild the wrist as a different
   // joint type, so only its immutable classification is reused.
   const axes=m.joint.def.limits?HINGE_AXES:SPHERICAL_AXES;if(m.axes!==axes){m.axes=axes;m.lastTargets=[];for(const axis of m.axes)m.raw.jointConfigureMotorModel(m.joint.joint.handle,axis,0);}
   const yielding=chain===m.chain||(chain==='pelvis'||chain==='torso')&&m.role==='spine';
   const targetGain=yielding?.10:1;
   m.yieldGain+= (targetGain-m.yieldGain)*(yielding?.50:.075);
   if(Math.abs(m.yieldGain-targetGain)<.002)m.yieldGain=targetGain;
   let angle=(POSE[phase][m.role]??0)*(1-blend)+(POSE.stand[m.role]??0)*blend,yaw=0,roll=0;
   const swingLeg=this.swingIndex===(side<0?0:1);
   const swing=side<0?leftSwing:rightSwing,slow=side<0?leftSlow:rightSlow;
   if(m.role==='neck'){const attention=Math.max(w,gaitWeight,this.boxing?1:0);angle=this.gazePitch*attention;yaw=this.gaze*attention;roll=.045*slow*w;}
   if(m.role==='shoulder'){
    angle+=w*(.11*swing+.07*slow);
    roll=side*(.10+.055*slow)*w;
    yaw=.065*Math.sin(time*.81+side)*w;
    if(phase!=='stand'){roll=side*.19*(1-blend);}
   }
   if(m.role==='elbow')angle-=w*(.10+.085*swing+.04*slow);
   if(m.role==='wrist')angle+=w*(.095*Math.sin(time*1.8+side)+.035*slow);
   if(gaitWeight>.001){
    const armSwing=gaitWave*(side<0?1:-1);
    if(m.leg&&this.walking){
     const leg=side<0?(leftLeg??=this.walkingLegPose(0,side,swingLeg)):(rightLeg??=this.walkingLegPose(1,side,swingLeg));
     angle+=(leg[m.leg]-angle)*gaitWeight;
     if(m.role==='hip')roll=leg.roll*gaitWeight;
    }
    if(m.role==='shoulder'){angle+=gaitWeight*(.11+.42*armSwing);roll+=side*gaitWeight*.10;}
    if(m.role==='elbow')angle-=gaitWeight*(.30+.13*armSwing);
    if(m.role==='wrist')angle+=gaitWeight*.08*armSwing;
   }
   const swingGain=airborneStagger&&m.leg ? .38 : gaitWeight>.1&&swingLeg&&m.leg ? .42 : 1;
   if(this.boxing&&phase==='stand'){
    if(m.role==='shoulder'){angle=-.85;roll=side*.16;yaw=0;}
    if(m.role==='elbow')angle=-.95;
    if(m.role==='wrist')angle=0;
   }
   if(this.brawlPose&&phase==='stand'){
    const pump=this.walking?gaitWave*(side<0?1:-1)*.14:0;
    if(m.role==='shoulder'){angle=.025+pump;roll=side*.045;yaw=0;}
    if(m.role==='elbow')angle=-.20-pump*.20;
    if(m.role==='wrist')angle=0;
   }
   const armGain=m.arm?(this.brawlPose==='ready'?1.8:this.brawlPose==='engaged'?.48:this.brawlPose==='stagger'?.30:this.boxing?.24:1):1;
   const firmWrist=bat&&m.rightWrist;
   const armed=(fist||!!knight?.sword.joint)&&m.rightWrist;
   if(firmWrist){angle=0;yaw=0;roll=0;}
   if(m.role==='spine'){if(this.reaching)angle=.36;else if(standing&&duckLean)angle+=duckLean;}
   const drivenArm=(bat&&(this.brawlPose==='engaged'||this.brawlPose==='ready')||!!knight?.sword.joint&&this.brawlPose==='engaged')&&phase==='stand'&&m.onRight&&(m.role==='shoulder'||m.role==='elbow');
   const knightArm=phase==='stand'&&m.arm&&!!(side<0?knight?.shield.joint:knight?.sword.joint);
   const reachArm=this.reaching&&m.onRight&&m.arm;
   const g=gain*m.yieldGain*swingGain*(reachArm?.10:firmWrist?4.5:armed?.10:knightArm?.13:drivenArm?.13:armGain)*(m.role==='neck'&&(this.walking||this.boxing)?4:1);
   const targets=[angle,yaw,roll];
   if(m.lastTargets.length&&targets.every((t,i)=>Math.abs(t-m.lastTargets[i])<.0015)&&Math.abs(g-m.lastGain)<.003)continue;
   for(const axis of m.axes)m.raw.jointConfigureMotorPosition(m.joint.joint.handle,axis,targets[axis-3],m.kp*g,m.kd*Math.sqrt(g));
   m.lastTargets=targets;m.lastGain=g;
  }
 }
 // A ready stance is a body-space hand pose, not just a pair of angular
 // motor targets. Track the rotating torso and damp relative motion, so
 // the hands do not lag and swing sideways whenever the body turns.
 private readyArms(strength:number){
  const q=this.torso.body.rotation(),p=this.torso.body.translation(),vel=this.torso.body.linvel(),omega=this.torso.body.angvel();
  for(let k=0;k<2;k++){
   const knight=this.lab.footmanWeapons.get(this.unit);
   if(k===1&&(this.lab.weapons.get(this.unit)?.joint||this.lab.fists.get(this.unit)?.joint||knight?.sword.joint)||k===0&&knight?.shield.joint)continue;
   const side=k===0?-1:1,hand=this.hands[k],h=hand.body.translation();
   const phase=this.gait*Math.PI*2*-side;
   const pump=this.walking?.115*Math.sin(phase):0;
   const local=v(side*.43,-.72+Math.abs(pump)*.12,.055+pump);
   const target=add(p,rotate(local,q));
   const offset=sub(h,p),relative=sub(hand.body.linvel(),add(vel,cross(omega,offset)));
   const force=bound(sub(mul(sub(target,h),310),mul(relative,24)),145*strength);
   const impulse=mul(force,FIXED_DT);
   hand.body.applyImpulse(impulse,true);
   // Internal actuator reaction at the same world point conserves net
   // linear and angular impulse; no fixed anchor or kinematic attachment.
   this.torso.body.applyImpulseAtPoint(mul(impulse,-1),h,true);
  }
 }
 private braceFall(strength:number){
  // Bounded internal actuators, no teleports or extra world-space lift.
  const p=this.torso.body.translation(),vel=this.torso.body.linvel(),tilt=up(this.torso);
  const drift=v(vel.x+tilt.x*1.1,0,vel.z+tilt.z*1.1);
  const forward=norm(drift)>.1?normalized(drift):normalized(v(tilt.x,0,tilt.z+.001));
  const right=v(forward.z,0,-forward.x);
  const armed=!!(this.lab.weapons.get(this.unit)?.joint||this.lab.fists.get(this.unit)?.joint);
  for(let k=0;k<2;k++){
   if(k===1&&armed)continue;
   const hand=this.hands[k],h=hand.body.translation(),side=k===0?-1:1;
   const target=add(p,add(mul(forward,.43),add(mul(right,side*.30),v(0,-.55,0))));
   const relative=sub(hand.body.linvel(),add(vel,cross(this.torso.body.angvel(),sub(h,p))));
   const impulse=mul(bound(sub(mul(sub(target,h),290),mul(relative,15)),105*strength),FIXED_DT);
   hand.body.applyImpulse(impulse,true);
   this.torso.body.applyImpulseAtPoint(mul(impulse,-1),h,true);
  }
 }
 private steadyHead(goal:V,strength:number){
  // Head orientation is defined in world space: eyes forward, horizon level.
  // Counteract the body reaction with an equal and opposite angular impulse.
  const h=this.head,q=h.body.rotation(),p=controllerHeadPosition(this.lab,h);
  const yaw=Math.atan2(goal.x-p.x,goal.z-p.z);
  const desired=normalized(v(Math.sin(yaw),-.045,Math.cos(yaw)));
  const forward=rotate(v(0,0,1),q),headUp=up(h);
  const right=normalized(cross(v(0,1,0),desired)),desiredUp=cross(desired,right);
  let error=add(cross(forward,desired),cross(headUp,desiredUp));
  if(norm(error)<.01&&forward.x*desired.x+forward.y*desired.y+forward.z*desired.z<-.8)error=v(0,1,0);
  const omega=sub(h.body.angvel(),this.torso.body.angvel());
  const torque=bound(sub(mul(error,24),mul(omega,3.8)),30*strength);
  const impulse=mul(torque,FIXED_DT);
  h.body.applyTorqueImpulse(impulse,true);this.torso.body.applyTorqueImpulse(mul(impulse,-1),true);
 }
 private com(){
  // Keep the same world samples, per-axis arithmetic and accumulation
  // order, but don't form two transient vector sums for every body.
  let mass=0,x=0,y=0,z=0,vx=0,vy=0,vz=0;
  for(const part of this.members){
   const b=part.body,m=b.mass();mass+=m;
   const p=part===this.head?controllerHeadPosition(this.lab,part):b.translation();x+=p.x*m;y+=p.y*m;z+=p.z*m;
   const vel=b.linvel();vx+=vel.x*m;vy+=vel.y*m;vz+=vel.z*m;
  }
  // Armor already contributes to the owning body; attached weapons retain
  // their own center-of-mass sample, not the housing's geometric origin.
  const equipment=this.lab.footmanWeapons.get(this.unit);
  if(equipment)for(const item of [equipment.sword,equipment.shield])if(item.joint){
   const b=item.body,m=b.mass();mass+=m;
   const p=b.worldCom();x+=p.x*m;y+=p.y*m;z+=p.z*m;
   const vel=b.linvel();vx+=vel.x*m;vy+=vel.y*m;vz+=vel.z*m;
  }
  const invMass=1/mass;
  return {mass,p:v(x*invMass,y*invMass,z*invMass),velocity:v(vx*invMass,vy*invMass,vz*invMass)};
 }
 private midpoint(contacts:Part[]){
  let x=0,y=0,z=0;
  for(const f of contacts){const p=f.body.translation();x+=p.x;y+=p.y;z+=p.z;}
  const scale=1/contacts.length;
  return v(x*scale,y*scale,z*scale);
 }
 // A bounded gameplay posture assist; only available while the body contacts the floor.
 // Do not directly alter transforms or add any net linear impulse to the ragdoll.
 private align(part:Part,target:V,kp:number,kd:number,cap:number){
  const current=up(part),angle=Math.acos(clamp(current.x*target.x+current.y*target.y+current.z*target.z,-1,1));
  let axis=cross(current,target);
  if(norm(axis)<1e-5&&angle>1)axis=rotate(v(1,0,0),part.body.rotation());
  const error=mul(normalized(axis),angle);
  const omega=part.body.angvel();
  const torque=bound(v(kp*error.x-kd*omega.x,0,kp*error.z-kd*omega.z),cap);
  part.body.applyTorqueImpulse(mul(torque,FIXED_DT),true);
 }
 // Leg/arm support is an equal-and-opposite actuator pair, not a force against a fixed
 // anchor. Real foot/hand contacts must carry its reaction. Strength caps every impulse.
 private support(body:Part,contacts:Part[],force:V,maxForce:number,shareStanceLoad=false){
  if(!contacts.length)return;
  const impulse=mul(bound(force,maxForce),FIXED_DT),reaction=mul(impulse,-1/contacts.length);
  body.body.applyImpulse(impulse,true);
  for(const foot of contacts){
   if(!shareStanceLoad){foot.body.applyImpulse(reaction,true);continue;}
   // Route only the excess vertical reaction into the same physically
   // linked leg. Preserve complete equal/opposite force and keep traction
   // on the actual grounded shoe, not a fictional ground attachment.
   const soleY=Math.max(reaction.y,-foot.body.mass()*6);
   foot.body.applyImpulse(v(reaction.x,soleY,reaction.z),true);
   if(soleY!==reaction.y){
    // Share load along the same line of action as the original sole
    // impulse, so overall force AND its moment remain unchanged.
    this.lab.get(foot.def.name.replace('foot','shin'),this.unit).body.applyImpulseAtPoint(v(0,reaction.y-soleY,0),foot.body.worldCom(),true);
   }
  }
 }
 step(options:Options={}){
  const enabled=options.enabled??true,recoveryEnabled=options.recoveryEnabled??true,grabbed=options.grabbed??!!options.grabbedPart;
  this.bracing=false;this.brawlPose=options.brawlPose??null;this.reaching=false;
  if(this.lab.limpUnits.has(this.unit)){if(this.state!=='passive')this.goLimp();return;}
  this.lab.timberCombatFeet(this.unit,!!options.combatFootSupport&&enabled&&!grabbed);
  this.boxing=!!options.combatTarget&&!options.grabbed&&!options.grabbedPart&&this.state==='balancing'&&enabled;this.held=options.grabbedPart??null;this.idleEnabled=options.idle??true;this.age+=FIXED_DT;
  const strength=clamp(options.strength??this.strength,.25,2);this.strength=strength;
  if(!enabled){this.catchingStep=false;this.catchTime=0;this.catchGoal=null;this.walking=false;this.walkWeight=0;this.walkSpeed=0;this.swingIndex=-1;this.idleWeight=0;if(this.state!=='passive'||this.lastGain!==0)this.pose('stand',0);this.lastGain=0;this.state='passive';this.supportCount=0;this.footGroundMask=0;return;}
  if(this.state==='passive')this.reset();
  this.lastGain=strength;
  const heldChain=this.chain(this.held),legHeld=heldChain.endsWith(' leg');
  let feet=this.feet.filter(f=>this.contact(f)&&this.chain(f)!==heldChain);this.supportCount=feet.length;this.footGroundMask=(feet.includes(this.feet[0])?1:0)|(feet.includes(this.feet[1])?2:0);this.handSupportCount=0;
  const pelvis=this.pelvis.body.translation(),torso=this.torso.body.translation();
  const floor=this.lab.arena==='timber'?(feet.length?feet.reduce((sum,f)=>{const p=f.body.translation();return sum+this.lab.supportHeight(p.x,p.z,p.y+.10);},0)/feet.length:this.lab.supportHeight(pelvis.x,pelvis.z,pelvis.y+.15)):0;
  const terrain=this.lab.arena==='timber';
  const knight=this.lab.footmanWeapons.get(this.unit),loaded=!!(knight?.sword.joint||knight?.shield.joint),loadedTerrain=loaded&&terrain;
  const localGround=terrain?this.lab.supportHeight(pelvis.x,pelvis.z,pelvis.y-.40):floor;
  const hipHeight=pelvis.y-(terrain?Math.min(floor,localGround+.20):floor),torsoHeight=torso.y-(terrain?Math.min(floor,localGround+.20):floor);
  const upright=Math.min(up(this.pelvis).y,up(this.torso).y);
  const nearLookout=terrain&&Math.abs(localGround-RIGHT_LOOKOUT.y)<.15&&Math.abs(pelvis.x-RIGHT_LOOKOUT.x)<2.35&&Math.abs(pelvis.z-RIGHT_LOOKOUT.z)<2.35;
  const duck=nearLookout&&this.state==='balancing'&&!grabbed&&!options.pickup&&this.brawlPose!=='stagger'&&upright>.52
   ?lookoutDuck(this.lab,pelvis,controllerHeadPosition(this.lab,this.head),localGround,loaded):0;
  if(this.duckDepth||duck){const d=duck-this.duckDepth;this.duckDepth+=clamp(d,-.023,.047);if(this.duckDepth<.001)this.duckDepth=0;}
  // Lower through the existing planted-foot load controller. Do not
  // disable collisions or treat a falling, dragged or staggered rig as ducking.
  const plantedDuck=feet.length>0&&upright>.54&&!grabbed&&this.brawlPose!=='stagger'?this.duckDepth:0;
  const down=(!options.pickup&&hipHeight<.69-plantedDuck*.31)||(torsoHeight<1.10&&upright<.55);
  const stable=feet.length>0&&hipHeight>1.0&&torsoHeight>1.38&&upright>.88;
  // Combat-only, and only during a genuine descending, severe tilt.
  this.bracing=!!this.brawlPose&&!grabbed&&this.state==='balancing'&&upright<.55&&upright>-.35&&torsoHeight>.70&&torsoHeight<1.65&&this.torso.body.linvel().y<-.65;
  if(this.bracing){this.brawlPose='stagger';this.boxing=false;}
  if(grabbed){this.state='balancing';this.downTime=this.phaseTime=this.stableTime=0;}
  else if(this.state==='balancing'){
   this.downTime=down?this.downTime+FIXED_DT:0;
   if(this.downTime>.28){this.bracing=false;this.state='fallen';this.phaseTime=0;}
  }
  if(this.state==='fallen'){
   this.walking=false;this.walkWeight=0;this.walkSpeed=0;this.swingIndex=-1;
   this.pose('stand',.12*strength);
   if(!recoveryEnabled)return;
   this.phaseTime+=FIXED_DT;
   if(this.phaseTime<.45)return;
   this.state='recovering';this.phaseTime=this.stableTime=0;
  }
  const recovering=this.state==='recovering';
  if(recovering&&!recoveryEnabled){this.state='fallen';this.phaseTime=0;this.pose('stand',.12*strength);return;}
  if(recovering){
   this.phaseTime+=FIXED_DT;
   this.stableTime=stable?this.stableTime+FIXED_DT:0;
   if(this.stableTime>.45){this.reset();}
   else if(this.phaseTime>7){this.state='fallen';this.phaseTime=0;this.pose('stand',.12*strength);return;}
  }
  const com=this.com(),gravity=Math.max(0,this.lab.gravity);
  // Brief recovery goal after a genuine horizontal shove. Reuse the physical
  // stepping controller; don't teleport feet or add an airborne correction.
  this.catchTime=Math.max(0,this.catchTime-FIXED_DT);
  const horizontal=v(com.velocity.x,0,com.velocity.z),speed=norm(horizontal);
  const eligible=!options.goal&&!grabbed&&!recovering&&!this.bracing&&this.state==='balancing'&&upright>.73&&hipHeight>.85&&gravity>.1;
  if(!eligible){this.catchTime=0;this.catchGoal=null;}
  else if(this.catchTime===0&&feet.length&&speed>2.25){
   const dir=normalized(horizontal);this.catchGoal=add(v(pelvis.x,0,pelvis.z),mul(dir,1.10));this.catchTime=.44;
  }
  this.catchingStep=this.catchTime>0&&!!this.catchGoal;
  const rawGoal=options.goal??(this.catchingStep?this.catchGoal:null);
  this.hopCooldown=Math.max(0,this.hopCooldown-FIXED_DT);
  const tryStalledHop=!!options.manualGoal&&!terrain&&!loaded&&!options.combatTarget&&!options.pickup&&!grabbed&&!recovering&&
   !this.lab.weapons.get(this.unit)?.joint&&!this.lab.fists.get(this.unit)?.joint;
  if(this.lastGridLowHop&&(!tryStalledHop||!rawGoal))this.lastGridLowHop=null;
  const direct=rawGoal?normalized(v(rawGoal.x-pelvis.x,0,rawGoal.z-pelvis.z)):v(0,0,1);
  const plannedRoute=options.goal&&!grabbed&&!recovering?this.navigation.steer(this.lab,pelvis,options.goal,FIXED_DT,this.unit,loadedTerrain&&!!options.manualGoal&&!options.combatTarget&&!options.pickup):rawGoal;
  const lowAhead=options.goal&&!options.pickup&&!grabbed&&!recovering?lowObstacleHeightAhead(this.lab,this.unit,pelvis,direct,terrain?floor:undefined):0;
  const facing=rotate(v(0,0,1),this.pelvis.body.rotation());
  const blockedLow=lowAhead>0&&plannedRoute===rawGoal&&speed<.38&&facing.x*direct.x+facing.z*direct.z>.70&&hipHeight>.88;
  const hop=options.walkPace!==0&&!!options.goal&&(!plannedRoute||Math.hypot(plannedRoute.x-pelvis.x,plannedRoute.z-pelvis.z)<.30||blockedLow)&&!grabbed&&!recovering&&!this.bracing&&this.state==='balancing'&&feet.length===2&&upright>.88&&gravity>1&&this.hopCooldown===0&&(options.pickup?lowObstacleAhead(this.lab,this.unit,pelvis,direct,terrain?floor:undefined):lowAhead>0);
  if(hop){
   // A small ground-reaction impulse, once per grounded obstacle encounter.
   // No teleporting, and no repeated airborne acceleration.
   // If a deliberate Grid crossing is still pinned beside the same
   // low corpse after a real hop, give the next grounded push a little
   // more horizontal reach. Leave the first hop, height, contacts,
   // loaded gear and terrain combat gait alone.
   let farther=false;
   if(tryStalledHop&&blockedLow&&rawGoal){
    const last=this.lastGridLowHop,tick=this.lab.simulationTick;
    if(last&&tick-last.tick<=165&&last.goal.x===rawGoal.x&&last.goal.y===rawGoal.y&&last.goal.z===rawGoal.z){
     const x=pelvis.x-last.point.x,z=pelvis.z-last.point.z;
     // A rig pushed backward is falling back, not inching over the same
     // low obstacle. Do not send it straight back into that contact.
     farther=x*direct.x+z*direct.z>.07&&x*x+z*z<.22*.22;
    }
    this.lastGridLowHop={point:pelvis,goal:{...rawGoal},tick};
   }
   // On a manual Grid crossing, the held gear makes very high passive
   // obstacles harder to clear. Add only a little vertical clearance to
   // the existing planted hop, without pushing farther or changing combat.
   const armorClearance=!!options.manualGoal&&loaded&&!terrain&&!options.combatTarget&&!options.pickup&&blockedLow
    ?Math.min(.065,Math.max(0,lowAhead-.49)*.95):0;
   const velocity=add(mul(direct,blockedLow?(farther?1.61:1.35):.85),v(0,Math.sqrt(2*gravity*((blockedLow?.34:.30)+armorClearance)),0));
   for(const p of this.members)p.body.applyImpulse(mul(velocity,p.body.mass()),true);
   this.hops++;this.hopCooldown=1.25;
  }
  const route=hop?rawGoal:plannedRoute;
  if(!options.goal||grabbed||recovering)this.navigation.reset();
  const goal=route,detouring=!!goal&&!!options.goal&&goal!==options.goal,delta=goal?sub(goal,pelvis):v(0,0,0),distance=Math.hypot(delta.x,delta.z);
  const face=detouring?goal:options.combatTarget??goal;
  const canWalk=options.walkPace!==0&&!!goal&&!grabbed&&!this.bracing&&!recovering&&this.state==='balancing'&&hipHeight>(terrain?.70-plantedDuck*.35:.85)&&upright>(terrain?.64:.73)&&gravity>.1;
  this.walking=canWalk&&distance>(options.pickup?.28:detouring?.25:this.walking?.65:.85);
  const forward=rotate(v(0,0,1),this.pelvis.body.rotation());
  let yawError=0;
  if((this.walking||this.boxing)&&face){
   this.heading=Math.atan2(face.x-pelvis.x,face.z-pelvis.z)+(this.boxing&&!this.walking?(this.lab.weapons.get(this.unit)?.turnOffset??0):0);yawError=Math.atan2(Math.sin(this.heading-Math.atan2(forward.x,forward.z)),Math.cos(this.heading-Math.atan2(forward.x,forward.z)));
  }
  const rush=!!this.brawlPose&&this.brawlPose!=='stagger'&&!!options.combatTarget;
  const moving=this.walking&&(this.catchingStep||Math.abs(yawError)<(rush?1.12:.75));
  const travelHeading=this.walking&&(options.combatTarget||this.catchingStep)?Math.atan2(delta.x,delta.z):this.heading;
  this.walkSpeed=moving?(detouring?Math.min(1.05,Math.max(.35,distance*.9)):rush?Math.min(1.90,Math.max(.55,(distance-.35)*1.48)):Math.min(1.15,Math.max(.12,(distance-.5)*.95))):0;
  // A loaded knight takes deliberately shorter, steadier steps on uneven ground.
  if(loadedTerrain)this.walkSpeed*=.90;
  if(options.walkPace!==undefined&&options.walkPace<1)this.walkSpeed*=options.walkPace;
  if(plantedDuck)this.walkSpeed*=1-plantedDuck*.20;
  this.walkWeight+=( (this.walking?1:0)-this.walkWeight)*.08;
  if(this.walking){
   const old=this.swingIndex;
   // On terrain, make slightly longer support phases; do not advance a new swing when both shoes are airborne.
   this.gait+=(terrain&&!feet.length?0:FIXED_DT)*(terrain?(rush?1.04:.88):(rush?1.32+.25*Math.min(1,this.walkSpeed/1.90):.90+.24*Math.min(1,this.walkSpeed/1.15)));
   const phase=this.gait%1,local=(phase*2)%1,planPhase=Math.floor(this.gait*2);
   this.swingIndex=local>.08&&local<.91?(phase<.5?0:1):-1;
   // Do not repeatedly pick a new landing position when the actual
   // stance contact briefly flickers. Restrict this to direct, stable
   // ground-level combat travel; gallery transitions, recovery, pickup
   // and corpse stepping retain the original behavior.
   const retainPlan=terrain&&rush&&!detouring&&!options.pickup&&!this.catchingStep&&lowAhead===0&&upright>.82&&
    Math.abs(floor-this.lab.groundHeight(pelvis.x,pelvis.z))<.10&&
    Math.abs((rawGoal?.y??0)-this.lab.groundHeight(rawGoal?.x??pelvis.x,rawGoal?.z??pelvis.z))<.18;
   const planned=this.swingIndex;
   // Only lift a new swing leg if the other foot has a real floor contact.
   // If support is lost, discard the stale landing target immediately.
   if(this.swingIndex>=0&&!feet.includes(this.feet[1-this.swingIndex]))this.swingIndex=-1;
   if(this.swingIndex>=0){
    const foot=this.feet[this.swingIndex],stance=this.feet[1-this.swingIndex];
    const resume=retainPlan&&this.swingPlanPhase===planPhase&&this.swingSupportLost>0&&this.swingSupportLost<=3;
    this.swingSupportLost=0;
    if((old!==this.swingIndex&&!resume)||!this.swingStart||!this.swingEnd||this.swingPlanPhase!==planPhase){
     this.swingPlanPhase=planPhase;
     const dir=v(Math.sin(travelHeading),0,Math.cos(travelHeading));
     const side=(this.swingIndex===0?-1:1)*(loadedTerrain?.20:.18);
     this.swingStart=foot.body.translation();
     this.swingClearance=lowObstacleHeightAhead(this.lab,this.unit,pelvis,dir,terrain?floor:undefined);
     // World-space landing target: do not drag the target along with the torso.
     this.swingEnd=add(v(pelvis.x,.105,pelvis.z),add(v(Math.cos(this.heading)*side,0,-Math.sin(this.heading)*side),mul(dir,(rush?Math.min(.50,.10+this.walkSpeed*.28):.075+this.walkSpeed*.43)*(loadedTerrain?.95:1))));
     if(terrain){
      // Keep every proposed step within leg reach, shortening on sharp rises.
      const maxY=floor+TERRAIN_GAIT.stepUp;
      let landing=terrainLanding(this.lab,foot.def.size,this.swingEnd.x,this.swingEnd.z,this.heading,maxY);
      for(let attempt=0;attempt<3&&landing.y-(floor+.105)>TERRAIN_GAIT.stepUp;attempt++){
       this.swingEnd.x=(this.swingEnd.x+pelvis.x)*.5;this.swingEnd.z=(this.swingEnd.z+pelvis.z)*.5;
       landing=terrainLanding(this.lab,foot.def.size,this.swingEnd.x,this.swingEnd.z,this.heading,maxY);
      }
      this.swingEnd.y=landing.y;this.swingNormal=landing.normal;
     }
    }
    this.stepPhase=clamp((local-.08)/.83,0,1);
    const u=this.stepPhase,ease=u*u*(3-2*u);
    this.stepFoot=add(mul(this.swingStart,1-ease),mul(this.swingEnd,ease));
    const startFloor=this.lab.arena==='timber'?this.lab.supportHeight(this.swingStart.x,this.swingStart.z,this.swingStart.y+.12):0;
    this.stepFoot.y=(terrain?this.swingStart.y:startFloor+.105)*(1-ease)+this.swingEnd.y*ease+Math.max(terrain?.32:rush?.27:.24,Math.min(.48,this.swingClearance+.10))*Math.sin(Math.PI*u);
    if(this.lab.arena==='timber'){
     const clearance=terrainLanding(this.lab,foot.def.size,this.stepFoot.x,this.stepFoot.z,this.heading,floor+.40).y;
     // A rising bump between endpoints must not intersect the swing arc.
     this.stepFoot.y=Math.max(this.stepFoot.y,clearance+.065*Math.sin(Math.PI*u));
    }
    if(feet.includes(stance))feet=feet.filter(f=>f!==foot);
   }else{
    // Never drive a swing or assume support during the missing contact.
    this.stepFoot=null;
    if(retainPlan&&planned>=0&&this.swingPlanPhase===planPhase&&this.swingStart&&this.swingEnd&&this.swingSupportLost<3)this.swingSupportLost++;
    else{this.swingStart=this.swingEnd=null;this.swingPlanPhase=-1;this.swingSupportLost=0;}
   }
  }else{this.swingIndex=-1;this.swingStart=this.swingEnd=this.stepFoot=null;this.swingPlanPhase=-1;this.swingSupportLost=0;}
  if(!this.walking&&this.walkWeight<.002){this.walkWeight=0;this.gait=0;}
  // Replant an overextended foot after combat/locomotion ends. Only one
  // foot moves, with actual support under the other leg.
  if(this.walking||grabbed||recovering||this.boxing||upright<.83||options.pickup){this.settleFoot=-1;this.settleTime=0;}
  else if(feet.length===2&&this.settleFoot<0){const q=this.pelvis.body.rotation();for(let k=0;k<2;k++){const a=rotate(sub(this.feet[k].body.translation(),pelvis),inv(q));if(Math.abs(a.x-(k===0?-.16:.16))>.26||Math.abs(a.z-.075)>.32){this.settleFoot=k;this.settleTime=0;break;}}}
  if(this.settleFoot>=0){this.settleTime+=FIXED_DT;if(this.settleTime>.36||!feet.includes(this.feet[1-this.settleFoot])){this.settleFoot=-1;this.settleTime=0;}}
  const handContacts=recovering?this.hands.filter(p=>this.contact(p)&&this.chain(p)!==heldChain):[];
  const idleTarget=this.idleEnabled&&!recovering&&!grabbed&&stable?(this.walking?.35:1):0;this.idleWeight+=(idleTarget-this.idleWeight)*.045;
  if(this.idleEnabled||this.walking||this.boxing)this.updateGaze(face);
  const anyGround=feet.length>0||handContacts.length>0||(recovering&&this.members.some(p=>this.contact(p)));
  this.reaching=!!options.pickup&&!grabbed&&!recovering&&!this.bracing&&this.state==='balancing'&&feet.length>0&&upright>.73;
  const crouching=recovering&&this.phaseTime<.85;
  const blend=recovering?clamp((this.phaseTime-1.6)/1.4,0,1):0;
  // A hard contact can send a fighter airborne with both legs
  // swinging. Let the leg motors yield until a foot finds support; don't
  // try to hold a standing pose against the fall. The joint limits stay on.
  const airborneStagger=terrain&&!grabbed&&!recovering&&!this.footGroundMask&&this.brawlPose==='stagger';
  const duckLean=.37*clamp((plantedDuck-.12)/.38,0,1);
  this.pose(crouching||this.reaching?'tuck':recovering?'rise':'stand',strength*(crouching?.7:1),this.reaching?0:blend,airborneStagger,duckLean);
  if(this.bracing)this.braceFall(strength);
  else if(this.brawlPose==='ready'&&this.state==='balancing'&&!grabbed&&!recovering&&!this.reaching)this.readyArms(strength);
  if(!anyGround||gravity<.1||hop)return;
  if(this.settleFoot>=0){const foot=this.feet[this.settleFoot],stance=this.feet[1-this.settleFoot],q=this.pelvis.body.rotation(),r=rotate(v(this.settleFoot===0?-.16:.16,0,.075),q),u=this.settleTime/.36;
   const target=v(pelvis.x+r.x,.105+.18*Math.sin(Math.PI*u),pelvis.z+r.z);if(this.lab.arena==='timber')target.y=this.lab.footCentreHeight(foot.def.size,target.x,target.z,Math.atan2(rotate(v(0,0,1),q).x,rotate(v(0,0,1),q).z),floor+.40)+.18*Math.sin(Math.PI*u);const error=sub(target,foot.body.translation());
   this.support(foot,[this.pelvis],sub(mul(error,480),mul(foot.body.linvel(),24)),240*strength);feet=[stance];
  }
  const centre=feet.length?this.midpoint(feet):handContacts.length?this.midpoint(handContacts):com.p;
  const offset=sub(com.p,centre);
  const direction=v(Math.sin(travelHeading),0,Math.cos(travelHeading));
  // A walk should carry the torso over the stance leg, not lean into a
  // virtual towing force. Keep a small velocity-dependent forward lean.
  const surface=terrain?surfaceFrame(this.lab,pelvis.x,pelvis.z,pelvis.y-.45):null;
  const incline=surface?-(surface.normal.x*direction.x+surface.normal.z*direction.z)/surface.normal.y:0;
  const baseTarget=this.walking?normalized(v(direction.x*(this.walkSpeed*.035+clamp(incline*.18,-.09,.16)),1,direction.z*(this.walkSpeed*.035+clamp(incline*.18,-.09,.16)))):normalized(v(clamp(-offset.x*.7-com.velocity.x*.18,-.22,.22),1,clamp(-offset.z*.7-com.velocity.z*.18,-.22,.22)));
  const lean=this.boxing&&!this.walking&&!grabbed&&!recovering?options.defensiveLean:null;
  const target=lean?normalized(add(baseTarget,lean)):loaded&&!recovering&&!grabbed?normalized(v(baseTarget.x*(this.walking?.75:.45),1,baseTarget.z*(this.walking?.75:.45))):baseTarget;
  if((this.walking||this.boxing)&&face&&feet.length){
   this.steadyHead(face,strength);
   // Ground-gated turning assist, capped angular impulse; no transform writes.
   for(const p of [this.pelvis,this.torso])p.body.applyTorqueImpulse(v(0,clamp(yawError*(rush?100:65)-p.body.angvel().y*(rush?17:13),rush?-85:-55,rush?85:55)*strength*FIXED_DT,0),true);
   if(this.swingIndex>=0&&this.stepFoot&&feet.includes(this.feet[1-this.swingIndex])){
    const foot=this.feet[this.swingIndex],err=sub(this.stepFoot,foot.body.translation()),vel=foot.body.linvel();
    const cap=(terrain?490:rush?430:300)*strength*(loadedTerrain?1.12:1);
    const force=bound(v(err.x*(terrain?560:rush?475:350)-vel.x*(terrain?33:rush?27:24),err.y*(terrain?1300:rush?1050:850)-vel.y*(terrain?38:30),err.z*(terrain?560:rush?475:350)-vel.z*(terrain?33:rush?27:24)),cap);
    this.support(foot,[this.pelvis],force,cap);
   }
  }
  // Correcting torso/pelvis orientation is intentionally a bounded external *angular*
  // assist for this game prototype, gated on floor contact; no aerial auto-uprighting.
  // Level the sole when lifting/landing instead of leaving a shoe planted
  // vertically on its front edge. Counter-torque stays inside the leg.
  if((this.walking&&rush||terrain&&this.state==='balancing')&&!grabbed&&!recovering)for(const foot of this.feet){
   const p=foot.body.translation(),sole=up(foot);
   const normal=terrain?(foot===this.feet[this.swingIndex]?this.swingNormal:surfaceFrame(this.lab,p.x,p.z,p.y+.13).normal):v(0,1,0);
   const err=cross(sole,normal),omega=foot.body.angvel(),shin=this.lab.get(foot.def.name.replace('foot','shin'),this.unit);
   const impulse=mul(bound(v(err.x*(terrain?34:12)-omega.x*(terrain?3:1.5),0,err.z*(terrain?34:12)-omega.z*(terrain?3:1.5)),(terrain?25:12)*strength),FIXED_DT);
   foot.body.applyTorqueImpulse(impulse,true);shin.body.applyTorqueImpulse(mul(impulse,-1),true);
  }
  const steep=!!surface&&surface.normal.y<.94;
  // A loaded walk-in is not a committed strike. Keep the armored rig from
  // toppling during a planted approach without rescuing a hit or a fall.
  const targetRange=options.combatTarget?Math.hypot(options.combatTarget.x-pelvis.x,options.combatTarget.z-pelvis.z):0;
  // Latch only a genuine long walk-in. Short duels, the windup itself,
  // and a new engagement after a stagger use the established rig response.
  if(!loadedTerrain||grabbed||recovering||!options.combatTarget||targetRange<1.35||this.brawlPose==='stagger')this.longLoadedApproach=false;
  else if(this.brawlPose==='ready'&&targetRange>5.0)this.longLoadedApproach=true;
  const t=this.longLoadedApproach&&this.walking&&feet.length>0&&this.brawlPose==='ready'&&
   !!surface?.walkable&&!steep&&!grabbed&&!recovering&&!this.reaching&&!detouring&&lowAhead===0&&upright>.52
   ?clamp((targetRange-1.85)/.95,0,1):0;
  const approachSupport=t*t*(3-2*t);
  const brace=(legHeld?.52:1)*(steep?1.32:1+approachSupport*.24);
  this.align(this.pelvis,target,(this.walking?300:210)*brace*(loaded?1.18:1),15*brace*(loaded?1.20:1),145*strength*brace*(loaded?1.18:1));
  const reachDir=options.pickup?normalized(v(options.pickup.x-torso.x,0,options.pickup.z-torso.z)):v(0,0,1);
  const torsoTarget=this.reaching?normalized(v(reachDir.x*.65,1,reachDir.z*.65)):duckLean?normalized(add(target,mul(direction,duckLean))):target;
  this.align(this.torso,torsoTarget,(this.reaching?340:lean?380:this.walking?340:240)*brace*(loaded?1.35:1),20*brace*(loaded?1.25:1),160*strength*brace*(loaded?1.25:1));
  if(feet.length){
   const p=this.pelvis.body.linvel(),dx=centre.x-pelvis.x,dz=centre.z-.05-pelvis.z;
   const targetHeight=this.reaching?.59:crouching?.72:recovering?(.86+.35*blend):this.walking?(terrain?(steep?.99:1.04):1.12):(steep?1.08:1.20);
   // Raise/lower the hips along the local incline instead of fighting the
   // stance leg's old elevation. Limit reach so the legs can still flex.
   const groundDelta=terrain&&surface&&this.walking?clamp(surface.height-floor,-.18,.18):0;
   const verticalSpeed=terrain&&this.walking?clamp(incline*this.walkSpeed,-.65,.65):0;
   const lift=clamp(com.mass*(gravity+(terrain?32:24)*(targetHeight-(this.walking?plantedDuck:plantedDuck*.9)+groundDelta-hipHeight)-(terrain?9:7)*(p.y-verticalSpeed)),0,com.mass*gravity*(terrain?1.95:1.65)*strength);
   const ahead=(pelvis.x-centre.x)*direction.x+(pelvis.z-centre.z)*direction.z;
   const side=v(direction.z,0,-direction.x);
   const crossTrack=dx*side.x+dz*side.z,sideVel=p.x*side.x+p.z*side.z;
   const forwardVel=p.x*direction.x+p.z*direction.z;
   // Brake when the hips outrun the grounded foot. No unconditional forward towing.
   const desired=this.walkSpeed*clamp(((rush?.46:.36)-ahead)/(rush?.36:.30),0,1);
   const drive=clamp((rush?7:5)*(desired-forwardVel)-8*Math.max(0,ahead-(rush?.32:.25)),rush?-4:-3,rush?4:3);
   const lateral=this.walking?bound(mul(add(mul(direction,drive),mul(side,10*crossTrack-4*sideVel)),com.mass),com.mass*gravity*.30*strength):bound(v(com.mass*(10*dx-4*p.x),0,com.mass*(10*dz-4*p.z)),com.mass*gravity*.30*strength);
   const supportedAssist=terrain&&surface&&surface.walkable&&!grabbed&&!recovering&&!this.reaching&&upright>.42&&this.brawlPose!=='stagger'&&speed<2.8;
   // On steep ground the reciprocal leg force alone can jam the shoes or
   // tip the torso. Share part of the load with a bounded grounded body
   // actuator. The original joints and all dynamic colliders stay intact.
   // With a deliberate ground walk, share a little more of the Knight's
   // carried weight before any slope or opponent-driven rush is involved.
   const steadyLoadedWalk=loadedTerrain&&!options.combatTarget&&!detouring&&lowAhead===0&&Math.abs(floor-this.lab.groundHeight(pelvis.x,pelvis.z))<.12;
   const share=supportedAssist?(steep?(loadedTerrain?.48:.38):loadedTerrain&&this.walking&&moving&&this.walkSpeed>.08?(steadyLoadedWalk?.14:.12+approachSupport*.1):0):0;
   // Only relieve rapid grounded pursuit toward a standing-height target.
   // Ground goals, pickup reaches and chasing a collapsed opponent keep
   // the original load vector applied directly at the shoe.
   const shareStanceLoad=terrain&&rush&&(options.combatTarget?.y??-Infinity)>floor+.75&&this.walking&&moving&&!grabbed&&!recovering&&!this.catchingStep&&!this.reaching&&!loadedTerrain&&!steep&&!detouring&&lowAhead===0&&Math.abs(floor-this.lab.groundHeight(pelvis.x,pelvis.z))<.12;
   // A loaded walk-in can buckle vertically while the torso is still
   // upright. Share excess planted-foot reaction along its original line.
   const loadCatch=this.longLoadedApproach&&this.brawlPose==='ready'&&targetRange>1.55&&!!supportedAssist&&
    !detouring&&lowAhead===0&&hipHeight>.69&&hipHeight<.96&&upright>.88&&p.y<-.32;
   this.support(this.pelvis,feet,mul(v(lateral.x*(1-share),lift*(1-share),lateral.z*(1-share)),legHeld?.64:1),com.mass*gravity*(terrain?2.15:1.8)*strength,shareStanceLoad||loadCatch);
   if(supportedAssist&&surface&&(steep||this.walking&&moving&&this.walkSpeed>.08)){
    const loadDescent=loadedTerrain&&steep&&incline<-.33&&!options.combatTarget&&!options.pickup&&floor-this.lab.groundHeight(pelvis.x,pelvis.z)>.30;
    const targetSpeed=this.walking&&moving?this.walkSpeed*(loadDescent?1.18:1):0;
    const traction=terrainDrive(surface.normal,direction,com.velocity,targetSpeed,gravity,strength);
    const impulse=mul(v(traction.x,traction.y,traction.z),com.mass*FIXED_DT*(steep?1:.75));
    this.pelvis.body.applyImpulse(add(mul(impulse,.65),v(0,lift*share*FIXED_DT*.65,0)),true);
    this.torso.body.applyImpulse(add(mul(impulse,.35),v(0,lift*share*FIXED_DT*.35,0)),true);
   }
  }
  if(recovering&&handContacts.length){
   const p=this.torso.body.linvel(),lift=clamp(com.mass*(gravity*.65+13*(1.15-torsoHeight)-4*p.y),0,com.mass*gravity*.9*strength);
   this.handSupportCount=handContacts.length;
   this.support(this.torso,handContacts,v(0,lift*(feet.length?.35:1),0),com.mass*gravity*.9*strength);
  }
 }
}
