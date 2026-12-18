import type {Team} from './ragdoll.ts';

// Nonphysical Neo Ninja cloth; skin and the original Wobbler eyes stay.
export function thunderSuitColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.endsWith('foot'))return red?0x29272b:0x222b33;
 if(name==='torso')return red?0x443738:0x30424c;
 if(name.endsWith('upper arm'))return red?0x433742:0x334651;
 if(name.endsWith('forearm'))return red?0x322c34:0x2a3943;
 return red?0x3c353d:0x2d3a44;
}
