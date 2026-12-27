import {
  UniverseObject,
  ShipType,
  FlightState,
  Matrix3,
  FLG_DEAD,
  FLG_CLOAKED,
  FLG_FIRING,
  Vector3,
  Screen,
  PlanetData,
  GalaxySeed,
} from '../types';
import { tidy_matrix, create_init_matrix, clone_matrix, unit_vector } from './vector';
import { SHIP_DATA } from '../data/shipData';
import { calc_distance, waggle_galaxy } from './planet';
import { rand255 } from './random';

// Exact Coriolis / Dodec spin rate in Elite (1/19 rad per tick => roll = 256/19 ≈ 13.474)
export const STATION_MATCH_ROLL = 256 / 19;
export const PLANET_MASS_LOCK_DIST = 75001;
export const LOCAL_BUBBLE_RADIUS = 57344;
export const DRIVE_JUMP_MAX_STEP = 1024;
export const DOCKING_SLOT_DOT_MAX = -0.82;
export const DOCKING_AHEAD_DOT_MIN = 0.88;
export const DOCKING_ROLL_ALIGN_MIN = 0.72;
export const FORGIVING_LANDING_MAX_SPEED = 16;
export const FORGIVING_LANDING_SLOT_DOT_MAX = -0.5;
export const DOCKING_PERMISSION_RANGE = 18000;
export const STATION_PROXIMITY_RANGE = 24000;
export const WITCHSPACE_MISJUMP_THRESHOLD = 253; // rand255() > 253 (~0.78%) triggers random misjump
export const HYPER_COUNTDOWN_TICKS = 15; // space.c:1036
export const GALACTIC_HYPER_COUNTDOWN_TICKS = 2; // space.c:1051
export const HYPER_COUNTDOWN_CLASSIC_MASK = 3; // alg_main.c:1373 ((mcount & 3) == 0)
export const HYPER_COUNTDOWN_SEC_TICKS = 20; // 20Hz loop => 20 ticks = 1.0 real second
export const HYPER_COUNTDOWN_MODE_INSTANT = 0;
export const HYPER_COUNTDOWN_MODE_15SEC = 1;
export const HYPER_COUNTDOWN_MODE_CLASSIC = 2;

export function create_universe_object(
  type: ShipType,
  x: number,
  y: number,
  z: number,
  rotmat?: Matrix3
): UniverseObject {
  const mat = rotmat ? clone_matrix(rotmat) : create_init_matrix();
  const data = SHIP_DATA[type];

  return {
    type,
    location: { x, y, z },
    rotmat: mat,
    rotx: 0,
    rotz: 0,
    flags: 0,
    energy: data?.energy ?? 100,
    velocity: 0,
    acceleration: 0,
    missiles: data?.missiles ?? 0,
    target: 0,
    bravery: 0,
    exp_delta: 0,
    exp_seed: 0,
    distance: Math.sqrt(x * x + y * y + z * z),
  };
}

function rotate_x_first(pair: [number, number], direction: number): [number, number] {
  const fx = pair[0];
  const ux = pair[1];
  if (direction < 0) {
    return [
      fx - fx / 512 + ux / 19,
      ux - ux / 512 - fx / 19,
    ];
  } else {
    return [
      fx - fx / 512 - ux / 19,
      ux - ux / 512 + fx / 19,
    ];
  }
}

export function rotate_vec_3d(vec: Vector3, alpha: number, beta: number, gamma: number = 0): void {
  let { x, y, z } = vec;

  // Roll around Z axis (alpha)
  if (alpha !== 0) {
    const ca = Math.cos(alpha);
    const sa = Math.sin(alpha);
    const nx = x * ca + y * sa;
    const ny = -x * sa + y * ca;
    x = nx;
    y = ny;
  }

  // Pitch around X axis (beta)
  if (beta !== 0) {
    const cb = Math.cos(beta);
    const sb = Math.sin(beta);
    const ny = y * cb - z * sb;
    const nz = y * sb + z * cb;
    y = ny;
    z = nz;
  }

  // Yaw around Y axis (gamma: positive = turn right => universe rotates left around Y)
  if (gamma !== 0) {
    const cg = Math.cos(gamma);
    const sg = Math.sin(gamma);
    const nx = x * cg - z * sg;
    const nz = x * sg + z * cg;
    x = nx;
    z = nz;
  }

  vec.x = x;
  vec.y = y;
  vec.z = z;
}

export function move_univ_object(obj: UniverseObject, flightState: FlightState): void {
  const alpha = flightState.roll / 256.0;
  const beta = flightState.climb / 256.0;
  const gamma = (flightState.yaw ?? 0) / 256.0;

  let x = obj.location.x;
  let y = obj.location.y;
  let z = obj.location.z;

  // 1. Object's own forward velocity along its local +Z axis (rotmat[2])
  if (!(obj.flags & FLG_DEAD)) {
    if (obj.velocity !== 0) {
      const spd = obj.velocity * 1.5;
      x += obj.rotmat[2].x * spd;
      y += obj.rotmat[2].y * spd;
      z += obj.rotmat[2].z * spd;
    }

    if (obj.acceleration !== 0) {
      obj.velocity += obj.acceleration;
      obj.acceleration = 0;
      const maxVel = SHIP_DATA[obj.type]?.velocity ?? 30;
      if (obj.velocity > maxVel) obj.velocity = maxVel;
      if (obj.velocity <= 0) obj.velocity = 1;
    }
  }

  // 2. Rotate object position around player (Roll, Pitch, Yaw)
  const pos: Vector3 = { x, y, z };
  rotate_vec_3d(pos, alpha, beta, gamma);

  // 3. Player forward motion (+Z forward => universe shifts -Z) and lateral/vertical strafe
  pos.z -= flightState.speed;
  if (flightState.strafeX) pos.x -= flightState.strafeX;
  if (flightState.strafeY) pos.y -= flightState.strafeY;

  obj.location.x = pos.x;
  obj.location.y = pos.y;
  obj.location.z = pos.z;

  obj.distance = Math.sqrt(pos.x * pos.x + pos.y * pos.y + pos.z * pos.z);

  // 4. Rotate object orientation matrix with player camera rotation
  rotate_vec_3d(obj.rotmat[2], alpha, beta, gamma);
  rotate_vec_3d(obj.rotmat[1], alpha, beta, gamma);
  rotate_vec_3d(obj.rotmat[0], alpha, beta, gamma);

  if (obj.flags & FLG_DEAD) {
    tidy_matrix(obj.rotmat);
    return;
  }

  // 5. Object's own pitch (rotx) around its local X axis
  const rotx = obj.rotx;
  if (rotx !== 0) {
    [obj.rotmat[2].x, obj.rotmat[1].x] = rotate_x_first([obj.rotmat[2].x, obj.rotmat[1].x], rotx);
    [obj.rotmat[2].y, obj.rotmat[1].y] = rotate_x_first([obj.rotmat[2].y, obj.rotmat[1].y], rotx);
    [obj.rotmat[2].z, obj.rotmat[1].z] = rotate_x_first([obj.rotmat[2].z, obj.rotmat[1].z], rotx);

    if (rotx !== 127 && rotx !== -127) {
      obj.rotx -= rotx < 0 ? -1 : 1;
    }
  }

  // 6. Object's own roll (rotz) around its local Z axis
  const rotz = obj.rotz;
  if (rotz !== 0) {
    [obj.rotmat[0].x, obj.rotmat[1].x] = rotate_x_first([obj.rotmat[0].x, obj.rotmat[1].x], rotz);
    [obj.rotmat[0].y, obj.rotmat[1].y] = rotate_x_first([obj.rotmat[0].y, obj.rotmat[1].y], rotz);
    [obj.rotmat[0].z, obj.rotmat[1].z] = rotate_x_first([obj.rotmat[0].z, obj.rotmat[1].z], rotz);

    if (rotz !== 127 && rotz !== -127) {
      obj.rotz -= rotz < 0 ? -1 : 1;
    }
  }

  tidy_matrix(obj.rotmat);
}

export function update_universe(universe: UniverseObject[], flightState: FlightState): void {
  for (const obj of universe) {
    move_univ_object(obj, flightState);
  }
}

/**
 * Transform a universe object copy into the active cockpit view (Front / Rear / Left / Right)
 * Exact port of switch_to_view from space.c
 */
export function transform_for_view(obj: UniverseObject, screen: Screen): UniverseObject {
  const flip: UniverseObject = {
    ...obj,
    location: { ...obj.location },
    rotmat: clone_matrix(obj.rotmat),
  };

  if (screen === Screen.REAR_VIEW) {
    flip.location.x = -flip.location.x;
    flip.location.z = -flip.location.z;

    for (let i = 0; i < 3; i++) {
      flip.rotmat[i].x = -flip.rotmat[i].x;
      flip.rotmat[i].z = -flip.rotmat[i].z;
    }
    return flip;
  }

  if (screen === Screen.LEFT_VIEW) {
    const tmp = flip.location.x;
    flip.location.x = flip.location.z;
    flip.location.z = -tmp;

    for (let i = 0; i < 3; i++) {
      const t = flip.rotmat[i].x;
      flip.rotmat[i].x = flip.rotmat[i].z;
      flip.rotmat[i].z = -t;
    }
    return flip;
  }

  if (screen === Screen.RIGHT_VIEW) {
    const tmp = flip.location.x;
    flip.location.x = -flip.location.z;
    flip.location.z = tmp;

    for (let i = 0; i < 3; i++) {
      const t = flip.rotmat[i].x;
      flip.rotmat[i].x = -flip.rotmat[i].z;
      flip.rotmat[i].z = t;
    }
    return flip;
  }

  return flip;
}

/**
 * Authentic docking alignment check (ported from space.c is_docking)
 */
export function is_docking_aligned(station: UniverseObject, autoPilot: boolean): boolean {
  if (station.flags & 8) return false; // FLG_ANGRY
  if (autoPilot) return true;

  // Station's docking slot faces along station.rotmat[2]; must face us (z <= -0.82)
  if (station.rotmat[2].z > DOCKING_SLOT_DOT_MAX) return false;

  // Station must be nearly straight ahead of us
  const vec = unit_vector(station.location);
  if (vec.z < DOCKING_AHEAD_DOT_MIN) return false;

  // Slot roll alignment (horizontal slot matches our wings)
  const ux = Math.abs(station.rotmat[1].x);
  if (ux < DOCKING_ROLL_ALIGN_MIN) return false;

  return true;
}

export function spawn_initial_universe(planetSeed: any, planetData?: PlanetData): UniverseObject[] {
  const universe: UniverseObject[] = [];
  const rotmat = create_init_matrix();

  // Authentic launch_player from space.c:
  // Planet straight ahead at +Z = 65536
  universe.push(create_universe_object(ShipType.PLANET, 0, 0, 65536, rotmat));

  // Station directly behind player (you just launched out of its docking bay!)
  const stationMat: Matrix3 = [
    { x: 1.0, y: 0.0, z: 0.0 },
    { x: 0.0, y: 1.0, z: 0.0 },
    { x: 0.0, y: 0.0, z: 1.0 }, // Docking bay faces +Z (the direction we launched)
  ];
  const stationType = (planetData && planetData.techlevel >= 10) ? ShipType.DODEC : ShipType.CORIOLIS;
  const station = create_universe_object(stationType, 0, 0, -320, stationMat);
  station.rotz = -127; // Continuous authentic Coriolis/Dodec rotation
  universe.push(station);

  // Add the system's Sun off in the distance so the 3D sky feels alive
  const sunX = (((planetSeed?.f ?? 1) & 3) + 1) * 42000;
  const sunY = 26000;
  const sunZ = 95000;
  universe.push(create_universe_object(ShipType.SUN, sunX, sunY, sunZ, rotmat));

  return universe;
}

export function spawn_hyperspace_universe(planetSeed: any): UniverseObject[] {
  const universe: UniverseObject[] = [];
  const rotmat = create_init_matrix();

  const b = planetSeed?.b ?? 1;
  const d = planetSeed?.d ?? 1;
  const f = planetSeed?.f ?? 1;

  let pz = (((b & 7) + 7) >> 1) << 16;
  let px = pz >> 1;
  let py = px;
  if ((b & 1) === 0) {
    px = -px;
    py = -py;
  }

  universe.push(create_universe_object(ShipType.PLANET, px, py, pz, rotmat));

  const sunZ = -(((d & 7) | 1) << 16);
  const sunX = ((f & 3) << 16) | ((f & 3) << 8);
  universe.push(create_universe_object(ShipType.SUN, sunX, py, sunZ, rotmat));

  return universe;
}

export function corrupt_witchspace_planet(planet: GalaxySeed): GalaxySeed {
  return { ...planet, b: planet.b ^ 31 };
}

export function should_trigger_witchspace(
  climb: number,
  maxClimb: number,
  rollFn: () => number = rand255
): { misjumped: boolean; reason: 'PITCH_UP' | 'RANDOM' | null } {
  if (climb >= maxClimb) {
    return { misjumped: true, reason: 'PITCH_UP' };
  }
  if (rollFn() > WITCHSPACE_MISJUMP_THRESHOLD) {
    return { misjumped: true, reason: 'RANDOM' };
  }
  return { misjumped: false, reason: null };
}

/**
 * Guarantees a misjump into Witchspace never strands the player at 0.0 LY with no
 * reachable star system (fixing classic Elite's pre-misjump fuel deduction softlock).
 */
export function compute_witchspace_safe_fuel(
  remainingFuel: number,
  corruptedPlanet: GalaxySeed,
  galaxySeed: GalaxySeed,
  maxFuel: number = 70
): number {
  let cursor: GalaxySeed = { ...galaxySeed };
  let minReachableDist = Infinity;

  for (let i = 0; i < 256; i++) {
    const dist = calc_distance(corruptedPlanet, cursor);
    if (dist > 0 && dist < minReachableDist) {
      minReachableDist = dist;
    }
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
    waggle_galaxy(cursor);
  }

  const safeFloor = Number.isFinite(minReachableDist) ? Math.min(maxFuel, minReachableDist) : 0;
  return Math.max(0, Math.min(maxFuel, Math.max(remainingFuel, safeFloor)));
}

export interface JumpWarpStatus {
  allowed: boolean;
  reason: string | null;
  jumpDistance: number;
}

/**
 * Evaluates in-system Drive Jump (J) eligibility and step distance per original space.c jump_warp():
 * - Blocked in witchspace or while autopilot is active
 * - Mass-locked by any active ship/station/missile in the local bubble (<= 57344) other than
 *   asteroid, cargo, alloy, rock, boulder, or escape capsule
 * - Mass-locked when Planet or Sun distance < 75001
 * - Jump step is min(1024, min(planet.distance, sun.distance) - 75000)
 */
export function evaluate_jump_warp(
  universe: UniverseObject[],
  autoPilot: boolean,
  witchspace: boolean = false
): JumpWarpStatus {
  if (autoPilot) {
    return { allowed: false, reason: 'AUTOPILOT ACTIVE', jumpDistance: 0 };
  }
  if (witchspace) {
    return { allowed: false, reason: 'MASS LOCKED: WITCHSPACE', jumpDistance: 0 };
  }

  let nearestMajorBody = Infinity;

  for (const obj of universe) {
    if (obj.type === ShipType.PLANET || obj.type === ShipType.SUN) {
      if (obj.distance < PLANET_MASS_LOCK_DIST) {
        return {
          allowed: false,
          reason: obj.type === ShipType.PLANET ? 'MASS LOCKED: PLANET' : 'MASS LOCKED: SUN',
          jumpDistance: 0,
        };
      }
      if (obj.distance < nearestMajorBody) {
        nearestMajorBody = obj.distance;
      }
      continue;
    }

    if (
      obj.type > 0 &&
      !(obj.flags & FLG_DEAD) &&
      obj.type !== ShipType.ASTEROID &&
      obj.type !== ShipType.CARGO &&
      obj.type !== ShipType.ALLOY &&
      obj.type !== ShipType.ROCK &&
      obj.type !== ShipType.BOULDER &&
      obj.type !== ShipType.ESCAPE_CAPSULE &&
      obj.distance <= LOCAL_BUBBLE_RADIUS
    ) {
      const label = obj.type === ShipType.CORIOLIS || obj.type === ShipType.DODEC ? 'STATION' : 'SHIP';
      return { allowed: false, reason: `MASS LOCKED: ${label}`, jumpDistance: 0 };
    }
  }

  if (!Number.isFinite(nearestMajorBody)) {
    return { allowed: false, reason: 'MASS LOCKED', jumpDistance: 0 };
  }

  const jumpDistance = Math.min(DRIVE_JUMP_MAX_STEP, nearestMajorBody - (PLANET_MASS_LOCK_DIST - 1));
  if (jumpDistance <= 0) {
    return { allowed: false, reason: 'MASS LOCKED', jumpDistance: 0 };
  }

  return { allowed: true, reason: null, jumpDistance };
}

export function jump_warp(
  universe: UniverseObject[],
  autoPilot: boolean,
  witchspace: boolean = false
): JumpWarpStatus {
  const status = evaluate_jump_warp(universe, autoPilot, witchspace);
  if (!status.allowed) return status;

  for (const obj of universe) {
    if ((obj.type as number) !== 0) {
      obj.location.z -= status.jumpDistance;
      obj.distance = Math.hypot(obj.location.x, obj.location.y, obj.location.z);
    }
  }

  return status;
}

export interface HyperspaceCountdownStep {
  nextCountdown: number;
  complete: boolean;
}

/**
 * Pure hyperspace countdown tick matching space.c:countdown_hyperspace().
 * Decrements from 15 (or 2 for Galactic) down to 0, then triggers complete_hyperspace().
 */
export function step_hyperspace_countdown(countdown: number): HyperspaceCountdownStep {
  if (countdown <= 0) {
    return { nextCountdown: 0, complete: true };
  }
  return { nextCountdown: countdown - 1, complete: false };
}

/**
 * Determines whether the current 20Hz game tick advances the hyperspace countdown:
 * - Mode 1 (15 Sec): every 20 ticks (1.0 real second per count => 15s total)
 * - Mode 2 (Classic): every 4 ticks ((mcount & 3) == 0, matching alg_main.c:1373)
 */
export function should_tick_hyperspace_countdown(
  mode: number,
  mcount: number,
  subTicks: number
): boolean {
  if (mode === HYPER_COUNTDOWN_MODE_CLASSIC) {
    return (mcount & HYPER_COUNTDOWN_CLASSIC_MASK) === 0;
  }
  if (mode === HYPER_COUNTDOWN_MODE_15SEC) {
    return subTicks >= HYPER_COUNTDOWN_SEC_TICKS;
  }
  return true;
}

export function get_hyperspace_start_countdown(isGalactic: boolean, mode: number): number {
  if (mode === HYPER_COUNTDOWN_MODE_INSTANT) return 0;
  return isGalactic ? GALACTIC_HYPER_COUNTDOWN_TICKS : HYPER_COUNTDOWN_TICKS;
}

export const SCANNER_RANGE_X = 55 * 256;    // 14,080 units (classic space.c:713 horizontal width)
export const SCANNER_RANGE_Z = 112 * 256;   // 28,672 units (classic space.c:709,712 |z/4| <= 28)
export const SCANNER_RIM_FACTOR = 0.92;     // Keep rim-clamped blips cleanly inside the scanner bezel

export interface ScannerBounds {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface ScannerBlipProjection {
  screenX: number;
  screenZ: number;
  screenH: number;
  outOfRange: boolean;
  isMassLocking: boolean;
}

export function isMassLockingType(type: ShipType): boolean {
  return (
    type > 0 &&
    type !== ShipType.ASTEROID &&
    type !== ShipType.CARGO &&
    type !== ShipType.ALLOY &&
    type !== ShipType.ROCK &&
    type !== ShipType.BOULDER &&
    type !== ShipType.ESCAPE_CAPSULE
  );
}

/**
 * Shared 3D scanner projection (ported from space.c:update_scanner).
 * - Matches classic x/256, -z/1024, -y/512 scale up to +-14,080 (X) and +-28,672 (Z).
 * - Reveals FLG_CLOAKED ships briefly while FLG_FIRING (matching target lock).
 * - Clamps any live object still inside LOCAL_BUBBLE_RADIUS (57,344) onto the scanner
 *   rim (`outOfRange: true`) so mass-locking ships are never invisible on radar.
 */
export function projectScannerBlip(
  obj: UniverseObject,
  bounds: ScannerBounds
): ScannerBlipProjection | null {
  if (obj.type <= 0 || (obj.flags & FLG_DEAD)) return null;
  if ((obj.flags & FLG_CLOAKED) && !(obj.flags & FLG_FIRING)) return null;

  const { cx, cy, rx, ry } = bounds;
  const dist = Math.hypot(obj.location.x, obj.location.y, obj.location.z);
  const isMassLocking = isMassLockingType(obj.type) && dist <= LOCAL_BUBBLE_RADIUS;

  let dx = (obj.location.x / SCANNER_RANGE_X) * rx;
  let dz = (-obj.location.z / SCANNER_RANGE_Z) * ry;
  const ellNorm = Math.hypot(dx / rx, dz / ry);

  let outOfRange = false;
  if (ellNorm > SCANNER_RIM_FACTOR) {
    if (dist > LOCAL_BUBBLE_RADIUS) return null;
    const scale = SCANNER_RIM_FACTOR / ellNorm;
    dx *= scale;
    dz *= scale;
    outOfRange = true;
  }

  const screenX = cx + dx;
  const screenZ = cy + dz;

  let yOffset: number;
  if (outOfRange) {
    const dirY = dist > 0 ? obj.location.y / dist : 0;
    yOffset = -dirY * 8 * (ry / 44);
  } else {
    yOffset = -(obj.location.y / 256) * 0.5 * (ry / 44);
  }

  const chord = ry * Math.sqrt(Math.max(0, 1 - (dx / rx) * (dx / rx))) * 0.94;
  const screenH = Math.max(cy - chord, Math.min(cy + chord, screenZ + yOffset));

  return {
    screenX,
    screenZ,
    screenH,
    outOfRange,
    isMassLocking,
  };
}

export const HUD_MESSAGE_MAX_LINE_CHARS = 22;

/**
 * Formats red HUD alert banners so long messages wrap onto two balanced lines
 * instead of stranding a lone orphan word on the second line.
 */
export function formatHudMessage(raw: string, maxCharsPerLine = HUD_MESSAGE_MAX_LINE_CHARS): string {
  const normalized = raw.trim();
  if (!normalized) return '';

  if (normalized.includes('\n')) {
    return normalized
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .join('\n');
  }

  if (normalized.length <= maxCharsPerLine) return normalized;

  // Prefer natural clause separators (' — ', ' - ', ': ', ' | ') when reasonably balanced
  const separators = [' — ', ' - ', ': ', ' | '];
  for (const sep of separators) {
    const idx = normalized.indexOf(sep);
    if (idx !== -1) {
      const left = normalized.slice(0, idx).trim();
      const right = normalized.slice(idx + sep.length).trim();
      if (left.length >= 4 && right.length >= 4 && left.length <= maxCharsPerLine + 4 && right.length <= maxCharsPerLine + 4) {
        return `${left}\n${right}`;
      }
    }
  }

  // Fallback: split at the word boundary closest to the character midpoint
  const words = normalized.split(/\s+/);
  if (words.length <= 1) return normalized;

  const target = normalized.length / 2;
  let bestSplit = 1;
  let bestDiff = Infinity;
  let running = 0;

  for (let i = 0; i < words.length - 1; i++) {
    running += words[i].length + (i > 0 ? 1 : 0);
    const diff = Math.abs(running - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i + 1;
    }
  }

  return `${words.slice(0, bestSplit).join(' ')}\n${words.slice(bestSplit).join(' ')}`;
}

/**
 * Pure frame-pacing gate shared by WebGL2 SpaceView and dashboard render loops.
 * Uses a 1ms tolerance so 60Hz monitors don't miss alternate frames when capped at 60 FPS.
 */
export function shouldRenderFrame(nowMs: number, lastFrameMs: number, fpsLimit: number): boolean {
  if (lastFrameMs <= 0) return true;
  if (!Number.isFinite(fpsLimit) || fpsLimit <= 0) return true;
  const minIntervalMs = 1000 / fpsLimit;
  return nowMs - lastFrameMs >= minIntervalMs - 1;
}
