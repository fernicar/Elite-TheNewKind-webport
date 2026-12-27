export interface GridLayout {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Distance above top ellipse rim as fraction of full minor axis (2 * ry). */
  vpFactor: number;
  /** Horizontal separation per vertical line step along center line, as fraction of rx. */
  vertSpread: number;
  /** Half-angle of forward FOV cone lines in degrees from vertical up. */
  fovAngleDeg: number;
  /** Normalized Y positions (-0.96..0.96) for the 8 horizontal dashed lines (4 above, 1 center, 3 below). */
  horizNorms: readonly number[];
}

export interface CoinLayout {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  wallH: number;
}

export interface CircleLayout {
  cx: number;
  cy: number;
  r: number;
}

export interface EcmLayout {
  x: number;
  y: number;
  size: number;
}

export interface PlateLayout {
  cx: number;
  y: number;
  topW: number;
  botW: number;
  h: number;
}

export interface SvgDashboardLayout {
  grid: GridLayout;
  coin: CoinLayout;
  compass: CircleLayout;
  ecm: EcmLayout;
  safe: CircleLayout;
  plate: PlateLayout;
}

export const SVG_DASH_W = 512;
export const SVG_DASH_H = 160;

// 4 horizontal dashed lines above center, 1 center, 3 below (hand-traced perspective spacing)
export const HORIZ_GRID_NORMS = [-0.87, -0.73, -0.56, -0.35, -0.05, 0.24, 0.51, 0.82] as const;

// 3 vertical dashed lines on each side + 1 center line converging toward vanishing point
export const VERT_GRID_STEPS = [-3, -2, -1, 0, 1, 2, 3] as const;

export const DEFAULT_SVG_DASHBOARD_LAYOUT: SvgDashboardLayout = {
  grid: {
    cx: 253.5,
    cy: 81,
    rx: 138.5,
    ry: 43.5,
    vpFactor: 0.6,
    vertSpread: 0.29,
    fovAngleDeg: 50,
    horizNorms: HORIZ_GRID_NORMS,
  },
  coin: {
    cx: 254.8,
    cy: 90.9,
    rx: 149.8,
    ry: 49.3,
    wallH: 11,
  },
  compass: {
    cx: 388.5,
    cy: 33.5,
    r: 23,
  },
  ecm: {
    x: 104,
    y: 127.4,
    size: 27.3,
  },
  safe: {
    cx: 392.4,
    cy: 139.3,
    r: 17.9,
  },
  plate: {
    cx: 253.1,
    y: 138.3,
    topW: 96.8,
    botW: 64,
    h: 18,
  },
};

/**
 * Computes the horizontal scale multiplier to keep SVG circles truly circular
 * when the dashboard SVG uses preserveAspectRatio="none".
 */
export function computeCircleCompensateX(
  containerW: number,
  containerH: number,
  viewW = SVG_DASH_W,
  viewH = SVG_DASH_H
): number {
  if (!Number.isFinite(containerW) || !Number.isFinite(containerH) || containerW <= 0 || containerH <= 0) {
    return 1;
  }
  const scaleX = containerW / viewW;
  const scaleY = containerH / viewH;
  if (scaleX <= 0 || scaleY <= 0) return 1;
  const factor = scaleY / scaleX;
  return Math.max(0.4, Math.min(2.5, factor));
}

export interface DashboardGridGeometry {
  vpY: number;
  horizLines: { y: number; x1: number; x2: number; isCenter: boolean }[];
  vertLines: { x1: number; y1: number; x2: number; y2: number; isCenter: boolean; dx0: number }[];
  fovDx: number;
  fovDy: number;
}

export function getDashboardGridGeometry(grid: GridLayout): DashboardGridGeometry {
  const { cx, cy, rx, ry, vpFactor, vertSpread, fovAngleDeg, horizNorms } = grid;
  const vpY = cy - ry - vpFactor * (2 * ry);
  const denom = Math.max(1, cy - vpY);
  const stepFactor = Number.isFinite(vertSpread) && vertSpread > 0 ? vertSpread : 0.29;
  const angleDeg = Number.isFinite(fovAngleDeg) ? Math.max(15, Math.min(80, fovAngleDeg)) : 50;

  const horizLines = horizNorms.map((ny, idx) => {
    const safeNy = Math.max(-0.98, Math.min(0.98, ny));
    const y = cy + safeNy * ry;
    const halfW = rx * Math.sqrt(Math.max(0, 1 - safeNy * safeNy));
    return { y, x1: cx - halfW, x2: cx + halfW, isCenter: idx === 4 };
  });

  const vertLines = VERT_GRID_STEPS.map((k) => {
    const dx0 = k * (rx * stepFactor);
    const y1 = cy - ry;
    const y2 = cy + ry;
    const x1 = cx + dx0 * ((y1 - vpY) / denom);
    const x2 = cx + dx0 * ((y2 - vpY) / denom);
    return { x1, y1, x2, y2, isCenter: k === 0, dx0 };
  });

  const rad = (angleDeg * Math.PI) / 180;
  const sx = Math.sin(rad);
  const sy = Math.cos(rad);
  const t = 1 / Math.sqrt((sx * sx) / (rx * rx) + (sy * sy) / (ry * ry));
  return { vpY, horizLines, vertLines, fovDx: t * sx, fovDy: t * sy };
}
