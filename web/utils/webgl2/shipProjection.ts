// Shared UV Projection & Unwrapping Engine for WebGL2 VAO Geometry + SVG Decal Atlases
// - Standard spacecraft: 4-view normal-based orthographic projection (TOP, BOTTOM, REAR, SIDE)
// - Coriolis Space Station (#2): Overlapped canonical face UVs:
//     * TOP    quadrant: Docking-bay square (f13, with hole)
//     * BOTTOM quadrant: ALL 5 hull squares overlapped onto one canonical square
//     * REAR   quadrant: ALL 8 equilateral corner triangles overlapped onto one canonical triangle
//     * SIDE   quadrant: Floating docking bay slot (f14)
// - Dodec Space Station (#33): Overlapped pentagonal face UVs:
//     * TOP    quadrant: Docking-bay pentagon (f0, with hole)
//     * BOTTOM quadrant: ALL 11 hull pentagons overlapped onto one canonical regular pentagon
//     * SIDE   quadrant: Floating docking bay slot (f12)

import { ShipFace3D, ShipModel3D } from '../../data/shipModels3D';
import { ShipType } from '../../types';

export type ProjectionView = 'TOP' | 'BOTTOM' | 'REAR' | 'SIDE';

export interface ShipBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface FaceUVResult {
  view: ProjectionView;
  uvs: [number, number][]; // 0..1 atlas UVs matching face.pts
}

const ATLAS_QUAD_PAD = 0.06;

// Canonical local-quad [0..1, 0..1] polygons for overlapped station faces
export const CORIOLIS_SHARED_SQUARE_LOCAL: [number, number][] = [
  [0.06, 0.06],
  [0.94, 0.06],
  [0.94, 0.94],
  [0.06, 0.94],
];

const TRI_R = 0.43;
const TRI_CY = 0.56;
export const CORIOLIS_SHARED_TRI_LOCAL: [number, number][] = [
  [0.5, TRI_CY - TRI_R],
  [0.5 + TRI_R * Math.cos(Math.PI / 6), TRI_CY + TRI_R * Math.sin(Math.PI / 6)],
  [0.5 - TRI_R * Math.cos(Math.PI / 6), TRI_CY + TRI_R * Math.sin(Math.PI / 6)],
];

// Horizontal letterbox docking slot UV rectangle (k=0->1 short vertical edge, k=1->2 long horizontal edge)
export const STATION_BAY_RECT_LOCAL: [number, number][] = [
  [0.08, 0.24],
  [0.08, 0.76],
  [0.92, 0.76],
  [0.92, 0.24],
];

export const DODEC_PENT_RADIUS_LOCAL = 0.43;
// Regular pentagon vertices in local quad [0..1, 0..1] stepping -72° from top apex (-π/2)
export const DODEC_SHARED_PENT_LOCAL: [number, number][] = Array.from({ length: 5 }, (_, k) => {
  const ang = -Math.PI / 2 - k * ((Math.PI * 2) / 5);
  return [
    0.5 + Math.cos(ang) * DODEC_PENT_RADIUS_LOCAL,
    0.5 + Math.sin(ang) * DODEC_PENT_RADIUS_LOCAL,
  ] as [number, number];
});

export function computeShipBounds(model: ShipModel3D): ShipBounds {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const p of model.points) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
    if (p[2] < minZ) minZ = p[2];
    if (p[2] > maxZ) maxZ = p[2];
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

export function getFaceUnitNormal(model: ShipModel3D, face: ShipFace3D): [number, number, number] {
  const len = Math.hypot(face.nx, face.ny, face.nz);
  if (len > 1e-5) return [face.nx / len, face.ny / len, face.nz / len];
  if (face.pts.length >= 3) {
    const a = model.points[face.pts[0]];
    const b = model.points[face.pts[1]];
    const c = model.points[face.pts[2]];
    if (a && b && c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 1e-5) return [nx / nl, ny / nl, nz / nl];
    }
  }
  return [0, 1, 0];
}

// Classify which orthographic stamp quadrant a standard spacecraft polygon belongs to
export function classifyFaceView(
  shipId: number,
  nx: number,
  ny: number,
  nz: number,
): ProjectionView {
  // Horizontal Thargoid / Thargon saucers project purely onto TOP (+Y dome) & BOTTOM (-Y base)
  if (shipId === ShipType.THARGOID || shipId === ShipType.THARGLET) {
    return ny >= 0 ? 'TOP' : 'BOTTOM';
  }

  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);

  // Rear bulkhead / engine deck (-Z)
  if (az >= ay * 1.15 && az >= ax * 1.15 && nz < 0) return 'REAR';
  // Flat front face (+Z)
  if (az >= ay * 1.15 && az >= ax * 1.15 && nz > 0) return 'SIDE';
  // Steep lateral side walls (±X)
  if (ax > ay * 1.25) return 'SIDE';
  // Dorsal (+Y) vs Ventral (-Y)
  return ny >= 0 ? 'TOP' : 'BOTTOM';
}

function mapNormalized(v: number, lo: number, hi: number): number {
  const span = Math.max(1e-3, hi - lo);
  const t = (v - lo) / span;
  return ATLAS_QUAD_PAD + t * (1 - 2 * ATLAS_QUAD_PAD);
}

export function projectPointToLocalQuad(
  shipId: number,
  view: ProjectionView,
  pt: readonly number[],
  bounds: ShipBounds,
  nz = 0
): [number, number] {
  const x = pt[0];
  const y = pt[1];
  const z = pt[2];

  if (shipId === ShipType.THARGOID || shipId === ShipType.THARGLET) {
    // Horizontal saucer disc spans X (left-right) and Z (forward = top of SVG)
    const u = mapNormalized(x, bounds.minX, bounds.maxX);
    const v = mapNormalized(-z, -bounds.maxZ, -bounds.minZ);
    return [u, v];
  }

  if (view === 'TOP' || view === 'BOTTOM') {
    // Nose (+Z) points toward top of SVG (v near 0), wings span X left-to-right
    const u = mapNormalized(x, bounds.minX, bounds.maxX);
    const v = mapNormalized(-z, -bounds.maxZ, -bounds.minZ);
    return [u, v];
  }

  if (view === 'REAR') {
    const u = mapNormalized(x, bounds.minX, bounds.maxX);
    const v = mapNormalized(-y, -bounds.maxY, -bounds.minY);
    return [u, v];
  }

  if (Math.abs(nz) > 0.65 && nz > 0) {
    const u = mapNormalized(x, bounds.minX, bounds.maxX);
    const v = mapNormalized(-y, -bounds.maxY, -bounds.minY);
    return [u, v];
  }

  const u = mapNormalized(z, bounds.minZ, bounds.maxZ);
  const v = mapNormalized(-y, -bounds.maxY, -bounds.minY);
  return [u, v];
}

// Map local quadrant [0..1, 0..1] into the 2x2 full atlas UV [0..1, 0..1]
// Layout (SVG top-left origin, UNPACK_FLIP_Y = false):
//   TOP    -> [0.0..0.5, 0.0..0.5]  (SVG 0..512, 0..512)
//   BOTTOM -> [0.5..1.0, 0.0..0.5]  (SVG 512..1024, 0..512)
//   REAR   -> [0.0..0.5, 0.5..1.0]  (SVG 0..512, 512..1024)
//   SIDE   -> [0.5..1.0, 0.5..1.0]  (SVG 512..1024, 512..1024)
export function localQuadToAtlasUV(view: ProjectionView, lu: number, lv: number): [number, number] {
  switch (view) {
    case 'TOP':    return [lu * 0.5, lv * 0.5];
    case 'BOTTOM': return [0.5 + lu * 0.5, lv * 0.5];
    case 'REAR':   return [lu * 0.5, 0.5 + lv * 0.5];
    case 'SIDE':   return [0.5 + lu * 0.5, 0.5 + lv * 0.5];
  }
}

export function localQuadToSvgPx(view: ProjectionView, lu: number, lv: number): [number, number] {
  const [au, av] = localQuadToAtlasUV(view, lu, lv);
  return [au * 1024, av * 1024];
}

// Unified per-face UV generator used identically by WebGL2 mesh creation & SVG atlas rendering
export function computeFaceAtlasUVs(
  shipId: number,
  model: ShipModel3D,
  face: ShipFace3D,
  bounds: ShipBounds
): FaceUVResult {
  const [nx, ny, nz] = getFaceUnitNormal(model, face);

  // --- CORIOLIS SPACE STATION (#2): Overlapped canonical faces ---
  if (shipId === ShipType.CORIOLIS) {
    // 1. Floating docking bay slot (f14) -> SIDE quadrant dedicated hangar tunnel
    if (face.material === 'BAY') {
      const uvs = face.pts.map((_, k) => {
        const [lu, lv] = STATION_BAY_RECT_LOCAL[k % 4];
        return localQuadToAtlasUV('SIDE', lu, lv);
      });
      return { view: 'SIDE', uvs };
    }

    // 2. Docking face square WITH the hole (f13: +Z normal, 4 pts) -> TOP quadrant diamond
    if (face.pts.length === 4 && nz > 0.7) {
      const uvs = face.pts.map(pi => {
        const pt = model.points[pi];
        const lu = mapNormalized(pt[0], -160, 160);
        const lv = mapNormalized(-pt[1], -160, 160);
        return localQuadToAtlasUV('TOP', lu, lv);
      });
      return { view: 'TOP', uvs };
    }

    // 3. ALL 5 hull squares WITHOUT a hole -> OVERLAPPED identically onto BOTTOM quadrant canonical square
    if (face.pts.length === 4) {
      const uvs = face.pts.map((_, k) => {
        const [lu, lv] = CORIOLIS_SHARED_SQUARE_LOCAL[k % 4];
        return localQuadToAtlasUV('BOTTOM', lu, lv);
      });
      return { view: 'BOTTOM', uvs };
    }

    // 4. ALL 8 equilateral corner triangles -> OVERLAPPED identically onto REAR quadrant canonical triangle
    const uvs = face.pts.map((_, k) => {
      const [lu, lv] = CORIOLIS_SHARED_TRI_LOCAL[k % 3];
      return localQuadToAtlasUV('REAR', lu, lv);
    });
    return { view: 'REAR', uvs };
  }

  // --- DODEC SPACE STATION (#33): Overlapped pentagonal faces ---
  if (shipId === ShipType.DODEC) {
    // 1. Floating docking bay slot (f12) -> SIDE quadrant dedicated hangar tunnel
    if (face.material === 'BAY') {
      const uvs = face.pts.map((_, k) => {
        const [lu, lv] = STATION_BAY_RECT_LOCAL[k % 4];
        return localQuadToAtlasUV('SIDE', lu, lv);
      });
      return { view: 'SIDE', uvs };
    }

    // 2. Front pentagon WITH the docking bay hole (f0: +Z normal) -> TOP quadrant exact (x,y) pentagon
    if (nz > 0.7) {
      const uvs = face.pts.map(pi => {
        const pt = model.points[pi];
        const lu = 0.5 + (pt[0] / 150) * DODEC_PENT_RADIUS_LOCAL;
        const lv = 0.5 - (pt[1] / 150) * DODEC_PENT_RADIUS_LOCAL;
        return localQuadToAtlasUV('TOP', lu, lv);
      });
      return { view: 'TOP', uvs };
    }

    // 3. ALL 11 other regular pentagons -> OVERLAPPED identically onto BOTTOM quadrant canonical pentagon
    const uvs = face.pts.map((_, k) => {
      const [lu, lv] = DODEC_SHARED_PENT_LOCAL[k % 5];
      return localQuadToAtlasUV('BOTTOM', lu, lv);
    });
    return { view: 'BOTTOM', uvs };
  }

  // --- STANDARD SPACECRAFT: 4-view normal-based orthographic projection ---
  const view = classifyFaceView(shipId, nx, ny, nz);
  const uvs = face.pts.map(pi => {
    const pt = model.points[pi];
    if (!pt) return [0.25, 0.25] as [number, number];
    const [lu, lv] = projectPointToLocalQuad(shipId, view, pt, bounds, nz);
    return localQuadToAtlasUV(view, lu, lv);
  });
  return { view, uvs };
}
