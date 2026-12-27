import {
  UniverseObject, ShipType, Vector3, FLG_DEAD, FLG_REMOVE, FLG_INACTIVE,
  FLG_ANGRY, FLG_FLY_TO_PLANET, FLG_FLY_TO_STATION, FLG_HAS_ECM, FLG_HOSTILE,
  FLG_FIRING, FLG_EXPLOSION, FLG_SLOW, FLG_BOLD, FLG_POLICE, FLG_CLOAKED,
  Commander, Unit, StockItem, Equipment, LaserType, Screen
} from '../types';
import { unit_vector, vector_dot_product, create_init_matrix } from './vector';
import { rand255, randint } from './random';
import { create_universe_object, transform_for_view } from './space';
import { SHIP_DATA } from '../data/shipData';
import { soundManager, Snd } from './sound';
import { auto_pilot_ship } from './pilot';
import { carrying_contraband } from './trade';
import { ALIEN_ITEMS_IDX } from '../constants';

const CNT2 = 0.223;
export const PLANET_LANDING_RADIUS = 25500;
export const FUEL_SCOOP_BUTTON_RANGE = 650;
export const SUN_SCOOP_MAX_DISTANCE = 65000;
export const SUN_SCOOP_MIN_CABIN_TEMP = 140;
export const PASSIVE_SUN_SCOOP_MIN_TEMP = 224;
export const LEGAL_AGGRO_THRESHOLD = 64;
export const LEGAL_FUGITIVE_VIPER_PENALTY = 64;
export const ECM_VIPER_THRESHOLD = 245;
export const STATION_MAX_VIPERS = 4;
export const STATION_VIPER_SPAWN_THRESHOLD = 240;
export const SHUTTLE_SPAWN_THRESHOLD = 253;
export const LASER_OVERHEAT_TEMP = 242;
export const MAX_FUEL_LEVEL = 70;
export const LOW_ENERGY_ESCAPE_DIVISOR = 8;
export const FLG_SLOW_ACTIVE_MAX = 50;
export const ASTEROID_SPAWN_CHANCE = 35;
export const ASTEROID_MAX_COUNT = 3;
export const HERMIT_SPAWN_THRESHOLD = 253;
export const GOV_ENCOUNTER_MAX_ROLL = 90;
export const LONE_HUNTER_THRESHOLD = 100;
export const PIRATE_PACK_SPREAD = 320;
export const CONSTRICTOR_GALAXY = 1;
export const CONSTRICTOR_PLANET_D = 144;
export const CONSTRICTOR_PLANET_B = 33;
export const THARGOID_ESCORT_THRESHOLD = 64;
export const THARGOID_MISSION_SPAWN_THRESHOLD = 200;
export const RANDOM_THARGOID_ROLL = 136;
export const NPC_ECM_JAM_THRESHOLD = 16;
export const WITCHSPACE_MAX_SWARM = 4;
export const INCOMING_MISSILE_ROLL_MASK = 31;
export const CONSTRICTOR_DAMAGE_DIVISOR = 4;
export const COUGAR_BRAVERY = 121;
export const COUGAR_VELOCITY = 18;
export const CLOAK_ENERGY_DRAIN_PER_TICK = 0.25;
export const CLOAK_MIN_ENERGY = 10;

// Exact initial_flags[NO_OF_SHIPS + 1] table from original swat.c:53-89
export const INITIAL_FLAGS: Partial<Record<ShipType, number>> = {
  [ShipType.ESCAPE_CAPSULE]: FLG_SLOW | FLG_FLY_TO_PLANET,
  [ShipType.ALLOY]: FLG_INACTIVE,
  [ShipType.CARGO]: FLG_INACTIVE,
  [ShipType.BOULDER]: FLG_INACTIVE,
  [ShipType.ASTEROID]: FLG_INACTIVE,
  [ShipType.ROCK]: FLG_INACTIVE,
  [ShipType.SHUTTLE]: FLG_FLY_TO_PLANET | FLG_SLOW,
  [ShipType.TRANSPORTER]: FLG_FLY_TO_PLANET | FLG_SLOW,
  [ShipType.ANACONDA]: FLG_SLOW,
  [ShipType.HERMIT]: FLG_SLOW,
  [ShipType.VIPER]: FLG_BOLD | FLG_POLICE,
  [ShipType.SIDEWINDER]: FLG_BOLD | FLG_ANGRY,
  [ShipType.MAMBA]: FLG_BOLD | FLG_ANGRY,
  [ShipType.KRAIT]: FLG_BOLD | FLG_ANGRY,
  [ShipType.ADDER]: FLG_BOLD | FLG_ANGRY,
  [ShipType.GECKO]: FLG_BOLD | FLG_ANGRY,
  [ShipType.COBRA1]: FLG_BOLD | FLG_ANGRY,
  [ShipType.WORM]: FLG_SLOW | FLG_ANGRY,
  [ShipType.COBRA3_LONE]: FLG_BOLD | FLG_ANGRY,
  [ShipType.ASP2]: FLG_BOLD | FLG_ANGRY,
  [ShipType.PYTHON_LONE]: FLG_BOLD | FLG_ANGRY,
  [ShipType.FER_DE_LANCE]: FLG_POLICE,
  [ShipType.MORAY]: FLG_BOLD | FLG_ANGRY,
  [ShipType.THARGOID]: FLG_BOLD | FLG_ANGRY,
  [ShipType.THARGLET]: FLG_ANGRY,
  [ShipType.CONSTRICTOR]: FLG_ANGRY,
  [ShipType.COUGAR]: FLG_POLICE | FLG_CLOAKED,
};

// --- Authentic 3D AI Tracking (ported from swat.c) ---

function track_object(ship: UniverseObject, direction: number, nvec: Vector3): void {
  const rat = 3;
  const rat2 = 0.111;

  let dir = vector_dot_product(nvec, ship.rotmat[1]);

  if (direction < -0.861) {
    ship.rotx = dir < 0 ? 7 : -7;
    ship.rotz = 0;
    return;
  }

  ship.rotx = 0;
  if (Math.abs(dir) * 2 >= rat2) {
    ship.rotx = dir < 0 ? rat : -rat;
  }

  if (Math.abs(ship.rotz) < 16) {
    dir = vector_dot_product(nvec, ship.rotmat[0]);
    ship.rotz = 0;
    if (Math.abs(dir) * 2 > rat2) {
      ship.rotz = dir < 0 ? rat : -rat;
      if (ship.rotx < 0) ship.rotz = -ship.rotz;
    }
  }
}

// --- Spawning Logic ---

export function create_other_ship(type: ShipType, universe: UniverseObject[]): number {
  const rotmat = create_init_matrix();

  const z = 12000;
  let x = 1000 + (randint() & 8191);
  let y = 1000 + (randint() & 8191);

  if (rand255() > 127) x = -x;
  if (rand255() > 127) y = -y;

  const newShip = create_universe_object(type, x, y, z, rotmat);
  newShip.flags = INITIAL_FLAGS[type] ?? 0;
  const data = SHIP_DATA[type];
  if (data) {
    newShip.energy = data.energy;
    newShip.missiles = data.missiles;
  }

  universe.push(newShip);
  return universe.length - 1;
}

export function launch_enemy(
  un: number,
  type: ShipType,
  flags: number,
  bravery: number,
  universe: UniverseObject[]
): void {
  const parent = universe[un];
  if (!parent) return;

  const newShip = create_universe_object(
    type,
    parent.location.x,
    parent.location.y,
    parent.location.z,
    parent.rotmat
  );

  newShip.rotx = parent.rotx;
  newShip.rotz = parent.rotz;
  newShip.flags = INITIAL_FLAGS[type] ?? 0;

  const data = SHIP_DATA[type];
  if (data) {
    newShip.energy = data.energy;
    newShip.missiles = data.missiles;
  }

  if (parent.type === ShipType.CORIOLIS || parent.type === ShipType.DODEC) {
    newShip.velocity = 32;
    newShip.location.x += newShip.rotmat[2].x * 200;
    newShip.location.y += newShip.rotmat[2].y * 200;
    newShip.location.z += newShip.rotmat[2].z * 200;
  }

  newShip.flags |= flags;
  // Original swat.c:252-253 (ns->rotz /= 2; ns->rotz *= 2;): truncates -127 -> -126
  // so launched ships smoothly damp out their inherited station spin instead of spinning forever.
  newShip.rotz = Math.trunc(newShip.rotz / 2) * 2;
  newShip.bravery = bravery;

  if (type === ShipType.CARGO || type === ShipType.ALLOY || type === ShipType.ROCK) {
    newShip.rotz = ((rand255() * 2) & 255) - 128;
    newShip.rotx = ((rand255() * 2) & 255) - 128;
    newShip.velocity = rand255() & 15;
  }

  universe.push(newShip);
}

export function make_angry(ship: UniverseObject): void {
  if (ship.flags & FLG_INACTIVE) return;
  if (ship.type === ShipType.CORIOLIS || ship.type === ShipType.DODEC) {
    ship.flags |= FLG_ANGRY;
    return;
  }
  if (ship.type > ShipType.ROCK) {
    ship.rotx = 4;
    ship.acceleration = 2;
    ship.flags |= FLG_ANGRY;
  }
}

function launch_shuttle(un: number, universe: UniverseObject[]): void {
  let n_transporter = 0;
  let n_shuttle = 0;

  for (const obj of universe) {
    if (obj.type === ShipType.TRANSPORTER) n_transporter++;
    if (obj.type === ShipType.SHUTTLE) n_shuttle++;
  }

  if (n_transporter > 0 || n_shuttle > 0 || rand255() < SHUTTLE_SPAWN_THRESHOLD) return;

  const type = rand255() & 1 ? ShipType.SHUTTLE : ShipType.TRANSPORTER;
  launch_enemy(un, type, FLG_HAS_ECM | FLG_FLY_TO_PLANET, 113, universe);
}

// --- Interaction Logic ---

export function isDebrisScoreObject(type: ShipType): boolean {
  return (
    type === ShipType.CARGO ||
    type === ShipType.ALLOY ||
    type === ShipType.ROCK ||
    type === ShipType.BOULDER
  );
}

export function calculateKillScoreAward(
  type: ShipType,
  combatKillScore: number = 1,
  debrisKillScore: number = 0
): number {
  if (
    type <= 0 ||
    type === ShipType.CORIOLIS ||
    type === ShipType.DODEC ||
    type === ShipType.PLAYER
  ) {
    return 0;
  }
  return isDebrisScoreObject(type) ? debrisKillScore : combatKillScore;
}

export function didCrossRankMilestone(prevScore: number, nextScore: number, step: number = 256): boolean {
  return nextScore > prevScore && Math.floor(nextScore / step) > Math.floor(prevScore / step);
}

export function evaluateLaserDamage(
  targetType: ShipType,
  laserType: LaserType,
  baseDamage: number
): { damage: number; blockedByConstrictorShield: boolean } {
  if (targetType === ShipType.CORIOLIS || targetType === ShipType.DODEC) {
    return { damage: 0, blockedByConstrictorShield: false };
  }
  if (targetType === ShipType.CONSTRICTOR || targetType === ShipType.COUGAR) {
    if (laserType !== LaserType.MILITARY) {
      return { damage: 0, blockedByConstrictorShield: true };
    }
    return {
      damage: Math.max(1, Math.floor(baseDamage / CONSTRICTOR_DAMAGE_DIVISOR)),
      blockedByConstrictorShield: false,
    };
  }
  return { damage: baseDamage, blockedByConstrictorShield: false };
}

export interface CheckMissilesResult {
  targetLost: boolean;
  invalidatedMissiles: number;
}

/**
 * Ported from swat.c:check_missiles(int un).
 * Disarms player lock when the targeted ship is destroyed/removed and marks
 * any in-flight missiles tracking `un` with FLG_DEAD.
 */
export function check_missiles(
  un: number,
  universe: UniverseObject[],
  currentTargetIndex: number | null = null,
  onTargetLost?: () => void
): CheckMissilesResult {
  let targetLost = false;
  if (currentTargetIndex !== null && currentTargetIndex === un) {
    targetLost = true;
    onTargetLost?.();
  }

  let invalidatedMissiles = 0;
  for (let i = 0; i < universe.length; i++) {
    const obj = universe[i];
    if (obj && obj.type === ShipType.MISSILE && obj.target === un && !(obj.flags & FLG_DEAD)) {
      obj.flags |= FLG_DEAD;
      invalidatedMissiles++;
    }
  }

  return { targetLost, invalidatedMissiles };
}

export const LOOT_DROP_ROLL_LIMIT = 128; // swat.c:276 (cnt >= 128 returns no non-rock loot)

/**
 * Ported from swat.c:launch_loot(int un, int loot).
 * Rocks drop 0-3 fragments. Cargo/Alloy drops require roll < 128 (~50%) and
 * are masked by SHIP_DATA[type].maxLoot & 15.
 */
export function launch_loot(
  un: number,
  lootType: number,
  universe: UniverseObject[],
  rollFn: () => number = rand255
): number {
  const obj = universe[un];
  if (!obj) return 0;

  let cnt: number;
  if (lootType === ShipType.ROCK) {
    cnt = rollFn() & 3;
  } else {
    cnt = rollFn();
    if (cnt >= LOOT_DROP_ROLL_LIMIT) return 0;
    const maxLoot = SHIP_DATA[obj.type]?.maxLoot ?? 0;
    cnt &= maxLoot;
    cnt &= 15;
  }

  for (let i = 0; i < cnt; i++) {
    launch_enemy(un, lootType, 0, 0, universe);
  }
  return cnt;
}

export function explode_object(
  un: number,
  universe: UniverseObject[],
  onDestroyed?: (index: number, obj: UniverseObject) => void,
  rollFn: () => number = rand255
): void {
  const obj = universe[un];
  if (!obj || (obj.flags & FLG_DEAD)) return;

  soundManager.play(Snd.EXPLODE);

  obj.flags |= FLG_DEAD | FLG_EXPLOSION;
  obj.exp_delta = 18;
  obj.exp_seed = randint();

  check_missiles(un, universe);
  onDestroyed?.(un, obj);

  if (obj.type === ShipType.ASTEROID) {
    launch_loot(un, ShipType.ROCK, universe, rollFn);
  } else if (obj.type > ShipType.ROCK && obj.type !== ShipType.CORIOLIS && obj.type !== ShipType.DODEC) {
    launch_loot(un, ShipType.ALLOY, universe, rollFn);
    launch_loot(un, ShipType.CARGO, universe, rollFn);
  }
}

export function scoop_item(
  un: number,
  universe: UniverseObject[],
  commander: Commander,
  market: StockItem[],
  onMessage: (msg: string) => void,
  options?: { bypassGeometryCheck?: boolean }
): { damage: number; captured: boolean } {
  const obj = universe[un];
  if (!obj || (obj.flags & FLG_DEAD)) return { damage: 0, captured: false };
  if (obj.type === ShipType.MISSILE) return { damage: 0, captured: false };

  const hasScoop = commander.equipment.includes(Equipment.FUEL_SCOOPS);
  const cargoFull =
    commander.currentCargo.reduce((acc, qty, idx) => (market[idx].units === Unit.TONNES ? acc + qty : acc), 0) >=
    commander.cargoCapacity;

  const isScoopable = isScoopableType(obj.type, obj.flags);

  // Authentic Elite fuel scoop requires object to be in lower half (y < 20)
  const geometryBlocked = !options?.bypassGeometryCheck && obj.location.y >= 20;
  if (!hasScoop || cargoFull || !isScoopable || geometryBlocked) {
    explode_object(un, universe);
    const damage = Math.floor(obj.energy / 2) + 10;
    soundManager.play(Snd.CRASH);
    return { damage, captured: false };
  }

  if (obj.type === ShipType.CARGO) {
    const tradeIdx = rand255() & 7;
    commander.currentCargo[tradeIdx]++;
    onMessage(market[tradeIdx].name);
    obj.flags |= FLG_REMOVE;
    soundManager.play(Snd.BOOP);
    return { damage: 0, captured: true };
  }

  if (obj.type === ShipType.ALLOY) {
    commander.currentCargo[9]++;
    onMessage('Alloys');
    obj.flags |= FLG_REMOVE;
    soundManager.play(Snd.BOOP);
    return { damage: 0, captured: true };
  }

  if (obj.type === ShipType.ROCK) {
    commander.currentCargo[12]++;
    onMessage('Minerals');
    obj.flags |= FLG_REMOVE;
    soundManager.play(Snd.BOOP);
    return { damage: 0, captured: true };
  }

  if (obj.type === ShipType.ESCAPE_CAPSULE) {
    commander.currentCargo[3]++; // Slaves
    onMessage('Slaves');
    obj.flags |= FLG_REMOVE;
    soundManager.play(Snd.BOOP);
    return { damage: 0, captured: true };
  }

  if (obj.type === ShipType.THARGLET) {
    commander.currentCargo[ALIEN_ITEMS_IDX]++; // Alien Items (scoop_type 15 -> 16)
    onMessage('Alien Items');
    obj.flags |= FLG_REMOVE;
    soundManager.play(Snd.BOOP);
    return { damage: 0, captured: true };
  }

  explode_object(un, universe);
  return { damage: Math.floor(obj.energy / 2), captured: false };
}

// --- Missile Tactics (Authentic 3D) ---

export function missile_tactics(
  un: number,
  universe: UniverseObject[],
  ecmActive: boolean,
  options?: {
    rollFn?: () => number;
    onActivateNpcEcm?: () => void;
    onDestroy?: (index: number, obj: UniverseObject) => void;
  }
): void {
  const missile = universe[un];
  if (!missile || (missile.flags & FLG_DEAD)) return;

  if (ecmActive) {
    missile.flags |= FLG_DEAD | FLG_EXPLOSION;
    missile.exp_delta = 18;
    missile.exp_seed = randint();
    soundManager.play(Snd.EXPLODE);
    return;
  }

  let vec: Vector3;
  const targetIndex = missile.target;

  if (targetIndex === -1) {
    if (missile.distance < 256) {
      missile.flags |= FLG_DEAD | FLG_EXPLOSION;
      missile.exp_delta = 18;
      missile.exp_seed = randint();
      return;
    }
    vec = { ...missile.location };
  } else {
    const target = universe[targetIndex];
    if (!target || (target.flags & FLG_DEAD)) {
      missile.flags |= FLG_DEAD | FLG_EXPLOSION;
      missile.exp_delta = 18;
      missile.exp_seed = randint();
      return;
    }

    vec = {
      x: missile.location.x - target.location.x,
      y: missile.location.y - target.location.y,
      z: missile.location.z - target.location.z,
    };

    if (Math.abs(vec.x) < 256 && Math.abs(vec.y) < 256 && Math.abs(vec.z) < 256) {
      missile.flags |= FLG_DEAD | FLG_EXPLOSION;
      missile.exp_delta = 18;
      missile.exp_seed = randint();
      if (target.type !== ShipType.CORIOLIS && target.type !== ShipType.DODEC) {
        explode_object(targetIndex, universe, options?.onDestroy);
      } else {
        soundManager.play(Snd.EXPLODE);
      }
      return;
    }
  }

  const nvec = unit_vector(vec);
  nvec.x = -nvec.x;
  nvec.y = -nvec.y;
  nvec.z = -nvec.z;

  const direction = vector_dot_product(nvec, missile.rotmat[2]);
  track_object(missile, direction, nvec);

  if (direction <= -0.167) {
    missile.acceleration = -2;
  } else if (direction >= CNT2) {
    missile.acceleration = 3;
  } else {
    if (missile.velocity < 6) missile.acceleration = 3;
    else if (rand255() >= 200) missile.acceleration = -2;
  }

  // NPC ships & Thargoids carrying FLG_HAS_ECM can activate ECM against homing missiles (swat.c:571)
  if (targetIndex >= 0 && !ecmActive) {
    const target = universe[targetIndex];
    const rollFn = options?.rollFn ?? rand255;
    if (target && !(target.flags & FLG_DEAD) && (target.flags & FLG_HAS_ECM) && rollFn() < NPC_ECM_JAM_THRESHOLD) {
      options?.onActivateNpcEcm?.();
    }
  }
}

export function isScoopableType(type: ShipType, flags?: number): boolean {
  if (
    type === ShipType.CARGO ||
    type === ShipType.ALLOY ||
    type === ShipType.ROCK ||
    type === ShipType.ESCAPE_CAPSULE
  ) {
    return true;
  }
  if (type === ShipType.THARGLET) {
    return flags === undefined || (flags & (FLG_ANGRY | FLG_HOSTILE)) === 0;
  }
  return false;
}

export type FuelScoopDecision =
  | { action: 'BLOCKED'; message: string }
  | { action: 'SCOOP_SUN'; message: string; fuelGain: number }
  | { action: 'SCOOP_ITEM'; message: string; targetIdx: number };

/**
 * Evaluates the [SCOP] button in teaching order:
 * 1. No Fuel Scoops device fitted
 * 2. Neither in star-skimming proximity nor locked onto floating scoopable cargo/alloy/rock/pod
 * 3. No cargo bay space (or fuel tank already full for star-skimming)
 * 4. Target distance / nose-over-target alignment
 */
export function evaluate_fuel_scoop(
  universe: UniverseObject[],
  commander: Commander,
  market: StockItem[],
  targetIndex: number | null,
  cabinTemp: number = 30
): FuelScoopDecision {
  if (!commander.equipment.includes(Equipment.FUEL_SCOOPS)) {
    return { action: 'BLOCKED', message: 'NO FUEL SCOOPS FITTED' };
  }

  const target = targetIndex !== null ? universe[targetIndex] : undefined;
  const lockedScoopable =
    target &&
    !(target.flags & FLG_DEAD) &&
    isScoopableType(target.type, target.flags);

  if (!lockedScoopable) {
    const sun = universe.find(u => u.type === ShipType.SUN);
    const nearSun =
      Boolean(sun && sun.distance <= SUN_SCOOP_MAX_DISTANCE) ||
      cabinTemp >= SUN_SCOOP_MIN_CABIN_TEMP;

    if (nearSun) {
      if (commander.fuel >= 70) {
        return { action: 'BLOCKED', message: 'FUEL TANK ALREADY FULL' };
      }
      const fuelGain = Math.min(70 - commander.fuel, 10);
      return {
        action: 'SCOOP_SUN',
        message: `SCOOPING SOLAR FUEL (+${(fuelGain / 10).toFixed(1)} LY)`,
        fuelGain,
      };
    }

    return { action: 'BLOCKED', message: 'NOT NEAR STAR — LOCK FLOATING CARGO' };
  }

  const cargoUsed = commander.currentCargo.reduce(
    (acc, qty, idx) => (market[idx]?.units === Unit.TONNES ? acc + qty : acc),
    0
  );
  if (cargoUsed >= commander.cargoCapacity) {
    return { action: 'BLOCKED', message: 'NO CARGO SPACE — HOLD FULL' };
  }

  if (target.distance > FUEL_SCOOP_BUTTON_RANGE) {
    return {
      action: 'BLOCKED',
      message: `TOO FAR (${Math.round(target.distance)}) — FLY CLOSER`,
    };
  }

  if (target.location.y >= 20) {
    return { action: 'BLOCKED', message: 'PITCH UP — SCOOP IS UNDER BELLY' };
  }

  return {
    action: 'SCOOP_ITEM',
    message: 'SCOOPING...',
    targetIdx: targetIndex as number,
  };
}

// --- Main 3D AI Update (ported from swat.c tactics) ---

export interface TacticsOptions {
  ecmActive?: boolean;
  playerCloaked?: boolean;
  rollFn?: () => number;
  onIncomingMissile?: () => void;
}

export function tactics(
  un: number,
  universe: UniverseObject[],
  mcount: number,
  legalStatus: number = 0,
  options?: TacticsOptions
): void {
  const ship = universe[un];
  if (!ship) return;
  const type = ship.type;
  let flags = ship.flags;

  if (type === ShipType.PLANET || type === ShipType.SUN) return;
  if (flags & FLG_DEAD) return;
  if (flags & FLG_INACTIVE) return;
  if (type === ShipType.MISSILE) return;

  // Clear firing flag each AI cycle before deciding
  ship.flags &= ~FLG_FIRING;

  // Orphaned Thargons immediately lose AI control & weapon lock when all Thargoid carriers die,
  // drifting at half speed so Fuel Scoops can collect them as Alien Items (swat.c:648, trade.c:179).
  if (type === ShipType.THARGLET) {
    const hasMother = universe.some(u => u.type === ShipType.THARGOID && !(u.flags & FLG_DEAD));
    if (!hasMother) {
      ship.flags = 0;
      if (((un ^ mcount) & 7) === 0) {
        ship.velocity = Math.floor(ship.velocity / 2);
      }
      return;
    }
  }

  if (((un ^ mcount) & 7) !== 0) return;

  if (type === ShipType.CORIOLIS || type === ShipType.DODEC) {
    if (flags & FLG_ANGRY) {
      let vipers = 0;
      for (const o of universe) if (o.type === ShipType.VIPER && !(o.flags & FLG_DEAD)) vipers++;
      if (rand255() >= STATION_VIPER_SPAWN_THRESHOLD && vipers < STATION_MAX_VIPERS) {
        launch_enemy(un, ShipType.VIPER, FLG_ANGRY | FLG_HAS_ECM, 113, universe);
      }
      return;
    }
    launch_shuttle(un, universe);
    return;
  }

  if (type === ShipType.HERMIT) {
    if (rand255() > 200) {
      launch_enemy(un, ShipType.SIDEWINDER + (rand255() & 3), FLG_ANGRY | FLG_HAS_ECM, 113, universe);
      ship.flags |= FLG_INACTIVE;
    }
    return;
  }

  const maxEnergy = SHIP_DATA[type]?.energy ?? 100;
  if (ship.energy < maxEnergy) {
    ship.energy++;
  }

  if ((flags & FLG_ANGRY) === 0 && (flags & FLG_FLY_TO_PLANET)) {
    const planet = universe.find(u => u.type === ShipType.PLANET);
    if (planet) {
      const distToPlanet = Math.hypot(
        planet.location.x - ship.location.x,
        planet.location.y - ship.location.y,
        planet.location.z - ship.location.z
      );
      if (distToPlanet <= PLANET_LANDING_RADIUS) {
        // Shuttle/Transporter/Escape Pod completed planetary atmosphere entry & landing
        ship.flags |= FLG_REMOVE;
        return;
      }
    }
  }

  if (flags & FLG_SLOW) {
    if (rand255() > FLG_SLOW_ACTIVE_MAX) return;
  }

  if (flags & FLG_POLICE) {
    if (!options?.playerCloaked && legalStatus >= LEGAL_AGGRO_THRESHOLD) {
      flags |= FLG_ANGRY;
      ship.flags = flags;
    }
  }

  if ((flags & FLG_ANGRY) === 0) {
    if ((flags & FLG_FLY_TO_PLANET) || (flags & FLG_FLY_TO_STATION)) {
      auto_pilot_ship(ship, universe);
    }
    return;
  }

  // Player Cloaking Device hides player from hostile weapon locks, laser fire & missile launches
  if (options?.playerCloaked) {
    const roll = options?.rollFn ?? rand255;
    if (roll() >= 245) {
      let r = roll() | 0x68;
      if (r > 127) r = -(r & 127);
      ship.rotz = r;
    }
    return;
  }

  // Angry / Combat AI
  const hasStation = universe.some(
    u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
  );
  if (hasStation && (flags & FLG_BOLD) === 0) {
    ship.bravery = 0;
  }

  if (type === ShipType.ANACONDA) {
    if (rand255() > 200) {
      launch_enemy(un, rand255() > 100 ? ShipType.WORM : ShipType.SIDEWINDER, FLG_ANGRY | FLG_HAS_ECM, 113, universe);
      return;
    }
  }

  if (rand255() >= 250) {
    let r = rand255() | 0x68;
    if (r > 127) r = -(r & 127);
    ship.rotz = r;
  }

  if (ship.energy < maxEnergy / 2) {
    const rollFn = options?.rollFn ?? rand255;
    if (ship.energy < maxEnergy / LOW_ENERGY_ESCAPE_DIVISOR && rollFn() > 230 && type !== ShipType.THARGOID) {
      ship.flags &= ~FLG_ANGRY;
      ship.flags |= FLG_INACTIVE;
      launch_enemy(un, ShipType.ESCAPE_CAPSULE, 0, 126, universe);
      return;
    }

    // Thargoid carrier drone bay launches Thargons, while armed NPCs fire homing missiles (swat.c:764-776)
    if (
      ship.missiles > 0 &&
      !options?.ecmActive &&
      ship.missiles >= (rollFn() & INCOMING_MISSILE_ROLL_MASK)
    ) {
      ship.missiles--;
      if (type === ShipType.THARGOID) {
        launch_enemy(un, ShipType.THARGLET, FLG_ANGRY | FLG_HAS_ECM, ship.bravery, universe);
      } else {
        launch_enemy(un, ShipType.MISSILE, FLG_ANGRY, 126, universe);
        options?.onIncomingMissile?.();
      }
      return;
    }
  }

  const nvec = unit_vector(ship.location);
  let direction = vector_dot_product(nvec, ship.rotmat[2]);

  // direction <= -0.833 means ship's forward vector points toward the player (origin)
  if (ship.distance < 8192 && direction <= -0.833 && (SHIP_DATA[type]?.laserStrength ?? 0) > 0) {
    if (direction <= -0.917) {
      ship.flags |= FLG_FIRING | FLG_HOSTILE;
    } else {
      track_object(ship, -direction, { x: -nvec.x, y: -nvec.y, z: -nvec.z });
    }

    if (Math.abs(ship.location.z) < 768) {
      let r = rand255() & 0x87;
      if (r > 127) r = -(r & 127);
      ship.rotx = r;
      ship.acceleration = 3;
      return;
    }

    ship.acceleration = ship.distance < 8192 ? -1 : 3;
    return;
  }

  let attacking = false;
  let aimVec = { ...nvec };
  if (
    Math.abs(ship.location.z) >= 768 ||
    Math.abs(ship.location.x) >= 512 ||
    Math.abs(ship.location.y) >= 512
  ) {
    if (ship.bravery > (rand255() & 127)) {
      attacking = true;
      aimVec = { x: -nvec.x, y: -nvec.y, z: -nvec.z };
      direction = -direction;
    }
  }

  track_object(ship, direction, aimVec);

  if (attacking && ship.distance < 2048) {
    if (direction >= CNT2) {
      ship.acceleration = -1;
      return;
    }
  }

  if (direction <= -0.167) ship.acceleration = -1;
  else if (direction >= CNT2) ship.acceleration = 3;
  else {
    if (ship.velocity < 6) ship.acceleration = 3;
    else if (rand255() >= 200) ship.acceleration = -1;
  }
}

/**
 * Spawns a GalCop Police Viper interceptor in deep space when carrying contraband
 * or carrying an active Offender/Fugitive legal record (swat.c:check_for_cops).
 * Preserves INITIAL_FLAGS[VIPER] (FLG_BOLD | FLG_POLICE) instead of C's `=` overwrite bug,
 * and uses saturated addition for offense so legalStatus bits never cancel out.
 */
export function check_for_cops(
  universe: UniverseObject[],
  commander: Pick<Commander, 'currentCargo' | 'legalStatus'>,
  rollFn: () => number = rand255
): number {
  const hasViper = universe.some(u => u.type === ShipType.VIPER && !(u.flags & FLG_DEAD));
  let offense = carrying_contraband(commander) * 2;
  if (!hasViper) {
    offense = Math.min(255, offense + Math.max(0, commander.legalStatus));
  }

  if (rollFn() >= offense) return -1;

  const newship = create_other_ship(ShipType.VIPER, universe);
  if (newship !== -1) {
    // Preserve INITIAL_FLAGS (FLG_BOLD | FLG_POLICE) alongside FLG_ANGRY
    universe[newship].flags |= FLG_ANGRY;
    if (rollFn() > ECM_VIPER_THRESHOLD) {
      universe[newship].flags |= FLG_HAS_ECM;
    }
    universe[newship].bravery = ((rollFn() * 2) | 64) & 127;
  }
  return newship;
}

export interface EncounterContext {
  government?: number;
  mission?: number;
  galaxyNumber?: number;
  dockedPlanet?: { b: number; d: number };
  witchspace?: boolean;
  planetZ?: number;
}

export function has_active_hostiles(universe: UniverseObject[]): boolean {
  return universe.some(
    u => u.type > ShipType.ROCK && !(u.flags & FLG_DEAD) && (u.flags & (FLG_ANGRY | FLG_HOSTILE))
  );
}

/**
 * Ambient deep-space asteroid & rare Rock Hermit field check (swat.c:check_for_asteroids).
 */
export function check_for_asteroids(
  universe: UniverseObject[],
  rollFn: () => number = rand255
): number {
  const asteroidCount = universe.filter(
    u => u.type === ShipType.ASTEROID && !(u.flags & FLG_DEAD)
  ).length;
  if (rollFn() >= ASTEROID_SPAWN_CHANCE || asteroidCount >= ASTEROID_MAX_COUNT) return -1;

  const type = rollFn() > HERMIT_SPAWN_THRESHOLD ? ShipType.HERMIT : ShipType.ASTEROID;
  const newship = create_other_ship(type, universe);
  if (newship !== -1) {
    universe[newship].velocity = 8;
    universe[newship].rotz = rollFn() > 127 ? -127 : 127;
    universe[newship].rotx = 16;
  }
  return newship;
}

/**
 * Lone hunter / bounty hunter ambush, or the Constrictor mission encounter
 * at Orarra in Galaxy 2 (swat.c:create_lone_hunter). Preserves INITIAL_FLAGS via |= FLG_ANGRY.
 */
export function create_lone_hunter(
  universe: UniverseObject[],
  context?: EncounterContext,
  rollFn: () => number = rand255
): number {
  const hasConstrictor = universe.some(
    u => u.type === ShipType.CONSTRICTOR && !(u.flags & FLG_DEAD)
  );
  let type: ShipType;
  if (
    context?.mission === 1 &&
    context?.galaxyNumber === CONSTRICTOR_GALAXY &&
    context?.dockedPlanet?.d === CONSTRICTOR_PLANET_D &&
    context?.dockedPlanet?.b === CONSTRICTOR_PLANET_B &&
    !hasConstrictor
  ) {
    type = ShipType.CONSTRICTOR;
  } else {
    const rnd = rollFn();
    type = ShipType.COBRA3_LONE + (rnd & 3) + (rnd > 127 ? 1 : 0);
  }

  const newship = create_other_ship(type, universe);
  if (newship !== -1) {
    universe[newship].flags |= FLG_ANGRY;
    if (rollFn() > 200 || type === ShipType.CONSTRICTOR) {
      universe[newship].flags |= FLG_HAS_ECM;
    }
    universe[newship].bravery = ((rollFn() * 2) | 64) & 127;
  }
  return newship;
}

/**
 * Government-weighted pirate pack & lone hunter spawns (swat.c:check_for_others).
 * Staggers pack ships in a tight formation instead of overlapping at identical (x, y, z),
 * and preserves INITIAL_FLAGS via |= FLG_ANGRY.
 */
export function check_for_others(
  universe: UniverseObject[],
  government: number = 0,
  context?: EncounterContext,
  rollFn: () => number = rand255,
  intRollFn: () => number = randint
): number[] {
  const rnd = rollFn();
  if (government !== 0 && (rnd >= GOV_ENCOUNTER_MAX_ROLL || (rnd & 7) < government)) {
    return [];
  }

  if (rollFn() < LONE_HUNTER_THRESHOLD) {
    const loneIdx = create_lone_hunter(universe, context, rollFn);
    return loneIdx !== -1 ? [loneIdx] : [];
  }

  const rotmat = create_init_matrix();
  const zBase = 12000;
  let xBase = 1000 + (intRollFn() & 8191);
  let yBase = 1000 + (intRollFn() & 8191);
  if (rollFn() > 127) xBase = -xBase;
  if (rollFn() > 127) yBase = -yBase;

  const packCount = (rollFn() & 3) + 1;
  const spawned: number[] = [];

  for (let i = 0; i < packCount; i++) {
    const type = ShipType.SIDEWINDER + (rollFn() & rollFn() & 7);
    const ox = xBase + (i - (packCount - 1) / 2) * PIRATE_PACK_SPREAD;
    const oy = yBase + (i % 2 === 0 ? 180 : -180);
    const oz = zBase + i * 240;

    const ship = create_universe_object(type, ox, oy, oz, rotmat);
    ship.flags = (INITIAL_FLAGS[type] ?? 0) | FLG_ANGRY;
    const data = SHIP_DATA[type];
    if (data) {
      ship.energy = data.energy;
      ship.missiles = data.missiles;
    }
    if (rollFn() > ECM_VIPER_THRESHOLD) {
      ship.flags |= FLG_HAS_ECM;
    }
    ship.bravery = ((rollFn() * 2) | 64) & 127;
    universe.push(ship);
    spawned.push(universe.length - 1);
  }

  return spawned;
}

/**
 * Spawns a Thargoid warship with preserved INITIAL_FLAGS (FLG_BOLD | FLG_ANGRY | FLG_HAS_ECM)
 * and a ~75% chance of an initial Thargon drone escort (swat.c:create_thargoid).
 */
export function create_thargoid(
  universe: UniverseObject[],
  rollFn: () => number = rand255
): number {
  const newship = create_other_ship(ShipType.THARGOID, universe);
  if (newship !== -1) {
    universe[newship].flags |= FLG_ANGRY | FLG_HAS_ECM;
    universe[newship].bravery = 113;

    if (rollFn() > THARGOID_ESCORT_THRESHOLD) {
      launch_enemy(newship, ShipType.THARGLET, FLG_ANGRY | FLG_HAS_ECM, 96, universe);
    }
  }
  return newship;
}

/**
 * Spawns the rare cloaked Cougar warship (swat.c:create_cougar).
 * Fixes original C's commented-out FLG_CLOAKED and `=` overwrite of INITIAL_FLAGS[COUGAR]
 * (FLG_POLICE | FLG_CLOAKED), preserving stealth, ECM, and police faction flags.
 */
export function create_cougar(universe: UniverseObject[]): number {
  const hasCougar = universe.some(u => u.type === ShipType.COUGAR && !(u.flags & FLG_DEAD));
  if (hasCougar) return -1;

  const newship = create_other_ship(ShipType.COUGAR, universe);
  if (newship !== -1) {
    universe[newship].flags |= FLG_HAS_ECM | FLG_CLOAKED;
    universe[newship].bravery = COUGAR_BRAVERY;
    universe[newship].velocity = COUGAR_VELOCITY;
  }
  return newship;
}

/**
 * Ported from swat.c:create_trader(void).
 * Spawns a Cobra Mk III .. Anaconda trader facing the player with randomized
 * roll, velocity, bravery, and 50% ECM chance.
 */
export function create_trader(
  universe: UniverseObject[],
  rollFn: () => number = rand255
): number {
  const type = ShipType.COBRA3 + (rollFn() & 3);
  const un = create_other_ship(type, universe);
  if (un !== -1) {
    const rnd = rollFn();
    universe[un].rotmat[0].x = -1.0;
    universe[un].rotmat[2].z = -1.0;
    universe[un].rotz = rollFn() & 7;
    universe[un].velocity = (rnd & 31) | 16;
    universe[un].bravery = rnd / 2;
    if (rnd & 1) universe[un].flags |= FLG_HAS_ECM;
  }
  return un;
}

export function random_encounter(
  universe: UniverseObject[],
  docked: boolean,
  commander?: Pick<Commander, 'currentCargo' | 'legalStatus'>,
  context?: EncounterContext,
  rollFn: () => number = rand255
): void {
  if (docked || context?.witchspace) return;

  const hasStation = universe.some(
    u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
  );
  if (hasStation) return;

  // Limit active ships to avoid overcrowding
  const activeShips = universe.filter(u => u.type > 0 && !(u.flags & FLG_DEAD)).length;
  if (activeShips >= 6) return;

  // Rare deep-space Thargoid / Cloaked Cougar intercept roll (swat.c:1193-1201)
  if (rollFn() === RANDOM_THARGOID_ROLL) {
    if ((Math.trunc(context?.planetZ ?? 1) & 0x3e) !== 0) {
      create_thargoid(universe, rollFn);
    } else {
      create_cougar(universe);
    }
    return;
  }

  if ((rollFn() & 7) === 0) {
    create_trader(universe, rollFn);
    return;
  }

  check_for_asteroids(universe, rollFn);

  if (commander) {
    check_for_cops(universe, commander, rollFn);
  }

  // Matches swat.c:1213 — if a Police Viper is present, suppress pirate spawns
  const hasViper = universe.some(u => u.type === ShipType.VIPER && !(u.flags & FLG_DEAD));
  if (hasViper) return;

  // Replaces sticky C in_battle flag: prevent overlapping pirate spawns only while hostiles remain active
  if (has_active_hostiles(universe)) return;

  // Mission 2 (Thargoid Plans, mission == 5) deep-space Thargoid ambush (swat.c:1219)
  if (context?.mission === 5 && rollFn() >= THARGOID_MISSION_SPAWN_THRESHOLD) {
    create_thargoid(universe, rollFn);
  }

  check_for_others(universe, context?.government ?? 0, context, rollFn);
}

export const HITBOX_SCALE_CLASSIC = 1.0;   // Exact swat.c:in_target (x^2 + y^2 <= size)
export const HITBOX_SCALE_GENEROUS = 1.4;  // Modernized wider hit tolerance

/**
 * Authentic Elite 3D sight hit test (ported from swat.c in_target)
 * Checks objects in the active cockpit view (Front / Rear / Left / Right) along +Z!
 */
export function check_target(
  universe: UniverseObject[],
  _laserType: number,
  screen: Screen = Screen.FRONT_VIEW,
  hitboxScale: number = HITBOX_SCALE_GENEROUS
): number {
  let bestHit = -1;
  let minZ = Infinity;

  for (let i = 0; i < universe.length; i++) {
    const obj = universe[i];
    if (obj.type <= 0) continue; // Ignore planet & sun
    if (obj.flags & FLG_DEAD) continue;

    const viewObj = transform_for_view(obj, screen);
    const { x, y, z } = viewObj.location;

    if (z <= 0) continue; // Behind active view

    const size = SHIP_DATA[obj.type]?.size || 4000;
    if (x * x + y * y <= size * hitboxScale) {
      if (z < minZ) {
        minZ = z;
        bestHit = i;
      }
    }
  }

  return bestHit;
}
