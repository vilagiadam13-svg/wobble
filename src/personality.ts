// Deterministic cosmetic/rig variation, independent of the physics random seed.
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function personality(seed:number){
 let state=seed>>>0;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const range=(a:number,b:number)=>a+(b-a)*rand();
 return {head:range(.94,1.10),arms:[range(.95,1.06),range(.95,1.06)],hands:[range(.91,1.10),range(.91,1.10)],legs:[range(.95,1.06),range(.95,1.06)],feet:[range(.95,1.06),range(.95,1.06)],eyes:[range(.92,1.09),range(.92,1.09)],pupils:[range(.91,1.10),range(.91,1.10)],blinkPeriod:range(2.5,4.8),blinkOffset:range(0,4),lookPhase:range(0,6.28),deathRoll:rand(),deathAmount:rand(),deathAsymmetry:range(-.045,.045),deathDuration:range(.16,.32)};
}
export type Personality=ReturnType<typeof personality>;
export type Face={style:Personality;age:number;x:number;y:number;death?:{age:number;from:number;look:{x:number;y:number};target:[number,number]}};
export function blink(t:number,p:Personality){
 const period=p.blinkPeriod,phase=((t+p.blinkOffset)%period+period)%period;
 // Rapid close, a brief closed hold, slightly slower reopen.
 if(phase<.065)return 1-phase/.065;
 if(phase<.10)return 0;
 if(phase<.22)return (phase-.10)/.12;
 return 1;
}
export function eyeLook(t:number,p:Personality,x:number,y:number){
 return {x:clamp(x+.10*Math.sin(t*1.6+p.lookPhase)+.045*Math.sin(t*4.9+p.lookPhase),-1,1),y:clamp(y+.08*Math.sin(t*1.1+p.lookPhase),-1,1)};
}

export function deathEyePose(p:Personality):[number,number]{
 const r=p.deathRoll,a=p.deathAmount;
 const open=r<.32?0:r<.85?.055+.25*a:r<.97?.34+.30*a:.72+.22*a;
 if(open===0)return [0,0];
 return [clamp(open+p.deathAsymmetry,0,.96),clamp(open-p.deathAsymmetry,0,.96)];
}
export function beginDeathFace(f:Face){
 if(f.death)return;
 f.death={age:0,from:blink(f.age,f.style),look:eyeLook(f.age,f.style,f.x,f.y),target:deathEyePose(f.style)};
}
export function faceExpression(f:Face){
 const d=f.death;if(!d){const open=blink(f.age,f.style);return {open:[open,open],look:eyeLook(f.age,f.style,f.x,f.y)};}
 const t=clamp(d.age/f.style.deathDuration,0,1),ease=t*t*(3-2*t);
 return {open:d.target.map(x=>d.from+(x-d.from)*ease),look:d.look};
}
