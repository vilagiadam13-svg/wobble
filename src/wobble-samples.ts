// Original sound palette. All clips are generated locally from noise,
// resonators and pitch envelopes. No recordings or third-party game assets.
export const sampleKinds = ['soil','stone','wood','gear','body','steel','shield','break','spring','electric','bird','wind','idle','effort','hurt','cry'] as const;
export type SampleKind=typeof sampleKinds[number];
export const SAMPLE_RATE=24000;
const tau=Math.PI*2;
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi));
const lengths:Record<SampleKind,number>={soil:.22,stone:.20,wood:.28,gear:.21,body:.28,steel:.39,shield:.32,break:.45,spring:.46,electric:.30,bird:.63,wind:7.8,idle:.48,effort:.35,hurt:.44,cry:.78};
const norm:Record<SampleKind,number>={soil:.58,stone:.52,wood:.58,gear:.46,body:.80,steel:.76,shield:.78,break:.80,spring:.75,electric:.78,bird:.63,wind:.78,idle:.65,effort:.76,hurt:.83,cry:.82};
const fall=(t:number,d:number)=>Math.exp(-t/d);
const sine=(hz:number,t:number)=>Math.sin(tau*hz*t);
const ping=(t:number,f:number,d:number)=>t<0?0:sine(f,t)*fall(t,d);
const envelope=(t:number,d:number,a=.009,r=.058)=>clamp(t/a,0,1)*clamp((d-t)/r,0,1);
function noiseSource(seed:number){let s=seed|0;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/2147483648-1;};}
const isVoice=(k:SampleKind):k is 'idle'|'effort'|'hurt'|'cry'=>k==='idle'||k==='effort'||k==='hurt'||k==='cry';
const voicePitch={idle:[146,171,117],effort:[170,222,128],hurt:[227,258,178],cry:[175,205,149]} as const;
const vowel=(h:number,f:number,width:number)=>Math.exp(-.5*((h-f)/width)**2);
export function synthWobble(kind:SampleKind,variant=0,rate=SAMPLE_RATE){
 const take=((Math.floor(variant)%3)+3)%3, duration=lengths[kind],count=Math.floor(duration*rate);
 const x=new Float32Array(count),rand=noiseSource(0x6327ad^Math.imul(sampleKinds.indexOf(kind)+1,0x459e13)^Math.imul(take+1,0xa859f3));
 let low=0,air=0,slow=0,phase=0,peak=0;const shade=[.91,1,1.10][take];
 for(let i=0;i<count;i++){
  const t=i/rate,u=t/duration,n=rand();
  low+=.032*(n-low);air+=.26*(n-air);slow+=.0012*(n-slow);
  let y=0;
  if(isVoice(kind)){
   // Nonverbal, intentionally invented little voices: animated glottal
   // pitch, vowel transitions, an optional second syllable, and breath.
   const syllable=kind==='cry'?(.72+.28*Math.sin(tau*(u*1.65-.15))):kind==='idle'?.6+.4*Math.sin(Math.PI*u):1;
   const movement=kind==='hurt'?1.09+.38*Math.sin(Math.PI*u)-.48*u:kind==='cry'?1+.36*u+.16*Math.sin(u*11):kind==='effort'?1.08-.43*u:.96+.13*Math.sin(u*5);
   const hz=voicePitch[kind][take]*movement*(1+.031*sine(13,t)+.019*sine(25,t));phase+=tau*hz/rate;
   const f1=(kind==='hurt'?620:kind==='cry'?710:430)+165*Math.sin(Math.PI*u),f2=(kind==='hurt'?1610:kind==='cry'?1320:990)+290*u,f3=2500+310*u;
   for(let h=1;h<=11;h++)y+=Math.sin(phase*h+.043*h)*( .24+1.6*vowel(h*hz,f1,145)+1.55*vowel(h*hz,f2,205)+.40*vowel(h*hz,f3,260) ) / h**1.05;
   y=(y*.86+(air-low)*(.36+.24*u)+n*.06)*syllable;
   y*=envelope(t,duration,kind==='idle'?.058:.023,.12)*fall(t,kind==='cry'?.72:.36);
  }else{
   switch(kind){
    case 'wind': y=(slow*7+low*.78+air*.12)*(.76+.17*sine(.29,t)+.08*sine(.68,t));break;
    case 'bird': {
     for(const [at,len,start,end] of [[.018,.12,2400,3260],[.174,.105,3020,2230],[.345,.15,2780,3450]]){
      const dt=t-at;if(dt<=0||dt>=len)continue;const s=dt/len, p=tau*shade*(start*dt+(end-start)*dt*dt/(len*2));
      y+=(Math.sin(p+sine(38,dt)*.28)+.19*Math.sin(2*p))*.56*Math.sin(Math.PI*s)**1.8;
     }break;
    }
    case 'soil':y=(air*.63+low*.48)*fall(t,.044)+ping(t,87*shade,.036)*.39+(air-low)*.13*fall(t,.085);break;
    case 'stone':y=(n*.39+air*.40)*fall(t,.021)+ping(t,178*shade,.028)*.45+ping(t-.027,690*shade,.022)*.17;break;
    case 'wood':y=(air*.34+low*.42)*fall(t,.037)+ping(t,122*shade,.066)*.58+ping(t,266*shade,.035)*.30;break;
    case 'gear':for(const [dt,f] of [[0,1710],[.036,2280],[.092,1260]])if(t>=dt)y+=(ping(t-dt,f*shade,.021)*.44+(air-low)*.35*fall(t-dt,.023));break;
    case 'body':y=(low*.42+air*.24)*fall(t,.060)+ping(t,75*shade,.062)*.64+ping(t,135*shade,.037)*.29;break;
    case 'steel':y=(n*.38+air*.24)*fall(t,.014)+ping(t,685*shade,.083)*.53+ping(t,1434*shade,.092)*.30+ping(t,2841*shade,.058)*.20+ping(t,3925*shade,.035)*.10;break;
    case 'shield':y=(air*.38+n*.11)*fall(t,.019)+ping(t,101*shade,.059)*.58+ping(t,326*shade,.05)*.36+ping(t,974*shade,.07)*.28+ping(t,2104*shade,.04)*.17;break;
    case 'break':for(const [dt,f] of [[0,570],[.043,1230],[.089,874],[.155,1540],[.237,1025]])if(t>=dt)y+=(ping(t-dt,f*shade,.035)*.48+n*.29*fall(t-dt,.017))*(1-dt*2.7);break;
    case 'spring':y=Math.sin(tau*shade*(177*t+87*(1-Math.exp(-16*t))/16)+1.2*sine(19,t))*fall(t,.085)*.64+ping(t,91,.052)*.32+n*.14*fall(t,.02);break;
    case 'electric':y=(n*.43+(air-low)*.57)*fall(t,.058)*(.66+.34*sine(48,t))+ping(t,210*shade,.048)*.44+ping(t,940*shade,.025)*.31;break;
   }
   if(kind!=='wind'&&kind!=='bird')y*=envelope(t,duration,.0025,.026);
  }
  x[i]=y;peak=Math.max(peak,Math.abs(y));
 }
 if(kind==='wind'){
  // Overlap the end with the actual beginning so a continuously looping
  // bed has no audible cut or silence at the seam.
  const blend=Math.floor(rate*.22),out=x.slice(0,count-blend);
  for(let i=0;i<blend;i++){const u=i/blend;out[i]=x[count-blend+i]*(1-u)+x[i]*u;}
  const trim=Math.max(2,Math.floor(rate*.004)),delta=out[0]-out[out.length-1];
  for(let i=0;i<trim;i++){const u=i/(trim-1);out[out.length-trim+i]+=delta*u*u;}
  const gain=norm[kind]/Math.max(.0001,peak);for(let i=0;i<out.length;i++)out[i]*=gain;
  return out;
 }
 const gain=norm[kind]/Math.max(.0001,peak);for(let i=0;i<count;i++)x[i]*=gain;x[0]=0;
 return x;
}
