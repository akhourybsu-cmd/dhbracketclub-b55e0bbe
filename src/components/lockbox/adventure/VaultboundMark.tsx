import { useId } from 'react';
import { VAULTBOUND } from '@/lib/lockbox/brand';

// The hand-cut letters stay independent of installed fonts. The O is
// the same brass compass and keyhole as the center of the DH1 disc.
export function VaultboundMark() {
  const id = useId().replace(/:/g, '');
  const letters = '#' + id + 'letters';
  return (
    <svg viewBox="-3 -10 383 63" className="lb-wordmark" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id + 'brass'} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffdc" />
          <stop offset=".24" stopColor="#fff0b4" />
          <stop offset=".5" stopColor="#efb767" />
          <stop offset=".54" stopColor="#da893f" />
          <stop offset=".77" stopColor="#ffd982" />
          <stop offset="1" stopColor="#fff3c3" />
        </linearGradient>
        <clipPath id={id + 'rim'}><circle r="22" /></clipPath>
        <path
          id={id + 'letters'}
          fillRule="evenodd"
          d="M0 0H18L14 4 22 27 31 4 27 0H40L36 4 21 40H17L4 4Z
             M33 36L37 32 50 0H55L68 32 72 36H54L58 32 56 26H43L41 32 45 36Z M45 21H54L50 9Z
             M73 0H90L86 4V23Q86 32 94 32T102 23V4L98 0H111L107 4V23Q107 37 92 37T77 23V4Z
             M113 0H131L126 4V32H135L143 24 141 36H113L117 32V4Z
             M144 0H176L177 11 170 4H164V32L169 36H151L156 32V4H150L143 11Z
             M181 0H200Q212 0 212 9Q212 14 205 17Q214 19 214 26Q214 36 200 36H181L185 32V4Z
             M194 4V15H197Q203 15 203 9Q203 4 197 4Z M194 19V32H198Q205 32 205 26Q205 19 198 19Z
             M260 0H277L273 4V23Q273 32 281 32T289 23V4L285 0H298L294 4V23Q294 37 279 37T264 23V4Z
             M300 0H312L331 23V4L326 0H340L336 4V37H331L309 10V32L314 36H300L304 32V4Z
             M342 0H358Q377 0 377 18T358 36H342L346 32V4Z M355 4V32H358Q368 32 368 18T358 4Z"
        />
      </defs>
      <use href={letters} fill="#130d08" stroke="#060d10" strokeWidth="4" strokeLinejoin="round" y="3" />
      <use href={letters} fill="#84421c" stroke="#81451b" strokeWidth="1.5" y="2" />
      <use href={letters} fill={`url(#${id}brass)`} stroke="#ffdb95" strokeWidth=".45" />
      <g transform="translate(237 18)">
        <circle r="21" fill="#09211e" stroke="#edb56a" strokeWidth="2" />
        <path d="M-3 1A6 6 0 1 1 3 1L6 10H-6Z" fill="#ffda94" />
        <g clipPath={`url(#${id}rim)`}>
          <image className="lb-compass" href={VAULTBOUND.artwork} x="-22" y="-22" width="44" height="44" />
        </g>
      </g>
      <path d="M45 45H168L180 46 168 47ZM331 45H208L196 46 208 47Z" fill="#d8a457" />
      <path d="M188 41L195 46 188 51 181 46Z" fill="#4bc1a7" stroke="#ffd98d" />
      <path d="M183 46L188 42 193 46Z" fill="#befde6" />
    </svg>
  );
}
