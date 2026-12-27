import { GalaxySeed, PlanetData } from '../types';
import { DIGRAMS, INHABITANT_DESC1, INHABITANT_DESC2, INHABITANT_DESC3, INHABITANT_DESC4, DESC_LIST } from '../constants';
import { gen_rnd_number } from './random';

export let carry_flag = 0;

export function rot_byte(b: number): number {
  return ((b << 1) | (b >> 7)) & 0xFF;
}

export function next_galaxy(seed: GalaxySeed): GalaxySeed {
  return {
    a: rot_byte(seed.a),
    b: rot_byte(seed.b),
    c: rot_byte(seed.c),
    d: rot_byte(seed.d),
    e: rot_byte(seed.e),
    f: rot_byte(seed.f)
  };
}

export function waggle_galaxy(glx: GalaxySeed): GalaxySeed {
  let x = glx.a + glx.c;
  let y = glx.b + glx.d;

  if (x > 0xFF) y++;

  x &= 0xFF;
  y &= 0xFF;

  glx.a = glx.c;
  glx.b = glx.d;
  glx.c = glx.e;
  glx.d = glx.f;

  x += glx.c;
  y += glx.d;

  if (x > 0xFF) y++;

  if (y > 0xFF) carry_flag = 1;
  else carry_flag = 0;

  x &= 0xFF;
  y &= 0xFF;

  glx.e = x;
  glx.f = y;
  
  return glx; // Return for chaining/immutability patterns if needed, though it mutates in place
}

export function find_planet(cx: number, cy: number, galaxy: GalaxySeed): GalaxySeed {
  let min_dist = 10000;
  let glx = { ...galaxy };
  let planet = { ...galaxy };
  let distance;
  let dx, dy;

  for (let i = 0; i < 256; i++) {
    dx = Math.abs(cx - glx.d);
    dy = Math.abs(cy - glx.b);

    if (dx > dy) distance = Math.floor((dx + dx + dy) / 2);
    else distance = Math.floor((dx + dy + dy) / 2);

    if (distance < min_dist) {
      min_dist = distance;
      planet = { ...glx };
    }

    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
  }

  return planet;
}

export function find_planet_number(planet: GalaxySeed, galaxy: GalaxySeed): number {
  const glx = { ...galaxy };
  for (let i = 0; i < 256; i++) {
    if (
      planet.a === glx.a &&
      planet.b === glx.b &&
      planet.c === glx.c &&
      planet.d === glx.d &&
      planet.e === glx.e &&
      planet.f === glx.f
    ) {
      return i;
    }
    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
  }
  return -1;
}

export function getGalaxySeedForNumber(
  currentSeed: GalaxySeed,
  currentGalaxyNumber: number,
  targetGalaxyNumber: number
): GalaxySeed {
  let seed = { ...currentSeed };
  const steps = ((targetGalaxyNumber - currentGalaxyNumber) % 8 + 8) % 8;
  for (let i = 0; i < steps; i++) {
    seed = next_galaxy(seed);
  }
  return seed;
}

export function name_planet(glx: GalaxySeed): string {
  let size;
  let gp = "";
  let x;
  let glx_copy = { ...glx }; // Operate on copy to avoid mutating actual galaxy seed during naming

  if ((glx_copy.a & 0x40) === 0) size = 3;
  else size = 4;

  for (let i = 0; i < size; i++) {
    x = glx_copy.f & 0x1F;
    if (x !== 0) {
      x += 12;
      x *= 2;
      gp += DIGRAMS.charAt(x);
      if (DIGRAMS.charAt(x + 1) !== '?') {
        gp += DIGRAMS.charAt(x + 1);
      }
    }
    waggle_galaxy(glx_copy);
  }

  return gp;
}

export function capitalise_name(name: string): string {
  if (!name) return "";
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

export function describe_inhabitants(planet: GalaxySeed): string {
  let inhab;
  let str = "(";

  if (planet.e < 128) {
    str += "Human Colonial";
  } else {
    inhab = Math.floor(planet.f / 4) & 7;
    if (inhab < 3) str += INHABITANT_DESC1[inhab];

    inhab = Math.floor(planet.f / 32);
    if (inhab < 6) str += INHABITANT_DESC2[inhab];

    inhab = (planet.d ^ planet.b) & 7;
    if (inhab < 6) str += INHABITANT_DESC3[inhab];

    inhab = (inhab + (planet.f & 3)) & 7;
    str += INHABITANT_DESC4[inhab];
  }

  str += "s)";
  return str;
}

export function generate_planet_data(planet_seed: GalaxySeed): PlanetData {
  const pl: any = {};

  pl.government = Math.floor(planet_seed.c / 8) & 7;
  pl.economy = planet_seed.b & 7;

  if (pl.government < 2) pl.economy = pl.economy | 2;

  pl.techlevel = pl.economy ^ 7;
  pl.techlevel += planet_seed.d & 3;
  pl.techlevel += Math.floor(pl.government / 2) + (pl.government & 1);

  pl.population = pl.techlevel * 4;
  pl.population += pl.government;
  pl.population += pl.economy;
  pl.population++;

  pl.productivity = (pl.economy ^ 7) + 3;
  pl.productivity *= pl.government + 4;
  pl.productivity *= pl.population;
  pl.productivity *= 8;

  pl.radius = (((planet_seed.f & 15) + 11) * 256) + planet_seed.d;
  
  pl.name = name_planet(planet_seed);

  return pl as PlanetData;
}

// Global for recursive description generation
let rnd_seed = { a: 0, b: 0, c: 0, d: 0 };

function expand_description(source: string, planet: GalaxySeed): string {
  let str = "";
  let ptr = 0;
  let num;
  let rnd;
  let option;
  
  while (ptr < source.length) {
    if (source.charAt(ptr) === '<') {
      ptr++;
      let temp = "";
      while (source.charAt(ptr) !== '>') {
        temp += source.charAt(ptr);
        ptr++;
      }
      ptr++; // skip >
      num = parseInt(temp, 10);
      
      rnd = gen_rnd_number(rnd_seed);
      option = 0;
      if (rnd >= 0x33) option++;
      if (rnd >= 0x66) option++;
      if (rnd >= 0x99) option++;
      if (rnd >= 0xCC) option++;
      
      if (DESC_LIST[num] && DESC_LIST[num][option]) {
        str += expand_description(DESC_LIST[num][option], planet);
      }
      continue;
    }

    if (source.charAt(ptr) === '%') {
      ptr++;
      switch (source.charAt(ptr)) {
        case 'H':
          str += capitalise_name(name_planet(planet));
          break;
        case 'I':
          str += capitalise_name(name_planet(planet));
          str += "ian"; // Simplistic suffix, original code has more complex pointer logic but this is close enough for TS
          break;
        case 'R':
          let len = gen_rnd_number(rnd_seed) & 3;
          for (let i = 0; i <= len; i++) {
            let x = gen_rnd_number(rnd_seed) & 0x3e;
            if (i === 0) str += DIGRAMS.charAt(x);
            else str += DIGRAMS.charAt(x).toLowerCase();
            str += DIGRAMS.charAt(x + 1).toLowerCase();
          }
          break;
      }
      ptr++;
      continue;
    }

    str += source.charAt(ptr);
    ptr++;
  }
  return str;
}

export function describe_planet(planet: GalaxySeed): string {
  // Initialize seed from planet data
  rnd_seed.a = planet.c;
  rnd_seed.b = planet.d;
  rnd_seed.c = planet.e;
  rnd_seed.d = planet.f;

  return expand_description("<14> is <22>.", planet);
}

export function calc_distance(p1: GalaxySeed, p2: GalaxySeed): number {
  let dx = Math.abs(p1.d - p2.d);
  let dy = Math.abs(p1.b - p2.b);
  
  // distance = sqrt(dx*dx + dy*dy/4) * 4
  return Math.floor(Math.sqrt(dx * dx + (dy * dy) / 4) * 4);
}

/**
 * Maps a chart vertical scale in [minYScale, maxYScale] to a normalized
 * logarithmic slider ratio in [0, 1], matching mouse-wheel exponential zoom.
 */
export function chartScaleToZoomRatio(
  yScale: number,
  minYScale: number,
  maxYScale: number
): number {
  if (!Number.isFinite(yScale) || !Number.isFinite(minYScale) || !Number.isFinite(maxYScale)) {
    return 0;
  }
  if (minYScale <= 0 || maxYScale <= minYScale) return 0;
  const clamped = Math.max(minYScale, Math.min(maxYScale, yScale));
  return Math.log(clamped / minYScale) / Math.log(maxYScale / minYScale);
}

/**
 * Maps a normalized slider ratio in [0, 1] back to a chart vertical scale
 * in [minYScale, maxYScale] using the same logarithmic curve as wheel zoom.
 */
export function chartZoomRatioToScale(
  ratio: number,
  minYScale: number,
  maxYScale: number
): number {
  if (!Number.isFinite(ratio) || !Number.isFinite(minYScale) || !Number.isFinite(maxYScale)) {
    return Math.max(0, minYScale || 0);
  }
  if (minYScale <= 0 || maxYScale <= minYScale) return Math.max(0, minYScale);
  const clamped = Math.max(0, Math.min(1, ratio));
  return minYScale * Math.pow(maxYScale / minYScale, clamped);
}