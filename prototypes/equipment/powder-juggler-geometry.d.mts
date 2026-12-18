import type {Group} from 'three';
export function makeCartoonProp():Group;
export function createPowderJuggler(team?:'red'|'blue'):{root:Group;mounts:Map<string,Group>;prop:Group;socket:Group;setPose:(pose?:'ready'|'throw')=>void};
