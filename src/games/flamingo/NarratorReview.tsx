import { BookOpen, Check, CircleAlert, PenLine, RotateCw } from 'lucide-react';
import type { Narration } from './narration';

export function NarratorReview({review,original,handoff,revise,retry,clarifyDirection,confirmed,confirm,busy,camera}:{
  camera?:React.ReactNode;
  review:Narration; original:string; handoff:string; revise:(text:string)=>void;
  retry:()=>void; clarifyDirection:()=>void; confirmed:boolean; confirm:(value:boolean)=>void; busy:boolean;
}) {
  const {clarify,issues,corrections,evidence}=review;
  return <div className="fp-copy fp-narrator">
    <div className="fp-over">What I understood</div>
    <p>{review.intent}</p>
    {clarify ? <div className="fp-concern" role="status">
      <strong>One detail to clarify</strong><p>{clarify}</p>
      <button onClick={clarifyDirection} disabled={busy}><PenLine/>Clarify my direction</button>
    </div> : <>
      <div className="fp-over">For the table</div>
      <p className="fp-edited">{review.draft}</p>
      <p className="fp-edit-next">{handoff} · Saved to Story in progress when sent</p>
      {camera}
      {corrections.length>0 && <p className="fp-spellings"><b>Names</b>{corrections.map(({from,to},i)=>
        <span key={i}>{from} → {to}</span>)}</p>}
    </>}
    <div className={'fp-continuity'+(issues.length?' fp-concern':'')}>
      {issues.length ? <>
        <strong><CircleAlert/>Check continuity</strong>
        {issues.map(({message,source},i)=><div key={i}>
          <p>{message}</p>
          <details><summary>{source.label}</summary><p>{source.text}</p></details>
        </div>)}
        {!clarify && <label className="fp-check">
          <input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
          I’ve reviewed this and intend the change.
        </label>}
      </> : !clarify && <strong><Check/>No conflict found in the material checked</strong>}
      <details>
        <summary><BookOpen/>Story references</summary>
        <p>Based on the cast, scene, public turns, case file and selected passages.
          {review.limited?' Older material was only partly searched.':''}</p>
        {evidence.map(({label,text},i)=><blockquote key={i}><b>{label}</b><p>{text}</p></blockquote>)}
      </details>
    </div>
    <details><summary>Compare original</summary><p>{original}</p></details>
    <div className="fp-steps">
      {review.draft && <button disabled={busy} onClick={()=>revise(review.draft)}><PenLine/>Edit this version</button>}
      <button disabled={busy} onClick={retry}><RotateCw/>Try again</button>
    </div>
  </div>;
}
