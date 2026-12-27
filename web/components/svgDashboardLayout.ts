export interface GridLayout {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Distance above top ellipse rim as fraction of full minor axis (2 * ry). Default: 0.7 */
  vpFactor: number;
  /** Horizontal separation per vertical line step along center line, as fraction of rx. Default: 0.29 */
  vertSpread: number;
  /** Half-angle of forward FOV cone lines in degrees from vertical up. Default: 50 */
  fovAngleDeg: number;
  /** Normalized Y positions (-0.96..0.96) for the 8 horizontal dashed lines (4 above, 1 center, 3 below). */
  horizNorms: number[];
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

// 4 horizontal dashed lines above center, 1 at center, 3 below center (perspective spaced)
export const HORIZ_GRID_NORMS = [-0.72, -0.57, -0.4, -0.21, 0, 0.24, 0.51, 0.82] as const;
export const HORIZ_LINE_LABELS = ['T1', 'T2', 'T3', 'T4', 'C', 'B1', 'B2', 'B3'] as const;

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
    horizNorms: [...HORIZ_GRID_NORMS],
  },
  coin: {
    cx: 254.8,
    cy: 90.9,
    rx: 149.8,
    ry: 49.3,
    wallH: 11,
  },
  compass: {
    cx: 389,
    cy: 33.6,
    r: 24.1,
  },
  ecm: {
    x: 105.4,
    y: 127.6,
    size: 25.3,
  },
  safe: {
    cx: 388,
    cy: 141,
    r: 14.5,
  },
  plate: {
    cx: 253.1,
    y: 138.3,
    topW: 96.8,
    botW: 64,
    h: 18,
  },
};

export const SVG_DASHBOARD_LAYOUT_STORAGE_KEY = 'elite_svg_dashboard_layout_v1';
export const SVG_DASHBOARD_LAYOUT_EVENT = 'elite-svg-dashboard-layout-changed';

const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
};

export function sanitizeSvgDashboardLayout(
  raw: unknown,
  fallback: SvgDashboardLayout = DEFAULT_SVG_DASHBOARD_LAYOUT
): SvgDashboardLayout {
  if (!raw || typeof raw !== 'object') return cloneSvgDashboardLayout(fallback);
  const obj = raw as Partial<SvgDashboardLayout>;
  const g = obj.grid ?? ({} as Partial<GridLayout>);
  const c = obj.coin ?? ({} as Partial<CoinLayout>);
  const cp = obj.compass ?? ({} as Partial<CircleLayout>);
  const e = obj.ecm ?? ({} as Partial<EcmLayout>);
  const s = obj.safe ?? ({} as Partial<CircleLayout>);
  const p = obj.plate ?? ({} as Partial<PlateLayout>);

  return {
    grid: {
      cx: clampNum(g.cx, 100, 412, fallback.grid.cx),
      cy: clampNum(g.cy, 20, 140, fallback.grid.cy),
      rx: clampNum(g.rx, 40, 200, fallback.grid.rx),
      ry: clampNum(g.ry, 15, 75, fallback.grid.ry),
      vpFactor: clampNum(g.vpFactor, 0.1, 3.0, fallback.grid.vpFactor),
      vertSpread: clampNum(g.vertSpread, 0.1, 0.65, fallback.grid.vertSpread),
      fovAngleDeg: clampNum(g.fovAngleDeg, 15, 80, fallback.grid.fovAngleDeg),
      horizNorms:
        Array.isArray(g.horizNorms) && g.horizNorms.length === HORIZ_GRID_NORMS.length
          ? g.horizNorms.map((v, i) => clampNum(v, -0.96, 0.96, fallback.grid.horizNorms[i]))
          : [...fallback.grid.horizNorms],
    },
    coin: {
      cx: clampNum(c.cx, 100, 412, fallback.coin.cx),
      cy: clampNum(c.cy, 20, 145, fallback.coin.cy),
      rx: clampNum(c.rx, 40, 220, fallback.coin.rx),
      ry: clampNum(c.ry, 15, 85, fallback.coin.ry),
      wallH: clampNum(c.wallH, 0, 36, fallback.coin.wallH),
    },
    compass: {
      cx: clampNum(cp.cx, 20, 492, fallback.compass.cx),
      cy: clampNum(cp.cy, 10, 150, fallback.compass.cy),
      r: clampNum(cp.r, 8, 50, fallback.compass.r),
    },
    ecm: {
      x: clampNum(e.x, 0, 480, fallback.ecm.x),
      y: clampNum(e.y, 0, 145, fallback.ecm.y),
      size: clampNum(e.size, 12, 56, fallback.ecm.size),
    },
    safe: {
      cx: clampNum(s.cx, 10, 502, fallback.safe.cx),
      cy: clampNum(s.cy, 10, 150, fallback.safe.cy),
      r: clampNum(s.r, 6, 36, fallback.safe.r),
    },
    plate: {
      cx: clampNum(p.cx, 60, 452, fallback.plate.cx),
      y: clampNum(p.y, 0, 155, fallback.plate.y),
      topW: clampNum(p.topW, 30, 260, fallback.plate.topW),
      botW: clampNum(p.botW, 30, 260, fallback.plate.botW),
      h: clampNum(p.h, 8, 44, fallback.plate.h),
    },
  };
}

export function cloneSvgDashboardLayout(layout: SvgDashboardLayout): SvgDashboardLayout {
  return {
    grid: { ...layout.grid, horizNorms: [...layout.grid.horizNorms] },
    coin: { ...layout.coin },
    compass: { ...layout.compass },
    ecm: { ...layout.ecm },
    safe: { ...layout.safe },
    plate: { ...layout.plate },
  };
}

export function loadSvgDashboardLayout(): SvgDashboardLayout {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneSvgDashboardLayout(DEFAULT_SVG_DASHBOARD_LAYOUT);
    }
    const raw = window.localStorage.getItem(SVG_DASHBOARD_LAYOUT_STORAGE_KEY);
    if (!raw) return cloneSvgDashboardLayout(DEFAULT_SVG_DASHBOARD_LAYOUT);
    return sanitizeSvgDashboardLayout(JSON.parse(raw));
  } catch {
    return cloneSvgDashboardLayout(DEFAULT_SVG_DASHBOARD_LAYOUT);
  }
}

export function saveSvgDashboardLayout(layout: SvgDashboardLayout): SvgDashboardLayout {
  const clean = sanitizeSvgDashboardLayout(layout);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SVG_DASHBOARD_LAYOUT_STORAGE_KEY, JSON.stringify(clean));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SVG_DASHBOARD_LAYOUT_EVENT, { detail: clean }));
    }
  } catch {
    // Ignore storage errors in restricted WebViews
  }
  return clean;
}

export function resetSvgDashboardLayout(): SvgDashboardLayout {
  const def = cloneSvgDashboardLayout(DEFAULT_SVG_DASHBOARD_LAYOUT);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SVG_DASHBOARD_LAYOUT_STORAGE_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SVG_DASHBOARD_LAYOUT_EVENT, { detail: def }));
    }
  } catch {
    // Ignore storage errors
  }
  return def;
}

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
  const { cx, cy, rx, ry, vpFactor, vertSpread, fovAngleDeg } = grid;
  const vpY = cy - ry - vpFactor * (2 * ry);
  const denom = Math.max(1, cy - vpY);
  const stepFactor = Number.isFinite(vertSpread) && vertSpread > 0 ? vertSpread : 0.29;
  const angleDeg = Number.isFinite(fovAngleDeg) ? Math.max(15, Math.min(80, fovAngleDeg)) : 50;

  const rawNorms =
    Array.isArray(grid.horizNorms) && grid.horizNorms.length === HORIZ_GRID_NORMS.length
      ? grid.horizNorms
      : HORIZ_GRID_NORMS;

  const horizLines = rawNorms.map((ny, idx) => {
    const safeNy = Math.max(-0.98, Math.min(0.98, Number.isFinite(ny) ? ny : HORIZ_GRID_NORMS[idx]));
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
