import { Clapperboard, Film, UserRound } from 'lucide-react';
import type { Seat } from './table';
import { isActor, isShot, type Actor } from './shots';
import { Still } from './Gallery';

// Artwork is a contact sheet. Use only known cast IDs, never a user-entered name as a URL.
export function Portrait({who}: {who: Seat | Actor | 'person'}) {
  const supporting=isActor(who) && ['darla','catalina','slick','donnie'].includes(who);
  return <span className="fp-portrait" data-face={who} aria-hidden="true">
    {who==='gm' ? <Clapperboard/> : who==='person' ? <UserRound/> : supporting ? <Still id={who}/> : null}
  </span>;
}

export function Frame({number,shot}: {number:number;shot?:string}) {
  if(number>8 && isShot(shot))return <i className="fp-frame fp-illustrated"><Still id={shot}/></i>;
  if (number<1 || number>8) return <i className="fp-frame fp-original" aria-hidden="true"><Film/></i>;
  const cell=number-1;
  return <i className="fp-frame" aria-hidden="true"
    style={{backgroundPosition:(cell%2?'99%':'1%')+' '+(1+Math.floor(cell/2)*98/3)+'%'}}/>;
}
