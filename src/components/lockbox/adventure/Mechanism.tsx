import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, CornerUpLeft, KeyRound, LockKeyhole, Plus } from 'lucide-react';
import { adjacent, flow, type Puzzle } from '@/lib/lockbox/adventure';
import './mechanism.css';

type Props = {
  puzzle: Puzzle;
  board: number[];
  onTap: (index: number) => void;
  hint: number | null;
  disabled: boolean;
};
type ControlProps = Pick<Props, 'onTap' | 'hint' | 'disabled'>;

function Control({
  index,
  label,
  onTap,
  hint,
  disabled,
  children,
  pressed,
  position,
  unavailable = false,
  className = '',
}: ControlProps & {
  index: number;
  label: string;
  children: ReactNode;
  pressed?: boolean;
  position?: number;
  unavailable?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      style={position === undefined ? undefined : ({ '--lbm-index': position } as React.CSSProperties)}
      data-action={index}
      data-hint={hint === index}
      aria-label={(hint === index ? 'Hint: ' : '') + label}
      aria-pressed={pressed}
      disabled={disabled}
      aria-disabled={unavailable || disabled}
      onClick={() => {
        if (!unavailable && !disabled) onTap(index);
      }}
    >
      {children}
    </button>
  );
}

const locationOf = (i: number, width: number) =>
  'Row ' + (Math.floor(i / width) + 1) + ', column ' + (1 + (i % width));

function Dials({ puzzle: { linked, target }, board, ...controls }: Props) {
  return (
    <>
      <div className="lbm-legend" aria-hidden="true">
        Target
      </div>
      <div className="lbm-dials">
        {board.map((digit, i) => {
          const paired = linked && i + 1 < board.length;
          const match = digit === target[i];
          return (
            <Control
              {...controls}
              key={i}
              index={i}
              className={'lbm-wheel' + (match ? ' is-lit' : '')}
              label={`Dial ${i + 1}, ${digit} of 0 to 5. Target ${target[i]}. Advance${paired ? ' both this dial and the next' : ' dial'}.`}
            >
              <>
                <span className="lbm-goal">{target[i]}</span>
                <span className="lbm-reel">
                  <span key={digit} className="lbm-numbers" aria-hidden="true">
                    <span>{(digit + 5) % 6}</span>
                    <b>{digit}</b>
                    <span>{(digit + 1) % 6}</span>
                  </span>
                </span>
                <span className="lbm-step">{match ? <Check /> : <Plus />}</span>
                {paired && (
                  <span className="lbm-coupler">
                    <ChevronRight />
                  </span>
                )}
              </>
            </Control>
          );
        })}
      </div>
    </>
  );
}

function Trail({ puzzle: { size, target }, board, ...controls }: Props) {
  const current = board[board.length - 1],
    previous = board[board.length - 2];
  const points = board.map((i) => (i % size) + 0.5 + ',' + (Math.floor(i / size) + 0.5)).join(' ');
  // Only the key can start a drag. Capturing it on the grid prevents releasing
  // over a tile from also counting as a tap. The same rules gate both inputs.
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (
      controls.disabled ||
      !event.isPrimary ||
      event.button !== 0 ||
      !(event.target as Element).closest('.lbm-current')
    )
      return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const grid = event.currentTarget;
    if (controls.disabled || !grid.hasPointerCapture?.(event.pointerId)) return;
    const tile = grid.ownerDocument
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>('button[data-action]');
    if (tile && grid.contains(tile) && tile.getAttribute('aria-disabled') === 'false') {
      controls.onTap(Number(tile.dataset.action));
    }
  };
  return (
    <div className="lbm-grid lbm-trail" onPointerDown={start} onPointerMove={drag}>
      {target.map((tile, i) => {
        if (!tile) return <Blank key={i} />;
        const here = i === current,
          undo = i === previous,
          visited = board.includes(i);
        const available = !visited && target[current] !== 3 && adjacent(size, i, current);
        const state = here ? 'current' : undo ? 'back' : visited ? 'visited' : available ? 'open' : 'empty';
        const kind = tile === 3 ? 'exit' : tile === 2 ? 'start' : 'tile';
        const action = here ? 'current key' : undo ? 'step back' : available ? 'move here' : state;
        return (
          <Control
            {...controls}
            key={i}
            index={i}
            unavailable={!undo && !available}
            className={'lbm-tile lbm-' + state}
            label={locationOf(i, size) + ', ' + kind + ', ' + action}
          >
            <span className="lbm-marker">
              {here ? <KeyRound /> : undo ? <CornerUpLeft /> : tile === 3 ? <LockKeyhole /> : null}
            </span>
          </Control>
        );
      })}
      <svg aria-hidden="true" className="lbm-trace" viewBox={`0 0 ${size} ${size}`}>
        <polyline
          points={points}
          fill="none"
          stroke="#4affc6"
          strokeWidth=".105"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

function Blank() {
  return <span aria-hidden="true" className="lbm-blank" />;
}

function Lamps({ puzzle: { size }, board, ...controls }: Props) {
  const [aim, setAim] = useState(-1);
  return (
    <div
      className="lbm-grid lbm-lamps"
      onPointerLeave={() => setAim(-1)}
      onBlur={() => setAim(-1)}
      onFocus={(event) => setAim(Number(event.target.dataset.action))}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse')
          setAim(Number((event.target as Element).closest('button')?.dataset.action ?? -1));
      }}
    >
      {board.map((lit, i) => (
        <Control
          {...controls}
          key={i}
          index={i}
          label={locationOf(i, size) + (lit ? ', lamp on' : ', lamp off')}
          pressed={!!lit}
          className={'lbm-lens' + (aim >= 0 && adjacent(size, i, aim) ? ' linked' : '')}
        >
          <span className="lbm-mount">
            <span className="lbm-glass">
              <svg viewBox="0 0 40 40" aria-hidden="true">
                {lit ? (
                  <path d="M20 1l3 14 9-7-7 9 14 3-14 3 7 9-9-7-3 14-3-14-9 7 7-9-14-3 14-3-7-9 9 7Z" />
                ) : (
                  <path d="M18 11h4v7h7v4h-7v7h-4v-7h-7v-4h7Z" />
                )}
              </svg>
            </span>
          </span>
        </Control>
      ))}
    </div>
  );
}

const outlets = [
  { bit: 1, name: 'up', end: '50 0' },
  { bit: 2, name: 'right', end: '100 50' },
  { bit: 4, name: 'down', end: '50 100' },
  { bit: 8, name: 'left', end: '0 50' },
];
const elbows: Record<number, string> = {
  3: 'M50 0V24Q50 50 76 50H100',
  6: 'M100 50H76Q50 50 50 76V100',
  12: 'M50 100V76Q50 50 24 50H0',
  9: 'M0 50H24Q50 50 50 24V0',
};

function Pipe({ mask, lit }: { mask: number; lit: boolean }) {
  const d =
    elbows[mask] ??
    outlets
      .filter((o) => mask & o.bit)
      .map((o) => 'M50 50L' + o.end)
      .join(' ');
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="lbm-pipe" fill="none" strokeLinecap="round">
      <path d={d} stroke="#08100f" strokeWidth="48" />
      <path d={d} stroke="#a9672e" strokeWidth="42" />
      <path d={d} stroke="#fbd38a" strokeWidth="36" />
      <path d={d} stroke="#2b1910" strokeWidth="29" />
      <path d={d} stroke={lit ? '#13d7b7' : '#162c32'} strokeWidth="25" />
      <path d={d} stroke={lit ? '#b1fff0' : '#395559'} strokeWidth={lit ? 11 : 6} />
      {outlets.map(({ bit }, i) =>
        mask & bit ? (
          <g key={bit} transform={`rotate(${i * 90} 50 50)`}>
            <path d="M26 10V4H74V10" stroke="#764019" strokeWidth="4" />
            <path d="M25 5H75" stroke="#efbe69" strokeWidth="5" />
          </g>
        ) : null,
      )}
    </svg>
  );
}

function Pipes({ puzzle, board, ...controls }: Props) {
  const { size, target } = puzzle;
  const lit = new Set(flow(puzzle, board));
  const out = (target[1] + 1) * size - 1;
  return (
    <div className="lbm-grid lbm-pipes">
      {board.map((mask, i) => {
        if (!mask) return <Blank key={i} />;
        const edges = outlets
          .filter((o) => mask & o.bit)
          .map((o) => o.name)
          .join(', ');
        const end = i === target[0] * size ? ', inlet' : i === out ? ', outlet' : '';
        return (
          <Control
            {...controls}
            index={i}
            key={i}
            unavailable={mask === 15}
            className="lbm-tile"
            label={
              locationOf(i, size) +
              end +
              ', ' +
              edges +
              (lit.has(i) ? ', flowing' : ', dry') +
              (mask === 15 ? ', fixed' : ', rotate clockwise')
            }
          >
            <Pipe key={mask} mask={mask} lit={lit.has(i)} />
          </Control>
        );
      })}
      {target.map((row, i) => (
        <span
          key={i}
          className={
            'lbm-port ' + (i ? 'out' : 'in') + (!i || (lit.has(out) && board[out] & 2) ? ' lit' : '')
          }
          style={{ top: (100 * (row + 0.5)) / size + '%' }}
          aria-hidden="true"
        >
          <ChevronRight />
        </span>
      ))}
    </div>
  );
}

function Weights({ puzzle: { target }, board, ...controls }: Props) {
  const [total, pieces, ...weights] = target;
  const count = board.filter(Boolean).length;
  const sum = board.reduce((a, b, i) => a + b * weights[i], 0);
  return (
    <>
      <div className="lbm-meter" aria-live="polite">
        {(
          [
            [sum, total, 'Weight'],
            [count, pieces, 'Pieces'],
          ] as const
        ).map(([value, goal, label]) => (
          <span key={label} className={value === goal ? 'balanced' : value > goal ? 'over' : ''}>
            <span>{label}</span>
            <b>{value}</b> / {goal}
          </span>
        ))}
      </div>
      <div className="lbm-grid lbm-scales" data-rows={weights.length / 3}>
        {weights.map((v, i) => (
          <Control
            {...controls}
            index={i}
            key={i}
            pressed={!!board[i]}
            className="lbm-weight"
            label={locationOf(i, 3) + ', weight ' + v}
          >
            <>
              <span className="lbm-mass">{v}</span>
              {!!board[i] && <Check aria-hidden="true" />}
            </>
          </Control>
        ))}
      </div>
    </>
  );
}

const gemNames = ['teal circle', 'gold diamond', 'red triangle', 'blue cross'];
const gemPaths = [
  'M20 5a15 15 0 1 0 .01 0Z',
  'M20 1L37 20 20 39 3 20Z',
  'M20 3L39 35H1Z',
  'M8 2L20 14 32 2 38 8 26 20 38 32 32 38 20 26 8 38 2 32 14 20 2 8Z',
];

function Gem({ n }: { n: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className={'lbm-gem gem-' + n}>
      <path d={gemPaths[n]} fill="currentColor" />
      <path
        d={gemPaths[n]}
        transform="translate(5 5) scale(.75)"
        fill="none"
        stroke="#fff"
        strokeOpacity=".48"
        strokeWidth="1.75"
      />
    </svg>
  );
}

function Mosaic({ puzzle: { target, size }, board, ...controls }: Props) {
  // A new key restarts the shift only on the row/column that was touched.
  const [shift, setShift] = useState({ index: -1, turn: 0 });
  const move = (index: number) => {
    setShift((s) => ({ index, turn: s.turn + 1 }));
    controls.onTap(index);
  };
  const label = (i: number) => {
    const row = i < size;
    const cells = (arr: number[]) =>
      arr
        .filter((_, j) => (row ? Math.floor(j / size) === i : j % size === i - size))
        .map((v) => gemNames[v])
        .join(', ');
    return `${row ? 'Slide row ' + (i + 1) + ' right' : 'Slide column ' + (i - size + 1) + ' down'}. Current: ${cells(board)}. Goal: ${cells(target)}.`;
  };
  return (
    <>
      <div className="lbm-sample">
        <span>Match</span>
        <div className="lbm-grid">
          {target.map((value, i) => (
            <Gem key={i} n={value} />
          ))}
        </div>
      </div>
      <div className="lbm-grid lbm-design">
        {board.map((v, i) => {
          const x = i % size,
            y = Math.floor(i / size);
          const axis = shift.index === y ? 'row' : shift.index === x + size ? 'col' : '';
          return (
            <span key={i} className={'lbm-inlay' + (v === target[i] ? ' placed' : '')}>
              <span key={axis ? shift.turn : 0} className={axis ? 'lbm-slide-' + axis : ''}>
                <Gem n={v} />
              </span>
            </span>
          );
        })}
        {Array.from({ length: size * 2 }, (_, i) => (
          <Control
            key={i}
            {...controls}
            index={i}
            label={label(i)}
            onTap={move}
            position={i % size}
            className={'lbm-shift ' + (i < size ? 'row' : 'col')}
          >
            {i < size ? <ChevronRight /> : <ChevronDown />}
          </Control>
        ))}
      </div>
    </>
  );
}

const boards = { dials: Dials, lamps: Lamps, trail: Trail, pipes: Pipes, weights: Weights, mosaic: Mosaic };
const names = {
  dials: 'Number dials',
  lamps: 'Light panel',
  trail: 'Key path',
  pipes: 'Pipe circuit',
  weights: 'Balance weights',
  mosaic: 'Sliding gems',
};

export function Mechanism(props: Props) {
  const { size, kind } = props.puzzle;
  const Board = boards[kind];
  const width = kind === 'weights' ? 3 : size;
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const from = e.target as HTMLElement;
    if (!from.matches('button[data-action]')) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const stride =
      kind !== 'mosaic' && kind !== 'dials' && ['ArrowUp', 'ArrowDown'].includes(e.key) ? width : 1;
    const max = kind === 'mosaic' ? size * 2 : kind === 'trail' ? size * size : props.board.length;
    for (let i = Number(from.dataset.action) + stride * dir; i >= 0 && i < max; i += stride * dir) {
      const next = e.currentTarget.querySelector<HTMLButtonElement>(`button[data-action="${i}"]`);
      if (next) {
        next.focus({ preventScroll: true });
        break;
      }
    }
  };
  return (
    <div className="lb-mechanism" role="group" aria-label={names[kind]} data-kind={kind} onKeyDown={step}>
      <div className="lbm-panel" style={{ '--lbm-cols': width } as React.CSSProperties}>
        <div className="lbm-engraving" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <Board {...props} />
      </div>
    </div>
  );
}
