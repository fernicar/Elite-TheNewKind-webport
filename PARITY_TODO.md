# Elite: The New Kind — Gameplay Parity & Development ToDo

Generated from programmatic source comparison (`npm run parity` / `npm run test:parity`) between the web TypeScript port and the original C codebase (`newkind-master.zip`).

---

## 1. Original `newkind-master.zip` Bugs & Unfinished Mechanics (Already Fixed Here)

| Source Function | Original C Behavior / Bug | Web Port Resolution |
|---|---|---|
| `swat.c:launch_enemy` + `add_new_ship` | Inherited station roll (`rotz = -127`) skips damping in `move_univ_object`; C truncated `-127 -> -126` via `ns->rotz /= 2; ns->rotz *= 2;`, which had not been ported. `initial_flags[]` (`FLG_SLOW` on Shuttles/Transporters) was also omitted, making launched ships spin endlessly and turn too abruptly. | Ported `INITIAL_FLAGS` and `newShip.rotz = Math.trunc(newShip.rotz / 2) * 2` in `web/utils/swat.ts`. |
| `swat.c:tactics` (Station Launches & Planet Arrival) | 1. Original `swat.c:658-674` had a C brace bug where friendly stations spawned Vipers up to 4 instead of calling `launch_shuttle()`.<br>2. Original `tactics` had no planet-arrival completion for `FLG_FLY_TO_PLANET`, causing shuttles/transporters/escape pods to fly straight through or crash into the planet surface indefinitely. | Friendly stations call `launch_shuttle()` cleanly; `tactics()` sets `FLG_REMOVE` (without `FLG_DEAD`, so zero bounty is granted) once ships on `FLG_FLY_TO_PLANET` reach `PLANET_LANDING_RADIUS (25500)`. |
| `space.c:update_cabin_temp` & Fuel Scoops | Original C passively refilled 1 unit of fuel near stars when `cabin_temp >= 224` with minimal guidance, and physical scooping only triggered on hull contact. | Implemented passive solar fuel skimming at `cabinTemp >= 224` AND an educational `[SCOP]` button in Landing mode guiding players step-by-step (Device -> Star/Lock -> Cargo/Fuel capacity -> Distance -> Belly Alignment). |
| `swat.c:make_angry` | Laser/missile hits previously set only `FLG_ANGRY` without applying evasive thrust/pitch (`rotx = 4; acceleration = 2`) or checking `FLG_INACTIVE`. | Ported `make_angry()` faithfully in `web/utils/swat.ts` and wired `legalStatus >= 64` police Viper aggro in `tactics()`. |

---

## 2. Original `newkind-master.zip` Incomplete / Unfinished Mechanics (Design ToDo)

These mechanics were left partial, stubbed, or commented out even in `newkind-master.zip` itself, giving clear candidates to flesh out:

1. **Shuttle / Trader Return Flights (`FLG_FLY_TO_STATION`)**
   - `swat.c:tactics` checks `(flags & FLG_FLY_TO_STATION)`, and `pilot.c` knows how to approach and dock at a station, yet traders/shuttles rarely despawn cleanly on docking and `create_trader` / planet shuttles do not spawn inbound return flights from planet -> station.
   - *Next step:* Spawn periodic planet-to-station `SHUTTLE` / `TRANSPORTER` / `COBRA3` traders with `FLG_FLY_TO_STATION`, remove them cleanly on docking slot entry, and award ambient radio chatter in Landing mode.
2. **Cloaking Device & Cougar Encounter (`swat.c:create_cougar`)**
   - Original `swat.c:1079` left Cougar cloaking activation partially commented out (`FLG_CLOAKED`), and `SHIP_DATA` has no functional Cloaking Device pickup/use flow.
   - *Next step:* Implement `create_cougar()` rare intercept, flicker/stealthed scanner & wireframe rendering for `FLG_CLOAKED`, and lootable Cloaking Device equipment toggle.
3. **Contraband Scans & Customs Penalties (`trade.c:carrying_contraband`)**
   - Original C checks `carrying_contraband()` (`SLAVES`, `NARCOTICS`, `FIREARMS`) on launch to bump `legalStatus`, without customs warnings or confiscations.
   - *Next step:* Wire `carrying_contraband()` into `launch()` + add `check_for_cops()` Viper interception patrols scaled by `legalStatus` and system government type.
4. **Planetary Surface / Atmosphere Interaction (`space.c:update_altitude`)**
   - Original C treats planet proximity strictly as a binary crash at `altitude == 0`.
   - *Next step:* Replace instant fatal impact in Landing mode or equip atmospheric shielding / orbital skim alerts (`ALTITUDE LOW`) cleanly before `0`.

---

## 3. Remaining Original-C Parity Gaps (Tracked by `npm run parity`)

Run `npm run parity` for live counts and file/symbol verification. Key open items:

- **Encounters & AI (`swat.c`)**:
  - `check_for_cops`: Spawn hostile Vipers when launching or cruising as Offender/Fugitive (`legalStatus > 0`), scaled by system government danger.
  - `check_for_others` / `create_lone_hunter` / `check_for_asteroids`: System-government-weighted pirate packs, lone bounty hunters, and ambient asteroid/hermit fields.
  - `create_thargoid` & Thargoid swarms (`enter_witchspace`): Random/forced Witchspace misjump event with 1–4 Thargoids launching Tharglets (`FLG_HAS_ECM` NPC missile defense too).
- **Missions & Rank (`missions.c`, `swat.c:explode_object`)**:
  - `mission_planet_desc`: Dynamic mission rumor text overrides on `PlanetDataView` during the Constrictor & Thargoid missions.
  - Advance `commander.mission = 2` upon destroying the Constrictor, and display `"RIGHT ON COMMANDER!"` rank milestone messages every 256 kill points.
- **Travel & Polish (`space.c`, `alg_main.c`)**:
  - Halve `legalStatus` on normal hyperspace jumps (`legalStatus >>= 1`) and clear `legalStatus = 0` on Galactic Hyperspace (`enter_next_galaxy`).
  - Commander rename flow (`set_commander_name`) and animated escape-pod / insurance cutscene (`run_escape_sequence`).
  - Optional authentic 15-tick hyperspace countdown mode (`countdown_hyperspace`) vs instant jump.
