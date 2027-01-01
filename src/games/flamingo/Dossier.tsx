import { useState, type SyntheticEvent } from 'react';
import { ArrowRight, Camera, Diamond, Film, LockKeyhole, Phone, Radio, ScanFace, ScrollText, Sparkles, UserRound, VenetianMask } from 'lucide-react';
import { partName, seatAvailable, type Seat, type Table } from './table';
import { Memory } from './Continuity';
import { Portrait } from './Art';
import { Evidence, Still } from './Gallery';
import { carrying, isActor, isProp, visible } from './shots';
import type { Panel } from './ActionSheet';

interface Props { table: Table; open:(p: Panel)=>void }

const billing = {klassic:'Actor with a pitch', taco:'Klassic’s co-star', boilon:'The Candy Man', gm:'Direct the scene'};
const items = {ring:Diamond, tank:Camera, tape:Film, insurance:Radio, napkin:ScrollText, later1:VenetianMask, later2:Phone};

export function Cast({table:t,open,play}:Props & {play:()=>void}) {
  const mine = t.mine;
  return <section className="fp-scroll">
    <div className="fp-bound fp-cast">
      <div className="fp-over">Casting · {Object.keys(t.seats).length} of 4 seated</div>
      <h2>{mine?partName(t,mine):seatAvailable(t)?'Choose a part':'The cast'}</h2>
      {mine && <div className="fp-brief">
        <div className="fp-over"><Portrait who={mine}/><LockKeyhole/>{mine==='gm'?'Director’s brief':'For your eyes only'}</div>
        <p>{t.aside ?? t.common}</p>
        <button className="fp-btn fp-primary" onClick={play}>Go to scene<ArrowRight/></button>
      </div>}
      {!mine && <p>{t.reserved?'You can return to '+partName(t,t.reserved)+' when the seat is free.':
        seatAvailable(t)?'Pick a part to read more. You can watch without taking a seat.':
        'All four seats are taken. Follow along in Scene or read the book.'}</p>}
      <div className="fp-roles">
        {[...t.parts,{id:'gm' as const,name:'Game master',about:'Speak for Tony and the people of Velvetaine. Set the scene and decide what follows.'}].map(p=>{

          const who=t.seats[p.id];
          const canTake=!who && !mine && (!t.reserved || p.id===t.reserved);
          const you=mine===p.id;
          return <button key={p.id} data-part={p.id} className={you?'fp-yours':''}
            aria-label={(canTake?'Choose ':'About ')+p.name}
            onClick={()=>open({kind:canTake?'claim':'profile',id:p.id})}>
            <Portrait who={p.id}/>
            <span className="fp-role-name">
              <span className="fp-over">{you?'You':who || 'Open seat'}{t.scene.focus===p.id && (you?' · Your turn':who?' · Up next':' · Needed')}</span>
              <strong>{p.name}</strong>
              <small>{billing[p.id]}</small>
            </span>
            <ArrowRight/>
          </button>;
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

const headings=['Evidence','Leads','Held cues'];
const billingNames: Record<string,string>={tony:'Tony',catalina:'Catalina',darla:'Darla',slick:'Slick',donnie:'Donnie'};
export function File({table:t,open}:Props) {
  const gm=t.mine==='gm';
  const boilon=carrying(t);
  const [person,setPerson]=useState('');
  const [expanded,setExpanded]=useState<string[]>([]);
  const people=t.cards.filter(c=>c.kind==='Person' && c.stage!=='hold');
  const profile=people.find(c=>c.id===person);
  function toggle(id:string,e:SyntheticEvent<HTMLDetailsElement>){
    setExpanded(e.currentTarget.open?prev=>[...prev,id]:prev=>prev.filter(k=>k!==id));
    showDetails(e);
  }
  return <section className="fp-scroll">
    <div className="fp-bound fp-files">
      <div className="fp-over">Velvetaine · 1984</div>
      <h2>Case file</h2>
      <Memory table={t}/>
      <div className="fp-group fp-people">
        <h3>People</h3>
        <div className="fp-headshots">{people.map(c=><button key={c.id} aria-label={c.name}
          aria-expanded={c.id===person} onClick={()=>setPerson(c.id===person?'':c.id)}>
          {isActor(c.id)?<Still id={c.id}/>:<UserRound/>}
          {billingNames[c.id]??c.name}
        </button>)}</div>
        {profile && <div className="fp-bio fp-info">
          {isActor(profile.id) && <Still id={profile.id}/>}
          <div><h3>{profile.name}</h3>
            {profile.id==='donnie' && <span className="fp-over">Memory · Spring 1982</span>}
            <p>{profile.text}</p>
            {gm && profile.note && <p className="fp-note"><LockKeyhole/>{profile.note}</p>}
          </div>
        </div>}
      </div>
      <div className="fp-file-rows">
      {headings.map((group,i)=>{
        const rows=t.cards.filter(c=>(c.stage==='hold'?2:c.kind==='Person'?-1:c.kind==='Item'?0:1)===i)
          .sort((a,b)=>Number(b.id==='ring')-Number(a.id==='ring'));
        if(!rows.length)return null;
        return <div className="fp-group" key={group}>
          <h3>{group} {i===2 && <LockKeyhole/>}<small>{String(rows.length+(i===0?1:0)).padStart(2,'0')}</small></h3>
          {rows.map(c=>{
            const Icon=items[c.id as keyof typeof items] ?? UserRound;
            const shared=t.reveals.includes(c.id);
            const cueHere=c.id==='later1'?/drive-in/i.test(t.scene.place):t.scene.place==='The Gilded Horn';
            const still=c.id==='ring'&&shared?'palm':c.id;
            const picture=i===0 && isProp(still) && visible(t,still)?still:undefined;
            return <details key={c.id} onToggle={e=>toggle(c.id,e)}>
              <summary>{picture?<Still id={picture}/>:<i><Icon/></i>}<span>{c.name}{shared&&<small>{c.kind==='Item'?'Shown':'Revealed'}</small>}</span></summary>
              <div className="fp-info">
                {picture && expanded.includes(c.id) && <Evidence id={picture}/>}
                {picture==='palm' && expanded.includes(c.id) && <Evidence id="ring" compact/>}
                {shared && c.kind==='Item' && <span className="fp-over">At the end of chapter 8</span>}
                <p>{c.text}</p>
                {shared && c.kind==='Item' && <p className="fp-note"><ScanFace/>Boilón has since shown this to the room.</p>}
                {gm && c.note && <p className="fp-note"><LockKeyhole/>{c.note}</p>}
                {boilon && !shared && ['tank','ring'].includes(c.id) &&
                  <button className="fp-btn fp-primary" onClick={()=>open({kind:'share',id:c.id})}>Show the room</button>}
                {gm && c.stage==='hold' && <>
                  <p>{c.when}</p>
                  {cueHere?<button className="fp-btn" onClick={()=>open({kind:'cue',id:c.id})}>Review cue</button>:
                    <p className="fp-note">{c.id==='later1'?'Set the scene at the Sunrise Drive-In first.':'Only at the Gilded Horn.'}</p>}
                </>}
              </div>
            </details>;
          })}
          {i===0 && <details onToggle={e=>toggle('warning',e)}>
            <summary><Still id="warning"/>The lipstick warning</summary>
            {expanded.includes('warning') && <div className="fp-info"><Evidence id="warning"/>
              <p>Darla delivered the dinner napkin. Who wrote the warning remains an open question.</p></div>}
          </details>}
        </div>;
      })}
      {(boilon||t.reveals.includes('polaroid')) && <div className="fp-group">
        <h3>{t.reveals.includes('polaroid')?'Shown to the room':'In your satchel'}</h3>
        <details onToggle={e=>toggle('polaroid',e)}>
          <summary><Still id="polaroid"/>Airstrip Polaroid</summary>
          <div className="fp-info">{expanded.includes('polaroid') && <Evidence id="polaroid"/>}
          <p>Young Catalina stands beside a man in military gear who looks like Klassic. Signed E.L.</p>
          {!t.reveals.includes('polaroid')&&<button className="fp-btn" onClick={()=>open({kind:'share',id:'polaroid'})}><Sparkles/>Show the room</button>}</div>
        </details>
      </div>}
      </div>
    </div>
  </section>;
}
