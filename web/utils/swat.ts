import {
  UniverseObject, ShipType, Vector3, FLG_DEAD, FLG_REMOVE, FLG_INACTIVE,
  FLG_ANGRY, FLG_FLY_TO_PLANET, FLG_FLY_TO_STATION, FLG_HAS_ECM, FLG_HOSTILE,
  FLG_FIRING, FLG_EXPLOSION, Commander, Unit, StockItem, Equipment, Screen
} from '../types';
import { unit_vector, vector_dot_product, create_init_matrix } from './vector';
import { rand255, randint } from './random';
import { create_universe_object, transform_for_view } from './space';
import { SHIP_DATA } from '../data/shipData';
import { soundManager, Snd } from './sound';
import { auto_pilot_ship } from './pilot';

const CNT2 = 0.223;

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
  newShip.bravery = bravery;

  if (type === ShipType.CARGO || type === ShipType.ALLOY || type === ShipType.ROCK) {
    newShip.rotz = ((rand255() * 2) & 255) - 128;
    newShip.rotx = ((rand255() * 2) & 255) - 128;
    newShip.velocity = rand255() & 15;
  }

  universe.push(newShip);
}

function launch_shuttle(un: number, universe: UniverseObject[]): void {
  let n_transporter = 0;
  let n_shuttle = 0;

  for (const obj of universe) {
    if (obj.type === ShipType.TRANSPORTER) n_transporter++;
    if (obj.type === ShipType.SHUTTLE) n_shuttle++;
  }

  if (n_transporter > 0 || n_shuttle > 0 || rand255() < 253) return;

  const type = rand255() & 1 ? ShipType.SHUTTLE : ShipType.TRANSPORTER;
  launch_enemy(un, type, FLG_HAS_ECM | FLG_FLY_TO_PLANET, 113, universe);
}

// --- Interaction Logic ---

export function explode_object(un: number, universe: UniverseObject[]): void {
  const obj = universe[un];
  if (!obj || (obj.flags & FLG_DEAD)) return;

  soundManager.play(Snd.EXPLODE);

  obj.flags |= FLG_DEAD | FLG_EXPLOSION;
  obj.exp_delta = 18;
  obj.exp_seed = randint();

  if (obj.type === ShipType.ASTEROID) {
    const cnt = rand255() & 3;
    for (let i = 0; i < cnt; i++) launch_enemy(un, ShipType.ROCK, 0, 0, universe);
  } else if (obj.type > ShipType.ROCK && obj.type !== ShipType.CORIOLIS && obj.type !== ShipType.DODEC) {
    const cnt = rand255() & 3;
    for (let i = 0; i < cnt; i++) {
      const lootType = rand255() & 1 ? ShipType.ALLOY : ShipType.CARGO;
      launch_enemy(un, lootType, 0, 0, universe);
    }
  }
}

export function scoop_item(
  un: number,
  universe: UniverseObject[],
  commander: Commander,
  market: StockItem[],
  onMessage: (msg: string) => void
): { damage: number; captured: boolean } {
  const obj = universe[un];
  if (!obj || (obj.flags & FLG_DEAD)) return { damage: 0, captured: false };
  if (obj.type === ShipType.MISSILE) return { damage: 0, captured: false };

  const hasScoop = commander.equipment.includes(Equipment.FUEL_SCOOPS);
  const cargoFull =
    commander.currentCargo.reduce((acc, qty, idx) => (market[idx].units === Unit.TONNES ? acc + qty : acc), 0) >=
    commander.cargoCapacity;

  const isScoopable =
    obj.type === ShipType.CARGO ||
    obj.type === ShipType.ALLOY ||
    obj.type === ShipType.ROCK ||
    obj.type === ShipType.ESCAPE_CAPSULE;

  // Authentic Elite fuel scoop requires object to be in lower half (y < 0)
  if (!hasScoop || cargoFull || !isScoopable || obj.location.y >= 20) {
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

  explode_object(un, universe);
  return { damage: Math.floor(obj.energy / 2), captured: false };
}

// --- Missile Tactics (Authentic 3D) ---

export function missile_tactics(un: number, universe: UniverseObject[], ecmActive: boolean): void {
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
        explode_object(targetIndex, universe);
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
}

// --- Main 3D AI Update (ported from swat.c tactics) ---

export function tactics(un: number, universe: UniverseObject[], mcount: number): void {
  const ship = universe[un];
  if (!ship) return;
  const type = ship.type;
  const flags = ship.flags;

  if (type === ShipType.PLANET || type === ShipType.SUN) return;
  if (flags & FLG_DEAD) return;
  if (flags & FLG_INACTIVE) return;
  if (type === ShipType.MISSILE) return;

  // Clear firing flag each AI cycle before deciding
  ship.flags &= ~FLG_FIRING;

  if (((un ^ mcount) & 7) !== 0) return;

  if (type === ShipType.CORIOLIS || type === ShipType.DODEC) {
    if (flags & FLG_ANGRY) {
      let vipers = 0;
      for (const o of universe) if (o.type === ShipType.VIPER && !(o.flags & FLG_DEAD)) vipers++;
      if (rand255() >= 240 && vipers < 4) {
        launch_enemy(un, ShipType.VIPER, FLG_ANGRY | FLG_HAS_ECM, 113, universe);
      }
      return;
    }
    launch_shuttle(un, universe);
    return;
  }

  if (flags & FLG_ANGRY) {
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
    return;
  }

  if ((flags & FLG_FLY_TO_PLANET) || (flags & FLG_FLY_TO_STATION)) {
    auto_pilot_ship(ship, universe);
  }
}

export function random_encounter(universe: UniverseObject[], docked: boolean, _commanderStatus: any): void {
  if (docked) return;

  const hasStation = universe.some(
    u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
  );
  if (hasStation) return;

  // Limit active ships to avoid overcrowding
  const activeShips = universe.filter(u => u.type > 0 && !(u.flags & FLG_DEAD)).length;
  if (activeShips >= 6) return;

  if ((rand255() & 7) === 0) {
    const type = ShipType.COBRA3 + (rand255() & 3);
    const un = create_other_ship(type, universe);
    if (un !== -1) {
      const rnd = rand255();
      universe[un].rotmat[0].x = -1.0;
      universe[un].rotmat[2].z = -1.0;
      universe[un].rotz = rand255() & 7;
      universe[un].velocity = (rnd & 31) | 16;
      universe[un].bravery = rnd / 2;
      if (rnd & 1) universe[un].flags |= FLG_HAS_ECM;
    }
    return;
  }

  if (rand255() < 28) {
    const type = ShipType.SIDEWINDER + (rand255() & 7);
    const un = create_other_ship(type, universe);
    if (un !== -1) {
      universe[un].flags = FLG_ANGRY;
      if (rand255() > 245) universe[un].flags |= FLG_HAS_ECM;
      universe[un].bravery = ((rand255() * 2) | 64) & 127;
    }
  }
}

/**
 * Authentic Elite 3D sight hit test (ported from swat.c in_target)
 * Checks objects in the active cockpit view (Front / Rear / Left / Right) along +Z!
 */
export function check_target(
  universe: UniverseObject[],
  _laserType: number,
  screen: Screen = Screen.FRONT_VIEW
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
    // Authentic Elite check: x^2 + y^2 <= size (generous for close/mid range, scales naturally with size)
    if (x * x + y * y <= size * 1.4) {
      if (z < minZ) {
        minZ = z;
        bestHit = i;
      }
    }
  }

  return bestHit;
}
