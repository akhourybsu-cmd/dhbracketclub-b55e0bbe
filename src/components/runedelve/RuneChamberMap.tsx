import type { PuzzleRoom } from "@/lib/runedelve/puzzles/types";

/** A map of the entrance floor only. Deeper areas stay undiscovered. */
export function RuneChamberMap({ room }: { room: PuzzleRoom }) {
  const areaSize = room.width * room.height;
  const entranceFloor = Math.floor(room.start / areaSize) * areaSize;
  const floor = Array.from({ length: areaSize }, (_, cell) => cell)
    .filter((cell) => !room.walls.includes(entranceFloor + cell))
    .map((cell) => `M${cell % room.width},${Math.floor(cell / room.width)}h.95v.95h-.95z`)
    .join(" ");
  const centerOf = (cell: number) => [cell % room.width + 0.48, Math.floor((cell % areaSize) / room.width) + 0.48];
  const [startX, startY] = centerOf(room.start);
  return (
    <svg className="rp-chamber-map" aria-hidden="true" focusable="false" viewBox={`0 0 ${room.width} ${room.height}`}>
      <path className="rp-chamber-map-floor" d={floor} />
      {room.stones.filter(({ cell }) => cell >= entranceFloor && cell < entranceFloor + areaSize).map(({ id, cell }) => {
        const [x, y] = centerOf(cell);
        return <path key={id} className="rp-chamber-map-rune" d={`M${x} ${y - .4}l.37 .4l-.37 .4l-.37 -.4z`} />;
      })}
      <circle className="rp-chamber-map-entry" cx={startX} cy={startY} r=".3" />
    </svg>
  );
}
