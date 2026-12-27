
import { ShipType } from '../types';

export interface ShipDef {
  name: string;
  size: number; // Hitbox radius approx
  maxLoot: number; // Maximum cargo/alloy canisters dropped (shipdata.c max_loot)
  bounty: number;
  energy: number; // Health
  velocity: number; // Max speed
  missiles: number;
  laserStrength: number;
  bravery: number;
  expDelta: number;
}

// Data derived from shipdata.c / elite.c
export const SHIP_DATA: Record<number, ShipDef> = {
  [ShipType.MISSILE]:       { name: "Missile",          size: 20,  maxLoot: 0,  bounty: 0,    energy: 2,   velocity: 32, missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.CORIOLIS]:      { name: "Coriolis Station", size: 200, maxLoot: 0,  bounty: 0,    energy: 100, velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.ESCAPE_CAPSULE]:{ name: "Escape Capsule",   size: 30,  maxLoot: 0,  bounty: 0,    energy: 1,   velocity: 1,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.ALLOY]:         { name: "Alloy Plate",      size: 20,  maxLoot: 0,  bounty: 0,    energy: 1,   velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.CARGO]:         { name: "Cargo Canister",   size: 20,  maxLoot: 0,  bounty: 0,    energy: 1,   velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.BOULDER]:       { name: "Boulder",          size: 30,  maxLoot: 0,  bounty: 0,    energy: 10,  velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.ASTEROID]:      { name: "Asteroid",         size: 80,  maxLoot: 0,  bounty: 0,    energy: 10,  velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.ROCK]:          { name: "Rock",             size: 20,  maxLoot: 0,  bounty: 0,    energy: 1,   velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.SHUTTLE]:       { name: "Shuttle",          size: 40,  maxLoot: 15, bounty: 0,    energy: 15,  velocity: 6,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.TRANSPORTER]:   { name: "Transporter",      size: 100, maxLoot: 0,  bounty: 0,    energy: 35,  velocity: 3,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.COBRA3]:        { name: "Cobra Mk III",     size: 60,  maxLoot: 3,  bounty: 100,  energy: 50,  velocity: 16, missiles: 4, laserStrength: 15, bravery: 50,  expDelta: 0 },
  [ShipType.PYTHON]:        { name: "Python",           size: 70,  maxLoot: 5,  bounty: 250,  energy: 75,  velocity: 10, missiles: 2, laserStrength: 20, bravery: 60,  expDelta: 0 },
  [ShipType.BOA]:           { name: "Boa",              size: 80,  maxLoot: 5,  bounty: 300,  energy: 85,  velocity: 8,  missiles: 2, laserStrength: 25, bravery: 70,  expDelta: 0 },
  [ShipType.ANACONDA]:      { name: "Anaconda",         size: 110, maxLoot: 7,  bounty: 500,  energy: 120, velocity: 6,  missiles: 4, laserStrength: 40, bravery: 90,  expDelta: 0 },
  [ShipType.HERMIT]:        { name: "Rock Hermit",      size: 90,  maxLoot: 7,  bounty: 50,   energy: 100, velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.VIPER]:         { name: "Viper",            size: 40,  maxLoot: 0,  bounty: 0,    energy: 40,  velocity: 24, missiles: 1, laserStrength: 15, bravery: 80,  expDelta: 0 },
  [ShipType.SIDEWINDER]:    { name: "Sidewinder",       size: 35,  maxLoot: 0,  bounty: 60,   energy: 35,  velocity: 15, missiles: 0, laserStrength: 15, bravery: 40,  expDelta: 0 },
  [ShipType.MAMBA]:         { name: "Mamba",            size: 40,  maxLoot: 1,  bounty: 70,   energy: 45,  velocity: 20, missiles: 1, laserStrength: 15, bravery: 65,  expDelta: 0 },
  [ShipType.KRAIT]:         { name: "Krait",            size: 40,  maxLoot: 1,  bounty: 80,   energy: 35,  velocity: 18, missiles: 1, laserStrength: 15, bravery: 50,  expDelta: 0 },
  [ShipType.ADDER]:         { name: "Adder",            size: 35,  maxLoot: 0,  bounty: 40,   energy: 25,  velocity: 14, missiles: 1, laserStrength: 10, bravery: 40,  expDelta: 0 },
  [ShipType.GECKO]:         { name: "Gecko",            size: 40,  maxLoot: 0,  bounty: 50,   energy: 35,  velocity: 16, missiles: 0, laserStrength: 15, bravery: 45,  expDelta: 0 },
  [ShipType.COBRA1]:        { name: "Cobra Mk I",       size: 50,  maxLoot: 3,  bounty: 75,   energy: 45,  velocity: 14, missiles: 1, laserStrength: 15, bravery: 55,  expDelta: 0 },
  [ShipType.WORM]:          { name: "Worm",             size: 40,  maxLoot: 0,  bounty: 10,   energy: 20,  velocity: 10, missiles: 0, laserStrength: 10, bravery: 20,  expDelta: 0 },
  [ShipType.COBRA3_LONE]:   { name: "Cobra Mk III",     size: 60,  maxLoot: 1,  bounty: 150,  energy: 60,  velocity: 16, missiles: 4, laserStrength: 20, bravery: 85,  expDelta: 0 },
  [ShipType.ASP2]:          { name: "Asp Mk II",        size: 50,  maxLoot: 0,  bounty: 200,  energy: 60,  velocity: 18, missiles: 2, laserStrength: 15, bravery: 80,  expDelta: 0 },
  [ShipType.PYTHON_LONE]:   { name: "Python",           size: 70,  maxLoot: 2,  bounty: 350,  energy: 85,  velocity: 10, missiles: 2, laserStrength: 25, bravery: 85,  expDelta: 0 },
  [ShipType.FER_DE_LANCE]:  { name: "Fer-de-Lance",     size: 55,  maxLoot: 0,  bounty: 250,  energy: 70,  velocity: 20, missiles: 4, laserStrength: 35, bravery: 95,  expDelta: 0 },
  [ShipType.MORAY]:         { name: "Moray Starboat",   size: 45,  maxLoot: 1,  bounty: 70,   energy: 45,  velocity: 12, missiles: 0, laserStrength: 10, bravery: 40,  expDelta: 0 },
  [ShipType.THARGOID]:      { name: "Thargoid",         size: 70,  maxLoot: 0,  bounty: 500,  energy: 240, velocity: 12, missiles: 6, laserStrength: 18, bravery: 100, expDelta: 0 },
  [ShipType.THARGLET]:      { name: "Thargon",          size: 20,  maxLoot: 0,  bounty: 50,   energy: 20,  velocity: 20, missiles: 0, laserStrength: 8,  bravery: 100, expDelta: 0 },
  [ShipType.CONSTRICTOR]:   { name: "Constrictor",      size: 50,  maxLoot: 3,  bounty: 1000, energy: 150, velocity: 22, missiles: 4, laserStrength: 50, bravery: 120, expDelta: 0 },
  [ShipType.COUGAR]:        { name: "Cougar",           size: 60,  maxLoot: 3,  bounty: 800,  energy: 252, velocity: 40, missiles: 4, laserStrength: 26, bravery: 121, expDelta: 0 },
  [ShipType.DODEC]:         { name: "Dodo Station",     size: 250, maxLoot: 0,  bounty: 0,    energy: 100, velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.SUN]:           { name: "Sun",              size: 500, maxLoot: 0,  bounty: 0,    energy: 0,   velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
  [ShipType.PLANET]:        { name: "Planet",           size: 1000,maxLoot: 0,  bounty: 0,    energy: 0,   velocity: 0,  missiles: 0, laserStrength: 0,  bravery: 0,   expDelta: 0 },
};
