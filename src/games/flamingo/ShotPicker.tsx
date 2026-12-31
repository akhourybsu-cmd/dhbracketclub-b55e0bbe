import { Clapperboard } from 'lucide-react';
import { Still } from './Gallery';
import { availableShots, defaultAngle, isShot, shotNames } from './shots';
import type { Table } from './table';

export function ShotPicker({table,shot,choose,chapter,speaker,suggestion,disabled}:{
  table:Table;shot:string;choose:(id:string)=>void;chapter:boolean;speaker?:string;suggestion?:string;disabled:boolean;
}){
  const permitted=availableShots(table,chapter);
  const valid=isShot(shot) && permitted.includes(shot);
  const image=valid?shot:chapter?undefined:defaultAngle(speaker);
  const offered=isShot(suggestion) && permitted.includes(suggestion) && image!==suggestion;
  return <div className="fp-direct">
    <label>
      <span className="fp-over"><Clapperboard/>{chapter?'Chapter illustration':'Shot preview'}</span>
      <select disabled={disabled} aria-label={chapter?'Chapter illustration':'Camera shot'}
        value={valid?shot:''} onChange={e=>choose(e.target.value)}>
        <option value="">{chapter?'No illustration':'Auto · '+shotNames[defaultAngle(speaker)]}</option>
        {permitted.map(id=><option value={id} key={id}>{shotNames[id]}</option>)}
      </select>
    </label>
    {image && <Still id={image} decorative={false}/>}
    {offered && <button className="fp-suggest" disabled={disabled} onClick={()=>choose(suggestion)}>
      Use suggested shot · {shotNames[suggestion]}
    </button>}
  </div>;
}
