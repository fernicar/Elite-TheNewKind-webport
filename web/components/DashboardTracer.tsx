import React, { useEffect, useRef, useState } from 'react';
import { assetManager, AssetKeys } from '../utils/assets';
import {
  DEFAULT_SVG_DASHBOARD_LAYOUT,
  HORIZ_GRID_NORMS,
  HORIZ_LINE_LABELS,
  SVG_DASH_H,
  SVG_DASH_W,
  SvgDashboardLayout,
  cloneSvgDashboardLayout,
  getDashboardGridGeometry,
  loadSvgDashboardLayout,
  resetSvgDashboardLayout,
  saveSvgDashboardLayout,
} from './svgDashboardLayout';

type ElementKey = 'grid' | 'coin' | 'compass' | 'ecm' | 'safe' | 'plate';

interface DragState {
  pointerId: number;
  mode: 'move' | 'resize-rx' | 'resize-ry' | 'resize-r' | 'resize-wall' | 'resize-vp' | 'resize-size' | 'resize-hline';
  key: ElementKey;
  hlineIndex?: number;
  startSvgX: number;
  startSvgY: number;
  startLayout: SvgDashboardLayout;
}

const ELEMENT_TABS: { key: ElementKey; label: string }[] = [
  { key: 'grid', label: 'GRID' },
  { key: 'coin', label: 'COIN' },
  { key: 'compass', label: 'COMPASS' },
  { key: 'ecm', label: 'ECM' },
  { key: 'safe', label: 'SAFE' },
  { key: 'plate', label: 'PLATE' },
];

const round1 = (n: number) => Math.round(n * 10) / 10;

interface DashboardTracerProps {
  onClose: () => void;
}

export const DashboardTracer: React.FC<DashboardTracerProps> = ({ onClose }) => {
  const [layout, setLayout] = useState<SvgDashboardLayout>(() => loadSvgDashboardLayout());
  const [selected, setSelected] = useState<ElementKey>('grid');
  const [bgUrl, setBgUrl] = useState<string | null>(() => {
    const img = assetManager.getImage(AssetKeys.SCANNER);
    return img?.src ?? null;
  });
  const [bgOpacity, setBgOpacity] = useState(0.85);
  const [svgOpacity, setSvgOpacity] = useState(0.72);
  const [showBg, setShowBg] = useState(true);
  const [showBays, setShowBays] = useState(false);
  const [showVpRays, setShowVpRays] = useState(true);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [showJsonBox, setShowJsonBox] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const customObjectUrlRef = useRef<string | null>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    return () => {
      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current);
        customObjectUrlRef.current = null;
      }
    };
  }, []);

  const flashMsg = (msg: string) => {
    setCopiedMsg(msg);
    window.setTimeout(() => {
      setCopiedMsg((prev) => (prev === msg ? null : prev));
    }, 1800);
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * SVG_DASH_W,
      y: ((clientY - rect.top) / rect.height) * SVG_DASH_H,
    };
  };

  const updateSelected = (updater: (l: SvgDashboardLayout) => SvgDashboardLayout) => {
    setLayout((prev) => updater(cloneSvgDashboardLayout(prev)));
  };

  const nudgeSelected = (dx: number, dy: number) => {
    updateSelected((next) => {
      switch (selected) {
        case 'grid':
          next.grid.cx = round1(Math.max(100, Math.min(412, next.grid.cx + dx)));
          next.grid.cy = round1(Math.max(20, Math.min(140, next.grid.cy + dy)));
          break;
        case 'coin':
          next.coin.cx = round1(Math.max(100, Math.min(412, next.coin.cx + dx)));
          next.coin.cy = round1(Math.max(20, Math.min(145, next.coin.cy + dy)));
          break;
        case 'compass':
          next.compass.cx = round1(Math.max(20, Math.min(492, next.compass.cx + dx)));
          next.compass.cy = round1(Math.max(10, Math.min(150, next.compass.cy + dy)));
          break;
        case 'ecm':
          next.ecm.x = round1(Math.max(0, Math.min(480, next.ecm.x + dx)));
          next.ecm.y = round1(Math.max(0, Math.min(145, next.ecm.y + dy)));
          break;
        case 'safe':
          next.safe.cx = round1(Math.max(10, Math.min(502, next.safe.cx + dx)));
          next.safe.cy = round1(Math.max(10, Math.min(150, next.safe.cy + dy)));
          break;
        case 'plate':
          next.plate.cx = round1(Math.max(60, Math.min(452, next.plate.cx + dx)));
          next.plate.y = round1(Math.max(0, Math.min(155, next.plate.y + dy)));
          break;
      }
      return next;
    });
  };

  // Keyboard arrow nudging
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const step = e.shiftKey ? 5 : 1;
      if (e.key === 'ArrowLeft') { e.preventDefault(); nudgeSelected(-step, 0); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); nudgeSelected(step, 0); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); nudgeSelected(0, -step); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); nudgeSelected(0, step); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const startDrag = (
    e: React.PointerEvent<SVGElement>,
    key: ElementKey,
    mode: DragState['mode'],
    hlineIndex?: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelected(key);
    const pt = clientToSvg(e.clientX, e.clientY);
    dragRef.current = {
      pointerId: e.pointerId,
      mode,
      key,
      hlineIndex,
      startSvgX: pt.x,
      startSvgY: pt.y,
      startLayout: cloneSvgDashboardLayout(layout),
    };
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture rejection
    }
  };

  const onSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);
    const dx = pt.x - drag.startSvgX;
    const dy = pt.y - drag.startSvgY;
    const s = drag.startLayout;
    const next = cloneSvgDashboardLayout(s);

    switch (drag.mode) {
      case 'move':
        if (drag.key === 'grid') {
          next.grid.cx = round1(Math.max(100, Math.min(412, s.grid.cx + dx)));
          next.grid.cy = round1(Math.max(20, Math.min(140, s.grid.cy + dy)));
        } else if (drag.key === 'coin') {
          next.coin.cx = round1(Math.max(100, Math.min(412, s.coin.cx + dx)));
          next.coin.cy = round1(Math.max(20, Math.min(145, s.coin.cy + dy)));
        } else if (drag.key === 'compass') {
          next.compass.cx = round1(Math.max(20, Math.min(492, s.compass.cx + dx)));
          next.compass.cy = round1(Math.max(10, Math.min(150, s.compass.cy + dy)));
        } else if (drag.key === 'ecm') {
          next.ecm.x = round1(Math.max(0, Math.min(480, s.ecm.x + dx)));
          next.ecm.y = round1(Math.max(0, Math.min(145, s.ecm.y + dy)));
        } else if (drag.key === 'safe') {
          next.safe.cx = round1(Math.max(10, Math.min(502, s.safe.cx + dx)));
          next.safe.cy = round1(Math.max(10, Math.min(150, s.safe.cy + dy)));
        } else if (drag.key === 'plate') {
          next.plate.cx = round1(Math.max(60, Math.min(452, s.plate.cx + dx)));
          next.plate.y = round1(Math.max(0, Math.min(155, s.plate.y + dy)));
        }
        break;
      case 'resize-rx':
        if (drag.key === 'grid') next.grid.rx = round1(Math.max(40, Math.min(200, s.grid.rx + dx)));
        else if (drag.key === 'coin') next.coin.rx = round1(Math.max(40, Math.min(220, s.coin.rx + dx)));
        else if (drag.key === 'plate') {
          next.plate.topW = round1(Math.max(30, Math.min(260, s.plate.topW + dx * 2)));
          next.plate.botW = round1(Math.max(30, Math.min(260, s.plate.botW + dx * 2)));
        }
        break;
      case 'resize-ry':
        if (drag.key === 'grid') next.grid.ry = round1(Math.max(15, Math.min(75, s.grid.ry + dy)));
        else if (drag.key === 'coin') next.coin.ry = round1(Math.max(15, Math.min(85, s.coin.ry + dy)));
        else if (drag.key === 'plate') next.plate.h = round1(Math.max(8, Math.min(44, s.plate.h + dy)));
        break;
      case 'resize-wall':
        next.coin.wallH = round1(Math.max(0, Math.min(36, s.coin.wallH + dy)));
        break;
      case 'resize-r':
        if (drag.key === 'compass') next.compass.r = round1(Math.max(8, Math.min(50, s.compass.r + dx)));
        else if (drag.key === 'safe') next.safe.r = round1(Math.max(6, Math.min(36, s.safe.r + dx)));
        break;
      case 'resize-size':
        next.ecm.size = round1(Math.max(12, Math.min(56, s.ecm.size + Math.max(dx, dy))));
        break;
      case 'resize-vp': {
        const vpDelta = (s.grid.cy - s.grid.ry) - pt.y;
        next.grid.vpFactor = round1(Math.max(0.1, Math.min(3.0, vpDelta / Math.max(1, 2 * s.grid.ry))));
        break;
      }
      case 'resize-hline': {
        const idx = drag.hlineIndex;
        if (idx !== undefined && idx >= 0 && idx < next.grid.horizNorms.length) {
          const ny = (pt.y - s.grid.cy) / Math.max(1, s.grid.ry);
          next.grid.horizNorms[idx] = Math.round(Math.max(-0.96, Math.min(0.96, ny)) * 100) / 100;
        }
        break;
      }
    }

    setLayout(next);
  };

  const onSvgPointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleLoadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    customObjectUrlRef.current = url;
    setBgUrl(url);
    setShowBg(true);
    e.target.value = '';
  };

  const handleApply = () => {
    saveSvgDashboardLayout(layout);
    flashMsg('APPLIED');
  };

  const handleReset = () => {
    const def = resetSvgDashboardLayout();
    setLayout(def);
    flashMsg('RESET');
  };

  const jsonString = JSON.stringify(layout, null, 2);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      flashMsg('COPIED JSON');
    } catch {
      setShowJsonBox(true);
      flashMsg('SELECT & COPY');
    }
  };

  const { grid, coin, compass, ecm, safe, plate } = layout;
  const gridGeom = getDashboardGridGeometry(grid);
  const plateTopLeft = plate.cx - plate.topW / 2;
  const plateTopRight = plate.cx + plate.topW / 2;
  const plateBotLeft = plate.cx - plate.botW / 2;
  const plateBotRight = plate.cx + plate.botW / 2;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/95 text-green-400 font-mono flex flex-col overflow-y-auto p-2 gap-2"
      data-testid="dashboard_tracer_modal"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-green-700 pb-1">
        <div className="flex items-center gap-2">
          <span className="text-yellow-400 font-bold text-[18px] uppercase">Dashboard Tracer</span>
          {copiedMsg && (
            <span className="px-1.5 py-0.5 bg-green-900 border border-green-400 text-white text-[12px] font-bold">
              {copiedMsg}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleLoadImage}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2 py-1 bg-cyan-950 border border-cyan-500 text-cyan-300 text-[13px] uppercase font-bold"
          >
            Load Img
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-2 py-1 bg-green-900 border border-green-400 text-white text-[13px] uppercase font-bold"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            className="px-2 py-1 bg-amber-950 border border-amber-400 text-yellow-300 text-[13px] uppercase font-bold"
          >
            Copy JSON
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="px-2 py-1 bg-black border border-gray-500 text-gray-300 text-[13px] uppercase"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 bg-red-950 border border-red-500 text-red-300 text-[13px] uppercase font-bold"
          >
            X
          </button>
        </div>
      </div>

      {/* Main 512x160 Aspect-Locked Tracing Stage (exact true-circle geometry) */}
      <div className="w-full max-w-[960px] mx-auto">
        <div
          className="relative w-full border-2 border-green-600 bg-[#05070a] overflow-hidden select-none"
          style={{ aspectRatio: `${SVG_DASH_W} / ${SVG_DASH_H}`, touchAction: 'none' }}
        >
          {showBg && bgUrl && (
            <img
              src={bgUrl}
              alt="Reference dashboard"
              draggable={false}
              style={{ opacity: bgOpacity }}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none pixelated"
            />
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_DASH_W} ${SVG_DASH_H}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerMove={onSvgPointerMove}
            onPointerUp={onSvgPointerEnd}
            onPointerCancel={onSvgPointerEnd}
            onLostPointerCapture={onSvgPointerEnd}
            style={{ touchAction: 'none' }}
            className="absolute inset-0 w-full h-full block select-none"
          >
            <defs>
              <linearGradient id="tracerCoinWall" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1f2630" />
                <stop offset="22%" stopColor="#cfd7e3" />
                <stop offset="50%" stopColor="#b8c4d4" />
                <stop offset="84%" stopColor="#9aa7b8" />
                <stop offset="100%" stopColor="#191f28" />
              </linearGradient>
              <clipPath id="tracerScannerClip">
                <ellipse cx={grid.cx} cy={grid.cy} rx={grid.rx} ry={grid.ry} />
              </clipPath>
            </defs>

            <g opacity={svgOpacity}>
              {showBays && (
                <>
                  <rect x="1" y="1" width="100" height="158" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
                  <rect x="411" y="1" width="100" height="158" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
                </>
              )}

              {/* 1. Metallic Coin Base & Edge (behind red radar, plate, ECM, Safe, Compass) */}
              <g
                onPointerDown={(e) => startDrag(e, 'coin', 'move')}
                style={{ cursor: 'move' }}
              >
                <path
                  d={`M ${coin.cx - coin.rx} ${coin.cy} L ${coin.cx - coin.rx} ${coin.cy + coin.wallH} A ${coin.rx} ${coin.ry} 0 0 0 ${coin.cx + coin.rx} ${coin.cy + coin.wallH} L ${coin.cx + coin.rx} ${coin.cy} A ${coin.rx} ${coin.ry} 0 0 1 ${coin.cx - coin.rx} ${coin.cy} Z`}
                  fill="url(#tracerCoinWall)"
                  stroke={selected === 'coin' ? '#facc15' : '#0b0f16'}
                  strokeWidth={selected === 'coin' ? 1.8 : 1.2}
                />
                <ellipse
                  cx={coin.cx}
                  cy={coin.cy}
                  rx={coin.rx}
                  ry={coin.ry}
                  fill="#000000"
                  stroke={selected === 'coin' ? '#facc15' : '#8f9db2'}
                  strokeWidth={selected === 'coin' ? 1.8 : 1.6}
                />
              </g>

              {/* 2. Hovering Red Grid (solid black fill covers coin edge) */}
              <g
                onPointerDown={(e) => startDrag(e, 'grid', 'move')}
                style={{ cursor: 'move' }}
              >
                <ellipse
                  cx={grid.cx}
                  cy={grid.cy}
                  rx={grid.rx}
                  ry={grid.ry}
                  fill="#000000"
                  stroke={selected === 'grid' ? '#facc15' : '#ee2222'}
                  strokeWidth={selected === 'grid' ? 2.0 : 1.75}
                />
                <g clipPath="url(#tracerScannerClip)" pointerEvents="none">
                  {gridGeom.horizLines.map((ln, idx) => (
                    <line
                      key={`th-${idx}`}
                      x1={ln.x1}
                      y1={ln.y}
                      x2={ln.x2}
                      y2={ln.y}
                      stroke={ln.isCenter ? '#ff2a2a' : '#d61c1c'}
                      strokeWidth={ln.isCenter ? 1.8 : 1.5}
                      strokeDasharray="2.8 2.4"
                      shapeRendering="crispEdges"
                    />
                  ))}
                  {gridGeom.vertLines.map((ln, idx) => (
                    <line
                      key={`tv-${idx}`}
                      x1={ln.x1}
                      y1={ln.y1}
                      x2={ln.x2}
                      y2={ln.y2}
                      stroke={ln.isCenter ? '#ff2a2a' : '#d61c1c'}
                      strokeWidth={ln.isCenter ? 1.8 : 1.5}
                      strokeDasharray="2.8 2.4"
                      shapeRendering="crispEdges"
                    />
                  ))}
                  <line
                    x1={grid.cx}
                    y1={grid.cy}
                    x2={grid.cx - gridGeom.fovDx}
                    y2={grid.cy - gridGeom.fovDy}
                    stroke="#ff3b3b"
                    strokeWidth="1.8"
                    strokeDasharray="2.2 2.2"
                    shapeRendering="crispEdges"
                  />
                  <line
                    x1={grid.cx}
                    y1={grid.cy}
                    x2={grid.cx + gridGeom.fovDx}
                    y2={grid.cy - gridGeom.fovDy}
                    stroke="#ff3b3b"
                    strokeWidth="1.8"
                    strokeDasharray="2.2 2.2"
                    shapeRendering="crispEdges"
                  />
                  <rect x={grid.cx - 1.5} y={grid.cy - 1.5} width="3" height="3" fill="#fff" />
                </g>
              </g>

              {/* 4. "- ELITE -" Metal Nameplate with dark outer border */}
              <g
                onPointerDown={(e) => startDrag(e, 'plate', 'move')}
                style={{ cursor: 'move' }}
              >
                <polygon
                  points={`${plateTopLeft},${plate.y} ${plateTopRight},${plate.y} ${plateBotRight},${plate.y + plate.h} ${plateBotLeft},${plate.y + plate.h}`}
                  fill="#697689"
                  stroke={selected === 'plate' ? '#facc15' : '#05070b'}
                  strokeWidth={selected === 'plate' ? 2.0 : 1.8}
                />
                <text
                  x={plate.cx}
                  y={plate.y + plate.h * 0.77}
                  textAnchor="middle"
                  fill="#0b0f17"
                  fontFamily="var(--app-font, monospace)"
                  fontWeight="bold"
                  fontSize={Math.max(8, plate.h * 0.76)}
                  letterSpacing="1"
                  pointerEvents="none"
                >
                  - ELITE -
                </text>
              </g>

              {/* True-Circle Blue Compass */}
              <g
                onPointerDown={(e) => startDrag(e, 'compass', 'move')}
                style={{ cursor: 'move' }}
              >
                <circle
                  cx={compass.cx}
                  cy={compass.cy}
                  r={compass.r + 3}
                  fill="#18202c"
                  stroke={selected === 'compass' ? '#facc15' : '#4b5a70'}
                  strokeWidth={selected === 'compass' ? 1.8 : 1.1}
                />
                <circle
                  cx={compass.cx}
                  cy={compass.cy}
                  r={compass.r}
                  fill="#061228"
                  stroke="#2563eb"
                  strokeWidth="1.9"
                />
                <line x1={compass.cx - compass.r + 3} y1={compass.cy} x2={compass.cx + compass.r - 3} y2={compass.cy} stroke="#38bdf8" strokeWidth="0.8" strokeDasharray="1.8 2.4" opacity="0.65" pointerEvents="none" />
                <line x1={compass.cx} y1={compass.cy - compass.r + 3} x2={compass.cx} y2={compass.cy + compass.r - 3} stroke="#38bdf8" strokeWidth="0.8" strokeDasharray="1.8 2.4" opacity="0.65" pointerEvents="none" />
                <circle cx={compass.cx} cy={compass.cy} r={compass.r * 0.45} fill="none" stroke="#1d4ed8" strokeWidth="0.6" opacity="0.55" pointerEvents="none" />
                <circle cx={compass.cx + compass.r * 0.35} cy={compass.cy - compass.r * 0.25} r="2.8" fill="#2bff66" pointerEvents="none" />
              </g>

              {/* ECM Box */}
              <g
                onPointerDown={(e) => startDrag(e, 'ecm', 'move')}
                style={{ cursor: 'move' }}
              >
                <rect
                  x={ecm.x}
                  y={ecm.y}
                  width={ecm.size}
                  height={ecm.size}
                  rx="3"
                  fill="#0a3a4a"
                  stroke={selected === 'ecm' ? '#facc15' : '#38e8ff'}
                  strokeWidth={selected === 'ecm' ? 1.8 : 1.4}
                />
                <text
                  x={ecm.x + ecm.size / 2}
                  y={ecm.y + ecm.size * 0.78}
                  textAnchor="middle"
                  fill="#e0fbff"
                  fontFamily="var(--app-font, monospace)"
                  fontWeight="bold"
                  fontSize={ecm.size * 0.82}
                  pointerEvents="none"
                >
                  E
                </text>
              </g>

              {/* Safe / Condition Light */}
              <g
                onPointerDown={(e) => startDrag(e, 'safe', 'move')}
                style={{ cursor: 'move' }}
              >
                <circle
                  cx={safe.cx}
                  cy={safe.cy}
                  r={safe.r}
                  fill="#141a24"
                  stroke={selected === 'safe' ? '#facc15' : '#475569'}
                  strokeWidth={selected === 'safe' ? 1.8 : 1.2}
                />
                <circle cx={safe.cx} cy={safe.cy} r={safe.r * 0.79} fill="#090d14" stroke="#38bdf8" strokeWidth="1.4" pointerEvents="none" />
                <circle cx={safe.cx} cy={safe.cy} r={safe.r * 0.65} fill="#112a36" pointerEvents="none" />
                <text
                  x={safe.cx}
                  y={safe.cy + safe.r * 0.42}
                  textAnchor="middle"
                  fill="#e0f7ff"
                  fontFamily="var(--app-font, monospace)"
                  fontWeight="bold"
                  fontSize={safe.r * 1.2}
                  pointerEvents="none"
                >
                  S
                </text>
              </g>
            </g>

            {/* Vanishing point guide rays when GRID is selected */}
            {showVpRays && selected === 'grid' && (
              <g pointerEvents="none" opacity="0.45">
                {gridGeom.vertLines.map((ln, idx) => (
                  <line
                    key={`vp-ray-${idx}`}
                    x1={grid.cx}
                    y1={gridGeom.vpY}
                    x2={ln.x2}
                    y2={ln.y2}
                    stroke="#facc15"
                    strokeWidth="0.6"
                    strokeDasharray="2 3"
                  />
                ))}
              </g>
            )}

            {/* Direct Resize Handles for Selected Element */}
            {selected === 'grid' && (
              <>
                {/* Draggable handles for all 8 horizontal dashed lines (left/right edges alternating for easy grabbing) */}
                {gridGeom.horizLines.map((ln, idx) => {
                  const isEven = idx % 2 === 0;
                  const handleX = isEven ? ln.x1 - 7 : ln.x2 + 7;
                  const color = ln.isCenter ? '#ffffff' : '#fb923c';
                  return (
                    <g
                      key={`hh-${idx}`}
                      style={{ cursor: 'ns-resize' }}
                      onPointerDown={(e) => startDrag(e, 'grid', 'resize-hline', idx)}
                    >
                      <line
                        x1={ln.x1}
                        y1={ln.y}
                        x2={ln.x2}
                        y2={ln.y}
                        stroke="transparent"
                        strokeWidth="6"
                      />
                      <line
                        x1={handleX}
                        y1={ln.y}
                        x2={isEven ? ln.x1 : ln.x2}
                        y2={ln.y}
                        stroke={color}
                        strokeWidth="0.9"
                        opacity="0.85"
                        pointerEvents="none"
                      />
                      <circle cx={handleX} cy={ln.y} r="7" fill="transparent" />
                      <circle
                        cx={handleX}
                        cy={ln.y}
                        r="3.2"
                        fill={color}
                        stroke="#000"
                        strokeWidth="0.9"
                      />
                      <text
                        x={isEven ? handleX - 5.5 : handleX + 5.5}
                        y={ln.y + 2.5}
                        textAnchor={isEven ? 'end' : 'start'}
                        fill={color}
                        fontSize="6.5"
                        fontWeight="bold"
                        fontFamily="monospace"
                        pointerEvents="none"
                      >
                        {HORIZ_LINE_LABELS[idx]}
                      </text>
                    </g>
                  );
                })}
                <circle
                  cx={grid.cx + grid.rx}
                  cy={grid.cy}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ew-resize' }}
                  onPointerDown={(e) => startDrag(e, 'grid', 'resize-rx')}
                />
                <circle
                  cx={grid.cx}
                  cy={grid.cy + grid.ry}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={(e) => startDrag(e, 'grid', 'resize-ry')}
                />
                <circle
                  cx={grid.cx}
                  cy={Math.max(4, gridGeom.vpY)}
                  r="4"
                  fill="#facc15"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={(e) => startDrag(e, 'grid', 'resize-vp')}
                />
              </>
            )}
            {selected === 'coin' && (
              <>
                <circle
                  cx={coin.cx + coin.rx}
                  cy={coin.cy}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ew-resize' }}
                  onPointerDown={(e) => startDrag(e, 'coin', 'resize-rx')}
                />
                <circle
                  cx={coin.cx}
                  cy={coin.cy + coin.ry}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={(e) => startDrag(e, 'coin', 'resize-ry')}
                />
                <rect
                  x={coin.cx - 6}
                  y={coin.cy + coin.ry + coin.wallH - 3}
                  width="12"
                  height="6"
                  rx="1"
                  fill="#facc15"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={(e) => startDrag(e, 'coin', 'resize-wall')}
                />
              </>
            )}
            {selected === 'compass' && (
              <circle
                cx={compass.cx + compass.r}
                cy={compass.cy}
                r="4.5"
                fill="#22d3ee"
                stroke="#000"
                strokeWidth="1"
                style={{ cursor: 'ew-resize' }}
                onPointerDown={(e) => startDrag(e, 'compass', 'resize-r')}
              />
            )}
            {selected === 'ecm' && (
              <rect
                x={ecm.x + ecm.size - 3.5}
                y={ecm.y + ecm.size - 3.5}
                width="7"
                height="7"
                fill="#22d3ee"
                stroke="#000"
                strokeWidth="1"
                style={{ cursor: 'nwse-resize' }}
                onPointerDown={(e) => startDrag(e, 'ecm', 'resize-size')}
              />
            )}
            {selected === 'safe' && (
              <circle
                cx={safe.cx + safe.r}
                cy={safe.cy}
                r="4.5"
                fill="#22d3ee"
                stroke="#000"
                strokeWidth="1"
                style={{ cursor: 'ew-resize' }}
                onPointerDown={(e) => startDrag(e, 'safe', 'resize-r')}
              />
            )}
            {selected === 'plate' && (
              <>
                <circle
                  cx={plate.cx + plate.topW / 2}
                  cy={plate.y + plate.h / 2}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ew-resize' }}
                  onPointerDown={(e) => startDrag(e, 'plate', 'resize-rx')}
                />
                <circle
                  cx={plate.cx}
                  cy={plate.y + plate.h}
                  r="4.5"
                  fill="#22d3ee"
                  stroke="#000"
                  strokeWidth="1"
                  style={{ cursor: 'ns-resize' }}
                  onPointerDown={(e) => startDrag(e, 'plate', 'resize-ry')}
                />
              </>
            )}
          </svg>
        </div>

        {/* Opacity & View Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[12px]">
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1.5">
              <span>BG:</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={bgOpacity}
                onChange={(e) => setBgOpacity(Number(e.target.value))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>SVG:</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={svgOpacity}
                onChange={(e) => setSvgOpacity(Number(e.target.value))}
                className="w-20"
              />
            </label>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowBg((v) => !v)}
              className={`px-1.5 py-0.5 border ${showBg ? 'border-green-400 text-green-300 bg-green-950' : 'border-gray-600 text-gray-400'}`}
            >
              IMG {showBg ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowBays((v) => !v)}
              className={`px-1.5 py-0.5 border ${showBays ? 'border-cyan-400 text-cyan-300 bg-cyan-950' : 'border-gray-600 text-gray-400'}`}
            >
              BAYS {showBays ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowVpRays((v) => !v)}
              className={`px-1.5 py-0.5 border ${showVpRays ? 'border-yellow-400 text-yellow-300 bg-yellow-950' : 'border-gray-600 text-gray-400'}`}
            >
              VP {showVpRays ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Element Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {ELEMENT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelected(tab.key)}
              className={`px-2.5 py-1.5 border text-[13px] font-bold uppercase ${
                selected === tab.key
                  ? 'bg-yellow-900/50 border-yellow-400 text-yellow-300'
                  : 'bg-black border-green-800 text-green-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Fine Nudge + Selected Element Sliders */}
        <div className="mt-2 p-2 border border-green-800 bg-[#0b1015] flex flex-wrap items-center gap-3 text-[12px]">
          <div className="grid grid-cols-3 gap-1 shrink-0">
            <div />
            <button type="button" onClick={() => nudgeSelected(0, -1)} className="w-8 h-8 border border-green-600 bg-black text-green-300 font-bold">↑</button>
            <div />
            <button type="button" onClick={() => nudgeSelected(-1, 0)} className="w-8 h-8 border border-green-600 bg-black text-green-300 font-bold">←</button>
            <button type="button" onClick={() => nudgeSelected(0, 1)} className="w-8 h-8 border border-green-600 bg-black text-green-300 font-bold">↓</button>
            <button type="button" onClick={() => nudgeSelected(1, 0)} className="w-8 h-8 border border-green-600 bg-black text-green-300 font-bold">→</button>
          </div>

          <div className="flex-1 min-w-[200px] grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5">
            {selected === 'grid' && (
              <>
                <SliderField label="CX" value={grid.cx} min={100} max={412} step={0.5} onChange={(v) => updateSelected((l) => { l.grid.cx = v; return l; })} />
                <SliderField label="CY" value={grid.cy} min={20} max={140} step={0.5} onChange={(v) => updateSelected((l) => { l.grid.cy = v; return l; })} />
                <SliderField label="RX" value={grid.rx} min={40} max={200} step={0.5} onChange={(v) => updateSelected((l) => { l.grid.rx = v; return l; })} />
                <SliderField label="RY" value={grid.ry} min={15} max={75} step={0.5} onChange={(v) => updateSelected((l) => { l.grid.ry = v; return l; })} />
                <SliderField label="VP%" value={grid.vpFactor} min={0.1} max={2.5} step={0.05} onChange={(v) => updateSelected((l) => { l.grid.vpFactor = v; return l; })} />
                <SliderField label="V-GAP" value={grid.vertSpread} min={0.1} max={0.65} step={0.01} onChange={(v) => updateSelected((l) => { l.grid.vertSpread = v; return l; })} />
                <SliderField label="FOV°" value={grid.fovAngleDeg} min={15} max={80} step={1} onChange={(v) => updateSelected((l) => { l.grid.fovAngleDeg = v; return l; })} />
                <div className="col-span-full flex items-center justify-between border-t border-green-900 pt-1.5 mt-0.5">
                  <span className="text-orange-300 font-bold text-[11px] uppercase">
                    Horizontal Dash Lines (T1–T4 above, C center, B1–B3 below)
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSelected((l) => { l.grid.horizNorms = [...HORIZ_GRID_NORMS]; return l; })}
                    className="px-1.5 py-0.5 border border-orange-500 text-orange-300 bg-black text-[10px] uppercase"
                  >
                    Reset H
                  </button>
                </div>
                {grid.horizNorms.map((val, idx) => (
                  <SliderField
                    key={`hs-${idx}`}
                    label={HORIZ_LINE_LABELS[idx]}
                    value={val}
                    min={-0.96}
                    max={0.96}
                    step={0.01}
                    onChange={(v) => updateSelected((l) => { l.grid.horizNorms[idx] = v; return l; })}
                  />
                ))}
              </>
            )}
            {selected === 'coin' && (
              <>
                <SliderField label="CX" value={coin.cx} min={100} max={412} step={0.5} onChange={(v) => updateSelected((l) => { l.coin.cx = v; return l; })} />
                <SliderField label="CY" value={coin.cy} min={20} max={145} step={0.5} onChange={(v) => updateSelected((l) => { l.coin.cy = v; return l; })} />
                <SliderField label="RX" value={coin.rx} min={40} max={220} step={0.5} onChange={(v) => updateSelected((l) => { l.coin.rx = v; return l; })} />
                <SliderField label="RY" value={coin.ry} min={15} max={85} step={0.5} onChange={(v) => updateSelected((l) => { l.coin.ry = v; return l; })} />
                <SliderField label="WALL" value={coin.wallH} min={0} max={36} step={0.5} onChange={(v) => updateSelected((l) => { l.coin.wallH = v; return l; })} />
              </>
            )}
            {selected === 'compass' && (
              <>
                <SliderField label="CX" value={compass.cx} min={20} max={492} step={0.5} onChange={(v) => updateSelected((l) => { l.compass.cx = v; return l; })} />
                <SliderField label="CY" value={compass.cy} min={10} max={150} step={0.5} onChange={(v) => updateSelected((l) => { l.compass.cy = v; return l; })} />
                <SliderField label="R" value={compass.r} min={8} max={50} step={0.5} onChange={(v) => updateSelected((l) => { l.compass.r = v; return l; })} />
              </>
            )}
            {selected === 'ecm' && (
              <>
                <SliderField label="X" value={ecm.x} min={0} max={480} step={0.5} onChange={(v) => updateSelected((l) => { l.ecm.x = v; return l; })} />
                <SliderField label="Y" value={ecm.y} min={0} max={145} step={0.5} onChange={(v) => updateSelected((l) => { l.ecm.y = v; return l; })} />
                <SliderField label="SIZE" value={ecm.size} min={12} max={56} step={0.5} onChange={(v) => updateSelected((l) => { l.ecm.size = v; return l; })} />
              </>
            )}
            {selected === 'safe' && (
              <>
                <SliderField label="CX" value={safe.cx} min={10} max={502} step={0.5} onChange={(v) => updateSelected((l) => { l.safe.cx = v; return l; })} />
                <SliderField label="CY" value={safe.cy} min={10} max={150} step={0.5} onChange={(v) => updateSelected((l) => { l.safe.cy = v; return l; })} />
                <SliderField label="R" value={safe.r} min={6} max={36} step={0.5} onChange={(v) => updateSelected((l) => { l.safe.r = v; return l; })} />
              </>
            )}
            {selected === 'plate' && (
              <>
                <SliderField label="CX" value={plate.cx} min={60} max={452} step={0.5} onChange={(v) => updateSelected((l) => { l.plate.cx = v; return l; })} />
                <SliderField label="Y" value={plate.y} min={0} max={155} step={0.5} onChange={(v) => updateSelected((l) => { l.plate.y = v; return l; })} />
                <SliderField label="TOP W" value={plate.topW} min={30} max={260} step={1} onChange={(v) => updateSelected((l) => { l.plate.topW = v; return l; })} />
                <SliderField label="BOT W" value={plate.botW} min={30} max={260} step={1} onChange={(v) => updateSelected((l) => { l.plate.botW = v; return l; })} />
                <SliderField label="H" value={plate.h} min={8} max={44} step={0.5} onChange={(v) => updateSelected((l) => { l.plate.h = v; return l; })} />
              </>
            )}
          </div>
        </div>

        {/* Fallback copyable JSON box */}
        {showJsonBox && (
          <div className="mt-2">
            <div className="flex justify-between items-center text-[12px] mb-1">
              <span className="text-yellow-300 uppercase">Layout JSON (paste back to lock permanently):</span>
              <button type="button" onClick={() => setShowJsonBox(false)} className="text-red-400">HIDE</button>
            </div>
            <textarea
              readOnly
              value={jsonString}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-36 bg-black border border-green-700 text-green-300 text-[11px] p-1.5 font-mono"
            />
          </div>
        )}

        <div className="mt-1.5 text-[11px] text-gray-400 leading-snug">
          Drag elements to move, cyan dots to resize, orange/white dots (<span className="text-orange-300">T1–T4, C, B1–B3</span>) to position each red horizontal line, yellow handle on COIN for wall height or GRID for vanishing point. Arrow keys nudge 1px (Shift = 5px). Tap <span className="text-green-300">APPLY</span> to preview live in-game, then <span className="text-yellow-300">COPY JSON</span> to send me your exact numbers. Default uses classic scanner image ({bgUrl ? 'loaded' : 'none — use LOAD IMG'}). Default preset: {DEFAULT_SVG_DASHBOARD_LAYOUT.grid.cx},{DEFAULT_SVG_DASHBOARD_LAYOUT.grid.cy}.
        </div>
      </div>
    </div>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({ label, value, min, max, step, onChange }) => (
  <label className="flex items-center gap-1.5">
    <span className="w-11 text-yellow-300 shrink-0">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 min-w-0"
    />
    <span className="w-9 text-right text-white shrink-0">{value}</span>
  </label>
);
