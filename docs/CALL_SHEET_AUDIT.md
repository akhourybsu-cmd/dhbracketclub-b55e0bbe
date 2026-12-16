# Call Sheet Football · DH Pro 5 audit

The December 15 audit identified five outcome and balance issues and six problems with play design, ball placement, film or reporting. The original companion scripts were unavailable. The checks below reconstruct the described situations with generated squads. Comparisons with the report use separate samples.

## Outcome and balance checks

| Finding | Change and evidence |
| --- | --- |
| P0-1 · Victory formation and spikes | Check every needed knee against the clock, timeouts, down and distance to the offense's own goal. At the one with two seconds left the offense protects the ball. In 5,000 games none of 6,079 knees scored a safety and all 1,588 spikes left time. |
| P0-2 · Inbounds recovery | An offensive recovery by itself keeps time running. At 26–24 with five seconds left and no timeouts, the game now ends before the kick team can take the field. The snap records the restart reason. |
| P0-3 · Interference | First resolve release, direction, eligibility, catchability and contact time. The 2,400-game officiating sweep verified all 592 interference calls, including 211 accepted. No sack, scramble or discard received interference. |
| P0-4 · Timing and extensions | The Q4 and overtime false starts leave 1:20, 0:41 and 0:04 respectively. Tests cover timeout and runoff choices, the 30-second play clock, declined holds, quarter breaks and the preservation of an untimed down. |
| P0-5 · Extra protection | An extra blocker must be in position to help. Coverage reacts to the remaining routes and recent calls. Seven-protector Mesh won 173 of 400 games at even strength and 203 of 400 with varying strength and wind. The audit recorded 374 of 400 on v4. |

All 4,000 regular-season games and 1,000 postseason games reconciled with their event scorebooks across 857,950 events. There were 238 regular overtimes and 28 ties. All 47 playoff overtimes produced a winner. The separate officiating sweep includes 92 runoffs and 82 late declined holds.

## Coaching and film checks

| Finding | Change and evidence |
| --- | --- |
| P1-1 · Next spot | Retained inbounds plays preserve the inside spot or move to the appropriate hash. The film sample checked 9,278 spots and 1,777 incompletions in both directions. |
| P1-2 · Screen direction | The ruling and film use the same release and first touch. A backward drop inbounds stays live. The 6,104 tracked passes include 99 releases in the offense's own end zone. |
| P1-3 · Onside kicks | First legal touch determines elapsed time. A clean own recovery takes zero seconds. Regression tests also cover a muff and a short kick. |
| P1-4 · Design and progression | The protection editor previews lost reads and restores saved routes, motion and priority. Film identifies the executed concept. Across 2,000 matched pairs each, the QB alignment/drop, man path, carry depth, back motion and lane edits changed 279, 935, 86, 72 and 49 results respectively. |
| P1-5 · Special teams | The film probe verified 968 dynamic kicks, 832 placekicks, 22 onside plays, eight punt muffs and a defensive try return. Separate cases cover both orientations. |
| P1-6 · Credits and film | At recorded contact time, 8,537 tackles, 550 deflections and 1,558 assists matched the ball. A separate 100-game report probe reconciled 2,209 drives and 660 red-zone trips, separated 63 stops on downs from 222 takeaways and checked 4,086 clean target/coverage pairings. The scorebooks included 134 penalty first downs. Ordinary and key recap holds remain 3.5 and 5 seconds. |

The [two strategy samples](CALL_SHEET_STRATEGY.csv) each cover 40 conditions with 200 mirrored pairs per condition. Plans keep the runs and all defensive calls unless a defense is specified. Single-pass plans have no script, one passing concept and a zero base run rate. Situational overrides remain active. A fixed coverage is an experiment with one opponent, so the 70% review alert uses the mixed defense only. No single-pass condition crossed the threshold in both samples. The alert never adjusts the game result.

The diagram probe uses 96,000 third-and-five opportunities plus 48,000 each on early downs, short yardage and the goal line. Automatic first downs by penalty are separate from earned conversions. See [coaching effects](CALL_SHEET_COACHING_EFFECTS.md) for pressure and receiving tradeoffs and [league benchmarks](CALL_SHEET_FOOTBALL.md) for differences from the 2024 professional sample. The simulator continues to use the [club rules](CALL_SHEET_RULES.md).

## Repeat the checks

Use Node 22.18 or newer and the locked project dependencies. Each script uses a local simulation or disposable database.

```sh
npm test -- src/test/callSheet
node --import tsx scripts/audit-call-sheet-outcomes.mts
node --import tsx scripts/audit-call-sheet-film.mts
node --import tsx scripts/audit-call-sheet-reports.mts
node --import tsx scripts/audit-call-sheet-diagrams.mts > /tmp/diagrams.json
node --import tsx scripts/audit-call-sheet-strategy.mts > /tmp/standard.json
node --import tsx scripts/audit-call-sheet-strategy.mts --varied > /tmp/varied.json
node --import tsx scripts/audit-call-sheet-strategy.mts --compare /tmp/standard.json /tmp/varied.json > /tmp/strategy.csv
diff -u docs/CALL_SHEET_STRATEGY.csv /tmp/strategy.csv
node --import tsx scripts/balance-call-sheet.mts --check
node --import tsx scripts/calibrate-call-sheet.mts --check
node --import tsx scripts/test-call-sheet-player-ledger.mts
node --import tsx scripts/test-call-sheet-worker.mts --postseason
```

## Release boundary

Deploy the [compatible readers and worker](CALL_SHEET_WORKER.md#dh-pro-5-rollout) before activation. Protect the original version whenever either team has locked, a plan has frozen, a job exists or film has been written. Only new or eligible scheduled games take up the new rules. No historical scores or standings are recalculated.
