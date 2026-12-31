import { Users } from 'lucide-react';
import { Portrait } from './Art';
import { focusName, latestBeat, spotlight } from './spotlight';
import type { Focus, Part, Table } from './table';

export function TurnPicker({table, cast, focus, choose}: {
  table: Table; cast: Part[]; focus: Focus; choose: (id:Focus)=>void;
}) {
  return <div className="fp-pick-turn" role="group" aria-label="Who answers next?">
    {(['all',...cast] as Focus[]).map(id=>
      <button key={id} aria-pressed={focus===id} aria-label={focusName(table,id)}
        data-empty={id!=='all' && !table.seats[id]} onClick={()=>choose(id)}>
        {id==='all'?<Users/>:<Portrait who={id}/>}
        <span>{focusName(table,id)}
          <small>{id==='all'?'Anyone onstage':table.seats[id] || 'Open seat'}</small>
        </span>
      </button>)}
  </div>;
}

export function SceneReference({table,changed}: {table:Table;changed:boolean}) {
  const turn=spotlight(table);
  const latest=table.messages.at(-1);
  const beat=latestBeat(table);
  return <div className="fp-reference">
    <div className="fp-over">{turn.heading} · {turn.who}</div>
    {changed && latest && latest.seq!==beat?.seq && latest.kind!=='scene_card' &&
      <div className="fp-review"><b>{latest.speaker}</b><p>{latest.body}</p></div>}
    {beat && <div className="fp-review"><b>{beat.speaker}</b><p>{beat.body}</p></div>}
    <h3>{table.scene.place}</h3>
    {!beat && <p>{table.scene.opening}</p>}
    <strong>{table.scene.question}</strong>
    <p>{turn.hint}</p>
  </div>;
}
