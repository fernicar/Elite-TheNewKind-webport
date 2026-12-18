import { UniverseObject, ShipType, FlightState, Matrix3, FLG_DEAD, Vector3, Screen, PlanetData } from '../types';
import { tidy_matrix, create_init_matrix, clone_matrix, unit_vector } from './vector';
import { SHIP_DATA } from '../data/shipData';

// Exact Coriolis / Dodec spin rate in Elite (1/19 rad per tick => roll = 256/19 ≈ 13.474)
export const STATION_MATCH_ROLL = 256 / 19;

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

  // Station's docking slot faces along station.rotmat[2]; must face us (z < -0.82)
  if (station.rotmat[2].z > -0.82) return false;

  // Station must be nearly straight ahead of us
  const vec = unit_vector(station.location);
  if (vec.z < 0.88) return false;

  // Slot roll alignment (horizontal slot matches our wings)
  const ux = Math.abs(station.rotmat[1].x);
  if (ux < 0.72) return false;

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
