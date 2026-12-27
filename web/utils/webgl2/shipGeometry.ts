// Pre-built WebGL2 VAO geometry cache for all 33 authentic Elite ship models
// Features:
// - Normal-based 4-view orthographic UVs matching the 1024x1024 SVG decal atlas
// - Automatic detection of "floating" (unattached) n-gons placed in a depth-winning pass
// - Real 3D tapered gunmetal thruster nozzle bells + glowing plasma exhaust cones
//   for every propelled spacecraft (including classic ships that lacked rear thruster patches)

import { SHIP_MODELS_3D, ShipMaterialType, ShipModel3D } from '../../data/shipModels3D';
import { ShipType } from '../../types';
import {
  computeFaceAtlasUVs,
  computeShipBounds,
  getFaceUnitNormal,
} from './shipProjection';

function materialToId(mat?: ShipMaterialType): number {
  switch (mat) {
    case 'GLASS': return 1.0;
    case 'THRUSTER': return 2.0;
    case 'ROCK': return 3.0;
    case 'BAY': return 4.0;
    default: return 0.0; // HULL
  }
}

export interface ShipGPUMesh {
  solidVao: WebGLVertexArrayObject;
  solidVertexCount: number;
  floatingVao: WebGLVertexArrayObject | null;
  floatingVertexCount: number;
  detailLineVao: WebGLVertexArrayObject | null;
  detailLineVertexCount: number;
  wireVao: WebGLVertexArrayObject;
  wireVertexCount: number;
  doubleSided: boolean;
  buffers: WebGLBuffer[];
}

// Small outward lift (in Elite model units) for floating unattached n-gons and
// unattached markings so decals quantized slightly inside the hull plane always win Z-depth.
export const FLOATING_NORMAL_OFFSET = 0.85;

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return [r, g, b];
}

function normalizeVec3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len > 1e-5) return [x / len, y / len, z / len];
  return [0, 0, 0];
}

export function findMainHullVertices(model: ShipModel3D): Set<number> {
  const polyIndices: number[] = [];
  for (let i = 0; i < model.faces.length; i++) {
    if (model.faces[i].pts.length >= 3) polyIndices.push(i);
  }

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let curr = x;
    while (curr !== root) {
      const next = parent.get(curr)!;
      parent.set(curr, root);
      curr = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const fi of polyIndices) {
    const pts = model.faces[fi].pts;
    for (const p of pts) {
      if (!parent.has(p)) parent.set(p, p);
    }
    for (let k = 1; k < pts.length; k++) {
      union(pts[0], pts[k]);
    }
  }

  // Largest connected component of polygon faces is the attached spacecraft/station hull
  const compFaceCounts = new Map<number, number>();
  for (const fi of polyIndices) {
    const root = find(model.faces[fi].pts[0]);
    compFaceCounts.set(root, (compFaceCounts.get(root) ?? 0) + 1);
  }

  let mainHullRoot = -1;
  let maxFaces = -1;
  for (const [root, count] of compFaceCounts.entries()) {
    if (count > maxFaces) {
      maxFaces = count;
      mainHullRoot = root;
    }
  }

  const hullVerts = new Set<number>();
  for (const v of parent.keys()) {
    if (find(v) === mainHullRoot) hullVerts.add(v);
  }
  return hullVerts;
}

// ============================================================================
// 3D THRUSTER NOZZLE BELL & GLOWING PLASMA CONE SPECIFICATIONS
// ============================================================================
export interface ThrusterConeSpec {
  cx: number;
  cy: number;
  cz: number;
  dx: number;
  dy: number;
  dz: number;
  rx: number;
  ry: number;
  embedLen?: number; // extra depth along -D so horizontal nozzles embed solidly into sloped rear hulls
  bellLen: number;
  plumeLen: number;
  flameColor: string;
}

export interface StationBeaconSpec {
  x: number;
  y: number;
  z: number;
  color: string;
  size: number;
  mode: 'BLINK' | 'STROBE' | 'PULSE';
  rate: number;  // cycles per second
  phase: number; // phase offset in radians
}

// Curated 3D engine thruster cone placements for ALL propelled spacecraft
// (replaces flat patches with physical 3D nozzles + adds real cones to ships that lacked them!)
export const SHIP_THRUSTER_CONES: Record<number, ThrusterConeSpec[]> = {
  // #1 Missile — single rear rocket motor
  [ShipType.MISSILE]: [
    { cx: 0, cy: 0, cz: -44, dx: 0, dy: 0, dz: -1, rx: 6.2, ry: 6.2, bellLen: 7, plumeLen: 13, flameColor: '#ff5c1c' },
  ],
  // #3 Escape Capsule (horizontal after rotZ +90°) — horizontal retro-booster embedded into sloped stern f0
  [ShipType.ESCAPE_CAPSULE]: [
    { cx: 0, cy: 0.5, cz: -7.5, dx: 0, dy: 0, dz: -1, rx: 4.5, ry: 4.2, embedLen: 5.5, bellLen: 6.5, plumeLen: 10, flameColor: '#ff6624' },
  ],
  // #9 Orbit Shuttle — single wide ferry drive
  [ShipType.SHUTTLE]: [
    { cx: 0, cy: 0, cz: -27, dx: 0, dy: 0, dz: -1, rx: 6.2, ry: 4.2, bellLen: 6, plumeLen: 10, flameColor: '#ff5222' },
  ],
  // #10 Transporter — twin rear drives across the wide exhaust slot
  [ShipType.TRANSPORTER]: [
    { cx: -7.5, cy: -1, cz: -26, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 3.4, bellLen: 6, plumeLen: 10, flameColor: '#ff4e22' },
    { cx: 7.5, cy: -1, cz: -26, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 3.4, bellLen: 6, plumeLen: 10, flameColor: '#ff4e22' },
  ],
  // #11 Cobra MkIII (Trader) — dual massive main drives + twin wingtip attitude cones
  [ShipType.COBRA3]: [
    { cx: -22, cy: -2, cz: -40, dx: 0, dy: 0, dz: -1, rx: 12.5, ry: 11.5, bellLen: 13, plumeLen: 22, flameColor: '#ff4c1e' },
    { cx: 22, cy: -2, cz: -40, dx: 0, dy: 0, dz: -1, rx: 12.5, ry: 11.5, bellLen: 13, plumeLen: 22, flameColor: '#ff4c1e' },
    { cx: -83, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 5.2, bellLen: 8, plumeLen: 13, flameColor: '#ff3a1c' },
    { cx: 83, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 5.2, bellLen: 8, plumeLen: 13, flameColor: '#ff3a1c' },
  ],
  // #24 Cobra MkIII (Pirate) — same 4-thruster geometry with aggressive fiery orange-red plasma
  [ShipType.COBRA3_LONE]: [
    { cx: -22, cy: -2, cz: -40, dx: 0, dy: 0, dz: -1, rx: 12.5, ry: 11.5, bellLen: 13, plumeLen: 24, flameColor: '#ff3814' },
    { cx: 22, cy: -2, cz: -40, dx: 0, dy: 0, dz: -1, rx: 12.5, ry: 11.5, bellLen: 13, plumeLen: 24, flameColor: '#ff3814' },
    { cx: -83, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 5.2, bellLen: 8, plumeLen: 14, flameColor: '#ff2e12' },
    { cx: 83, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 5.2, bellLen: 8, plumeLen: 14, flameColor: '#ff2e12' },
  ],
  // #12 Python (Trader) — ADDED twin heavy industrial freighter engine bells!
  [ShipType.PYTHON]: [
    { cx: -19, cy: 0, cz: -112, dx: 0, dy: 0, dz: -1, rx: 14, ry: 13, bellLen: 18, plumeLen: 30, flameColor: '#ff5e1e' },
    { cx: 19, cy: 0, cz: -112, dx: 0, dy: 0, dz: -1, rx: 14, ry: 13, bellLen: 18, plumeLen: 30, flameColor: '#ff5e1e' },
  ],
  // #26 Python (Pirate) — ADDED twin heavy raider engine bells!
  [ShipType.PYTHON_LONE]: [
    { cx: -19, cy: 0, cz: -112, dx: 0, dy: 0, dz: -1, rx: 14, ry: 13, bellLen: 18, plumeLen: 32, flameColor: '#ff3e14' },
    { cx: 19, cy: 0, cz: -112, dx: 0, dy: 0, dz: -1, rx: 14, ry: 13, bellLen: 18, plumeLen: 32, flameColor: '#ff3e14' },
  ],
  // #13 Boa — massive cruiser central thruster bell
  [ShipType.BOA]: [
    { cx: 0, cy: -4, cz: -107, dx: 0, dy: 0, dz: -1, rx: 12, ry: 9, bellLen: 16, plumeLen: 26, flameColor: '#ff4e22' },
  ],
  // #14 Anaconda — 3 horizontal super-freighter thrusters deeply embedded into sloped aft pentagons (f0, f1, f5)
  [ShipType.ANACONDA]: [
    { cx: 0, cy: -16, cz: -38, dx: 0, dy: 0, dz: -1, rx: 12.0, ry: 11.0, embedLen: 22, bellLen: 22, plumeLen: 28, flameColor: '#40e878' },
    { cx: -24, cy: 17, cz: -40, dx: 0, dy: 0, dz: -1, rx: 10.5, ry: 10.5, embedLen: 18, bellLen: 18, plumeLen: 24, flameColor: '#40e878' },
    { cx: 24, cy: 17, cz: -40, dx: 0, dy: 0, dz: -1, rx: 10.5, ry: 10.5, embedLen: 18, bellLen: 18, plumeLen: 24, flameColor: '#40e878' },
  ],
  // #16 Viper — twin high-energy GalCop cyan-blue afterburner cones
  [ShipType.VIPER]: [
    { cx: -17, cy: 0, cz: -24, dx: 0, dy: 0, dz: -1, rx: 7.5, ry: 6.5, bellLen: 10, plumeLen: 18, flameColor: '#2ec8ff' },
    { cx: 17, cy: 0, cz: -24, dx: 0, dy: 0, dz: -1, rx: 7.5, ry: 6.5, bellLen: 10, plumeLen: 18, flameColor: '#2ec8ff' },
  ],
  // #17 Sidewinder — twin booster cones set into the wide rear engine bay
  [ShipType.SIDEWINDER]: [
    { cx: -7.5, cy: 0, cz: -28, dx: 0, dy: 0, dz: -1, rx: 5.5, ry: 4.8, bellLen: 8, plumeLen: 14, flameColor: '#ff5620' },
    { cx: 7.5, cy: 0, cz: -28, dx: 0, dy: 0, dz: -1, rx: 5.5, ry: 4.8, bellLen: 8, plumeLen: 14, flameColor: '#ff5620' },
  ],
  // #18 Mamba — main central racing thruster + twin outboard wing thrusters
  [ShipType.MAMBA]: [
    { cx: 0, cy: 0, cz: -32, dx: 0, dy: 0, dz: -1, rx: 6.8, ry: 4.0, bellLen: 9, plumeLen: 16, flameColor: '#ff421e' },
    { cx: -35, cy: 0, cz: -32, dx: 0, dy: 0, dz: -1, rx: 3.6, ry: 3.6, bellLen: 6.5, plumeLen: 11, flameColor: '#ff421e' },
    { cx: 35, cy: 0, cz: -32, dx: 0, dy: 0, dz: -1, rx: 3.6, ry: 3.6, bellLen: 6.5, plumeLen: 11, flameColor: '#ff421e' },
  ],
  // #19 Krait — twin horizontal rear drive cones deeply embedded into canted stern faces f4/f5
  [ShipType.KRAIT]: [
    { cx: -24, cy: 0, cz: -36, dx: 0, dy: 0, dz: -1, rx: 7.2, ry: 6.8, embedLen: 12, bellLen: 13, plumeLen: 18, flameColor: '#ff4620' },
    { cx: 24, cy: 0, cz: -36, dx: 0, dy: 0, dz: -1, rx: 7.2, ry: 6.8, embedLen: 12, bellLen: 13, plumeLen: 18, flameColor: '#ff4620' },
  ],
  // #20 Adder — twin compact rear booster cones
  [ShipType.ADDER]: [
    { cx: -9.5, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 4.2, bellLen: 7.5, plumeLen: 13, flameColor: '#ff4a20' },
    { cx: 9.5, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 5.2, ry: 4.2, bellLen: 7.5, plumeLen: 13, flameColor: '#ff4a20' },
  ],
  // #21 Gecko — central main drive + twin horizontal flanking boosters embedded into angled rear cheeks f6/f8
  [ShipType.GECKO]: [
    { cx: 0, cy: -3, cz: -23, dx: 0, dy: 0, dz: -1, rx: 8.0, ry: 6.5, embedLen: 2, bellLen: 9, plumeLen: 15, flameColor: '#ff441e' },
    { cx: -26, cy: -2.5, cz: -19.5, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 4.6, embedLen: 9, bellLen: 10, plumeLen: 13, flameColor: '#ff441e' },
    { cx: 26, cy: -2.5, cz: -19.5, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 4.6, embedLen: 9, bellLen: 10, plumeLen: 13, flameColor: '#ff441e' },
  ],
  // #22 Cobra MkI — classic twin Faulcon rear engine cones
  [ShipType.COBRA1]: [
    { cx: -17, cy: 0, cz: -38, dx: 0, dy: 0, dz: -1, rx: 9.0, ry: 7.5, bellLen: 11, plumeLen: 19, flameColor: '#ff4e20' },
    { cx: 17, cy: 0, cz: -38, dx: 0, dy: 0, dz: -1, rx: 9.0, ry: 7.5, bellLen: 11, plumeLen: 19, flameColor: '#ff4e20' },
  ],
  // #23 Worm — twin compact lander drive cones
  [ShipType.WORM]: [
    { cx: -9, cy: 2, cz: -25, dx: 0, dy: 0, dz: -1, rx: 5.0, ry: 5.0, bellLen: 6.5, plumeLen: 11, flameColor: '#ff5c24' },
    { cx: 9, cy: 2, cz: -25, dx: 0, dy: 0, dz: -1, rx: 5.0, ry: 5.0, bellLen: 6.5, plumeLen: 11, flameColor: '#ff5c24' },
  ],
  // #25 Asp MkII — twin military cyan-blue ion cones
  [ShipType.ASP2]: [
    { cx: -10, cy: 0, cz: -45, dx: 0, dy: 0, dz: -1, rx: 6.4, ry: 4.2, bellLen: 9, plumeLen: 16, flameColor: '#36c2ff' },
    { cx: 10, cy: 0, cz: -45, dx: 0, dy: 0, dz: -1, rx: 6.4, ry: 4.2, bellLen: 9, plumeLen: 16, flameColor: '#36c2ff' },
  ],
  // #27 Fer-de-Lance — twin executive plasma cones
  [ShipType.FER_DE_LANCE]: [
    { cx: -6.5, cy: -6, cz: -52, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 5.2, bellLen: 10, plumeLen: 17, flameColor: '#ff4a20' },
    { cx: 6.5, cy: -6, cz: -52, dx: 0, dy: 0, dz: -1, rx: 5.4, ry: 5.2, bellLen: 10, plumeLen: 17, flameColor: '#ff4a20' },
  ],
  // #28 Moray Star Boat — horizontal aqua-plasma drive deeply embedded into sloped stern face f4
  [ShipType.MORAY]: [
    { cx: 0, cy: -7.5, cz: -22, dx: 0, dy: 0, dz: -1, rx: 7.4, ry: 5.5, embedLen: 14, bellLen: 15, plumeLen: 17, flameColor: '#30dcff' },
  ],
  // #30 Thargon — horizontal alien emerald-plasma drone thruster embedded into sloped rear face f3
  [ShipType.THARGLET]: [
    { cx: 0, cy: -0.5, cz: -28.5, dx: 0, dy: 0, dz: -1, rx: 6.2, ry: 4.4, embedLen: 7.5, bellLen: 8.5, plumeLen: 14, flameColor: '#3aff9a' },
  ],
  // #31 Constrictor — twin naval prototype plasma cones
  [ShipType.CONSTRICTOR]: [
    { cx: -17, cy: 3, cz: -40, dx: 0, dy: 0, dz: -1, rx: 8.0, ry: 6.2, bellLen: 11, plumeLen: 19, flameColor: '#ffaa28' },
    { cx: 17, cy: 3, cz: -40, dx: 0, dy: 0, dz: -1, rx: 8.0, ry: 6.2, bellLen: 11, plumeLen: 19, flameColor: '#ffaa28' },
  ],
  // #32 Cougar — twin stealth prototype ion cones
  [ShipType.COUGAR]: [
    { cx: -16, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 8.2, ry: 6.5, bellLen: 11, plumeLen: 19, flameColor: '#44b8ff' },
    { cx: 16, cy: 0, cz: -40, dx: 0, dy: 0, dz: -1, rx: 8.2, ry: 6.5, bellLen: 11, plumeLen: 19, flameColor: '#44b8ff' },
  ],
};

export function has3dThrusterCones(typeId: number): boolean {
  return Boolean(SHIP_THRUSTER_CONES[typeId]?.length);
}

// Emissive blinking navigation & docking-bay approach beacons for Coriolis (#2) & Dodec (#33)
export const STATION_BEACONS: Record<number, StationBeaconSpec[]> = {
  [ShipType.CORIOLIS]: [
    // Docking slot approach alignment beacons (+Z face at z=160)
    { x: -54, y: 0, z: 164, color: '#ff3b30', size: 16, mode: 'BLINK', rate: 1.15, phase: 0.0 },
    { x: 54, y: 0, z: 164, color: '#32ff7e', size: 16, mode: 'BLINK', rate: 1.15, phase: Math.PI },
    { x: 0, y: 34, z: 164, color: '#ffd233', size: 13, mode: 'PULSE', rate: 1.8, phase: 0.0 },
    { x: 0, y: -34, z: 164, color: '#ffd233', size: 13, mode: 'PULSE', rate: 1.8, phase: Math.PI * 0.5 },
    // 4 docking-face corner strobe beacons
    { x: 0, y: 154, z: 164, color: '#ffaa33', size: 15, mode: 'STROBE', rate: 0.85, phase: 0.0 },
    { x: 154, y: 0, z: 164, color: '#fff2cc', size: 15, mode: 'STROBE', rate: 0.85, phase: 1.57 },
    { x: 0, y: -154, z: 164, color: '#ffaa33', size: 15, mode: 'STROBE', rate: 0.85, phase: 3.14 },
    { x: -154, y: 0, z: 164, color: '#fff2cc', size: 15, mode: 'STROBE', rate: 0.85, phase: 4.71 },
    // Equatorial hull aviation strobes
    { x: 164, y: 164, z: 0, color: '#ff4238', size: 14, mode: 'STROBE', rate: 0.7, phase: 0.4 },
    { x: -164, y: 164, z: 0, color: '#40f0ff', size: 14, mode: 'STROBE', rate: 0.7, phase: 2.0 },
    { x: -164, y: -164, z: 0, color: '#ff4238', size: 14, mode: 'STROBE', rate: 0.7, phase: 3.6 },
    { x: 164, y: -164, z: 0, color: '#40f0ff', size: 14, mode: 'STROBE', rate: 0.7, phase: 5.2 },
    // Aft corner pulsing markers
    { x: 0, y: 154, z: -164, color: '#ffd233', size: 12, mode: 'PULSE', rate: 0.9, phase: 0.2 },
    { x: 0, y: -154, z: -164, color: '#ffd233', size: 12, mode: 'PULSE', rate: 0.9, phase: 3.3 },
    { x: 154, y: 0, z: -164, color: '#32ff7e', size: 12, mode: 'BLINK', rate: 0.9, phase: 1.5 },
    { x: -154, y: 0, z: -164, color: '#ff3b30', size: 12, mode: 'BLINK', rate: 0.9, phase: 4.7 },
  ],
  [ShipType.DODEC]: [
    // Docking slot approach alignment beacons (+Z face at z=196)
    { x: -58, y: 0, z: 200, color: '#ff3b30', size: 17, mode: 'BLINK', rate: 1.2, phase: 0.0 },
    { x: 58, y: 0, z: 200, color: '#32ff7e', size: 17, mode: 'BLINK', rate: 1.2, phase: Math.PI },
    { x: 0, y: 38, z: 200, color: '#ffd233', size: 14, mode: 'PULSE', rate: 1.9, phase: 0.0 },
    { x: 0, y: -38, z: 200, color: '#ffd233', size: 14, mode: 'PULSE', rate: 1.9, phase: Math.PI * 0.5 },
    // 5 front pentagon vertex chase strobes
    { x: -150, y: 0, z: 200, color: '#ffd233', size: 15, mode: 'STROBE', rate: 0.9, phase: 0.0 },
    { x: -46, y: 143, z: 200, color: '#e8f6ff', size: 15, mode: 'STROBE', rate: 0.9, phase: 1.26 },
    { x: 121, y: 88, z: 200, color: '#ffd233', size: 15, mode: 'STROBE', rate: 0.9, phase: 2.51 },
    { x: 121, y: -88, z: 200, color: '#e8f6ff', size: 15, mode: 'STROBE', rate: 0.9, phase: 3.77 },
    { x: -46, y: -143, z: 200, color: '#ffd233', size: 15, mode: 'STROBE', rate: 0.9, phase: 5.03 },
    // 5 equatorial outer navigation beacons
    { x: -247, y: 0, z: 46, color: '#ff4238', size: 15, mode: 'STROBE', rate: 0.65, phase: 0.2 },
    { x: -76, y: 235, z: 46, color: '#40f0ff', size: 15, mode: 'STROBE', rate: 0.65, phase: 1.5 },
    { x: 200, y: 146, z: 46, color: '#32ff7e', size: 15, mode: 'STROBE', rate: 0.65, phase: 2.8 },
    { x: 200, y: -146, z: 46, color: '#ff4238', size: 15, mode: 'STROBE', rate: 0.65, phase: 4.1 },
    { x: -76, y: -235, z: 46, color: '#40f0ff', size: 15, mode: 'STROBE', rate: 0.65, phase: 5.4 },
  ],
};

// Alternating red/blue GalCop police strobe lights for FLG_POLICE Vipers
export const POLICE_BEACONS: Record<number, StationBeaconSpec[]> = {
  [ShipType.VIPER]: [
    // Dorsal lightbar (red port, blue starboard)
    { x: -12, y: 17, z: 0, color: '#ff2430', size: 10, mode: 'BLINK', rate: 2.2, phase: 0.0 },
    { x: 12, y: 17, z: 0, color: '#2080ff', size: 10, mode: 'BLINK', rate: 2.2, phase: Math.PI },
    // Wingtip strobes (alternating red/blue)
    { x: -48, y: 0, z: -24, color: '#ff2430', size: 9, mode: 'STROBE', rate: 2.2, phase: 0.0 },
    { x: 48, y: 0, z: -24, color: '#2080ff', size: 9, mode: 'STROBE', rate: 2.2, phase: Math.PI },
    // Ventral pursuit strobe
    { x: 0, y: -17, z: 0, color: '#ff2430', size: 9, mode: 'BLINK', rate: 2.2, phase: Math.PI * 0.5 },
  ],
};

// Appends a 10-sided 3D tapered metallic nozzle bell + recessed glowing core + glowing exhaust plume cone
// UV sentinel (-1, axialT) bypasses the hull SVG atlas and drives plasma turbulence + apex flicker in shaders:
//   uv.y = 0.0 -> recessed engine throat core disc (no wobble)
//   uv.y = 0.45 -> exhaust plume base ring
//   uv.y = 1.0 -> exhaust plume apex tip (ripples & pulses along flame axis!)
function appendThrusterCone(target: number[], spec: ThrusterConeSpec): void {
  const SEGMENTS = 10;
  const [dx, dy, dz] = normalizeVec3(spec.dx, spec.dy, spec.dz);

  // Build orthonormal basis (U, V, D) where U x V = D so CW winding is strictly outward!
  const refX = Math.abs(dy) < 0.9 ? 0 : 1;
  const refY = Math.abs(dy) < 0.9 ? 1 : 0;
  const refZ = 0;
  // U = normalize(ref x D)
  const [ux, uy, uz] = normalizeVec3(
    refY * dz - refZ * dy,
    refZ * dx - refX * dz,
    refX * dy - refY * dx
  );
  // V = D x U -> then U x V = D!
  const vx = dy * uz - dz * uy;
  const vy = dz * ux - dx * uz;
  const vz = dx * uy - dy * ux;

  const baseScale = 1.0;
  const tipScale = 0.78;
  const innerScale = 0.62;
  const plumeScale = 0.56;

  // Gunmetal outer nozzle bell colors
  const bellR0 = 0.17, bellG0 = 0.21, bellB0 = 0.26;
  const bellR1 = 0.28, bellG1 = 0.33, bellB1 = 0.40;
  const lipR = 0.42, lipG = 0.47, lipB = 0.54;
  const [fr, fg, fb] = hexToRgb(spec.flameColor);

  const pushVert = (
    px: number, py: number, pz: number,
    nx: number, ny: number, nz: number,
    r: number, g: number, b: number,
    matId: number,
    flameT = -1.0
  ) => {
    target.push(px, py, pz, nx, ny, nz, r, g, b, matId, -1.0, flameT);
  };

  const ringPoint = (theta: number, scale: number, axialOffset: number): [number, number, number] => {
    const c = Math.cos(theta) * spec.rx * scale;
    const s = Math.sin(theta) * spec.ry * scale;
    return [
      spec.cx + ux * c + vx * s + dx * axialOffset,
      spec.cy + uy * c + vy * s + dy * axialOffset,
      spec.cz + uz * c + vz * s + dz * axialOffset,
    ];
  };

  const radialNormal = (theta: number, tilt: number): [number, number, number] => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return normalizeVec3(
      ux * c + vx * s + dx * tilt,
      uy * c + vy * s + dy * tilt,
      uz * c + vz * s + dz * tilt
    );
  };

  const coreCenter: [number, number, number] = [
    spec.cx + dx * (spec.bellLen * 0.78),
    spec.cy + dy * (spec.bellLen * 0.78),
    spec.cz + dz * (spec.bellLen * 0.78),
  ];

  const plumeApex: [number, number, number] = [
    spec.cx + dx * (spec.bellLen + spec.plumeLen),
    spec.cy + dy * (spec.bellLen + spec.plumeLen),
    spec.cz + dz * (spec.bellLen + spec.plumeLen),
  ];

  const embedDepth = spec.embedLen ?? 1.2;

  for (let i = 0; i < SEGMENTS; i++) {
    const a0 = (i / SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / SEGMENTS) * Math.PI * 2;
    const aMid = (a0 + a1) * 0.5;

    // Embed base ring along -D inside sloped rear hulls so nozzle sits solidly attached with zero gap
    const b0 = ringPoint(a0, baseScale, -embedDepth);
    const b1 = ringPoint(a1, baseScale, -embedDepth);
    const t0 = ringPoint(a0, tipScale, spec.bellLen);
    const t1 = ringPoint(a1, tipScale, spec.bellLen);
    const in0 = ringPoint(a0, innerScale, spec.bellLen * 0.82);
    const in1 = ringPoint(a1, innerScale, spec.bellLen * 0.82);
    const pl0 = ringPoint(a0, plumeScale, spec.bellLen * 0.92);
    const pl1 = ringPoint(a1, plumeScale, spec.bellLen * 0.92);

    const [bnx, bny, bnz] = radialNormal(aMid, 0.22);

    // 1. Outer gunmetal nozzle bell frustum (front-facing CW: B0, B1, T0 and B1, T1, T0)
    pushVert(b0[0], b0[1], b0[2], bnx, bny, bnz, bellR0, bellG0, bellB0, 0.0);
    pushVert(b1[0], b1[1], b1[2], bnx, bny, bnz, bellR0, bellG0, bellB0, 0.0);
    pushVert(t0[0], t0[1], t0[2], bnx, bny, bnz, bellR1, bellG1, bellB1, 0.0);

    pushVert(b1[0], b1[1], b1[2], bnx, bny, bnz, bellR0, bellG0, bellB0, 0.0);
    pushVert(t1[0], t1[1], t1[2], bnx, bny, bnz, bellR1, bellG1, bellB1, 0.0);
    pushVert(t0[0], t0[1], t0[2], bnx, bny, bnz, bellR1, bellG1, bellB1, 0.0);

    // 2. Metallic bevel lip at nozzle rim facing along +D (T0, T1, IN0 and T1, IN1, IN0)
    pushVert(t0[0], t0[1], t0[2], dx, dy, dz, lipR, lipG, lipB, 0.0);
    pushVert(t1[0], t1[1], t1[2], dx, dy, dz, lipR, lipG, lipB, 0.0);
    pushVert(in0[0], in0[1], in0[2], dx, dy, dz, bellR0, bellG0, bellB0, 0.0);

    pushVert(t1[0], t1[1], t1[2], dx, dy, dz, lipR, lipG, lipB, 0.0);
    pushVert(in1[0], in1[1], in1[2], dx, dy, dz, bellR0, bellG0, bellB0, 0.0);
    pushVert(in0[0], in0[1], in0[2], dx, dy, dz, bellR0, bellG0, bellB0, 0.0);

    // 3. Recessed incandescent plasma engine core disc facing +D (Core, IN0, IN1)
    pushVert(coreCenter[0], coreCenter[1], coreCenter[2], dx, dy, dz, 1.0, 0.96, 0.78, 2.0, 0.0);
    pushVert(in0[0], in0[1], in0[2], dx, dy, dz, fr, fg, fb, 2.0, 0.25);
    pushVert(in1[0], in1[1], in1[2], dx, dy, dz, fr, fg, fb, 2.0, 0.25);

    // 4. Protruding glowing 3D exhaust plume cone (PL0, PL1, Apex)
    const [pnx, pny, pnz] = radialNormal(aMid, 0.35);
    pushVert(pl0[0], pl0[1], pl0[2], pnx, pny, pnz, fr, fg, fb, 2.0, 0.45);
    pushVert(pl1[0], pl1[1], pl1[2], pnx, pny, pnz, fr, fg, fb, 2.0, 0.45);
    pushVert(plumeApex[0], plumeApex[1], plumeApex[2], dx, dy, dz, 1.0, 0.92, 0.62, 2.0, 1.0);
  }
}

function createSolidVao(
  gl: WebGL2RenderingContext,
  verts: number[],
  buffers: WebGLBuffer[]
): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer()!;
  buffers.push(vbo);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  // 12 floats/vertex: pos(3), normal(3), color(3), matId(1), uv(2)
  const stride = 12 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * 4);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 9 * 4);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 10 * 4);
  return vao;
}

function createLineVao(
  gl: WebGL2RenderingContext,
  verts: number[],
  buffers: WebGLBuffer[]
): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer()!;
  buffers.push(vbo);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const stride = 7 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 3 * 4);
  return vao;
}

function buildMeshForModel(gl: WebGL2RenderingContext, typeId: number, model: ShipModel3D): ShipGPUMesh {
  const buffers: WebGLBuffer[] = [];
  const hullVerts = findMainHullVertices(model);
  const bounds = computeShipBounds(model);

  // 1. Build Attached Hull Mesh + Floating Unattached N-Gon Mesh (12 floats/vert: pos, normal, rgb, matId, uv)
  const solidVerts: number[] = [];
  const floatingVerts: number[] = [];
  const detailVerts: number[] = []; // 7 floats/vert: pos, rgba

  for (let i = 0; i < model.faces.length; i++) {
    const face = model.faces[i];
    const [r, g, b] = hexToRgb(face.color);
    const pts = face.pts;

    if (pts.length === 2) {
      const p0 = model.points[pts[0]];
      const p1 = model.points[pts[1]];
      if (p0 && p1) {
        const isFloatingLine = !hullVerts.has(pts[0]) && !hullVerts.has(pts[1]);
        const [lnx, lny, lnz] = isFloatingLine ? normalizeVec3(face.nx, face.ny, face.nz) : [0, 0, 0];
        const lift = isFloatingLine ? FLOATING_NORMAL_OFFSET : 0;
        detailVerts.push(
          p0[0] + lnx * lift, p0[1] + lny * lift, p0[2] + lnz * lift, r, g, b, 1.0,
          p1[0] + lnx * lift, p1[1] + lny * lift, p1[2] + lnz * lift, r, g, b, 1.0
        );
      }
      continue;
    }

    if (pts.length < 3) continue;

    // A polygon is "floating" if none of its vertices attach to the main hull component
    const isFloating = !hullVerts.has(pts[0]);

    // Ships with real 3D thruster cones drop redundant floating flat THRUSTER patches
    // (e.g., Cobra MkIII faces 13..16), and render attached stern THRUSTER faces as dark
    // gunmetal mounting bulkheads so hulls stay watertight without glowing orange walls.
    const has3dCones = has3dThrusterCones(typeId);
    if (has3dCones && face.material === 'THRUSTER' && isFloating) {
      continue;
    }

    // Exact outward normal & unified per-face atlas UVs (overlapped faces for Coriolis/Dodec, 4-view for ships)
    const [nx, ny, nz] = getFaceUnitNormal(model, face);
    const { uvs } = computeFaceAtlasUVs(typeId, model, face, bounds);

    const target = isFloating ? floatingVerts : solidVerts;
    const ox = isFloating ? nx * FLOATING_NORMAL_OFFSET : 0;
    const oy = isFloating ? ny * FLOATING_NORMAL_OFFSET : 0;
    const oz = isFloating ? nz * FLOATING_NORMAL_OFFSET : 0;
    const isConvertedMount = has3dCones && face.material === 'THRUSTER';
    const matId = isConvertedMount ? 0.0 : materialToId(face.material);
    const vr = isConvertedMount ? 0.20 : r;
    const vg = isConvertedMount ? 0.24 : g;
    const vb = isConvertedMount ? 0.30 : b;

    // Fan-triangulate convex Elite face (0, k, k+1) preserving authentic CW winding
    const p0 = model.points[pts[0]];
    if (!p0) continue;
    const [u0, v0] = uvs[0];

    for (let k = 1; k < pts.length - 1; k++) {
      const p1 = model.points[pts[k]];
      const p2 = model.points[pts[k + 1]];
      if (!p1 || !p2) continue;

      const [u1, v1] = uvs[k];
      const [u2, v2] = uvs[k + 1];

      target.push(
        p0[0] + ox, p0[1] + oy, p0[2] + oz, nx, ny, nz, vr, vg, vb, matId, u0, v0,
        p1[0] + ox, p1[1] + oy, p1[2] + oz, nx, ny, nz, vr, vg, vb, matId, u1, v1,
        p2[0] + ox, p2[1] + oy, p2[2] + oz, nx, ny, nz, vr, vg, vb, matId, u2, v2
      );
    }
  }

  // 2. Append real 3D thruster nozzle bells & glowing plasma exhaust cones directly into solid hull mesh
  const cones = SHIP_THRUSTER_CONES[typeId];
  if (cones) {
    for (const cone of cones) {
      appendThrusterCone(solidVerts, cone);
    }
  }

  const solidVao = createSolidVao(gl, solidVerts, buffers);
  const floatingVao = floatingVerts.length > 0 ? createSolidVao(gl, floatingVerts, buffers) : null;
  const detailLineVao = detailVerts.length > 0 ? createLineVao(gl, detailVerts, buffers) : null;

  // 3. Build Wireframe Edges VAO (lift unattached floating outline edges along their face normal)
  const isThargoid = typeId === ShipType.THARGOID || typeId === ShipType.THARGLET;
  const wr = isThargoid ? 0.25 : 1.0;
  const wg = isThargoid ? 1.0 : 1.0;
  const wb = isThargoid ? 0.42 : 1.0;
  const wireVerts: number[] = [];

  for (let i = 0; i < model.lines.length; i++) {
    const ln = model.lines[i];
    const idx1 = ln[3];
    const idx2 = ln[4];
    const p1 = model.points[idx1];
    const p2 = model.points[idx2];
    if (!p1 || !p2) continue;

    let ox = 0, oy = 0, oz = 0;
    if (!hullVerts.has(idx1) && !hullVerts.has(idx2)) {
      const normTuple = model.normals[ln[1]];
      if (normTuple) {
        const [nx, ny, nz] = normalizeVec3(normTuple[1], normTuple[2], normTuple[3]);
        ox = nx * FLOATING_NORMAL_OFFSET;
        oy = ny * FLOATING_NORMAL_OFFSET;
        oz = nz * FLOATING_NORMAL_OFFSET;
      }
    }

    wireVerts.push(p1[0] + ox, p1[1] + oy, p1[2] + oz, wr, wg, wb, 1.0);
    wireVerts.push(p2[0] + ox, p2[1] + oy, p2[2] + oz, wr, wg, wb, 1.0);
  }

  const wireVao = createLineVao(gl, wireVerts, buffers);
  gl.bindVertexArray(null);

  return {
    solidVao,
    solidVertexCount: solidVerts.length / 12,
    floatingVao,
    floatingVertexCount: floatingVerts.length / 12,
    detailLineVao,
    detailLineVertexCount: detailVerts.length / 7,
    wireVao,
    wireVertexCount: wireVerts.length / 7,
    doubleSided: typeId === ShipType.ALLOY,
    buffers,
  };
}

export class ShipGeometryCache {
  private meshes = new Map<number, ShipGPUMesh>();

  constructor(private gl: WebGL2RenderingContext) {
    for (const [key, model] of Object.entries(SHIP_MODELS_3D)) {
      const id = Number(key);
      this.meshes.set(id, buildMeshForModel(gl, id, model));
    }
  }

  get(type: number): ShipGPUMesh | undefined {
    return this.meshes.get(type);
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      this.gl.deleteVertexArray(mesh.solidVao);
      if (mesh.floatingVao) this.gl.deleteVertexArray(mesh.floatingVao);
      if (mesh.detailLineVao) this.gl.deleteVertexArray(mesh.detailLineVao);
      this.gl.deleteVertexArray(mesh.wireVao);
      for (const b of mesh.buffers) this.gl.deleteBuffer(b);
    }
    this.meshes.clear();
  }
}
