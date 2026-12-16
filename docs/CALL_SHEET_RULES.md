# DH Pro fixture rules

An official fixture freezes the two teams, their eligible rosters and call sheets, a seed, the rules version and the postseason flag. Only a leased server worker can commit a league result.

## Clock and possession

- Four 15-minute periods. At the first and third breaks the teams switch ends and retain the live series. The other opening-toss team receives to start the second half. Each team has three timeouts per regulation half.

- Regular-season overtime lasts at most ten minutes, with two timeouts per side. Each team has an opportunity to possess, subject to the clock and a decisive defensive score. Returning the opening overtime kickoff for a touchdown still gives the other team its opportunity. Once both opportunities end, a scoring advantage ends the game.

- Postseason overtime uses 15-minute periods. An unfinished possession carries across the first overtime interval. At an overtime half, the half-opening possession switches and three timeouts are restored. A new overtime toss occurs after four overtime periods. A playoff game continues until it has a winner.

- Kickoffs use the 35, safety kicks the 20. A ball sent directly through the end zone is a 35-yard touchback. A landing-zone kick that subsequently reaches the end zone can produce a 20-yard touchback. Punts retain a 20-yard touchback. A missed field goal beyond the 20 transfers possession at the kick spot, including the seven-yard hold. The receiving floor is its 20. The CPU declares an onside kick when trailing late.

- Touchdowns, safeties, field goals and tries are separate official scoring events. The placekick try uses the 15 and a two-point try uses the 2. A defense can return a failed try for two. Try/end-of-game decisions use the actual score. A leading offense can kneel and a trailing offense can preserve time with a spike or timeout.

- Downs, line to gain and yard line are stored independently. The recorder keeps both offense-relative spots and fixed field geometry. A late out-of-bounds play stops the clock until the next snap. The clock restarts on the ready outside the final two minutes of the first half and final five minutes of the second half. A running clock can reach the warning or the end of a period before the play caller gets another snap.

## How a call becomes a play

The unit that owns a rule can use its own score margin. The defense sees the offensive formation and observed scrambles. An opening-script or rule match and its name go into the coach's private trace. Public film identifies the executed concept and records the actors, ball, result and credits.

Version 1 uses integer roster grades and distinct seeded draws for each event and phase. In the protection contest, one extra rusher moves pressure arrival 0.36 seconds earlier and an extra protector moves it 0.40 seconds later, before line strength, practice, familiarity and the timing draw. Arrival is bounded to 1.1–5.1 seconds. Routes compete on separation, read order, path depth and whether the pocket will last. A sixth protector removes a receiving assignment. A spy can close an escape lane and open short coverage. The quarterback's response to pressure has exclusive sack, scramble, throwaway and targeted-pass branches.

A heavy I dresses a second back. Under center uses a second tight end, and spread uses a fourth wideout. Nickel and dime dress five and six defensive backs. A goal-line front dresses a fifth defensive lineman. A player marked unavailable stays off the field, with an emergency-position order when the healthy depth chart is exhausted. Punt and kick returns use a separate receiving unit.

A run contests the directional blocker against the front. A pull, fit assignments, practice, familiar looks and workload affect penetration. First contact, an explosive escape and pursuit determine the gain. The kick model uses distance, power/accuracy, wind, directional coverage, hang time and return policy. Film interpolates the necessary routes from the official decision. Skipping film generation leaves the competitive result and scorebook intact.

## Competitive fixtures under version 3

The crew compares the outcome of accepting a live-ball foul with the outcome of declining it. It adjudicates both from the offended team's side and keeps only the chosen ruling and its official credits. A clinched game, the score and possession take priority. When those are equal, the next down, distance, field position, timeouts and late running clock decide. A touchdown can stand on a two-yard run. Defensive holding can wipe out a deep interception.

The feature back carries on ordinary downs. The designated third-down back takes the deep-back slot on third down, and Heavy I adds the assigned fullback. Special teams dress the assigned returner for punts and kicks, the gunner on coverage and the holder for placekicks. The engine selects healthy, eligible players by their package role, then by positional depth. Each player can occupy one slot per snap. The same selection supplies the competitive ratings, film actors and official player credits. Earlier fixtures keep the version frozen in their input.

## Competitive fixtures under version 4

On an overtime answering possession, a team facing defeat on a change of possession attempts a conversion or a field goal that can tie or win. A mandatory untimed try at the end of regulation can be a quarterback kneel to protect a one- or two-point lead. The play is a scoreless try in the scorebook.

The quarterback reads the receiver's drawn stem and break. A curl takes time to reach its turnaround. An early ball can meet the receiver before that break. The runner’s starting split and the designed lane determine the exchange and first contact. When a carrier reaches a sideline, the official event records the exit side and spot for the ball, carrier, next hash and camera.

Switching the coverage shell updates the affected responsibilities. Coaches can pin an individual duty or restore the shell's assignment. A drawn stunt contests the blockers along its path. The film shows the same matchup that determined pressure.

The private weekly report counts rule opportunities and calls from the engine's decision after huddle runoff. The coach can see the call, reason and decision-time clock in film. Spectators receive the public concepts.

## Competitive fixtures under version 5

- **Closing a game.** Before kneeling, the offense projects downs, field position, the play clock and defensive timeouts. If victory formation would reach its own goal line, it calls a secure inside carry. An immediate spike requires an under-center snap and time for another down. A hurried snap takes at least six seconds on a running clock. A kicking substitution takes twelve. A stopped clock permits a personnel change.
- **Restarts.** Each ruling records the reason, setup time, applicable 40-, 25- or 30-second play clock and any timeout or runoff. An ordinary inbounds offensive recovery keeps the clock running. Boundary, possession, injury and foul rulings can stop it. A qualifying time-saving foul after the warning allows a timeout or a ten-second runoff with a restart on the ready. Offsetting live fouls at the first and third breaks carry the replay forward. A pre-snap foul does not consume a granted untimed down.
- **Throws.** The passer’s drop and the receiver’s route determine release and first touch. A catchable forward pass to an eligible receiver must be in flight for interference more than a yard downfield. Earlier contact can draw holding. A backward toss is live when dropped inbounds. Contact interrupting forward arm motion can explain a forward pass redirected backward. Live offside allows the offense to keep a better result. Grounding and the spot of offensive holding can change the down, field position or score.
- **Field position.** On a miss the previous lateral spot remains. On a retained inbounds play the ball stays between the hashes or moves in to the nearer hash. The next snap and film share the dead spot. The rules restrict advances by a teammate recovering a fumble on fourth down or late in a half.
- **Kicks.** Onside plays identify the first touch, recovery, distance and live seconds. A kicking-team recovery without prior legal touch uses no time. An untouched short recovery awards the receiving team possession. Ordinary kickoffs use the dynamic setup. A muffed punt can return possession to the kicking team.
- **Play design.** Keeping a back or tight end in removes a read. Releasing him restores his route, motion and read priority. Rush paths determine which extra blockers can help. Spare coverage can bracket a receiver or carry a deep route. Repeated calls help defenders anticipate the next route. The quarterback’s drop, back motion, carry depth and defender paths affect timing and leverage. Pursuit and distance govern breakaways.

These changes apply by fixture version. The CPU still chooses when to declare an onside kick. Whole-yard enforcement, a limited set of fouls and automated decisions remain league conventions. See the [audit checks](CALL_SHEET_AUDIT.md) for the scenarios covered.

## Credits and scope

A stat is tied to the snap that generated it. Team passing yards count the QB's yardage once. Receiver yards and YAC have separate entries. Sack yards lost are positive in the sack column and subtracted for net passing. An interception return counts separately from offensive yards. A completed pass followed by a receiver fumble retains its catch, passing yards and YAC. A player's snap count represents an appearance on a counted play, including special teams.

Supported fouls include false start, delay, offside, neutral-zone infraction, offensive holding, defensive holding and defensive pass interference. The adjudicator applies half-distance enforcement where applicable, first downs, interference at the foul spot, offsetting/declined rulings, late runoff and untimed defensive-foul downs. Exact officiating marks use whole yards. The CPU handles the toss and kick administration. Player role and depth provide substitutions. Video challenges and additional foul families remain outside the first rules profile. Temporary in-game injury is tracked in counted scrimmage snaps. All game-time decisions are independent of whether a member is watching.

The reference rules are published by NFL Football Operations. [2026 NFL Rulebook](https://operations.nfl.com/rules-officiating/2026-nfl-rulebook/)

## Official drive credits

From DH Pro 5, a red-zone trip starts with the first counted snap of a possession at the opponent’s 20 or closer. A field goal or interception there counts. A long touchdown from outside the 20, a try and a nullified snap do not start a trip. Leaving and returning during that drive still counts once. Weekly reports use the game’s official trip credits, including the original credits on older film. The red-zone film filter shows counted snaps that started in the zone.

A defensive penalty that awards a new series adds one team first down and one entry in the “First downs by penalty” breakdown. It awards no individual first down or third- or fourth-down conversion on the nullified play. Takeaways are interceptions and lost fumbles. The film room lists changes on downs separately, even when the offense recovered a fumble short of the line to gain.

When the receiving team muffs a punt and the kicking team recovers, the receiving team gets the giveaway. A legal advance after an offensive fumble counts toward team net yards. Its recovery yards belong to the player who advanced the ball.
