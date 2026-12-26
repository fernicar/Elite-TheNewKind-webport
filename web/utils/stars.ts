import { Star, FlightState, Screen } from '../types';
import { rand255 } from './random';

export let warp_stars = false;

export function set_warp_stars(val: boolean): void {
  warp_stars = val;
}

export function create_new_stars(witchspace: boolean): Star[] {
  const nstars = witchspace ? 10 : 32;
  const stars: Star[] = [];

  for (let i = 0; i < nstars; i++) {
    stars.push({
      x: (rand255() - 128) | 8,
      y: (rand255() - 128) | 4,
      z: (rand255() & 223) + 32,
    });
  }
  warp_stars = false;
  return stars;
}

export function update_starfield(
  stars: Star[],
  flightState: FlightState,
  currentScreen: Screen,
  witchspace: boolean
): void {
  switch (currentScreen) {
    case Screen.FRONT_VIEW:
    case Screen.INTRO_ONE:
    case Screen.INTRO_TWO:
    case Screen.ESCAPE_POD:
      front_starfield(stars, flightState, witchspace);
      break;

    case Screen.REAR_VIEW:
    case Screen.GAME_OVER:
      rear_starfield(stars, flightState, witchspace);
      break;

    case Screen.LEFT_VIEW:
    case Screen.RIGHT_VIEW:
      side_starfield(stars, flightState, currentScreen, witchspace);
      break;
  }
}

function front_starfield(stars: Star[], flightState: FlightState, _witchspace: boolean): void {
  const delta = warp_stars ? 50 : flightState.speed;
  const alpha = flightState.roll / 256.0;
  const beta = flightState.climb / 256.0;
  const gamma = (flightState.yaw ?? 0) / 256.0;
  const strafeX = (flightState.strafeX ?? 0) * 0.25;
  const strafeY = (flightState.strafeY ?? 0) * 0.25;

  const d = delta / 2.0;

  for (let i = 0; i < stars.length; i++) {
    const star = stars[i];
    const Q = d / Math.max(star.z, 8);

    star.z -= d;
    let yy = star.y + star.y * Q - strafeY;
    let xx = star.x + star.x * Q - strafeX;

    // Apply Roll
    let newY = yy + xx * alpha;
    let newX = xx - newY * alpha;

    // Apply Pitch & Yaw
    newY = newY + beta * 60;
    newX = newX - gamma * 60;

    star.y = newY;
    star.x = newX;

    if (star.x > 128 || star.x < -128 || star.y > 128 || star.y < -128 || star.z < 16) {
      star.x = (rand255() - 128) | 8;
      star.y = (rand255() - 128) | 4;
      star.z = (rand255() & 127) + 128;
    }
  }
  warp_stars = false;
}

function rear_starfield(stars: Star[], flightState: FlightState, _witchspace: boolean): void {
  const delta = warp_stars ? 50 : flightState.speed;
  const alpha = -flightState.roll / 256.0;
  const beta = -flightState.climb / 256.0;
  const gamma = -(flightState.yaw ?? 0) / 256.0;

  const d = delta / 2.0;

  for (let i = 0; i < stars.length; i++) {
    const star = stars[i];
    const Q = d / Math.max(star.z, 8);

    star.z += d;
    let yy = star.y - star.y * Q;
    let xx = star.x - star.x * Q;

    let newY = yy + xx * alpha;
    let newX = xx - newY * alpha;

    newY = newY + beta * 60;
    newX = newX - gamma * 60;

    star.y = newY;
    star.x = newX;

    if (star.z >= 280 || Math.abs(star.y) >= 124 || Math.abs(star.x) >= 124) {
      star.z = (rand255() & 127) + 48;
      if ((rand255() & 1) === 1) {
        star.x = rand255() - 128;
        star.y = (rand255() & 1) ? -120 : 120;
      } else {
        star.x = (rand255() & 1) ? -120 : 120;
        star.y = rand255() - 128;
      }
    }
  }
  warp_stars = false;
}

function side_starfield(
  stars: Star[],
  flightState: FlightState,
  screen: Screen,
  _witchspace: boolean
): void {
  let delta = warp_stars ? 50 : flightState.speed;
  let alpha = flightState.roll;
  let beta = flightState.climb;

  if (screen === Screen.LEFT_VIEW) {
    delta = -delta;
    alpha = -alpha;
    beta = -beta;
  }

  for (let i = 0; i < stars.length; i++) {
    const star = stars[i];
    let yy = star.y;
    let xx = star.x;
    const zz = Math.max(star.z, 16);

    const delt8 = delta / (zz / 32);
    xx = xx + delt8;

    xx += yy * (beta / 256);
    yy -= xx * (beta / 256);
    yy += alpha * 0.4;

    star.y = yy;
    star.x = xx;

    if (Math.abs(star.x) >= 122) {
      star.y = rand255() - 128;
      star.x = screen === Screen.LEFT_VIEW ? 120 : -120;
      star.z = rand255() | 16;
    } else if (Math.abs(star.y) >= 122) {
      star.x = rand255() - 128;
      star.y = alpha > 0 ? -118 : 118;
      star.z = rand255() | 16;
    }
  }
  warp_stars = false;
}

export function flip_stars(stars: Star[]): void {
  for (let i = 0; i < stars.length; i++) {
    const sy = stars[i].y;
    const sx = stars[i].x;
    stars[i].x = sy;
    stars[i].y = sx;
  }
}
