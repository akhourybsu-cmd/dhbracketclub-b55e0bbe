import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, ChevronRight, Coins, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { assayHint, createAssayPuzzle, inspectAssay, turnAssayTile } from '@/lib/deepClaim/assayPuzzle';
import {
  LAMP_LENSES, lensUnlocked,
  type AssayRecord, type CompanyRank, type Lens,
} from '@/lib/deepClaim/prospecting';
import type { useDeepClaimAssay } from '@/hooks/useDeepClaimAssay';
import type { CompanyPlanScope } from '@/lib/deepClaim/companyPlan';
import type { DeepClaimAudio } from '@/lib/deepClaim/audio';
import { ClaimButton, ClaimDialog, ClaimMeter } from './DeepClaimPrimitives';
import './deepClaimProspecting.css';

export type ProspectView = 'rank' | 'bench' | 'lamps';
type Play = DeepClaimAudio['play'];

// Small enough for the HUD. The same brass body holds each earned crystal.
export function ClaimLantern({ color }: { color: string }) {
  return <svg viewBox="0 0 32 36" aria-hidden="true" shapeRendering="crispEdges" className="dcl-prospect-lantern">
    <path fill="#211d19" d="M10 8V3h3V1h6v2h3v5h3v4h2v4h-2v12h2v6H5v-6h2V16H5v-4h2V8z"/>
    <path fill="#bd8248" d="M11 8V4h2V2h6v2h2v4h-2V5h-6v3zM8 14h16v15H8zM7 29h18v4H7z"/>
    <path fill="#604132" d="M10 14h12v14H10zM7 31h18v2H7z"/>
    <path fill="#ffcb7d" d="M9 9h14v3h2v2H7v-2h2zM8 29h13v1H8z"/>
    <path fill="#a9693b" d="M7 12h18v2H7zM16 9h7v3h-7z"/>
    <path fill="#ffe3a5" d="M10 9h5v2h-5zM8 15h1v10H8z"/>
    <path fill={color} d="M12 15h8v2h2v8h-2v2h-8v-2h-2v-8h2z"/>
    <path fill="#fff" opacity=".87" d="M12 17h2v5h-2zM15 21h2v-2h1v3h1v3h-5v-2h1z"/>
    <path fill="#513524" d="M8 19h16v1H8zM8 24h16v1H8z" opacity=".45"/>
  </svg>;
}

function lightStyle(color: string): CSSProperties {
  return { '--lens': color } as CSSProperties;
}

export function RankEmblem({ rank, lamp, onOpen }: { rank: CompanyRank; lamp: Lens; onOpen: () => void }) {
  const ready = rank.awards.filter(item => item.ready).length;
  return <button type="button" className="dcl-rank-toggle" style={lightStyle(lamp.color)} onClick={onOpen}
    aria-label={`Company rank ${rank.level}, ${rank.name}. ${rank.xp} XP. ${ready} rewards ready. Open rank and assay bench`}>
    <ClaimLantern color={lamp.color} /><b key={rank.level}>{rank.level}</b>
    {!!ready && <i aria-hidden="true">!</i>}
    <span><span style={{ width: (100 * (rank.xp - rank.floor) / (rank.next - rank.floor)) + '%' }} /></span>
  </button>;
}

function RankBook({ rank, onAward, onGoals, onBench }: {
  rank: CompanyRank; onAward: (key: string) => void; onGoals: () => void; onBench: () => void;
}) {
  const nextLens = LAMP_LENSES.find(lens => 'rank' in lens && lens.rank > rank.level);
  const paid = rank.awards.filter(item => item.ready);
  return <div className="dcl-prospect-book">
    <section className="dcl-rank-plaque">
      <div className="dcl-rank-medal"><small>Rank</small><b>{rank.level}</b></div>
      <div><strong>{rank.name}</strong>
        <ClaimMeter label="Company experience" max={rank.next - rank.floor} value={rank.xp - rank.floor} />
        <span>{rank.next - rank.xp} XP to {rank.nextName}</span>
      </div>
    </section>
    {nextLens && 'rank' in nextLens && <span className="dcl-rank-lens"><ClaimLantern color={nextLens.color} />{nextLens.name} lamp at rank {nextLens.rank}</span>}
    {rank.awards.length > 0 && <div className="dcl-rank-awards">
      <h3>{paid.length ? 'Ready to claim' : 'Next payday'}</h3>
      {(paid.length ? paid : rank.awards.slice(0, 2)).map(item => <button type="button" key={item.key} onClick={() => onAward(item.key)}>
        <Coins size={18} aria-hidden /><span><strong>{item.name}</strong>
          <small>{item.label} · {Math.min(item.progress, item.target)} / {item.target}</small></span>
        <b>+{item.reward} cr</b><ChevronRight size={16} aria-hidden />
      </button>)}
    </div>}
    <div className="dcl-dialog-actions">
      <ClaimButton onClick={onGoals}>Choose a goal</ClaimButton>
      <ClaimButton primary onClick={onBench}>Play assay <ArrowRight size={16} aria-hidden /></ClaimButton>
    </div>
    <details className="dcl-rank-details">
      <summary>Company XP · {rank.xp.toLocaleString()}</summary>
      {rank.sources.map(source => <div key={source.name}><span>{source.name}</span><span>{source.count} × {source.rate}</span><b>{source.xp} XP</b></div>)}
    </details>
  </div>;
}

function LampRack({ record, rank, lamp, equip }: { record: AssayRecord; rank: number; lamp: Lens; equip: (lens: Lens) => void }) {
  return <section className="dcl-lamp-rack">
    <p>Choose the light for your camp and mine.</p>
    <div>{LAMP_LENSES.map(lens => {
      const owned = lensUnlocked(lens, rank, record.solved);
      const active = lens.name === lamp.name;
      return <button style={lightStyle(lens.color)} key={lens.name} type="button" aria-pressed={active} disabled={!owned} onClick={() => equip(lens)}>
        <ClaimLantern color={lens.color} /><b>{lens.name}</b>
        <small>{active ? 'Equipped' : owned ? 'Equip' : 'rank' in lens ? 'Rank ' + lens.rank : record.solved + ' / ' + lens.boards + ' assays'}</small>
      </button>;
    })}</div>
  </section>;
}

const PATHS = ['M32 32V0', 'M32 32H64', 'M32 32V64', 'M32 32H0'];
const DIRECTIONS = ['up', 'right', 'down', 'left'];
function Vein({ mask, source, fixed, lit }: { mask: number; source: boolean; fixed: boolean; lit: boolean }) {
  const track = PATHS.filter((_, i) => mask & (1 << i)).join(' ');
  return <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M6 9h7V6h10M56 54H44v3h-6M8 43v7m48-26v-7" stroke="#ffdfb01a" strokeWidth="3" fill="none" />
    <path d={track} stroke="#101814" strokeWidth="14"/>
    <path d={track} stroke={lit ? 'var(--lens)' : '#938579'} strokeWidth="8"/>
    <path d={track} stroke={lit ? '#fffad1' : '#c7b69e'} strokeWidth="2"/>
    {source ? <g transform="translate(32 32)"><path d="M-11-14H11V13H-11z" fill="#30251e" stroke="#eebb77" strokeWidth="2"/><path d="M3-11-7 2H0L-3 11 7-3H0Z" fill="#fff5cb"/></g>
      : <g fill={lit ? 'var(--lens)' : '#6e6861'} stroke="#1b231f" strokeWidth="3">
        <path d="M32 20 44 32 32 44 20 32Z" /><path d="M32 23 39 31H25Z" stroke="none" fill="#fff" opacity={lit ? 0.88 : 0.3}/>
      </g>}
    {fixed && <path d="M5 5h6v6H5zM53 5h6v6h-6zM5 53h6v6H5zM53 53h6v6h-6z" fill="#eab775" stroke="#2c2822" />}
  </svg>;
}

type BenchProps = ReturnType<typeof useDeepClaimAssay> & { onReturn?: () => void; play: Play; equip: (lens: Lens) => void };

function AssayBench({ record, save, play, lamp, equip, onReturn }: BenchProps) {
  const [win, setWin] = useState<{ index: number; turns: number } | null>(null);
  const [hint, setHint] = useState<number | null>(null);
  const history = useRef<number[][]>([]);
  const displayWin = win && win.index + 1 === record.solved ? win : null;
  const index = displayWin?.index ?? record.solved;
  const puzzle = useMemo(() => createAssayPuzzle(index), [index]);
  const tiles = displayWin ? puzzle.solution : record.tiles ?? puzzle.initial;
  const { lit, count } = inspectAssay(puzzle, tiles);
  const { size, fixed } = puzzle;
  const next = LAMP_LENSES.find(lens => 'boards' in lens && lens.boards > record.solved);
  const reward = LAMP_LENSES.find(lens => 'boards' in lens && lens.boards === record.solved);
  const tip = hint ?? (index === 0 && !record.turns ? 4 : null);
  const first = useRef<HTMLButtonElement>(null);
  const proceed = useRef<HTMLButtonElement>(null);
  const lastChange = useRef(record);

  useEffect(() => {
    // Another tab may have advanced to a different board.
    const last = lastChange.current;
    if (last.solved !== record.solved || last.turns !== record.turns || last.tiles !== record.tiles) {
      history.current = []; setHint(null); setWin(null);
    }
    lastChange.current = record;
  }, [record]);
  useEffect(() => { if (win) proceed.current?.focus({ preventScroll: true }); }, [win]);
  function change(value: AssayRecord) {
    lastChange.current = value;
    setHint(null);
    save(value);
  }
  function turn(cell: number) {
    if (fixed[cell] || displayWin) return;
    const updated = turnAssayTile(puzzle, tiles, cell);
    const result = inspectAssay(puzzle, updated);
    if (result.solved) {
      play('complete');
      history.current = [];
      setWin({ index, turns: record.turns + 1 });
      change({ ...record, solved: index + 1, tiles: null, turns: 0 });
    } else {
      play(result.count > count ? 'deposit' : 'menu_select');
      history.current = [...history.current.slice(-63), tiles];
      change({ ...record, tiles: updated, turns: record.turns + 1 });
    }
  }
  return <section className="dcl-assay-bench">
    <div className="dcl-assay-panel">
      <div className="dcl-assay-info">
        <b>Seam {index + 1}</b>
        <span role="status">{count} / {tiles.length} lit</span>
        <span>{displayWin?.turns ?? record.turns} {(displayWin?.turns ?? record.turns) === 1 ? 'turn' : 'turns'}</span>
      </div>
      <div className="dcl-assay-grid" data-won={!!displayWin} style={{ gridTemplateColumns: `repeat(${size},minmax(0,1fr))` }}>
        {tiles.map((mask, cell) => {
          const x = 1 + cell % size, y = 1 + Math.floor(cell / size);
          const ways = DIRECTIONS.filter((_, i) => mask & (1 << i)).join(', ');
          return <button type="button" key={cell} disabled={fixed[cell] || !!displayWin}
            ref={cell === fixed.indexOf(false) ? first : undefined}
            data-lit={lit[cell]} data-hint={!displayWin && tip === cell}
            aria-label={`${tip === cell ? 'Hint. ' : ''}Row ${y}, column ${x}. ${cell === 0 ? 'Source' : lit[cell] ? 'Lit' : 'Dark'}. ${ways}. ${fixed[cell] ? 'Fixed' : 'Rotate clockwise'}`}
            onClick={() => turn(cell)}><Vein key={mask} mask={mask} fixed={fixed[cell]} source={cell === 0} lit={lit[cell]} /></button>;
        })}
      </div>
    </div>
    <div className="dcl-assay-options">
    {displayWin ? <div className="dcl-assay-result">
      <div role="status"><ClaimLantern color={reward?.color ?? lamp.color} />
        <span><strong>{reward ? reward.name + ' lamp unlocked' : 'Seam lit!'}</strong>
          <small>{record.solved} {record.solved === 1 ? 'assay' : 'assays'} complete{next && 'boards' in next ? ' · ' + (next.boards - record.solved) + ' to ' + next.name : ''}</small></span>
      </div>
      <div className="dcl-dialog-actions">
        {reward && <ClaimButton disabled={lamp.name === reward.name} onClick={() => equip(reward)}>{lamp.name === reward.name ? <><Check size={16} /> Equipped</> : 'Equip lamp'}</ClaimButton>}
        <button className="dcl-button is-primary" type="button" ref={proceed} onClick={() => {
          setWin(null); play('menu_select'); requestAnimationFrame(() => first.current?.focus({ preventScroll: true }));
        }}>Next seam <ArrowRight size={15} aria-hidden /></button>
      </div>
    </div> : <div className="dcl-assay-controls">
      <p aria-live="polite">{tip !== null
        ? <>Tap the marked tile to rotate it. Light the whole seam.<span className="sr-only"> Row {1 + Math.floor(tip / size)}, column {1 + tip % size}.</span></>
        : 'Tap to turn the tracks. Light every crystal from the bolt. Riveted tiles stay put.'}</p>
      <div>
        <ClaimButton disabled={!history.current.length} onClick={() => {
          const previous = history.current.pop();
          if (previous) { change({ ...record, tiles: previous, turns: Math.max(0, record.turns - 1) }); play('menu_back'); }
        }}><Undo2 size={15} aria-hidden /> Undo</ClaimButton>
        <ClaimButton disabled={!record.turns} onClick={() => {
          history.current = []; change({ ...record, tiles: null, turns: 0 }); play('menu_back');
        }}><RotateCcw size={15} aria-hidden /> Reset</ClaimButton>
        <ClaimButton primary onClick={() => { setHint(assayHint(puzzle, tiles)); play('menu_select'); }}>
          <Lightbulb size={15} aria-hidden /> Hint
        </ClaimButton>
      </div>
      {next && 'boards' in next && <span className="dcl-rank-lens"><ClaimLantern color={next.color} />{next.name} lamp · {record.solved} / {next.boards} assays</span>}
    </div>}
    {onReturn && <ClaimButton className="dcl-assay-return" onClick={onReturn}>Haul ready · Collect <ArrowRight size={16} aria-hidden /></ClaimButton>}
    </div>
  </section>;
}

export function DeepClaimProspecting({ view, rank, onView, onClose, onAward, onGoals, assay, play, reducedMotion, onReturn }: {
  view: ProspectView; rank: CompanyRank; assay: ReturnType<typeof useDeepClaimAssay>;
  onView: (view: ProspectView) => void; onClose: () => void; onAward: (key: string) => void;
  onGoals: () => void; play: Play; reducedMotion: boolean; onReturn?: () => void;
}) {
  const { lamp, record, save } = assay;
  const equip = (lens: Lens) => {
    if (lensUnlocked(lens, rank.level, record.solved)) { save({ ...record, lamp: lens.name }); play('upgrade'); }
  };
  return <ClaimDialog open onClose={onClose} className={`dcl-prospect-dialog ${view === 'bench' ? 'is-bench' : ''}`}
    title={view === 'bench' ? 'Assay Bench' : view === 'rank' ? 'Company rank' : 'Lamp rack'}>
    <div className="dcl-prospect" style={lightStyle(lamp.color)} data-still={reducedMotion}>
      <div className="dcl-segment" role="group" aria-label="Prospector activities">
        {(['rank', 'bench', 'lamps'] as const).map(item => <button type="button" key={item}
          aria-pressed={item === view} onClick={() => { play('menu_select'); onView(item); }}>
          {item === 'bench' ? 'Assay' : item === 'rank' ? 'Rank ' + rank.level : 'Lamps'}
        </button>)}
      </div>
      {view === 'rank' ? <RankBook rank={rank} onAward={onAward} onGoals={onGoals} onBench={() => onView('bench')} />
        : view === 'lamps' ? <LampRack record={record} lamp={lamp} rank={rank.level} equip={equip} />
        : <AssayBench {...assay} play={play} equip={equip} onReturn={onReturn} />}
      {view !== 'bench' && onReturn && <ClaimButton className="dcl-assay-return" onClick={onReturn}>Haul ready · Collect <ArrowRight size={16} aria-hidden /></ClaimButton>}
      {view !== 'rank' && <small className="dcl-assay-saved" role={assay.failed ? 'alert' : undefined}>
        {assay.failed ? 'Storage unavailable. Assays and lighting last for this visit.' : 'Assays and lighting save on this device.'}
      </small>}
    </div>
  </ClaimDialog>;
}

// Quietly baseline an existing company. Subsequent promotions wait until a
// return report, tutorial or transaction has finished before lighting the banner.
export function RankPromotion({ rank, scope, visible, play }: {
  rank: CompanyRank; scope: CompanyPlanScope; visible: boolean; play: Play;
}) {
  const key = 'dh:deep-claim:rank:v1:' + [scope.userId, scope.clubId, scope.companyId].map(encodeURIComponent).join(':');
  const previous = useRef<{ key: string; level: number }>();
  const [promotion, setPromotion] = useState<{ key: string; level: number; lens?: Lens } | null>(null);
  useEffect(() => {
    if (!visible) return;
    let prior = previous.current?.key === key ? previous.current.level : 0;
    try { prior = Math.max(prior, Number(localStorage.getItem(key)) || 0); } catch { /* session only */ }
    if (prior >= rank.level) return;
    previous.current = { key, level: rank.level };
    try { localStorage.setItem(key, String(rank.level)); } catch { /* session only */ }
    if (prior > 0) {
      const lens = LAMP_LENSES.filter(item => 'rank' in item && item.rank > prior && item.rank <= rank.level).at(-1);
      setPromotion({ key, level: rank.level, lens });
      play('tutorial_chapter');
    }
  }, [key, visible, rank.level, play]);
  useEffect(() => {
    if (!promotion) return;
    const timeout = window.setTimeout(() => setPromotion(null), 3900);
    return () => window.clearTimeout(timeout);
  }, [promotion]);
  if (!visible || promotion?.key !== key || promotion.level !== rank.level) return null;
  return <div className="dcl-promotion" role="status">
    {promotion.lens && <ClaimLantern color={promotion.lens.color} />}
    <span><small>Rank up · {rank.level}</small><strong>{rank.name}</strong></span>
    {promotion.lens && <b>{promotion.lens.name} lamp unlocked</b>}
  </div>;
}
