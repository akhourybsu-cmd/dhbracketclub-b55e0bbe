// DH Pro 5. Resolve the flight before generating contact flags. The same
// observations go into the ruling and the film, even with tracking disabled.
import { isRoute, type Play } from "./book.ts";
import type { PassFlight, SnapEvent } from "./engineTypes.ts";
import { clamp, other, stream, type SnapDecision, type Starter } from "./state.ts";
import { releaseSpot } from "./spatialGeometry.ts";

const tidy = (n: number) => Math.round(n * 100) / 100;
type Foul = NonNullable<SnapDecision["offeredFoul"]>;

// A level throw is backward. Contact with a passer whose arm was coming
// forward may redirect an intended forward delivery behind the release.
export function passDirection(release: number, touch: number, forwardMotionInterrupted: boolean) {
  return touch > release || forwardMotionInterrupted ? "forward" : "backward";
}

export function interferenceSpot(pass: PassFlight | undefined, contactAt: number, depth: number) {
  if (
    !pass ||
    pass.direction !== "forward" ||
    !pass.eligible ||
    !pass.catchable ||
    contactAt <= pass.releasedAt ||
    contactAt >= pass.touchedAt ||
    depth <= 1
  )
    return null;
  return Math.max(2, Math.round(depth));
}

export function resolveFlight(
  e: SnapEvent,
  call: SnapDecision,
  play: Play,
  off: Starter[],
  throwTime: number | undefined,
  draw: () => number,
) {
  const basis = call.outcome === "fumble" ? call.basis : call.outcome;
  if (basis !== "complete" && basis !== "interception" && basis !== "incomplete" && basis !== "throwaway")
    return;
  const qb = play.assignments.find((a) => a.slot === "QB")!;
  const slot = off.find((p) => p.id === e.participants.target)?.slot;
  const receiver = play.assignments.find((a) => a.slot === slot);
  const target = e.geometry?.route?.at(-1);
  const discard = basis === "throwaway";
  const launch = call.pass;
  const aim = Math.sign(qb.x + qb.breakX) || play.direction;
  const touch: [number, number] =
    launch?.touch ??
    (discard
      ? [Math.min(4, 100 - e.before.yard), aim * 24]
      : [target?.[1] ?? call.airYards ?? 0, target?.[2] ?? (receiver ? receiver.x + receiver.breakX : 0)]);
  // A designed screen gives the QB room to turn and deliver forward.
  // A hurried outlet before the drop is complete can instead travel backward.
  const rushedOutlet =
    !launch &&
    receiver?.task !== "screen" &&
    touch[0] < qb.y &&
    e.pressureTime !== null &&
    e.pressureTime < (throwTime ?? 0) - 0.35;
  const release =
    launch?.release ??
    (rushedOutlet
      ? releaseSpot({ ...qb, depth: 2 }, e.before)
      : releaseSpot(qb, e.before, Math.floor(touch[0])));
  const releasedAt = tidy(launch?.releasedAt ?? throwTime ?? 2.4);
  const passerContact = launch?.passerContact ?? (rushedOutlet && draw() < 0.35);
  const direction = passDirection(release[0], touch[0], passerContact);
  const flight: PassFlight = {
    release,
    touch,
    direction,
    releasedAt,
    passerContact,
    touchedAt: tidy(
      launch?.touchedAt ?? releasedAt + 0.12 + Math.hypot(touch[0] - release[0], touch[1] - release[1]) / 26,
    ),
    eligible: !discard && (launch?.eligible ?? (!!receiver && isRoute(receiver.task))),
    catchable:
      !discard &&
      (launch?.catchable ?? (basis !== "incomplete" || draw() < (e.pressureTime === null ? 0.71 : 0.44))),
  };
  (e.geometry ??= {}).pass = flight;
  if (discard && direction === "forward") {
    // A pressured passer who stays in the pocket must throw near an eligible
    // receiver. Escape beyond the tackle box only protects a ball reaching the line.
    const escaped = Math.abs(release[1]) > 5 && touch[0] >= 0;
    const nearby = play.assignments.some(
      (a) => isRoute(a.task) && Math.hypot(a.x + a.breakX - touch[1], a.y + a.depth - touch[0]) <= 5,
    );
    if (
      !escaped &&
      !nearby &&
      !passerContact &&
      e.pressureTime !== null &&
      !call.penalty &&
      !call.offeredFoul
    ) {
      call.offeredFoul = {
        name: "Intentional grounding",
        against: e.before.offense,
        spot: e.before.yard + Math.round(release[0]),
        yards: Math.max(10, Math.round(-release[0])),
      };
    }
    return;
  }
  call.airYards = Math.round(touch[0]);
  if (direction === "forward") return;
  // A backward delivery is a rush when caught, a live loose ball when
  // dropped. Neither can receive pass-attempt or interception credit.
  const dropped = basis !== "complete";
  e.participants.runner = dropped ? e.participants.qb : e.participants.target;
  if (dropped) {
    call.lost = basis === "interception" || (!call.outOfBounds && (call.lost ?? draw() < 0.5));
    call.yards = Math.round(touch[0]);
    call.returnYards = call.lost ? (call.returnYards ?? 0) : 0;
    call.outcome = "fumble";
  } else if (call.outcome !== "fumble") call.outcome = "run";
  if (call.outcome === "fumble") call.basis = "run";
  delete call.airYards;
  delete e.participants.interceptor;
  e.evidence.push(dropped ? "Backward pass hits the turf. Live ball." : "Backward delivery. Rushing play.");
}

export function liveFoul(e: SnapEvent, flags: () => number, passCall: boolean): Foul | null {
  const side = e.before.offense;
  const pass = e.geometry?.pass;
  const defensive = flags() < 0.32;
  if (!defensive) {
    // Blocking behind the line is enforced at the previous spot unless
    // in the end zone. Downfield holds can move the enforcement point.
    const depth = passCall
      ? -Math.floor(flags() * 3)
      : Math.round(flags() * Math.max(0, e.geometry?.run?.contact[0] ?? 0));
    return { name: "Offensive holding", against: side, yards: 10, spot: e.before.yard + depth };
  }
  const against = other(side);
  if (pass && flags() < 0.46) {
    const contactAt = tidy(pass.releasedAt + (pass.touchedAt - pass.releasedAt) * (0.62 + flags() * 0.34));
    // Contact occurs on the receiver's path, not at a random penalty distance.
    const path = e.geometry?.route;
    const last = path?.at(-2);
    const depth = pass.touch[0] - Math.min(1, Math.max(0, pass.touch[0] - (last?.[1] ?? 0))) * flags();
    const yards = interferenceSpot(pass, contactAt, depth);
    if (yards === null) return null;
    return { name: "Pass interference", against, yards, contactAt, spot: e.before.yard + yards };
  }
  return {
    name: "Defensive holding",
    against,
    yards: 5,
    contactAt: tidy((pass?.releasedAt ?? 1) * flags() * 0.9),
  };
}

export function recoverLooseBall(e: SnapEvent, call: SnapDecision, off: Starter[], hash: number) {
  if (call.outcome !== "fumble" || call.lost || call.outOfBounds || call.recoveryId) return;
  const draw = stream(hash, e.seq, 98);
  if (draw() < 0.36) {
    const carrier =
      call.basis === "complete"
        ? e.participants.target
        : call.basis === "sack" || call.basis === "scramble"
          ? e.participants.qb
          : e.participants.runner;
    const nearby = off.filter(
      (p) => p.id !== carrier && (p.position === "OL" || p.position === "TE" || p.position === "RB"),
    );
    call.recoveryId = nearby[Math.floor(draw() * nearby.length)]?.id;
    call.advance = Math.floor(draw() * 5);
  }
}
