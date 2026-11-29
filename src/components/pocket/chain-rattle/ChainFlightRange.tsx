import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw, Wind } from 'lucide-react';
import { CHAIN_DISCS, type ChainDisc } from '@/lib/arcade/chainDiscs';
import { OPEN_AIR_TEE, simulateOpenAirShot } from '@/lib/arcade/chainOpenAir';
import { PARK_METERS_PER_UNIT } from '@/lib/arcade/chainParkCourses';
import './chain-flight-range.css';

const shots = [
  { label: 'Putt', power: 25 },
  { label: 'Approach', power: 65 },
  { label: 'Drive', power: 100 },
] as const;
const tee = { x: 100, y: 154 };
const bands = [1, 2, 3, 4];
const niceSteps = [1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50];

/** Keep the same scale for every disc at a given power, on both sides of the aiming line. */
function rangeAt(power: number, side: -1 | 1) {
  const flights = CHAIN_DISCS.map((disc) => ({
    disc,
    flight: simulateOpenAirShot([270, power, side], disc.profile, undefined, 'park-v2'),
  }));
  let forward = 0;
  let sideways = 0;
  for (const { flight } of flights) {
    for (const frame of flight.frames) {
      forward = Math.max(forward, OPEN_AIR_TEE.y - frame.y);
      sideways = Math.max(sideways, Math.abs(frame.x - OPEN_AIR_TEE.x));
    }
  }
  const extent = Math.max(forward, sideways * 1.9) * PARK_METERS_PER_UNIT;
  const step = niceSteps.find((meters) => 4 * meters >= extent) ?? Math.ceil(extent / 4);
  return { flights, step };
}

export function ChainFlightRange({
  disc,
  reducedMotion,
  onDiscChange,
  onBack,
  onThrow,
}: {
  disc: ChainDisc;
  reducedMotion: boolean;
  onDiscChange: (next: ChainDisc) => void;
  onBack: () => void;
  onThrow: () => void;
}) {
  const [power, setPower] = useState<number>(100);
  const [bend, setBend] = useState<-1 | 1>(1);
  const [throwNumber, setThrowNumber] = useState(0);
  const tracer = useRef<SVGCircleElement>(null);
  const { flights, step } = useMemo(() => rangeAt(power, bend), [power, bend]);
  const index = flights.findIndex((sample) => sample.disc.id === disc.id);
  const { flight } = flights[index];
  function changeDisc(direction: -1 | 1) {
    const next = (index + direction + flights.length) % flights.length;
    onDiscChange(flights[next].disc);
    onThrow();
  }
  const pxPerUnit = (32 / step) * PARK_METERS_PER_UNIT;
  const groundPath = flight.frames
    .map((frame, index) => {
      const x = tee.x + (frame.x - OPEN_AIR_TEE.x) * pxPerUnit;
      const y = tee.y + (frame.y - OPEN_AIR_TEE.y) * pxPerUnit;
      return (index === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2);
    })
    .join(' ');
  const contact = flight.events.find((event) => event.kind === 'land') ?? flight.landing;
  const carry = Math.round(
    Math.hypot(contact.x - OPEN_AIR_TEE.x, contact.y - OPEN_AIR_TEE.y) * PARK_METERS_PER_UNIT,
  );
  const offset = (flight.landing.x - OPEN_AIR_TEE.x) * PARK_METERS_PER_UNIT;
  const meters = Math.round(Math.abs(offset));
  const finish = meters ? meters + ' m ' + (offset < 0 ? 'left' : 'right') : 'On line';
  const finishX = tee.x + (flight.landing.x - OPEN_AIR_TEE.x) * pxPerUnit;
  const finishY = tee.y + (flight.landing.y - OPEN_AIR_TEE.y) * pxPerUnit;
  const reading =
    disc.name +
    ', ' +
    power +
    '% power. Carry ' +
    carry +
    ' meters. Lie ' +
    finish.toLowerCase() +
    '.';
  useEffect(() => {
    const discMarker = tracer.current;
    if (!discMarker || reducedMotion) return;
    const start = performance.now();
    let animation: number;
    function draw(now: number) {
      const last = flight.frames.length - 1;
      const index = Math.min(last, Math.floor(Math.max(0, now - start) * 0.06));
      const sample = flight.frames[index];
      discMarker.setAttribute('cx', String(tee.x + (sample.x - OPEN_AIR_TEE.x) * pxPerUnit));
      discMarker.setAttribute('cy', String(tee.y + (sample.y - OPEN_AIR_TEE.y) * pxPerUnit));
      if (index < last) animation = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(animation);
  }, [flight, pxPerUnit, reducedMotion, throwNumber]);
  return (
    <section className="cr-range" aria-label="Disc test range">
      <header className="cr-bag-header">
        <h2>Test flight</h2>
        <span className="cr-range-wind">
          <Wind size={13} aria-hidden="true" /> Calm
        </span>
        <button type="button" className="cr-back" onClick={onBack} aria-label="Back">
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
      </header>
      <div className="cr-range-body">
        <div className="cr-range-field">
          <svg viewBox="0 0 200 170" role="img" aria-label={reading}>
            <defs>
              <pattern id="cr-range-grass" width="17" height="17" patternUnits="userSpaceOnUse">
                <path d="M2 5h2m7 8h1" stroke="#98ae72" opacity=".25" strokeWidth=".8" />
              </pattern>
            </defs>
            <rect width="200" height="170" fill="#365641" />
            {bands.map((band) => (
              <g key={band}>
                <rect
                  x="16"
                  y={tee.y - band * 32}
                  width="168"
                  height="32"
                  fill={band % 2 ? '#617d50' : '#587448'}
                />
                <path
                  d={`M16 ${tee.y - band * 32}h168`}
                  stroke="#c7c78e"
                  opacity=".35"
                  strokeWidth=".65"
                />
              </g>
            ))}
            <rect width="200" height="170" fill="url(#cr-range-grass)" />
            {bands.map((band) => (
              <text key={band} x="19" y={tee.y - band * 32 - 2} className="cr-range-distance">
                {band * step}m
              </text>
            ))}
            <path
              d="M100 154V13m-3 4 3-4 3 4"
              fill="none"
              stroke="#c5d3a6"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <path d="M94 153h12v3H94z" fill="#dbc38f" stroke="#293f30" />
            <path d={groundPath} fill="none" stroke="#182f25" strokeWidth="4.5" opacity=".72" />
            <g data-range-profile={disc.profile} data-range-power={power}>
              <path
                data-range-trace=""
                d={groundPath}
                fill="none"
                stroke={disc.face}
                strokeWidth="2.1"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {!reducedMotion && (
                <circle
                  ref={tracer}
                  cx={tee.x}
                  cy={tee.y}
                  r="2.4"
                  fill="#fff5d7"
                  stroke="#273b2e"
                  strokeWidth=".8"
                />
              )}
              <circle
                cx={finishX}
                cy={finishY}
                r="3.1"
                fill="none"
                stroke="#f9da89"
                strokeWidth="1.5"
              />
            </g>
          </svg>
        </div>
        <div className="cr-range-desk">
          <div className="cr-range-readout">
            <div className="cr-range-selector">
              <button type="button" aria-label="Previous disc" onClick={() => changeDisc(-1)}>
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <div>
                <h3>{disc.name}</h3>
                <small>{disc.moldType}</small>
              </div>
              <button type="button" aria-label="Next disc" onClick={() => changeDisc(1)}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <p role="status">
              Carry <strong>{carry} m</strong> · Lie <strong>{finish}</strong>
            </p>
          </div>
          <div role="group" aria-label="Throw power" className="cr-range-powers">
            {shots.map((shot) => (
              <button
                type="button"
                key={shot.label}
                aria-label={shot.label}
                aria-pressed={power === shot.power}
                onClick={() => {
                  setPower(shot.power);
                  setThrowNumber((n) => n + 1);
                  onThrow();
                }}
              >
                {shot.label}
                <small>{shot.power}%</small>
              </button>
            ))}
          </div>
          <div className="cr-range-actions">
            <button
              type="button"
              aria-label={bend === 1 ? 'Switch to left finish' : 'Switch to right finish'}
              onClick={() => {
                setBend(bend === 1 ? -1 : 1);
                onThrow();
              }}
            >
              {bend === 1 ? '↷ Right finish' : '↶ Left finish'}
            </button>
            <button
              type="button"
              className="cr-range-replay"
              data-chain-default-choice
              onClick={() => {
                setThrowNumber((n) => n + 1);
                onThrow();
              }}
            >
              <RotateCcw size={13} aria-hidden="true" /> Throw again
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
