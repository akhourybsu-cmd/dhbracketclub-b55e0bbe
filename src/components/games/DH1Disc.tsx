import { useId } from 'react';
import type { LibraryGame } from '@/lib/gameLibraries';
import { discArtwork, twoDigits } from './dh1Artwork';


export function DiscFace({ game, number }: { game: LibraryGame; number: number }) {
  const arc = useId().replace(/:/g, '');
  const { image, position, accent } = discArtwork(game.slug);
  const title = game.title.toUpperCase();
  return <span aria-hidden="true" className="dh1-disc" data-title={game.slug}>
    <span className="dh1-print">
      <img className="dh1-picture" src={image} style={{ objectPosition: position }} alt="" draggable={false} />
      <span className="dh1-ink" />
      <svg className="dh1-lettering" viewBox="0 0 300 300">
        <defs>
          <path id={arc} d="M 18 150 A 132 132 0 0 0 282 150" />
        </defs>
        <g fill="#fff" textAnchor="middle">
          <text x="150" y="44" fontSize="18" letterSpacing="-1.6" transform="skewX(-11) translate(7 0)">DH<tspan fill={accent}>1</tspan></text>
          <g className="dh1-imprint">
            {game.slug === 'call-sheet-football' ? <>
              <text x="150" y="215" fontSize="33" textLength="200" lengthAdjust="spacingAndGlyphs">CALL SHEET</text>
              <text x="153" y="236" fontSize="15" letterSpacing="5" fill={accent}>FOOTBALL</text>
            </> : <>
              <text x="150" y="220" fontSize={title.length < 10 ? 33 : 27} textLength={Math.min(208, title.length * 23)} lengthAdjust="spacingAndGlyphs">{title}</text>
              {game.slug === 'dh-pinball' && <text x="151" y="238" fontSize="11" letterSpacing="2.5" fill={accent}>SWITCHYARD 13</text>}
              {game.slug === 'vacancy' && <text x="152" y="239" fontSize="11" letterSpacing="3" fill="#ffce8a">SPARE KEYS</text>}
            </>}
          </g>
          <text className="dh1-fine" fontSize="8.2" letterSpacing="1.6"><textPath href={'#'+arc} startOffset="50%">DH GAMES  •  DH1 – {twoDigits(number)}  •  DIGITAL DISC</textPath></text>
        </g>
        <path fill="none" stroke="#fff" opacity=".7" d="M27 150h24m198 0h24" />
        <circle cx="38" cy="144" r="2" fill={accent} />
        <path d="m257 144 6-5v10z" fill="white" opacity=".8" />
      </svg>
      {game.slug === 'vacancy' && <img className="dhg-keys" src="/vacancy/assets/spare/key-tag.svg" alt="" draggable={false} />}
    </span>
    <span className="dh1-hub" />
    <span className="dh1-glint" />
  </span>;
}
