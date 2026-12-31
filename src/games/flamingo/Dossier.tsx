import type { SyntheticEvent } from 'react';
import { ArrowRight, Camera, Clapperboard, Diamond, Film, KeyRound, LockKeyhole, Mail, Phone, Radio, ScanFace, ScrollText, Sparkles, UserRound, VenetianMask } from 'lucide-react';
import { partName, seatAvailable, type Seat, type Table } from './table';
import type { Panel } from './ActionSheet';

interface Props { table: Table; open:(p: Panel)=>void }

const marks = {klassic:Film, taco:Diamond, boilon:KeyRound, gm:Clapperboard};
const items = {ring:Diamond, tank:Camera, tape:Film, insurance:Radio, napkin:ScrollText, later1:VenetianMask, later2:Phone};

export function Cast({table:t,open,play}:Props & {play:()=>void}) {
  const mine = t.mine;
  return <section className="fp-scroll">
    <div className="fp-bound fp-cast">
      <div className="fp-over">Casting · {Object.keys(t.seats).length} of 4 seated</div>
      <h2>{mine?partName(t,mine):seatAvailable(t)?'Choose a part':'The cast'}</h2>
      {mine && <div className="fp-brief">
        <div className="fp-over"><LockKeyhole/>{mine==='gm'?'Director’s brief':'For your eyes only'}</div>
        <p>{t.aside ?? t.common}</p>
        <button className="fp-btn fp-primary" onClick={play}>Go to scene<ArrowRight/></button>
      </div>}
      {!mine && <p>{t.reserved?'You can return to '+partName(t,t.reserved)+' when the seat is free.':
        seatAvailable(t)?'One part per member. Play as the friends or run the room. You can watch for as long as you like.':
        'All four seats are taken. Follow along in Scene or read the book.'}</p>}
      <div className="fp-roles">
        {[...t.parts,{id:'gm' as const,name:'Game master',about:'Speak for Tony and the people of Velvetaine. Set the scene and decide what follows.'}].map(p=>{
          const Icon=marks[p.id];
          const who=t.seats[p.id];
          const canTake=!who && !mine && (!t.reserved || p.id===t.reserved);
          const you=mine===p.id;
          return <article key={p.id} data-part={p.id} className={you?'fp-yours':''}>
            <div className="fp-badge"><Icon/></div>
            <div>
              <span className="fp-over">{you?'You':who || 'Open seat'}{t.scene.focus===p.id && ' · Spotlight'}</span>
              <h3>{p.name}</h3>
              <p>{p.about}</p>
            </div>
            {canTake && <button aria-label={'Choose '+p.name} onClick={()=>open({kind:'claim',id:p.id})}><ArrowRight/></button>}
          </article>;
        })}
      </div>
      {(mine || t.admin) && Object.keys(t.seats).length>0 &&
        <details className="fp-manage" onToggle={showDetails}>
          <summary>Manage seats</summary>
          <p>Free a seat if someone has stepped away. A member can only return to the part they first chose.</p>
          {(Object.keys(t.seats) as Seat[]).filter(p=>p===mine||t.admin).map(p=>
            <button className="fp-btn" key={p} onClick={()=>open({kind:'release',id:p})}>Free {partName(t,p)} · {t.seats[p]}</button>)}
        </details>}
    </div>
  </section>;
}

function showDetails(event:SyntheticEvent<HTMLDetailsElement>) {
  const box=event.currentTarget;
  if(box.open) box.scrollIntoView({block:'nearest'});
}

const headings=['People','Evidence','Leads','Held cues'];
export function File({table:t,open}:Props) {
  const gm=t.mine==='gm';
  const boilon=t.mine==='boilon'&&t.scene.cast.includes('boilon');
  return <section className="fp-scroll">
    <div className="fp-bound fp-files">
      <div className="fp-over">Velvetaine · Case file</div>
      <h2>What we know</h2>
      <p>The facts at dinner, plus anything revealed since. A claim is only as good as the person who made it.</p>
      {headings.map((group,i)=>{
        const rows=t.cards.filter(c=>(c.stage==='hold'?3:c.kind==='Person'?0:c.kind==='Item'?1:2)===i);
        if(!rows.length)return null;
        return <div className="fp-group" key={group}>
          <h3>{group} {i===3 && <LockKeyhole/>}</h3>
          {rows.map(c=>{
            const Icon=items[c.id as keyof typeof items] ?? UserRound;
            const shared=t.reveals.includes(c.id);
            const cueHere=c.id==='later1'?/drive-in/i.test(t.scene.place):t.scene.place==='The Gilded Horn';
            return <details key={c.id} onToggle={showDetails}>
              <summary><Icon/><span>{c.name}{shared&&<small>{c.kind==='Item'?'Shown':'Revealed'}</small>}</span></summary>
              <div className="fp-info">
                <p>{c.text}</p>
                {shared && c.kind==='Item' && <p className="fp-note"><ScanFace/>Boilón has since shown this to the room.</p>}
                {gm && c.note && <p className="fp-note"><LockKeyhole/>{c.note}</p>}
                {boilon && !shared && ['tank','ring'].includes(c.id) &&
                  <button className="fp-btn" onClick={()=>open({kind:'share',id:c.id})}>Show the room</button>}
                {gm && c.stage==='hold' && <>
                  <p>{c.when}</p>
                  {cueHere?<button className="fp-btn" onClick={()=>open({kind:'cue',id:c.id})}>Review cue</button>:
                    <p className="fp-note">{c.id==='later1'?'Set the scene at the Sunrise Drive-In first.':'Only at the Gilded Horn.'}</p>}
                </>}
              </div>
            </details>;
          })}
        </div>;
      })}
      {(boilon||t.reveals.includes('polaroid')) && <div className="fp-group">
        <h3>{t.reveals.includes('polaroid')?'Shown to the room':'In your satchel'}</h3>
        <details onToggle={showDetails}>
          <summary><Mail/>Airstrip Polaroid</summary>
          <div className="fp-info"><p>Young Catalina stands beside a man in military gear who looks like Klassic. Signed E.L.</p>
          {!t.reveals.includes('polaroid')&&<button className="fp-btn" onClick={()=>open({kind:'share',id:'polaroid'})}><Sparkles/>Show the room</button>}</div>
        </details>
      </div>}
    </div>
  </section>;
}
