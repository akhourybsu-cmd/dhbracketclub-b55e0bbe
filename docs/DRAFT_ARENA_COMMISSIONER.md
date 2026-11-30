# Draft Arena commissioner workspace

Open **Draft Arena → Commissioner**, or **More → Commissioner office** from a draft. Commissioner HQ identifies the officeholder and the selected season. The assigned club member can manage the season with their ordinary member account. An app administrator who belongs to the club can also open the office. Historical links check the assignment for that specific season.

## Share the club’s pick reminder

On **Overview**, choose **Generate reminder graphic**. The preview puts every open Classic, Lineup, and Live draft in the active club on a single Draft Arena graphic, including rooms outside the selected season. Each active turn names the picker and shows the round and pick number. Rooms awaiting their start, rooms finishing their final pick, paused clocks, and unresolved turns have separate labels. When a turn cannot be attributed to a visible club member, the graphic leaves it unassigned.

Choose **Save PNG** to download the graphic, or **Share image** on a device that can share image files. **Refresh snapshot** regenerates the preview with the latest picks and timestamp. Generating a graphic is read-only. To send someone an in-app notification, use the separate reminder action in the inbox or Participation.

The club-wide graphic belongs to the current office. Between seasons, the most recent season retains that responsibility until its successor starts.

## Commissioner guide

- **Inbox:** review open pick disputes, missing or incomplete saved reports, long-waiting turns, and playoff topic selections. Each item opens the relevant draft or review. A waiting turn is an indication to investigate; it does not automatically pass a player.
- **Points:** inspect each player's original placements, counted best-of results, dropped results, bonuses and penalties. Preview the effect before removing a draft or adding a points adjustment. Enter a reason before saving. Removing a draft from the season keeps the draft and original report intact.
- **Disputes:** compare the original pick, saved rating explanation and player's argument. An AI re-evaluation follows the existing independent-pick judging rules. A rejection or dismissal keeps the score; the commissioner's explanation is saved. AI availability and quotas still apply.
- **Planner:** save future topics, dates, scope instructions and reusable draft presets. Dates describe the plan; reminders are sent explicitly through the provided action. A sent reminder is a real in-app notification, with a saved delivery record. This is not an email or an automatic scheduled send.
- **Participation:** review recorded participation, completed drafts, picks and skipped turns. The board does not expose private draft desk notes or infer how long a player actively spent making a decision.
- **Playoffs** shows the next matchup, any report still needed and whose turn it is to choose a topic. **Advance Playoffs** checks the saved draft reports and opens the next eligible game. The topic picker can open the matchup directly. The commissioner can remind them when a topic is outstanding.
- **History:** see the actor, reason, timestamp, and saved before/after details of commissioner changes. Recent history is shown in the workspace; the persisted audit ledger remains available beyond the displayed window.
- **Season tools** houses season format, draft membership, and the commissioner appointment. To hand over the season, choose a current club member under **Season commissioner**, select **Review transfer**, then **Confirm transfer**. The transaction records the change in History. An app notification opens the new commissioner’s office when their draft notifications are enabled.

To fill a regular-season slot, open **Season tools → Season drafts**. Browse or search the club’s unassigned Classic and Lineup drafts, select **Add**, and confirm the addition. The saved season record and standings update together. Use **Review** beside an attached draft to see its standings impact or preview removal.

### Playoff fields

Season points seed up to five eligible members when the required regular-season drafts and their reports are complete.

| Qualifiers | Opening round | Bronze |
| --- | --- | --- |
| 2 | #1 and #2 enter the final | No bronze award |
| 3 | #2 plays #3 for the right to meet #1 in the final | Semifinal loser |
| 4 | #1 plays #4 and #2 plays #3 | Semifinal losers play one game |
| 5 | #4 plays #5. The winner meets #1, and #2 plays #3 | Semifinal losers play one game |

First place on the finished draft report wins each game. The final is best of three. The higher seed picks the topic for games one and three and the lower seed picks for game two. With four or five qualifiers, the bronze room stays open after the title is decided until both podium places are settled.

## Understanding points

Regular-season placement awards remain **10 / 7 / 5 / 3 / 2 / 1** for first through sixth and below. Only the configured best number of finishes count toward base season points. Wins, podiums, average finish (lower first), and average score resolve seed order after season points. Players may share a displayed points rank while their seed order differs.

A commissioner's bonus or penalty applies to season points through a separate adjustment ledger. It does not change a pick's judged score, its draft placement, or the club's overarching DH score. Revoking an adjustment retains its original record and saves the revocation reason. Rebuilding standings applies every active adjustment again, so adjustments cannot disappear during normal recalculation.

If a player has no remaining regular-season results after a draft is removed, their regular-season standing is removed. Their adjustment history stays saved and can apply again if an eligible result is added. Playoff seeds and elimination state remain fixed once the bracket is underway. Archived seasons keep their history and reject structural changes.

## Implementation and verification

`draft_commissioner_workspace` returns persisted plans, presets, adjustment history, recent audit records and reminder receipts after a server-side role check. Public draft, report and participation reads use the existing club and member visibility policies. Private draft desk data is never loaded.

`draft_commissioner_reminder_snapshot` returns all visible setup and in-progress rooms in a single server read. The caller must hold the current club’s commissioner assignment or eligible app-admin access. The snapshot follows snake order, counts saved Live skips, and checks the saved Lineup picker before naming the next player.

`draft_commissioner_mutate` serializes changes for a season, checks the actor and target club, validates payloads, and commits the change and audit entry in one transaction. Requests carry an idempotency UUID; replaying the same saved request returns its existing receipt. Versioned plan and preset edits reject stale writes. Reminder delivery checks the actual current turn/topic owner and enforces a cooldown.

`recalculate_draft_season_standings` replaces three independent client/edge calculations with one atomic calculation. It preserves standing IDs and locked bracket state. Original grading validation and standalone judging instructions remain unchanged. The report and dispute edge functions must be deployed together with the database migration and source update.

Browser checks use local fixture data and real production components. Database authorization and transaction tests run against an isolated PostgreSQL-compatible database. Production verification reads schema and function metadata; test actions do not change live members' results or send them notifications.
