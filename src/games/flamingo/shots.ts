import type { Table, Turn } from './table';
import { locationArt } from './reel';

export const castShots = ['klassic','taco','boilon','tony','catalina','darla','slick','donnie'] as const;
export const props = ['ring','palm','napkin','warning','tape','insurance','tank','polaroid'] as const;
export type Actor = typeof castShots[number];
export type Prop = typeof props[number];
export type Shot = Actor | Prop | 'room' | 'horn' | 'drive';
export const isActor=(id?:string):id is Actor=>castShots.some(k=>k===id);
export const isProp=(id?:string):id is Prop=>props.some(k=>k===id);
export const isShot=(id?:string):id is Shot=>isActor(id)||isProp(id)||id==='room'||id==='drive'||id==='horn';
export const shotNames:Record<Shot,string>={
  klassic:'StayKlassic', taco:'Taco', boilon:'Boilón', tony:'Tony Madone',
  catalina:'Catalina Cashmere', darla:'Darla', slick:'Devon “Slick”', donnie:'Donnie · Memory',
  room:'Wide shot', horn:'The Gilded Horn', drive:'Sunrise Drive-In',
  ring:'The ring', palm:'The tiny cassette', napkin:'The cocktail napkin', warning:'The lipstick warning',
  tape:'The black videocassette', insurance:'Donnie’s recorder', tank:'The tank photograph', polaroid:'Airstrip Polaroid',
};

export function townFace(id?:string) {
  return isActor(id) ? id : 'person';
}
export function turnFace(line:Turn) {
  if(line.kind!=='npc_dialogue') return line.part;
  // Older turns only stored the canonical speaker name.
  return townFace(line.speakerId ?? castShots.find(id=>
    ['tony','catalina','darla','slick','donnie'].includes(id) &&
    (line.speaker===shotNames[id] || (id==='donnie' && line.speaker==='Donnie Vescetti'))));
}
export const carrying=(t:Table)=>t.mine==='boilon' && t.scene.cast.includes('boilon');
export function visible(t:Table,k:Prop) {
  if(k==='palm')return t.reveals.includes('ring');
  if(k==='tank'||k==='polaroid')return carrying(t)||t.reveals.includes(k);
  return true;
}
export function released(turn:Turn,t:Table):Prop|undefined {
  if(turn.kind!=='character_action'||turn.part!=='boilon'||!turn.card||!t.reveals.includes(turn.card))return;
  if(turn.card==='ring')return 'palm';
  if(turn.card==='tank'||turn.card==='polaroid')return turn.card;
}
export function availableShots(t:Table,chapter=false):Shot[] {
  const shots:Shot[]=chapter?['horn','drive']:['room'];
  for(const id of castShots){
    if(!chapter&&t.continuity?.contacts[id]&&t.continuity.contacts[id]!=='here')continue;
    if(t.parts.some(p=>p.id===id && (chapter||t.scene.cast.includes(p.id))) ||
      t.cards.some(c=>c.kind==='Person' && c.stage==='seen' && c.id===id))shots.push(id);
  }
  for(const id of props){
    if(!chapter && t.continuity){
      const row=t.continuity.events.filter(b=>b.item===id&&['locate','give'].includes(b.kind)).at(-1);
      const carrier=row?.kind==='give'?row.audience[0]:row?.who??(['palm','tank','polaroid','ring'].includes(id)?'boilon':'');
      if(carrier && t.continuity.contacts[carrier] && t.continuity.contacts[carrier]!=='here')continue;
    }
    if(id==='palm'?t.reveals.includes('ring'):id==='tank'||id==='polaroid'?t.reveals.includes(id):true)shots.push(id);
  }
  return shots;
}
export function defaultAngle(speaker?:string):Shot {
  // A recorded voice is never a person seated at dinner.
  if(speaker==='donnie')return 'insurance';
  if(speaker==='catalina')return 'room';
  return isActor(speaker)?speaker:'room';
}
export function turnShot(turn:Turn|undefined,t:Table):Shot {
  if(!turn || turn.kind==='ooc'||turn.kind==='scene_card')return 'room';
  const insert=released(turn,t);
  if(insert)return insert;
  if(['gm_narration','npc_dialogue','chapter_transition'].includes(turn.kind)&&isShot(turn.shot)){
    if(isProp(turn.shot)&&!visible(t,turn.shot))return 'room';
    return turn.shot;
  }
  const face=turnFace(turn);
  if(turn.kind==='npc_dialogue')return defaultAngle(face);
  if((turn.kind==='player'||turn.kind==='character_action') && isActor(face)
    && locationArt(turn.place??t.scene.place)==='horn')return face;
  return 'room';
}

// A reveal is a saved event, never a keyword in a message. Skip catch-up
// batches, retries, old rooms and late responses to keep the live turn usable.
export function freshReveal(before:Table|undefined,after:Table) {
  const last=after.messages.at(-1);
  if(!last||!before?.id||before.id!==after.id||before.mine!==after.mine||
    before.revision+1!==after.revision||last.seq!==after.revision||
    before.scene.seq!==after.scene.seq||before.reveals.includes(last.card??''))return;
  return released(last,after);
}
