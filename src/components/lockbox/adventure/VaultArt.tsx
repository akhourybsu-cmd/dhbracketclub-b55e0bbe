import { memo, useId } from 'react';
import './vaultArt.css';

// Every SVG has its own paint server. A player can see the map, a reward and
// multiple copies of one relic during the same transition.
const colors = [
  ['#77ffdf', '#009a86', '#133c3c', '#080f1a'],
  ['#8ad9ff', '#2167d0', '#172f57', '#081124'],
  ['#ffae8a', '#d43442', '#592532', '#1f111e'],
  ['#ecb6ff', '#9d4ada', '#402658', '#16132e'],
  ['#80eeff', '#009cb6', '#184462', '#040e2d'],
  ['#ffdc72', '#ff851d', '#293243', '#090821'],
];
const indexOf = (n: number, count: number) => Math.abs(Math.trunc(n) || 0) % count;

function Metal({ id }: { id: string }) {
  return <>
    <linearGradient id={id+'gold'} x1=".12" y1="0" x2=".85" y2="1">
      <stop stopColor="#8b4e1d"/><stop offset=".1" stopColor="#e8a743"/>
      <stop offset=".21" stopColor="#ffefae"/><stop offset=".32" stopColor="#eeae55"/>
      <stop offset=".52" stopColor="#93441d"/><stop offset=".62" stopColor="#c8762e"/>
      <stop offset=".84" stopColor="#ffcf73"/><stop offset=".94" stopColor="#af5825"/>
      <stop offset="1" stopColor="#692611"/>
    </linearGradient>
    <linearGradient id={id+'brass'} x2="0" y2="1">
      <stop stopColor="#fff1a5"/><stop offset=".18" stopColor="#efaf48"/>
      <stop offset=".57" stopColor="#a75421"/><stop offset=".76" stopColor="#6b2b1b"/>
      <stop offset=".93" stopColor="#c7782b"/><stop offset="1" stopColor="#ffbe65"/>
    </linearGradient>
    <linearGradient id={id+'rod'}>
      <stop stopColor="#743214"/><stop offset=".11" stopColor="#db8931"/>
      <stop offset=".23" stopColor="#fff8c3"/><stop offset=".33" stopColor="#f4b256"/>
      <stop offset=".54" stopColor="#c06a29"/><stop offset=".75" stopColor="#602619"/>
      <stop offset=".96" stopColor="#cf7e2a"/><stop offset="1" stopColor="#f5bb62"/>
    </linearGradient>
    <radialGradient id={id+'glint'}>
      <stop stopColor="#fff"/><stop offset=".16" stopColor="#ffdc83" stopOpacity=".66"/>
      <stop offset="1" stopColor="#f69422" stopOpacity="0"/>
    </radialGradient>
    <g id={id+'spark'}>
      <circle r="29" fill={'url(#'+id+'glint)'}/>
      <path fill="#fffed3" d="M0-25Q1-2 5-1L18 0Q1 1 1 7L0 25Q-1 2-5 1L-18 0Q-1-1-1-7Z"/>
    </g>
  </>;
}

function Gear({ id, teeth }: { id: string; teeth: number }) {
  const path = Array.from({length: teeth * 4}, (_, k) => {
    const a = Math.PI * k / (2 * teeth);
    const r = k % 4 < 2 ? 50 : 43;
    return [(Math.cos(a) * r).toFixed(1), (Math.sin(a) * r).toFixed(1)].join(' ');
  });
  return <g id={id+'cog'} stroke="#291412">
    <path d={'M'+path.join('L')+'Z'} fill={'url(#'+id+'gold)'} strokeWidth="2"/>
    <circle r="34" fill="none" strokeWidth="6" strokeDasharray="25 10.6"/>
    <circle r="23" fill="#32201c" stroke="#f9b657" strokeWidth="2"/>
    <circle r="14" fill={'url(#'+id+'brass)'}/>
  </g>;
}

export const VaultArt = memo(function VaultArt({open = false, chapter = 0}: {open?: boolean; chapter?: number}) {
  const id = 'vault' + useId().replace(/:/g, '');
  const [light, gem, enamel, night] = colors[indexOf(chapter, colors.length)];
  const ink = '#090f19';
  const paint = (key: string) => 'url(#'+id+key+')';
  const gold = paint('gold'), brass = paint('brass'), rod = paint('rod');
  return <svg className="lb-vault-art" data-open={open} viewBox="0 0 640 450" aria-hidden="true" focusable="false">
    <defs>
      <Metal id={id}/>
      <Gear id={id} teeth={16}/>
      <radialGradient id={id+'shadow'}>
        <stop stopColor="#02050b"/><stop offset=".68" stopColor="#01050b" stopOpacity=".7"/><stop offset="1" stopColor="#02060c" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'body'} x1=".25" x2=".6" y2="1">
        <stop stopColor={gem}/><stop offset=".12" stopColor={enamel}/><stop offset=".36" stopColor={night}/>
        <stop offset=".62" stopColor={enamel}/><stop offset="1" stopColor={night}/>
      </linearGradient>
      <linearGradient id={id+'top'} x2=".64" y2="1">
        <stop stopColor={light}/><stop offset=".33" stopColor={gem}/><stop offset=".75" stopColor={enamel}/><stop offset="1" stopColor="#101623"/>
      </linearGradient>
      <radialGradient id={id+'stone'} cx=".35" cy=".3" r=".65">
        <stop stopColor="#ffffd7"/><stop offset=".27" stopColor={light}/>
        <stop offset=".67" stopColor={gem}/><stop offset=".94" stopColor={enamel}/><stop offset="1" stopColor={night}/>
      </radialGradient>
      <radialGradient id={id+'treasure'}>
        <stop stopColor="#fffdd5"/><stop offset=".26" stopColor="#ffec6b"/>
        <stop offset=".54" stopColor="#fd8728"/><stop offset=".82" stopColor="#913116"/><stop offset="1" stopColor="#260f18"/>
      </radialGradient>
      <linearGradient id={id+'shine'} x2=".6" y2=".4">
        <stop stopColor="#fffcd0" stopOpacity=".55"/><stop offset="1" stopColor="#fffcd0" stopOpacity="0"/>
      </linearGradient>
      <g id={id+'bolt'}>
        <circle r="8.5" cy="2" fill={ink}/><circle r="7" fill={gold} stroke="#482115" strokeWidth="2"/>
        <path d="M-4 3 4-3" stroke="#572016" strokeWidth="2.5"/>
      </g>
      <g id={id+'toe'} stroke={ink} strokeWidth="3" strokeLinejoin="round">
        <path d="M0 0H60L50 29H4Z" fill={rod}/><path d="M50 29 73 18 83-8 60 0" fill="#824021"/>
        <rect x="1" y="22" width="51" height="10" rx="3" fill={brass}/>
        <path d="M3 17H53M10 6V16" stroke="#381815"/><path d="M9 8H48" stroke="#ffbd5b"/>
      </g>
      <g id={id+'hinge'}>
        <path d="M0-21H58L82 0 58 21H0Z" fill={brass} stroke={ink} strokeWidth="4"/>
        <path d="M7-13H56L69 0 56 12H7Z" fill={enamel} stroke="#ffcd70" strokeWidth="2"/>
        <use href={'#'+id+'bolt'} x="55"/>
        <rect x="-8" y="-39" width="37" height="78" rx="8" fill={rod} stroke={ink} strokeWidth="4"/>
        {[-32,-19,19,32].map(y=><rect key={y} x="-11" y={y-4} width="43" height="9" rx="3" fill={rod} stroke="#431a13" strokeWidth="2"/>)}
        <path d="M-7-7H25M-7 6H25" stroke="#491915" strokeWidth="2"/>
      </g>
      <g id={id+'corner'} fill="none" strokeWidth="3" stroke="#c68737">
        <path d="M3 31Q29 32 31 3H104L118 18H48L29 37H4Z" fill={gold} stroke={ink}/>
        <path d="M33 45 51 27H98L116 42M45 49 60 35H87"/>
        <path d="M51 58 73 45H100L109 56 76 55Z" fill={brass} stroke="none"/>
        <path d="M108 6 135 6 149 19 127 19Z" fill={gold} stroke="none"/>
        <use href={'#'+id+'bolt'} x="13" y="13"/>
      </g>
      <g id={id+'coin'}>
        <path d="M-25 0v8c0 7 50 7 50 0V0Z" fill={rod} stroke="#5f200e" strokeWidth="1.5"/>
        <ellipse rx="25" ry="6" fill="#e9a52a" stroke="#ffef86" strokeWidth="2"/>
        <ellipse rx="17" ry="3" fill="#ac4313"/>
      </g>
      <g id={id+'stack'}>
        {Array.from({length:6},(_,i)=><use key={i} href={'#'+id+'coin'} x={i%3*2} y={-9*i}/>)}
      </g>
      <g id={id+'tick'}>
        <path d="M-2-100H2L3-80H-3Z" fill="#ffe29a"/>
        {[6,12,18,24].map(a=><path key={a} d="M0-100V-91" transform={'rotate('+a+')'} stroke="#efbb6a" strokeWidth="2.5"/>)}
      </g>
    </defs>
    <ellipse cx="318" cy="394" rx="315" ry="55" fill={paint('shadow')}/>
    <g transform="matrix(1 .038 0 1 44 64)" strokeLinejoin="round">
      <use href={'#'+id+'toe'} x="19" y="305"/>
      <use href={'#'+id+'toe'} x="407" y="305"/>
      <use href={'#'+id+'toe'} x="479" y="271"/>
      {/* Strongbox casing. The far side tapers toward the back of the box. */}
      <path d="M4 9 75-33Q83-38 99-38H548Q562-38 562-21V250Q562 266 550 273L484 311H4Z"
        fill={paint('body')} stroke={ink} strokeWidth="8"/>
      <path d="M8 5 81-34H553L486 5Z" fill={paint('top')} stroke="#ffe9a9" strokeWidth="2"/>
      <path d="M487 16 560-27V247Q560 262 552 268L484 307Z" fill={night}/>
      <path d="M503 29 553-2V227L503 259Z" stroke={enamel} strokeWidth="8"/>
      <path d="M500 104 559 71V204L500 237Z" fill={paint('body')}/>
      <path d="M512 0 535-13V282L512 296Z" fill={rod} stroke={ink} strokeWidth="4"/>
      {[-24,232].map(y=><path key={y} transform={'translate(0 '+y+')'} d="M480 30 561-17V19L480 65Z" fill={gold} stroke={ink} strokeWidth="4"/>)}
      <g transform="matrix(.49 -.29 0 1 526 117)">
        <circle r="40" fill={brass} stroke={ink} strokeWidth="7"/><circle r="25" fill={night}/>
        <path d="M-23 0Q-63 90 0 94Q63 90 23 0" fill="none" stroke={ink} strokeWidth="27"/>
        <path d="M-23 0Q-63 90 0 94Q63 90 23 0" fill="none" stroke={gold} strokeWidth="16"/>
        <circle r="18" fill={rod}/>
      </g>
      <path d="M13 1 81-36H138L70 1ZM394 1 462-36H504L436 1Z" fill={gold} stroke="#613621" strokeWidth="3"/>
      <path d="M37-2 98-34M416-2 477-34" stroke="#fff2bc" strokeWidth="3"/>
      <path d="M139-7H377L415-27H179Z" stroke="#efbb61" fill="none" strokeWidth="2"/>
      <path d="M198-13V-39Q198-53 225-53H334Q358-53 358-37V-13" strokeWidth="18" stroke={ink} fill="none"/>
      <path d="M198-13V-39Q198-53 225-53H334Q358-53 358-37V-13" strokeWidth="11" stroke={gold} fill="none"/>
      <rect x="216" y="-63" width="126" height="21" rx="8" fill={brass} stroke={ink} strokeWidth="3"/>
      <path d="M235-53H323" stroke="#311a19" strokeDasharray="6 2" strokeWidth="18"/>
      {[198,358].map(x=><rect key={x} x={x-17} y="-24" width="34" height="14" rx="4" fill={brass} stroke="#341c17" strokeWidth="3"/>)}
      <rect x="-2" y="-3" width="494" height="318" rx="21" fill={gold} stroke={ink} strokeWidth="6"/>
      <rect x="5" y="3" width="480" height="303" rx="17" fill={night} stroke="#ffcd66" strokeWidth="3"/>
      <rect x="14" y="12" width="462" height="286" rx="16" fill={rod} stroke="#4a2518" strokeWidth="4"/>
      <rect x="23" y="23" width="444" height="263" rx="14" fill="#170d14"/>
      {/* The treasure and warm light come into view as the door swings. */}
      <g className="lb-vault-cache">
        <rect x="33" y="29" width="425" height="246" rx="10" fill={paint('treasure')}/>
        <g transform="translate(268 145)" fill="#ffffae" opacity=".52">
          {Array.from({length:18},(_,i)=><path key={i} transform={'rotate('+i*20+')'} d="M0 0-13-114 11-114Z" fillOpacity={i%2?.4:.8}/>)}
        </g>
        {[86,138,190,242,294,346,398].map((x,i)=><use key={x} href={'#'+id+'stack'} x={x} y={[221,196,231,211,228,200,195][i]}/>)}
        <path d="M36 210 101 198 176 207 323 181 454 214V271H36Z" fill={brass}/>
        {Array.from({length:8},(_,i)=><use key={i} href={'#'+id+'stack'} x={63+i*52} y={237+i%3*11}/>)}
        <g transform="translate(275 136) rotate(-8)" stroke="#ffe891" strokeWidth="3">
          <path d="M-80-16-48-55H46L80-16 0 71Z" fill={gem}/>
          <path d="M-80-16H80L0 71Z" fill={enamel}/>
          <path d="M-39-16 0 71 39-16 0-55Z" fill={light}/>
          <path d="M0-55 39-16H-39Z" fill="#ffffdd"/>
          <path d="M46-55 39-16H80Z" fill={light}/>
        </g>
        <use href={'#'+id+'spark'} x="234" y="101" className="lb-art-twinkle"/>
        <use href={'#'+id+'spark'} x="343" y="168"/>
        <use href={'#'+id+'spark'} x="140" y="194"/>
      </g>
      <g className="lb-vault-door">
        <rect x="31" y="26" width="445" height="276" rx="14" fill={rod} stroke="#351711" strokeWidth="4"/>
        <rect x="23" y="17" width="444" height="277" rx="14" fill={gold} stroke={ink} strokeWidth="4"/>
        <rect x="30" y="24" width="430" height="263" rx="10" fill={paint('body')} stroke="#ffdf91" strokeWidth="1.5"/>
        <rect x="41" y="35" width="408" height="241" rx="7" stroke={gold} fill="none" strokeWidth="3"/>
        <path d="M34 67 73 26H302L60 283H32Z" fill={paint('shine')} opacity=".2"/>
        <g transform="translate(30 24)">
          <use href={'#'+id+'corner'}/><use href={'#'+id+'corner'} transform="translate(430) scale(-1 1)"/>
          <use href={'#'+id+'corner'} transform="translate(0 263) scale(1 -1)"/>
          <use href={'#'+id+'corner'} transform="translate(430 263) scale(-1 -1)"/>
        </g>
        <g transform="translate(91 155)">
          <circle r="44" fill={ink} stroke={gold} strokeWidth="4"/>
          <use href={'#'+id+'cog'} transform="scale(.8)"/>
          <circle r="14" fill={paint('stone')} stroke={gold} strokeWidth="3"/>
          <circle className="lb-art-twinkle" r="36" fill={paint('glint')}/>
        </g>
        <g transform="translate(403 154)">
          <path d="M-23-51 0-75 23-51V52L0 75-23 52Z" fill={ink} stroke={gold} strokeWidth="4"/>
          <path d="M0-58V58" stroke={brass} strokeWidth="22" strokeLinecap="round"/>
          <rect x="-29" y="-58" width="34" height="109" rx="16" fill={rod} stroke={ink} strokeWidth="4"/>
          {[-42,41].map(y=><rect key={y} x="-33" y={y-10} width="42" height="20" rx="6" fill={rod} stroke="#532513" strokeWidth="3"/>)}
          <path d="M-26-25V29M-17-25V29M-8-25V29" stroke="#301214" strokeWidth="4"/>
        </g>
        {/* Bezel and rotating dial sit proud of the enamel. */}
        <g transform="translate(232 154)">
          <ellipse rx="146" ry="140" cx="10" cy="15" fill={paint('shadow')}/>
          <circle r="135" cx="7" cy="6" fill={rod} stroke={ink} strokeWidth="4"/>
          <circle r="135" fill={brass} stroke="#180e0a" strokeWidth="4"/>
          <circle r="127" fill={night} stroke="#f8b758" strokeWidth="3"/>
          <circle r="117" fill={gold} stroke={ink} strokeWidth="3"/>
          <circle r="108" fill={ink} stroke="#6f351e" strokeWidth="4"/>
          {Array.from({length:12},(_,i)=><use key={i} transform={'rotate('+i*30+') scale(.78)'} y="-156" href={'#'+id+'bolt'}/>)}
          <g className="lb-vault-disc">
            {Array.from({length:12},(_,i)=><use key={i} transform={'rotate('+i*30+')'} href={'#'+id+'tick'}/>)}
            <circle r="77" fill={gold}/><circle r="70" fill={ink}/>
            <use href={'#'+id+'cog'} transform="scale(1.38)"/>
            <circle r="50" fill={paint('body')} stroke="#ffcc70" strokeWidth="3"/>
            <path d="M-15-51 0-77 15-51Z" fill={light} stroke="#241516" strokeWidth="3"/>
            {[0,90,180,270].map(n=><path key={n} transform={'rotate('+n+')'} d="M-6-42 0-59 6-42 0-36Z" fill={gold}/>)}
          </g>
          <circle r="36" fill={brass} stroke={ink} strokeWidth="3"/>
          <circle r="30" fill={paint('stone')} stroke={night} strokeWidth="4"/>
          <path d="M-6 1A10 10 0 1 1 6 1L10 17H-10Z" stroke={light} strokeWidth="2" fill={ink}/>
          <path d="M-18-18A24 24 0 0 1-4-25" fill="none" stroke="#fff8ca" strokeWidth="4"/>
          <path d="M-16-139H16L0-109Z" fill={gold} stroke={ink} strokeWidth="4"/>
          <path d="M-119-34A124 124 0 0 1-43-116" stroke="#fffbd3" strokeWidth="4" fill="none"/>
          <use href={'#'+id+'spark'} x="-78" y="-97" className="lb-art-twinkle"/>
          <use href={'#'+id+'spark'} x="83" y="99" className="lb-art-twinkle lb-art-delay"/>
        </g>
      </g>
      <use href={'#'+id+'hinge'} x="7" y="97"/>
      <use href={'#'+id+'hinge'} x="7" y="217"/>
    </g>
  </svg>;
});

// A pair for every district. The order is part of the saved reward contract.
const relics = [
  ['True North', 6], ['The Master Key', 0],
  ['The Tide Pearl', 4], ['Sapphire Clipper', 1],
  ['Heart of Garnet', 8], ['Conductor’s Watch', 2],
  ['Twilight Moth', 9], ['Crystal Orchid', 3],
  ['Jade Scarab', 7], ['Bottled Aurora', 10],
  ['Harvest Moon', 11], ['Midnight Crown', 5],
] as const;
// eslint-disable-next-line react-refresh/only-export-components -- Shared labels must follow the saved illustration order above.
export const RELIC_NAMES = relics.map(([name]) => name);

// Artwork is decorative. The cabinet and acquisition screen supply accessible names.
export const RelicArt = memo(function RelicArt({kind}: {kind: number}) {
  const id = 'relic' + useId().replace(/:/g, '');
  const [, index] = relics[indexOf(kind, relics.length)];
  const [light, gem, enamel] = colors[index < 6 ? index : [1,0,2,3,4,5][index-6]];
  const paint = (key: string) => 'url(#'+id+key+')';
  const gold = paint('gold'), brass = paint('brass'), stone = paint('stone'), rod = paint('rod');
  const ink='#140f1b', ivory='#fff1ba';
  const stud = (x: number, y: number, r = 12) =>
    <circle cx={x} cy={y} r={r} fill={stone} stroke={gold} strokeWidth="4"/>;
  const glint = (x: number, y: number) => <use href={'#'+id+'spark'} x={x} y={y} stroke="none"/>;
  const medallion = <>
    <circle cy="5" r="72" fill={brass} stroke={ink} strokeWidth="5"/>
    <circle r="72" fill={gold} stroke={ink} strokeWidth="3"/>
    <circle r="60" fill={enamel} stroke="#502019" strokeWidth="4"/>
    <circle r="63" fill="none" stroke={ivory} strokeWidth="2"/>
    <circle r="55" fill="none" stroke={gold} strokeDasharray="4.5 9.9" strokeWidth="8"/>
  </>;
  function object() {
    switch(index) {
      case 0:
        return <g transform="rotate(43)">
          <path d="M-10-22H10V31H36V49H25V59H36V82H9V95H-10Z" fill={gold}/>
          <path stroke={ivory} strokeWidth="4" d="M-4-9V89"/>
          <path d="M-43-38A23 23 0 0 1-23-75C-23-109 23-109 23-75A23 23 0 0 1 43-38L12-5H-12Z" fill={gold}/>
          <path d="M-36-46Q-48-67-15-65Q0-109 15-65Q48-67 36-46L0-14Z" fill="#381e19" strokeWidth="2"/>
          <path d="M0-80 27-54 0-24-27-54Z" fill={stone} stroke={gold}/>
          <path d="M-27-54 0-80V-54Z" fill={ivory} opacity=".65" stroke="none"/>
          <rect x="-19" y="-13" width="38" height="17" rx="5" fill={rod}/>
          {glint(-12,-73)}
        </g>;
      case 1:
        return <>
          <path d="M-73 34H50L88 12 63 55 40 72H-44Z" fill={gold}/>
          <path d="M-54 44L-42 57H39L53 44Z" fill={enamel} strokeWidth="2"/>
          <path d="M0 34V-84L45-71 0-58M-50 34V-38" stroke={brass} strokeWidth="8" fill={gold}/>
          <path d="M8-53Q44-46 71 14Q27 4 9 29Q25-7 8-53Z" fill={stone} stroke={gold}/>
          <path d="M-10-66Q-81-22-86 24C-67 10-37 6-8 22Q-26-10-10-66Z" fill={gold}/>
          <path d="M-20-47Q-45-29-62 0Q-45-5-28-1Z" fill={ivory} stroke="none"/>
          <path d="M-82 72Q-52 87-23 76T28 75T81 65" fill="none" stroke={light} strokeWidth="8"/>
          {glint(32,-24)}
        </>;
      case 2:
        return <g transform="translate(0 11) rotate(12)">
          <circle cy="-85" r="14" fill="none" stroke={gold} strokeWidth="8"/>
          <rect x="-12" y="-87" width="24" height="20" rx="4" fill={rod}/>
          {medallion}
          <path d="M-41-28Q-16-57 24-44L-33 34Q-58 12-41-28Z" stroke="none" fill={gem} opacity=".36"/>
          <path d="M-36-18 0 0 31-22" stroke={ivory} strokeWidth="8" fill="none" strokeLinecap="round"/>
          <path d="M0 0V44" stroke={light} strokeWidth="3"/>
          {stud(0,0,10)}
          {glint(-45,-45)}
        </g>;
      case 3:
        return <>
          <path d="M-20 12Q34 26 0 83Q42 27 87 43Q57 97 0 83Q-58 97-83 33Q-34 33 0 83" fill="#167a68" stroke={gold}/>
          <g transform="translate(0 -17)">
            {Array.from({length:5},(_,a)=><g key={a} transform={'rotate('+72*a+')'}>
              <path d="M0 8Q-56-35-14-73L0-66 14-73Q56-35 0 8Z" fill={stone} stroke={gold}/>
              <path d="M0 4-14-57 10-27Z" fill={enamel} stroke="none"/>
            </g>)}
            <circle r="27" fill={gold}/>
            <path d="M0-22 17 0 0 21-17 0Z" fill={light} strokeWidth="2"/>
            {glint(-11,-9)}
          </g>
        </>;
      case 4:
        return <>
          {Array.from({length:7},(_,a)=><g key={a} transform={'translate(0 38) rotate('+[67,-67,45,-45,23,-23,0][a]+')'}>
            <path d="M0 14Q-62-124 0-125Q62-124 0 14Z" fill={stone} stroke={gold} transform={'scale(1 '+[.72,.72,.87,.87,.96,.96,1][a]+')'}/>
          </g>)}
          <path d="M-85 25Q3 0 85 25Q15 130-85 25Z" fill={gold}/>
          <ellipse cy="31" rx="66" ry="17" fill={enamel}/>
          <circle cy="14" r="39" fill={paint('pearl')} stroke={ivory}/>
          {glint(-19,-8)}
        </>;
      case 5:
        return <>
          <path d="M-78-38-37-69-5-31 43-69 78-38 43 55H-43Z" fill="#912c33" stroke={gold}/>
          <path d="M-95-53-43-7 0-83 43-7 95-53 64 54H-64Z" fill={gold}/>
          <path d="M-63 31Q0 8 63 31V66Q0 47-63 66Z" fill={brass}/>
          <path d="M-48 29H48M-55 49Q5 31 55 49" stroke={ivory} strokeWidth="3" fill="none"/>
          <path d="M0-49 24-5 0 21-24-5Z" fill="#e9364f"/>
          <path d="M0-45V-3L-18-4Z" fill="#ffd4af" stroke="none"/>
          {stud(-52,4,10)}{stud(52,4,10)}{glint(-16,-16)}
        </>;

      case 6:
        return <>
          {medallion}
          {[0,90,180,270].map(a=><path key={a} transform={'rotate('+a+')'} d="M-13 10 0-85 13 10Z" fill={brass}/>)}
          <g transform="rotate(32)">
            <path d="M-17 0 0-95 17 0 0 95Z" fill={gold} strokeWidth="3"/>
            <path d="M0-90 14 0H0Z" fill={ivory} stroke="none"/>
            <path d="M0 90-14 0H0Z" fill={gem} stroke="none"/>
          </g>
          {stud(0,0,18)}{glint(-51,-46)}
        </>;
      case 7:
        return <>
          <path d="M-20-31Q-92 0-81-78Q-61-49 0-67Q61-49 81-78Q92 0 20-31" fill={gold}/>
          <circle cy="-63" r="24" fill={paint('pearl')}/>
          {[-1,1].map(scale=><g key={scale} transform={'scale('+scale+' 1)'}>
            <path d="M2-18 23-38 82-13Q72 58 9 80Z" fill={gold}/>
            <path d="M29-28 71-9 58 19 45 33 31-16Z" fill={enamel} strokeWidth="2"/>
            <path d="M19 3 62 13M25 30 47 38" stroke={gold}/>
          </g>)}
          <ellipse cy="14" rx="37" ry="66" fill={stone} stroke={gold}/>
          <path d="M-34-11Q0-29 34-11M0-20V79" stroke={gold} strokeWidth="6" fill="none"/>
          {glint(-19,-24)}
        </>;
      case 8:
        return <g transform="rotate(-14)">
          <circle cy="-67" r="23" stroke={gold} fill="none" strokeWidth="10"/>
          <path d="M0-45C-52-113-139-18 0 83C139-18 52-113 0-45Z" fill={gold}/>
          <path d="M0-25C-52-91-104-20 0 66C104-20 52-91 0-25Z" fill={stone} strokeWidth="4"/>
          <path d="M0 66-12 0-54-36-32 23ZM0 66 40-18 53-36Q69 8 0 66Z" fill={enamel} stroke="none"/>
          <path d="M0 54-11 1 0-17 16-9Z" fill="#ffaa88" opacity=".64" stroke="none"/>
          {glint(-32,-40)}
        </g>;
      case 9:
        return <>
          {[-1,1].map(scale=><g key={scale} transform={'scale('+scale+' 1)'}>
            <path d="M0-9Q83-8 42 80Q4 56 0-9Z" fill={stone} stroke={gold}/>
            <path d="M0 8Q20-51 86-68Q103 9 0 8Z" fill={enamel} stroke={gold}/>
            <path d="M10 1Q74-44 82-52Q61-13 10 1Z" fill={light} stroke="none"/>
            <path d="M1-13Q0-53 32-80M6 7Q26 29 34 59" fill="none" stroke={gold}/>
            {stud(62,-25,14)}
          </g>)}
          <ellipse rx="11" ry="44" fill={rod} strokeWidth="2"/>
          {glint(64,-37)}
        </>;
      case 10:
        return <g transform="rotate(17)">
          <path d="M-25-90H26L21-53H-21Z" fill={brass}/>
          <path d="M-23-66H23V-37C90-2 90 58 35 78H-35C-90 58-90-2-23-37Z" fill={enamel} stroke={gold}/>
          <rect x="-37" y="-79" width="74" height="21" rx="7" fill={rod}/>
          <path d="M-57 13Q-32 22 8 2Q34-14 54 4Q72 44 29 66H-29Q-66 47-57 13Z" fill={stone} stroke={light}/>
          <path d="M-23-25Q-46-8-47 1" stroke={ivory} fill="none" strokeLinecap="round" strokeWidth="9"/>
          <path d="M-22-37Q0-25 63-2L78 28 44 28 21-16" fill={gold} strokeWidth="3"/>
          {glint(0,24)}{glint(18,-72)}
        </g>;
      default:
        return <g transform="translate(0 6)">
          <path d="M-19-89C-137-37-61 134 52 58L70 35Q-41 63-19-89Z" fill={gold}/>
          <path d="M-37-65Q-105 6-14 58Q-68 3-37-65Z" stroke="none" fill={ivory}/>
          <path d="M19-86 38-49 81-39 42-19 30 20 10-15-30-25 6-43Z" fill={stone} stroke={gold}/>
          {stud(-42,24,12)}{stud(-20,49,7)}{glint(37,-50)}
        </g>;
    }
  }
  return <svg className="lb-relic-art" viewBox="-108 -108 216 216" focusable="false" aria-hidden="true">
    <defs>
      <Metal id={id}/>
      <radialGradient id={id+'stone'} cx=".28" cy=".22" r=".82">
        <stop stopColor="#ffffff"/><stop offset=".27" stopColor={light}/>
        <stop offset=".63" stopColor={gem}/><stop offset=".89" stopColor={enamel}/><stop offset="1" stopColor={light}/>
      </radialGradient>
      <radialGradient id={id+'pearl'} cx=".33" cy=".27" r=".74">
        <stop stopColor="white"/><stop offset=".32" stopColor="#fff7d7"/><stop offset=".66" stopColor="#b2ecfa"/>
        <stop offset=".9" stopColor="#ad87ac"/><stop offset="1" stopColor="#fbd4d1"/>
      </radialGradient>
    </defs>
    <g stroke={ink} strokeWidth="5" strokeLinejoin="round">{object()}</g>
  </svg>;
});
