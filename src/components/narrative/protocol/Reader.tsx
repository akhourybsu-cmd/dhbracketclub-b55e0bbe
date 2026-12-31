import { Fragment, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import type { View } from './types';
import { number } from './types';

export function Reader({ v }: { v: View }) {
  const [which, set] = useState(v.chapters.length - 1);
  const [big, enlarge] = useState(false);
  const head = useRef<HTMLDivElement>(null);
  const c = v.chapters[which];
  const jump = (index: number) => {
    set(index);
    head.current?.scrollIntoView({ block: 'start' });
  };
  if (!c)
    return (
      <div className="fp-stack">
        <h2>The novella</h2>
        <p>When a pivotal scene closes, the GM can edit and publish the next chapter here.</p>
      </div>
    );
  const download = () => {
    const md =
      '# The Flamingo Protocol\n\n' +
      v.chapters.map((x, i) => '## ' + (i + 1) + '. ' + x.title + '\n\n' + x.body).join('\n\n') +
      '\n';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    link.download = 'The-Flamingo-Protocol.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <div className="fp-stack" ref={head}>
      <div className="fp-row">
        <select aria-label="Read chapter" value={which} onChange={(e) => jump(Number(e.target.value))}>
          {v.chapters.map((x, i) => (
            <option value={i} key={i}>
              {number(i + 1)} · {x.title}
            </option>
          ))}
        </select>
        <button aria-pressed={big} aria-label="Larger text" onClick={() => enlarge(!big)}>
          Aa
        </button>
        <button aria-label="Export published book" onClick={download}>
          <Download size={17} />
        </button>
      </div>
      <article className="fp-paper" style={{ fontSize: big ? '23px' : '19px' }}>
        <small>The Flamingo Protocol &nbsp; / &nbsp; {number(which + 1)}</small>
        <h2>{c.title}</h2>
        {c.body.split(/\n+/).map((par, i) =>
          par.trim() === '* * *' ? (
            <div key={i} className="fp-divider">
              ✦
            </div>
          ) : (
            <p key={i}>
              {par.split(/(\*[^*]+\*)/g).map((text, j) => (
                <Fragment key={j}>
                  {text.startsWith('*') && text.endsWith('*') ? <em>{text.slice(1, -1)}</em> : text}
                </Fragment>
              ))}
            </p>
          ),
        )}
      </article>
      <div className="fp-actions">
        <button disabled={!which} onClick={() => jump(which - 1)}>
          <ChevronLeft size={16} /> Previous
        </button>
        <button onClick={() => jump(which)}>Top</button>
        <button disabled={which >= v.chapters.length - 1} onClick={() => jump(which + 1)}>
          Next <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
