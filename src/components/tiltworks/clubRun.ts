import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArcadeError, startArcadeRun, submitArcadeRun, type ArcadeScope, type ArcadeVerifiedResult,
} from "@/lib/arcade/client";
import { useRefreshArcadeBoards } from "@/components/arcade/ArcadeStandings";
import { GAME_KEY, RULESET, type Recording } from "@/lib/tiltworks/replay";

interface Pending {
  runId: string;
  expiresAt: string;
  recording: Recording;
}

type Status =
  | { kind: "idle" | "starting" | "ranked" | "verifying" }
  | { kind: "local"; reason: string }
  | { kind: "pending"; retry: () => void }
  | { kind: "verified"; result: ArcadeVerifiedResult };

function storageKey(key: string, id: string) {
  return key + id;
}

// An interrupted upload survives a reload in this tab. Never revive a score
// without its original, member-bound ticket and matching rules.
function readPending(key: string): Pending[] {
  const pending: Pending[] = [];
  try {
    for (const entry of Object.keys(sessionStorage).filter(k => k.startsWith(key))) {
      try {
        const item = JSON.parse(sessionStorage.getItem(entry) || "null");
        if (entry === storageKey(key, item.runId) && item.recording?.summary &&
            Array.isArray(item.recording.events) && Date.parse(item.expiresAt) > Date.now()) pending.push(item);
        else sessionStorage.removeItem(entry);
      } catch { sessionStorage.removeItem(entry); }
    }
  } catch { /* Private browsing can limit storage. In-memory retries still work. */ }
  return pending;
}

export function useClubRun(clubId: string, memberId: string) {
  const scope = useMemo<ArcadeScope>(() => ({ clubId, gameKey: GAME_KEY, rulesetVersion: RULESET }), [clubId]);
  const key = ["dh:tw:submit", clubId, memberId, RULESET, ""].join(":");
  const refresh = useRefreshArcadeBoards();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const current = useRef(0);
  const pendingTicket = useRef<Promise<Pick<Pending, "runId" | "expiresAt"> | null> | null>(null);
  const sending = useRef(new Set<string>());
  const [waiting, setWaiting] = useState(() => readPending(key));

  const send = useCallback(async (item: Pending, seq?: number) => {
    if (sending.current.has(item.runId)) return;
    sending.current.add(item.runId);
    const update = (next: Status) => { if (seq === current.current) setStatus(next); };
    update({ kind: "verifying" });
    const path = storageKey(key, item.runId);
    try { sessionStorage.setItem(path, JSON.stringify(item)); } catch { /* memory only */ }
    let keep = false;
    try {
      const { events, summary } = item.recording;
      const result = await submitArcadeRun(scope, item.runId, events, summary);
      refresh(scope, result.leaderboard);
      update({ kind: "verified", result });
    } catch (error) {
      keep = !(error instanceof ArcadeError) || error.retryable;
      if (keep) update({ kind: "pending", retry: () => void send(item, seq) });
      else update({ kind: "local", reason: "Club verification failed. This game stays on your device." });
    } finally {
      sending.current.delete(item.runId);
      if (!keep) {
        try { sessionStorage.removeItem(path); } catch { /* already settled by the server */ }
      }
      setWaiting(old => {
        const others = old.filter(p => p.runId !== item.runId);
        return keep ? [...others, item] : others;
      });
    }
  }, [key, refresh, scope]);

  // Retry a lost receipt once on re-entry. A duplicate response refers to the
  // same arcade run and never adds a second score or Feat.
  const restored = useRef(waiting);
  useEffect(() => {
    for (const item of restored.current) void send(item);
    restored.current = [];
  }, [send]);

  const begin = useCallback((rank: boolean) => {
    const seq = ++current.current;
    pendingTicket.current = null;
    if (!rank) { setStatus({ kind: "idle" }); return; }
    setStatus({ kind: "starting" });
    pendingTicket.current = startArcadeRun(scope).then(ticket => {
      if (ticket.status !== "started" || ticket.clubId !== scope.clubId ||
          ticket.gameKey !== scope.gameKey || ticket.rulesetVersion !== scope.rulesetVersion) throw new Error("Ticket");
      if (current.current === seq) setStatus({ kind: "ranked" });
      return ticket;
    }).catch(error => {
      if (current.current === seq) setStatus({ kind: "local", reason: error instanceof ArcadeError && error.code === "rate_limited"
        ? "Club start limit reached. This game stays on your device."
        : "Club scores unavailable. This game stays on your device." });
      return null;
    });
  }, [scope]);

  const finish = useCallback((recording: Recording | null) => {
    const seq = current.current;
    const ticket = pendingTicket.current;
    pendingTicket.current = null;
    if (!ticket) return;
    if (!recording) {
      ++current.current;
      setStatus({ kind: "local", reason: "Outside club replay limits. Device score only." });
      return;
    }
    void ticket.then(run => {
      if (run) void send({ runId: run.runId, expiresAt: run.expiresAt, recording }, seq);
    });
  }, [send]);

  return { status, scope, begin, finish, waiting: waiting.length, retry: () => waiting.forEach(item => void send(item)) };
}

export type ClubRun = ReturnType<typeof useClubRun>;
