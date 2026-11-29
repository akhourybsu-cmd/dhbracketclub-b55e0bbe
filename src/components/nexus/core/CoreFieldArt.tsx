import { memo } from "react";

const axes = [0, 90, 180, 270];
const facets = [0, 60, 120, 180, 240, 300];

export const CoreFieldPlate = memo(function CoreFieldPlate({ id }: { id: string }) {
  return <g data-field="orbital-dock" aria-hidden="true">
    <defs>
      <radialGradient id={id + "bay"} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="690">
        <stop stopColor="#123544" /><stop offset=".40" stopColor="#0e232e" /><stop offset=".76" stopColor="#0a1522" /><stop offset="1" stopColor="#070f19" />
      </radialGradient>
      <linearGradient id={id + "rim"} x2="0" y2="1">
        <stop stopColor="#273e49" /><stop offset=".55" stopColor="#11222d" /><stop offset="1" stopColor="#0a1520" />
      </linearGradient>
      <pattern id={id + "deck"} width="78" height="78" patternUnits="userSpaceOnUse">
        <path d="M0 2H62L76 16V76H0" fill="none" stroke="#6b98a1" strokeOpacity=".065" strokeWidth="1.4"/>
        <path d="M6 9h3m0-2v4" stroke="#6b98a1" strokeOpacity=".18" strokeWidth="1.2" />
      </pattern>
      <g id={id + "gantry"}>
        <path d="M-130-587H130L114-472 65-425H-65L-114-472Z" fill={`url(#${id}rim)`} stroke="#29404b" strokeWidth="2"/>
        <path d="M-102-470-58-434H58L102-470M-72-492H72M-45-486H45" fill="none" stroke="#56737a" strokeWidth="2" opacity=".48"/>
        <path d="M-59-430H-31M31-430H59" stroke="#6bd1d4" strokeWidth="4" opacity=".55"/>
        <path d="M-13-433 0-426 13-433" fill="none" stroke="#cfad70" strokeWidth="3"/>
      </g>
    </defs>
    <rect x="-3200" y="-3200" width="6400" height="6400" fill={`url(#${id}bay)`} />
    <rect x="-3200" y="-3200" width="6400" height="6400" fill={`url(#${id}deck)`} />
    <circle r="425" fill="none" stroke="#283d4a" strokeWidth="7" />
    <circle r="420" fill="none" stroke="#7797a3" strokeWidth="1.4" strokeDasharray="96 12 7 12" opacity=".32"/>
    <circle r="322" fill="none" stroke="#506a72" opacity=".23" strokeDasharray="2 12" strokeWidth="2"/>
    {axes.map(a => <g key={a} transform={`rotate(${a})`}>
      <use href={`#${id}gantry`} />
      <path d="M-49-411v11m17-11v6m16-6v6m16-6v12m16-12v6m16-6v6m17-6v11" stroke="#71969f" strokeWidth="2" opacity=".31" />
      <path d="M-109-131-77-99v12M109-131 77-99v12" fill="none" stroke="#41646d" strokeWidth="2" opacity=".48"/>
    </g>)}
    <circle r="91" fill="#10212b" stroke="#243f49" strokeWidth="3" />
    <circle r="83" fill="#0c1923" stroke="#47616c" strokeDasharray="36 5" strokeOpacity=".7" strokeWidth="3" />
    <circle r="73" fill="none" stroke="#243e47" strokeWidth="8" />
  </g>;
});

export function CoreHull({ id, angle, shield, danger, overdrive, recoil }: {
  id: string; angle: number; shield: number; danger: boolean; overdrive: boolean; recoil: number;
}) {
  const lamp = danger ? "#ff936d" : overdrive ? "#ffcd77" : "#78f2e2";
  return <g data-reactor={danger ? "critical" : overdrive ? "overdrive" : "online"} aria-hidden="true">
    <defs>
      <linearGradient id={id + "alloy"} x1="0" y1="0" x2=".75" y2="1">
        <stop stopColor="#d9f0e9"/><stop offset=".32" stopColor="#9bbdbd"/><stop offset=".55" stopColor="#425d69"/><stop offset="1" stopColor="#243541"/>
      </linearGradient>
      <radialGradient id={id + "cell"} cx=".38" cy=".3" r=".8">
        <stop stopColor="#fffde5"/><stop offset=".36" stopColor={lamp}/><stop offset="1" stopColor={danger ? "#a64835" : overdrive ? "#996c39" : "#168f9b"}/>
      </radialGradient>
    </defs>
    <ellipse cy="9" rx="45" ry="39" fill="#050c13" opacity=".8" />
    {facets.map(a => <g key={a} transform={`rotate(${a})`}>
      <path d="m-14-32 5-12H9l5 12-6 9H-8Z" fill={`url(#${id}alloy)`} stroke="#172e37" strokeWidth="2.5" />
      <path d="M-5-38H5" stroke={lamp} strokeWidth="3" />
    </g>)}
    <circle r="30" fill="#1a303a" stroke="#99b8b8" strokeWidth="2" />
    <g transform={`rotate(${angle})`}><g className="nc-cannon-slide" transform={`translate(${-4 * recoil} 0)`}>
      <path d="M14-10h23l7 3h10V7H44l-7 3H14Z" fill={`url(#${id}alloy)`} stroke="#12232c" strokeWidth="2.5" />
      <path d="M25-3h24v6H25Z" fill="#17303d"/><path d="M35-1H54" stroke={lamp} strokeWidth="2"/>
    </g></g>
    <path d="m0-23 20 11v24L0 23l-20-11v-24Z" fill="#173944" stroke="#557583" strokeWidth="2"/>
    <path d="m0-15 13 7v16L0 16l-13-8V-8Z" fill={`url(#${id}cell)`} stroke={lamp} strokeWidth="1.8" />
    <path d="m-8-7 8-5 6 4-8 2-6 6Z" fill="#fff" opacity=".6"/>
    {shield > 0 && <circle r="53" pathLength="100" transform="rotate(-90)" fill="none" stroke="#87cfff" strokeWidth="2.6"
      strokeDasharray={`${100 * Math.min(1, shield)} 100`} opacity={.36 + .46 * Math.min(1, shield)} />}
    {danger && <path d="m-58-12-6 12 6 12m116-24 6 12-6 12" fill="none" stroke={lamp} strokeWidth="3.4"/>}
    {overdrive && <circle r="60" fill="none" stroke="#ffca76" strokeDasharray="13 10 3 10" strokeWidth="2.5"/>}
  </g>;
}
