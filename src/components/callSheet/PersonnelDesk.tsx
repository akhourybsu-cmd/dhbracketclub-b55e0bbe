import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { leagueAction, type LeagueState } from "@/lib/callSheet/api";
import { hasPlayerName } from "@/lib/callSheet/recruitment";
import { loadPersonnel, personnelAction, type PersonnelData } from "@/lib/callSheet/personnel";
import {
  validatePlay,
  ratingKeys,
  type Play,
  type Playbook,
  type Player,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { PlayDiagram } from "./PlayDiagram";
import "./coach-desk.css";
interface Props {
  club: string;
  member: string;
  state: LeagueState;
  book: Playbook;
  roster: Player[];
  locked: boolean;
  onImport: (play: Play) => Promise<unknown>;
  onNotice: (text: string) => void;
}
type Work = (fn: () => Promise<unknown>, success: string) => Promise<void>;
function Templates({
  club,
  member,
  state,
  book,
  locked,
  onImport,
  data,
  busy,
  work,
}: Props & { data: PersonnelData; busy: boolean; work: Work }) {
  const [chosen, setChosen] = useState(""),
    [name, setName] = useState(""),
    [incoming, setIncoming] = useState("");
  const client = useQueryClient();
  const current = book.plays.find((p) => p.id === chosen) || book.plays[0];
  const shared = data.templates.find((t) => t.id === incoming) || data.templates[0];
  const season = state.season!;
  const teamName = (id: string) => state.teams.find((t) => t.id === id)?.name || "Club franchise";
  async function publish() {
    if (!current || !name.trim()) return;
    await work(async () => {
      // Older franchises can still have their original league calls stored implicitly.
      if (!state.manualSetup && !state.book?.data?.plays?.length) {
        await leagueAction(club, "saveDesk", {
          seasonId: season.id,
          bookRevision: state.book?.revision ?? 0,
          book,
        });
        await client.invalidateQueries({ queryKey: ["call-sheet", club, member] });
      }
      await personnelAction(club, season.id, {
        action: "publish",
        data: { playId: current.id, name: name.trim() },
      });
      setName("");
    }, "Template shared.");
  }
  const full = book.plays.length >= 64;
  return (
    <div className="cs-editor-grid">
      <div>
        <h3>Share a call</h3>
        <label className="cs-field">
          <span>Saved play</span>
          <select value={current?.id || ""} onChange={(e) => setChosen(e.target.value)}>
            {book.plays.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="cs-field">
          <span>Public template name</span>
          <input type="text" maxLength={48} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <p>
          Club members receive the diagram under this name. Sharing again with the same name updates that copy.
        </p>
        <button
          disabled={locked || busy || !current || !name.trim() || !state.myTeamId}
          onClick={() => void publish()}
        >
          Publish to club
        </button>
      </div>
      <div>
        <h3>
          Club templates <small>{data.templates.length}</small>
        </h3>
        {shared ? (
          <>
            <label className="cs-field">
              <span>Shared concept</span>
              <select value={shared.id} onChange={(e) => setIncoming(e.target.value)}>
                {data.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {teamName(t.teamId)}
                  </option>
                ))}
              </select>
            </label>
            <PlayDiagram play={shared.play} />
            <p>
              {shared.play.formation} · {shared.play.family} · {teamName(shared.teamId)}
            </p>
            <button
              disabled={locked || busy || full || !state.myTeamId}
              onClick={() =>
                void work(async () => {
                  const play = {
                    ...structuredClone(shared.play),
                    id: crypto.randomUUID(),
                    revision: 1,
                    favorite: false,
                    name: shared.name,
                  };
                  const errors = validatePlay(play);
                  if (errors.length) throw new Error(errors[0]);
                  await onImport(play);
                }, "Copy saved to your playbook.")
              }
            >
              Import private copy
            </button>
            {full && <p>Your playbook has reached its 64-call limit.</p>}
          </>
        ) : (
          <p>No plays have been shared in this club yet.</p>
        )}
      </div>
    </div>
  );
}
function Waivers({
  club,
  state,
  roster,
  data,
  busy,
  work,
}: Pick<Props, "club" | "state" | "roster"> & { data: PersonnelData; busy: boolean; work: Work }) {
  const season = state.season!;
  const [candidate, setCandidate] = useState(""),
    [slot, setSlot] = useState(""),
    [confirm, setConfirm] = useState(false);
  const agent =
    data.freeAgents.find((a) => a.id === candidate) ||
    data.freeAgents.find((a) => a.available) ||
    data.freeAgents[0];
  const teammates = roster.filter((p) => p.position === agent?.position).sort((a, b) => b.depth - a.depth);
  const release = teammates.find((p) => p.id === slot) || teammates[0];
  const open = season.status === "active" && season.week < season.regularWeeks;
  const pending = data.claims.find((c) => c.week === season.week && c.status === "pending");
  const duplicateName = !!agent && hasPlayerName(roster, agent.name, release?.id);
  const eligible = !!(
    state.myTeamId && open && data.allowance > 0 && agent?.available && release && !busy && !duplicateName
  );
  const names = (id: string) => data.freeAgents.find((a) => a.id === id)?.name || "Free agent";
  const claim = async () => {
    if (!eligible || !agent || !release) return;
    await work(async () => {
      await personnelAction(club, season.id, {
        action: "claim",
        data: { candidateId: agent.id, slotId: release.id },
      });
      setConfirm(false);
    }, "Waiver claim filed.");
  };
  return (
    <div className="cs-editor-grid">
      <div>
        <h3>
          Waiver wire <small>{data.allowance} signing available</small>
        </h3>
        <p>
          {open
            ? "Claims settle after this week’s last game. The lower-ranked team has priority."
            : season.status === "enrollment"
              ? "Claims open in Week 1."
              : "Waivers are closed for the season."}
        </p>
        {agent && (
          <>
            <label className="cs-field">
              <span>Candidate</span>
              <select
                value={agent.id}
                onChange={(e) => {
                  setCandidate(e.target.value);
                  setSlot("");
                  setConfirm(false);
                }}
              >
                {data.freeAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.position} · {a.name}
                    {a.available ? "" : " · signed"}
                  </option>
                ))}
              </select>
            </label>
            <label className="cs-field">
              <span>Player to release on a successful claim</span>
              <select
                value={release?.id || ""}
                disabled={!teammates.length}
                onChange={(e) => {
                  setSlot(e.target.value);
                  setConfirm(false);
                }}
              >
                {teammates.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.number} {p.name} · depth {p.depth}
                  </option>
                ))}
              </select>
            </label>
            <table className="cs-compare">
              <caption>Player comparison</caption>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Candidate</th>
                  <th>Current</th>
                </tr>
              </thead>
              <tbody>
                {ratingKeys.map((k) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td>{agent.ratings[k]}</td>
                    <td>{release?.ratings[k] ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {duplicateName && <p role="status">Another player on your roster already uses the name {agent.name}.</p>}
            {eligible && confirm ? (
              <div className="cs-rule">
                <p>
                  Sign {agent.name} in place of {release.name} if awarded? The incoming player takes the same
                  jersey and depth slot.
                </p>
                <div className="cs-actions">
                  <button onClick={() => void claim()}>Confirm claim</button>
                  <button onClick={() => setConfirm(false)}>Keep reviewing</button>
                </div>
              </div>
            ) : (
              <button
                disabled={!eligible || (pending?.candidateId === agent.id && pending?.slotId === release?.id)}
                onClick={() => setConfirm(true)}
              >
                {pending ? "Change pending claim" : "Claim player"}
              </button>
            )}
          </>
        )}
      </div>
      <div>
        <h3>Transactions</h3>
        {data.claims.length ? (
          <ul className="cs-list">
            {data.claims.map((c) => (
              <li key={c.week}>
                <span>
                  Week {c.week} · {names(c.candidateId)}
                  <small> · {c.status === "ineligible" ? "Name already on roster" : c.status}</small>
                </span>
                {open && c.week === season.week && c.status === "pending" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void work(
                        () =>
                          personnelAction(club, season.id, {
                            action: "withdraw",
                            data: { candidateId: c.candidateId },
                          }),
                        "Claim withdrawn.",
                      )
                    }
                  >
                    Withdraw
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No waiver claims on file.</p>
        )}
      </div>
    </div>
  );
}
export function PersonnelDesk(props: Props) {
  const { club, member, state, onNotice } = props;
  const [view, setView] = useState<"Club templates" | "Waivers" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const season = state.season;
  const query = useQuery({
    queryKey: ["call-sheet", club, member, "personnel", season?.id, season?.week],
    queryFn: ({ signal }) => loadPersonnel(club, season!.id, signal),
    enabled: !!season && !!view,
    retry: 1,
    staleTime: 20000,
  });
  if (!season) return null;
  const work: Work = async (fn, success) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await query.refetch();
      onNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That action did not complete. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="cs-desk cs-personnel" aria-label="Football operations">
      <div className="cs-desk-head">
        <h2>Football operations</h2>
        <div className="cs-actions">
          {(["Club templates", "Waivers"] as const).map((v) => (
            <button
              key={v}
              aria-expanded={view === v}
              onClick={() => {
                setView(view === v ? null : v);
                setError("");
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {view && (
        <>
          {query.isError && (
            <p role="alert">
              {query.error.message} <button onClick={() => void query.refetch()}>Retry</button>
            </p>
          )}
          {query.isLoading && <p role="status">Opening {view.toLowerCase()}…</p>}
          {query.data && (
            <>
              {view === "Club templates" ? (
                <Templates {...props} data={query.data} busy={busy} work={work} />
              ) : (
                <Waivers {...props} data={query.data} busy={busy} work={work} />
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
export default PersonnelDesk;
