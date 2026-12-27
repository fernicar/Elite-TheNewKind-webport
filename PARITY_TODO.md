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
| `trade.c:carrying_contraband` + `swat.c:check_for_cops` | Original 6502/C Elite used bitwise `|=` (`legal_status \|= contraband`, `offense \|= legal_status`), causing bit-overlap dead zones, and `swat.c:1124` used `flags = FLG_ANGRY` which clobbered `FLG_BOLD \| FLG_POLICE` on deep-space Vipers. | Implemented saturated `0..255` addition in `apply_contraband_penalty()` & `check_for_cops()`, preserved `FLG_BOLD \| FLG_POLICE \| FLG_ANGRY` on spawned Vipers, added red/blue police strobes, and wired `+64` legal penalty (`0 Cr` bounty) on Viper kills. |
| `swat.c:check_for_others` + `create_lone_hunter` | Original `swat.c:1173` spawned all 1–4 pack pirates at identical `(x, y, z)` coordinates causing immediate mid-air collisions, clobbered `INITIAL_FLAGS` via `flags = FLG_ANGRY`, and left `in_battle` permanently locked after the first fight until pressing `J` or docking. | Added `PIRATE_PACK_SPREAD (320)` staggered formation offsets, preserved `INITIAL_FLAGS` via `\|= FLG_ANGRY`, replaced sticky `in_battle` with live `has_active_hostiles()`, and ported `check_for_asteroids()` + Orarra Constrictor ambush. |
| `space.c:enter_witchspace` + `swat.c:create_thargoid` | Original `enter_witchspace` deducted hyperspace fuel before a random misjump (potentially stranding players at `0.0 LY` with no Sun), and `swat.c:1032` overwrote `INITIAL_FLAGS[THARGOID]` (`FLG_BOLD`) with `flags = FLG_ANGRY \| FLG_HAS_ECM`. | Ported full pitch-up (`climb >= 8`) & random (`> 253`) Witchspace misjumps with `b ^ 31` sector shift, 1–4 Thargoids (`240 HP`, `6` drones, `18` laser, `50.0 Cr`), NPC `FLG_HAS_ECM` jamming, Alien Items (`16`) scooping from disarmed Thargons, cockpit locks (`F8`/`J`/`ESCP`/Compass), pause warning modal, and an emergency fuel floor reaching the nearest star. |
| `missions.c` + `swat.c:explode_object` & `check_target` | Original `mission_planet_desc` overrode F7 planet text only while docked, `thargoid_mission_debrief` shared the generic `ENERGY_UNIT` flag (`energy_unit = 2` had no downgrade guard in Equip Ship), and C incremented score identically for every object including cargo canisters. | Ported Mission 1 rumors with no-spoiler unlock tracking + `[NAVAL INTEL]` shortcut in F5/F6, `MissionShipPreview` on Mission 1 brief, Constrictor `mission = 2` advancement + Military Laser shields (`0` dmg non-Military + warning, `1/4` dmg Military), `NAVAL_ENERGY_UNIT` (`+3`/8t regen + Equip downgrade lock), 9-tier `COMBAT_RATINGS` + 256-pt `"RIGHT ON COMMANDER!"` alerts, and configurable F11 kill points (`Combat` `+1`, `Debris` `0`, optional 3D `+N` popup). |
| `swat.c:create_cougar` + `space.c:update_scanner` / Energy Bomb | Original `swat.c:1009` commented out `FLG_CLOAKED` and used `flags = FLG_HAS_ECM` (clobbering `FLG_POLICE \| FLG_CLOAKED`), and our web Energy Bomb did not exclude `CONSTRICTOR` / `COUGAR` (`space.c:608`). | Ported `create_cougar()` (`roll == 136`, `(planetZ & 0x3e) == 0`) with authentic stats (`252 HP`, `26` laser, `4` missiles, `bravery 121`, `vel 18`), cyan holographic flicker in Solid/Wireframe, scanner & target-lock stealth (revealed when firing), Energy Bomb immunity for both bosses, and salvaged Cloaking Device (`[K]` toggle, `0.25 E/tick`, min `E 10`, suppresses Police aggro & hostile fire). |
| `space.c:countdown_hyperspace` + `start_hyperspace` | Original C counted down 15 ticks every 4 frames (~4.5s at `speed_cap=75ms`) while combat stayed live; web port previously jumped immediately. | Added live Hyperspace Countdown (`15s` default, `Classic` 4-tick, or `Instant` in F11 Options), on-screen countdown + target overlay, `[ABRT]` / second-press cancel, autopilot lock (`pilot.c:279`), and completion-time Witchspace pitch-up check. |
| `swat.c:check_missiles` | Original C disarmed `missile_target` and marked tracking missiles `FLG_DEAD` inside `remove_ship()`. | Added standalone `check_missiles()` in `web/utils/swat.ts`, called on `explode_object()` and universe cleanup, and added missile `target` index remapping across array compaction. |
| `alg_main.c:set_commander_name` | Original C extracted up to 31 uppercase alphanumeric chars from the `.nkc` save filename; web `loadGame()` also hardcoded `'JAMESON'` in IndexedDB. | Ported `set_commander_name()` with a `[NAME]` rename modal matching `[FIND]` on Commander Status (F9), global hotkey input guard while typing, and `loadLatestCommanderFromDB()` so renamed/imported saves always reload cleanly. |
| `swat.c:launch_loot` + `create_trader` + `in_target` + `space.c:launch_player` | Previous web port dropped 0–3 loot without `shipdata.c` `max_loot` or the `rand255() >= 128` gate, inlined trader spawns, omitted `flight_roll = -15` on launch, and hardcoded a `1.4x` hitbox. | Added exact `maxLoot` table for all 33 ships + `launch_loot()` gate, extracted `create_trader()`, restored `roll: -15` launch spin, added F11 **Laser Hitbox** toggle (`Generous 1.4x` vs `Classic 1.0x`), organized all 20 Game Settings into 4 categories, and reclassified `space.c:damage_ship`, `space.c:dock_player`, and `swat.c:create_other_ship` as matched against `newkind-master.zip`. |

---

## 2. Original `newkind-master.zip` Incomplete / Unfinished Mechanics (Design ToDo)

These mechanics were left partial, stubbed, or commented out even in `newkind-master.zip` itself, giving clear candidates to flesh out:

1. **Shuttle / Trader Return Flights (`FLG_FLY_TO_STATION`)**
   - `swat.c:tactics` checks `(flags & FLG_FLY_TO_STATION)`, and `pilot.c` knows how to approach and dock at a station, yet traders/shuttles rarely despawn cleanly on docking and `create_trader` / planet shuttles do not spawn inbound return flights from planet -> station.
   - *Next step:* Spawn periodic planet-to-station `SHUTTLE` / `TRANSPORTER` / `COBRA3` traders with `FLG_FLY_TO_STATION`, remove them cleanly on docking slot entry, and award ambient radio chatter in Landing mode.
2. **Planetary Surface / Atmosphere Interaction (`space.c:update_altitude`)**
   - Original C treats planet proximity strictly as a binary crash at `altitude == 0`.
   - *Next step:* Replace instant fatal impact in Landing mode or equip atmospheric shielding / orbital skim alerts (`ALTITUDE LOW`) cleanly before `0`.

---

## 3. Remaining Original-C Parity Gaps (Tracked by `npm run parity`)

Run `npm run parity` for live counts and file/symbol verification. Key open items:

- **Travel & Polish (`space.c`, `alg_main.c`)**:
  - Animated escape-pod / insurance cutscene (`run_escape_sequence`).
