import type {CatmullRomCurve3,Group} from 'three';
export function makeCartoonProp():Group;
export function makeCartoonStem():CatmullRomCurve3;
export function createPowderJuggler(team?:'red'|'blue'):{root:Group;mounts:Map<string,Group>;prop:Group;socket:Group;setPose:(pose?:'ready'|'throw')=>void};
export function bakePowderGarments(mounts:Map<string,Group>):void;
