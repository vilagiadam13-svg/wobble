// Fixed-time, target-relative arm paths. These are motor goals, not hits or
// collision volumes; the held items can still be stopped by actual contact.
export type KnightMove = 'slash' | 'thrust' | 'overhead' | 'shove';
export const knightTiming: Record<KnightMove, readonly [number, number, number]> = {
 slash: [.27, .30, .30], thrust: [.24, .24, .32], overhead: [.34, .31, .35], shove: [.18, .24, .36],
};
export const knightCycle: readonly KnightMove[] = ['slash', 'thrust', 'overhead', 'slash', 'shove', 'thrust'];
export const knightReach: Record<KnightMove, number> = {slash: 1.65, thrust: 1.85, overhead: 1.63, shove: 1.36};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
type Point=readonly [number,number,number]; // forward, right, up
type Pose={grip:Point;axis:Point};
const paths:Record<Exclude<KnightMove,'shove'>,readonly [Pose,Pose,Pose,Pose]>={
 // Outside shoulder -> edge leads across the front -> follow through at opposite hip.
 slash:[
  {grip:[.14,.55,.26], axis:[.69,.75,.30]},
  {grip:[.51,.35,.18], axis:[1,.38,.03]},
  {grip:[.62,.12,.12], axis:[1,-.26,-.12]},
  {grip:[.43,-.21,-.10],axis:[.42,-1,-.27]},
 ],
 // Point stays near the center line while the elbow chambers and extends.
 thrust:[
  {grip:[.03,.41,-.24],axis:[1,.04,.16]},
  {grip:[.41,.26,-.12],axis:[1,.02,.13]},
  {grip:[.74,.13,-.02],axis:[1,-.06,.10]},
  {grip:[.58,.22,-.04],axis:[1,-.04,.10]},
 ],
 overhead:[
  {grip:[.07,.42,.65],axis:[.13,.18,1]},
  {grip:[.30,.35,.55],axis:[.68,.11,.73]},
  {grip:[.63,.19,.24],axis:[1,.03,-.10]},
  {grip:[.50,.25,-.16],axis:[.65,.05,-.75]},
 ],
};
const carry:Pose={grip:[.18,.40,-.46],axis:[.85,.14,.65]};
const interp=(a:Point,b:Point,t:number):Point=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const interpPose=(a:Pose,b:Pose,t:number):Pose=>({grip:interp(a.grip,b.grip,t),axis:interp(a.axis,b.axis,t)});
// phase: -1..0 windup, 0..1 strike, 1..2 settle back into guard.
export function knightGrip(move:Exclude<KnightMove,'shove'>,phase:number,diagonal=false):Pose{
 const path=paths[move],p=Math.max(-1,Math.min(2,phase));
 const pose=p<0?interpPose(carry,path[0],1+p):p>=1?interpPose(path[3],carry,p-1):interpPose(path[Math.floor(p*3)],path[Math.floor(p*3)+1],p*3%1);
 if(move!=='slash'||!diagonal)return pose;
 // Second slash is lower-to-high, not the same clip with faster playback.
 const h=p<0?(1+p):p>1?2-p:1;
 return {grip:[pose.grip[0],pose.grip[1],pose.grip[2]+h*(p<0?-.32:mix(-.32,.37,p))],
  axis:[pose.axis[0],pose.axis[1],pose.axis[2]+h*(p<0?-.52:mix(-.52,.62,p))]};
}
export function knightShield(phase:number):Point{
 const guard:Point=[.35,-.32,-.23], chamber:Point=[.22,-.40,-.16], push:Point=[.65,-.25,-.12];
 if(phase<0)return interp(guard,chamber,Math.max(0,1+phase));
 if(phase<=.70)return interp(chamber,push,phase/.70);
 return phase<=1?push:interp(push,guard,Math.min(1,phase-1));
}
