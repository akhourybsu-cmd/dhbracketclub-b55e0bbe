import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Flag, NotebookTabs } from 'lucide-react';
import type { ChainOwner } from '@/lib/arcade/chainRattleClient';
import {
  CHAIN_PARK_COURSES,
  getChainParkCourse,
  type ChainCourseId,
  type ChainParkCourse,
} from '@/lib/arcade/chainParkCourses';
import { readParkBest, readParkLast, readParkRound, type ParkRound } from '@/lib/arcade/chainParkRound';
import './chain-park.css';

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const strokesLabel = (value: number) => `${value} ${value === 1 ? 'stroke' : 'strokes'}`;
const parFor = (course: ChainParkCourse) => sum(course.holes.map((hole) => hole.par));
const net = (value: number) => (value === 0 ? 'E' : value > 0 ? `+${value}` : `−${Math.abs(value)}`);
const netLabel = (value: number) =>
  value === 0 ? 'Even par' : `${Math.abs(value)} ${value < 0 ? 'under' : 'over'} par`;
const scoreText = (record: { totalStrokes: number; toPar: number } | null) =>
  record ? `${record.totalStrokes} (${net(record.toPar)})` : '—';

function CourseBadge({ courseId }: { courseId: ChainCourseId }) {
  const ridge = courseId === 'ridge-eighteen';
  return (
    <svg
      className="cr-park-badge"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 128 64"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      data-park-badge={courseId}
    >
      {ridge ? (
        <>
          <path fill="#9bb3b8" d="M0 0h128v64H0z" />
          <path fill="#edce9d" d="M90 4h12v2h3v8h-3v2H90v-2h-3V6h3z" />
          <path fill="#6a8590" d="m0 29 13-9 7 3 15-13 6 4 12-8 15 13 8-4 14 12 14-9 24 14v32H0z" />
          <path fill="#4c5f6e" d="m0 40 21-13 7 4 18-19 6 2 7-9 17 19 5-3 23 18 11-5 13 7v23H0z" />
          <path fill="#c1c7b1" d="m36 23 10-11 6 2 7-9 12 14-10-6-3 3-5-2-4 5-3-2z" />
          <path fill="#384940" d="m0 44 14-7 20 4 28-11 24 2 26 10 16-7v29H0z" />
          <path fill="#7c766a" d="m9 60 17-13 23-2 18-10 21 1-6 3-14-1-16 10-21 2-14 12z" />
          <path
            fill="none"
            stroke="#d9ba85"
            strokeWidth="2"
            strokeDasharray="3 2"
            d="m9 58 22-9 23 2 21-8-10-4 16-7 14 3"
          />
          <path
            fill="#243b34"
            d="M4 45h2v-7h2v-5h2v5h2v7h2v3h-4v7H8v-7H4z M109 45h2v-6h2v-5h2v5h2v6h2v3h-4v6h-2v-6h-4z"
          />
          <path fill="#f2d2a6" d="m17 12 8 2 6 5 5-4 8-2-8 5-4 6-3-5z" />
          <path fill="#d29a69" d="M95 22h2v12h-2z M97 22h8v3h-8z" />
        </>
      ) : (
        <>
          <path fill="#8eafa0" d="M0 0h128v64H0z" />
          <path fill="#d0d3ad" d="M4 8h12V6h10v2h8v3H4z M81 5h9V3h11v2h7v3H81z" />
          <path fill="#67856b" d="M0 18h10v-4h12v-3h9v4h15v4h13v-5h14v-4h8v4h15v3h12v-5h14v4h6v48H0z" />
          <path fill="#43644c" d="M0 21h19v-3h18v4h17v-2h15v-4h19v2h14v4h26v42H0z" />
          <path fill="#829358" d="M0 30h18v-5h30v2h44v-4h21v6h15v35H0z" />
          <path fill="#a3a86d" d="m0 50 26-12 34-3 22-7 26 1 20 12v14l-35-12-31 7-34 3L0 62z" />
          <path fill="#548786" d="m60 21 9 1-11 8 2 7 19 4 8 7-8 9 8 7H72l-6-8 9-8-4-4-20-4-4-10z" />
          <path fill="#a0c4ad" d="M54 32h2v4h-2z M61 40h8v1h-8z M75 50h5v1h-5z" />
          <path
            fill="none"
            stroke="#e8d39b"
            strokeWidth="2"
            strokeDasharray="3 2"
            d="m13 52 24-10 20 2 22-9 19 1 14-8"
          />
          <path fill="#6a5741" d="m49 41 20-8 3 5-20 8z" />
          <path fill="#dac998" d="m50 39 18-7 1 2-18 7z m3 6 18-7 1 2-18 7z" />
          <path
            fill="#38543c"
            d="M11 29v-6h3v-4h8v3h4v7h-4v3h-4v5h-3v-6z M94 44v-6h3v-4h8v3h4v7h-4v3h-5v5h-3v-6z"
          />
          <path fill="#e4b2a1" d="M14 23h2v2h-2z M20 25h3v2h-3z M99 37h2v2h-2z M103 41h2v2h-2z" />
          <path fill="#f6dfac" d="M111 18h2v13h-2z" />
          <path fill="#b4543c" d="M113 18h8v4h-8z" />
        </>
      )}
    </svg>
  );
}

function readClubhouse(owner: ChainOwner) {
  return CHAIN_PARK_COURSES.map((course) => ({
    course,
    round: readParkRound(owner, course.id),
    last: readParkLast(owner, course.id),
    best: readParkBest(owner, course.id),
  }));
}

interface ClubhouseProps {
  owner: ChainOwner;
  initialCourseId?: ChainCourseId;
  onPlay: (id: ChainCourseId) => void;
  onScorecard: (id: ChainCourseId, round: ParkRound | null) => void;
  onBack: () => void;
}

export function ChainParkClubhouse({ owner, initialCourseId, onPlay, onScorecard, onBack }: ClubhouseProps) {
  const [records, setRecords] = useState(() => readClubhouse(owner));
  const [chosen, setChosen] = useState<ChainCourseId>(initialCourseId ?? 'park-nine');
  const { clubId, userId } = owner;
  useEffect(() => {
    const update = () => setRecords(readClubhouse({ clubId, userId }));
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith('dh:chain-rattle:')) update();
    };
    update();
    window.addEventListener('focus', update);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('storage', onStorage);
    };
  }, [clubId, userId]);
  const record = records.find((item) => item.course.id === chosen) ?? records[0];
  const { course, round, last, best } = record;
  const active = round && !round.terminal ? round : null;
  const lastFinish = last ?? (round?.terminal ? round : null);
  return (
    <section className="cr-clubhouse" aria-label="Park clubhouse">
      <header className="cr-park-heading">
        <Flag aria-hidden="true" size={16} />
        <h2>Clubhouse</h2>
        <button className="cr-back" type="button" aria-label="Back" onClick={onBack}>
          <ArrowLeft size={17} />
        </button>
      </header>
      <div className="cr-clubhouse-body">
        <div className="cr-park-courses" role="group" aria-label="Choose a course">
          {records.map(({ course: item }) => (
            <button
              key={item.id}
              type="button"
              className="cr-park-course"
              aria-label={`Choose ${item.name}`}
              aria-pressed={chosen === item.id}
              data-chain-default-choice={chosen === item.id || undefined}
              data-course-id={item.id}
              onFocus={() => setChosen(item.id)}
              onClick={(event) => {
                setChosen(item.id);
                if (event.detail > 0) event.currentTarget.focus({ preventScroll: true });
                else onPlay(item.id);
              }}
            >
              <CourseBadge courseId={item.id} />
              <span className="cr-park-course-name">{item.name}</span>
              <small>
                {item.holes.length} holes <i>·</i> Par {parFor(item)}
              </small>
            </button>
          ))}
        </div>
        <section className="cr-park-desk" aria-label={`${course.name} round options`}>
          {active && (
            <p className="cr-park-active">
              Round in progress{' '}
              <b>
                Hole {active.holeIndex + 1} of {course.holes.length}
              </b>
            </p>
          )}
          <dl className="cr-park-records">
            <div>
              <dt>Last</dt>
              <dd>{scoreText(lastFinish)}</dd>
            </div>
            <div>
              <dt>Best</dt>
              <dd>{scoreText(best)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="cr-park-play"
            aria-label={`${active ? 'Resume' : 'Play'} ${course.name}`}
            onClick={() => onPlay(course.id)}
          >
            <span>{active ? 'Resume round' : 'Play course'}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <div className="cr-park-links">
            <button
              type="button"
              onClick={() => onScorecard(course.id, active ?? lastFinish)}
              aria-label="View scorecard"
            >
              <NotebookTabs size={14} aria-hidden="true" />
              Scorecard
            </button>
            {active && lastFinish && (
              <button type="button" onClick={() => onScorecard(course.id, lastFinish)}>
                Last scorecard
              </button>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

interface ScorecardProps {
  courseId: ChainCourseId;
  round: ParkRound | null;
  onBack: () => void;
  backLabel?: string;
  resumeAvailable?: boolean;
  onPlay?: (id: ChainCourseId) => void;
}

export function ChainParkScorecard({
  courseId,
  round,
  onBack,
  onPlay,
  resumeAvailable = false,
  backLabel = 'Back',
}: ScorecardProps) {
  const course = getChainParkCourse(courseId);
  const [selected, setSelected] = useState(round && !round.terminal ? round.holeIndex : 0);
  const first = Math.floor(selected / 9) * 9;
  const nine = course.holes.slice(first, first + 9);
  const hole = course.holes[selected] ?? course.holes[0];
  const current = !!round && !round.terminal && round.holeIndex === selected;
  const score = round?.scores.find((item) => item.holeIndex === selected);
  const resume = resumeAvailable || (!!round && !round.terminal);
  const status = round ? (round.terminal ? 'Round complete' : 'Round in progress') : 'Course preview';
  const nineScores =
    round?.scores.filter((item) => item.holeIndex >= first && item.holeIndex < first + 9) ?? [];
  const coursePar = parFor(course);
  return (
    <section className="cr-scorecard" aria-label="Park scorecard">
      <header className="cr-park-heading">
        <NotebookTabs size={16} aria-hidden="true" />
        <h2>{course.name}</h2>
        <button
          className="cr-back"
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          data-chain-default-choice={!onPlay || undefined}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {backLabel !== 'Back' && <span>{backLabel}</span>}
        </button>
      </header>
      <div className="cr-scorecard-body">
        <div className="cr-paper">
          <div className="cr-nine-heading">
            {course.holes.length > 9 ? (
              <div role="group" aria-label="Scorecard nine">
                <button type="button" aria-pressed={first === 0} onClick={() => setSelected(0)}>
                  Front nine
                </button>
                <button type="button" aria-pressed={first === 9} onClick={() => setSelected(9)}>
                  Back nine
                </button>
              </div>
            ) : (
              <b>Scorecard</b>
            )}
            <span>Par {sum(nine.map((item) => item.par))}</span>
          </div>
          <div
            className="cr-hole-scores"
            role="group"
            aria-label={`${first ? 'Back' : 'Front'} nine hole scores`}
          >
            {nine.map((item) => {
              const completed = round?.scores.find((result) => result.holeIndex === item.index);
              const live = !!round && !round.terminal && round.holeIndex === item.index;
              const strokes = completed?.strokes ?? (live ? round.holeStrokes : null);
              const difference = completed ? completed.strokes - completed.par : undefined;
              const verdict = difference !== undefined ? netLabel(difference) : live ? 'in play' : 'unplayed';
              return (
                <button
                  type="button"
                  key={item.index}
                  aria-label={`Hole ${item.index + 1}, ${item.name}, par ${item.par}, ${strokes === null ? 'no score' : strokesLabel(strokes)}, ${verdict}`}
                  aria-pressed={selected === item.index}
                  data-live={live || undefined}
                  onFocus={() => setSelected(item.index)}
                  onClick={() => setSelected(item.index)}
                >
                  <span className="cr-paper-hole">
                    #{item.index + 1}
                    <i>{difference !== undefined ? net(difference) : live ? 'Live' : ''}</i>
                  </span>
                  <span className="cr-paper-name">{item.name}</span>
                  <span>
                    <strong>{strokes ?? '—'}</strong> <small>/ par {item.par}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="cr-nine-total">
            <span>
              {course.holes.length === 9 ? 'Nine-hole total' : first ? 'Back nine' : 'Front nine'}
              {nineScores.length > 0 && nineScores.length < 9 ? ` · ${nineScores.length}/9` : ''}
            </span>
            <b>
              {nineScores.length
                ? `${strokesLabel(sum(nineScores.map((item) => item.strokes)))} · ${net(sum(nineScores.map((item) => item.strokes - item.par)))}`
                : '—'}
            </b>
          </div>
        </div>
        <div className="cr-score-aside">
          <div className="cr-card-total">
            <span>{status}</span>
            <b>{round ? strokesLabel(round.totalStrokes) : `${course.holes.length} holes`}</b>
            <small>
              {round
                ? round.scores.length
                  ? round.terminal
                    ? netLabel(round.toPar)
                    : `${netLabel(round.toPar)} through ${round.scores.length}`
                  : round.holeStrokes > 0
                    ? 'Hole 1 in play'
                    : 'First tee'
                : `Par ${coursePar}`}
            </small>
          </div>
          <p className="cr-hole-note" aria-live="polite">
            <b>
              {hole.index + 1}. {hole.name}
            </b>
            <span>
              {score
                ? `${strokesLabel(score.strokes)} · ${netLabel(score.strokes - score.par)}`
                : current
                  ? `${strokesLabel(round.holeStrokes)} · In play`
                  : `Par ${hole.par} · Unplayed`}
            </span>
            {score && (score.penalties > 0 || score.finish !== 'basket') && (
              <small>
                {[
                  score.penalties
                    ? `${score.penalties} penalty ${score.penalties === 1 ? 'stroke' : 'strokes'}`
                    : '',
                  score.finish === 'pickup' ? 'Picked up' : score.finish === 'cap' ? 'Stroke limit' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
          </p>
          {onPlay && (
            <button
              type="button"
              className="cr-park-play"
              data-chain-default-choice
              aria-label={`${resume ? 'Resume' : 'Play'} ${course.name}`}
              onClick={() => onPlay(courseId)}
            >
              {resume ? 'Resume round' : round?.terminal ? 'Play again' : 'Play course'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
