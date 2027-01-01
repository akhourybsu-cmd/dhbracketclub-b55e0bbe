import type { Beat, Table } from './table';
import { isActor, isProp, shotNames, type Prop } from './shots';

export const changeNames:Record<string,string>={
  show:'Show again',hear:'Play a recording',give:'Hand over an item',tell:'Pass on a report',find:'Discover new evidence',
  locate:'Confirm a holder',fact:'Confirm a fact',correct:'Correct a fact',lead:'Track an open question',resolve:'Resolve a question',
  here:'Someone enters',phone:'Connect a call',away:'Leave or hang up',
};
export const deviceNames:Record<string,string>={micro:'Microcassette player',vcr:'VCR', 'built-in':'Built-in player'};
export const devices:Record<string,string>={palm:'micro',tape:'vcr',insurance:'built-in'};
export const who=(id?:string)=>isActor(id)?id==='donnie'?'Donnie':shotNames[id]:id==='gm'?'Narrator':'Unknown';
export const clock=(minute:number)=>'Day '+(1+Math.floor(minute/1440))+' · '+
  String(Math.floor(minute/60)%24).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
export const events=(t:Table)=>t.continuity?.events??[];

export function evidence(t:Table):Record<string,string>{
  const data:Record<string,string>={};
  for(const id of ['ring','napkin','warning','tape','insurance','palm','tank','polaroid'] as Prop[]){
    if((id==='palm'&&!t.reveals.includes('ring'))||((id==='tank'||id==='polaroid')&&!t.reveals.includes(id)))continue;
    data[id]=shotNames[id];
  }
  for(const b of events(t))if(b.item?.startsWith('prop_')&&b.detail)data[b.item]=b.detail;
  return data;
}
export function holder(t:Table,id:string){
  const b=events(t).filter(e=>e.item===id && ['give','locate','find'].includes(e.kind)).at(-1);
  return b?b.kind==='give'?b.audience[0]:b.who:['ring','palm','tank','polaroid'].includes(id)?'boilon':undefined;
}
export function describe(t:Table,b:Beat){
  const person=who(b.who), audience=b.audience.map(who).join(', ');
  const item=b.item&&(isProp(b.item)?shotNames[b.item]:evidence(t)[b.item]??t.cards.find(c=>c.id===b.item)?.name);
  const object=item?.replace(/^The /,'the ')??'the evidence';
  const others=b.audience.filter(person=>person!==b.who).map(who).join(', ');
  switch(b.kind){
    case 'show': return person+' showed '+object+(b.complete?(others?' to '+others:''):'. Witness list incomplete');
    case 'hear': return item+' · Heard by '+audience;
    case 'give': return person+' handed '+object+' to '+audience;
    case 'tell': return person+' told '+audience+' about '+object+(b.source?' · Based on turn '+b.source:'');
    case 'locate': return person+' holds '+object;
    case 'find': return person+' found '+object;
    case 'scene': return (b.moment!=null?clock(b.moment)+' · ':'')+(audience||'Earlier scene');
    case 'here': return person+' joined the room';
    case 'phone': return person+' connected by phone';
    case 'away': return person+' left the conversation';
    case 'cue': return item+' · Released';
    case 'recording': return 'Donnie · Archival excerpt';
    case 'correct': return 'Correction to turn '+b.source+' · '+b.detail;
    case 'resolve': return 'Resolved turn '+b.source+' · '+b.detail;
    default: return b.detail??b.kind;
  }
}
export function nextQuestion(t:Table){
  const beats=events(t);
  const lead=beats.find(e=>e.kind==='lead'&&!e.replaced);
  if(lead)return lead.detail;
  const shown=beats.find(e=>e.kind==='show'&&e.item==='palm');
  if(shown&&!beats.some(e=>e.kind==='hear'&&e.item==='palm'))
    return 'Who wants to find a player for the tiny cassette?';
  const inactive=beats.filter(b=>b.kind==='scene').reverse()
    .find(b=>b.audience.some(id=>!t.scene.cast.some(p=>p===id) && !beats.some(n=>n.kind==='scene'&&n.seq>b.seq&&n.audience.includes(id))));
  if(inactive)return 'A thread is waiting at '+inactive.place+'. What changed while the others were away?';
}
