import { Clapperboard, Film, UserRound } from 'lucide-react';
import type { Seat } from './table';

// Artwork is a contact sheet. Use only known cast IDs, never a user-entered name as a URL.
export function Portrait({who}: {who: Seat | 'tony' | 'person'}) {
  return <span className="fp-portrait" data-face={who} aria-hidden="true">
    {who==='gm' ? <Clapperboard/> : who==='person' ? <UserRound/> : null}
  </span>;
}

export function Frame({number}: {number:number}) {
  if (number<1 || number>8) return <i className="fp-frame fp-original" aria-hidden="true"><Film/></i>;
  const cell=number-1;
  return <i className="fp-frame" aria-hidden="true"
    style={{backgroundPosition:(cell%2?'99%':'1%')+' '+(1+Math.floor(cell/2)*98/3)+'%'}}/>;
}
