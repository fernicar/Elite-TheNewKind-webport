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
  assert.equal(findRow('Planet / Sun Mass Lock'), `< ${spaceMod.PLANET_MASS_LOCK_DIST}`);
  assert.equal(findRow('Local Ship/Station Bubble'), `<= ${spaceMod.LOCAL_BUBBLE_RADIUS}`);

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

