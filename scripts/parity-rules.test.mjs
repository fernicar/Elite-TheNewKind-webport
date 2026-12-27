import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

let tmpDir = '';
let spaceMod;
let swatMod;
let typesMod;
let planetMod;
let ruleBookMod;
let controlsMod;
let tradeMod;
let shipDataMod;
let constantsMod;
let storageMod;
let missionsMod;

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elite-parity-'));

  const buildModule = async (entry, outName) => {
    const outfile = path.join(tmpDir, outName);
    await esbuild.build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
    });
    return import(pathToFileURL(outfile).href);
  };

  typesMod = await buildModule('web/types.ts', 'types.mjs');
  spaceMod = await buildModule('web/utils/space.ts', 'space.mjs');
  swatMod = await buildModule('web/utils/swat.ts', 'swat.mjs');
  planetMod = await buildModule('web/utils/planet.ts', 'planet.mjs');
  ruleBookMod = await buildModule('web/utils/ruleBook.ts', 'ruleBook.mjs');
  controlsMod = await buildModule('web/utils/controls.ts', 'controls.mjs');
  tradeMod = await buildModule('web/utils/trade.ts', 'trade.mjs');
  shipDataMod = await buildModule('web/data/shipData.ts', 'shipData.mjs');
  constantsMod = await buildModule('web/constants.ts', 'constants.mjs');
  storageMod = await buildModule('web/utils/storage.ts', 'storage.mjs');
  missionsMod = await buildModule('web/utils/missions.ts', 'missions.mjs');
});

after(() => {
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('jump_warp mass-lock & step distance follow space.c rules', () => {
  const { ShipType, FLG_DEAD } = typesMod;
  const { create_universe_object, evaluate_jump_warp, jump_warp } = spaceMod;

  const baseUniverse = () => [
    create_universe_object(ShipType.PLANET, 0, 0, 76000),
    create_universe_object(ShipType.SUN, 0, 0, 95000),
  ];

  // Clear deep space: planet 76000 => step capped to 76000 - 75000 = 1000
  const u1 = baseUniverse();
  const s1 = evaluate_jump_warp(u1, false, false);
  assert.equal(s1.allowed, true);
  assert.equal(s1.jumpDistance, 1000);

  // Farther deep space: planet 120000 => step capped at 1024 per space.c
  const u2 = [
    create_universe_object(ShipType.PLANET, 0, 0, 120000),
    create_universe_object(ShipType.SUN, 0, 0, 130000),
  ];
  const jumped = jump_warp(u2, false, false);
  assert.equal(jumped.allowed, true);
  assert.equal(jumped.jumpDistance, 1024);
  assert.equal(u2[0].location.z, 120000 - 1024);

  // Planet or Sun < 75001 triggers mass-lock
  assert.equal(
    evaluate_jump_warp([
      create_universe_object(ShipType.PLANET, 0, 0, 75000),
      create_universe_object(ShipType.SUN, 0, 0, 95000),
    ], false).reason,
    'MASS LOCKED: PLANET'
  );
  assert.equal(
    evaluate_jump_warp([
      create_universe_object(ShipType.PLANET, 0, 0, 95000),
      create_universe_object(ShipType.SUN, 0, 0, 75000),
    ], false).reason,
    'MASS LOCKED: SUN'
  );

  // Active ship inside 57344 bubble (even > 12000) triggers mass-lock
  const uShip = baseUniverse();
  uShip.push(create_universe_object(ShipType.COBRA3, 0, 0, 45000));
  assert.equal(evaluate_jump_warp(uShip, false).reason, 'MASS LOCKED: SHIP');

  // Station inside 57344 triggers MASS LOCKED: STATION
  const uStation = baseUniverse();
  uStation.push(create_universe_object(ShipType.CORIOLIS, 0, 0, 30000));
  assert.equal(evaluate_jump_warp(uStation, false).reason, 'MASS LOCKED: STATION');

  // Asteroids, rocks, cargo, alloy, boulder, escape capsule, and dead wrecks do NOT mass-lock
  const uDebris = baseUniverse();
  for (const debrisType of [
    ShipType.ASTEROID,
    ShipType.CARGO,
    ShipType.ALLOY,
    ShipType.ROCK,
    ShipType.BOULDER,
    ShipType.ESCAPE_CAPSULE,
  ]) {
    uDebris.push(create_universe_object(debrisType, 0, 0, 500));
  }
  const deadPirate = create_universe_object(ShipType.SIDEWINDER, 0, 0, 500);
  deadPirate.flags |= FLG_DEAD;
  uDebris.push(deadPirate);
  assert.equal(evaluate_jump_warp(uDebris, false).allowed, true);

  // Autopilot and witchspace block Drive Jump
  assert.equal(evaluate_jump_warp(baseUniverse(), true, false).reason, 'AUTOPILOT ACTIVE');
  assert.equal(evaluate_jump_warp(baseUniverse(), false, true).reason, 'MASS LOCKED: WITCHSPACE');
});

test('hyperspace distance parity allows valid target planets regardless of alert condition', () => {
  const { find_planet, waggle_galaxy, calc_distance } = planetMod;
  const seed = { a: 0x4a, b: 0x5a, c: 0x48, d: 0x02, e: 0x53, f: 0xb7 };
  const lave = find_planet(0x14, 0xad, seed);
  assert.equal(calc_distance(lave, lave), 0);

  let cursor = { ...seed };
  let reachableNeighbor = null;
  for (let i = 0; i < 256; i++) {
    const d = calc_distance(lave, cursor);
    if (d > 0 && d <= 70) {
      reachableNeighbor = { ...cursor };
      break;
    }
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
  }
  assert.ok(reachableNeighbor !== null, 'Expected a reachable neighbor within 7.0 LY of Lave');
  const dist = calc_distance(lave, reachableNeighbor);
  assert.ok(dist > 0 && dist <= 70);
});

test('station tactics respect 8-tick schedule, launch Vipers when angry, and cap at 4 Vipers', () => {
  const { ShipType, FLG_ANGRY, FLG_HAS_ECM, FLG_FLY_TO_PLANET } = typesMod;
  const { create_universe_object } = spaceMod;
  const { tactics, launch_enemy } = swatMod;

  const station = create_universe_object(ShipType.CORIOLIS, 0, 0, 1000);
  station.flags |= FLG_ANGRY;
  const univ = [station];

  // Off-slot mcount ( (0 ^ 1) & 7 !== 0 ) must not run station tactics
  tactics(0, univ, 1);
  assert.equal(univ.length, 1);

  // When 4 Vipers already exist, an angry station must never launch a 5th Viper
  for (let i = 0; i < 4; i++) {
    univ.push(create_universe_object(ShipType.VIPER, 0, 0, 1200 + i * 100));
  }
  for (let tick = 0; tick < 64; tick++) {
    tactics(0, univ, tick * 8);
  }
  const viperCount = univ.filter(u => u.type === ShipType.VIPER).length;
  assert.equal(viperCount, 4);

  // Direct launch_enemy from station spawns along rotmat[2] at velocity=32 with expected flags
  // and truncates rotz=-127 -> -126 so roll damps down to 0 instead of spinning forever
  const friendlyStation = create_universe_object(ShipType.CORIOLIS, 0, 0, 0);
  friendlyStation.rotz = -127;
  const uLaunch = [friendlyStation];
  launch_enemy(0, ShipType.SHUTTLE, FLG_HAS_ECM | FLG_FLY_TO_PLANET, 113, uLaunch);
  assert.equal(uLaunch.length, 2);
  assert.equal(uLaunch[1].velocity, 32);
  assert.equal(uLaunch[1].bravery, 113);
  assert.equal(uLaunch[1].rotz, -126);
  assert.ok((uLaunch[1].flags & (FLG_HAS_ECM | FLG_FLY_TO_PLANET)) === (FLG_HAS_ECM | FLG_FLY_TO_PLANET));
});

test('station-launched shuttles damp out station spin, steer smoothly, and land cleanly instead of crashing', () => {
  const { ShipType, FLG_HAS_ECM, FLG_FLY_TO_PLANET, FLG_SLOW, FLG_REMOVE, FLG_DEAD } = typesMod;
  const { create_universe_object, update_universe } = spaceMod;
  const { launch_enemy, tactics, INITIAL_FLAGS } = swatMod;

  const planet = create_universe_object(ShipType.PLANET, 0, 0, 65536);
  const station = create_universe_object(ShipType.CORIOLIS, 0, 0, 0);
  station.rotz = -127;
  const univ = [planet, station];

  launch_enemy(1, ShipType.SHUTTLE, FLG_HAS_ECM | FLG_FLY_TO_PLANET, 113, univ);
  const shuttle = univ[2];
  assert.equal(shuttle.rotz, -126);
  assert.ok((shuttle.flags & FLG_SLOW) === (INITIAL_FLAGS[ShipType.SHUTTLE] & FLG_SLOW));

  // Run physics ticks: unlike rotz=-127 (station sentinel), -126 damps down to 0
  const idleFlight = {
    speed: 0, roll: 0, climb: 0, yaw: 0, strafeX: 0, strafeY: 0,
    frontShield: 255, aftShield: 255, energy: 255, altitude: 255, cabinTemp: 30, laserTemp: 0,
  };
  for (let tick = 0; tick < 130; tick++) {
    update_universe([shuttle], idleFlight);
  }
  assert.equal(shuttle.rotz, 0);

  // When shuttle reaches planetary atmosphere (PLANET_LANDING_RADIUS <= 25500), it sets FLG_REMOVE cleanly without FLG_DEAD
  shuttle.location = { x: 0, y: 0, z: 45000 }; // distance to planet at z=65536 is 20536 <= 25500
  tactics(2, univ, 2); // (2 ^ 2) & 7 === 0
  assert.ok((shuttle.flags & FLG_REMOVE) !== 0);
  assert.equal(shuttle.flags & FLG_DEAD, 0);
});

test('make_angry and FLG_POLICE legalStatus aggro rules match swat.c', () => {
  const { ShipType, FLG_ANGRY, FLG_INACTIVE, FLG_POLICE } = typesMod;
  const { create_universe_object } = spaceMod;
  const { make_angry, tactics, INITIAL_FLAGS } = swatMod;

  const cobra = create_universe_object(ShipType.COBRA3, 0, 0, 2000);
  make_angry(cobra);
  assert.ok((cobra.flags & FLG_ANGRY) !== 0);
  assert.equal(cobra.rotx, 4);
  assert.equal(cobra.acceleration, 2);

  const rock = create_universe_object(ShipType.ROCK, 0, 0, 2000);
  rock.flags = INITIAL_FLAGS[ShipType.ROCK];
  make_angry(rock);
  assert.equal(rock.flags & FLG_ANGRY, 0);

  const hermit = create_universe_object(ShipType.HERMIT, 0, 0, 2000);
  hermit.flags |= FLG_INACTIVE;
  make_angry(hermit);
  assert.equal(hermit.flags & FLG_ANGRY, 0);

  // Police Viper stays non-angry when legalStatus < 64 and turns angry when >= 64
  const viper = create_universe_object(ShipType.VIPER, 0, 0, 2000);
  viper.flags = INITIAL_FLAGS[ShipType.VIPER];
  assert.ok((viper.flags & FLG_POLICE) !== 0);
  const univClean = [viper];
  tactics(0, univClean, 0, 10);
  assert.equal(viper.flags & FLG_ANGRY, 0);

  tactics(0, univClean, 0, 64);
  assert.ok((viper.flags & FLG_ANGRY) !== 0);
});

test('evaluate_fuel_scoop enforces exact educational warning progression', () => {
  const { ShipType, Equipment, Unit } = typesMod;
  const { create_universe_object } = spaceMod;
  const { evaluate_fuel_scoop } = swatMod;

  const market = Array.from({ length: 17 }, (_, i) => ({
    name: `Good${i}`,
    units: Unit.TONNES,
    currentPrice: 100,
    currentQuantity: 10,
    basePrice: 100,
    gradient: 0,
    baseQuantity: 10,
    mask: 0,
  }));

  const makeCmdr = (overrides = {}) => ({
    name: 'JAMESON',
    credits: 1000,
    fuel: 40,
    galaxyNumber: 0,
    galaxy: { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 },
    shipX: 20,
    shipY: 173,
    cargoCapacity: 20,
    currentCargo: new Array(17).fill(0),
    equipment: [],
    frontLaser: 0,
    rearLaser: 0,
    leftLaser: 0,
    rightLaser: 0,
    missiles: 3,
    legalStatus: 0,
    score: 0,
    marketRnd: 0,
    mission: 0,
    ...overrides,
  });

  const cargo = create_universe_object(ShipType.CARGO, 0, -50, 900);
  const sunFar = create_universe_object(ShipType.SUN, 0, 0, 120000);
  const univ = [sunFar, cargo];

  // 1. No Fuel Scoops device fitted
  assert.equal(
    evaluate_fuel_scoop(univ, makeCmdr({ equipment: [] }), market, 1, 30).message,
    'NO FUEL SCOOPS FITTED'
  );

  // 2. Device fitted, but neither near star nor locked onto floating scoopable item
  assert.equal(
    evaluate_fuel_scoop(univ, makeCmdr({ equipment: [Equipment.FUEL_SCOOPS] }), market, null, 30).message,
    'NOT NEAR STAR — LOCK FLOATING CARGO'
  );

  // 3. Hold full when locked onto floating item
  const fullCargo = new Array(17).fill(0);
  fullCargo[0] = 20;
  assert.equal(
    evaluate_fuel_scoop(
      univ,
      makeCmdr({ equipment: [Equipment.FUEL_SCOOPS], currentCargo: fullCargo }),
      market,
      1,
      30
    ).message,
    'NO CARGO SPACE — HOLD FULL'
  );

  // 4. Too far -> fly closer -> alignment under belly -> scoop!
  assert.match(
    evaluate_fuel_scoop(univ, makeCmdr({ equipment: [Equipment.FUEL_SCOOPS] }), market, 1, 30).message,
    /^TOO FAR/
  );

  cargo.location = { x: 0, y: 120, z: 300 };
  cargo.distance = Math.hypot(0, 120, 300);
  assert.equal(
    evaluate_fuel_scoop(univ, makeCmdr({ equipment: [Equipment.FUEL_SCOOPS] }), market, 1, 30).message,
    'PITCH UP — SCOOP IS UNDER BELLY'
  );

  cargo.location = { x: 0, y: -40, z: 300 };
  cargo.distance = Math.hypot(0, -40, 300);
  assert.equal(
    evaluate_fuel_scoop(univ, makeCmdr({ equipment: [Equipment.FUEL_SCOOPS] }), market, 1, 30).action,
    'SCOOP_ITEM'
  );

  // 5. Star-skimming when near Sun (without target lock)
  sunFar.location = { x: 0, y: 0, z: 50000 };
  sunFar.distance = 50000;
  const sunRes = evaluate_fuel_scoop(univ, makeCmdr({ equipment: [Equipment.FUEL_SCOOPS], fuel: 55 }), market, null, 180);
  assert.equal(sunRes.action, 'SCOOP_SUN');
  assert.equal(sunRes.fuelGain, 10);
});

test('parity manifest covers 100% of C functions in newkind-master.zip with valid TS targets', async () => {
  const { execFileSync } = await import('node:child_process');
  const raw = execFileSync(process.execPath, ['scripts/parity-audit.mjs', '--json'], { encoding: 'utf8' });
  const report = JSON.parse(raw);
  assert.ok(report.totalZipFunctions >= 260);
  assert.deepEqual(report.unclassified, []);
  assert.deepEqual(report.stale, []);
  assert.deepEqual(report.brokenTargets, []);
  assert.deepEqual(report.uninferredRules, []);
});

test('inferred ruleBook stays synced with PARITY_MANIFEST, live constants, and key bindings', () => {
  const { getInferredRuleBook, getLiveConstantsGroups, getLiveKeyBindingDocs } = ruleBookMod;
  const { DEFAULT_PROFILES } = controlsMod;

  const book = getInferredRuleBook();
  assert.deepEqual(book.uninferredMatchedKeys, []);
  assert.ok(book.inferredCount > 0);
  assert.equal(book.matched + book.partial + book.missing, book.totalGameplay);
  assert.ok(book.areas.length > 0);

  const groups = getLiveConstantsGroups();
  const rows = groups.flatMap(g => g.rows);
  const findRow = label => rows.find(r => r.label === label)?.value;
  assert.equal(findRow('Police Auto-Aggro Legal Status'), `>= ${swatMod.LEGAL_AGGRO_THRESHOLD}`);
  assert.equal(findRow('Viper Destruction Penalty'), `+${swatMod.LEGAL_FUGITIVE_VIPER_PENALTY} Legal Status (0 Cr Bounty)`);
  assert.equal(findRow('Asteroid Field Spawn'), `< ${swatMod.ASTEROID_SPAWN_CHANCE}/256 (max ${swatMod.ASTEROID_MAX_COUNT}, Hermit > ${swatMod.HERMIT_SPAWN_THRESHOLD})`);
  assert.equal(findRow('Planet / Sun Mass Lock'), `< ${spaceMod.PLANET_MASS_LOCK_DIST}`);
  assert.equal(findRow('Local Ship/Station Bubble'), `<= ${spaceMod.LOCAL_BUBBLE_RADIUS}`);
  assert.equal(findRow('Witchspace Misjump Trigger'), `climb >= 8 OR roll > ${spaceMod.WITCHSPACE_MISJUMP_THRESHOLD}/255`);
  assert.equal(
    findRow('Witchspace Swarm / Fuel'),
    `1-${swatMod.WITCHSPACE_MAX_SWARM} Thargoids | Safe Fuel >= nearest star`
  );
  assert.equal(
    findRow('Thargoid Escort / Deep Spawn'),
    `Escort > ${swatMod.THARGOID_ESCORT_THRESHOLD}/255 | Deep == ${swatMod.RANDOM_THARGOID_ROLL} | M5 >= ${swatMod.THARGOID_MISSION_SPAWN_THRESHOLD}`
  );
  assert.equal(
    findRow('NPC ECM / Drone Launch Gate'),
    `ECM < ${swatMod.NPC_ECM_JAM_THRESHOLD}/256 | Bay < 50% HP (mask ${swatMod.INCOMING_MISSILE_ROLL_MASK})`
  );

  const keyDocs = getLiveKeyBindingDocs(DEFAULT_PROFILES.STRAFE);
  assert.deepEqual(keyDocs.find(k => k.action === 'jumpWarp'), {
    action: 'jumpWarp',
    label: 'DRIVE JUMP',
    keyText: 'J',
  });
  assert.deepEqual(keyDocs.find(k => k.action === 'fuelScoop'), {
    action: 'fuelScoop',
    label: 'FUEL SCOOP',
    keyText: 'F',
  });
  assert.deepEqual(keyDocs.find(k => k.action === 'trackTarget'), {
    action: 'trackTarget',
    label: 'TRACK OBJECT',
    keyText: 'V',
  });
});

test('carrying_contraband, legal status labels, and check_for_cops follow improved crime rules', () => {
  const { ShipType, FLG_ANGRY, FLG_BOLD, FLG_POLICE, FLG_HAS_ECM } = typesMod;
  const { create_universe_object } = spaceMod;
  const { check_for_cops, LEGAL_FUGITIVE_VIPER_PENALTY } = swatMod;
  const {
    SLAVES_IDX,
    NARCOTICS_IDX,
    FIREARMS_IDX,
    carrying_contraband,
    apply_contraband_penalty,
    getLegalStatusLabel,
  } = tradeMod;
  const { SHIP_DATA } = shipDataMod;

  // Legal status tier labels match docked.c:572-575
  assert.equal(getLegalStatusLabel(0), 'Clean');
  assert.equal(getLegalStatusLabel(1), 'Offender');
  assert.equal(getLegalStatusLabel(50), 'Offender');
  assert.equal(getLegalStatusLabel(51), 'Fugitive');

  // carrying_contraband = (Slaves + Narcotics) * 2 + Firearms
  const cargo = new Array(17).fill(0);
  cargo[SLAVES_IDX] = 2;
  cargo[NARCOTICS_IDX] = 3;
  cargo[FIREARMS_IDX] = 4;
  assert.equal(carrying_contraband({ currentCargo: cargo }), 14);

  // Saturated addition avoids bitwise |= overlap dead zone (e.g., 4 + 4 = 8 instead of 4 | 4 = 4)
  const slavesOnly = new Array(17).fill(0);
  slavesOnly[SLAVES_IDX] = 2; // contraband = 4
  const cleanToOffender = apply_contraband_penalty(0, { currentCargo: slavesOnly });
  assert.equal(cleanToOffender.nextLegalStatus, 4);
  assert.equal(cleanToOffender.hudWarning, 'LEGAL STATUS:\nOFFENDER');

  const alreadyOffender = apply_contraband_penalty(4, { currentCargo: slavesOnly });
  assert.equal(alreadyOffender.nextLegalStatus, 8);
  assert.equal(alreadyOffender.hudWarning, 'CONTRABAND DETECTED');

  const bigHaul = new Array(17).fill(0);
  bigHaul[NARCOTICS_IDX] = 25; // contraband = 50
  const offenderToFugitive = apply_contraband_penalty(10, { currentCargo: bigHaul });
  assert.equal(offenderToFugitive.nextLegalStatus, 60);
  assert.equal(offenderToFugitive.hudWarning, 'LEGAL STATUS:\nFUGITIVE');

  // check_for_cops spawns Viper preserving FLG_BOLD | FLG_POLICE alongside FLG_ANGRY
  const univ = [];
  const spawnIdx = check_for_cops(univ, { currentCargo: slavesOnly, legalStatus: 20 }, () => 10);
  assert.equal(spawnIdx, 0);
  const viper = univ[0];
  assert.equal(viper.type, ShipType.VIPER);
  assert.ok((viper.flags & (FLG_BOLD | FLG_POLICE | FLG_ANGRY)) === (FLG_BOLD | FLG_POLICE | FLG_ANGRY));
  assert.equal(viper.flags & FLG_HAS_ECM, 0);

  // When a Viper is already active, legalStatus is omitted and only contraband*2 counts;
  // roll >= offense returns -1
  const cleanCargo = new Array(17).fill(0);
  const noSecondSpawn = check_for_cops(univ, { currentCargo: cleanCargo, legalStatus: 200 }, () => 0);
  assert.equal(noSecondSpawn, -1);

  // Roll > 245 grants ECM when offense is high enough
  const univEcm = [];
  let step = 0;
  const rolls = [0, 250, 100]; // spawn passes (< 255), ecm passes (> 245), bravery
  const ecmIdx = check_for_cops(
    univEcm,
    { currentCargo: bigHaul, legalStatus: 200 },
    () => rolls[step++] ?? 0
  );
  assert.equal(ecmIdx, 0);
  assert.ok((univEcm[0].flags & FLG_HAS_ECM) !== 0);

  // Viper pays 0 Cr bounty and carries +64 Fugitive penalty constant
  assert.equal(SHIP_DATA[ShipType.VIPER].bounty, 0);
  assert.equal(LEGAL_FUGITIVE_VIPER_PENALTY, 64);

  // Ensure create_universe_object works cleanly
  assert.equal(create_universe_object(ShipType.VIPER, 0, 0, 1000).type, ShipType.VIPER);
});

test('check_for_asteroids, create_lone_hunter, and check_for_others follow government & formation rules', () => {
  const { ShipType, FLG_ANGRY, FLG_BOLD, FLG_POLICE, FLG_HAS_ECM, FLG_DEAD } = typesMod;
  const { create_universe_object } = spaceMod;
  const {
    check_for_asteroids,
    create_lone_hunter,
    check_for_others,
    has_active_hostiles,
    ASTEROID_MAX_COUNT,
  } = swatMod;

  // 1. Asteroid field spawning & cap at 3
  const astUniv = [];
  let astStep = 0;
  const astRolls = [10, 100, 200]; // <35 passes, <=253 => ASTEROID, >127 => rotz=-127
  const astIdx = check_for_asteroids(astUniv, () => astRolls[astStep++] ?? 0);
  assert.equal(astIdx, 0);
  assert.equal(astUniv[0].type, ShipType.ASTEROID);
  assert.equal(astUniv[0].velocity, 8);
  assert.equal(astUniv[0].rotx, 16);
  assert.equal(astUniv[0].rotz, -127);

  // Rare Rock Hermit when second roll > 253
  const hermitUniv = [];
  let hStep = 0;
  const hRolls = [10, 254, 10]; // <35, >253 => HERMIT, <=127 => rotz=+127
  check_for_asteroids(hermitUniv, () => hRolls[hStep++] ?? 0);
  assert.equal(hermitUniv[0].type, ShipType.HERMIT);
  assert.equal(hermitUniv[0].rotz, 127);

  // Cap at ASTEROID_MAX_COUNT (3)
  while (astUniv.length < ASTEROID_MAX_COUNT) {
    astUniv.push(create_universe_object(ShipType.ASTEROID, 0, 0, 5000));
  }
  assert.equal(check_for_asteroids(astUniv, () => 0), -1);

  // 2. Lone hunter preserves INITIAL_FLAGS (e.g. Fer-de-Lance keeps FLG_POLICE) and spawns Constrictor at Orarra
  const loneUniv = [];
  // rnd=3 => COBRA3_LONE + (3&3) + 0 = FER_DE_LANCE (27)
  let lStep = 0;
  const lRolls = [3, 210, 100]; // type roll, ecm (>200), bravery
  const fdlIdx = create_lone_hunter(loneUniv, undefined, () => lRolls[lStep++] ?? 0);
  assert.equal(loneUniv[fdlIdx].type, ShipType.FER_DE_LANCE);
  assert.ok((loneUniv[fdlIdx].flags & (FLG_POLICE | FLG_ANGRY | FLG_HAS_ECM)) === (FLG_POLICE | FLG_ANGRY | FLG_HAS_ECM));

  const constrictorUniv = [];
  create_lone_hunter(
    constrictorUniv,
    { mission: 1, galaxyNumber: 1, dockedPlanet: { d: 144, b: 33 } },
    () => 0
  );
  assert.equal(constrictorUniv[0].type, ShipType.CONSTRICTOR);
  assert.ok((constrictorUniv[0].flags & (FLG_ANGRY | FLG_HAS_ECM)) === (FLG_ANGRY | FLG_HAS_ECM));

  // 3. Government gating: Corporate State (gov=7) blocks rnd >= 90 or (rnd & 7) < 7
  assert.deepEqual(check_for_others([], 7, undefined, () => 95), []);
  assert.deepEqual(check_for_others([], 7, undefined, () => 6), []); // 6 & 7 == 6 < 7

  // Anarchy (gov=0) passes even with high roll; triggers staggered 3-ship pirate pack with non-overlapping coords
  const packUniv = [];
  let pStep = 0;
  // rnd=200 (gov=0 passes), loneRoll=150 (>=100 => pack), signX=0, signY=0, packMask=2 (=> 3 ships),
  // then per ship: typeA=0, typeB=0, ecm=0, bravery=0
  const packRolls = [200, 150, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const spawned = check_for_others(packUniv, 0, undefined, () => packRolls[pStep++] ?? 0, () => 100);
  assert.equal(spawned.length, 3);
  const coords = new Set(packUniv.map(s => `${s.location.x},${s.location.y},${s.location.z}`));
  assert.equal(coords.size, 3, 'Pack ships must stagger coordinates instead of spawning on top of each other');
  for (const s of packUniv) {
    assert.ok((s.flags & (FLG_BOLD | FLG_ANGRY)) === (FLG_BOLD | FLG_ANGRY));
  }

  // 4. has_active_hostiles replaces sticky in_battle: true while alive, false once dead
  assert.equal(has_active_hostiles(packUniv), true);
  for (const s of packUniv) s.flags |= FLG_DEAD;
  assert.equal(has_active_hostiles(packUniv), false);
});

test('witchspace misjumps, safe fuel floor, Thargoid swarms, NPC ECM, and Alien Items scooping', () => {
  const {
    ShipType,
    Equipment,
    Unit,
    FLG_ANGRY,
    FLG_BOLD,
    FLG_HAS_ECM,
    FLG_DEAD,
    FLG_REMOVE,
  } = typesMod;
  const { INITIAL_SEED, ALIEN_ITEMS_IDX } = constantsMod;
  const { find_planet, calc_distance, waggle_galaxy } = planetMod;
  const {
    create_universe_object,
    corrupt_witchspace_planet,
    should_trigger_witchspace,
    compute_witchspace_safe_fuel,
  } = spaceMod;
  const {
    create_thargoid,
    tactics,
    missile_tactics,
    scoop_item,
    evaluate_fuel_scoop,
    random_encounter,
  } = swatMod;
  const { SHIP_DATA } = shipDataMod;
  const { DEFAULT_GAME_SETTINGS, sanitizeSettings } = storageMod;

  // 1. Thargoid & Tharglet combat stats match space/swat/tabledata
  assert.equal(SHIP_DATA[ShipType.THARGOID].energy, 240);
  assert.equal(SHIP_DATA[ShipType.THARGOID].missiles, 6);
  assert.equal(SHIP_DATA[ShipType.THARGOID].laserStrength, 18);
  assert.equal(SHIP_DATA[ShipType.THARGOID].bounty, 500);
  assert.equal(SHIP_DATA[ShipType.THARGLET].energy, 20);
  assert.equal(SHIP_DATA[ShipType.THARGLET].laserStrength, 8);
  assert.equal(SHIP_DATA[ShipType.THARGLET].bounty, 50);

  // 2. Witchspace misjump trigger & sector corruption (b ^ 31)
  assert.deepEqual(should_trigger_witchspace(8, 8, () => 0), { misjumped: true, reason: 'PITCH_UP' });
  assert.deepEqual(should_trigger_witchspace(0, 8, () => 254), { misjumped: true, reason: 'RANDOM' });
  assert.deepEqual(should_trigger_witchspace(0, 8, () => 253), { misjumped: false, reason: null });

  const lave = find_planet(20, 173, INITIAL_SEED);
  const corrupted = corrupt_witchspace_planet(lave);
  assert.equal(corrupted.b, lave.b ^ 31);

  // Emergency fuel floor prevents 0.0 LY softlock: returned fuel >= nearest reachable star
  const safeFuel = compute_witchspace_safe_fuel(0, corrupted, INITIAL_SEED, 70);
  let cursor = { ...INITIAL_SEED };
  let minDist = Infinity;
  for (let i = 0; i < 256; i++) {
    const d = calc_distance(corrupted, cursor);
    if (d > 0 && d < minDist) minDist = d;
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
  }
  assert.ok(safeFuel >= minDist && safeFuel <= 70, `Expected safeFuel (${safeFuel}) >= nearest star (${minDist})`);
  assert.equal(compute_witchspace_safe_fuel(65, corrupted, INITIAL_SEED, 70), 65);

  // 3. create_thargoid preserves FLG_BOLD and spawns ~75% Tharglet escort
  const swarmUniv = [];
  let tRoll = 0;
  const tRolls = [0, 0, 100]; // create_other_ship rolls, then escort > 64 passes
  const motherIdx = create_thargoid(swarmUniv, () => (tRolls[tRoll++] ?? 100));
  // With deterministic high roll for escort:
  const swarmUniv2 = [];
  const motherIdx2 = create_thargoid(swarmUniv2, () => 200);
  assert.equal(swarmUniv2[motherIdx2].type, ShipType.THARGOID);
  assert.ok((swarmUniv2[motherIdx2].flags & (FLG_BOLD | FLG_ANGRY | FLG_HAS_ECM)) === (FLG_BOLD | FLG_ANGRY | FLG_HAS_ECM));
  assert.equal(swarmUniv2[motherIdx2].bravery, 113);
  assert.equal(swarmUniv2.length, 2);
  assert.equal(swarmUniv2[1].type, ShipType.THARGLET);
  assert.equal(swarmUniv2[1].bravery, 96);
  assert.ok(swarmUniv.length >= 1 && swarmUniv[motherIdx].type === ShipType.THARGOID);

  // 4. Low-energy Thargoid releases Tharglets & NPC releases missile (< half maxEnergy)
  const mother = swarmUniv2[0];
  mother.energy = 80; // < 240/2
  mother.missiles = 3;
  const countBeforeDrone = swarmUniv2.length;
  tactics(0, swarmUniv2, 0, 0, { ecmActive: false, rollFn: () => 0 });
  assert.equal(swarmUniv2.length, countBeforeDrone + 1);
  assert.equal(swarmUniv2[swarmUniv2.length - 1].type, ShipType.THARGLET);
  assert.equal(mother.missiles, 2);

  const pirate = create_universe_object(ShipType.COBRA3_LONE, 0, 0, 1000);
  pirate.flags = FLG_ANGRY;
  pirate.energy = 20; // < 120/2
  pirate.missiles = 2;
  let incomingNotified = false;
  const pUniv = [pirate];
  tactics(0, pUniv, 0, 0, {
    ecmActive: false,
    rollFn: () => 0,
    onIncomingMissile: () => {
      incomingNotified = true;
    },
  });
  assert.equal(incomingNotified, true);
  assert.equal(pUniv[1].type, ShipType.MISSILE);

  // 5. Killing motherships immediately disarms surviving Thargons & lets Fuel Scoop capture 1t Alien Items
  mother.flags |= FLG_DEAD;
  const tharglet = swarmUniv2[1];
  assert.ok((tharglet.flags & FLG_ANGRY) !== 0);
  // Note index 1 with mcount=0 wouldn't pass ((1^0)&7)==0, proving orphan check runs immediately!
  tactics(1, swarmUniv2, 0, 0);
  assert.equal(tharglet.flags, 0);

  const fakeMarket = new Array(17).fill(null).map((_, idx) => ({
    name: idx === ALIEN_ITEMS_IDX ? 'Alien Items' : `Good ${idx}`,
    currentPrice: 100,
    currentQuantity: 0,
    basePrice: 100,
    baseQuantity: 0,
    mask: 0,
    units: Unit.TONNES,
  }));
  const scoopCmdr = {
    equipment: [Equipment.FUEL_SCOOPS],
    cargoCapacity: 20,
    currentCargo: new Array(17).fill(0),
    fuel: 70,
  };
  tharglet.location = { x: 0, y: 0, z: 100 };
  tharglet.distance = 100;
  const scoopCheck = evaluate_fuel_scoop(swarmUniv2, scoopCmdr, fakeMarket, 1, 30);
  assert.equal(scoopCheck.action, 'SCOOP_ITEM');
  let scoopedMsg = '';
  const scoopRes = scoop_item(1, swarmUniv2, scoopCmdr, fakeMarket, m => { scoopedMsg = m; });
  assert.equal(scoopRes.captured, true);
  assert.equal(scoopedMsg, 'Alien Items');
  assert.equal(scoopCmdr.currentCargo[ALIEN_ITEMS_IDX], 1);
  assert.ok((tharglet.flags & FLG_REMOVE) !== 0);

  // 6. NPC FLG_HAS_ECM jams incoming player missile when roll < 16
  const ecmTarget = create_universe_object(ShipType.THARGOID, 0, 0, 2000);
  ecmTarget.flags = FLG_ANGRY | FLG_HAS_ECM;
  const playerMissile = create_universe_object(ShipType.MISSILE, 0, 0, 1000);
  playerMissile.target = 0;
  let npcEcmFired = false;
  missile_tactics(1, [ecmTarget, playerMissile], false, {
    rollFn: () => 5, // < 16 triggers NPC ECM
    onActivateNpcEcm: () => {
      npcEcmFired = true;
    },
  });
  assert.equal(npcEcmFired, true);

  // 7. random_encounter suppresses inside Witchspace, triggers deep-space roll 136 & Mission 5 Thargoids
  const wsUniv = [];
  random_encounter(wsUniv, false, { currentCargo: new Array(17).fill(0), legalStatus: 0 }, { witchspace: true }, () => 136);
  assert.equal(wsUniv.length, 0);

  const deepUniv = [];
  random_encounter(deepUniv, false, { currentCargo: new Array(17).fill(0), legalStatus: 0 }, { planetZ: 0x02 }, () => 136);
  assert.ok(deepUniv.some(u => u.type === ShipType.THARGOID));

  // 8. Default & sanitized Witchspace warning setting
  assert.equal(DEFAULT_GAME_SETTINGS.hideWitchspaceWarning, false);
  assert.equal(sanitizeSettings({ hideWitchspaceWarning: true }).hideWitchspaceWarning, true);
  assert.equal(sanitizeSettings({ hideWitchspaceWarning: 'invalid' }).hideWitchspaceWarning, false);
});

test('naval missions, no-spoiler Naval Intel rumors, rank milestones, Constrictor armor, and kill scoring rules', () => {
  const { ShipType, LaserType, Equipment } = typesMod;
  const { INITIAL_SEED } = constantsMod;
  const { find_planet, find_planet_number, next_galaxy } = planetMod;
  const {
    COMBAT_RATINGS,
    MISSION1_RUMORS,
    getCommanderRating,
    mission_planet_desc,
    getActiveUnlockedNavalIntel,
    checkMissionBrief,
  } = missionsMod;
  const {
    CONSTRICTOR_DAMAGE_DIVISOR,
    calculateKillScoreAward,
    didCrossRankMilestone,
    evaluateLaserDamage,
  } = swatMod;
  const { DEFAULT_GAME_SETTINGS, sanitizeSettings } = storageMod;

  // 1. All 9 classic combat ranks follow docked.c:448-461 thresholds
  assert.equal(COMBAT_RATINGS.length, 9);
  assert.equal(getCommanderRating(0), 'Harmless');
  assert.equal(getCommanderRating(7), 'Harmless');
  assert.equal(getCommanderRating(8), 'Mostly Harmless');
  assert.equal(getCommanderRating(16), 'Poor');
  assert.equal(getCommanderRating(32), 'Average');
  assert.equal(getCommanderRating(64), 'Above Average');
  assert.equal(getCommanderRating(128), 'Competent');
  assert.equal(getCommanderRating(512), 'Dangerous');
  assert.equal(getCommanderRating(2560), 'Deadly');
  assert.equal(getCommanderRating(6400), '---- E L I T E ---');

  // 2. Right On Commander! milestone fires strictly when crossing multiples of 256
  assert.equal(didCrossRankMilestone(254, 255, 256), false);
  assert.equal(didCrossRankMilestone(255, 256, 256), true);
  assert.equal(didCrossRankMilestone(256, 260, 256), false);
  assert.equal(didCrossRankMilestone(510, 520, 256), true);

  // 3. Kill score separates combat targets vs debris and ignores stations/planets/suns
  assert.equal(calculateKillScoreAward(ShipType.SIDEWINDER, 1, 0), 1);
  assert.equal(calculateKillScoreAward(ShipType.THARGOID, 3, 0), 3);
  assert.equal(calculateKillScoreAward(ShipType.ASTEROID, 2, 0), 2);
  assert.equal(calculateKillScoreAward(ShipType.CARGO, 1, 0), 0);
  assert.equal(calculateKillScoreAward(ShipType.ALLOY, 1, 0), 0);
  assert.equal(calculateKillScoreAward(ShipType.ROCK, 1, 4), 4);
  assert.equal(calculateKillScoreAward(ShipType.CORIOLIS, 5, 5), 0);

  assert.equal(DEFAULT_GAME_SETTINGS.combatKillScore, 1);
  assert.equal(DEFAULT_GAME_SETTINGS.debrisKillScore, 0);
  assert.equal(DEFAULT_GAME_SETTINGS.showKillScorePopups, false);
  assert.equal(sanitizeSettings({ combatKillScore: 25 }).combatKillScore, 10);
  assert.equal(sanitizeSettings({ debrisKillScore: -3 }).debrisKillScore, 0);
  assert.equal(sanitizeSettings({ showKillScorePopups: true }).showKillScorePopups, true);

  // 4. Constrictor & Cougar shields block non-Military lasers (0 dmg + warning) and cut Military to 1/4
  const pulseOnConstrictor = evaluateLaserDamage(ShipType.CONSTRICTOR, LaserType.PULSE, 15);
  assert.equal(pulseOnConstrictor.damage, 0);
  assert.equal(pulseOnConstrictor.blockedByConstrictorShield, true);

  const milOnConstrictor = evaluateLaserDamage(ShipType.CONSTRICTOR, LaserType.MILITARY, 23);
  assert.equal(milOnConstrictor.damage, Math.max(1, Math.floor(23 / CONSTRICTOR_DAMAGE_DIVISOR)));
  assert.equal(milOnConstrictor.blockedByConstrictorShield, false);

  const beamOnCougar = evaluateLaserDamage(ShipType.COUGAR, LaserType.BEAM, 18);
  assert.equal(beamOnCougar.damage, 0);
  assert.equal(beamOnCougar.blockedByConstrictorShield, true);

  const pulseOnPirate = evaluateLaserDamage(ShipType.COBRA3_LONE, LaserType.PULSE, 15);
  assert.equal(pulseOnPirate.damage, 15);
  assert.equal(pulseOnPirate.blockedByConstrictorShield, false);

  // 5. Mission 1 rumors unlock strictly when docked at or previously visited, without spoiling unvisited planets
  const g1Seed = { ...INITIAL_SEED };
  const xeer = find_planet(0x9f, 0xc3, g1Seed); // approximate search? Look up exact pnum=150 directly by waggle
  let cursor = { ...g1Seed };
  const g1Planets = [];
  for (let i = 0; i < 256; i++) {
    g1Planets.push({ ...cursor });
    planetMod.waggle_galaxy(cursor);
    planetMod.waggle_galaxy(cursor);
    planetMod.waggle_galaxy(cursor);
    planetMod.waggle_galaxy(cursor);
  }
  const xeerPlanet = g1Planets[150];
  const reesdicePlanet = g1Planets[36];
  const lavePlanet = find_planet(20, 173, g1Seed);
  assert.equal(find_planet_number(xeerPlanet, g1Seed), 150);
  assert.equal(find_planet_number(reesdicePlanet, g1Seed), 36);
  assert.ok(xeer);

  // Docked at Xeer during Mission 1 reveals clue 0; unvisited Reesdice stays hidden
  assert.equal(
    mission_planet_desc(xeerPlanet, g1Seed, 0, true, xeerPlanet, 1, []),
    MISSION1_RUMORS[0]
  );
  assert.equal(
    mission_planet_desc(reesdicePlanet, g1Seed, 0, true, xeerPlanet, 1, []),
    null
  );
  // Outside Mission 1 (e.g. mission 0 or 2), no rumor appears
  assert.equal(mission_planet_desc(xeerPlanet, g1Seed, 0, true, xeerPlanet, 0, []), null);
  assert.equal(mission_planet_desc(xeerPlanet, g1Seed, 0, true, xeerPlanet, 2, []), null);

  // Visiting/unlocking Xeer lets [NAVAL INTEL] re-open Xeer later when docked at Lave
  const unlockedCmdr = {
    name: 'JAMESON',
    credits: 1000,
    fuel: 70,
    galaxyNumber: 0,
    galaxy: g1Seed,
    shipX: lavePlanet.d,
    shipY: lavePlanet.b,
    cargoCapacity: 20,
    currentCargo: new Array(17).fill(0),
    equipment: [Equipment.ENERGY_UNIT],
    frontLaser: LaserType.MILITARY,
    rearLaser: 0,
    leftLaser: 0,
    rightLaser: 0,
    missiles: 3,
    legalStatus: 0,
    score: 256,
    marketRnd: 0,
    mission: 1,
    unlockedIntel: [{ galaxy: 0, d: xeerPlanet.d, b: xeerPlanet.b }],
  };
  const intel = getActiveUnlockedNavalIntel(unlockedCmdr, lavePlanet, true);
  assert.ok(intel !== null);
  assert.equal(intel.rumor, MISSION1_RUMORS[0]);
  assert.equal(intel.planet.d, xeerPlanet.d);
  assert.equal(intel.planet.b, xeerPlanet.b);

  // 6. Mission brief/debrief transitions (G1 M1 offer -> M1 debrief -> G3 Ceerdi -> Birera M2 debrief)
  assert.equal(checkMissionBrief({ ...unlockedCmdr, mission: 0, score: 256, galaxyNumber: 0 }, lavePlanet)?.missionId, 1);
  assert.equal(checkMissionBrief({ ...unlockedCmdr, mission: 2 }, lavePlanet)?.missionId, 3);
  const g3Seed = next_galaxy(next_galaxy(g1Seed));
  assert.equal(
    checkMissionBrief({ ...unlockedCmdr, mission: 3, score: 1280, galaxyNumber: 2, galaxy: g3Seed }, lavePlanet)?.missionId,
    4
  );
  assert.equal(
    checkMissionBrief({ ...unlockedCmdr, mission: 4, galaxyNumber: 2, galaxy: g3Seed }, { ...lavePlanet, d: 215, b: 84 })?.missionId,
    5
  );
  assert.equal(
    checkMissionBrief({ ...unlockedCmdr, mission: 5, galaxyNumber: 2, galaxy: g3Seed }, { ...lavePlanet, d: 63, b: 72 })?.missionId,
    6
  );
});

test('Cloaked Cougar encounter, player cloak AI stealth, and 15-second hyperspace countdown', () => {
  const { ShipType, FLG_POLICE, FLG_CLOAKED, FLG_HAS_ECM, FLG_ANGRY, FLG_FIRING } = typesMod;
  const { SHIP_DATA } = shipDataMod;
  const {
    create_universe_object,
    step_hyperspace_countdown,
    should_tick_hyperspace_countdown,
    get_hyperspace_start_countdown,
    HYPER_COUNTDOWN_TICKS,
    GALACTIC_HYPER_COUNTDOWN_TICKS,
    HYPER_COUNTDOWN_MODE_INSTANT,
    HYPER_COUNTDOWN_MODE_15SEC,
    HYPER_COUNTDOWN_MODE_CLASSIC,
  } = spaceMod;
  const {
    create_cougar,
    random_encounter,
    tactics,
    COUGAR_BRAVERY,
    COUGAR_VELOCITY,
  } = swatMod;
  const { DEFAULT_GAME_SETTINGS, sanitizeSettings } = storageMod;

  // 1. Cougar shipdata.c combat stats
  assert.equal(SHIP_DATA[ShipType.COUGAR].energy, 252);
  assert.equal(SHIP_DATA[ShipType.COUGAR].velocity, 40);
  assert.equal(SHIP_DATA[ShipType.COUGAR].missiles, 4);
  assert.equal(SHIP_DATA[ShipType.COUGAR].laserStrength, 26);

  // 2. create_cougar preserves FLG_POLICE | FLG_CLOAKED | FLG_HAS_ECM and prevents duplicates
  const cUniv = [];
  assert.equal(create_cougar(cUniv), 0);
  assert.equal(cUniv.length, 1);
  assert.equal(cUniv[0].type, ShipType.COUGAR);
  assert.ok(
    (cUniv[0].flags & (FLG_POLICE | FLG_CLOAKED | FLG_HAS_ECM)) ===
      (FLG_POLICE | FLG_CLOAKED | FLG_HAS_ECM)
  );
  assert.equal(cUniv[0].bravery, COUGAR_BRAVERY);
  assert.equal(cUniv[0].velocity, COUGAR_VELOCITY);
  assert.equal(create_cougar(cUniv), -1);
  assert.equal(cUniv.length, 1);

  // 3. random_encounter roll 136 spawns Cougar when (planetZ & 0x3e) == 0, else Thargoid
  const cougarEnc = [];
  random_encounter(cougarEnc, false, { currentCargo: new Array(17).fill(0), legalStatus: 0 }, { planetZ: 0 }, () => 136);
  assert.ok(cougarEnc.some(u => u.type === ShipType.COUGAR));

  const thargoidEnc = [];
  random_encounter(thargoidEnc, false, { currentCargo: new Array(17).fill(0), legalStatus: 0 }, { planetZ: 0x04 }, () => 136);
  assert.ok(thargoidEnc.some(u => u.type === ShipType.THARGOID));

  // 4. playerCloaked suppresses Police auto-aggro and prevents angry ships from firing/launching missiles
  const police = create_universe_object(ShipType.VIPER, 0, 0, 1000);
  police.flags = FLG_POLICE;
  tactics(0, [police], 0, 200, { playerCloaked: true, rollFn: () => 0 });
  assert.equal(police.flags & FLG_ANGRY, 0, 'Cloaked player should not trigger Police auto-aggro');

  const angry = create_universe_object(ShipType.COBRA3_LONE, 0, 0, 400);
  angry.flags = FLG_ANGRY;
  angry.energy = 20;
  angry.missiles = 2;
  const angryUniv = [angry];
  tactics(0, angryUniv, 0, 0, { playerCloaked: true, rollFn: () => 250 });
  assert.equal(angry.flags & FLG_FIRING, 0, 'Angry ships must not fire at a cloaked player');
  assert.equal(angryUniv.length, 1, 'Angry ships must not launch missiles at a cloaked player');
  assert.ok(angry.rotz !== 0, 'Angry ships tumble randomly while losing lock on a cloaked player');

  // 5. Hyperspace countdown helpers & settings
  assert.equal(DEFAULT_GAME_SETTINGS.hyperCountdown, HYPER_COUNTDOWN_MODE_15SEC);
  assert.equal(sanitizeSettings({ hyperCountdown: 0 }).hyperCountdown, 0);
  assert.equal(sanitizeSettings({ hyperCountdown: 2 }).hyperCountdown, 2);
  assert.equal(sanitizeSettings({ hyperCountdown: 99 }).hyperCountdown, 1);
  assert.equal(sanitizeSettings({ hyperCountdown: -5 }).hyperCountdown, 1);

  assert.equal(get_hyperspace_start_countdown(false, HYPER_COUNTDOWN_MODE_INSTANT), 0);
  assert.equal(get_hyperspace_start_countdown(false, HYPER_COUNTDOWN_MODE_15SEC), HYPER_COUNTDOWN_TICKS);
  assert.equal(get_hyperspace_start_countdown(true, HYPER_COUNTDOWN_MODE_CLASSIC), GALACTIC_HYPER_COUNTDOWN_TICKS);

  assert.equal(should_tick_hyperspace_countdown(HYPER_COUNTDOWN_MODE_INSTANT, 0, 1), true);
  assert.equal(should_tick_hyperspace_countdown(HYPER_COUNTDOWN_MODE_15SEC, 0, 19), false);
  assert.equal(should_tick_hyperspace_countdown(HYPER_COUNTDOWN_MODE_15SEC, 0, 20), true);
  assert.equal(should_tick_hyperspace_countdown(HYPER_COUNTDOWN_MODE_CLASSIC, 2, 1), false);
  assert.equal(should_tick_hyperspace_countdown(HYPER_COUNTDOWN_MODE_CLASSIC, 4, 1), true);

  assert.deepEqual(step_hyperspace_countdown(15), { nextCountdown: 14, complete: false });
  assert.deepEqual(step_hyperspace_countdown(1), { nextCountdown: 0, complete: false });
  assert.deepEqual(step_hyperspace_countdown(0), { nextCountdown: 0, complete: true });
});

test('check_missiles cleanup and set_commander_name sanitization match original C rules', () => {
  const { ShipType, FLG_DEAD } = typesMod;
  const { create_universe_object } = spaceMod;
  const { check_missiles, explode_object } = swatMod;
  const { set_commander_name, MAX_COMMANDER_NAME_LENGTH } = storageMod;

  // 1. check_missiles disarms player lock and marks only missiles tracking `un` as FLG_DEAD
  const targetA = create_universe_object(ShipType.COBRA3_LONE, 0, 0, 800);
  const targetB = create_universe_object(ShipType.SIDEWINDER, 200, 0, 900);
  const mOnA = create_universe_object(ShipType.MISSILE, 0, 0, 400);
  mOnA.target = 0;
  const mOnB = create_universe_object(ShipType.MISSILE, 100, 0, 450);
  mOnB.target = 1;
  const mOnPlayer = create_universe_object(ShipType.MISSILE, 0, 0, 500);
  mOnPlayer.target = -1;
  const univ = [targetA, targetB, mOnA, mOnB, mOnPlayer];

  let targetLostCalled = false;
  const res = check_missiles(0, univ, 0, () => {
    targetLostCalled = true;
  });
  assert.equal(res.targetLost, true);
  assert.equal(res.invalidatedMissiles, 1);
  assert.equal(targetLostCalled, true);
  assert.ok((mOnA.flags & FLG_DEAD) !== 0, 'Missile tracking lost target must be marked FLG_DEAD');
  assert.equal(mOnB.flags & FLG_DEAD, 0, 'Missile tracking another ship must stay live');
  assert.equal(mOnPlayer.flags & FLG_DEAD, 0, 'Missile tracking player (-1) must stay live');

  // 2. explode_object calls check_missiles automatically
  explode_object(1, univ);
  assert.ok((mOnB.flags & FLG_DEAD) !== 0, 'explode_object must mark tracking missiles FLG_DEAD');

  // 3. set_commander_name strips paths, stops at first non-alnum, uppercases, caps at 31 chars
  assert.equal(MAX_COMMANDER_NAME_LENGTH, 31);
  assert.equal(set_commander_name('jameson.nkc'), 'JAMESON');
  assert.equal(set_commander_name('  /saves/ace42.nkc  '), 'ACE42');
  assert.equal(set_commander_name('C:\\elite\\viper_one.nkc'), 'VIPER');
  assert.equal(set_commander_name('a'.repeat(40)), 'A'.repeat(31));
  assert.equal(set_commander_name('   '), '');
  assert.equal(set_commander_name('!@#invalid'), '');
});

test('launch_loot maxLoot table, create_trader spawn attributes, and classic/generous hitbox toggle', () => {
  const { ShipType, Screen, FLG_HAS_ECM } = typesMod;
  const { create_universe_object } = spaceMod;
  const {
    launch_loot,
    explode_object,
    create_trader,
    check_target,
    LOOT_DROP_ROLL_LIMIT,
    HITBOX_SCALE_CLASSIC,
    HITBOX_SCALE_GENEROUS,
  } = swatMod;
  const { SHIP_DATA } = shipDataMod;
  const { DEFAULT_GAME_SETTINGS, sanitizeSettings, HITBOX_MODE_LABELS } = storageMod;

  // 1. launch_loot rocks drop roll & 3 fragments regardless of >= 128
  const rockUniv = [create_universe_object(ShipType.ASTEROID, 0, 0, 1000)];
  assert.equal(launch_loot(0, ShipType.ROCK, rockUniv, () => 255), 3);
  assert.equal(rockUniv.slice(1).filter(o => o.type === ShipType.ROCK).length, 3);

  // 2. Non-rock loot returns 0 when roll >= LOOT_DROP_ROLL_LIMIT (128)
  const gatedUniv = [create_universe_object(ShipType.ANACONDA, 0, 0, 1000)];
  assert.equal(LOOT_DROP_ROLL_LIMIT, 128);
  assert.equal(launch_loot(0, ShipType.CARGO, gatedUniv, () => 128), 0);
  assert.equal(gatedUniv.length, 1);

  // 3. Non-rock loot masks roll by SHIP_DATA[type].maxLoot & 15
  assert.equal(SHIP_DATA[ShipType.VIPER].maxLoot, 0);
  assert.equal(SHIP_DATA[ShipType.COBRA3].maxLoot, 3);
  assert.equal(SHIP_DATA[ShipType.PYTHON].maxLoot, 5);
  assert.equal(SHIP_DATA[ShipType.ANACONDA].maxLoot, 7);

  const viperUniv = [create_universe_object(ShipType.VIPER, 0, 0, 1000)];
  assert.equal(launch_loot(0, ShipType.CARGO, viperUniv, () => 127), 0);

  const cobraUniv = [create_universe_object(ShipType.COBRA3, 0, 0, 1000)];
  assert.equal(launch_loot(0, ShipType.CARGO, cobraUniv, () => 127), 3);

  const anacondaUniv = [create_universe_object(ShipType.ANACONDA, 0, 0, 1000)];
  assert.equal(launch_loot(0, ShipType.ALLOY, anacondaUniv, () => 127), 7);

  // explode_object dispatches launch_loot for ships (alloy + cargo)
  const expUniv = [create_universe_object(ShipType.COBRA3, 0, 0, 1000)];
  explode_object(0, expUniv, undefined, () => 3);
  assert.equal(expUniv.slice(1).filter(o => o.type === ShipType.ALLOY).length, 3);
  assert.equal(expUniv.slice(1).filter(o => o.type === ShipType.CARGO).length, 3);

  // 4. create_trader spawns COBRA3..ANACONDA facing -Z with classic roll/vel/bravery/ECM
  const tRolls = [2, 35, 13]; // type=COBRA3+2 (BOA), rnd=35 (odd => ECM), rotz=13&7=5
  let ti = 0;
  const traderUniv = [];
  const tIdx = create_trader(traderUniv, () => tRolls[ti++] ?? 0);
  assert.equal(tIdx, 0);
  const trader = traderUniv[0];
  assert.equal(trader.type, ShipType.COBRA3 + 2);
  assert.equal(trader.rotmat[0].x, -1.0);
  assert.equal(trader.rotmat[2].z, -1.0);
  assert.equal(trader.rotz, 5);
  assert.equal(trader.velocity, (35 & 31) | 16);
  assert.equal(trader.bravery, 35 / 2);
  assert.ok((trader.flags & FLG_HAS_ECM) !== 0);

  // Even rnd => no ECM added (unless already set)
  const tEvenRolls = [0, 34, 2];
  let ei = 0;
  const traderEvenUniv = [];
  create_trader(traderEvenUniv, () => tEvenRolls[ei++] ?? 0);
  assert.equal(traderEvenUniv[0].flags & FLG_HAS_ECM, 0);

  // 5. check_target respects Classic (1.0x) vs Generous (1.4x) hitbox scale
  const size = SHIP_DATA[ShipType.COBRA3_LONE].size;
  const xEdge = Math.sqrt(size * 1.2);
  const targetUniv = [create_universe_object(ShipType.COBRA3_LONE, xEdge, 0, 1000)];
  assert.equal(HITBOX_SCALE_CLASSIC, 1.0);
  assert.equal(HITBOX_SCALE_GENEROUS, 1.4);
  assert.equal(check_target(targetUniv, 0, Screen.FRONT_VIEW, HITBOX_SCALE_CLASSIC), -1);
  assert.equal(check_target(targetUniv, 0, Screen.FRONT_VIEW, HITBOX_SCALE_GENEROUS), 0);

  // 6. classicHitbox setting defaults to false (Generous) and sanitizes cleanly
  assert.deepEqual(HITBOX_MODE_LABELS, ['Generous', 'Classic']);
  assert.equal(DEFAULT_GAME_SETTINGS.classicHitbox, false);
  assert.equal(sanitizeSettings({ classicHitbox: true }).classicHitbox, true);
  assert.equal(sanitizeSettings({ classicHitbox: 'yes' }).classicHitbox, false);
});

test('projectScannerBlip covers mass-lock bubble, clamps altitude, and reveals firing cloaked ships', () => {
  const { ShipType, FLG_DEAD, FLG_CLOAKED, FLG_FIRING } = typesMod;
  const { create_universe_object, projectScannerBlip, LOCAL_BUBBLE_RADIUS } = spaceMod;

  const bounds = { cx: 256, cy: 85, rx: 136, ry: 44 };

  // 1. Close ship straight ahead renders inside well (not rim-clamped)
  const near = create_universe_object(ShipType.COBRA3_LONE, 0, 0, 12000);
  const nearProj = projectScannerBlip(near, bounds);
  assert.ok(nearProj);
  assert.equal(nearProj.outOfRange, false);
  assert.equal(nearProj.isMassLocking, true);
  assert.ok(nearProj.screenZ < bounds.cy, 'Ahead ship (+Z) should plot above scanner center');

  // 2. Ship far beyond old 15,360 clip (40,000 units ahead, still <= 57,344 mass-lock bubble)
  const farAhead = create_universe_object(ShipType.PYTHON, 0, 0, 40000);
  const farProj = projectScannerBlip(farAhead, bounds);
  assert.ok(farProj, 'Mass-locking ship inside 57,344 must be visible on scanner rim');
  assert.equal(farProj.outOfRange, true);
  assert.equal(farProj.isMassLocking, true);
  assert.ok(farProj.screenZ < bounds.cy);

  // 3. Diagonal far mass-locking ship (-35000, 0, +20000) stays inside ellipse bezel on front-left rim
  const diag = create_universe_object(ShipType.SIDEWINDER, -35000, 0, 20000);
  const diagProj = projectScannerBlip(diag, bounds);
  assert.ok(diagProj);
  assert.equal(diagProj.outOfRange, true);
  assert.ok(diagProj.screenX < bounds.cx);
  assert.ok(diagProj.screenZ < bounds.cy);
  const norm = Math.hypot((diagProj.screenX - bounds.cx) / bounds.rx, (diagProj.screenZ - bounds.cy) / bounds.ry);
  assert.ok(norm <= 0.93, `Rim blip norm (${norm}) must stay inside scanner bezel`);

  // 4. Ship outside LOCAL_BUBBLE_RADIUS (> 57,344) is hidden
  const beyond = create_universe_object(ShipType.COBRA3, 0, 0, LOCAL_BUBBLE_RADIUS + 100);
  assert.equal(projectScannerBlip(beyond, bounds), null);

  // 5. Cloaked ship hidden unless FLG_FIRING is set; dead ship always hidden
  const cougar = create_universe_object(ShipType.COUGAR, 0, 0, 5000);
  cougar.flags = FLG_CLOAKED;
  assert.equal(projectScannerBlip(cougar, bounds), null);
  cougar.flags = FLG_CLOAKED | FLG_FIRING;
  assert.ok(projectScannerBlip(cougar, bounds));
  cougar.flags |= FLG_DEAD;
  assert.equal(projectScannerBlip(cougar, bounds), null);

  // 6. Extreme altitude (+40,000 Y) stays clamped inside scanner ellipse
  const highAlt = create_universe_object(ShipType.VIPER, 0, 40000, 5000);
  const highProj = projectScannerBlip(highAlt, bounds);
  assert.ok(highProj);
  assert.ok(highProj.screenH >= bounds.cy - bounds.ry && highProj.screenH <= bounds.cy + bounds.ry);
});

test('formatHudMessage wraps long red HUD banners into balanced two-line phrases', () => {
  const { formatHudMessage } = spaceMod;

  // Short messages remain a single crisp line
  assert.equal(formatHudMessage('MASS LOCKED: SHIP'), 'MASS LOCKED: SHIP');
  assert.equal(formatHudMessage('HYPERSPACE ABORTED'), 'HYPERSPACE ABORTED');

  // Explicit newlines are preserved
  assert.equal(
    formatHudMessage('STATION DETECTED\nAUTO-TRACKING'),
    'STATION DETECTED\nAUTO-TRACKING'
  );

  // Natural separators (' — ', ' - ') split cleanly without trailing dashes or orphan words
  assert.equal(
    formatHudMessage('NO TARGET PLANET — SELECT ON CHART'),
    'NO TARGET PLANET\nSELECT ON CHART'
  );
  assert.equal(
    formatHudMessage('DOCKING CLEARED - ALIGN SLOT'),
    'DOCKING CLEARED\nALIGN SLOT'
  );
  assert.equal(
    formatHudMessage('LOW ENERGY — CLOAK UNAVAILABLE'),
    'LOW ENERGY\nCLOAK UNAVAILABLE'
  );
  assert.equal(
    formatHudMessage('ENERGY BOMB NOT FITTED — BUY AT STATION'),
    'ENERGY BOMB NOT FITTED\nBUY AT STATION'
  );

  // Unseparated long messages split near character midpoint (no lone orphan words)
  assert.equal(
    formatHudMessage('CLOAKED COUGAR DETECTED!'),
    'CLOAKED COUGAR\nDETECTED!'
  );
  assert.equal(
    formatHudMessage('INSUFFICIENT FUEL (NEED 4.2 LY)'),
    'INSUFFICIENT FUEL\n(NEED 4.2 LY)'
  );
  assert.equal(formatHudMessage('   '), '');
});

test('fpsLimit setting and shouldRenderFrame frame-rate limiter behave as expected', () => {
  const { FPS_LIMIT_VALUES, FPS_LIMIT_LABELS, DEFAULT_GAME_SETTINGS, sanitizeSettings } = storageMod;
  const { shouldRenderFrame } = spaceMod;

  assert.deepEqual([...FPS_LIMIT_VALUES], [60, 45, 30, 20, 15]);
  assert.deepEqual([...FPS_LIMIT_LABELS], ['60 FPS', '45 FPS', '30 FPS', '20 FPS', '15 FPS']);
  assert.equal(DEFAULT_GAME_SETTINGS.fpsLimit, 0);

  assert.equal(sanitizeSettings({ fpsLimit: 2 }).fpsLimit, 2);
  assert.equal(sanitizeSettings({ fpsLimit: 99 }).fpsLimit, 0);
  assert.equal(sanitizeSettings({ fpsLimit: -1 }).fpsLimit, 0);

  // First frame always renders
  assert.equal(shouldRenderFrame(100, 0, 30), true);
  assert.equal(shouldRenderFrame(100, -5, 15), true);

  // 60 FPS allows ~16.6ms intervals with 1ms tolerance
  assert.equal(shouldRenderFrame(1016, 1000, 60), true);
  assert.equal(shouldRenderFrame(1010, 1000, 60), false);

  // 30 FPS skips 20ms, renders at 33ms
  assert.equal(shouldRenderFrame(1020, 1000, 30), false);
  assert.equal(shouldRenderFrame(1033, 1000, 30), true);

  // 20 FPS skips 40ms, renders at 50ms
  assert.equal(shouldRenderFrame(1040, 1000, 20), false);
  assert.equal(shouldRenderFrame(1050, 1000, 20), true);

  // 15 FPS skips 60ms, renders at 67ms
  assert.equal(shouldRenderFrame(1060, 1000, 15), false);
  assert.equal(shouldRenderFrame(1067, 1000, 15), true);
});

test('chart zoom slider logarithmic mapping covers full mouse-wheel range', () => {
  const { chartScaleToZoomRatio, chartZoomRatioToScale } = planetMod;

  const minY = 2.9;
  const maxY = 17.4;

  // Endpoints map cleanly to 0 and 1
  assert.equal(chartScaleToZoomRatio(minY, minY, maxY), 0);
  assert.equal(chartScaleToZoomRatio(maxY, minY, maxY), 1);
  assert.equal(chartZoomRatioToScale(0, minY, maxY), minY);
  assert.ok(Math.abs(chartZoomRatioToScale(1, minY, maxY) - maxY) < 1e-9);

  // Clamping out-of-range inputs
  assert.equal(chartScaleToZoomRatio(0.5, minY, maxY), 0);
  assert.equal(chartScaleToZoomRatio(999, minY, maxY), 1);
  assert.equal(chartZoomRatioToScale(-0.2, minY, maxY), minY);
  assert.ok(Math.abs(chartZoomRatioToScale(1.4, minY, maxY) - maxY) < 1e-9);

  // Round-trip across arbitrary zoom levels (geometric mean at midpoint 0.5)
  const midScale = chartZoomRatioToScale(0.5, minY, maxY);
  assert.ok(Math.abs(midScale - Math.sqrt(minY * maxY)) < 1e-9);
  for (const r of [0, 0.15, 0.35, 0.5, 0.72, 0.9, 1]) {
    const s = chartZoomRatioToScale(r, minY, maxY);
    assert.ok(Math.abs(chartScaleToZoomRatio(s, minY, maxY) - r) < 1e-9);
  }
});

