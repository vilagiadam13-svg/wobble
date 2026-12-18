import type {Team} from './ragdoll.ts';

// Nonphysical Neo Ninja cloth; skin and the original Wobbler eyes stay.
export function thunderSuitColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.endsWith('foot'))return red?0x292827:0x282b2c;
 if(name==='torso')return red?0x343432:0x303335;
 if(name.endsWith('upper arm'))return red?0x333330:0x303335;
 if(name.endsWith('forearm'))return red?0x30302d:0x2d3032;
 return red?0x30302e:0x2d3032;
}
