import { useState } from 'react';
import { BookOpenCheck, ChevronDown, Fingerprint, History, LockKeyhole, NotebookPen } from 'lucide-react';
import type { EventDraft } from './drafts';
import type { Beat, Table } from './table';
import { changeNames, clock, describe, deviceNames, devices, events, evidence, holder, nextQuestion, who } from './ledger';
import './continuity.css';

function Trail({table,rows}:{table:Table;rows:Beat[]}) {
  return <ol className="fp-trail">{rows.map(b=><li key={b.seq}>
    <small>Turn {b.seq} · {b.place}</small>
    <span>{describe(table,b)}</span>
    {b.reason&&<em>Director’s reason · {b.reason}</em>}
    {b.replaced && <em>{b.kind==='lead'?'Resolved':'Corrected'} on turn {b.replaced}</em>}
  </li>)}</ol>;
}

export function Memory({table:t,chapter=false}:{table:Table;chapter?:boolean}){
  const [subject,choose]=useState('');
  const [cut,setCut]=useState<number>();
  if(!t.continuity || !t.mine)return null;
  const gm=t.mine==='gm';
  const all=events(t);
  const choices=evidence(t);
  const scenes=all.filter(b=>b.kind==='scene');
  const rows=all.filter(b=>chapter?b.seq>t.through:
    (!cut||b.seq<=cut) && (!subject || (subject==='facts'?['fact','correct','resolve'].includes(b.kind):
      subject==='leads'?b.kind==='lead':subject==='scenes'?['scene','phone','here','away'].includes(b.kind):b.item===subject)))
    .map(b=>cut&&b.replaced&&b.replaced>cut?{...b,replaced:undefined}:b);
  const selected=subject in choices?subject:'';
  const question=nextQuestion(t);
  const latest=holder({...t,continuity:{...t.continuity,events:rows}},selected);
  const pending=all.filter(b=>b.kind==='lead'&&!b.replaced).length;
  const witnesses=[...t.scene.cast,...Object.keys(t.continuity.contacts).filter(p=>!t.scene.cast.some(id=>id===p) &&
    (t.continuity?.contacts[p]==='here'||rows.some(b=>b.audience.includes(p))))];
  return <details className="fp-memory">
    <summary>{chapter?<BookOpenCheck/>:<Fingerprint/>}
      <span>{chapter?'Check chapter sources':gm?'Continuity record':'What '+who(t.mine)+' knows'}
        <small>{chapter?'Turns '+(t.through+1)+'–'+t.revision:gm?pending+' open '+(pending===1?'question':'questions')+' · '+scenes.length+' scene changes':'Firsthand, reported and held evidence'}</small>
      </span><ChevronDown/></summary>
    <div className="fp-record">
      {chapter?<p>Compare every discovery and handoff with the original turn. Keep guesses attributed to the speaker. The server rechecks the chapter when you publish.</p>:
        <><div className="fp-record-filters">
          <label>Follow<select value={subject} onChange={e=>choose(e.target.value)}>
            <option value="">All changes</option>
            {gm&&<><option value="facts">Story facts</option><option value="leads">Open questions</option><option value="scenes">Scenes & calls</option></>}
            {Object.entries(choices).map(([id,name])=><option key={id} value={id}>{name}</option>)}
          </select></label>
          {gm&&<label>As of<select value={cut??''} onChange={e=>setCut(Number(e.target.value)||undefined)}>
            <option value="">Latest turn</option>
            {[...all].reverse().map(b=><option key={b.seq} value={b.seq}>Turn {b.seq}</option>)}
          </select></label>}
        </div>
        {gm&&selected&&<>
          <p>Holder · <strong>{latest?who(latest):'Unconfirmed'}</strong></p>
          <div className="fp-witnesses"><div><span>Character</span><span>Saw</span><span>Told</span><span>Heard</span></div>
            {witnesses.map(p=><div key={p}><strong>{who(p)}</strong>
              {['show','tell','hear'].map(kind=>{
                const ref=rows.find(b=>b.kind===kind&&b.audience.includes(p));
                return <span key={kind} aria-label={ref?'Turn '+ref.seq:'Unconfirmed'}>{ref?'T'+ref.seq:'—'}</span>;
              })}</div>)}</div>
          <p className="fp-micro">Numbers point to the first confirmed turn. A dash means there’s no confirmed record. Hearing a report is separate from hearing playback.</p>
        </>}
        {gm&&!subject&&!cut&&question&&<div className="fp-prompt"><b><LockKeyhole/>Director’s reminder</b>{question}</div>}
        {!gm&&<p>These are your character’s confirmed encounters during play. Your starting brief still applies. Reading the transcript adds no memories.</p>}
        </>}
      {rows.length?<Trail table={t} rows={[...rows].reverse()}/>:<p>No matching changes recorded during play.</p>}
    </div>
  </details>;
}

export function StoryClock({moment,change}:{moment?:number;change:(value?:number)=>void}) {
  return <details className="fp-memory">
    <summary><History/>{moment==null?'Set story time':clock(moment)}<ChevronDown/></summary>
    <div className="fp-record">
      <p>Optional. A cut can take you back to an earlier hour with a separate group. The same place or person keeps moving forward.</p>
      <div className="fp-record-filters">
        <label>Day<input type="number" min={1} max={365} value={moment==null?'':1+Math.floor(moment/1440)}
          onChange={e=>change(e.target.value?1440*(Math.max(1,Math.min(365,Math.floor(+e.target.value)))-1)+(moment??0)%1440:undefined)}/></label>
        <label>Time<input type="time" value={moment==null?'':clock(moment).slice(-5)}
          onChange={e=>{const [h,m]=e.target.value.split(':').map(Number);
            change(e.target.value?1440*Math.floor((moment??0)/1440)+h*60+m:undefined);}}/></label>
      </div>
      {moment!=null&&<button type="button" onClick={()=>change(undefined)}>Clear time</button>}
    </div>
  </details>;
}

export function ChangeEditor({table:t,value,change}:{table:Table;value?:EventDraft;change:(v?:EventDraft)=>void}){
  if(t.mine!=='gm'||!t.continuity)return null;
  const k=value?.kind??'';
  const modes=t.continuity.contacts;
  const items=evidence(t);
  const current=value?.item??'';
  const physical=['show','hear','give','tell','locate'].includes(k);
  const onStage=Object.keys(modes).filter(id=>modes[id]==='here');
  const targets=Object.keys(modes).filter(id=>modes[id]==='here'||(k==='tell'||k==='hear')&&modes[id]==='phone');
  const people=physical||k==='find'?(k==='tell'?targets:onStage):
    Object.keys(modes).filter(id=>modes[id]!==k&&modes[id]!=='archive'&&!t.scene.cast.some(p=>p===id)&&
      !(k==='here'&&t.parts.some(p=>p.id===id)));
  const options=(ids:string[])=>ids.map(id=><option value={id} key={id}>{who(id)}{modes[id]==='phone'?' · Phone':''}</option>);
  const picked=value?.audience??[];
  const sources=events(t).filter(b=>!b.replaced&&(k==='resolve'?b.kind==='lead':b.kind==='fact'||b.kind==='correct'));
  const patch=(fields:Partial<EventDraft>)=>change({...value,kind:k,...fields});
  const actor=holder(t,current);
  return <details className="fp-memory fp-change">
    <summary><NotebookPen/><span>{k?changeNames[k]:'Record a story change'}<small>{k?'Saved with this narration':'Evidence, facts, calls or a lead'}</small></span><ChevronDown/></summary>
    <div className="fp-record">
      <label>What changes?<select value={k} onChange={e=>change(e.target.value?{kind:e.target.value}:undefined)}>
        <option value="">Narration only</option>
        {Object.entries(changeNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      {physical&&<label>Evidence<select value={current} onChange={e=>{
        const item=e.target.value;
        change({kind:k,item,who:['hear','give','show'].includes(k)?holder(t,item):undefined});
      }}>
        <option value="">Select evidence</option>
        {Object.entries(items).filter(([id])=>k==='hear'?devices[id]:k==='locate'?!holder(t,id):true)
          .map(([id,name])=><option value={id} key={id}>{name}</option>)}
      </select></label>}
      {physical&&current&&k!=='tell'&&k!=='locate'&&<p>{actor?'Last holder · '+who(actor):'Confirm a holder in a separate turn first.'}</p>}
      {(physical||['here','phone','away','find'].includes(k))&&<label>{k==='tell'?'Firsthand witness':k==='give'?'From':'Character'}
        <select value={value?.who??''} onChange={e=>patch({who:e.target.value,to:undefined})}>
          <option value="">Select character</option>{options(people)}
        </select></label>}
      {['tell','give'].includes(k)&&<label>To<select value={value?.to??''} onChange={e=>patch({to:e.target.value})}>
        <option value="">Select recipient</option>{options(targets.filter(id=>id!==value?.who))}
      </select></label>}
      {k==='hear'&&devices[current]&&<label className="fp-check">
        <input type="checkbox" checked={!!value?.device} onChange={e=>patch({device:e.target.checked?devices[current]:undefined})}/>
        {deviceNames[devices[current]]} available</label>}
      {(k==='show'||k==='hear')&&<><div className="fp-over">{k==='hear'?'Who heard it?':'Who saw the front?'}</div>
        <div className="fp-attendees">{targets.map(id=><button key={id} type="button" aria-pressed={picked.includes(id)}
          onClick={()=>patch({audience:picked.includes(id)?picked.filter(p=>p!==id):[...picked,id]})}>
          {who(id)}{modes[id]==='phone'?' · Phone':''}</button>)}</div>
        {k==='hear'&&picked.some(p=>modes[p]==='phone')&&<label className="fp-check">
          <input type="checkbox" checked={!!value?.audible} onChange={e=>patch({audible:e.target.checked})}/>Audible over the phone</label>}
      </>}
      {(k==='resolve'||k==='correct')&&<label>{k==='resolve'?'Open question':'Earlier fact'}
        <select value={value?.source??''} onChange={e=>patch({source:Number(e.target.value)||undefined})}>
          <option value="">{sources.length?'Choose a source':'None recorded'}</option>
          {sources.map(b=><option key={b.seq} value={b.seq}>{'Turn '+b.seq+' · '+b.detail}</option>)}
        </select></label>}
      {['find','fact','correct','lead','resolve'].includes(k)&&<label>
        {k==='lead'?'Private question for the narrator':k==='find'?'New item · Exact name from the narration':'Exact phrase from the narration'}
        <input value={value?.detail??''} maxLength={k==='find'?72:240} onChange={e=>patch({detail:e.target.value})}/>
      </label>}
      {k==='correct'&&<label>Reason for correction<input value={value?.reason??''} maxLength={200} onChange={e=>patch({reason:e.target.value})}/></label>}
      <p className="fp-micro">Record one change at a time. The story text stays exactly as approved. Nothing changes until you send.</p>
      {k&&<button type="button" onClick={()=>change(undefined)}>Remove change</button>}
    </div>
  </details>;
}
