import { UniverseObject, Vector3, ShipType, FLG_REMOVE, FLG_FLY_TO_PLANET } from '../types';
import { unit_vector, vector_dot_product } from './vector';

// Authentic 3D Auto-Pilot ported from source/pilot.c

function fly_to_vector(ship: UniverseObject, vec: Vector3): void {
  const rat = 3;
  let rat2 = 0.1666;
  const cnt2 = 0.8055;

  const nvec = unit_vector(vec);
  const direction = vector_dot_product(nvec, ship.rotmat[2]);

  if (direction < -0.6666) rat2 = 0;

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

    if (Math.abs(dir) * 2 >= rat2) {
      ship.rotz = dir < 0 ? rat : -rat;
      if (ship.rotx < 0) ship.rotz = -ship.rotz;
    }
  }

  if (direction <= -0.167) {
    ship.acceleration = -1;
    return;
  }

  if (direction >= cnt2) {
    ship.acceleration = 3;
    return;
  }
}

function fly_to_planet(ship: UniverseObject, universe: UniverseObject[]): void {
  const planet = universe.find(u => u.type === ShipType.PLANET);
  if (!planet) return;

  fly_to_vector(ship, {
    x: planet.location.x - ship.location.x,
    y: planet.location.y - ship.location.y,
    z: planet.location.z - ship.location.z,
  });
}

function fly_to_station_front(ship: UniverseObject, station: UniverseObject): void {
  fly_to_vector(ship, {
    x: station.location.x - ship.location.x + station.rotmat[2].x * 768,
    y: station.location.y - ship.location.y + station.rotmat[2].y * 768,
    z: station.location.z - ship.location.z + station.rotmat[2].z * 768,
  });
}

function fly_to_station(ship: UniverseObject, station: UniverseObject): void {
  fly_to_vector(ship, {
    x: station.location.x - ship.location.x,
    y: station.location.y - ship.location.y,
    z: station.location.z - ship.location.z,
  });
}

function fly_to_docking_bay(ship: UniverseObject, station: UniverseObject): void {
  const diff: Vector3 = {
    x: ship.location.x - station.location.x,
    y: ship.location.y - station.location.y,
    z: ship.location.z - station.location.z,
  };
  const vec = unit_vector(diff);

  ship.rotx = 0;

  if (ship.type < 0) {
    ship.rotz = 1;
    if ((vec.x >= 0 && vec.y >= 0) || (vec.x < 0 && vec.y < 0)) {
      ship.rotz = -ship.rotz;
    }

    if (Math.abs(vec.x) >= 0.0625) {
      ship.acceleration = 0;
      ship.velocity = 1;
      return;
    }

    if (Math.abs(vec.y) > 0.002436) {
      ship.rotx = vec.y < 0 ? -1 : 1;
    }

    if (Math.abs(vec.y) >= 0.0625) {
      ship.acceleration = 0;
      ship.velocity = 1;
      return;
    }
  }

  ship.rotz = 0;
  const dir = vector_dot_product(ship.rotmat[0], station.rotmat[1]);

  if (Math.abs(dir) >= 0.9166) {
    ship.acceleration++;
    ship.rotz = 127;
    return;
  }

  ship.acceleration = 0;
  ship.rotz = 0;
}

export function auto_pilot_ship(ship: UniverseObject, universe: UniverseObject[]): void {
  const station = universe.find(u => u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC);

  if (!station || (ship.flags & FLG_FLY_TO_PLANET)) {
    fly_to_planet(ship, universe);
    return;
  }

  const diff: Vector3 = {
    x: ship.location.x - station.location.x,
    y: ship.location.y - station.location.y,
    z: ship.location.z - station.location.z,
  };

  const dist = Math.sqrt(diff.x * diff.x + diff.y * diff.y + diff.z * diff.z);

  if (dist < 170) {
    ship.flags |= FLG_REMOVE;
    return;
  }

  const vec = unit_vector(diff);
  const dirStation = vector_dot_product(station.rotmat[2], vec);

  if (dirStation < 0.9722) {
    fly_to_station_front(ship, station);
    return;
  }

  const dirShip = vector_dot_product(ship.rotmat[2], vec);

  if (dirShip < -0.9444) {
    fly_to_docking_bay(ship, station);
    return;
  }

  fly_to_station(ship, station);
}
