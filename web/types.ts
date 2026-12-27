
export interface GalaxySeed {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export enum Unit {
  TONNES = "t",
  KILOGRAMS = "kg",
  GRAMS = "g"
}

export interface StockItem {
  name: string;
  currentQuantity: number;
  currentPrice: number; // In tenths of credits (integer)
  basePrice: number;
  ecoAdjust: number;
  baseQuantity: number;
  mask: number;
  units: Unit;
}

export interface PlanetData {
  government: number;
  economy: number;
  techlevel: number;
  population: number;
  productivity: number;
  radius: number;
  name: string;
  description?: string;
}

export enum Equipment {
  FUEL, MISSILE, CARGO_BAY, ECM, FUEL_SCOOPS, ESCAPE_POD, ENERGY_BOMB, ENERGY_UNIT, DOCK_COMP, GAL_DRIVE,
  FRONT_PULSE, REAR_PULSE, LEFT_PULSE, RIGHT_PULSE,
  FRONT_BEAM, REAR_BEAM, LEFT_BEAM, RIGHT_BEAM,
  FRONT_MINING, REAR_MINING, LEFT_MINING, RIGHT_MINING,
  FRONT_MILITARY, REAR_MILITARY, LEFT_MILITARY, RIGHT_MILITARY,
  NAVAL_ENERGY_UNIT,
  CLOAKING_DEVICE
}

export enum LaserType {
  NONE = 0,
  PULSE = 0x0F,
  BEAM = 0x8F,
  MILITARY = 0x97,
  MINING = 0x32
}

export interface Commander {
  name: string;
  mission: number;
  shipX: number;
  shipY: number;
  galaxy: GalaxySeed;
  credits: number; // * 10
  fuel: number; // * 10 (7.0 LY = 70)
  galaxyNumber: number;
  frontLaser: LaserType;
  rearLaser: LaserType;
  leftLaser: LaserType;
  rightLaser: LaserType;
  cargoCapacity: number;
  currentCargo: number[]; // Array of quantities indexed by StockItem index
  equipment: number[]; // Array of flags/IDs
  missiles: number;
  legalStatus: number;
  marketRnd: number;
  score: number;
  jumpHistory?: { galaxy: number, d: number, b: number }[];
  unlockedIntel?: { galaxy: number, d: number, b: number }[];
}

export enum Screen {
  INTRO_ONE,
  INTRO_TWO,
  GALACTIC_CHART,
  SHORT_RANGE_CHART,
  PLANET_DATA,
  MARKET_PRICES,
  CMDR_STATUS,
  FRONT_VIEW,
  REAR_VIEW,
  LEFT_VIEW,
  RIGHT_VIEW,
  BREAK_PATTERN,
  INVENTORY,
  EQUIP_SHIP,
  OPTIONS,
  LOAD_CMDR,
  SAVE_CMDR,
  QUIT,
  GAME_OVER,
  SETTINGS,
  REMAP_KEYS,
  MODEL_VIEWER,
  DASHBOARD_DOCS,
  ESCAPE_POD,
  MISSION
}

export enum View {
  DOCKED,
  FLIGHT
}

export enum Condition {
  DOCKED = 0,
  GREEN = 1,
  YELLOW = 2,
  RED = 3
}

export type FlightMode = 'BATTLE' | 'LANDING';

export interface FlightState {
  speed: number;
  roll: number;
  climb: number;
  yaw?: number;
  strafeX?: number;
  strafeY?: number;
  frontShield: number;
  aftShield: number;
  energy: number;
  altitude: number;
  cabinTemp: number;
  laserTemp: number;
}

// --- Space / Physics Types ---

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export interface Star {
  x: number;
  y: number;
  z: number;
}

export type Matrix3 = [Vector3, Vector3, Vector3];

export enum ShipType {
  PLAYER = -96,
  SUN = -2,
  PLANET = -1,
  MISSILE = 1,
  CORIOLIS = 2,
  ESCAPE_CAPSULE = 3,
  ALLOY = 4,
  CARGO = 5,
  BOULDER = 6,
  ASTEROID = 7,
  ROCK = 8,
  SHUTTLE = 9,
  TRANSPORTER = 10,
  COBRA3 = 11,
  PYTHON = 12,
  BOA = 13,
  ANACONDA = 14,
  HERMIT = 15,
  VIPER = 16,
  SIDEWINDER = 17,
  MAMBA = 18,
  KRAIT = 19,
  ADDER = 20,
  GECKO = 21,
  COBRA1 = 22,
  WORM = 23,
  COBRA3_LONE = 24,
  ASP2 = 25,
  PYTHON_LONE = 26,
  FER_DE_LANCE = 27,
  MORAY = 28,
  THARGOID = 29,
  THARGLET = 30,
  CONSTRICTOR = 31,
  COUGAR = 32,
  DODEC = 33
}

export const FLG_DEAD = 1;
export const FLG_REMOVE = 2;
export const FLG_EXPLOSION = 4;
export const FLG_ANGRY = 8;
export const FLG_FIRING = 16;
export const FLG_HAS_ECM = 32;
export const FLG_HOSTILE = 64;
export const FLG_CLOAKED = 128;
export const FLG_FLY_TO_PLANET = 256;
export const FLG_FLY_TO_STATION = 512;
export const FLG_INACTIVE = 1024;
export const FLG_SLOW = 2048;
export const FLG_BOLD = 4096;
export const FLG_POLICE = 8192;

export interface UniverseObject {
  type: ShipType;
  location: Vector3;
  rotmat: Matrix3;
  rotx: number;
  rotz: number;
  flags: number;
  energy: number;
  velocity: number;
  acceleration: number;
  missiles: number;
  target: number;
  bravery: number;
  exp_delta: number;
  exp_seed: number;
  distance: number;
}

export const MISSILE_UNARMED = -2;
export const MISSILE_ARMED = -1;
