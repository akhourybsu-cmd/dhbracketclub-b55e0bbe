import { useId } from "react";
import "./armory.css";
import { CoreHull } from "./CoreFieldArt";
import type { AuxiliaryId, CoreLoadout } from "@/lib/nexus/core/types";

export function CoreSigil({
  loadout,
  className = "",
}: {
  loadout?: CoreLoadout;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`nc-sigil ${className}`}
      viewBox="-160 -160 320 320"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id}>
          <stop stopColor="hsl(173 100% 70%)" stopOpacity=".22" />
          <stop offset="1" stopColor="hsl(173 100% 70%)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="155" fill={`url(#${id})`} />
      <g className="nc-sigil-outer" fill="none" stroke="currentColor">
        <circle r="137" strokeOpacity=".13" strokeDasharray="2 10" />
        <circle r="115" strokeOpacity=".24" strokeDasharray="30 10 2 12" />
        <path d="M-125 0h20M105 0h20M0-125v20M0 105v20" strokeOpacity=".6" />
      </g>
      <g className="nc-sigil-inner" fill="none" stroke="currentColor">
        <circle r="93" strokeOpacity=".1" />
        <path
          d="M-80-44A91 91 0 0 1 80-44M80 44A91 91 0 0 1-80 44"
          strokeWidth="2"
          strokeOpacity=".5"
        />
      </g>
      <g className="nc-sigil-core">
        <circle r="78" fill="#0d1b25" stroke="#355262" strokeWidth="2" />
        <circle r="72" fill="none" stroke="#43646b" strokeWidth="3" strokeDasharray="27 8 4 8" />
        <g transform="scale(1.38)">
          <CoreHull id={id} angle={-24} shield={1} danger={false} overdrive={false} recoil={0} />
        </g>
      </g>
      {loadout?.weapons.map((weapon, slot) => {
        const side = slot === 0 ? -1 : 1;
        return (
          <g key={weapon} className="nc-mounted-system" data-system={weapon}>
            <path
              d={`M${side * 46} ${-side * 27}l${side * 31} ${-side * 21}`}
              stroke="currentColor"
              strokeWidth="5"
              strokeOpacity=".58"
            />
            <g transform={`translate(${side * 81} ${-side * 51})`}>
              <path
                d="m-24-8 8-11h32l8 11v16l-8 11h-32l-8-11Z"
                fill="#10252e"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <svg
                x="-26"
                y="-19"
                width="52"
                height="38"
                viewBox="0 0 120 88"
                overflow="hidden"
              >
                <CoreEquipmentArt id={weapon} />
              </svg>
            </g>
          </g>
        );
      })}
      <g className="nc-sigil-sparks" fill="currentColor">
        <circle cx="-116" cy="-32" r="3" />
        <circle cx="93" cy="66" r="2" />
        <circle cx="-56" cy="105" r="2" />
      </g>
    </svg>
  );
}

type ArmoryWeapon = "pulse" | AuxiliaryId;

const weaponFinish: Record<ArmoryWeapon, string> = {
  pulse: "#72e6ed",
  repulsor: "#6af2cf",
  orbit: "#b5a6ff",
  arc: "#d998ff",
  finisher: "#ffd88a",
  rail: "#edc065",
  mortar: "#ff9667",
  laser: "#69dfff",
  venom: "#a7e86c",
  flak: "#ffb26c",
};

/** Shared titanium shell and glass optics keep the same instrument readable in the rack and in close-up. */
function WeaponIllustration({ id }: { id: ArmoryWeapon }) {
  const instance = useId().replace(/:/g, "");
  const metal = `nc-metal-${instance}`;
  const glass = `nc-glass-${instance}`;
  return (
    <svg className="nc-equipment-art nc-weapon-art" data-equipment={id}
      viewBox="0 0 120 88" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={metal} x1="0%" y1="0%" x2="35%" y2="100%">
          <stop stopColor="#e5f1f2" />
          <stop offset=".31" stopColor="#9fb3bb" />
          <stop offset=".34" stopColor="#768f9d" />
          <stop offset=".78" stopColor="#496271" />
          <stop offset="1" stopColor="#304551" />
        </linearGradient>
        <linearGradient id={glass} x1="0%" y1="0%" x2="80%" y2="100%">
          <stop stopColor="#f7ffff" />
          <stop offset=".27" stopColor={weaponFinish[id]} />
          <stop offset=".69" stopColor={weaponFinish[id]} />
          <stop offset="1" stopColor="#34505b" />
        </linearGradient>
      </defs>
      <g fill={`url(#${metal})`} stroke="#10202b" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" color={weaponFinish[id]}>
        <WeaponGeometry id={id} glass={`url(#${glass})`} />
      </g>
    </svg>
  );
}

function WeaponGeometry({ id, glass }: { id: ArmoryWeapon; glass: string }) {
  switch (id) {
    case "pulse":
      return <>
        <path d="m13 50 8-25 26-8 24 12 4 24-15 17-27 1-16-9Z" />
        <path d="m14 50 17 8 26-4 17-18 1 17-15 17-27 1-16-9Z" fill="#364f5b" />
        <path d="m21 36 8-8 22-5 11 6-13 9-15 3Z" fill={glass} />
        <path d="m41 49 9-12 30-4 12 6 13-1 3 15-43 7-20-4Z" />
        <path d="m54 50 35-5 2 8-32 4Z" fill="#223946" />
        <path d="m94 35 12-1 4 20-12 2Z" />
        <path d="m100 39 4-1 2 12-4 1Z" fill={glass} stroke="none" />
        <circle cx="33" cy="53" r="6" fill="#203540" />
        <circle cx="32" cy="52" r="2.5" fill="currentColor" stroke="none" />
      </>;
    case "repulsor":
      return <>
        <g className="nc-repulsor-wave" fill="none" stroke="currentColor" strokeWidth="2.8">
          <path d="M22 26Q5 39 15 55m83-29q17 13 7 29" />
          <path d="M16 20Q-4 38 6 58m98-38q19 15 11 38" opacity=".48" />
        </g>
        <path d="M25 40c0-13 17-22 35-22s35 9 35 22v12c0 12-18 21-35 21s-35-9-35-21Z" fill="#38515e" />
        <ellipse cx="60" cy="40" rx="35" ry="21" />
        <ellipse cx="60" cy="40" rx="24" ry="14" fill="#263f4c" />
        <ellipse cx="60" cy="40" rx="17" ry="9" fill="none" stroke="currentColor" strokeWidth="4.5" />
        <path d="m38 22 8-3 7 10-8 4Zm31 35 9-4 7 9-9 6Zm-34-4 9 4-3 10-10-5Z" />
        <path d="M49 65q9 3 17 1" fill="none" stroke="currentColor" strokeWidth="3" />
      </>;
    case "orbit":
      return <>
        <g>
          {[0, 120, 240].map(angle => <g key={angle} transform={`rotate(${angle} 60 44)`}>
            <path d="m56 40-9-6-1-14 9-11 18-5-9 12 3 12-3 11Z" />
            <path d="m47 20 8-11 18-5-11 8-8 13Z" fill={glass} />
            <path d="m55 26 8-9 4 11-3 11-8 1Z" fill="#405363" />
          </g>)}
        </g>
        <circle cx="60" cy="44" r="13" />
        <circle cx="60" cy="44" r="7" fill="#233b48" />
        <circle cx="59" cy="43" r="3.4" fill="currentColor" stroke="none" />
      </>;
    case "arc":
      return <>
        <path d="m22 48-4-12 8-18 13-4 7 5-6 8-8 1-3 12 6 11Z" />
        <path d="m98 48 4-12-8-18-13-4-7 5 6 8 8 1 3 12-6 11Z" />
        <path d="m18 47 14-6 16 18h24l16-18 14 6-17 23-12 6H47l-12-6Z" />
        <path d="m32 55 9 11 13 4h16l13-6 6-9-6-3-9 10H47l-9-11Z" fill="#304954" />
        <path d="m22 28 10 4m-11 5 9 3m57-7 10-4m-8 11 10-3" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="m38 23 15 12 7-16 8 19 11-14" fill="none" stroke="currentColor" strokeWidth="5" />
        <path d="m39 23 14 12 7-16 8 19 10-13" fill="none" stroke="#fcf2ff" strokeWidth="1.7" />
      </>;
    case "finisher":
      return <>
        <path d="m6 49 11-9 18-2 9-5 23-1 7 8-10 14-26 3-9 14-13-1 6-14-14 3Z" />
        <path d="m27 51 17-5 20-1-5 9-21 3-8 11-7-1Z" fill="#304853" />
        <path d="m41 29 3-12 15-4 8 6-2 10-7 6-10-2Z" />
        <path d="m51 21 8-2 4 3-3 6-9 1Z" fill={glass} />
        <path d="m63 35 26-2 6 3-1 6-29 5Z" />
        <path d="m86 31 8-1 4 13-9 2Z" fill="#455c68" />
        <g className="nc-finisher-sight" fill="none" stroke="currentColor" strokeWidth="2.8">
          <path d="M101 27h-5v5m12-5h6v5m-18 14v6h5m13-6v6h-6" />
          <circle cx="105" cy="39" r="2.5" fill="currentColor" stroke="none" />
        </g>
      </>;
    case "rail":
      return <g transform="rotate(-24 60 43)">
        <path d="m10 40 9-12 24-2 12 11v16L39 64H19L9 56Z" />
        <path d="m12 51 23 1 15-14 5 1v14L39 64H19l-9-8Z" fill="#334a56" />
        <path d="m38 31 61-9 8 6-6 7-64 8Z" />
        <path d="m45 47 61-10 7 6-6 8-65 8Z" />
        <path d="m49 43 48-7m-47 2 46-7" stroke="currentColor" strokeWidth="2.3" />
        <path d="m43 26 5-1 5 13-6 1Zm9 20 6-1 4 12-6 1Z" fill={glass} />
        <path d="m18 40 12-5m-13 12 12-4" stroke="#19323f" strokeWidth="3" />
      </g>;
    case "mortar":
      return <>
        <path d="m15 68 12-13h51l15 10v9H14Z" />
        <path d="m14 67 26-3 48 1 5 3v6H14Z" fill="#30434e" />
        <path d="m30 57 12-25 23 2 8 24-16 7Z" />
        <g transform="rotate(28 62 42)">
          <path d="M46 21h32l-2 34-9 10H53l-6-9Z" />
          <path d="M68 23h9l-2 34-8 7h-4Z" fill="#324754" />
          <path d="M44 32h35v7H44Z" fill={glass} />
          <path d="M42 17h40v9c-8 6-32 6-40 0Z" />
          <ellipse cx="62" cy="17" rx="20" ry="7" />
          <ellipse cx="62" cy="17" rx="13.5" ry="3.7" fill="#182c37" />
        </g>
        <circle cx="46" cy="57" r="8" />
        <circle cx="46" cy="57" r="3" fill="#263b46" />
      </>;
    case "laser":
      return <>
        <path d="m9 42 11-15 21-4 8 11-1 20-13 9-18-5Z" />
        <path d="m21 29 1 12 16 5 9-12-6-10Z" fill="#476270" />
        <path d="M18 41v10m9-8v10m8-9v10" stroke="#1e3640" strokeWidth="3.1" />
        <path d="m38 43 16-25 21-4 19 27-19 24-23-4Z" fill={glass} />
        <path d="m54 18 7 24-9 19m9-19 14-28m-14 28 14 23m-14-23 33-1" fill="none" stroke="#247a94" strokeWidth="2" />
        <path d="m40 39 9-13 5 2-8 14 9 13-6 4-11-13Z" />
        <path d="M91 41h24" stroke="currentColor" strokeWidth="4.5" />
        <path d="M92 41h23" stroke="#f6ffff" strokeWidth="1.6" />
      </>;
    case "venom":
      return <g transform="rotate(-22 60 44)">
        <path d="M13 29h13v26H13l-5-5V34Z" />
        <path d="M24 31h15v6H24Zm0 14h15v6H24Z" />
        <path d="m34 26 7-7h32l10 8v25l-9 9H39l-6-8Z" />
        <path d="M39 26h30l4 4v7H39Zm0 16h30l4 4v6H39Z" fill={glass} />
        <path d="M41 29h17m-16 16h17" stroke="#edffd7" strokeWidth="1.8" />
        <path d="m74 24 9 2 6 7v17l-7 5-8 1Z" fill="#3f5660" />
        <path d="m87 34 16 3 5 5-6 4-15 2Z" />
        <path d="m104 40 12 2-12 2" fill="currentColor" strokeWidth="1.2" />
        <path d="m56 58-5 9 3 4h10l6-12Z" />
      </g>;
    case "flak":
      return <>
        <path d="m17 59 15-14h45l15 14v9l-12 6H27l-12-7Z" />
        <path d="M17 60h67l8-2v10l-12 6H27l-12-7Z" fill="#344c59" />
        {[{ x: 30, y: 30 }, { x: 48, y: 20 }, { x: 68, y: 29 }].map(({ x, y }) =>
          <g key={x} transform={`translate(${x} ${y}) rotate(24)`}>
            <path d="M0 0h19v28l-4 6H2l-4-6Z" />
            <path d="M12 2h6v27l-4 4h-3Z" fill="#354853" />
            <path d="M-1 12h20v5H-1Z" fill={glass} />
            <ellipse cx="9" cy="0" rx="11" ry="5" />
            <ellipse cx="9" cy="0" rx="6.2" ry="2.4" fill="#162b34" />
          </g>)}
        <path d="M26 66h14m28 0h12" stroke="currentColor" strokeWidth="2.8" />
      </>;
  }
}

export function CoreEquipmentArt({ id }: { id: string }) {
  if (Object.prototype.hasOwnProperty.call(weaponFinish, id)) {
    return <WeaponIllustration key={id} id={id as ArmoryWeapon} />;
  }
  return (
    <svg
      className="nc-equipment-art"
      data-equipment={id}
      viewBox="0 0 120 88"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="44"
        r="34"
        stroke="currentColor"
        strokeOpacity=".13"
      />
      <path
        d="M12 44h9m78 0h9M60 3v9m0 64v9"
        stroke="currentColor"
        strokeOpacity=".3"
      />
      <g
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {id === "capacitor" && (
          <>
            <path d="M38 27h44v35H38ZM45 21h30M45 68h30M27 37h11m-11 15h11m44-15h11M82 52h11" />
            <path
              d="m63 31-14 17h13l-4 12 14-18H59Z"
              fill="currentColor"
              fillOpacity=".25"
            />
            <path
              d="M25 20a40 40 0 0 1 70 0M25 20l-1-10m1 10 11-1"
              strokeOpacity=".45"
            />
          </>
        )}
        {id === "thorns" && (
          <>
            <path
              d="m60 20 22 11v22L60 70 38 53V31Z"
              fill="currentColor"
              fillOpacity=".1"
            />
            <path d="m49 25-7-15 16 10m15 5 9-15-3 18M38 37l-15-3 15 15m44-12 15-3-15 15M48 61l-3 15 13-8m14-7 3 15-13-8" />
            <path d="m49 43 8 10 15-19" strokeWidth="3" />
          </>
        )}
        {id === "repair" && (
          <>
            <path d="m60 13 27 15v32L60 75 33 60V28Z" strokeOpacity=".6" />
            <path
              d="M53 28h14v10h10v14H67v10H53V52H43V38h10Z"
              fill="currentColor"
              fillOpacity=".2"
            />
          </>
        )}
        {id === "siphon" && (
          <>
            <path d="M42 19h36v51H42ZM50 14h20M49 63h22M34 32l-8 12 8 12m52-24 8 12-8 12" />
            <path
              d="m64 25-13 21h12l-6 16 16-24H61Z"
              fill="currentColor"
              fillOpacity=".25"
            />
          </>
        )}
        {id === "stasis" && (
          <>
            <path d="M60 15v58M35 30l50 28M35 58l50-28M51 20l9 8 9-8M51 68l9-8 9 8M35 40l10-4-1-11m32 38-1-11 10-4M35 48l10 4-1 11m32-38-1 11 10 4" />
            <circle
              cx="60"
              cy="44"
              r="10"
              fill="currentColor"
              fillOpacity=".1"
            />
          </>
        )}
        {![
          "capacitor",
          "thorns",
          "repair",
          "siphon",
          "stasis",
        ].includes(id) && (
          <>
            <path d="m60 16 26 14v29L60 74 34 59V30Z" />
            <circle cx="60" cy="45" r="13" />
            <path d="M60 36v18m-9-9h18" />
          </>
        )}
      </g>
    </svg>
  );
}
