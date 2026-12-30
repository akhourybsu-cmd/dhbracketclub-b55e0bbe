# Vacancy — Six Fronts

## Enter the yard

Open Vacancy with a room key, choose **Colony → Explore → Six Fronts · Claim the yard**, read the cost of a breach and choose **Start the shared settlement**. Any ready club survivor can do this once for that colony. Existing clubs begin with the yard closed. Their saves need no reset. After activation, the title screen offers a shortcut. Colony, Town, the game menu, the assignment board and the Journal continue to use the same save.

Tap the ground, a person or a building. On a keyboard use the arrows or WASD and E. The bottom tabs also reach the interactions. **Motel** returns to the existing game. The club sees saved last stops, assignments and guard posts. Intermediate walking animation runs on the local device. The sky, windows and yard lights follow the club clock. The camera starts close to your survivor. Drag to look around, use **Fit** to see all the routes, then **Follow** to return to your survivor. The Crew and Build lists use the same portraits and structures as the map.

The active invasion or relocation stays in sight when the directory is closed. In the yard, **Back** returns to the last open list and **Close** goes straight to the map. Use **Stores** to gather supplies, share provisions or check storage. Scout and salvage previews show what fits right now. The settlement journal keeps the actual load.

## Follow the broadcast

Use **Locate** to find the gold sign on the map. Dragging and locating only move your camera. Tap the sign to walk there, or use the objective beside the compass to take the road or check a destination. Scout one site in each territory for a clue. A second scout in the same territory maps a route without awarding another clue. The six marks track the colony’s shared evidence.

A shortage or an invasion takes priority over scouting. During an attack the tracker identifies the threatened post, your assignment if you have one, and the strength needed to hold the wave. Review **Defense** before committing. Once a staffed defense has all six clues, it gets two extra points of strength per wave.

## Run a shift

- Keep Ruth planting. Start with one farm, Cal cutting wood, two occupied beds and four empty plots. Each resident eats one food at club midnight after production. A second consecutive missed supper can cost one resident. The last resident stays. Crew shows duties and availability. Recruiting a motel guest takes them out of the guest register.
- Food, timber, steel and cells belong to the yard. Supplies pay the existing motel bill. Donate a crate, pack three food into two supplies, gather one load for one energy, or send a caravan. Cooks and expected deliveries appear in the midnight forecast. Storehouse upgrades raise the cap per material. Voluntary loads must fit. Automatic deliveries and salvage stop at capacity.
- Check **Crew** before changing a resident’s job. Each option shows the change in production or defense and warns if tonight’s food shortage would grow. Production is shown before storage limits. Use **Build** and **Caravan** to see the missing quantities for projects and orders.
- Choose a farm, generator, sawmill or blockhouse for a plot. Plot choices last until relocation. Each building or post upgrade spends a full energy bar and the listed materials. The bunkhouse, garage, storehouse and radio expand separately. Four neighbors each accept one shipment a day. The cart, truck and convoy take three, two and one hours.
- Bob’s depot takes 4, 7 and 10 combined personal scrap or free shared supplies for the fence, shutters and gatehouse. Each opens at a refill. Ordinary gate watches keep the perimeter they started with. Each installed upgrade also adds one point to staffed invasion waves.
- Crew shows personal service since activation and the last seven days, plus a settlement contribution board. A level point adds a visible rank or energy segment, equal to one quarter of a motel skill or energy unit. The existing half-day camp practice limit and level refill apply.
- Scout two locations in each of six territories. Radio leads, scouting and county work reveal routes. The outer road at Yard 17 is separate from the North Road raid inside. Story keeps the six clues and ending after older journal entries roll off. Completing the investigation adds two points per staffed wave.

## Hold the gate

Each territory has its own relationship from −3 to +3. At −2, taking another load needs an explicit risk confirmation. A regular gate watch and a new invasion cannot start on top of one another. The first wave lands six hours after confirmation. The next two follow at ten-minute intervals. The game clock settles missed waves in order on the next sync.

A player can staff one post, change posts or withdraw. No energy is required. The post saves the survivor’s rank at signup. Refresh the station after training. A defender cannot simultaneously join an ordinary assignment or raid. The strongest rank at each post counts, plus two for each helper, two per post upgrade and four at the targeted post. Guards and a blockhouse help. Bracing costs two timber and one steel for four points for one wave. At least one player must be present on the roster. Defense compares crew strength with the required defense for each wave before signup. Finished waves display their actual result. Taking a post saves a spot in the yard, even if you last walked on the county road.

Hold twice to keep the motel. After the last wave, a win awards supplies, materials and a faction trophy. The latest trophy hangs on the south gate. Story shows who stood watch and which keepsakes the club has collected. A second breach immediately forces evacuation and clears the stockpile. Use the existing shelter assignment to resettle. Personal progression, gear, discovered locations, clues and trophies carry over. New buildings, routes from the new camp and relationships start fresh. The opening and invasion confirmations describe the shared risk.

## Persistence and DH Score

The only club save is the existing Vacancy colony. The server validates each order against membership, room key, settlement, order revision, refill period, costs and availability. Existing request receipts and compare-and-swap writes protect retries and simultaneous orders. The browser renders the club clock. It cannot order a clock jump or choose a different player. The offline test clock and sample members live only in tests. Static browser rules and the Edge copies must match byte for byte.

The existing Stock the Motel and Learn by Doing families cover confirmed donations and level-point spending. Avatar updates are separate from gameplay decisions in the private report. The aggregate report exposes no names or map coordinates. See [DH Score](DH_FEATS.md).

## Verification

Run these commands from the repository root with the project dependencies and Playwright browsers installed.

```sh
node tests/vacancy-fronts.test.mjs
node tests/vacancy-field-map.test.mjs
node tests/vacancy-wayfinding.test.mjs
node --import tsx scripts/check-vacancy-wayfinding.mjs
node --import tsx scripts/check-vacancy-menus.mjs
node --import tsx scripts/check-vacancy-menus.mjs webkit
node --test --test-concurrency=4 tests/vacancy-*.test.mjs
deno test --no-lock supabase/functions/vacancy-state/handler_test.ts
node scripts/test-vacancy-observations-db.mjs
node --import tsx scripts/check-vacancy-fronts.mjs
node --import tsx scripts/check-vacancy-fronts.mjs webkit
node --import tsx scripts/check-vacancy-homes.mjs
npm run test:unit -- src/test/vacancyPage.test.tsx src/test/vacancyBridge.test.ts src/test/dhScoreCoverage.test.ts
npm run check:score
npm run typecheck
npm run build
```

The seven defense setups each play six factions. With the test crew, empty posts, an unstaffed blockhouse and a lone archer each hold zero. An archer with a blockhouse and a pair covering two posts each hold four. Three or four occupied posts hold all six. These are deterministic scenarios with specific stats and base levels. The browser harness uses the shipped client and handler with isolated identities and in-memory storage. It never signs in to a real club.

## Release after approval

1. Check the linked Supabase project and pending migrations with `supabase migration list` and `supabase db push --dry-run`. The existing Vacancy and DH Feats migrations must already be present. Apply `supabase/migrations/20261230090000_vacancy_fronts_dh_score.sql` through the normal migration pipeline. It extends receipt classification and the crate description. No colony rows are rewritten.
2. Deploy `supabase functions deploy vacancy-state` using the repository configuration. Check that OPTIONS returns `X-Vacancy-Six-Fronts: 1`. Verify ordinary authenticated load and rejection outside the club.
3. Publish the matching DH Club build and Vacancy static files together. Verify with two authorized members of a disposable club. Check reload, a conflicting order, the donation receipt, a staffed wave and the score refresh. Only activate a real colony when the club intends to play. Keep the updated settlement handler in place for active saves during any frontend rollback.
