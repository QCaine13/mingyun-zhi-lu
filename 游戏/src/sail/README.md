# src/sail — sailing rules (phase S1, package ① logic half)

Pure, deterministic rules of a ship at sea between ports (design: `docs/6-design/sailing.md` §3.1, §3.4, §3.5, §3.7, §3.8 autopilot, §3.9 save).
No rendering, no UI. Node and browser importable: erasable TypeScript, no three.js, no DOM, no `Math.random`, no wall-clock time.
It takes a loaded `World` (`src/world`); it never loads files itself (tests and tools use `tools/world/load.ts`).

| file | what |
| --- | --- |
| `config.ts` | **the one table of numbers** (below), points-of-sail / wind-force / sail / ship registries |
| `voyage.ts` | `Voyage`: state, `step` / `tick`, commands, events, `snapshot` / `restore`, `view()` |
| `speed.ts` | wind the ship feels (floor + seeded swing), current drift, boat speed |
| `nav.ts` | what is water, the movement gate (sliding along the coast), line of sight |
| `autopilot.ts` | route planning over discovered water, steering and tacking |
| `discovery.ts` | discovered cells, 1°×1° blocks of 64 bits |
| `ports.ts` | approach / entry zones, river legs, departure placement |
| `calendar.ts` | integer minute clock, 365-day year, `WorldDate`, daylight |
| `variation.ts` | seeded stateless noise |

Acceptance: `npm run voyage:check` (`tools/voyage-check/`, part of `verify`), tests `tests/sail.test.ts`. The check fails only on structural criteria (arrival within 10 days, 0 aground, sailed ÷ router ≤ 2, July return slower than outward, ≤ 50 ms per simulated day, determinism) over seeds 1, 2, 3; durations are compared with the proposal's worked numbers as a notice (「符合提案 / 偏离提案 +x%」), never a failure.

## 手感调节（调手感先看这里，全部在 `config.ts`）

| 值 | 默认 | 改它会怎样 |
| --- | --- | --- |
| `realSecondsPerDay` | 12 | 海上一天的真实秒数；越大一切越慢、昼夜越从容（里斯本→休达去程约 33–36 秒） |
| `SHIP_KINDS[…].topSpeedKn` | 卡拉维尔 6 | 船的满速；所有航段时间按比例变化 |
| `turnRateDegPerHour` | 90 | 转舵快慢；也是逆风回程的最大杠杆：每次换舷约有一小时在顶风区里转 |
| `autopilot.tackHoldMinutes` | 120 | 自动航行一次换舷至少保持多久；越小换舷越频繁、越贴航线，但转向损失更多 |
| `wind.forceFloor` | 3 | 海上风力下限；冬天弱风时的快慢主要由它决定（去掉则 1 月慢一倍以上） |
| `currentFactor` | 0.3 | 洋流强度；1 = 按数据全额 |
| `discovery.radiusCells` | 2 | 船周围看清多远（格，1 格约 7.5 海里）；雾散开的范围 |
| `POINTS_OF_SAIL` | 见下表 | 各风角的速度比例；抢风一档决定逆风有多难 |

## Runtime contract (for the sailing screen)

```ts
import { Voyage } from '../sail/voyage.ts';

const v = Voyage.create(world, { seed, port: 'lisbon', date: { year: 1550, month: 3, day: 15, hour: 6 } });
v.leavePort();                                  // Lisbon: the Tagus pilot leg, then the sea
v.setCourse({ port: 'ceuta' });                 // autopilot, or refused: { ok: false, reason, label }
const events = v.step(dt, { helm, sail, river, timeScale }); // every frame
const view = v.view();                          // draw from this
v.enterPort();                                  // in an entry zone: dock (sea port) or start the river leg in
const save = v.snapshot();                      // JSON; Voyage.restore(world, save) continues exactly
v.onNewDay((e, voyage) => { /* supplies, wages, autosave… */ });
```

### Inputs

| input | meaning |
| --- | --- |
| `step(dtSeconds, input)` | real seconds since the last frame. Runs whole ticks of `tickMinutes` (15 game minutes = 0.125 s at ×1); the remainder waits. No cap: a long pause runs all its ticks |
| `input.helm` | −1..1 rudder; positive turns clockwise. ±1 turns `turnRateDegPerHour` (90°/game hour). **Any non-zero helm releases the autopilot** (event `autopilot: released, reason manual`) |
| `input.sail` | `'furled' \| 'half' \| 'full'`; takes effect at once. Pass it on a key press; the autopilot sets `full` on engage and `furled` on arrival |
| `input.river` | on a river leg: `'ahead'` (default) / `'stop'` / `'astern'`; ignored while the autopilot is engaged |
| `input.timeScale` | 0 pause, 1, 2, 4 (`timeScales`) |
| `tick(input)` | exactly one tick (checks, tests) |
| `leavePort()` | sea port: ship on the entry cell, bow towards the approach cell (or away from land when they coincide), sails furled. River / estuary port: river leg from the port to the sea; refused when a reach is below the ship's draft grade (`reason: 'draft'`) |
| `enterPort(id?)` | only inside the port's entry zone. Sea port → docked. River port → the pilot carries the ship from where it is to the mouth and up the river (2 kn), then docked |
| `setCourse({ port } \| { point: [lon, lat] })` | plans with `routeBetween`; refused when the destination cell is undiscovered (`undiscovered`, 「目的地尚未发现」), unreachable, below draft, or the ship is in port. Allowed during the departure river leg (planned from the mouth) |
| `clearCourse()`, `setClock(date)` | release the autopilot; set the clock (the port screen owns time in port: `step` does nothing while docked) |

### Output: `view()`

| field | meaning |
| --- | --- |
| `where` | `'port' \| 'river' \| 'sea'`; `port` = the port (in port, or the river leg's port) |
| `lon, lat, heading` | the ship's centre and bow (degrees clockwise from north) after the last tick |
| `display` | the same, interpolated between the last two ticks by the pending fraction: **draw this** (then `fineWaterPosition` it into fine water, §3.4) |
| `cell` | navigation cell at sea (`null` on rivers and in port) |
| `sail`, `speed` | sail setting; the speed breakdown for the current heading (`kn`, `pointOfSail`, `angleFactor`, `forceFactor`, `sailFactor`, `crewFactor`, `relativeWindDeg`) |
| `last` | values of the last tick: `speedKn` through the water, `groundSpeedKn`, `courseOverGroundDeg`, wind from / force, current east / north (kn, already ×0.3) |
| `wind` | `fromDeg`, `force`, zh `label` (`WIND_FORCE`), the raw `data` values, `floorApplied`, the `swing` |
| `date`, `daylight` | `{ year, month, day, hour, minuteOfHour, dayOfYear }`; `{ sunrise, sunset, dayLengthHours, sunElevationDeg, light 0..1, phase dawn/day/dusk/night }` at the ship's latitude, clock = local solar time |
| `area` | sea area `{ id, label }` (e.g. 直布罗陀海峡) |
| `autopilot` | `{ dest, routeCells, index, side }` or null |
| `river` | `{ port, direction 'out' \| 'in', alongNm, lengthNm }` or null |
| `aground`, `discoveredCells` | stopped by land this tick; size of the discovered set |

Also: `v.stats` (ticks, sea/river minutes and miles, slide / aground / stall minutes, tacks, gybes, replans), `v.ports` (`sighted` / `visited`), `v.log` (last 200 significant events), `v.discovery.has(cell)` / `.isKnown(lonLat)`, `v.where`, `v.clock`, `v.minute`.

### Events (returned by `step` / `tick`; command events come with the next step or `drainEvents()`)

| type | when |
| --- | --- |
| `newDay` | each midnight crossed (`date` = the new day). Also delivered to `onNewDay` listeners — the hook for supplies, crew, autosave |
| `departed` / `riverExit` | `leavePort`; the pilot hands over at the river mouth |
| `portSighted` | a port's town cell or entry cell became discovered |
| `portApproach` | entering a port's waters: within `approachRadiusCells` (3) of its approach **or** entry cell. Always before or in the same tick as `portEntry` (same tick: approach first) |
| `portEntry` | entering the entry zone (within `entryRadiusCells` = 1 of the entry cell, ≈ 7.5 nm): the "驶入××？" prompt. Leaving a port never fires its own zones |
| `arrived` | the autopilot reached its destination (port: its entry zone; point: within one cell). Sails furled, course cleared. The screen then calls `enterPort` |
| `docked` | in port (`firstVisit` for the 「初次到港」 card) |
| `area` | the sea area changed (e.g. into 直布罗陀海峡) |
| `aground` | land stopped the ship (start of an episode) |
| `tack` / `gybe` | the autopilot changed sides with the target within / beyond 90° of the wind |
| `autopilot` | `engaged`, `replanned` (off route > 3 cells or no progress for 12 h), `released` (manual helm, or replanning failed) |

### Deterministic

The state after a run depends only on the world data, the seed, the start state and the input of each tick. Frame size only decides how many ticks run in a call (tick boundaries use a 1e-6-tick tolerance so 1/60 s and 1/30 s frames agree); `pendingSeconds` may carry float noise below 1e-9 s and is display-only. The wind swing is a stateless hash of (seed, lattice point, day), so restoring never needs a generator state. `voyage:check` sails each leg twice and compares hashes.

## The rules

- **Scale and time** (§3.1): one navigation cell (1/8°) = one world unit; one game day at sea = 12 real seconds; fixed 15-minute ticks.
- **Movement** (§3.4): position is continuous lon/lat; each tick moves by (boat velocity + current) × 0.25 h, east miles divided by cos(lat). **The navigation grid is the only rule**: the ship's centre must be in a main-ocean sea cell without sea ice on the date; a move that changes both column and row checks the side cell it actually crosses, so it never cuts a land corner. Blocked: try the east-west half alone, then the north-south half alone, each at `slideFactor` (0.5) — sliding along the coast; both blocked: stop and back off 0.1 nm. Every sea position (sailing, sliding, drifting, river hand-over, departure, restore) passes this gate.
- **Aground** = land stopped the move, or let less than 10% of it through.
- **Rivers**: the ship follows the river network polyline at `riverPilotKn` (2 kn, wind ignored), only when every reach on the way is at least the ship's draft grade (caravel 2, carrack 3). Lisbon is an estuary port: departure follows the Tagus from the town (8.5 nm) to the mouth cell and hands over heading out of the last river segment (west); its approach and entry cell are the mouth cell.
- **Calendar** (§3.5): integer minutes on a 365-day year (the climate year has no leap day); `WorldDate` for the world layer; daylight from a declination fit and the sunrise equation.
- **Discovery** (§3.7): every cell within 2 cells is seen; land further by elevation (+1 hills … +4 alpine). A new game knows every cell within 60 nm of Lisbon (256 cells). Never shrinks.
- **Autopilot** (§3.8): `routeBetween` over the navigation grid. Undiscovered water within `unknownMarginCells` (2) of a discovered cell costs 50× (small gaps can be crossed); undiscovered water further out is closed with the router's `blocked` option, so a course through unknown seas is refused (「没有通往目的地的已知水路」). Steering: target = furthest route cell (≤ 6 ahead) in clear line of sight; candidate headings every 5° that keep 3 nm of open water ahead; **reaching** (the course itself is sailable): best speed made good on the course's side, the course itself when that would leave the 1-cell corridor; **beating** (course in the no-go zone): hold a tack at least 2 h and until it carries the ship out of the corridor, then tack. The ship turns with the same helm limit a player has, so a tack costs about an hour in irons.

### Speed: one table

`boat speed (kn) = top speed × points-of-sail factor × wind-force factor × sail factor × crew factor`, plus the current × 0.3 as a vector.

| angle between bow and wind's from-direction | caravel (lateen) | carrack (square) |
| --- | --- | --- |
| 0–40° 顶风 | 0 | 0 |
| 40–60° 抢风 | 0.45 | 0 |
| 60–80° 近横风 | 0.65 | 0.35 |
| 80–100° 横风 | 0.9 | 0.75 |
| 100–140° 斜顺风 | 1.0 | 1.0 |
| 140–180° 正顺风 | 0.8 | 0.95 |

Force factor by Beaufort 0…12: 0.1 0.35 0.6 0.8 1.0 1.0 0.95 0.85 0.7 0.6 0.5 0.4 0.3. Sail: furled 0, half 0.6, full 1. Crew: 1 (a column for the crew system). Top speed: caravel 6 kn, carrack 5 kn.
**Wind used**: the world's monthly wind at the ship; force raised to at least 3 at sea (not within 2° of the doldrums core); then a seeded daily swing of up to ±20° in direction and ±1 force (so force 2 is possible), smooth in space (5° lattice) and between days.

### Worked example: Lisbon → Ceuta (seed 1, caravel, autopilot, `voyage:check` output)

Router: 328.4 nm (8.5 Tagus + 319.9 sea). Sample rows every 12 h of the January and July runs (`6 × angle × force × sail × crew`):

| date, time | lon, lat | heading | wind: data → floor → swing | angle, point | speed kn | current kn (E, N) | over ground |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1-15 20:00 | −9.06, 38.00 | 160° | 18° F1 → F3 → +6° = 25° F3 | 135° broad reach | 6 × 1.0 × 0.8 × 1 × 1 = 4.80 | 0.02, −0.03 | 4.84 |
| 1-16 08:00 | −8.99, 37.16 | 205° | 16° F1 → F3 → +11° = 26° F3 | 178° running | 6 × 0.8 × 0.8 = 3.84 | 0.02, −0.01 | 3.84 |
| 1-16 20:00 | −8.33, 36.81 | 101° | 16° F1 → F3 → +12° = 28° F3 | 73° close reach | 6 × 0.65 × 0.8 = 3.12 | 0.05, 0.05 | 3.15 |
| 1-17 08:00 | −7.68, 36.81 | 79° | 20° F1 → F3 → +7° = 26° F3 | 52° close-hauled | 6 × 0.45 × 0.8 = 2.16 | 0.09, 0.03 | 2.25 |
| 1-17 20:00 | −6.71, 36.45 | 122° | 15° F1 → F3 → −2° = 13° F3 | 109° broad reach | 6 × 1.0 × 0.8 = 4.80 | 0.09, −0.03 | 4.90 |
| 7-15 20:00 | −9.26, 37.88 | 167° | 334° F4 → F4 → +1° = 335° F4 | 168° running | 6 × 0.8 × 1.0 = 4.80 | −0.02, −0.10 | 4.89 |
| 7-16 08:00 | −8.99, 36.98 | 133° | 330° F4 → F4 → +1° = 331° F4 | 162° running | 6 × 0.8 × 1.0 = 4.80 | −0.02, −0.08 | 4.84 |
| 7-16 20:00 | −7.69, 36.94 | 91° | 320° F3 → F3 → −2° = 318° F3 | 133° broad reach | 6 × 1.0 × 0.8 = 4.80 | 0.06, 0.01 | 4.86 |
| 7-17 20:00 | −6.07, 36.17 | 133° | 323° F2 → F3 → −4° = 319° F3 | 174° running | 6 × 0.8 × 0.8 = 3.84 | −0.12, 0.14 | 3.66 |

Legs (sea days = river exit → Ceuta's entry zone; real seconds at 12 s/day):

| leg | sea days | real s | with river legs | sailed / router sea nm | tacks |
| --- | --- | --- | --- | --- | --- |
| Lisbon → Ceuta, 15 Jan | 2.98 | 36 | 3.16 d, 38 s | 293.7 / 318.6 | 0 |
| Lisbon → Ceuta, 15 Jul | 2.74 | 33 | 2.92 d, 35 s | 299.9 / 318.6 | 0 |
| Ceuta → Lisbon, 15 Jan | 5.82 | 70 | 6.24 d, 75 s | 379.7 / 318.6 | 16 |
| Ceuta → Lisbon, 15 Jul | 7.52 | 90 | 7.93 d, 95 s | 454.2 / 318.6 | 26 |

The outward leg is mostly a broad reach / run before the northerlies; the way back beats into them (≈ 1.9 kn made good at best: 6 × 0.65 × cos 60°… and each tack spends about an hour turning through the wind).

## Config (`config.ts`, `SAIL_CONFIG`)

Reversible defaults taken while the owner is away are marked ◆.

| key | value | what |
| --- | --- | --- |
| `unitsPerCell` ◆ | 1 | world units per navigation cell |
| `realSecondsPerDay` ◆ | 12 | a game day at sea at ×1 |
| `tickMinutes` | 15 | internal tick (divides 1440) |
| `timeScales` | 0, 1, 2, 4 | speeds the screen offers |
| `ship` ◆ | caravel | starting ship (`SHIP_KINDS`: top speed, rig, draft grade, crew factor) |
| `turnRateDegPerHour` | 90 | helm ±1 |
| `wind.forceFloor` ◆ | 3 | minimum force at sea |
| `wind.doldrumsExemptDeg` | 2 | no floor this close to the doldrums core |
| `wind.swingDirectionDeg` / `swingForce` / `swingLatticeDeg` ◆ | 20 / 1 / 5 | daily swing, applied after the floor |
| `currentFactor` ◆ | 0.3 | currents scaled until Gibraltar is verified |
| `slideFactor`, `bounceNm`, `agroundFraction` | 0.5, 0.1, 0.1 | collision |
| `riverPilotKn` | 2 | river legs |
| `discovery.radiusCells`, `elevationBonusCells` | 2; 0 1 2 3 4 | sight |
| `discovery.start` ◆ | Lisbon, 60 nm | start-of-game knowledge |
| `ports.entryRadiusCells`, `approachRadiusCells` | 1, 3 | zones |
| `autopilot.unknownCostFactor` ◆ | 50 | cost of undiscovered cells near the known |
| `autopilot.unknownMarginCells` | 2 | undiscovered water further than this from the known is closed |
| `autopilot.lookaheadCells`, `headingStepDeg`, `landLookaheadNm` | 6, 5, 3 | steering |
| `autopilot.tackCorridorCells`, `tackHoldMinutes` | 1, 120 | tacking |
| `autopilot.replanOffRouteCells`, `stallHours`, `replanMinMinutes` | 3, 12, 60 | replanning |
| `start` | 1550-03-15 06:00 | new game |
| `twilightDeg`, `logLimit` | 6, 200 | daylight phases, log size |

Plus the registries `POINTS_OF_SAIL`, `WIND_FORCE_FACTOR`, `SAIL_SETTINGS`, `SHIP_KINDS`, `RIGS` (zh labels).

## Save (`snapshot()`), format 1

`{ format, seed, calendar: { year, minute }, pendingSeconds, where: { atSea: { lon, lat, heading, sail, mode, river, route } } | { inPort }, ship: { kind, crewFactor, stores: null }, discovered: { all?, tiles: { "<west lon>,<south lat>": "<16 hex>" } }, ports: { id: 'sighted' | 'visited' }, zones, area, aground, prev, last, stats, log }`.
`calendar.minute` counts from 1 January 00:00 (the proposal's `day: 74.35` is `minute / 1440`). Hex tiles: bit `row × 8 + column` of the 1° block, row 0 north. `restore` runs `MIGRATIONS` up to the current format and refuses a ship placed on land.

## Hooks left for later systems (proposal §5)

| system | hook |
| --- | --- |
| supplies, crew wages, sickness, logbook | `onNewDay` (and `newDay` events); `ship.stores` reserved |
| crew | `ship.crewFactor` multiplies speed (the crew column) |
| storms, fog | `WIND_FORCE_FACTOR` above 6; `revealAround(cell, radiusScale)` scales sight |
| fleets, other ships | the `ship` record becomes `ships[]`; the flagship drives the voyage |
| trade | `docked` event |

## Known limits

- The autopilot plans sea legs only; river legs are the pilot's. It does not avoid other ships or weather.
- Planning times (Lisbon start): with start knowledge every far destination is refused in < 5 ms; over a sailed corridor (route cells + sight) Calicut 13.5 ms, Nagasaki 13.1 ms; with everything known (check mode) 136 / 253 ms. Replans are throttled to one per game hour.
- Ceuta's registry approach cell lies east of its entry (Mediterranean side), so a ship from the Atlantic never passes it; the approach zone is therefore a 3-cell ring around the approach **and** the entry cell. A registry matter for the world layer.
- Leeway is not modelled; current drift is.
